"use strict";

// Se carga antes que server.js en las pruebas. Ninguna prueba puede llamar, mandar
// un SMS ni avisar de verdad: todo lo que quiera salir a internet se corta acá y
// se le cuenta a la prueba, que contesta lo que contestaría cada servicio.

const https = require("https");

const realFetch = global.fetch;
const collector = process.env.TEST_COLLECTOR;

global.fetch = async (url, options = {}) => {
  const target = String(url);
  if (target.startsWith("http://127.0.0.1")) return realFetch(url, options);
  const resp = await realFetch(collector, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: target, body: options.body ? String(options.body) : "" })
  });
  return new Response(await resp.text(), {
    status: resp.status,
    headers: { "Content-Type": "application/json" }
  });
};

const blocked = () => {
  throw new Error("red bloqueada en las pruebas");
};
https.request = blocked;
https.get = blocked;
