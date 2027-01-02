import { addDays, dayOf, miamiToIso, minutesNow, today } from './format';
import type { Conversation, Filter, FullPerson, Interview, Me, Message, Onboarding, Person, PushKind, Stage, Today } from './types';

/** Datos inventados para mostrar la app sin tocar HRBOT: ninguna persona es real. Solo con EXPO_PUBLIC_DEMO=1.
 *  Los teléfonos son 555-01xx, que no existen. */
const start = Date.now();
const iso = (minAgo: number) => new Date(start - minAgo * 60_000).toISOString();
const HOUR = 60;
const DAY = 24 * HOUR;
/** Un día contando desde hoy, a una hora de Miami. */
const at = (days: number, hour: number) => miamiToIso(addDays(today(), days), hour * 60);

const STORES: Record<string, { name: string; address: string }> = {
  campo: { name: 'New Campo Argentino', address: '' },
  yes_71: { name: 'Yes! Cafe – Miami Beach (71st St)', address: '' },
  yes_pizza: { name: 'Yes! Cafe & Pizza (MiMo / 79th St)', address: '' },
  mexi: { name: 'Mexi Cafe', address: '' },
};
/** Quien elige los dos Yes lleva una marca que no es un local, y sale al filtrar por cualquiera de ellos. */
const BOTH = { key: 'yes', name: 'Yes! Cafe (los dos)', stores: ['yes_71', 'yes_pizza'] };
const inStore = (p: Person, store: string) => !store || p.brand_key === store || (p.brand_key === BOTH.key && BOTH.stores.includes(store));
const prefs: Record<PushKind, boolean> = { applications: true, interviews: true, messages: true };
const me: Me = {
  user: { email: 'demo@example.com', role: 'admin', photo_url: '', all_brands: true },
  permissions: { calls_audio: true, calls_notes: true, cvs_call: true, cvs_write: true, onboarding_manage: true },
  brands: Object.entries(STORES).map(([key, s]) => ({ key, ...s })),
  can_call: true,
  push: { registered: true, prefs },
};

const talk = (minAgo: number, score: number, summary: string, extra: Partial<Interview> = {}): Interview => ({
  id: `llamada-${minAgo}`, at: iso(minAgo), score, recommendation: score >= 75 ? 'advance' : score >= 55 ? 'review' : 'reject', summary, warmth: Math.round(score / 10), fluency: Math.max(4, Math.round(score / 11)),
  english: 'conversational', english_detail: '', experience: '', area: '', availability: '', salary: '', stay_plan: 'permanent', stay_detail: '', mobility: 'yes', outcome: '', duration_sec: 28, has_audio: true, notes: '', alt_brand_key: '', alt_role_key: '', ...extra,
});
type Extra = Partial<FullPerson> & { talk?: Interview };
let last = 0;
function person(name: string, brand_key: string, roles: string, stage: Stage, applied: number, { talk: interview, ...extra }: Extra = {}): FullPerson {
  last += 1;
  const id = `demo-${last}`;
  const positions = roles.split(', ');
  const [role_name] = positions;
  return {
    id, ids: [id], name, phone: `+1305555${String(100 + last).padStart(4, '0')}`, brand_key, brand_name: STORES[brand_key]?.name ?? BOTH.name, role: role_name, role_name, positions, photo_url: '', source_name: ['Página de empleos', 'Indeed', 'Google', 'Facebook'][last % 4],
    applied_at: iso(applied), times_applied: 1, stage, decision: '', onboarding_id: '', scheduled_call_at: '', trial_at: '', trial_state: '', has_text: true, call_id: id, calls: interview ? 1 : 0, last_call_at: interview?.at || '', last_outcome: '',
    interview_id: interview?.id || '', interview_at: interview?.at || '', score: interview?.score ?? null, recommendation: interview?.recommendation || '', in_call: '', cv_url: '', custom_question: '', interviews: interview ? [interview] : [],
    cv_text: stage === 'nuevo' ? `Name: ${name}\nEmail: ${name.split(' ')[0].toLowerCase()}@example.com\nPhone: 305555${String(100 + last).padStart(4, '0')}\nRoles: ${roles}\nReferred by: nobody\nAnswers:\n- ¿Cuánta experiencia tenés?: Dos años en un restaurante de Brickell\n- ¿Qué días podés trabajar?: De martes a domingo\n- ¿Cuándo podés empezar?: Esta semana` : `${name}\n${role_name}\n\nExperiencia\n2023 a 2026: ${role_name} en un restaurante de Brickell. Atención de hasta 12 mesas, apertura y cierre.\n2021 a 2023: Ayudante en una cafetería de Doral.\n\nIdiomas\nEspañol nativo, inglés conversacional.\n\nDisponibilidad\nTiempo completo, incluidos fines de semana.`, ...extra,
  };
}

/** Los de semanas anteriores: con pocos no se nota si los filtros sirven. */
function crowd(): FullPerson[] {
  const first = ['Agustina', 'Hernán', 'Rocío', 'Emilio', 'Natalia', 'Sergio', 'Daniela', 'Iván', 'Pilar', 'Óscar', 'Micaela'];
  const family = ['Acosta', 'Benítez', 'Cabrera', 'Domínguez', 'Escobar', 'Figueroa', 'Godoy'];
  const where = ['campo', 'campo', 'yes_71', 'campo', 'yes_pizza', 'campo', 'mexi', 'campo', 'yes'];
  const jobs: Record<string, string[]> = { campo: ['Server / Runner', 'Cocinero', 'Hostess', 'Lavaplatos', 'Prep cook', 'Cocinero, Prep cook'], mexi: ['Cocinero', 'Food truck', 'Caja / Front'], other: ['Caja / Front', 'Cocinero', 'Pizzero', 'Prep cook', 'Caja / Front, Prep cook'] };
  const stages: Stage[] = ['nuevo', 'no_contesto', 'descartado', 'nuevo', 'entrevistado', 'no_contesto', 'descartado', 'nuevo'];
  return Array.from({ length: 77 }, (_, i) => {
    const [store, stage, ago] = [where[i % where.length], stages[i % stages.length], (3 + i * 1.7) * DAY];
    const roles = jobs[store] ?? jobs.other;
    return person(`${first[i % first.length]} ${family[i % family.length]}`, store, roles[i % roles.length], stage, ago, {
      ...(stage === 'entrevistado' ? { talk: talk(ago - 5 * HOUR - i, 45 + ((i * 7) % 50), 'Contestó todo y tiene experiencia en cocina y salón.', { availability: 'Tiempo completo' }) } : null),
      ...(stage === 'no_contesto' ? { calls: 1, last_call_at: iso(ago - 6 * HOUR), last_outcome: 'No contestó' } : null),
      ...(stage === 'descartado' ? { decision: 'declined' } : null),
    });
  });
}

const people: FullPerson[] = [
  person('Lucía Fernández', 'campo', 'Server / Runner', 'nuevo', 18, { cv_url: 'https://example.com/cv.pdf' }),
  person('Mateo Rojas', 'mexi', 'Cocinero, Lavaplatos', 'nuevo', 52),
  person('Valentina Suárez', 'yes', 'Caja / Front', 'nuevo', 3 * HOUR),
  person('Diego Paredes', 'yes_pizza', 'Pizzero', 'nuevo', 7 * HOUR, { times_applied: 2 }),
  person('Camila Ortiz', 'campo', 'Hostess', 'nuevo', 26 * HOUR),
  person('Andrés Molina', 'mexi', 'Lavaplatos', 'nuevo', 40 * HOUR, { scheduled_call_at: miamiToIso(today(), Math.min(23 * 60 + 30, minutesNow() + 90)) }),
  person('Ana Beltrán', 'campo', 'Server / Runner', 'entrevistado', 2 * DAY, { talk: talk(95, 92, 'Muy buena onda y clara al hablar. Tres años en salón en Brickell, maneja 12 mesas y vinos. Puede empezar esta semana.', { experience: 'Tres años en salón y barra en Brickell', area: 'Little Havana', availability: 'Martes a domingo, cualquier horario', salary: '$16 la hora más propinas', english: 'fluent', english_detail: 'Habló en inglés sin trabarse' }) }),
  person('Joaquín Vera', 'yes_pizza', 'Pizzero', 'entrevistado', 2 * DAY, { talk: talk(5 * HOUR, 81, 'Trabajó con horno a leña y masa madre. Prolijo para contar cómo organiza la línea.', { experience: 'Cuatro años en pizzerías', area: 'North Beach', availability: 'Noches', salary: '$20 la hora', english: 'basic' }) }),
  person('Sofía Ledesma', 'yes_71', 'Caja / Front', 'entrevistado', 3 * DAY, { talk: talk(22 * HOUR, 64, 'Simpática, con poca experiencia en café. Estudia a la mañana y solo puede después de las 2.', { experience: 'Un verano en una heladería', area: 'Miami Beach', availability: 'De 2 pm al cierre', english: 'conversational' }) }),
  person('Bruno Salas', 'mexi', 'Cocinero', 'entrevistado', 4 * DAY, { talk: talk(30 * HOUR, 41, 'Respondió corto y no pudo explicar su experiencia. No tiene cómo llegar a la noche.', { experience: 'Dice un año, sin detalles', area: 'Homestead', availability: 'Solo mañanas', english: 'none', mobility: 'no' }) }),
  person('Martina Gómez', 'campo', 'Server / Runner', 'aprobado', 5 * DAY, { decision: 'approved', trial_at: at(0, 23.5), trial_state: 'agendada', talk: talk(2 * DAY, 88, 'Excelente trato y experiencia en parrilla argentina.', { experience: 'Dos años en una parrilla de Doral', availability: 'Tiempo completo', english: 'conversational' }) }),
  person('Tomás Aguirre', 'mexi', 'Bartender', 'aprobado', 6 * DAY, { decision: 'approved', trial_at: at(1, 17), trial_state: 'agendada', talk: talk(3 * DAY, 79, 'Conoce coctelería mexicana y trabaja rápido.', { experience: 'Barra de hotel, tres años', availability: 'Noches y fines de semana' }) }),
  person('Paula Ibarra', 'yes_71', 'Caja / Front', 'aprobado', 7 * DAY, { decision: 'approved', trial_at: at(-1, 10), trial_state: 'por_decidir', talk: talk(4 * DAY, 84, 'Ordenada, con buen manejo de caja y de Toast.', { experience: 'Caja en un supermercado y en un café', availability: 'Mañanas' }) }),
  person('Nicolás Duarte', 'campo', 'Parrillero', 'aprobado', 6 * DAY, { decision: 'approved', talk: talk(3 * DAY, 90, 'Diez años de parrilla. Habla con mucha seguridad.', { experience: 'Diez años en parrilla', salary: '$24 la hora' }) }),
  person('Julieta Campos', 'yes_pizza', 'Caja / Front', 'no_contesto', 2 * DAY, { calls: 2, last_call_at: iso(20 * HOUR), last_outcome: 'No contestó' }),
  person('Ramiro Quiroga', 'mexi', 'Server / Runner', 'no_contesto', 3 * DAY, { calls: 1, last_call_at: iso(26 * HOUR), last_outcome: 'Buzón de voz' }),
  person('Elena Prado', 'yes_71', 'Caja / Front', 'indeciso', 8 * DAY, { decision: 'maybe', talk: talk(6 * DAY, 68, 'Buena actitud. Dudó con los fines de semana.', { availability: 'Lunes a viernes' }) }),
  person('Carolina Méndez', 'campo', 'Server / Runner', 'contratado', 16 * DAY, { decision: 'hired', onboarding_id: 'ingreso-1', trial_at: at(-9, 18), trial_state: 'cerrada', talk: talk(13 * DAY, 91, 'Gran presencia y mucha experiencia.', {}) }),
  person('Facundo Ríos', 'mexi', 'Cocinero', 'contratado', 20 * DAY, { decision: 'hired', onboarding_id: 'ingreso-2', trial_at: at(-12, 16), trial_state: 'cerrada', talk: talk(17 * DAY, 77, 'Rápido y prolijo.', {}) }),
  person('Irina Soto', 'yes_71', 'Caja / Front', 'contratado', 24 * DAY, { decision: 'hired', onboarding_id: 'ingreso-3', talk: talk(21 * DAY, 86, 'Latte art y muy buen inglés.', {}) }),
  person('Gabriel Núñez', 'yes_pizza', 'Delivery', 'contratado', 9 * DAY, { decision: 'hired', talk: talk(8 * DAY, 74, 'Tiene auto y conoce la zona.', {}) }),
  person('Pedro Lagos', 'campo', 'Lavaplatos', 'descartado', 10 * DAY, { decision: 'declined', talk: talk(9 * DAY, 35, 'No puede ninguna noche ni fin de semana.', {}) }),
  ...crowd(),
];
const find = (id: string) => people.find((p) => p.ids.includes(id));
const byName = (name: string) => people.find((p) => p.name === name)!;

let sent = 0;
const msg = (direction: 'inbound' | 'outbound', body: string, minAgo: number): Message => ({ id: `m${(sent += 1)}`, created_at: iso(minAgo), direction, body, status: direction === 'outbound' ? 'delivered' : 'received' });
const chats = new Map<string, Message[]>([
  [byName('Ana Beltrán').phone, [msg('outbound', 'Hola Ana, soy del equipo de New Campo Argentino. ¡Gracias por la entrevista!', 80), msg('inbound', '¡Gracias a ustedes! ¿Saben cuándo podría ir a hacer la prueba?', 34)]],
  [byName('Martina Gómez').phone, [msg('outbound', 'Hola Martina, tu día de prueba en New Campo Argentino quedó agendado. ¡Te esperamos!', 26 * HOUR), msg('inbound', 'Perfecto, ahí estaré. ¿Llevo zapatos negros?', 25 * HOUR), msg('outbound', 'Sí, zapatos negros y cómodos. El uniforme te lo damos nosotros.', 24.5 * HOUR), msg('inbound', 'Genial, gracias 🙌', 70)]],
  [byName('Paula Ibarra').phone, [msg('inbound', 'Hola, me encantó el lugar. ¿Tienen novedades?', 5 * HOUR)]],
  [byName('Tomás Aguirre').phone, [msg('inbound', '¿Hay estacionamiento cerca?', 28 * HOUR), msg('outbound', 'Sí, atrás del local hay un parking gratis.', 27 * HOUR)]],
  [byName('Nicolás Duarte').phone, [msg('outbound', 'Hola Nicolás, ¿podés venir a una prueba esta semana?', 3 * DAY)]],
]);
const waiting = (list: Message[]) => list[list.length - 1]?.direction === 'inbound';
function conversations(q: string): Conversation[] {
  return [...chats].map(([phone, list]) => {
    const p = people.find((x) => x.phone === phone);
    const m = list[list.length - 1];
    return { phone, name: p?.name || '', person_id: p?.id || '', brand_key: p?.brand_key || '', brand_name: p?.brand_name || '', role_name: p?.role_name || '', photo_url: '', preview: m.body, inbound: m.direction === 'inbound', at: m.created_at, opted_out: false, waiting: waiting(list) };
  }).filter((c) => matches(`${c.name} ${c.phone}`, q)).sort((a, b) => b.at.localeCompare(a.at));
}

const PAPERS = [['id', 'Identificación'], ['ssn', 'Social Security'], ['i9', 'I-9'], ['w4', 'W-4'], ['deposito', 'Depósito directo'], ['reglamento', 'Reglamento firmado']];
function onboarding(id: string, p: FullPerson, done: number, extra: Partial<Onboarding> = {}): Onboarding {
  return { id, person_id: p.id, name: p.name, phone: p.phone, brand_key: p.brand_key, brand_name: p.brand_name, role_name: p.role_name, photo_url: '', type: 'w2', status: done === PAPERS.length ? 'completo' : 'faltan', required: PAPERS.length, done, papers: PAPERS.map(([key, label], i) => ({ key, label, done: i < done })), start_date: addDays(today(), 3), link_sent_at: iso(2 * DAY), created_at: iso(3 * DAY), ...extra };
}
const entries: Onboarding[] = [
  onboarding('ingreso-1', byName('Carolina Méndez'), 4),
  onboarding('ingreso-2', byName('Facundo Ríos'), 1),
  onboarding('ingreso-3', byName('Irina Soto'), 6),
];

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const matches = (text: string, q: string) => plain(text).includes(plain(q.trim())) || (/^\d{3,}$/.test(q.replace(/\D/g, '')) && text.replace(/\D/g, '').includes(q.replace(/\D/g, '')));
const slug = (name: string) => plain(name).replace(/[^a-z]+/g, '_');
const inTrial = (p: Person) => ['agendada', 'por_decidir', 'en_espera'].includes(p.trial_state);
const isIn = (p: Person, f: Filter) => f === 'todos' || (f === 'prueba' ? inTrial(p) : p.stage === f);
const FILTERS: Filter[] = ['nuevo', 'no_contesto', 'entrevistado', 'aprobado', 'indeciso', 'contratado', 'descartado', 'prueba', 'todos'];

function todayData(): Today {
  const section = (list: Person[]) => ({ total: list.length, people: list });
  const recent = (at: string, days: number) => at > iso(days * DAY);
  const nuevos = people.filter((p) => p.stage === 'nuevo' && recent(p.applied_at, 14));
  const entrevistas = people.filter((p) => p.stage === 'entrevistado' && !p.trial_at && recent(p.interview_at, 21)).sort((a, b) => (b.score || 0) - (a.score || 0));
  const hoy = people.filter((p) => p.trial_at && dayOf(p.trial_at) === today() && p.trial_state !== 'cerrada');
  const decidir = people.filter((p) => p.trial_state === 'por_decidir' && dayOf(p.trial_at) !== today());
  const unread = conversations('').filter((c) => c.waiting);
  const missing = entries.filter((o) => o.status === 'faltan');
  const count = (list: Person[], key: string) => list.filter((p) => p.brand_key === key).length;
  return {
    now: new Date().toISOString(), nuevos: section(nuevos), entrevistas: section(entrevistas), pruebas_hoy: section(hoy), pruebas_por_decidir: section(decidir),
    llamadas: section(people.filter((p) => p.scheduled_call_at && dayOf(p.scheduled_call_at) === today())), mensajes: { total: unread.length, items: unread }, ingresos: { total: missing.length, items: missing },
    stores: Object.keys(STORES).map((key) => ({ brand_key: key, brand_name: STORES[key].name, nuevos: count(nuevos, key), entrevistas: count(entrevistas, key), pruebas: count([...hoy, ...decidir], key) })).filter((s) => s.nuevos + s.entrevistas + s.pruebas),
    week: [6, 9, 4, 11, 8, 13, 5].map((n, i) => ({ date: addDays(today(), i - 6), count: n })),
  };
}

const decisions: Record<string, Stage> = { approved: 'aprobado', declined: 'descartado', maybe: 'indeciso', hired: 'contratado' };
function setDecision(p: FullPerson, decision: string) {
  p.decision = decision;
  p.stage = decisions[decision] || (p.interview_id ? 'entrevistado' : p.calls ? 'no_contesto' : 'nuevo');
  if (p.trial_state && (p.stage === 'contratado' || p.stage === 'descartado')) p.trial_state = 'cerrada';
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Contesta lo mismo que el servidor, con los datos de arriba. Lo que se toca queda hasta recargar. */
export async function demo(raw: string, options: { method?: string; body?: unknown }): Promise<unknown> {
  await wait(options.body || options.method ? 650 : 260);
  const url = new URL(raw, 'https://demo.invalid');
  const path = decodeURIComponent(url.pathname);
  const q = url.searchParams;
  const body = (options.body || {}) as Record<string, any>;
  const ok = (data: object = {}) => JSON.parse(JSON.stringify({ ok: true, ...data }));
  const id = path.split('/')[3] || '';

  if (path === '/app/login') return ok({ token: 'demo', ...me });
  if (path === '/app/me') return ok(me);
  if (path === '/app/push/prefs') { Object.assign(prefs, body.prefs); return ok({ prefs }); }
  if (path === '/app/today') return ok(todayData());
  if (path === '/app/people') {
    const [filter, brand, position, from] = [(q.get('filter') || 'todos') as Filter, q.get('brand') || '', q.get('position') || '', Number(q.get('offset') || 0)];
    const found = people.filter((p) => matches(`${p.name} ${p.phone}`, q.get('q') || '')).sort((a, b) => b.applied_at.localeCompare(a.applied_at));
    const does = (p: Person, key = position) => !key || p.positions.some((name) => slug(name) === key);
    const shown = found.filter((p) => isIn(p, filter) && inStore(p, brand) && does(p));
    if (filter === 'prueba') shown.sort((a, b) => a.trial_at.localeCompare(b.trial_at));
    const near = found.filter((p) => isIn(p, filter) && inStore(p, brand));
    return ok({
      counts: Object.fromEntries(FILTERS.map((f) => [f, found.filter((p) => isIn(p, f) && inStore(p, brand) && does(p)).length])),
      positions: [...new Set(near.flatMap((p) => p.positions))].map((name) => ({ key: slug(name), name, count: near.filter((p) => does(p, slug(name))).length })).sort((a, b) => b.count - a.count),
      stores: Object.fromEntries(Object.keys(STORES).map((key) => [key, found.filter((p) => isIn(p, filter) && inStore(p, key) && does(p)).length])),
      total: shown.length, next_offset: from + 30 < shown.length ? from + 30 : null, people: shown.slice(from, from + 30),
    });
  }
  if (path === '/app/conversations') return ok({ items: conversations(q.get('q') || '') });
  if (path === '/app/onboarding') return ok({ items: entries });
  if (path.startsWith('/app/onboarding/')) return ok({ item: entries.find((o) => o.id === id) });
  if (path.startsWith('/app/people/')) {
    const p = find(id)!;
    if (path.endsWith('/call')) {
      p.in_call = 'in-progress';
      setTimeout(() => {
        const done = talk((start - Date.now()) / 60_000, 87, 'Entrevista de muestra: contestó con ganas, tiene experiencia y puede empezar enseguida.', { id: `llamada-${Date.now()}`, experience: 'Dos años en un puesto parecido', availability: 'Tiempo completo' });
        Object.assign(p, { in_call: '', scheduled_call_at: '', calls: p.calls + 1, interviews: [done, ...p.interviews], interview_id: done.id, interview_at: done.at, score: done.score, recommendation: done.recommendation, last_call_at: done.at });
        setDecision(p, p.decision);
      }, 9_000);
      return ok();
    }
    if (path.endsWith('/onboarding')) {
      const made = onboarding(`ingreso-${entries.length + 1}`, p, 0, { type: body.type, link_sent_at: '', start_date: '' });
      entries.unshift(made);
      p.onboarding_id = made.id;
      return ok({ onboarding_id: made.id });
    }
    return ok({ person: p });
  }
  if (path === '/admin/cv/status') { for (const one of body.ids) setDecision(find(one)!, body.decision); return ok(); }
  if (path.startsWith('/admin/cv/')) {
    const p = find(id)!;
    if (path.endsWith('/trial')) {
      Object.assign(p, { trial_at: body.trial_at, trial_state: body.trial_at ? 'agendada' : '' });
      if (body.trial_at) chats.set(p.phone, [...(chats.get(p.phone) || []), msg('outbound', `Hola ${p.name.split(' ')[0]}, tu día de prueba en ${p.brand_name} quedó agendado. ¡Te esperamos!`, 0)]);
      return ok({ notifications: { candidate_sent: 1 } });
    }
    if (path.endsWith('/trial-review')) {
      setDecision(p, body.status === 'hired' ? 'hired' : body.status === 'rejected' ? 'declined' : 'maybe');
      if (body.status === 'pending') p.trial_state = 'en_espera';
      return ok();
    }
    if (path.endsWith('/scheduled-call')) { p.scheduled_call_at = body.scheduled_call_at; return ok(); }
  }
  if (path.endsWith('/notes')) { for (const p of people) for (const i of p.interviews) if (i.id === id) i.notes = body.notes; return ok(); }
  if (path === '/admin/messages/thread') {
    const phone = q.get('phone') || '';
    const p = people.find((x) => x.phone === phone);
    const list = chats.get(phone) || [];
    let unanswered = 0;
    while (unanswered < list.length && list[list.length - 1 - unanswered].direction === 'outbound') unanswered += 1;
    return ok({ phone, opted_out: false, contact: { cv_id: p?.id || '', candidate_name: p?.name || '', brand: p?.brand_name || '', brand_key: p?.brand_key || '', role: p?.role_name || '' }, guard: { blocked_pending: unanswered >= 3 && !allowed.has(phone) }, messages: list });
  }
  if (path === '/admin/messages/send') {
    allowed.delete(body.to);
    chats.set(body.to, [...(chats.get(body.to) || []), { ...msg('outbound', body.body, 0), created_at: new Date().toISOString() }]);
    return ok();
  }
  if (path === '/admin/messages/override') { allowed.add(body.to); return ok(); }
  if (path.startsWith('/admin/onboarding/')) {
    const o = entries.find((x) => x.id === id)!;
    if (path.endsWith('/hire')) o.status = 'contratado';
    else o.link_sent_at = new Date().toISOString();
    return ok();
  }
  return ok();
}
const allowed = new Set<string>();
