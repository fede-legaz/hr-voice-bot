"use strict";

// Los puestos, juntando las muchas formas en que están escritos ("Front / Cashier", "cajera",
// "Cashier PM") en una sola, con el nombre que se ve en la página de empleos. Gana el primero que coincide.
const POSITIONS = [
  ["hostess", "Hostess", /\bhost|anfitrion/],
  ["barista", "Barista", /barista/],
  ["caja", "Caja / Front", /cashier|cajer|\bcaja\b|\bfront\b/],
  ["pizzero", "Pizzero", /pizz/],
  ["lavaplatos", "Lavaplatos", /\bdish|lavaplat|lavacop/],
  ["prep", "Prep cook", /\bprep/],
  ["food_truck", "Food truck", /food ?truck/],
  ["parrilla", "Parrillero", /parrill/],
  ["cocina", "Cocinero", /cook|cocin|\bchef\b/],
  ["bartender", "Bartender", /bartender|barman/],
  ["salon", "Server / Runner", /server|runner|camarer|meser|\bmoz[oa]\b|waiter|waitress/],
  ["mantenimiento", "Mantenimiento", /manten|mainten|handyman/]
];

const plain = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** El puesto escrito de una forma cualquiera → { key, name }. Uno que no está en la lista queda con su propio nombre; vacío, null. */
function positionOf(written) {
  const text = plain(written);
  if (!text || text === "general") return null;
  const known = POSITIONS.find(([, , is]) => is.test(text));
  if (known) return { key: known[0], name: known[1] };
  const name = String(written).replace(/[_\s]+/g, " ").trim();
  return { key: text.replace(/ /g, "_"), name: name[0].toUpperCase() + name.slice(1) };
}

/** Todos los puestos de una persona, sin repetir y con el principal primero.
 *  `chosen`: los que marcó en la página de empleos. En `role` queda guardado solo el primero. */
function positionsOf(rows) {
  const found = new Map();
  const add = (position) => position && !found.has(position.key) && found.set(position.key, position);
  for (const row of rows) add(positionOf(row.role) || positionOf(row.role_key));
  for (const row of rows) String(row.chosen || "").split(",").map(positionOf).forEach(add);
  return [...found.values()];
}

module.exports = { positionOf, positionsOf };
