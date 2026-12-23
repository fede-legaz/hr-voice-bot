"use strict";

// Avisos al iPhone. Salen por el servicio de Expo, que se los pasa a Apple.
// Van solo a sesiones abiertas, de personas activas, y respetando sus locales.

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const BATCH = 100;

// Los botones del aviso. Los nombres son los que registra la app en mobile/src/lib/push.ts.
function buttonsFor(kind, { phone, hasCv }) {
  if (kind === "messages") return phone ? "mensaje" : "";
  return [hasCv ? "cv" : "", phone ? "llamar" : ""].filter(Boolean).join("_");
}

// lookup(person_id): { photo, hasCv } de una persona ya guardada. fileUrl: dirección que el teléfono puede bajar.
function createNotifier({ sessions, isBrandAllowed, lookup, fileUrl, fetchImpl, logger = console }) {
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

  // La foto y los botones son un extra: si algo falla, el aviso sale igual sin ellos.
  async function extras({ kind, data, photo, hasCv }) {
    try {
      const known = photo === undefined && data.person_id ? await lookup(data.person_id) : { photo, hasCv };
      const image = await fileUrl(known?.photo);
      const categoryId = buttonsFor(kind, { phone: data.phone, hasCv: known?.hasCv });
      return {
        ...(categoryId ? { categoryId } : {}),
        // mutableContent deja que la app agregue la foto antes de que se muestre (mobile/targets/avisos).
        ...(image ? { richContent: { image }, mutableContent: true } : {})
      };
    } catch (err) {
      logger.warn("[app/push] aviso sin foto", err?.message || err);
      return {};
    }
  }

  // Nunca tira error: un aviso que falla no puede frenar una postulación ni un SMS.
  return async function notify({ kind, title, subtitle = "", body, brand = "", data = {}, photo, hasCv }) {
    try {
      const targets = (await sessions.listPushTargets()).filter((target) => wants(target, kind, brand));
      if (!targets.length) return 0;
      const more = await extras({ kind, data, photo, hasCv });
      let sent = 0;
      for (let i = 0; i < targets.length; i += BATCH) {
        const messages = targets.slice(i, i + BATCH).map((target) => ({
          to: target.pushToken,
          title,
          ...(subtitle ? { subtitle } : {}),
          body,
          sound: "default",
          data: { ...data, kind },
          ...more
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
