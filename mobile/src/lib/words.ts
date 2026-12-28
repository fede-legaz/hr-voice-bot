import type { Filter, Interview, Person } from './types';

type Tone = 'good' | 'bad' | 'warn' | 'even';
export const STAGES: Record<Person['stage'], { text: string; tone: Tone }> = {
  nuevo: { text: 'Nuevo', tone: 'warn' },
  no_contesto: { text: 'No contestó', tone: 'even' },
  entrevistado: { text: 'Para decidir', tone: 'warn' },
  aprobado: { text: 'Aprobado', tone: 'good' },
  indeciso: { text: 'En duda', tone: 'even' },
  contratado: { text: 'Contratado', tone: 'good' },
  descartado: { text: 'Descartado', tone: 'bad' },
};
/** En el orden en que avanza una persona. */
export const FILTERS: { key: Filter; text: string }[] = [
  { key: 'todos', text: 'Todos' },
  { key: 'nuevo', text: 'Nuevos' },
  { key: 'entrevistado', text: 'Para decidir' },
  { key: 'aprobado', text: 'Aprobados' },
  { key: 'prueba', text: 'A prueba' },
  { key: 'no_contesto', text: 'No contestaron' },
  { key: 'indeciso', text: 'En duda' },
  { key: 'contratado', text: 'Contratados' },
  { key: 'descartado', text: 'Descartados' },
];
export const RECOMMEND: Record<string, { text: string; tone: Tone }> = {
  advance: { text: 'Avanzar', tone: 'good' },
  review: { text: 'Mirar bien', tone: 'warn' },
  reject: { text: 'No avanzar', tone: 'bad' },
};
export const scoreTone = (score: number): Tone => (score >= 75 ? 'good' : score >= 55 ? 'warn' : 'bad');

/** Lo más importante de una persona, en dos palabras. Una prueba a la vista gana. */
export function statusOf(p: Person): { text: string; tone: Tone } {
  if (p.in_call) return { text: 'En llamada', tone: 'good' };
  if (p.trial_state === 'agendada') return { text: 'Prueba agendada', tone: 'good' };
  if (p.trial_state === 'por_decidir') return { text: '¿Cómo le fue?', tone: 'warn' };
  if (p.stage === 'no_contesto' && p.last_outcome) return { text: p.last_outcome, tone: 'even' };
  return STAGES[p.stage];
}

/** Lo que dice el servidor, en criollo. */
const ERRORS: Record<string, string> = {
  invalid_credentials: 'El correo o la contraseña no coinciden.',
  inactive_user: 'Tu usuario está desactivado. Hablá con quien administra HRBOT.',
  too_many_attempts: 'Demasiados intentos. Esperá 15 minutos y probá de nuevo.',
  session_expired: 'Se cerró tu sesión. Entrá de nuevo.',
  forbidden: 'Tu usuario no tiene permiso para esto.',
  brand_not_allowed: 'Es de un local que no tenés asignado.',
  not_available_in_app: 'Esto todavía se hace desde el panel web.',
  not_found: 'No lo encontramos. Puede que lo hayan borrado.',
  call_in_progress: 'Ya hay una llamada en curso con esta persona.',
  calls_unavailable: 'Las llamadas no están configuradas en HRBOT.',
  call_failed: 'La llamada no salió. Probá de nuevo en un rato.',
  missing_phone: 'No tiene un teléfono cargado.',
  missing_cv_text: 'No hay datos de esta persona para que HRBOT la entreviste.',
  sms_opted_out: 'Pidió no recibir más SMS. Llamala por teléfono.',
  sms_cooldown: 'Esperá un minuto antes de mandarle otro mensaje.',
  sms_pending_limit: 'Ya le mandaste 3 mensajes sin respuesta.',
  message_too_long: 'El mensaje es muy largo.',
  messages_send_failed: 'El mensaje no salió. Probá de nuevo.',
  onboarding_sms_failed: 'No se pudo mandar el link. Revisá que el teléfono esté bien.',
  bad_time: 'Esa hora ya no se puede. Elegí otra.',
  no_audio: 'Esta entrevista no tiene audio.',
  db_unavailable: 'HRBOT está tardando en contestar. Probá de nuevo en un rato.',
};
export const errorFor = (code: string) => ERRORS[code] || 'No se pudo completar. Probá de nuevo.';

const ENGLISH: Record<string, string> = { none: 'No habla', basic: 'Básico', conversational: 'Conversa', fluent: 'Fluido' };
const STAY: Record<string, string> = { permanent: 'Permanente', temporary: 'Por un tiempo' };
const MOBILITY: Record<string, string> = { yes: 'Llega sin problema', no: 'Se le complica' };
const shown = (map: Record<string, string>, raw: string) => map[raw.toLowerCase()] || (/^(unknown|sin_dato|n\/a)$/i.test(raw) ? '' : raw);
/** Lo que contó en la entrevista, solo lo que se sabe. */
export function facts(i: Interview): { label: string; value: string }[] {
  const stay = shown(STAY, i.stay_plan);
  return [
    { label: 'Experiencia', value: i.experience },
    { label: 'Disponibilidad', value: i.availability },
    { label: 'Inglés', value: [shown(ENGLISH, i.english), i.english_detail].filter(Boolean).join('. ') },
    { label: 'Pretende ganar', value: i.salary },
    { label: 'Vive en', value: i.area },
    { label: 'Cómo llega', value: shown(MOBILITY, i.mobility) },
    { label: 'Se queda en Estados Unidos', value: [stay, i.stay_detail].filter(Boolean).join(', ') },
  ].filter((f) => f.value);
}
