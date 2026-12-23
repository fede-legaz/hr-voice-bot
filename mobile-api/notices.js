"use strict";

// Qué dice cada aviso del iPhone. Solo textos: a quién le llega lo decide push.js.
// Se ven con el teléfono bloqueado, así que acá no va ni el teléfono ni el correo del candidato.

const { sourceName } = require("./sources");

const BODY = 320;
const LINE = 90;
const ANSWERS = 3;
const PRIVATE = /@|(?:\d[\s().-]*){7,}/;

const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const cut = (value, max) => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value);

// Puestos, locales y preguntas del portal: texto suelto, o { key, label } con label en dos idiomas.
function label(item) {
  if (!item || typeof item !== "object") return clean(item);
  const text = item.label && typeof item.label === "object" ? item.label.es || item.label.en : item.label;
  return clean(text || item.key || item.value);
}

const several = (list) => {
  const names = [...new Set((Array.isArray(list) ? list : []).map(label).filter(Boolean))];
  return names.length > 1 ? names.join(", ") : "";
};

function applicationNotice({ application, page, role = "", brand = "" }) {
  const answers = application.answers || {};
  const name = clean(application.name);
  const roles = several(application.roles);
  const places = several(application.locations);
  const lines = [];
  if (roles) lines.push(`Puestos: ${roles}`);
  if (places) lines.push(`Locales: ${places}`);
  let told = 0;
  for (const question of Array.isArray(page?.questions) ? page.questions : []) {
    const value = clean(answers[question?.id]);
    if (!value || PRIVATE.test(value) || told >= ANSWERS) continue;
    lines.push(`${label(question)}: ${value}`);
    told += 1;
  }
  if (answers.__referred === "yes" && answers.__referred_by) lines.push(`Referido por ${clean(answers.__referred_by)}`);
  const sent = application.resume_url ? "Mandó su CV" : "No mandó CV";
  const from = application.source ? sourceName(application.source) : "";
  lines.push(from ? `${sent}. Vino por ${from}.` : `${sent}.`);
  return {
    title: name ? `${cut(name, 60)} se postuló` : "Nueva postulación",
    subtitle: [role, brand].map(clean).filter(Boolean).join(" · "),
    body: cut(lines.map((line) => cut(line, LINE)).join("\n"), BODY)
  };
}

const ADVICE = { advance: "Avanzar", reject: "No avanzar" };

function interviewNotice({ name, score, recommendation, summary }) {
  const known = score !== "" && score !== null && score !== undefined;
  return {
    title: `Entrevista de ${cut(clean(name) || "un candidato", 60)}`,
    subtitle: [known ? `${score} puntos` : "", recommendation ? ADVICE[recommendation] || "Revisar" : ""].filter(Boolean).join(" · "),
    body: cut(clean(summary), BODY) || "Tocá para ver cómo le fue."
  };
}

const messageNotice = ({ from, text }) => ({ title: from, body: cut(clean(text), BODY) });

module.exports = { applicationNotice, interviewNotice, messageNotice };
