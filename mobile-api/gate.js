"use strict";

// La puerta de la app: qué rutas del panel puede usar y sobre qué candidatos.
//
// Un token de la app NO sirve para todo el panel. Entra a /app/* y a esta lista
// corta de rutas que ya existían; cualquier otra contesta 403. Y como varias de
// esas rutas no miran el local del candidato, acá se revisa antes de dejar pasar:
// quien tiene asignado un local no puede tocar a nadie de otro.
//
// Las sesiones del panel web no pasan por acá: para ellas no cambia nada.

const ID = "([^/]+)";

const ROUTES = [
  { method: "POST", path: /^\/admin\/cv\/status$/, cvs: ["body.ids", "body.id"] },
  { method: "POST", path: new RegExp(`^/admin/cv/${ID}/(?:trial|trial-review|scheduled-call)$`), cvs: ["param", "body.ids"] },
  { method: "POST", path: new RegExp(`^/admin/calls/${ID}/notes$`), calls: ["param", "body.callIds"] },
  { method: "GET", path: new RegExp(`^/admin/calls/${ID}/audio$`), calls: ["param"] },
  { method: "GET", path: /^\/admin\/messages\/thread$/, contact: "query.phone" },
  { method: "POST", path: /^\/admin\/messages\/(?:send|override)$/, contact: "body.to" },
  { method: "POST", path: new RegExp(`^/admin/onboarding/${ID}/(?:send-sms|hire)$`), onboarding: ["param"] }
];

// Las conversaciones se piden solo por teléfono. Si además viniera un candidato, el
// servidor miraría el local de ese candidato y mostraría la charla del otro teléfono.
const CONTACT_FIELDS = ["cv_id", "cvId", "phone", "to"];

class BadIds extends Error {}

function hasOnly(req, field) {
  const [where, name] = field.split(".");
  const source = req[where] || {};
  if (typeof source[name] !== "string" || !source[name].trim()) return false;
  return CONTACT_FIELDS.every((other) => other === name || source[other] === undefined);
}

function collectIds(req, param, sources) {
  const out = [];
  for (const source of sources || []) {
    let value;
    if (source === "param") value = param;
    else {
      const [where, field] = source.split(".");
      value = req[where]?.[field];
    }
    if (value === undefined || value === null || value === "") continue;
    const list = Array.isArray(value) ? value : [value];
    for (const item of list) {
      if (item === "" || item === null || item === undefined) continue;
      // Una lista adentro de otra pasaría el control y la base igual la abriría.
      if (typeof item !== "string" || item.length > 200) throw new BadIds();
      out.push(item);
    }
  }
  return [...new Set(out)];
}

function createGate({ query, brandKey }) {
  async function allBelong(kind, ids, allowed) {
    if (!ids.length) return true;
    let brands;
    if (kind === "onboarding") {
      const result = await query("SELECT id, brand FROM onboarding_profiles WHERE id = ANY($1)", [ids]);
      brands = new Map(result.rows.map((row) => [row.id, row.brand ? brandKey(row.brand) : ""]));
    } else {
      const [table, column] = kind === "cvs" ? ["cvs", "id"] : ["calls", "call_sid"];
      const result = await query(`SELECT ${column} AS id, brand_key FROM ${table} WHERE ${column} = ANY($1)`, [ids]);
      brands = new Map(result.rows.map((row) => [row.id, row.brand_key || ""]));
    }
    return ids.every((id) => allowed.includes(brands.get(id)));
  }

  // Devuelve null si puede pasar, o { status, error } si no.
  return async function check(req) {
    const path = req.path || "";
    for (const route of ROUTES) {
      if (route.method !== req.method) continue;
      const match = path.match(route.path);
      if (!match) continue;
      let param = "";
      try {
        param = match[1] ? decodeURIComponent(match[1]).trim() : "";
      } catch {
        return { status: 400, error: "bad_request" };
      }
      try {
        if (route.contact && !hasOnly(req, route.contact)) throw new BadIds();
        const allowed = req.appAuth.allowedBrands;
        for (const kind of ["cvs", "calls", "onboarding"]) {
          const ids = collectIds(req, param, route[kind]);
          if (!Array.isArray(allowed) || !allowed.length) continue;
          if (!(await allBelong(kind, ids, allowed))) return { status: 403, error: "brand_not_allowed" };
        }
      } catch (err) {
        if (err instanceof BadIds) return { status: 400, error: "bad_request" };
        throw err;
      }
      return null;
    }
    return { status: 403, error: "not_available_in_app" };
  };
}

module.exports = { createGate };
