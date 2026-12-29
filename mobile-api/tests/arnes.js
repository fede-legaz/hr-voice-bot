"use strict";

// Levanta el server.js de verdad, copiado a una carpeta temporal, contra un
// Postgres en memoria y sin salida a internet. La carpeta temporal queda: es
// chica y la limpia el sistema.

const { spawn } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const net = require("net");
const os = require("os");
const path = require("path");
const { PGlite } = require("@electric-sql/pglite");
const { PGLiteSocketServer } = require("@electric-sql/pglite-socket");

const REPO = path.join(__dirname, "..", "..");

function freePort() {
  return new Promise((resolve) => {
    const probe = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function until(check, what, limit = 20000) {
  const end = Date.now() + limit;
  for (;;) {
    const value = await Promise.resolve()
      .then(check)
      .catch(() => null);
    if (value) return value;
    if (Date.now() > end) throw new Error(`no llegó: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString("hex")}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
}

async function levantar({ entorno = {} } = {}) {
  const db = await PGlite.create();
  const dbPort = await freePort();
  let socket = null;
  const abrirBase = async () => {
    socket = new PGLiteSocketServer({ db, port: dbPort, host: "127.0.0.1", maxConnections: 40 });
    await socket.start();
  };
  await abrirBase();

  // Lo que el servidor quiso mandar afuera.
  const salidas = [];
  let respuestaExpo = null;
  let numero = 0;
  const collector = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      const salida = JSON.parse(raw);
      salidas.push(salida);
      salida.sid = `T${(numero += 1)}`;
      let out = { sid: salida.sid, status: "queued" };
      if (salida.url.includes("exp.host")) {
        const messages = JSON.parse(salida.body);
        out = { data: messages.map((message) => respuestaExpo?.(message) || { status: "ok", id: "t" }) };
      }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(out));
    });
  });
  const collectorPort = await freePort();
  await new Promise((resolve) => collector.listen(collectorPort, "127.0.0.1", resolve));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hrbot-prueba-"));
  for (const item of ["server.js", "lib", "portal", "config", "assets"]) {
    fs.cpSync(path.join(REPO, item), path.join(dir, item), { recursive: true });
  }
  fs.mkdirSync(path.join(dir, "mobile-api"));
  for (const file of fs.readdirSync(path.join(REPO, "mobile-api"))) {
    if (file.endsWith(".js")) {
      fs.copyFileSync(path.join(REPO, "mobile-api", file), path.join(dir, "mobile-api", file));
    }
  }
  fs.symlinkSync(path.join(REPO, "node_modules"), path.join(dir, "node_modules"));

  let child = null;
  let base = "";
  let log = "";

  async function prender() {
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    log = "";
    child = spawn(process.execPath, ["--require", path.join(__dirname, "sin-red.js"), "server.js"], {
      cwd: dir,
      // Entorno armado a mano: ninguna clave real de esta máquina llega al servidor de prueba.
      env: {
        PATH: process.env.PATH,
        HOME: dir,
        PORT: String(port),
        PUBLIC_BASE_URL: base,
        OPENAI_API_KEY: "de-mentira",
        DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${dbPort}/postgres`,
        DATABASE_SSL: "0",
        CONFIG_TOKEN: "panel-de-prueba",
        TWILIO_ACCOUNT_SID: "ACprueba",
        TWILIO_AUTH_TOKEN: "de-mentira",
        TWILIO_VOICE_FROM: "+13055550100",
        TWILIO_SMS_FROM: "+13055550100",
        ...entorno,
        TEST_COLLECTOR: `http://127.0.0.1:${collectorPort}`
      }
    });
    child.stdout.on("data", (chunk) => (log += chunk));
    child.stderr.on("data", (chunk) => (log += chunk));
    try {
      await until(
        async () => (await db.query("SELECT to_regclass('app_sessions') AS t")).rows[0].t,
        "tabla de sesiones"
      );
      await until(async () => (await fetch(`${base}/health`)).ok, "servidor");
    } catch (err) {
      throw new Error(`${err.message}\n${log.slice(-3000)}`);
    }
  }

  async function apagar() {
    if (!child || child.exitCode !== null || child.signalCode) return;
    const done = new Promise((resolve) => child.once("exit", resolve));
    child.kill();
    await done;
    child = null;
  }

  await prender();

  async function pedir(method, ruta, { token, body } = {}) {
    const resp = await fetch(base + ruta, {
      method,
      signal: AbortSignal.timeout(15000),
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const raw = await resp.text();
    let json = null;
    try {
      json = JSON.parse(raw);
    } catch {
      // no era JSON: queda en raw
    }
    return { status: resp.status, json, raw };
  }

  async function insertar(table, row) {
    const keys = Object.keys(row);
    await db.query(
      `INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(",")})`,
      keys.map((key) => row[key])
    );
  }

  return {
    db,
    pedir,
    salidas,
    until,
    base: () => base,
    log: () => log,
    expoContesta: (fn) => (respuestaExpo = fn),
    // Lo mismo que pasa al publicar: el proceso muere y arranca otro.
    publicar: async () => {
      await apagar();
      await prender();
    },
    cortarBase: () => socket.stop(),
    volverBase: abrirBase,
    usuario: ({ id, email, password = "clave-de-prueba", role = "interviewer", brands = [], active = true }) =>
      insertar("users", {
        id,
        email,
        password_hash: hashPassword(password),
        role,
        allowed_brands: brands,
        active
      }),
    cambiarClave: (id, password) =>
      db.query("UPDATE users SET password_hash = $2 WHERE id = $1", [id, hashPassword(password)]),
    entrar: async (email, password = "clave-de-prueba") => {
      const resp = await pedir("POST", "/app/login", {
        body: { email, password, device_name: "iPhone de prueba" }
      });
      if (resp.status !== 200) throw new Error(`no entró: ${resp.status} ${resp.raw}`);
      return resp.json.token;
    },
    cv: (row) =>
      insertar("cvs", {
        brand: "yes_71",
        brand_key: "yes_71",
        role: "Front / Cashier",
        role_key: "cashier",
        applicant: "Persona Inventada",
        phone: "+13055550111",
        cv_text: "Experiencia inventada",
        source: "portal:yes_71:indeed",
        decision: "",
        created_at: new Date().toISOString(),
        ...row
      }),
    llamada: (row) =>
      insertar("calls", {
        brand: "yes_71",
        brand_key: "yes_71",
        role: "Front / Cashier",
        role_key: "cashier",
        phone: "+13055550111",
        created_at: new Date().toISOString(),
        ...row
      }),
    sms: (row) =>
      insertar("sms_messages", {
        phone: "+13055550111",
        direction: "inbound",
        channel: "sms",
        body: "Hola",
        brand: "yes_71",
        created_at: new Date().toISOString(),
        ...row
      }),
    cerrar: async () => {
      await apagar();
      collector.close();
      await socket.stop().catch(() => {});
      await db.close().catch(() => {});
    }
  };
}

module.exports = { levantar };
