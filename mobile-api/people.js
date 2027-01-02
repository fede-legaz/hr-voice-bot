"use strict";

// Arma "personas" a partir de las postulaciones (cvs) y las entrevistas (calls).
//
// Usa la misma regla que el panel web: mismo local + mismo puesto + mismo teléfono
// es una sola persona, aunque se haya postulado tres veces. Las acciones se aplican
// a todas sus postulaciones (ids).

const { keysOf } = require("../lib/shared-stores");
const { positionsOf } = require("./positions");

const TIMEZONE = "America/New_York";
const DAY_MS = 86400000;
const WINDOW_ROWS = 3000;
const SEARCH_ROWS = 400;

// Hasta cuándo algo sigue siendo "pendiente" en la pantalla de Hoy. Más viejo que
// esto se encuentra en Postulantes, pero no se junta en la pila de cosas por hacer.
const NEW_DAYS = 14;
const INTERVIEW_DAYS = 21;
const TRIAL_REVIEW_DAYS = 45;
const MESSAGE_DAYS = 14;

const STAGES = ["nuevo", "no_contesto", "entrevistado", "aprobado", "indeciso", "contratado", "descartado"];
const FILTERS = [...STAGES, "prueba", "todos"];

// Los puestos que marcó en la página de empleos: el encabezado que arma buildCvText en portal/index.js.
// Atado al principio para no confundirlo con algo que diga un CV.
const CHOSEN = String.raw`^Name: [^\n]*\n(?:Email: [^\n]*\n)?(?:Phone: [^\n]*\n)?Roles: ([^\n]*)`;

const OUTCOME_TEXT = {
  NO_ANSWER: "No contestó",
  DECLINED_RECORDING: "No aceptó la grabación",
  CONSENT_TIMEOUT: "No respondió si aceptaba la grabación",
  NO_SPEECH: "Atendió pero no habló",
  HUNG_UP: "Cortó la llamada",
  CALL_DISCONNECTED: "Se cortó la llamada",
  TRANSCRIPTION_FAILED: "No se pudo escuchar el audio"
};

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

function dayKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dayFormat.format(date);
}

function iso(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function ms(value) {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function digits(value) {
  return String(value || "").replace(/\D+/g, "");
}

function likePattern(value) {
  return `%${String(value).replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

function groupKey(row) {
  const place = `${row.brand_key || ""}|${row.role_key || ""}`;
  const phone = digits(row.phone);
  if (phone) return `p:${place}|${phone}`;
  const name = String(row.applicant || "").toLowerCase().trim();
  return name ? `a:${place}|${name}` : `i:${row.id}`;
}

function isInterview(call) {
  if (call.score !== null && call.score !== undefined) return true;
  return !call.outcome && !!String(call.summary || "").trim();
}

function stageOf({ decision, calls, interview }) {
  if (decision === "hired") return "contratado";
  if (decision === "declined") return "descartado";
  if (decision === "approved") return "aprobado";
  if (decision === "maybe") return "indeciso";
  if (interview) return "entrevistado";
  return calls.length ? "no_contesto" : "nuevo";
}

function trialState(person, now) {
  if (!person.trial_at) return "";
  if (["hired", "rejected"].includes(person.trial_status) || ["contratado", "descartado"].includes(person.stage)) {
    return "cerrada";
  }
  if (ms(person.trial_at) > now) return "agendada";
  // "Más tiempo" en el panel corre la revisión 48 horas: hasta entonces no se vuelve a preguntar.
  if (person.trial_status === "pending" && ms(person.trial_follow_up_at) > now) return "en_espera";
  return "por_decidir";
}

// rows: postulaciones, de la más nueva a la más vieja. calls: entrevistas, igual.
function buildPeople(rows, calls, { now = Date.now(), active = null } = {}) {
  const groups = new Map();
  const byCv = new Map();
  const byPhone = new Map();
  for (const row of rows) {
    const key = groupKey(row);
    let group = groups.get(key);
    if (!group) {
      group = { rows: [], calls: [] };
      groups.set(key, group);
    }
    group.rows.push(row);
    byCv.set(row.id, group);
    const phone = digits(row.phone);
    if (phone) {
      const phoneKey = `${row.brand_key || ""}|${phone}`;
      if (!byPhone.has(phoneKey)) byPhone.set(phoneKey, []);
      if (!byPhone.get(phoneKey).includes(group)) byPhone.get(phoneKey).push(group);
    }
  }
  for (const call of calls) {
    let group = call.cv_id ? byCv.get(call.cv_id) : null;
    if (!group && !call.cv_id) {
      const options = byPhone.get(`${call.brand_key || ""}|${digits(call.phone)}`) || [];
      group = options.find((option) => option.rows[0].role_key === call.role_key) || (options.length === 1 ? options[0] : null);
    }
    if (group) group.calls.push(call);
  }

  const people = [];
  for (const group of groups.values()) {
    const [latest] = group.rows;
    const pick = (field) => group.rows.find((row) => row[field])?.[field] || "";
    const latestOf = (field) => group.rows.reduce((best, row) => (ms(row[field]) > ms(best) ? row[field] : best), "");
    const trialRow = group.rows.find((row) => row.trial_at) || null;
    const interview = group.calls.find(isInterview) || null;
    const lastCall = group.calls[0] || null;
    const live = active ? group.rows.map((row) => active(row)).find(Boolean) || null : null;
    const person = {
      id: latest.id,
      ids: group.rows.map((row) => row.id),
      name: String(latest.applicant || pick("applicant") || "").trim(),
      phone: latest.phone || "",
      brand: latest.brand || "",
      brand_key: latest.brand_key || "",
      role: latest.role || "",
      role_key: latest.role_key || "",
      positions: positionsOf(group.rows),
      photo: pick("cv_photo_url"),
      source: latest.source || "",
      applied_at: iso(latest.created_at),
      times_applied: group.rows.length,
      decision: pick("decision"),
      onboarding_id: pick("onboarding_id"),
      scheduled_call_at: iso(latestOf("scheduled_call_at")),
      trial_at: iso(trialRow?.trial_at),
      trial_status: trialRow?.trial_follow_up_status || "",
      trial_follow_up_at: iso(trialRow?.trial_follow_up_at),
      has_text: group.rows.some((row) => row.has_text),
      // La postulación con la que HRBOT puede llamar: sin texto, la llamada programada falla y se reintenta para siempre.
      call_id: group.rows.find((row) => row.has_text)?.id || "",
      calls: group.calls.length,
      last_call_at: iso(lastCall?.created_at),
      last_outcome: lastCall ? OUTCOME_TEXT[lastCall.outcome] || (isInterview(lastCall) ? "" : "Entrevista incompleta") : "",
      interview_id: interview?.call_sid || "",
      interview_at: iso(interview?.created_at),
      score: interview?.score ?? null,
      recommendation: String(interview?.recommendation || "").toLowerCase(),
      in_call: live || ""
    };
    person.stage = stageOf({ decision: person.decision, calls: group.calls, interview });
    person.trial_state = trialState(person, now);
    people.push(person);
  }
  return people;
}

function matchesFilter(person, filter) {
  if (!filter || filter === "todos") return true;
  if (filter === "prueba") return ["agendada", "por_decidir", "en_espera"].includes(person.trial_state);
  return person.stage === filter;
}

function countStages(people) {
  const counts = Object.fromEntries(FILTERS.map((filter) => [filter, 0]));
  for (const person of people) {
    for (const filter of FILTERS) if (matchesFilter(person, filter)) counts[filter] += 1;
  }
  return counts;
}

const hasPosition = (person, key) => !key || person.positions.some((position) => position.key === key);

// Cuántas personas hay de cada puesto, de más a menos. Quien marcó dos puestos cuenta en los dos, porque sale en los dos.
function countPositions(people) {
  const found = new Map();
  for (const { key, name } of people.flatMap((person) => person.positions)) {
    if (!found.has(key)) found.set(key, { key, name, count: 0 });
    found.get(key).count += 1;
  }
  return [...found.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

// Cuántas hay en cada local. Quien eligió los dos Yes cuenta en los dos, igual que al filtrar.
function countStores(people, stores) {
  return Object.fromEntries(
    stores.map((store) => {
      const keys = keysOf(store);
      return [store, people.filter((person) => keys.includes(person.brand_key)).length];
    })
  );
}

function within(value, days, now) {
  const time = ms(value);
  return time > 0 && time >= now - days * DAY_MS;
}

// Lo que hay que mirar hoy, en el orden en que conviene resolverlo.
function buildToday(people, now = Date.now()) {
  const today = dayKey(now);
  const newest = (field) => (a, b) => ms(b[field]) - ms(a[field]);
  const oldest = (field) => (a, b) => ms(a[field]) - ms(b[field]);
  const nuevos = people.filter((p) => p.stage === "nuevo" && within(p.applied_at, NEW_DAYS, now)).sort(newest("applied_at"));
  const entrevistas = people
    .filter((p) => p.stage === "entrevistado" && !p.trial_at && within(p.interview_at, INTERVIEW_DAYS, now))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || ms(b.interview_at) - ms(a.interview_at));
  const pruebasHoy = people
    .filter((p) => p.trial_at && dayKey(p.trial_at) === today && p.trial_state !== "cerrada")
    .sort(oldest("trial_at"));
  const pruebasPorDecidir = people
    .filter((p) => p.trial_state === "por_decidir" && dayKey(p.trial_at) !== today && within(p.trial_at, TRIAL_REVIEW_DAYS, now))
    .sort(oldest("trial_at"));
  const llamadas = people
    .filter((p) => p.scheduled_call_at && dayKey(p.scheduled_call_at) === today)
    .sort(oldest("scheduled_call_at"));

  const stores = new Map();
  const add = (list, field) => {
    for (const person of list) {
      const key = person.brand_key || "general";
      if (!stores.has(key)) stores.set(key, { brand_key: key, nuevos: 0, entrevistas: 0, pruebas: 0 });
      stores.get(key)[field] += 1;
    }
  };
  add(nuevos, "nuevos");
  add(entrevistas, "entrevistas");
  add([...pruebasHoy, ...pruebasPorDecidir], "pruebas");

  // Mediodía UTC de cada fecha: así el cambio de hora no repite ni saltea un día.
  const noon = ms(`${today}T12:00:00Z`);
  const week = [];
  for (let i = 6; i >= 0; i -= 1) week.push({ date: new Date(noon - i * DAY_MS).toISOString().slice(0, 10), count: 0 });
  const byDate = new Map(week.map((day) => [day.date, day]));
  for (const person of people) {
    const day = byDate.get(dayKey(person.applied_at));
    if (day) day.count += 1;
  }

  return {
    nuevos,
    entrevistas,
    pruebas_hoy: pruebasHoy,
    pruebas_por_decidir: pruebasPorDecidir,
    llamadas,
    stores: [...stores.values()].sort(
      (a, b) => b.nuevos + b.entrevistas + b.pruebas - (a.nuevos + a.entrevistas + a.pruebas)
    ),
    week
  };
}

function createPeopleReader({ query, collectActiveCalls, attachActiveCall }) {
  async function load({ allowedBrands, brandKey = "", search = "", ids = null }) {
    const allowed = Array.isArray(allowedBrands) ? allowedBrands : [];
    const where = [];
    const values = [];
    const bind = (value) => {
      values.push(value);
      return `$${values.length}`;
    };
    if (allowed.length) where.push(`brand_key = ANY(${bind(allowed)})`);
    if (brandKey) where.push(`brand_key = ANY(${bind(keysOf(brandKey))})`);
    if (ids) where.push(`id = ANY(${bind(ids)})`);
    const text = String(search || "").trim().toLowerCase();
    if (text) {
      const name = bind(likePattern(text));
      const phone = digits(text);
      where.push(
        phone.length >= 3
          ? `(LOWER(applicant) LIKE ${name} OR phone LIKE ${bind(likePattern(phone))})`
          : `LOWER(applicant) LIKE ${name}`
      );
    }
    const cvs = await query(
      `SELECT id, created_at, brand, brand_key, role, role_key, applicant, phone, cv_photo_url,
              (COALESCE(cv_text, '') <> '') AS has_text,
              scheduled_call_at, trial_at, trial_follow_up_status, trial_follow_up_at,
              decision, onboarding_id, source, substring(cv_text from '${CHOSEN}') AS chosen
       FROM cvs
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY created_at DESC, id
       LIMIT ${text ? SEARCH_ROWS : WINDOW_ROWS}`,
      values
    );
    const rows = cvs.rows;
    if (!rows.length) return [];
    const callValues = [rows.map((row) => row.id), [...new Set(rows.map((row) => row.phone).filter(Boolean))]];
    let callScope = "";
    if (allowed.length) {
      callValues.push(allowed);
      callScope = "AND brand_key = ANY($3)";
    }
    const calls = await query(
      `SELECT call_sid, created_at, brand_key, role_key, phone, cv_id, score, recommendation, outcome, outcome_detail,
              LEFT(summary, 1) AS summary
       FROM calls
       WHERE (cv_id = ANY($1) OR (COALESCE(cv_id, '') = '' AND phone = ANY($2))) ${callScope}
       ORDER BY created_at DESC`,
      callValues
    );
    const index = collectActiveCalls(allowed);
    const active = (row) =>
      attachActiveCall({ ...row, brandKey: row.brand_key, roleKey: row.role_key }, index).active_call_status || "";
    return buildPeople(rows, calls.rows, { active });
  }

  // Una persona entera a partir de cualquiera de sus postulaciones.
  async function loadOne(id, allowedBrands) {
    const found = await query("SELECT id, brand_key, role_key, phone, applicant FROM cvs WHERE id = $1 LIMIT 1", [id]);
    const row = found.rows[0];
    if (!row) return null;
    const allowed = Array.isArray(allowedBrands) ? allowedBrands : [];
    if (allowed.length && !allowed.includes(row.brand_key)) return null;
    const same = row.phone
      ? await query(
          `SELECT id FROM cvs
           WHERE COALESCE(brand_key, '') = $1 AND COALESCE(role_key, '') = $2 AND phone = $3
           ORDER BY created_at DESC LIMIT 50`,
          [row.brand_key || "", row.role_key || "", row.phone]
        )
      : { rows: [{ id: row.id }] };
    const people = await load({ allowedBrands: allowed, ids: [...new Set([row.id, ...same.rows.map((item) => item.id)])] });
    return people.find((person) => person.ids.includes(row.id)) || null;
  }

  return { load, loadOne };
}

module.exports = {
  TIMEZONE,
  FILTERS,
  MESSAGE_DAYS,
  OUTCOME_TEXT,
  buildPeople,
  buildToday,
  countPositions,
  countStages,
  countStores,
  createPeopleReader,
  dayKey,
  hasPosition,
  iso,
  matchesFilter,
  within
};
