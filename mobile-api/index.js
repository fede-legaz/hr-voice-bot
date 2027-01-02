"use strict";

// Lo que HRBOT le da a la app del iPhone (carpeta mobile/). Contrato completo en
// mobile-api/CONTRATO.md. server.js le pasa sus propias funciones: acá no se
// repite ninguna regla del negocio, solo se arma la respuesta para el teléfono.

const express = require("express");
const { createGate } = require("./gate");
const { createNotifier } = require("./push");
const { createUpdates } = require("./updates");
const people = require("./people");
const { sharedName } = require("../lib/shared-stores");
const { sourceName } = require("./sources");
const { callSlots, clock, isLate, validCallTime, whenText } = require("./when");
const {
  NOTICE_KINDS,
  StoreUnavailable,
  createLoginGuard,
  createSessionStore,
  isAppToken,
  isExpoToken,
  readBearer
} = require("./session");

const PERMISSIONS = [
  "calls_audio",
  "calls_notes",
  "cvs_call",
  "cvs_write",
  "onboarding_manage"
];
const PAGE = 30;
const PREVIEW = 12;
const ONBOARDING_LIMIT = 200;
// Hash con el formato correcto que no corresponde a ninguna contraseña: hace que un
// correo que no existe tarde lo mismo en contestar que uno que sí.
const DECOY_HASH = `${"0".repeat(32)}:${"0".repeat(128)}`;

function createMobileApi(deps) {
  const {
    dbPool,
    logger = console,
    publicBaseUrl = "",
    normalizeEmail,
    normalizeUserRole,
    normalizeAllowedBrands,
    isBrandAllowed,
    hasRolePermission,
    brandKey,
    listBrands,
    displayRole,
    resolveStoredUrl,
    fetchUserByEmail,
    verifyPassword,
    collectActiveCalls,
    attachActiveCall,
    fetchSmsConversations,
    placeOutboundCall,
    clearScheduledCall,
    setScheduledCall,
    cvSummaryLimit = 4000,
    resolveOnboardingDocTypes,
    computeOnboardingCompletion,
    createOnboarding,
    canCall = () => true,
    fetchImpl
  } = deps;

  const sessions = createSessionStore({ dbPool, normalizeUserRole, normalizeAllowedBrands });
  const guard = createLoginGuard();

  async function query(sql, params) {
    if (!dbPool) throw new StoreUnavailable();
    return dbPool.query(sql, params);
  }

  const reader = people.createPeopleReader({ query, collectActiveCalls, attachActiveCall });
  const checkRoute = createGate({ query, brandKey });
  const { notify, resend } = createNotifier({
    sessions,
    isBrandAllowed,
    lookup: noticeExtras,
    fileUrl,
    remember: (...args) => updates.remember(...args),
    fetchImpl,
    logger
  });
  const updates = createUpdates({ query, brandKey, resend, logger });

  // Lo que el aviso muestra de una persona ya guardada. Vale cualquiera de sus postulaciones, como en su ficha.
  async function noticeExtras(id) {
    const person = await reader.loadOne(id, []);
    if (!person) return null;
    const cv = await query("SELECT 1 FROM cvs WHERE id = ANY($1) AND COALESCE(cv_url, '') <> '' LIMIT 1", [person.ids]);
    return { photo: person.photo, hasCv: cv.rows.length > 0 };
  }

  // ---- La puerta: va antes que cualquier otra ruta ----

  async function gate(req, res, next) {
    const token = readBearer(req);
    if (!isAppToken(token)) return next();
    try {
      const session = await sessions.resolve(token);
      if (!session) return res.status(401).json({ error: "session_expired" });
      req.appSession = session;
      req.appAuth = session.auth;
      if (req.path.startsWith("/app/")) return next();
      const refused = await checkRoute(req);
      if (refused) return res.status(refused.status).json({ error: refused.error });
      return next();
    } catch (err) {
      return fail(res, err);
    }
  }

  function fail(res, err) {
    if (err instanceof StoreUnavailable) {
      logger.error("[app] base no disponible", err.cause?.message || "");
      return res.status(503).json({ error: "db_unavailable" });
    }
    logger.error("[app] error", err);
    return res.status(500).json({ error: "server_error" });
  }

  const router = express.Router();

  // Rutas de /app: con sesión y, si hace falta, con permiso.
  function route(method, path, permission, handler) {
    router[method](path, async (req, res) => {
      try {
        if (!req.appSession) return res.status(401).json({ error: "session_expired" });
        if (permission && !hasRolePermission(req.appAuth.role, permission)) {
          return res.status(403).json({ error: "forbidden" });
        }
        res.setHeader("Cache-Control", "no-store");
        return await handler(req, res);
      } catch (err) {
        return fail(res, err);
      }
    });
  }

  const allowedOf = (req) => (Array.isArray(req.appAuth.allowedBrands) ? req.appAuth.allowedBrands : []);
  const text = (value, max = 200) => (typeof value === "string" ? value.trim().slice(0, max) : "");

  async function fileUrl(value) {
    if (!value) return "";
    try {
      const url = await resolveStoredUrl(value);
      return url && url.startsWith("/") ? `${publicBaseUrl}${url}` : url || "";
    } catch {
      return "";
    }
  }

  // Un local sin nombre cargado en el panel se llama como su clave: "yes_pizza" se muestra "Yes Pizza".
  const legible = (name) => (/^[a-z0-9_ ]+$/.test(name) ? name.replace(/_/g, " ").replace(/(^|\s)\S/g, (letter) => letter.toUpperCase()) : name);
  function brandList() {
    return listBrands().map((brand) => ({ ...brand, name: legible(brand.name || brand.key) }));
  }
  function brandName(key, fallback = "") {
    return sharedName(key) || brandList().find((brand) => brand.key === key)?.name || legible(fallback) || "Sin local";
  }

  // ---- Entrar, salir, quién soy ----

  router.post("/app/login", async (req, res) => {
    const email = normalizeEmail(typeof req.body?.email === "string" ? req.body.email : "");
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!email || !password) return res.status(400).json({ error: "missing_credentials" });
    const wait = guard.retryAfterMs(email);
    if (wait > 0) return res.status(429).json({ error: "too_many_attempts", retry_after_ms: wait });
    try {
      if (!dbPool) throw new StoreUnavailable();
      const user = await fetchUserByEmail(email).catch((err) => {
        throw new StoreUnavailable(err);
      });
      const matches = verifyPassword(password, user?.password_hash || DECOY_HASH);
      if (!user || !matches) {
        guard.fail(email);
        return res.status(401).json({ error: "invalid_credentials" });
      }
      guard.ok(email);
      if (user.active === false) return res.status(403).json({ error: "inactive_user" });
      const token = await sessions.create(user, {
        deviceName: text(req.body?.device_name, 80),
        platform: text(req.body?.platform, 20)
      });
      const session = await sessions.resolve(token);
      return res.json({ ok: true, token, ...(await describe(session)) });
    } catch (err) {
      return fail(res, err);
    }
  });

  // Los locales que ve una persona, para filtrar. La marca que comparten varios no es un local.
  const storesOf = (allowed) =>
    listBrands()
      .map((brand) => brand.key)
      .filter((key) => !sharedName(key) && (!allowed.length || allowed.includes(key)));

  async function describe(session) {
    const { auth } = session;
    const allowed = auth.allowedBrands || [];
    const brands = brandList().filter((brand) => !allowed.length || allowed.includes(brand.key));
    return {
      user: {
        email: auth.email,
        role: auth.role,
        photo_url: await fileUrl(session.photoUrl),
        all_brands: !allowed.length
      },
      permissions: Object.fromEntries(PERMISSIONS.map((key) => [key, hasRolePermission(auth.role, key)])),
      brands,
      can_call: !!canCall(),
      push: { registered: !!session.pushToken, prefs: session.pushPrefs }
    };
  }

  router.post("/app/logout", async (req, res) => {
    try {
      await sessions.close(readBearer(req));
      return res.json({ ok: true });
    } catch (err) {
      return fail(res, err);
    }
  });

  route("get", "/app/me", null, async (req, res) => res.json({ ok: true, ...(await describe(req.appSession)) }));

  // ---- Avisos ----

  route("post", "/app/push", null, async (req, res) => {
    const token = req.body?.token;
    if (token && !isExpoToken(token)) return res.status(400).json({ error: "invalid_push_token" });
    await sessions.setPushToken(req.appSession.id, token || "");
    return res.json({ ok: true, registered: !!token });
  });

  // Se tocó el aviso de una postulación: en este teléfono ya no está, así que no hay que actualizarlo.
  route("post", "/app/push/opened", null, async (req, res) => {
    await updates.opened(text(req.body?.person_id), req.appSession.pushToken);
    return res.json({ ok: true });
  });

  route("put", "/app/push/prefs", null, async (req, res) => {
    const raw = req.body?.prefs;
    if (!raw || typeof raw !== "object") return res.status(400).json({ error: "bad_request" });
    const next = { ...req.appSession.pushPrefs };
    for (const kind of NOTICE_KINDS) if (typeof raw[kind] === "boolean") next[kind] = raw[kind];
    return res.json({ ok: true, prefs: await sessions.setPushPrefs(req.appSession.id, next) });
  });

  // ---- Personas ----

  async function present(person) {
    const { brand, photo, source, ...rest } = person;
    return {
      ...rest,
      brand_name: brandName(person.brand_key, brand),
      role_name: displayRole(person.role, brand) || person.role,
      photo_url: await fileUrl(photo),
      source_name: sourceName(source),
      positions: person.positions.map((position) => position.name)
    };
  }

  const presentAll = (list) => Promise.all(list.map(present));

  route("get", "/app/people", null, async (req, res) => {
    const allowed = allowedOf(req);
    const filter = people.FILTERS.includes(req.query?.filter) ? req.query.filter : "todos";
    const brand = text(req.query?.brand, 60);
    if (brand && allowed.length && !allowed.includes(brand)) return res.status(403).json({ error: "brand_not_allowed" });
    const position = text(req.query?.position, 80);
    const offset = Math.max(0, Math.floor(Number(req.query?.offset)) || 0);
    const search = text(req.query?.q, 80);
    // Para saber cuántos hay en los otros locales hace falta mirarlos todos: siempre, solo los de esta persona.
    const [list, everywhere] = await Promise.all([
      reader.load({ allowedBrands: allowed, brandKey: brand, search }),
      brand ? reader.load({ allowedBrands: allowed, search }) : null
    ]);
    const inPosition = list.filter((person) => people.hasPosition(person, position));
    const inStage = (person) => people.matchesFilter(person, filter);
    const found = inPosition.filter(inStage);
    if (filter === "prueba") found.sort((a, b) => new Date(a.trial_at) - new Date(b.trial_at));
    const page = found.slice(offset, offset + PAGE);
    return res.json({
      ok: true,
      // Cada cuenta respeta los otros filtros pero no el suyo: dice cuántos habría si se eligiera eso.
      counts: people.countStages(inPosition),
      positions: people.countPositions(list.filter(inStage)),
      stores: people.countStores(
        (everywhere || list).filter((person) => inStage(person) && people.hasPosition(person, position)),
        storesOf(allowed)
      ),
      total: found.length,
      next_offset: offset + page.length < found.length ? offset + page.length : null,
      people: await presentAll(page)
    });
  });

  route("get", "/app/people/:id", null, async (req, res) => {
    const person = await reader.loadOne(text(req.params.id), allowedOf(req));
    if (!person) return res.status(404).json({ error: "not_found" });
    const [cvs, calls] = await Promise.all([
      query(
        "SELECT id, created_at, cv_text, cv_url, custom_question FROM cvs WHERE id = ANY($1) ORDER BY created_at DESC",
        [person.ids]
      ),
      query(
        `SELECT call_sid, created_at, score, recommendation, summary, warmth, fluency, english, english_detail,
                experience, area, availability, salary, stay_plan, stay_detail, mobility, outcome, outcome_detail,
                duration_sec, (COALESCE(audio_url, '') <> '') AS has_audio, notes, alt_brand_key, alt_role_key
         FROM calls
         WHERE cv_id = ANY($1)
            OR (COALESCE(cv_id, '') = '' AND COALESCE($2, '') <> '' AND phone = $2 AND COALESCE(brand_key, '') = $3)
         ORDER BY created_at DESC LIMIT 20`,
        [person.ids, person.phone, person.brand_key]
      )
    ]);
    const cv = cvs.rows.find((row) => row.cv_url) || null;
    return res.json({
      ok: true,
      person: {
        ...(await present(person)),
        cv_text: (cvs.rows.find((row) => row.cv_text)?.cv_text || "").slice(0, 12000),
        cv_url: await fileUrl(cv?.cv_url),
        custom_question: cvs.rows.find((row) => row.custom_question)?.custom_question || "",
        interviews: calls.rows.map((row) => ({
          id: row.call_sid,
          at: people.iso(row.created_at),
          score: row.score ?? null,
          recommendation: String(row.recommendation || "").toLowerCase(),
          summary: row.summary || "",
          warmth: row.warmth ?? null,
          fluency: row.fluency ?? null,
          english: row.english || "",
          english_detail: row.english_detail || "",
          experience: row.experience || "",
          area: row.area || "",
          availability: row.availability || "",
          salary: row.salary || "",
          stay_plan: row.stay_plan || "",
          stay_detail: row.stay_detail || "",
          mobility: row.mobility || "",
          outcome: people.OUTCOME_TEXT[row.outcome] || row.outcome_detail || "",
          duration_sec: row.duration_sec ?? null,
          has_audio: !!row.has_audio,
          notes: row.notes || "",
          alt_brand_key: row.alt_brand_key || "",
          alt_role_key: row.alt_role_key || ""
        }))
      }
    });
  });

  // Por qué HRBOT no puede llamar a esta persona, o null si puede. Dos toques seguidos, o dos
  // personas a la vez, no pueden llamar dos veces al mismo candidato.
  const calling = new Set();
  function callProblem(person) {
    if (!canCall()) return { status: 503, error: "calls_unavailable" };
    if (!person.phone) return { status: 400, error: "missing_phone" };
    if (!person.has_text) return { status: 400, error: "missing_cv_text" };
    if (person.in_call || calling.has(person.phone)) return { status: 409, error: "call_in_progress" };
    return null;
  }
  const firstName = (person) => person.name.split(/\s+/)[0] || "esta persona";

  // Entrevista por teléfono ya mismo: la misma llamada que hace el botón del panel.
  route("post", "/app/people/:id/call", "cvs_call", async (req, res) => {
    const person = await reader.loadOne(text(req.params.id), allowedOf(req));
    if (!person) return res.status(404).json({ error: "not_found" });
    const problem = callProblem(person);
    if (problem) return res.status(problem.status).json({ error: problem.error });
    // Desde un aviso es un solo toque, y suena el teléfono de una persona: de noche se pregunta antes.
    if (req.body?.from_notice && !req.body?.sure && isLate()) {
      return res.status(409).json({ error: "late", question: `Son las ${clock(Date.now())}. ¿Que llame igual?` });
    }
    calling.add(person.phone);
    try {
      const found = await query(
        `SELECT id, brand, role, applicant, phone, cv_text, cv_url, custom_question, custom_question_mode
         FROM cvs WHERE id = ANY($1) AND COALESCE(cv_text, '') <> '' ORDER BY created_at DESC LIMIT 1`,
        [person.ids]
      );
      const cv = found.rows[0];
      if (!cv) return res.status(400).json({ error: "missing_cv_text" });
      try {
        await placeOutboundCall({
          to: person.phone,
          brand: cv.brand || person.brand,
          role: cv.role || person.role,
          applicant: person.name,
          cv_id: cv.id,
          cv_text: cv.cv_text,
          cv_summary: String(cv.cv_text).slice(0, cvSummaryLimit),
          resume_url: cv.cv_url || "",
          custom_question: cv.custom_question || "",
          custom_question_mode: cv.custom_question_mode || "exact"
        });
      } catch (err) {
        if (err?.code === "opted_out") return res.status(409).json({ error: "sms_opted_out" });
        logger.error("[app] la llamada no salió", err?.message || err);
        return res.status(502).json({ error: "call_failed" });
      }
      // Si tenía una llamada programada se borra: si no, la volvería a llamar a esa hora.
      if (person.scheduled_call_at) await clearScheduledCall(person.ids);
      return res.json({ ok: true, said: `HRBOT está llamando a ${firstName(person)}.` });
    } finally {
      calling.delete(person.phone);
    }
  });

  // Que llame a una hora. Queda una sola por persona: con todas sus postulaciones, llamaría una vez por cada una.
  route("post", "/app/people/:id/schedule-call", "cvs_call", async (req, res) => {
    if (!hasRolePermission(req.appAuth.role, "cvs_write")) return res.status(403).json({ error: "forbidden" });
    const at = validCallTime(req.body?.at);
    if (!at) return res.status(400).json({ error: "bad_time" });
    const person = await reader.loadOne(text(req.params.id), allowedOf(req));
    if (!person) return res.status(404).json({ error: "not_found" });
    const problem = callProblem(person);
    if (problem) return res.status(problem.status).json({ error: problem.error });
    if (person.scheduled_call_at) await clearScheduledCall(person.ids);
    await setScheduledCall(person.call_id, at);
    return res.json({ ok: true, scheduled_call_at: at, said: `Listo: HRBOT llama a ${firstName(person)} ${whenText(at)}.` });
  });

  // Lo que muestra el aviso abierto (mobile/targets/abierto): en qué está la persona y qué se puede hacer
  // ahora. Los horarios y las preguntas salen de acá para poder ajustarlos sin pasar por TestFlight.
  route("get", "/app/people/:id/notice", null, async (req, res) => {
    const person = await reader.loadOne(text(req.params.id), allowedOf(req));
    if (!person) return res.status(404).json({ error: "not_found" });
    const can = (permission) => hasRolePermission(req.appAuth.role, permission);
    const now = Date.now();
    const canCallNow = can("cvs_call") && !callProblem(person);
    const canSchedule = canCallNow && can("cvs_write");
    const heard = can("calls_audio")
      ? await query(
          `SELECT call_sid, duration_sec FROM calls
           WHERE COALESCE(audio_url, '') <> ''
             AND (cv_id = ANY($1) OR (COALESCE(cv_id, '') = '' AND COALESCE($2, '') <> '' AND phone = $2 AND COALESCE(brand_key, '') = $3))
           ORDER BY (call_sid = $4) DESC, created_at DESC LIMIT 1`,
          [person.ids, person.phone, person.brand_key, text(req.query?.call)]
        )
      : { rows: [] };
    const audio = heard.rows[0];
    let status = "";
    if (person.in_call) status = `HRBOT está hablando con ${firstName(person)}.`;
    else if (Date.parse(person.scheduled_call_at) > now) status = `HRBOT llama ${whenText(person.scheduled_call_at, now)}.`;
    return res.json({
      ok: true,
      status,
      can_call: canCallNow,
      can_schedule: canSchedule,
      slots: canSchedule ? callSlots(now) : [],
      audio: audio ? { id: audio.call_sid, seconds: audio.duration_sec ?? null } : null
    });
  });

  route("post", "/app/people/:id/onboarding", "onboarding_manage", async (req, res) => {
    const person = await reader.loadOne(text(req.params.id), allowedOf(req));
    if (!person) return res.status(404).json({ error: "not_found" });
    const type = req.body?.type === "1099" ? "1099" : "w2";
    const profile = await createOnboarding(
      {
        cv_id: person.id,
        name: person.name,
        phone: person.phone,
        brand: person.brand || person.brand_key,
        role: person.role,
        onboarding_type: type
      },
      allowedOf(req)
    );
    return res.json({ ok: true, onboarding_id: profile?.id || "" });
  });

  // ---- Mensajes ----

  async function conversations(req, limit) {
    const items = await fetchSmsConversations({
      limit,
      query: text(req.query?.q, 80),
      brand: "",
      allowedBrands: allowedOf(req)
    });
    const ids = [...new Set(items.map((item) => item.cv_id).filter(Boolean))];
    const photos = ids.length
      ? await query("SELECT id, cv_photo_url FROM cvs WHERE id = ANY($1) AND COALESCE(cv_photo_url, '') <> ''", [ids])
      : { rows: [] };
    const byId = new Map(photos.rows.map((row) => [row.id, row.cv_photo_url]));
    return Promise.all(
      items.map(async (item) => ({
        phone: item.phone,
        name: item.candidate_name,
        person_id: item.cv_id,
        brand_key: item.brand_key,
        brand_name: brandName(item.brand_key, item.brand),
        role_name: item.role ? displayRole(item.role, item.brand) || item.role : "",
        photo_url: await fileUrl(byId.get(item.cv_id)),
        preview: item.last_preview,
        inbound: item.last_direction === "inbound",
        at: item.last_at,
        opted_out: !!item.opted_out
      }))
    );
  }

  const waiting = (item) => item.inbound && !item.opted_out && people.within(item.at, people.MESSAGE_DAYS, Date.now());

  route("get", "/app/conversations", null, async (req, res) => {
    const items = await conversations(req, 150);
    return res.json({ ok: true, items: items.map((item) => ({ ...item, waiting: waiting(item) })) });
  });

  // ---- Ingresos ----
  // Solo qué papeles faltan y cuáles están. El contenido (Social, dirección, firma) no sale del servidor.

  async function onboardingList(req, { id = "", limit = ONBOARDING_LIMIT } = {}) {
    const profiles = await query(
      `SELECT p.id, p.cv_id, p.name, p.phone, p.brand, p.role, p.doc_types, p.onboarding_type, p.status,
              p.photo_url, p.start_date::text AS start_date, p.last_sms_sent_at, p.policy_ack, p.created_at, p.updated_at,
              c.cv_photo_url
       FROM onboarding_profiles p
       LEFT JOIN cvs c ON c.id = p.cv_id
       ${id ? "WHERE p.id = $2" : ""}
       ORDER BY p.created_at DESC LIMIT $1`,
      id ? [limit, id] : [limit]
    );
    const allowed = allowedOf(req);
    const rows = profiles.rows.filter((row) => !allowed.length || (row.brand && isBrandAllowed(allowed, row.brand)));
    if (!rows.length) return [];
    const docs = await query(
      `SELECT profile_id, doc_type, created_at FROM onboarding_docs WHERE profile_id = ANY($1) ORDER BY created_at DESC`,
      [rows.map((row) => row.id)]
    );
    const byProfile = new Map();
    for (const doc of docs.rows) {
      if (!byProfile.has(doc.profile_id)) byProfile.set(doc.profile_id, []);
      byProfile.get(doc.profile_id).push(doc);
    }
    return Promise.all(
      rows.map(async (row) => {
        const mine = byProfile.get(row.id) || [];
        const docTypes = resolveOnboardingDocTypes(row);
        const progress = computeOnboardingCompletion({ doc_types: docTypes, policy_ack: !!row.policy_ack }, mine);
        const missing = new Set(progress.missing_doc_keys);
        const key = row.brand ? brandKey(row.brand) : "";
        return {
          id: row.id,
          person_id: row.cv_id || "",
          name: row.name || "",
          phone: row.phone || "",
          brand_key: key,
          brand_name: brandName(key, row.brand),
          role_name: row.role ? displayRole(row.role, row.brand) || row.role : "",
          photo_url: await fileUrl(row.photo_url || row.cv_photo_url),
          type: row.onboarding_type || "",
          status: row.status === "hired" ? "contratado" : progress.is_complete ? "completo" : "faltan",
          required: progress.required_count,
          done: progress.completed_count,
          papers: docTypes.filter((doc) => doc?.key).map((doc) => ({
            key: doc.key,
            label: doc.label || doc.key,
            done: !missing.has(doc.key)
          })),
          start_date: row.start_date || "",
          link_sent_at: people.iso(row.last_sms_sent_at),
          created_at: people.iso(row.created_at)
        };
      })
    );
  }

  route("get", "/app/onboarding", "onboarding_manage", async (req, res) => {
    return res.json({ ok: true, items: await onboardingList(req) });
  });

  route("get", "/app/onboarding/:id", "onboarding_manage", async (req, res) => {
    const [item] = await onboardingList(req, { id: text(req.params.id), limit: 1 });
    if (!item) return res.status(404).json({ error: "not_found" });
    return res.json({ ok: true, item });
  });

  // ---- Hoy ----

  route("get", "/app/today", null, async (req, res) => {
    const allowed = allowedOf(req);
    const canOnboard = hasRolePermission(req.appAuth.role, "onboarding_manage");
    const [list, chats, papers] = await Promise.all([
      reader.load({ allowedBrands: allowed }),
      conversations({ appAuth: req.appAuth, query: {} }, 150),
      canOnboard ? onboardingList(req) : Promise.resolve([])
    ]);
    const today = people.buildToday(list);
    const pending = chats.filter(waiting);
    const incomplete = papers.filter((item) => item.status === "faltan");
    const section = async (items) => ({ total: items.length, people: await presentAll(items.slice(0, PREVIEW)) });
    return res.json({
      ok: true,
      now: new Date().toISOString(),
      nuevos: await section(today.nuevos),
      entrevistas: await section(today.entrevistas),
      pruebas_hoy: await section(today.pruebas_hoy),
      pruebas_por_decidir: await section(today.pruebas_por_decidir),
      llamadas: await section(today.llamadas),
      mensajes: { total: pending.length, items: pending.slice(0, PREVIEW) },
      ingresos: canOnboard ? { total: incomplete.length, items: incomplete.slice(0, PREVIEW) } : null,
      stores: today.stores.map((store) => ({ ...store, brand_name: brandName(store.brand_key) })),
      week: today.week
    });
  });

  async function init() {
    await sessions.init();
    if (dbPool) await updates.init();
  }

  return { init, gate, router, notify, called: updates.called, ended: updates.ended };
}

module.exports = { createMobileApi };
