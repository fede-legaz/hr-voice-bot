"use strict";

// Los avisos de postulación que ya están en los iPhone se ponen al día cuando HRBOT llama a esa persona:
// el mismo aviso, en el mismo lugar, sin sonar otra vez. Así nadie llama a quien ya llamaron.
//
// iPhone reemplaza un aviso cuando llega otro con el mismo collapseId. Para poder armarlo de nuevo hay que
// recordar qué decía y a qué teléfonos llegó: si no, le aparecería a alguien que nunca lo recibió.

const crypto = require("crypto");
const { callStatus } = require("./notices");

const KEEP_DAYS = 3;
const CALLED = 1;
const ENDED = 2;
// Quien tocó "Que llame HRBOT" todavía tiene el aviso abierto unos segundos: se espera a que se cierre.
const WAIT_MS = 5000;

function createUpdates({ query, brandKey, resend, logger = console }) {
  async function init() {
    await query(`
      CREATE TABLE IF NOT EXISTS app_notices (
        id TEXT PRIMARY KEY,
        person_id TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        brand_key TEXT NOT NULL DEFAULT '',
        notice JSONB NOT NULL,
        tokens JSONB NOT NULL DEFAULT '[]'::jsonb,
        call_id TEXT NOT NULL DEFAULT '',
        stage INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  // Devuelve el collapseId, o "" si no se pudo guardar: el aviso sale igual, solo que después no se actualiza.
  async function remember(notice, tokens) {
    const person = String(notice.data?.person_id || "");
    if (notice.kind !== "applications" || !person) return "";
    // Apple acepta hasta 64 caracteres.
    const id = crypto.createHash("sha256").update(`postulacion:${person}`).digest("hex").slice(0, 40);
    try {
      await query("DELETE FROM app_notices WHERE created_at < NOW() - ($1 || ' days')::interval", [String(KEEP_DAYS)]);
      await query(
        `INSERT INTO app_notices (id, person_id, phone, brand_key, notice, tokens) VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET phone = EXCLUDED.phone, brand_key = EXCLUDED.brand_key, notice = EXCLUDED.notice,
           tokens = EXCLUDED.tokens, call_id = '', stage = 0, created_at = NOW()`,
        [id, person, notice.data.phone || "", brandKey(notice.brand) || "", JSON.stringify(notice), JSON.stringify(tokens)]
      );
      return id;
    } catch (err) {
      logger.warn("[app/push] el aviso no se va a poder actualizar", err?.message || err);
      return "";
    }
  }

  // Al tocarlo, iPhone lo saca de la lista: en ese teléfono ya no hay nada que reemplazar.
  async function opened(person, token) {
    if (person && token) await query("UPDATE app_notices SET tokens = tokens - $2 WHERE person_id = $1", [person, token]);
  }

  // Nunca para atrás: el "ya llamó" que sale tarde no pisa el resultado de esa misma llamada.
  async function put(call, stage) {
    const found = await query(
      `UPDATE app_notices SET call_id = $4, stage = $5
       WHERE created_at > NOW() - ($6 || ' days')::interval
         AND ((person_id = $1 AND $1 <> '') OR (phone = $2 AND $2 <> '' AND brand_key = $3))
         AND (call_id <> $4 OR stage < $5)
       RETURNING id, notice, tokens`,
      [call.person_id || "", call.phone || "", brandKey(call.brand) || "", call.id, stage, String(KEEP_DAYS)]
    );
    const status = callStatus(call);
    for (const row of found.rows) await resend({ ...row.notice, status }, { collapseId: row.id, tokens: row.tokens });
  }

  // Ninguna de las dos frena ni rompe una llamada.
  const quietly = (work) => work.catch((err) => logger.warn("[app/push] aviso sin actualizar", err?.message || err));

  function called(call) {
    if (!call.id) return;
    const at = Date.now();
    setTimeout(() => void quietly(put({ ...call, at }, CALLED)), WAIT_MS).unref();
  }

  function ended(call) {
    if (call.id) void quietly(put({ ...call, at: call.at || Date.now(), ended: true }, ENDED));
  }

  return { init, remember, opened, called, ended };
}

module.exports = { createUpdates };
