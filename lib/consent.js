"use strict";

// Permiso para grabar. Florida exige el de todos los que hablan, así que la única
// respuesta que habilita la grabación es un sí claro: si aparece un "no", una duda
// o cualquier palabra que no se conoce, no es un sí y se vuelve a preguntar.

const CORE_YES = new Set([
  "si", "yes", "yeah", "yep", "yup", "ok", "okay", "dale", "claro", "sure", "acepto",
  "adelante", "acuerdo", "bien", "agree", "absolutely", "correcto", "fine"
]);

// Palabras que acompañan a un sí sin cambiarle el sentido.
const FILLER = new Set([
  "de", "esta", "estoy", "me", "parece", "muy", "por", "supuesto", "pueden", "puede",
  "podes", "grabar", "graben", "grabe", "la", "llamada", "gracias", "todo", "perfecto", "senorita",
  "of", "course", "that", "thats", "it", "its", "you", "can", "may", "record", "the", "call",
  "please", "thank", "thanks", "i", "go", "ahead", "with", "this", "hola", "hello", "hi", "uh", "um", "eh"
]);

const NO_ONLY = new Set([
  "no", "nop", "nope", "nah", "gracias", "thanks", "thank", "you", "prefiero", "que", "quiero",
  "grabar", "graben", "grabe", "acepto", "i", "dont", "do", "not", "want", "to", "record", "negativo"
]);

function words(speech) {
  return String(speech || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

// "yes" | "no" | "unclear". La tecla vale más que lo que se entendió de la voz.
function readConsent({ speech = "", digits = "" } = {}) {
  const key = String(digits || "").trim();
  if (key === "1") return "yes";
  if (key === "2") return "no";
  if (key) return "unclear";
  const said = words(speech);
  if (!said.length) return "unclear";
  const negative = said.some((word) => ["no", "nop", "nope", "nah", "not", "dont", "negativo"].includes(word));
  if (negative) return said.every((word) => NO_ONLY.has(word)) ? "no" : "unclear";
  const clear = said.some((word) => CORE_YES.has(word))
    && said.every((word) => CORE_YES.has(word) || FILLER.has(word));
  return clear ? "yes" : "unclear";
}

module.exports = { readConsent, words };
