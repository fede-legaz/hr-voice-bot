"use strict";

// De dónde vino el candidato, dicho en criollo. Los nombres son los mismos que
// muestra el panel web en la columna Fuente.

const NAMES = {
  craigslist: "Craigslist",
  indeed: "Indeed",
  instagram: "Instagram",
  ig: "Instagram",
  facebook: "Facebook",
  fb: "Facebook",
  tiktok: "TikTok",
  whatsapp: "WhatsApp",
  google: "Google",
  linkedin: "LinkedIn",
  ziprecruiter: "ZipRecruiter",
  glassdoor: "Glassdoor",
  qr: "QR",
  "qr-local": "QR del local",
  "google-jobs": "Google for Jobs",
  chatgpt: "ChatGPT",
  perplexity: "Perplexity",
  claude: "Claude",
  gemini: "Gemini",
  copilot: "Copilot",
  bing: "Bing",
  yahoo: "Yahoo",
  duckduckgo: "DuckDuckGo",
  x: "X (Twitter)",
  youtube: "YouTube",
  reddit: "Reddit",
  nextdoor: "Nextdoor"
};

const PORTAL = "Página de empleos";

function tagName(tag) {
  const raw = String(tag || "").trim();
  const key = raw.toLowerCase();
  if (!raw || key === "direct") return PORTAL;
  if (NAMES[key]) return NAMES[key];
  // Sin etiqueta en el link queda el sitio de donde salió: "miami.craigslist.org".
  const site = key.match(/^(?:.*[.-])?([a-z]+)[.-](?:com|org|net)$/);
  if (site && NAMES[site[1]]) return NAMES[site[1]];
  const words = raw.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function sourceName(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  // La página de empleos marca "careers" o "careers-craigslist". En el aviso llega sin el "portal:" adelante.
  const careers = raw.match(/^(?:portal:[^:]+:)?careers(?:-(.+))?$/i);
  if (careers) return tagName(careers[1]);
  const portal = raw.match(/^portal:([^:]+)(?::(.+))?$/i);
  if (portal) return tagName(portal[2]);
  // Los que se cargan a mano en el panel quedan con el nombre del archivo.
  if (/\.(pdf|png|jpe?g|heic|webp|docx?)$/i.test(raw)) return "Cargado a mano";
  return tagName(raw);
}

// Para los avisos: siempre dice algo, también cuando el link no tenía etiqueta.
function cameFrom(value) {
  const name = sourceName(value) || PORTAL;
  return name === PORTAL ? "Entró directo a la página de empleos" : `Vino por ${name}`;
}

module.exports = { cameFrom, sourceName };
