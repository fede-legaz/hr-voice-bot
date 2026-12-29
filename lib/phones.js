"use strict";

// Teléfono de cada local (los publicados en sus webs). Mariana lo dice al cerrar la llamada.
// Tiene que ser distinto del número desde el que llama el bot.
const PHONES = {
  campo: "3058643669",
  mexi: "7862167124",
  mexi_trailer: "7862167124",
  mexitrailer: "7862167124",
  yes_71: "3053978897",
  yes_pizza: "7869535569",
  lomito: "7863913543"
};
// Para "Yes! Restaurants Group" y marcas nuevas: el local de la 79, misma dirección que la oficina.
const MAIN = PHONES.yes_pizza;

function resolvePhone(key, configured) {
  const digits = String(configured || "").replace(/\D/g, "").slice(-10);
  if (digits.length === 10) return digits;
  return PHONES[String(key || "").toLowerCase()] || MAIN;
}

/** "3 0 5, 8 6 4, 3 6 6 9": para que la voz diga los números de a uno. */
function phoneSpoken(phone) {
  return [phone.slice(0, 3), phone.slice(3, 6), phone.slice(6)].map((part) => part.split("").join(" ")).join(", ");
}

/** Lo mismo para la voz de Twilio (SSML), un poco más rápido que el resto. */
function phoneSay(phone, lang) {
  const text = lang === "en" ? "If you'd like to talk to a person, call" : "Si querés hablar con una persona, llamá al";
  return `<prosody rate="120%">${text} ${phoneSpoken(phone)}.</prosody>`;
}

module.exports = { resolvePhone, phoneSpoken, phoneSay };
