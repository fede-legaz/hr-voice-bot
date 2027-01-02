"use strict";

// Corre contra el server.js de verdad (ver arnes.js). Todos los datos son inventados.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { after, before, beforeEach, test } = require("node:test");
const { applicationNotice, callStatus, interviewNotice, messageNotice } = require("../notices");
const { cameFrom, sourceName } = require("../sources");
const { callSlots, clock, isLate, validCallTime, whenText } = require("../when");
const { levantar } = require("./arnes");

const HORA = 3600000;
const DIA = 24 * HORA;
const hace = (ms) => new Date(Date.now() - ms).toISOString();
const dentro = (ms) => new Date(Date.now() + ms).toISOString();

let s;
before(async () => {
  s = await levantar();
});
after(async () => {
  await s?.cerrar();
});

let numero = 0;
let jefa;
beforeEach(async () => {
  for (const table of [
    "cvs", "calls", "sms_messages", "sms_opt_out", "sms_guard_overrides", "onboarding_docs",
    "onboarding_profiles", "app_sessions", "users", "portal_pages", "call_recordings"
  ]) {
    await s.db.query(`DELETE FROM ${table}`);
  }
  s.salidas.length = 0;
  s.expoContesta(null);
  numero += 1;
  jefa = { id: `jefa${numero}`, email: `jefa${numero}@prueba.test` };
  await s.usuario({ ...jefa, role: "admin" });
});

const avisos = () => s.salidas.filter((out) => out.url.includes("exp.host")).flatMap((out) => JSON.parse(out.body));
const twilio = (kind) => s.salidas.filter((out) => out.url.endsWith(`/${kind}.json`));
const telefono = (id) => `ExponentPushToken[${String(id).padEnd(22, "x")}]`;
const enQuince = () => new Promise((resolve) => setTimeout(resolve, 400));

async function encargado(brands, role = "interviewer") {
  numero += 1;
  const user = { id: `u${numero}`, email: `u${numero}@prueba.test` };
  await s.usuario({ ...user, role, brands });
  return { ...user, token: await s.entrar(user.email) };
}

async function smsDe(phone, body) {
  return s.pedir("POST", "/twilio/sms/inbound", { body: { From: phone, Body: body } });
}

// ---- Sesiones ----

test("la sesión sobrevive a una publicación", async () => {
  const token = await s.entrar(jefa.email);
  await s.publicar();
  const me = await s.pedir("GET", "/app/me", { token });
  assert.equal(me.status, 200);
  assert.equal(me.json.user.email, jefa.email);
});

test("correo que no existe y clave equivocada contestan igual, y a los 8 intentos frena", async () => {
  const mal = await s.pedir("POST", "/app/login", { body: { email: jefa.email, password: "no" } });
  const nadie = await s.pedir("POST", "/app/login", { body: { email: `x${numero}@prueba.test`, password: "no" } });
  assert.equal(mal.status, 401);
  assert.deepEqual([mal.status, mal.raw], [nadie.status, nadie.raw]);
  for (let i = 0; i < 7; i += 1) await s.pedir("POST", "/app/login", { body: { email: jefa.email, password: "no" } });
  const frenado = await s.pedir("POST", "/app/login", { body: { email: jefa.email, password: "clave-de-prueba" } });
  assert.equal(frenado.status, 429);
  assert.ok(frenado.json.retry_after_ms > 0);
});

test("el token no queda escrito en la base", async () => {
  const token = await s.entrar(jefa.email);
  const { rows } = await s.db.query("SELECT * FROM app_sessions");
  assert.equal(rows.length, 1);
  assert.ok(!JSON.stringify(rows).includes(token));
});

test("cambiar la clave, desactivar o borrar a la persona cierra la sesión", async () => {
  const a = await encargado([]);
  await s.cambiarClave(a.id, "otra-clave");
  assert.equal((await s.pedir("GET", "/app/me", { token: a.token })).status, 401);

  const b = await encargado([]);
  await s.db.query("UPDATE users SET active = FALSE WHERE id = $1", [b.id]);
  assert.equal((await s.pedir("GET", "/app/me", { token: b.token })).status, 401);
  assert.equal((await s.pedir("POST", "/app/login", { body: { email: b.email, password: "clave-de-prueba" } })).json.error, "inactive_user");

  const c = await encargado([]);
  await s.db.query("DELETE FROM users WHERE id = $1", [c.id]);
  assert.equal((await s.pedir("GET", "/app/me", { token: c.token })).status, 401);
});

test("un cambio de permisos o de locales vale en el momento", async () => {
  const a = await encargado(["yes_71"]);
  await s.db.query("UPDATE users SET role = 'viewer', allowed_brands = '{campo}' WHERE id = $1", [a.id]);
  const me = await s.pedir("GET", "/app/me", { token: a.token });
  assert.equal(me.json.user.role, "viewer");
  assert.equal(me.json.permissions.cvs_write, false);
  assert.deepEqual(me.json.brands.map((brand) => brand.key), ["campo"]);
});

test("si la base no responde es 503, nunca una sesión cerrada", async () => {
  const token = await s.entrar(jefa.email);
  await s.cortarBase();
  try {
    assert.equal((await s.pedir("GET", "/app/me", { token })).status, 503);
    assert.equal((await s.pedir("POST", "/app/login", { body: { email: jefa.email, password: "clave-de-prueba" } })).status, 503);
  } finally {
    await s.volverBase();
  }
  const vuelta = await s.until(async () => {
    const resp = await s.pedir("GET", "/app/me", { token });
    return resp.status === 200 && resp;
  }, "que vuelva la base");
  assert.equal(vuelta.json.user.email, jefa.email);
});

test("salir cierra la sesión", async () => {
  const token = await s.entrar(jefa.email);
  assert.equal((await s.pedir("POST", "/app/logout", { token })).status, 200);
  assert.equal((await s.pedir("GET", "/app/me", { token })).status, 401);
});

// ---- La puerta ----

test("un token de la app no abre el resto del panel, y el panel sigue igual", async () => {
  const token = await s.entrar(jefa.email);
  for (const ruta of ["/admin/users", "/admin/config", "/admin/cv", "/admin/calls", "/ADMIN/users", "/admin/onboarding/list"]) {
    const resp = await s.pedir("GET", ruta, { token });
    assert.equal(resp.status, 403, ruta);
    assert.equal(resp.json.error, "not_available_in_app");
  }
  // Por la dirección tampoco: quedaría guardado en registros e historiales.
  assert.equal((await s.pedir("POST", `/admin/cv/status?token=${token}`, { body: { ids: ["x"], decision: "hired" } })).status, 401);
  assert.equal((await s.pedir("GET", "/app/today")).status, 401);

  const web = await s.pedir("POST", "/admin/login", { body: { email: jefa.email, password: "clave-de-prueba" } });
  assert.equal(web.status, 200);
  for (const ruta of ["/admin/users", "/admin/cv", "/admin/calls", "/admin/me"]) {
    assert.equal((await s.pedir("GET", ruta, { token: web.json.token })).status, 200, ruta);
  }
  assert.equal((await s.pedir("GET", "/admin/ui")).status, 200);
});

test("quien ve un solo local no ve ni toca a nadie de otro", async () => {
  await s.cv({ id: "mio" });
  await s.cv({ id: "ajeno", brand: "campo", brand_key: "campo", phone: "+13055550122" });
  await s.llamada({ call_sid: "CAajena", cv_id: "ajeno", brand: "campo", brand_key: "campo", score: 80, phone: "+13055550122" });
  await s.sms({ id: "m1", phone: "+13055550122", brand: "campo", cv_id: "ajeno", body: "secreto ajeno" });
  await s.db.query("INSERT INTO onboarding_profiles (id, cv_id, name, brand, phone) VALUES ('ob', 'ajeno', 'Otra', 'campo', '+13055550122')");
  const { token } = await encargado(["yes_71"]);

  const lista = await s.pedir("GET", "/app/people", { token });
  assert.deepEqual(lista.json.people.map((p) => p.id), ["mio"]);
  assert.equal((await s.pedir("GET", "/app/people?brand=campo", { token })).status, 403);
  assert.equal((await s.pedir("GET", "/app/people/ajeno", { token })).status, 404);
  assert.deepEqual((await s.pedir("GET", "/app/conversations", { token })).json.items, []);
  assert.deepEqual((await s.pedir("GET", "/app/onboarding", { token })).json.items, []);
  assert.equal((await s.pedir("GET", "/app/onboarding/ob", { token })).status, 404);
  assert.equal((await s.pedir("GET", "/app/today", { token })).raw.includes("ajen"), false);

  const intentos = [
    ["POST", "/app/people/ajeno/call", {}],
    ["POST", "/app/people/ajeno/onboarding", {}],
    ["POST", "/admin/cv/status", { ids: ["mio", "ajeno"], decision: "declined" }],
    ["POST", "/admin/cv/status", { id: "ajeno", decision: "declined" }],
    ["POST", "/admin/cv/status", { ids: [["ajeno"]], decision: "declined" }],
    ["POST", "/admin/cv/ajeno/trial", { trial_at: dentro(DIA) }],
    ["POST", "/admin/cv/mio/trial", { trial_at: dentro(DIA), ids: ["ajeno"] }],
    ["POST", "/admin/cv/ajeno/scheduled-call", { scheduled_call_at: dentro(DIA) }],
    ["POST", "/admin/cv/ajeno/trial-review", { status: "hired" }],
    ["POST", "/admin/calls/CAajena/notes", { notes: "x" }],
    ["GET", "/admin/calls/CAajena/audio"],
    ["POST", "/admin/onboarding/ob/send-sms", {}],
    ["POST", "/admin/onboarding/ob/hire", {}],
    ["GET", "/admin/messages/thread?phone=%2B13055550122"],
    // Un candidato propio junto con un teléfono ajeno: así se podría leer la charla del otro.
    ["GET", "/admin/messages/thread?cv_id=mio&phone=%2B13055550122"],
    ["POST", "/admin/messages/send", { to: "+13055550122", cv_id: "mio", body: "hola" }]
  ];
  for (const [method, ruta, body] of intentos) {
    const resp = await s.pedir(method, ruta, { token, body });
    assert.ok([400, 403, 404].includes(resp.status), `${method} ${ruta} contestó ${resp.status}`);
    assert.ok(!resp.raw.includes("secreto"), ruta);
  }
  assert.equal(s.salidas.length, 0, "no tenía que salir ninguna llamada ni SMS");
  const { rows } = await s.db.query("SELECT decision, trial_at, scheduled_call_at FROM cvs WHERE id = 'ajeno'");
  assert.deepEqual(rows[0], { decision: "", trial_at: null, scheduled_call_at: null });
  const mio = await s.db.query("SELECT decision FROM cvs WHERE id = 'mio'");
  assert.equal(mio.rows[0].decision, "");
});

test("quien solo mira no puede llamar, decidir, escribir ni ver ingresos", async () => {
  await s.cv({ id: "c1" });
  await s.llamada({ call_sid: "CA1", cv_id: "c1", score: 70 });
  const { token } = await encargado([], "viewer");
  assert.equal((await s.pedir("GET", "/app/people/c1", { token })).status, 200);
  const hoy = await s.pedir("GET", "/app/today", { token });
  assert.equal(hoy.status, 200);
  assert.equal(hoy.json.ingresos, null);
  for (const [method, ruta, body] of [
    ["POST", "/app/people/c1/call", {}],
    ["POST", "/app/people/c1/onboarding", {}],
    ["GET", "/app/onboarding"],
    ["POST", "/admin/cv/status", { ids: ["c1"], decision: "hired" }],
    ["POST", "/admin/cv/c1/trial", { trial_at: dentro(DIA) }],
    ["POST", "/admin/calls/CA1/notes", { notes: "x" }],
    ["GET", "/admin/calls/CA1/audio"],
    ["POST", "/admin/messages/send", { to: "+13055550111", body: "hola" }]
  ]) {
    assert.equal((await s.pedir(method, ruta, { token, body })).status, 403, ruta);
  }
  assert.equal(s.salidas.length, 0);
});

// ---- Personas ----

test("junta las postulaciones repetidas y separa por etapa", async () => {
  await s.cv({ id: "v1", created_at: hace(9 * DIA), decision: "maybe" });
  await s.cv({ id: "v2", created_at: hace(2 * DIA) });
  await s.cv({ id: "otro-puesto", role: "Cook", role_key: "cook" });
  await s.cv({ id: "nadie", applicant: "Nadie Atiende", phone: "+13055550133" });
  await s.llamada({ call_sid: "CA1", cv_id: "nadie", phone: "+13055550133", outcome: "NO_ANSWER" });
  await s.cv({ id: "buena", applicant: "Buena Charla", phone: "+13055550144" });
  await s.llamada({ call_sid: "CA2", cv_id: "buena", phone: "+13055550144", score: 88, recommendation: "advance", created_at: hace(2 * HORA) });
  await s.llamada({ call_sid: "CA3", cv_id: "buena", phone: "+13055550144", outcome: "NO_ANSWER", created_at: hace(HORA) });
  const token = await s.entrar(jefa.email);

  const { json } = await s.pedir("GET", "/app/people", { token });
  assert.equal(json.total, 4);
  const repetida = json.people.find((p) => p.id === "v2");
  assert.deepEqual([repetida.ids, repetida.times_applied, repetida.stage], [["v2", "v1"], 2, "indeciso"]);
  assert.equal(repetida.source_name, "Indeed");
  assert.equal(json.people.find((p) => p.id === "nadie").last_outcome, "No contestó");
  // Una llamada perdida después de una buena entrevista no la borra.
  const buena = json.people.find((p) => p.id === "buena");
  assert.deepEqual([buena.stage, buena.score, buena.recommendation, buena.calls], ["entrevistado", 88, "advance", 2]);
  assert.deepEqual(
    [json.counts.nuevo, json.counts.no_contesto, json.counts.entrevistado, json.counts.indeciso, json.counts.todos],
    [1, 1, 1, 1, 4]
  );

  assert.deepEqual((await s.pedir("GET", "/app/people?filter=no_contesto", { token })).json.people.map((p) => p.id), ["nadie"]);
  assert.deepEqual((await s.pedir("GET", "/app/people?q=buena", { token })).json.people.map((p) => p.id), ["buena"]);
  assert.deepEqual((await s.pedir("GET", "/app/people?q=555-0133", { token })).json.people.map((p) => p.id), ["nadie"]);
  assert.equal((await s.pedir("GET", "/app/people?q=%25", { token })).json.total, 0);

  // Desde la postulación vieja se llega a la misma persona.
  assert.equal((await s.pedir("GET", "/app/people/v1", { token })).json.person.id, "v2");
});

test("la lista viene de a 30", async () => {
  for (let i = 0; i < 35; i += 1) await s.cv({ id: `p${i}`, phone: `+1305555${1000 + i}`, created_at: hace(i * 60000) });
  const token = await s.entrar(jefa.email);
  const una = (await s.pedir("GET", "/app/people", { token })).json;
  const dos = (await s.pedir("GET", `/app/people?offset=${una.next_offset}`, { token })).json;
  assert.deepEqual([una.people.length, una.next_offset, dos.people.length, dos.next_offset], [30, 30, 5, null]);
  assert.equal(new Set([...una.people, ...dos.people].map((p) => p.id)).size, 35);
});

test("la ficha trae la entrevista completa y el audio se escucha con la sesión", async () => {
  await s.cv({ id: "c1", cv_url: "/uploads/cv.pdf", cv_text: "Trabajó en un bar" });
  await s.llamada({ call_sid: "CA1", cv_id: "c1", score: 91, summary: "Muy buena", warmth: 9, fluency: 8, audio_url: "db:CA1", notes: "llamar de tarde" });
  await s.db.query("INSERT INTO call_recordings (call_sid, content_type, audio_data) VALUES ('CA1', 'audio/mpeg', $1)", [Buffer.from("audio-inventado")]);
  const token = await s.entrar(jefa.email);
  const { person } = (await s.pedir("GET", "/app/people/c1", { token })).json;
  assert.match(person.cv_url, /^http.*\/uploads\/cv\.pdf$/);
  assert.equal(person.cv_text, "Trabajó en un bar");
  const [entrevista] = person.interviews;
  assert.deepEqual([entrevista.score, entrevista.summary, entrevista.has_audio, entrevista.notes], [91, "Muy buena", true, "llamar de tarde"]);
  const audio = await s.pedir("GET", "/admin/calls/CA1/audio", { token });
  assert.deepEqual([audio.status, audio.raw], [200, "audio-inventado"]);
  await s.pedir("POST", "/admin/calls/CA1/notes", { token, body: { notes: "mejor de mañana" } });
  assert.equal((await s.pedir("GET", "/app/people/c1", { token })).json.person.interviews[0].notes, "mejor de mañana");
});

test("la llamada programada usa la postulación que tiene datos, y el local sin nombre se lee bien", async () => {
  await s.cv({ id: "con-datos", created_at: hace(DIA), brand: "campo", brand_key: "campo" });
  await s.cv({ id: "vacia", cv_text: "", brand: "campo", brand_key: "campo" });
  const token = await s.entrar(jefa.email);
  const { person } = (await s.pedir("GET", "/app/people/vacia", { token })).json;
  assert.deepEqual([person.id, person.call_id, person.brand_name], ["vacia", "con-datos", "Campo"]);
  const cuando = dentro(DIA);
  await s.pedir("POST", "/admin/cv/con-datos/scheduled-call", { token, body: { scheduled_call_at: cuando, ids: ["con-datos"] } });
  const { rows } = await s.db.query("SELECT id FROM cvs WHERE scheduled_call_at IS NOT NULL");
  assert.deepEqual(rows, [{ id: "con-datos" }]);
  assert.equal(new Date((await s.pedir("GET", "/app/people/vacia", { token })).json.person.scheduled_call_at).toISOString(), cuando);
});

test("el servidor manda todos los campos que la app espera", async () => {
  // Lee los tipos de la app: si alguien agrega o cambia un campo de un solo lado, se nota acá.
  const tipos = fs.readFileSync(path.join(__dirname, "../../mobile/src/lib/types.ts"), "utf8");
  const campos = (tipo) => {
    const cuerpo = tipos.split(`export type ${tipo} = `)[1].split("\n};")[0];
    return [...cuerpo.matchAll(/^ {2}(\w+): /gm)].map((m) => m[1]);
  };
  const estan = (tipo, objeto) => {
    const lista = campos(tipo);
    assert.ok(lista.length > 2, `no se leyó ${tipo}`);
    assert.deepEqual(lista.filter((campo) => !(campo in objeto)), [], tipo);
  };
  await s.cv({ id: "c1", trial_at: dentro(DIA) });
  await s.llamada({ call_sid: "CA1", cv_id: "c1", score: 80 });
  await s.sms({ id: "m1", cv_id: "c1", body: "Hola" });
  const token = await s.entrar(jefa.email);
  const pedir = async (ruta) => (await s.pedir("GET", ruta, { token })).json;
  await s.pedir("POST", "/app/people/c1/onboarding", { token, body: { type: "w2" } });
  estan("Me", await pedir("/app/me"));
  const { people, ...pagina } = await pedir("/app/people");
  estan("People", { people, ...pagina });
  estan("Person", people[0]);
  const { person } = await pedir("/app/people/c1");
  estan("Person", person);
  estan("FullPerson", { ...person });
  estan("Interview", person.interviews[0]);
  estan("Conversation", (await pedir("/app/conversations")).items[0]);
  const hilo = await pedir("/admin/messages/thread?phone=%2B13055550111");
  estan("Thread", hilo);
  estan("Message", hilo.messages[0]);
  estan("Onboarding", (await pedir("/app/onboarding")).items[0]);
  estan("Today", await pedir("/app/today"));
  for (const filtro of ["todos", "prueba", "entrevistado"]) assert.equal(typeof pagina.counts[filtro], "number");
});

test("decidir marca todas las postulaciones de la persona", async () => {
  await s.cv({ id: "v1", created_at: hace(DIA) });
  await s.cv({ id: "v2" });
  const token = await s.entrar(jefa.email);
  const [{ ids }] = (await s.pedir("GET", "/app/people", { token })).json.people;
  assert.equal((await s.pedir("POST", "/admin/cv/status", { token, body: { ids, decision: "approved" } })).status, 200);
  const { rows } = await s.db.query("SELECT DISTINCT decision FROM cvs");
  assert.deepEqual(rows, [{ decision: "approved" }]);
});

// ---- Llamar, programar y prueba ----

test("llamar llama una sola vez aunque toquen dos, y borra la llamada programada", async () => {
  await s.cv({ id: "c1", scheduled_call_at: dentro(HORA) });
  const token = await s.entrar(jefa.email);
  const dos = await Promise.all([1, 2].map(() => s.pedir("POST", "/app/people/c1/call", { token, body: {} })));
  assert.deepEqual(dos.map((r) => r.status).sort(), [200, 409]);
  assert.equal(twilio("Calls").length, 1);
  assert.equal(new URLSearchParams(twilio("Calls")[0].body).get("To"), "+13055550111");
  const { rows } = await s.db.query("SELECT scheduled_call_at FROM cvs");
  assert.equal(rows[0].scheduled_call_at, null);
  const tercera = await s.pedir("POST", "/app/people/c1/call", { token, body: {} });
  assert.deepEqual([tercera.status, tercera.json.error], [409, "call_in_progress"]);
});

test("sin teléfono o sin datos no llama y dice por qué", async () => {
  await s.cv({ id: "sin-tel", phone: "" });
  await s.cv({ id: "sin-cv", phone: "+13055550155", cv_text: "" });
  const token = await s.entrar(jefa.email);
  assert.equal((await s.pedir("POST", "/app/people/sin-tel/call", { token, body: {} })).json.error, "missing_phone");
  assert.equal((await s.pedir("POST", "/app/people/sin-cv/call", { token, body: {} })).json.error, "missing_cv_text");
  assert.equal(s.salidas.length, 0);
});

// ---- El aviso abierto: llamar, programar y escuchar sin entrar a la app ----

test("los horarios que ofrece el aviso son de Miami y siempre se pueden usar", () => {
  const etiquetas = (now) => callSlots(Date.parse(now)).map((slot) => slot.label);
  // Martes 12/22/2026, 5:20 pm en Miami: queda una hora para hoy.
  assert.deepEqual(etiquetas("2026-12-22T22:20:00Z"), [
    "Hoy a las 6:00 pm", "Mañana a las 10:00 am", "Mañana a las 2:00 pm", "Mañana a las 6:00 pm", "El jueves 12/24 a las 10:00 am"
  ]);
  // A las 10:28 pm ya no se ofrece nada para hoy.
  assert.equal(etiquetas("2026-12-23T03:28:00Z")[0], "Mañana a las 10:00 am");
  assert.deepEqual(etiquetas("2026-12-22T10:00:00Z").slice(0, 2), ["Hoy a las 9:00 am", "Mañana a las 10:00 am"]);
  // Cada tres horas durante un año, con los dos cambios de horario adentro.
  for (let now = Date.UTC(2026, 11, 1); now < Date.UTC(2027, 11, 1); now += 3 * HORA + 7 * 60000) {
    const slots = callSlots(now);
    assert.equal(new Set(slots.map((slot) => slot.at)).size, 5);
    for (const slot of slots) assert.equal(validCallTime(slot.at, now), slot.at, `${new Date(now).toISOString()} ${slot.label}`);
  }
});

test("no acepta una hora pasada, lejana, de madrugada ni cualquier texto", () => {
  const now = Date.parse("2026-12-22T22:20:00Z");
  for (const at of ["2026-12-22T22:19:00Z", "2027-02-01T15:00:00Z", "2026-12-23T08:00:00Z", "2026-12-24T01:30:00Z", "mañana", "", null, 5, ["2026-12-23T15:00:00Z"]]) assert.equal(validCallTime(at, now), "", String(at));
  assert.equal(whenText("2026-12-23T15:00:00Z", now), "mañana a las 10:00 am");
  assert.equal(clock(Date.parse("2026-12-23T03:28:00Z")), "10:28 pm");
  assert.deepEqual(["2026-12-23T03:28:00Z", "2026-12-22T22:20:00Z", "2026-12-22T12:00:00Z"].map((at) => isLate(Date.parse(at))), [true, false, true]);
});

test("el aviso sabe en qué está la persona, qué se puede hacer y qué audio tiene", async () => {
  await s.cv({ id: "a1", phone: "+13055550131" });
  const token = await s.entrar(jefa.email);
  const ver = async (id = "a1", extra = "", quien = token) => (await s.pedir("GET", `/app/people/${id}/notice${extra}`, { token: quien })).json;
  let aviso = await ver();
  assert.deepEqual([aviso.status, aviso.can_call, aviso.can_schedule, aviso.slots.length, aviso.audio], ["", true, true, 5, null]);
  await s.llamada({ call_sid: "CA-vieja", cv_id: "a1", audio_url: "db:1", duration_sec: 95, created_at: hace(DIA) });
  await s.llamada({ call_sid: "CA-nueva", cv_id: "a1", audio_url: "db:2", duration_sec: 180, created_at: hace(HORA) });
  await s.llamada({ call_sid: "CA-muda", cv_id: "a1", audio_url: "" });
  // Sin pedir una, la última que tiene audio. Desde el aviso de una entrevista, el de esa.
  assert.deepEqual((await ver()).audio, { id: "CA-nueva", seconds: 180 });
  assert.deepEqual((await ver("a1", "?call=CA-vieja")).audio, { id: "CA-vieja", seconds: 95 });
  // El de otra persona no se puede pedir por acá.
  await s.cv({ id: "a2", phone: "+13055550132" });
  assert.equal((await ver("a2", "?call=CA-vieja")).audio, null);
  await s.pedir("POST", "/app/people/a1/call", { token, body: {} });
  aviso = await ver();
  assert.match(aviso.status, /^HRBOT está hablando con /);
  assert.deepEqual([aviso.can_call, aviso.can_schedule, aviso.slots], [false, false, []]);
  assert.equal((await s.pedir("GET", "/app/people/no-existe/notice", { token })).status, 404);
});

test("un toque desde el aviso llama de día, y de noche pregunta antes", async () => {
  await s.cv({ id: "n1", phone: "+13055550134" });
  const token = await s.entrar(jefa.email);
  const tocar = (body) => s.pedir("POST", "/app/people/n1/call", { token, body });
  const primero = await tocar({ from_notice: "1" });
  if (isLate()) {
    assert.deepEqual([primero.status, primero.json.error], [409, "late"]);
    assert.match(primero.json.question, /^Son las \d+:\d\d (am|pm)\. ¿Que llame igual\?$/);
    assert.equal(twilio("Calls").length, 0);
    assert.equal((await tocar({ from_notice: "1", sure: "1" })).status, 200);
  } else {
    assert.equal(primero.status, 200);
  }
  assert.equal(twilio("Calls").length, 1);
});

test("programar desde el aviso deja una sola llamada, en la postulación que tiene datos", async () => {
  await s.cv({ id: "con-datos", created_at: hace(DIA), scheduled_call_at: dentro(HORA) });
  await s.cv({ id: "vacia", cv_text: "", scheduled_call_at: dentro(2 * HORA) });
  const token = await s.entrar(jefa.email);
  const { slots } = (await s.pedir("GET", "/app/people/vacia/notice", { token })).json;
  const r = await s.pedir("POST", "/app/people/vacia/schedule-call", { token, body: { at: slots[2].at } });
  assert.deepEqual([r.status, r.json.scheduled_call_at], [200, slots[2].at]);
  assert.match(r.json.said, /^Listo: HRBOT llama a /);
  const { rows } = await s.db.query("SELECT id, scheduled_call_at FROM cvs WHERE scheduled_call_at IS NOT NULL");
  assert.deepEqual(rows.map((row) => [row.id, new Date(row.scheduled_call_at).toISOString()]), [["con-datos", slots[2].at]]);
  assert.match((await s.pedir("GET", "/app/people/vacia/notice", { token })).json.status, /^HRBOT llama /);
  // Una hora que no sirve no borra la que ya estaba.
  assert.equal((await s.pedir("POST", "/app/people/vacia/schedule-call", { token, body: { at: hace(HORA) } })).json.error, "bad_time");
  assert.equal((await s.db.query("SELECT 1 FROM cvs WHERE scheduled_call_at IS NOT NULL")).rows.length, 1);
  assert.equal(twilio("Calls").length, 0);
});

test("el aviso respeta permisos y locales", async () => {
  await s.cv({ id: "p1", phone: "+13055550133" });
  await s.llamada({ call_sid: "CA1", cv_id: "p1", audio_url: "db:1" });
  const token = await s.entrar(jefa.email);
  assert.equal((await s.pedir("GET", "/app/people/p1/notice", { token })).json.can_call, true);
  const mira = await encargado([], "viewer");
  const aviso = (await s.pedir("GET", "/app/people/p1/notice", { token: mira.token })).json;
  assert.deepEqual([aviso.can_call, aviso.can_schedule, aviso.slots], [false, false, []]);
  const at = callSlots()[1].at;
  assert.equal((await s.pedir("POST", "/app/people/p1/schedule-call", { token: mira.token, body: { at } })).status, 403);
  const otro = await encargado(["otro_local"]);
  assert.equal((await s.pedir("GET", "/app/people/p1/notice", { token: otro.token })).status, 404);
  assert.equal((await s.pedir("POST", "/app/people/p1/schedule-call", { token: otro.token, body: { at } })).status, 404);
  assert.equal((await s.pedir("GET", "/app/people/p1/notice")).status, 401);
  assert.equal((await s.db.query("SELECT 1 FROM cvs WHERE scheduled_call_at IS NOT NULL")).rows.length, 0);
});

test("agendar la prueba le manda un solo SMS y después pide decidir", async () => {
  await s.cv({ id: "v1", created_at: hace(DIA) });
  await s.cv({ id: "v2" });
  const token = await s.entrar(jefa.email);
  const cuando = dentro(2 * DIA);
  const resp = await s.pedir("POST", "/admin/cv/v2/trial", { token, body: { trial_at: cuando, ids: ["v2"] } });
  assert.equal(resp.json.notifications.candidate_sent, 1);
  assert.equal(twilio("Messages").filter((out) => new URLSearchParams(out.body).get("To") === "+13055550111").length, 1);
  let { person } = (await s.pedir("GET", "/app/people/v1", { token })).json;
  assert.deepEqual([person.trial_state, new Date(person.trial_at).toISOString()], ["agendada", cuando]);
  assert.equal((await s.pedir("GET", "/app/people?filter=prueba", { token })).json.total, 1);

  await s.db.query("UPDATE cvs SET trial_at = $1, trial_follow_up_at = $2 WHERE id = 'v2'", [hace(2 * DIA), hace(DIA)]);
  assert.equal((await s.pedir("GET", "/app/today", { token })).json.pruebas_por_decidir.total, 1);
  await s.pedir("POST", "/admin/cv/v2/trial-review", { token, body: { status: "pending", ids: ["v2", "v1"] } });
  assert.equal((await s.pedir("GET", "/app/today", { token })).json.pruebas_por_decidir.total, 0);
  await s.pedir("POST", "/admin/cv/v2/trial-review", { token, body: { status: "hired", ids: ["v2", "v1"] } });
  ({ person } = (await s.pedir("GET", "/app/people/v2", { token })).json);
  assert.deepEqual([person.stage, person.trial_state], ["contratado", "cerrada"]);
});

test("quien eligió los dos Yes escucha las dos direcciones, nunca la de otro local", async () => {
  const token = (await s.pedir("POST", "/admin/login", { body: { email: jefa.email, password: "clave-de-prueba" } })).json.token;
  const guion = async (brand) => (await s.pedir("POST", "/admin/preview", { token, body: { brand, role: "Front / Cashier" } })).json.prompt;
  const dos = await guion("Yes! Cafe");
  assert.match(dos, /Dirección: 601 71st St, Miami Beach, FL 33141, US \(.+\) \/ 731 NE 79th St, Miami, FL 33138, US \(.+\)/);
  assert.match(dos, /DOS LOCALES: .*601 71st St.*731 NE 79th St.*cuál le queda mejor/);
  assert.ok(!dos.includes("6954 Collins"), "no nombra la de Campo");
  for (const [brand, suya] of [["yes_71", "601 71st St"], ["yes_pizza", "731 NE 79th St"], ["campo", "6954 Collins"]]) {
    const uno = await guion(brand);
    assert.ok(uno.includes(suya) && !uno.includes("DOS LOCALES"), brand);
    assert.equal(["601 71st St", "731 NE 79th St", "6954 Collins"].filter((calle) => uno.includes(calle)).length, 1, brand);
  }

  // Y la llamada de verdad también lleva las dos.
  await s.pedir("POST", "/call", { token, body: { to: "+13055550172", brand: "Yes! Cafe", role: "Front / Cashier", applicant: "Ana", cv_text: "x" } });
  const llamada = new URL(new URLSearchParams(twilio("Calls").at(-1).body).get("Url")).searchParams.get("token");
  const { raw } = await s.pedir("POST", `/consent?token=${llamada}&attempt=1&lang=es`, { body: { SpeechResult: "sí" } });
  const direccion = raw.match(/<Parameter name="address" value="([^"]*)"/)[1];
  assert.match(direccion, /601 71st St.*731 NE 79th St/);
  assert.ok(!direccion.includes("Collins"));
});

test("el SMS de la prueba no manda al local equivocado a quien eligió los dos Yes", async () => {
  const token = await s.entrar(jefa.email);
  const enlace = async (row) => {
    s.salidas.length = 0;
    await s.cv(row);
    await s.pedir("POST", `/admin/cv/${row.id}/trial`, { token, body: { trial_at: dentro(2 * DIA), ids: [row.id] } });
    const sms = twilio("Messages").map((out) => new URLSearchParams(out.body)).find((m) => m.get("To") === row.phone);
    return new URL(sms.get("Body").match(/https:\/\/calendar\S+/)[0]).searchParams;
  };
  const dos = await enlace({ id: "pd", brand: "Yes! Cafe", brand_key: "yes", phone: "+13055550173" });
  assert.equal(dos.get("location"), null);
  assert.ok(!dos.toString().includes("Collins"));
  const uno = await enlace({ id: "pu", phone: "+13055550174" });
  assert.match(uno.get("location"), /601 71st St/);
});

// ---- Hoy y mensajes ----

test("Hoy junta lo pendiente y deja afuera lo viejo y lo resuelto", async () => {
  await s.cv({ id: "nuevo", applicant: "Nueva Reciente" });
  await s.cv({ id: "viejo", phone: "+13055550160", created_at: hace(40 * DIA) });
  await s.cv({ id: "resuelto", phone: "+13055550161", decision: "declined" });
  await s.cv({ id: "charlada", phone: "+13055550162", brand: "campo", brand_key: "campo" });
  await s.llamada({ call_sid: "CA1", cv_id: "charlada", phone: "+13055550162", brand: "campo", brand_key: "campo", score: 77 });
  await s.sms({ id: "m1", phone: "+13055550162", brand: "campo", cv_id: "charlada", body: "¿A qué hora voy?" });
  const token = await s.entrar(jefa.email);
  const { json } = await s.pedir("GET", "/app/today", { token });
  assert.deepEqual(json.nuevos.people.map((p) => p.id), ["nuevo"]);
  assert.deepEqual(json.entrevistas.people.map((p) => p.id), ["charlada"]);
  assert.equal(json.mensajes.total, 1);
  assert.equal(json.week.length, 7);
  assert.equal(json.week[6].count, 3);
  assert.deepEqual(json.stores.map((store) => store.brand_key).sort(), ["campo", "yes_71"]);
});

test("contestar un mensaje lo saca de pendientes", async () => {
  await s.cv({ id: "c1" });
  await s.sms({ id: "m1", cv_id: "c1", created_at: hace(HORA), body: "Hola, ¿sigue el puesto?" });
  const token = await s.entrar(jefa.email);
  assert.equal((await s.pedir("GET", "/app/conversations", { token })).json.items[0].waiting, true);
  const envio = await s.pedir("POST", "/admin/messages/send", { token, body: { to: "+13055550111", body: "¡Sí! ¿Podés mañana?" } });
  assert.equal(envio.status, 200);
  assert.equal(new URLSearchParams(twilio("Messages")[0].body).get("Body"), "¡Sí! ¿Podés mañana?");
  const [charla] = (await s.pedir("GET", "/app/conversations", { token })).json.items;
  assert.deepEqual([charla.waiting, charla.inbound, charla.person_id], [false, false, "c1"]);
  const hilo = (await s.pedir("GET", "/admin/messages/thread?phone=%2B13055550111", { token })).json;
  assert.deepEqual(hilo.messages.map((m) => m.direction), ["inbound", "outbound"]);
});

// ---- Ingresos ----

test("los ingresos dicen qué papeles faltan sin mostrar lo que tienen adentro", async () => {
  await s.cv({ id: "c1", applicant: "Ingreso Inventado" });
  const token = await s.entrar(jefa.email);
  const alta = await s.pedir("POST", "/app/people/c1/onboarding", { token, body: { type: "w2" } });
  assert.equal(alta.status, 200);
  const id = alta.json.onboarding_id;
  await s.db.query(
    "INSERT INTO onboarding_docs (id, profile_id, doc_type, doc_data) VALUES ('d1', $1, 'w4', $2)",
    [id, JSON.stringify({ ssn: "000-00-0000" })]
  );
  const lista = await s.pedir("GET", "/app/onboarding", { token });
  const [item] = lista.json.items;
  assert.deepEqual([item.name, item.brand_key, item.status, item.done], ["Ingreso Inventado", "yes_71", "faltan", 1]);
  assert.equal(item.papers.find((paper) => paper.key === "w4").done, true);
  assert.equal(item.papers.find((paper) => paper.key === "i9").done, false);
  assert.ok(!lista.raw.includes("000-00-0000"));
  assert.equal((await s.pedir("GET", "/app/people/c1", { token })).json.person.onboarding_id, id);
  assert.equal((await s.pedir("GET", "/app/today", { token })).json.ingresos.total, 1);

  const link = await s.pedir("POST", `/admin/onboarding/${id}/send-sms`, { token, body: {} });
  assert.equal(link.status, 200);
  assert.ok((await s.pedir("GET", `/app/onboarding/${id}`, { token })).json.item.link_sent_at);
});

// ---- Avisos ----

test("avisa a cada teléfono solo lo de sus locales, sin necesitar los avisos web", async () => {
  await s.cv({ id: "c1", applicant: "Quien Escribe", cv_photo_url: "https://fotos.prueba.test/c1.jpg" });
  const admin = await s.entrar(jefa.email);
  const dueño = await encargado(["yes_71"]);
  const otro = await encargado(["campo"]);
  const mudo = await encargado(["yes_71"]);
  await s.pedir("POST", "/app/push", { token: admin, body: { token: telefono("admin") } });
  await s.pedir("POST", "/app/push", { token: dueño.token, body: { token: telefono("dueno") } });
  await s.pedir("POST", "/app/push", { token: otro.token, body: { token: telefono("otro") } });
  await s.pedir("POST", "/app/push", { token: mudo.token, body: { token: telefono("mudo") } });
  await s.pedir("PUT", "/app/push/prefs", { token: mudo.token, body: { prefs: { messages: false } } });

  await smsDe("+13055550111", "¿Me confirman el horario?");
  await s.until(() => avisos().length >= 2, "avisos del mensaje");
  await enQuince();
  assert.deepEqual(avisos().map((m) => m.to).sort(), [telefono("admin"), telefono("dueno")]);
  assert.deepEqual([avisos()[0].title, avisos()[0].body], ["Quien Escribe", "¿Me confirman el horario?"]);
  assert.deepEqual(avisos()[0].data, { phone: "+13055550111", person_id: "c1", kind: "messages" });
  // Con su foto, para contestar o llamar desde el aviso.
  for (const aviso of avisos()) {
    assert.equal(aviso.categoryId, "mensaje");
    assert.deepEqual([aviso.richContent, aviso.mutableContent], [{ image: "https://fotos.prueba.test/c1.jpg" }, true]);
  }

  // Un número que no es de nadie: solo se enteran los que ven todos los locales.
  s.salidas.length = 0;
  await smsDe("+13055550199", "Hola, busco trabajo");
  await s.until(() => avisos().length >= 1, "aviso de número desconocido");
  await enQuince();
  assert.deepEqual(avisos().map((m) => m.to), [telefono("admin")]);
  assert.ok(!("richContent" in avisos()[0]), "sin foto no se pide agregar nada");
});

test("una postulación nueva avisa y abre a esa persona", async () => {
  await s.db.query("INSERT INTO portal_pages (id, slug, brand, role, content, fields) VALUES ('pg', 'prueba', 'yes_71', 'Front / Cashier', '{}', '{}')");
  const token = await s.entrar(jefa.email);
  await s.pedir("POST", "/app/push", { token, body: { token: telefono("admin") } });
  const foto = `data:image/png;base64,${Buffer.from("foto inventada").toString("base64")}`;
  const cv = `data:application/pdf;base64,${Buffer.from("%PDF-1.4 cv inventado").toString("base64")}`;
  const envio = await s.pedir("POST", "/apply/prueba/submit", {
    body: {
      name: "Postulante Inventada", email: "p@prueba.test", phone: "+13055550170", role: "Front / Cashier", consent: true,
      photo_data_url: foto, photo_file_name: "foto.png", resume_data_url: cv, resume_file_name: "cv.pdf"
    }
  });
  assert.equal(envio.status, 200, envio.raw);
  await s.until(() => avisos().length === 1, "aviso de postulación");
  const [aviso] = avisos();
  assert.equal(aviso.title, "Postulante Inventada se postuló");
  assert.ok(aviso.subtitle, "dice el puesto y el local");
  assert.match(aviso.body, /^Entró directo a la página de empleos\n/);
  assert.match(aviso.body, /Mandó su CV/);
  assert.ok(!JSON.stringify([aviso.title, aviso.subtitle, aviso.body]).includes("5550170"), "el teléfono no va en la pantalla bloqueada");
  assert.equal(aviso.data.phone, "+13055550170");
  assert.equal(aviso.categoryId, "cv_llamar");
  assert.equal(aviso.mutableContent, true);
  const bajada = await fetch(aviso.richContent.image);
  assert.equal(await bajada.text(), "foto inventada");
  const persona = await s.until(async () => {
    const resp = await s.pedir("GET", `/app/people/${aviso.data.person_id}`, { token });
    return resp.status === 200 && resp.json.person;
  }, "la persona del aviso");
  assert.equal(persona.name, "Postulante Inventada");
});

test("quien se postuló a los dos Yes le llega y lo ve quien tiene los dos locales", async () => {
  await s.db.query(`INSERT INTO portal_pages (id, slug, brand, role, content, fields) VALUES ('pg2', 'los-dos', 'Yes! Cafe', 'Front / Cashier', '{}',
    '{"locations":{"options":[{"key":"yes_71","label":"Yes 71"},{"key":"yes_pizza","label":"Yes Pizza"}]}}')`);
  const casos = { dos: ["yes_71", "yes_pizza", "campo"], uno: ["yes_71"], otro: ["campo"], todos: [] };
  const quien = {};
  for (const [nombre, locales] of Object.entries(casos)) {
    quien[nombre] = (await encargado(locales)).token;
    await s.pedir("POST", "/app/push", { token: quien[nombre], body: { token: telefono(nombre) } });
  }
  const envio = await s.pedir("POST", "/apply/los-dos/submit", {
    body: { name: "Para Los Dos", email: "d@prueba.test", phone: "+13055550171", role: "Front / Cashier", consent: true, locations: ["yes_71", "yes_pizza"] }
  });
  assert.equal(envio.status, 200, envio.raw);
  await s.until(() => avisos().length >= 2, "avisos a quien ve los dos locales");
  await enQuince();
  assert.deepEqual(avisos().map((m) => m.to).sort(), [telefono("dos"), telefono("todos")].sort());

  const id = avisos()[0].data.person_id;
  const ven = async (token, brand = "") => (await s.pedir("GET", `/app/people?brand=${brand}`, { token })).json.people?.map((p) => p.brand_name);
  for (const brand of ["", "yes_71", "yes_pizza"]) assert.deepEqual(await ven(quien.dos, brand), ["Yes! Cafe (los dos)"], brand);
  assert.deepEqual(await ven(quien.dos, "campo"), []);
  assert.deepEqual(await ven(quien.todos, "yes_71"), ["Yes! Cafe (los dos)"]);
  assert.equal((await s.pedir("GET", `/app/people/${id}`, { token: quien.dos })).status, 200);
  assert.equal((await s.pedir("GET", "/app/today", { token: quien.dos })).json.stores[0].brand_name, "Yes! Cafe (los dos)");
  const decide = await s.pedir("POST", "/admin/cv/status", { token: quien.dos, body: { id, decision: "maybe" } });
  assert.equal(decide.status, 200, decide.raw);

  // Con un solo local, o con otro, sigue sin verlo.
  for (const nombre of ["uno", "otro"]) {
    assert.deepEqual(await ven(quien[nombre]), [], nombre);
    assert.equal((await s.pedir("GET", `/app/people/${id}`, { token: quien[nombre] })).status, 404, nombre);
  }
  const { rows } = await s.db.query("SELECT allowed_brands FROM users WHERE allowed_brands @> '{yes_pizza}'");
  assert.ok(rows.length && rows.every((row) => !row.allowed_brands.includes("yes")), "lo guardado en el usuario no cambia");
});

test("el aviso empieza diciendo de qué link vino", async () => {
  const [lugar] = require("../../config/careers.json").locations;
  await s.db.query("INSERT INTO portal_pages (id, slug, brand, role, content, fields) VALUES ('pg2', $1, $2, 'Camarera', '{}', $3)", [
    lugar.page, lugar.key, JSON.stringify({ role: { options: ["Camarera"] }, locations: { options: [lugar.key] } })
  ]);
  const token = await s.entrar(jefa.email);
  await s.pedir("POST", "/app/push", { token, body: { token: telefono("admin") } });
  // Como lo manda la página de empleos: ?src=craigslist, el link de un local (/join/local/indeed) y sin etiqueta.
  const casos = [
    [{ source: "craigslist" }, "Vino por Craigslist", "Craigslist"],
    [{ source: "indeed", scope_page: lugar.page }, "Vino por Indeed", "Indeed"],
    [{}, "Entró directo a la página de empleos", "Página de empleos"]
  ];
  for (const [i, [link, dice, ficha]] of casos.entries()) {
    const envio = await s.pedir("POST", "/careers/submit", {
      body: {
        ...link, name: `Persona ${i}`, email: `p${i}@prueba.test`, phone: `+1305555018${i}`, consent: true, answers: { __referred: "no" },
        selections: [{ location: lugar.key, roles: ["Camarera"] }]
      }
    });
    assert.equal(envio.status, 200, envio.raw);
    const aviso = await s.until(() => avisos().find((m) => m.title === `Persona ${i} se postuló`), "aviso de postulación");
    assert.equal(aviso.body.split("\n")[0], dice);
    // La ficha dice lo mismo que el aviso.
    const persona = await s.until(async () => (await s.pedir("GET", `/app/people/${aviso.data.person_id}`, { token })).json?.person, "la persona del aviso");
    assert.equal(persona.source_name, ficha);
  }
});

test("si ya llamaron a la persona, el mismo aviso se actualiza sin sonar", async () => {
  await s.db.query("INSERT INTO portal_pages (id, slug, brand, role, content, fields) VALUES ('pg3', 'prueba3', 'yes_71', 'Front / Cashier', '{}', '{}')");
  const admin = await s.entrar(jefa.email);
  const dueño = await encargado(["yes_71"]);
  const otro = await encargado(["campo"]);
  await s.pedir("POST", "/app/push", { token: admin, body: { token: telefono("admin") } });
  await s.pedir("POST", "/app/push", { token: dueño.token, body: { token: telefono("dueno") } });
  await s.pedir("POST", "/app/push", { token: otro.token, body: { token: telefono("otro") } });
  const envio = await s.pedir("POST", "/apply/prueba3/submit", {
    body: { name: "Llamada Inventada", email: "l@prueba.test", phone: "+13055550190", role: "Front / Cashier", consent: true, source: "indeed" }
  });
  assert.equal(envio.status, 200, envio.raw);
  await s.until(() => avisos().length === 2, "los dos avisos");
  const [primero] = avisos();
  assert.equal(primero.sound, "default");
  assert.ok(primero.collapseId && primero.collapseId.length <= 64);
  const id = primero.data.person_id;
  await s.until(async () => (await s.pedir("GET", `/app/people/${id}`, { token: admin })).status === 200, "la persona");

  // Quien se anota después no recibió el original: no le tiene que aparecer uno de la nada.
  const nuevo = await encargado(["yes_71"]);
  await s.pedir("POST", "/app/push", { token: nuevo.token, body: { token: telefono("nuevo") } });

  const nuevos = async (cuantos, que) => {
    const lista = await s.until(() => avisos().length >= cuantos && avisos(), que);
    await enQuince();
    assert.equal(avisos().length, cuantos, que);
    s.salidas.length = 0;
    return lista;
  };
  const renglon = (aviso) => aviso.body.split("\n")[0];
  s.salidas.length = 0;

  // Llama uno: se enteran los dos.
  const llamada = await s.pedir("POST", `/app/people/${id}/call`, { token: dueño.token, body: { from_notice: "1", sure: "1" } });
  assert.equal(llamada.status, 200, llamada.raw);
  const { sid } = twilio("Calls")[0];
  const llamo = await nuevos(2, "ya llamó");
  assert.deepEqual(llamo.map((m) => m.to).sort(), [telefono("admin"), telefono("dueno")]);
  for (const aviso of llamo) {
    assert.match(renglon(aviso), /^HRBOT ya llamó \(\d\d\/\d\d, \d{1,2}:\d\d (am|pm)\)$/);
    assert.match(aviso.body, /\nVino por Indeed\n/);
    assert.deepEqual([aviso.collapseId, aviso.title, aviso.categoryId], [primero.collapseId, primero.title, primero.categoryId]);
    assert.deepEqual([aviso.sound, aviso.interruptionLevel, aviso.data.update], [undefined, "passive", true]);
  }

  // No atendió: se vuelve a actualizar, una sola vez aunque Twilio avise dos.
  const twilioDice = (estado) => s.pedir("POST", "/call-status", { body: { CallSid: sid, CallStatus: estado, To: "+13055550190" } });
  await twilioDice("no-answer");
  await twilioDice("no-answer");
  const nadie = await nuevos(2, "no contestó");
  assert.match(renglon(nadie[0]), /^HRBOT llamó y no contestó \(/);

  // Uno lo tocó: iPhone ya lo sacó de su lista. La segunda llamada sale desde el panel web.
  assert.equal((await s.pedir("POST", "/app/push/opened", { token: admin, body: { person_id: id } })).status, 200);
  const web = (await s.pedir("POST", "/admin/login", { body: { email: jefa.email, password: "clave-de-prueba" } })).json.token;
  const panel = await s.pedir("POST", "/call", { token: web, body: { to: "+13055550190", brand: "yes_71", role: "Front / Cashier", applicant: "Llamada Inventada", cv_id: id, cv_summary: "Inventado" } });
  assert.equal(panel.status, 200, panel.raw);
  const otraVez = await nuevos(1, "ya llamó otra vez");
  assert.equal(otraVez[0].to, telefono("dueno"));
  assert.match(renglon(otraVez[0]), /^HRBOT ya llamó \(/);
});

test("el aviso actualizado dice cómo terminó la llamada", () => {
  const at = Date.parse("2026-12-29T18:05:00Z");
  assert.equal(callStatus({ at }), "HRBOT ya llamó (12/29, 1:05 pm)");
  assert.equal(callStatus({ at, ended: true, outcome: "NO_ANSWER", score: null }), "HRBOT llamó y no contestó (12/29, 1:05 pm)");
  assert.equal(callStatus({ at, ended: true, outcome: "", score: 82 }), "HRBOT ya hizo la entrevista: 82 puntos");
  assert.equal(callStatus({ at, ended: true, outcome: "HUNG_UP", score: null }), "HRBOT llamó, pero no se completó la entrevista (12/29, 1:05 pm)");
  // Falló la transcripción, no la entrevista.
  assert.equal(callStatus({ at, ended: true, outcome: "TRANSCRIPTION_FAILED", score: null }), "HRBOT ya llamó (12/29, 1:05 pm)");
});

test("los nombres de dónde vino se leen bien", () => {
  for (const [marca, nombre] of [
    ["careers-craigslist", "Craigslist"], ["portal:campo:careers-craigslist", "Craigslist"], ["portal:campo:indeed", "Indeed"],
    ["miami.craigslist.org", "Craigslist"], ["miami-craigslist-org", "Craigslist"], ["www-indeed-com", "Indeed"], ["careers-qr-local", "QR del local"],
    ["careers", "Página de empleos"], ["direct", "Página de empleos"], ["portal:campo", "Página de empleos"], ["volante_71", "Volante 71"]
  ]) assert.equal(sourceName(marca), nombre, marca);
  assert.equal(cameFrom("careers-volante_71"), "Vino por Volante 71");
  for (const directo of ["", null, undefined, "careers", "direct"]) assert.equal(cameFrom(directo), "Entró directo a la página de empleos");
});

test("el aviso cuenta lo que se sabe, corto y sin datos de contacto", () => {
  const page = { questions: [
    { id: "exp", label: { es: "Experiencia", en: "Experience" } },
    { id: "otro", label: { es: "Otro contacto" } },
    { id: "vacia", label: { es: "Nada" } }
  ] };
  const aviso = applicationNotice({
    application: {
      name: "Ana Inventada", source: "indeed", resume_url: "/uploads/cv.pdf",
      roles: [{ key: "cashier", label: { es: "Caja", en: "Cashier" } }, "Cocina"],
      locations: [{ key: "yes_71", label: "Yes 71" }],
      answers: { exp: "Dos años en\nun café", otro: "llamame al (305) 555-0111", __referred: "yes", __referred_by: "Luis" }
    },
    page, role: "Caja", brand: "Yes 71"
  });
  assert.deepEqual(aviso, {
    title: "Ana Inventada se postuló",
    subtitle: "Caja · Yes 71",
    body: "Vino por Indeed\nPuestos: Caja, Cocina\nExperiencia: Dos años en un café\nReferido por Luis\nMandó su CV"
  });
  assert.deepEqual(applicationNotice({ application: {} }), { title: "Nueva postulación", subtitle: "", body: "Entró directo a la página de empleos\nNo mandó CV" });
  assert.deepEqual(interviewNotice({ name: "Ana Inventada", score: 82, recommendation: "advance", summary: "Tiene experiencia." }), {
    title: "Entrevista de Ana Inventada", subtitle: "82 puntos · Avanzar", body: "Tiene experiencia."
  });
  assert.equal(interviewNotice({ score: "", recommendation: "", summary: "" }).subtitle, "");
  // Apple no acepta avisos de más de 4 KB.
  assert.ok(messageNotice({ from: "Ana", text: "a".repeat(5000) }).body.length <= 320);
});

test("no avisa a sesiones cerradas, claves cambiadas ni al que estaba antes en el teléfono", async () => {
  await s.cv({ id: "c1" });
  const cerrada = await encargado([]);
  await s.pedir("POST", "/app/push", { token: cerrada.token, body: { token: telefono("cerrada") } });
  await s.pedir("POST", "/app/logout", { token: cerrada.token });
  const cambiada = await encargado([]);
  await s.pedir("POST", "/app/push", { token: cambiada.token, body: { token: telefono("cambiada") } });
  await s.cambiarClave(cambiada.id, "otra");
  const antes = await encargado([]);
  await s.pedir("POST", "/app/push", { token: antes.token, body: { token: telefono("mismo") } });
  const ahora = await encargado([]);
  await s.pedir("POST", "/app/push", { token: ahora.token, body: { token: telefono("mismo") } });

  await smsDe("+13055550111", "Hola");
  await s.until(() => avisos().length >= 1, "aviso");
  await enQuince();
  assert.deepEqual(avisos().map((m) => m.to), [telefono("mismo")]);
  assert.equal((await s.pedir("GET", "/app/me", { token: antes.token })).json.push.registered, false);
});

test("si Expo dice que el teléfono ya no existe, no se le vuelve a mandar", async () => {
  await s.cv({ id: "c1" });
  const token = await s.entrar(jefa.email);
  assert.equal((await s.pedir("POST", "/app/push", { token, body: { token: "cualquier-cosa" } })).status, 400);
  await s.pedir("POST", "/app/push", { token, body: { token: telefono("viejo") } });
  s.expoContesta(() => ({ status: "error", details: { error: "DeviceNotRegistered" } }));
  await smsDe("+13055550111", "Hola");
  await s.until(async () => (await s.pedir("GET", "/app/me", { token })).json.push.registered === false, "que lo olvide");
});
