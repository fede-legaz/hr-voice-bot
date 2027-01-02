"use strict";

// Sesiones de la app del iPhone.
//
// Las del panel web viven en memoria (userSessions) y se pierden en cada
// publicación. Un teléfono no puede quedar afuera cada vez que se publica, así
// que las de la app viven en la base. El token nunca se guarda: solo su huella.

const crypto = require("crypto");
const { withShared } = require("../lib/shared-stores");

const TOKEN_PREFIX = "hra_";
const SESSION_DAYS = 60;
const RENEW_EVERY_MS = 60 * 60 * 1000;
const NOTICE_KINDS = ["applications", "interviews", "messages"];

const LOGIN_MAX_FAILURES = 8;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

class StoreUnavailable extends Error {
  constructor(cause) {
    super("db_unavailable");
    this.code = "db_unavailable";
    this.cause = cause;
  }
}

function sha256(value) {
  return crypto.createHash("sha256").update(String(value || "")).digest("hex");
}

// Marca de la contraseña con la que se abrió la sesión. Si la contraseña cambia,
// la marca deja de coincidir y la sesión se cierra sola en todos los teléfonos.
function passwordMark(passwordHash) {
  return sha256(`mark:${passwordHash || ""}`).slice(0, 24);
}

function isAppToken(token) {
  return typeof token === "string" && token.startsWith(TOKEN_PREFIX);
}

function readBearer(req) {
  const match = String(req.headers?.authorization || "").match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

function cleanPrefs(raw) {
  const prefs = {};
  for (const kind of NOTICE_KINDS) prefs[kind] = raw?.[kind] !== false;
  return prefs;
}

function isExpoToken(value) {
  return /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,80}\]$/.test(String(value || ""));
}

function createSessionStore({ dbPool, normalizeUserRole, normalizeAllowedBrands }) {
  async function query(sql, params = []) {
    if (!dbPool) throw new StoreUnavailable();
    try {
      return await dbPool.query(sql, params);
    } catch (err) {
      throw new StoreUnavailable(err);
    }
  }

  async function init() {
    if (!dbPool) return;
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS app_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        password_mark TEXT NOT NULL,
        device_name TEXT,
        platform TEXT,
        push_token TEXT UNIQUE,
        push_prefs JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL
      );
    `);
    await dbPool.query("CREATE INDEX IF NOT EXISTS idx_app_sessions_user ON app_sessions (user_id);");
  }

  function toAuth(row) {
    const role = normalizeUserRole(row.role);
    return {
      role,
      allowedBrands: role === "admin" ? null : withShared(normalizeAllowedBrands(row.allowed_brands || [])),
      email: row.email || "",
      authType: "app"
    };
  }

  async function create(user, { deviceName = "", platform = "" } = {}) {
    // De paso se limpian las vencidas de esta persona.
    await query("DELETE FROM app_sessions WHERE user_id = $1 AND expires_at < NOW()", [user.id]);
    const token = TOKEN_PREFIX + crypto.randomBytes(32).toString("base64url");
    await query(
      `INSERT INTO app_sessions (id, user_id, token_hash, password_mark, device_name, platform, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW() + ($7 || ' days')::interval)`,
      [
        crypto.randomBytes(12).toString("hex"),
        user.id,
        sha256(token),
        passwordMark(user.password_hash),
        String(deviceName || "").slice(0, 80),
        String(platform || "").slice(0, 20),
        String(SESSION_DAYS)
      ]
    );
    return token;
  }

  // Devuelve la sesión con la persona tal como está AHORA en la base (rol, locales,
  // activa o no), o null si ya no vale. Si la base no responde tira StoreUnavailable:
  // eso no es "sesión vencida" y el teléfono no tiene que echar a nadie.
  async function resolve(token) {
    if (!isAppToken(token)) return null;
    const result = await query(
      `SELECT s.id AS session_id, s.password_mark, s.last_used_at, s.push_token, s.push_prefs,
              u.id AS user_id, u.email, u.password_hash, u.role, u.allowed_brands, u.active, u.profile_photo_url
       FROM app_sessions s
       LEFT JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > NOW()
       LIMIT 1`,
      [sha256(token)]
    );
    const row = result.rows[0];
    if (!row) return null;
    if (!row.user_id || row.active === false || row.password_mark !== passwordMark(row.password_hash)) {
      await query("DELETE FROM app_sessions WHERE id = $1", [row.session_id]);
      return null;
    }
    if (Date.now() - new Date(row.last_used_at).getTime() > RENEW_EVERY_MS) {
      await query(
        `UPDATE app_sessions SET last_used_at = NOW(), expires_at = NOW() + ($2 || ' days')::interval WHERE id = $1`,
        [row.session_id, String(SESSION_DAYS)]
      );
    }
    return {
      id: row.session_id,
      auth: toAuth(row),
      photoUrl: row.profile_photo_url || "",
      pushToken: row.push_token || "",
      pushPrefs: cleanPrefs(row.push_prefs)
    };
  }

  async function close(token) {
    if (!isAppToken(token)) return;
    await query("DELETE FROM app_sessions WHERE token_hash = $1", [sha256(token)]);
  }

  async function setPushToken(sessionId, pushToken) {
    if (pushToken) {
      // Un teléfono es de una sola sesión: si antes entró otra persona ahí, sus avisos se cortan.
      await query("UPDATE app_sessions SET push_token = NULL WHERE push_token = $1 AND id <> $2", [pushToken, sessionId]);
    }
    await query("UPDATE app_sessions SET push_token = $2 WHERE id = $1", [sessionId, pushToken || null]);
  }

  async function setPushPrefs(sessionId, prefs) {
    const clean = cleanPrefs(prefs);
    await query("UPDATE app_sessions SET push_prefs = $2 WHERE id = $1", [sessionId, JSON.stringify(clean)]);
    return clean;
  }

  async function listPushTargets() {
    const result = await query(
      `SELECT s.push_token, s.push_prefs, s.password_mark, u.email, u.password_hash, u.role, u.allowed_brands
       FROM app_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.push_token IS NOT NULL AND s.expires_at > NOW() AND u.active IS NOT FALSE`
    );
    return result.rows
      .filter((row) => row.password_mark === passwordMark(row.password_hash))
      .map((row) => ({ pushToken: row.push_token, prefs: cleanPrefs(row.push_prefs), auth: toAuth(row) }));
  }

  async function dropPushToken(pushToken) {
    await query("UPDATE app_sessions SET push_token = NULL WHERE push_token = $1", [pushToken]);
  }

  return { init, create, resolve, close, setPushToken, setPushPrefs, listPushTargets, dropPushToken };
}

// Freno a quien prueba contraseñas: después de 8 fallos con el mismo correo, 15 minutos de espera.
function createLoginGuard({ now = () => Date.now() } = {}) {
  const failures = new Map();
  const read = (email) => {
    const entry = failures.get(email);
    if (!entry) return null;
    if (entry.until <= now()) {
      failures.delete(email);
      return null;
    }
    return entry;
  };
  return {
    retryAfterMs(email) {
      const entry = read(email);
      return entry && entry.count >= LOGIN_MAX_FAILURES ? entry.until - now() : 0;
    },
    fail(email) {
      if (failures.size > 5000) {
        for (const key of failures.keys()) read(key);
        if (failures.size > 5000) failures.clear();
      }
      const entry = read(email) || { count: 0, until: 0 };
      entry.count += 1;
      entry.until = now() + LOGIN_WINDOW_MS;
      failures.set(email, entry);
    },
    ok(email) {
      failures.delete(email);
    }
  };
}

module.exports = {
  NOTICE_KINDS,
  StoreUnavailable,
  createLoginGuard,
  createSessionStore,
  isAppToken,
  isExpoToken,
  readBearer
};
