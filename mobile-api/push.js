"use strict";

// Avisos al iPhone. Salen por el servicio de Expo, que se los pasa a Apple.
// Van solo a sesiones abiertas, de personas activas, y respetando sus locales.

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const BATCH = 100;

function createNotifier({ sessions, isBrandAllowed, fetchImpl, logger = console }) {
  const send = fetchImpl || ((...args) => fetch(...args));

  function wants(target, kind, brand) {
    if (!target.prefs[kind]) return false;
    const allowed = target.auth.allowedBrands;
    if (!Array.isArray(allowed) || !allowed.length) return true;
    // A quien ve solo algunos locales no se le avisa de algo sin local conocido.
    return !!brand && isBrandAllowed(allowed, brand);
  }

  async function sendBatch(messages) {
    const resp = await send(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(messages)
    });
    const json = await resp.json().catch(() => null);
    if (!resp.ok) throw new Error(`expo_push_${resp.status}`);
    const tickets = Array.isArray(json?.data) ? json.data : [];
    let sent = 0;
    for (let i = 0; i < messages.length; i += 1) {
      const ticket = tickets[i];
      if (ticket?.status === "ok") {
        sent += 1;
      } else if (ticket?.details?.error === "DeviceNotRegistered") {
        await sessions.dropPushToken(messages[i].to);
      } else if (ticket) {
        logger.warn("[app/push] aviso rechazado", ticket?.details?.error || ticket?.message || "");
      }
    }
    return sent;
  }

  // Nunca tira error: un aviso que falla no puede frenar una postulación ni un SMS.
  return async function notify({ kind, title, body, brand = "", data = {} }) {
    try {
      const targets = (await sessions.listPushTargets()).filter((target) => wants(target, kind, brand));
      if (!targets.length) return 0;
      let sent = 0;
      for (let i = 0; i < targets.length; i += BATCH) {
        const messages = targets.slice(i, i + BATCH).map((target) => ({
          to: target.pushToken,
          title,
          body,
          sound: "default",
          data: { ...data, kind }
        }));
        try {
          sent += await sendBatch(messages);
        } catch (err) {
          logger.warn("[app/push] no salió", err?.message || err);
        }
      }
      return sent;
    } catch (err) {
      logger.warn("[app/push] no salió", err?.message || err);
      return 0;
    }
  };
}

module.exports = { createNotifier };
