"use strict";

// Permiso de grabación, STOP y archivos privados. Datos inventados y un S3 de mentira que respeta los permisos.

const assert = require("node:assert/strict");
const http = require("node:http");
const { after, before, beforeEach, test } = require("node:test");
const { readConsent } = require("../../lib/consent");
const { isPublicKey } = require("../../lib/private-files");
const { resolvePhone } = require("../../lib/phones");
const { levantar } = require("./arnes");

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const VIEJOS = ["onboarding/p1/ss/viejo.png", "portal-apps/campo/a1/cv.pdf", "cvs/c1/cv.pdf", "audio/CA1.mp3", "profile-photos/u/x.png"];
const files = new Map();
let store;
let bucket;
let s;

before(async () => {
  for (const key of [...VIEJOS, "portal-assets/campo/logo.png"]) files.set(key, { acl: "public-read", body: Buffer.from("x") });
  store = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const url = new URL(req.url, "http://x");
      const key = decodeURIComponent(url.pathname).replace(/^\/cubo\/?/, "");
      const signed = url.searchParams.has("X-Amz-Signature") || !!req.headers.authorization;
      if (req.method === "PUT" && url.searchParams.has("acl")) {
        files.get(key).acl = req.headers["x-amz-acl"];
        return res.end();
      }
      if (req.method === "PUT") {
        files.set(key, { acl: req.headers["x-amz-acl"], body: Buffer.concat(chunks) });
        return res.end();
      }
      if (!key) {
        res.setHeader("Content-Type", "application/xml");
        // De a dos, para probar que recorre todas las páginas.
        const keys = [...files.keys()];
        const from = Number(url.searchParams.get("continuation-token") || 0);
        const more = from + 2 < keys.length;
        return res.end(`<ListBucketResult><IsTruncated>${more}</IsTruncated>${more ? `<NextContinuationToken>${from + 2}</NextContinuationToken>` : ""}${keys.slice(from, from + 2).map((k) => `<Contents><Key>${k}</Key></Contents>`).join("")}</ListBucketResult>`);
      }
      const file = files.get(key);
      res.statusCode = !file ? 404 : signed || file.acl === "public-read" ? 200 : 403;
      return res.end(res.statusCode === 200 ? file.body : "");
    });
  });
  await new Promise((resolve) => store.listen(0, "127.0.0.1", resolve));
  const endpoint = `http://127.0.0.1:${store.address().port}`;
  bucket = `${endpoint}/cubo`;
  s = await levantar({
    entorno: { CALL_BEARER_TOKEN: panel, SPACES_ENDPOINT: endpoint, SPACES_REGION: "us-east-1", SPACES_BUCKET: "cubo", SPACES_KEY: "k", SPACES_SECRET: "s", SPACES_PUBLIC_URL: bucket }
  });
});
after(async () => {
  await s?.cerrar();
  store?.close();
});
beforeEach(() => { s.salidas.length = 0; });

const llamadas = () => s.salidas.filter((out) => out.url.endsWith("/Calls.json"));
const abre = async (url) => (await fetch(url)).status;
const panel = "panel-de-prueba";

test("solo un sí claro permite grabar", () => {
  for (const speech of ["sí", "Si.", "yes", "Sure!", "sí, dale", "claro que sí".replace(" que", ""), "está bien", "de acuerdo", "estoy de acuerdo", "yes, that's fine", "ok gracias"]) {
    assert.equal(readConsent({ speech }), "yes", speech);
  }
  for (const speech of ["no", "No, gracias", "I don't want to", "no quiero"]) assert.equal(readConsent({ speech }), "no", speech);
  for (const speech of ["no estoy de acuerdo", "I am not sure", "no ok", "no está bien", "sí pero no graben", "bueno", "¿quién habla?", "maybe", "si graban corto", "ok bye", "", "I don't agree", "is it ok?"]) {
    assert.notEqual(readConsent({ speech }), "yes", speech);
  }
  assert.equal(readConsent({ digits: "1" }), "yes");
  assert.equal(readConsent({ speech: "sí", digits: "2" }), "no");
});

async function contestar(body, vuelta = {}) {
  await s.pedir("POST", "/call", { token: panel, body: { to: "+13055550177", brand: "yes_71", role: "Cook", applicant: "Ana", cv_text: "x" } });
  const token = new URL(new URLSearchParams(llamadas().at(-1).body).get("Url")).searchParams.get("token");
  const first = await s.pedir("POST", `/consent?token=${token}&attempt=1&lang=es`, { body });
  const second = vuelta.body ? await s.pedir("POST", `/consent?token=${token}&attempt=2&lang=es`, { body: vuelta.body }) : null;
  return { first: first.raw, second: second?.raw };
}

test("en la llamada: con duda repregunta, con otra duda corta, con sí entrevista", async () => {
  const duda = await contestar({ SpeechResult: "no estoy de acuerdo" }, { body: { SpeechResult: "I am not sure" } });
  assert.match(duda.first, /<Gather/);
  assert.doesNotMatch(duda.first, /<Stream/);
  assert.match(duda.second, /<Hangup/);
  assert.doesNotMatch(duda.second, /<Stream/);
  assert.match(duda.second, /3 0 5, 3 9 7, 8 8 9 7/);
  assert.match(duda.second, /<prosody rate="120%">Si querés hablar con una persona/);
  assert.match((await contestar({ SpeechResult: "no" })).first, /<Hangup/);
  assert.match((await contestar({ SpeechResult: "sí" })).first, /<Stream/);
  assert.match((await contestar({ SpeechResult: "English" })).first, /en-US/);
});

test("STOP frena las llamadas, también recién publicado y las programadas; YES las habilita", async () => {
  const phone = "+13055550188";
  const body = { to: phone, brand: "yes_71", role: "Cook", applicant: "Beto", cv_text: "x" };
  await s.pedir("POST", "/twilio/sms/inbound", { body: { From: phone, Body: "STOP" } });
  await s.cv({ id: "cvstop", phone, scheduled_call_at: new Date(Date.now() - 1000).toISOString() });
  await s.publicar();
  await s.until(async () => !(await s.db.query("SELECT scheduled_call_at FROM cvs WHERE id = 'cvstop'")).rows[0].scheduled_call_at, "programada cancelada");
  const frenada = await s.pedir("POST", "/call", { token: panel, body });
  assert.equal(frenada.status, 409);
  assert.match(frenada.json.error, /STOP/);
  assert.equal(llamadas().length, 0);
  await s.pedir("POST", "/twilio/sms/inbound", { body: { From: phone, Body: "YES" } });
  assert.equal((await s.pedir("POST", "/call", { token: panel, body })).status, 200);
});

test("los archivos viejos de personas quedan cerrados y las fotos de los portales siguen abiertas", async () => {
  await s.until(() => VIEJOS.every((key) => files.get(key).acl === "private"), "cierre de archivos", 15000);
  for (const key of VIEJOS) assert.equal(await abre(`${bucket}/${key}`), 403, key);
  assert.equal(await abre(`${bucket}/portal-assets/campo/logo.png`), 200);
  const { json } = await s.until(async () => {
    const r = await s.pedir("GET", "/admin/private-files", { token: panel });
    return r.json.result ? r : null;
  }, "resultado");
  assert.equal(json.result.failed, 0);
  assert.equal(json.result.kept, 1);
  assert.equal((await s.pedir("GET", "/admin/private-files")).status, 401);
  assert.ok(!isPublicKey("portal-assets/../onboarding/x") && !isPublicKey("carpeta-nueva/x"));
});

test("un documento nuevo nace privado, se abre desde la página y el PIN se traba a los 10 errores", async () => {
  await s.db.query(`INSERT INTO onboarding_profiles (id, public_token, name, phone, brand, role, doc_types) VALUES ('perfil1','tok1','Ana','+13055554321','yes_71','Cook','[{"key":"ss","label":"SS","mode":"upload"}]')`);
  const subida = await s.pedir("POST", "/onboard/tok1/upload", { body: { pin: "4321", doc_type: "ss", data_url: PNG, file_name: "mi social.png" } });
  assert.equal(subida.status, 200, subida.raw);
  const { rows } = await s.db.query("SELECT doc_url FROM onboarding_docs WHERE profile_id = 'perfil1'");
  assert.equal(await abre(rows[0].doc_url), 403);
  assert.equal(await abre(subida.json.docs[0].doc_url), 200);
  assert.match(subida.json.docs[0].doc_url, /X-Amz-Expires=3600/);
  const foto = await s.pedir("POST", "/onboard/tok1/profile", { body: { pin: "4321", photo_data_url: PNG, photo_file_name: "yo.png" } });
  assert.equal(await abre(foto.json.profile.photo_url), 200);
  assert.equal(await abre(foto.json.profile.photo_url.split("?")[0]), 403);
  const paquete = await s.pedir("GET", "/admin/onboarding/perfil1/packet", { token: panel });
  assert.equal(paquete.status, 200);
  for (let i = 0; i < 10; i += 1) assert.equal((await s.pedir("GET", "/onboard/tok1/data?pin=0000")).json.error, "pin_invalid");
  assert.equal((await s.pedir("GET", "/onboard/tok1/data?pin=4321")).json.error, "pin_locked");
});

test("CV y foto de una postulación se ven en el panel, aunque lo guardado sea un enlace viejo", async () => {
  await s.db.query("DELETE FROM cvs");
  await s.cv({ id: "cvx", cv_url: `${bucket}/cvs/c1/cv.pdf?X-Amz-Signature=vencida`, cv_photo_url: "cvs/c1/cv.pdf" });
  const lista = await s.pedir("GET", "/admin/cv", { token: panel });
  const item = (lista.json.cvs || lista.json.items || lista.json.list).find((row) => row.id === "cvx");
  assert.equal(await abre(item.cv_url), 200);
  assert.equal(await abre(item.cv_photo_url), 200);
  assert.doesNotMatch(item.cv_url, /vencida/);
  await s.db.query(`INSERT INTO portal_applications (id, slug, name, resume_url, photo_url) VALUES ('a1','campo','Ana','${bucket}/portal-apps/campo/a1/cv.pdf','')`);
  const apps = await s.pedir("GET", "/admin/portal/applications", { token: panel });
  assert.equal(await abre(apps.json.applications.find((a) => a.id === "a1").resume_url), 200);
});

test("cada local dice su teléfono y las marcas sin uno propio usan el del local de la 79", () => {
  assert.equal(resolvePhone("campo"), "3058643669");
  assert.equal(resolvePhone("mexi"), "7862167124");
  assert.equal(resolvePhone("yes_71"), "3053978897");
  assert.equal(resolvePhone("Lomito"), "7863913543");
  assert.equal(resolvePhone("Yes! Restaurants Group"), "7869535569");
  assert.equal(resolvePhone("campo", "(786) 555-0100"), "7865550100");
});

test("la tarjeta de Social es opcional: no deja el onboarding pendiente", async () => {
  await s.db.query(`INSERT INTO onboarding_profiles (id, public_token, name, phone, brand, role, doc_types) VALUES ('perfil2','tok2','Leo','+13055551111','campo','Cook','[{"key":"ss","label":"Social Security","mode":"upload"}]')`);
  const { json } = await s.pedir("GET", "/onboard/tok2/data?pin=1111");
  const docs = json.profile.doc_types;
  assert.equal(docs.at(-1).key, "ss");
  assert.equal(docs.at(-1).optional, true);
  assert.match(docs.at(-1).label, /opcional/);
  const { json: detalle } = await s.pedir("POST", "/admin/onboarding/perfil2/docs-sync", { token: panel, body: {} });
  assert.ok(!detalle.progress.missing_doc_keys.includes("ss"));
});
