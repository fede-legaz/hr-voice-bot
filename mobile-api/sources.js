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
  const words = raw.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function sourceName(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const careers = raw.match(/^portal:[^:]+:careers(?:-(.+))?$/i);
  if (careers) return tagName(careers[1]);
  const portal = raw.match(/^portal:([^:]+)(?::(.+))?$/i);
  if (portal) return tagName(portal[2]);
  // Los que se cargan a mano en el panel quedan con el nombre del archivo.
  if (/\.(pdf|png|jpe?g|heic|webp|docx?)$/i.test(raw)) return "Cargado a mano";
  return tagName(raw);
}

module.exports = { sourceName };
