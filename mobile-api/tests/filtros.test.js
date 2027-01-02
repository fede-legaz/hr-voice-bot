"use strict";

// Filtrar postulantes por puesto, local y estado, contra el server.js de verdad. Todos los datos son inventados.

const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { positionOf, positionsOf } = require("../positions");
const { levantar } = require("./arnes");

const hace = (horas) => new Date(Date.now() - horas * 3600000).toISOString();
const portal = (roles, phone = "3055550100") => `Name: Persona Inventada\nEmail: p@prueba.test\nPhone: ${phone}\nRoles: ${roles}\nAnswers:\n- Experiencia: 2 años`;

let s;
const quien = {};
before(async () => {
  s = await levantar();
  for (const [nombre, role, brands] of [
    ["jefa", "admin", []],
    ["fede", "interviewer", ["campo", "yes_71", "yes_pizza", "mexi"]],
    ["uno", "interviewer", ["yes_71"]]
  ]) {
    await s.usuario({ id: nombre, email: `${nombre}@prueba.test`, role, brands });
    quien[nombre] = await s.entrar(`${nombre}@prueba.test`);
  }
  const gente = [
    ["caja-71", "yes_71", "Front / Cashier", "cashier", portal("Caja / Front")],
    ["caja-campo", "campo", "cajera", "general", "Un CV cualquiera"],
    ["caja-pm", "campo", "Cashier PM", "cashier pm", ""],
    ["cocina-campo", "campo", "Cook", "cook", portal("Cocinero/a, Lavaplatos")],
    ["dos-yes", "yes", "front / cashier", "cashier", portal("Caja / Front, Pizzero/a")],
    ["pizza", "yes_pizza", "pizzero", "pizzero", "Roles: Lavaplatos"],
    ["rara", "mexi", "community manager", "general", ""],
    ["sin-puesto", "mexi", "", "general", ""]
  ];
  for (const [i, [id, brand, role, role_key, cv_text]] of gente.entries()) {
    await s.cv({ id, brand, brand_key: brand, role, role_key, cv_text, applicant: `Persona ${i}`, phone: `+1305555020${i}`, created_at: hace(i + 1) });
  }
  await s.llamada({ call_sid: "CA1", cv_id: "caja-campo", brand: "campo", brand_key: "campo", phone: "+13055550201", score: 90 });
});
after(() => s?.cerrar());

async function ver(nombre, filtros = {}) {
  const { status, json } = await s.pedir("GET", `/app/people?${new URLSearchParams(filtros)}`, { token: quien[nombre] });
  assert.equal(status, 200);
  return { ...json, ids: json.people.map((p) => p.id) };
}
const puestos = (lista) => Object.fromEntries(lista.positions.map((p) => [p.name, p.count]));

test("el mismo puesto escrito de muchas formas es uno solo y se lee bien", () => {
  const igual = {
    "Caja / Front": ["Front / Cashier", "cashier", "Cajera", "Caja / Front", "CASHIER PM", "front"],
    "Server / Runner": ["server / runner", "Camarera", "runner", "Mesero", "mozo"],
    "Prep cook": ["prep cook", "Prep"],
    "Cocinero": ["Cook", "cocinero/a", "Line Cook", "cook_pm"],
    "Lavaplatos": ["dishwasher", "Lavaplatos", "dish"],
    "Food truck": ["food truck employee", "foodtruck"],
    "Mantenimiento": ["mantenimiento campo", "handyman"]
  };
  for (const [nombre, formas] of Object.entries(igual)) for (const forma of formas) assert.equal(positionOf(forma)?.name, nombre, forma);
  assert.deepEqual(positionOf("social_media"), { key: "social_media", name: "Social media" });
  for (const nada of ["", null, undefined, "general", " - "]) assert.equal(positionOf(nada), null);
  assert.deepEqual(positionsOf([{ role: "", role_key: "cook", chosen: "Cocinero/a, Lavaplatos" }]).map((p) => p.name), ["Cocinero", "Lavaplatos"]);
});

test("filtra por puesto, también por los otros que marcó al postularse", async () => {
  const todos = await ver("jefa");
  assert.equal(todos.total, 8);
  assert.deepEqual(puestos(todos), { "Caja / Front": 4, "Pizzero": 2, "Cocinero": 1, "Community manager": 1, "Lavaplatos": 1 });
  assert.deepEqual(todos.people.find((p) => p.id === "cocina-campo").positions, ["Cocinero", "Lavaplatos"]);
  // Lo que dice un CV no cuenta como puesto elegido.
  assert.deepEqual((await ver("jefa", { position: "lavaplatos" })).ids, ["cocina-campo"]);
  assert.deepEqual((await ver("jefa", { position: "pizzero" })).ids, ["dos-yes", "pizza"]);
  assert.deepEqual((await ver("jefa", { position: "community_manager" })).ids, ["rara"]);
  assert.equal((await ver("jefa", { position: "no-existe" })).total, 0);
});

test("los filtros se combinan y cada cuenta dice cuántos habría al elegirla", async () => {
  const lista = await ver("fede", { position: "caja", brand: "campo" });
  assert.deepEqual(lista.ids, ["caja-campo", "caja-pm"]);
  assert.deepEqual([lista.counts.todos, lista.counts.nuevo, lista.counts.entrevistado], [2, 1, 1]);
  assert.deepEqual(puestos(lista), { "Caja / Front": 2, "Cocinero": 1, "Lavaplatos": 1 });
  assert.deepEqual([lista.stores.campo, lista.stores.yes_71, lista.stores.yes_pizza, lista.stores.mexi], [2, 2, 1, 0]);

  const nuevos = await ver("fede", { position: "caja", brand: "campo", filter: "nuevo" });
  assert.deepEqual([nuevos.ids, nuevos.counts.entrevistado, puestos(nuevos)["Caja / Front"], nuevos.stores.campo], [["caja-pm"], 1, 1, 1]);
  // Cada número es lo que se ve al tocarlo.
  for (const [brand, cuantos] of Object.entries(nuevos.stores)) {
    if (brand in lista.stores) assert.equal((await ver("fede", { position: "caja", filter: "nuevo", brand })).total, cuantos, brand);
  }
  for (const { key, count } of nuevos.positions) assert.equal((await ver("fede", { position: key, filter: "nuevo", brand: "campo" })).total, count, key);
});

test("quien eligió los dos Yes sale en los dos locales, también con el filtro de puesto", async () => {
  for (const brand of ["yes_71", "yes_pizza"]) assert.ok((await ver("fede", { brand, position: "caja" })).ids.includes("dos-yes"), brand);
  // La marca que comparten no aparece como si fuera un local más.
  for (const nombre of ["jefa", "fede"]) assert.equal("yes" in (await ver(nombre)).stores, false, nombre);
});

test("ni la lista ni las cuentas dejan ver algo de un local ajeno", async () => {
  const mio = await ver("uno");
  assert.deepEqual(mio.ids, ["caja-71"]);
  assert.deepEqual([mio.stores, puestos(mio), mio.counts.todos], [{ yes_71: 1 }, { "Caja / Front": 1 }, 1]);
  const filtrado = await ver("uno", { brand: "yes_71", position: "caja" });
  assert.deepEqual([filtrado.ids, filtrado.stores], [["caja-71"], { yes_71: 1 }]);
  for (const position of ["pizzero", "cocina", "community_manager"]) assert.equal((await ver("uno", { position })).total, 0, position);
  const ajeno = await s.pedir("GET", "/app/people?brand=campo&position=caja", { token: quien.uno });
  assert.deepEqual([ajeno.status, ajeno.json], [403, { error: "brand_not_allowed" }]);
});

test("la app anterior, que no manda el puesto, sigue recibiendo lo mismo de siempre", async () => {
  const { people, counts, total, next_offset } = await ver("fede", { filter: "todos", brand: "", q: "" });
  assert.deepEqual([people.length, total, counts.todos, next_offset], [8, 8, 8, null]);
  for (const campo of ["role", "role_key", "role_name", "brand_name"]) assert.ok(people.every((p) => typeof p[campo] === "string"), campo);
});
