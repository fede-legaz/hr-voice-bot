/** Fechas y horas siempre en hora de Miami y con el mes primero, tenga el teléfono la hora que tenga. */
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const pad = (n: number) => String(n).padStart(2, '0');

/** Domingo número `nth` de un mes. */
function sunday(year: number, month: number, nth: number) {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return 1 + ((7 - first) % 7) + (nth - 1) * 7;
}
/** Horas de diferencia con UTC. Horario de verano: del segundo domingo de marzo al primero de noviembre, a las 2 am. */
function offset(utc: number): number {
  const year = new Date(utc).getUTCFullYear();
  const starts = Date.UTC(year, 2, sunday(year, 3, 2), 7);
  const ends = Date.UTC(year, 10, sunday(year, 11, 1), 6);
  return utc >= starts && utc < ends ? -4 : -5;
}
/** Partes de la hora de Miami. */
function miami(when: string | number) {
  const utc = typeof when === 'number' ? when : Date.parse(when);
  const d = new Date(utc + offset(utc) * HOUR);
  return { ymd: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
/** Fecha y minutos del reloj de Miami → el instante exacto. */
export function miamiToIso(ymd: string, minutes: number): string {
  const wall = Date.parse(`${ymd}T00:00:00Z`) + minutes * 60_000;
  const guess = wall - offset(wall + 5 * HOUR) * HOUR;
  return new Date(wall - offset(guess) * HOUR).toISOString();
}

export const today = (now = Date.now()) => miami(now).ymd;
export const minutesNow = (now = Date.now()) => miami(now).minutes;
export const addDays = (ymd: string, days: number) => new Date(Date.parse(`${ymd}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** 'YYYY-MM-DD' → 'MM/DD/YYYY'. */
export function mdy(ymd: string | null | undefined): string {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[2]}/${m[3]}/${m[1]}` : '—';
}
export const dayOf = (iso: string) => (iso ? miami(iso).ymd : '');
export const date = (iso: string) => mdy(dayOf(iso));

/** 570 → '9:30 am' */
export function hourLabel(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  return `${h % 12 || 12}:${pad(minutes % 60)} ${h < 12 ? 'am' : 'pm'}`;
}
export const clock = (iso: string) => (iso ? hourLabel(miami(iso).minutes) : '—');

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const weekday = (ymd: string) => DAYS[new Date(`${ymd}T12:00:00Z`).getUTCDay()] || '';

const between = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY);
/** 'Hoy', 'Mañana', 'el viernes 12/26'… */
export function dayName(ymd: string, now = Date.now()): string {
  const gap = between(today(now), ymd);
  if (gap === 0) return 'hoy';
  if (gap === 1) return 'mañana';
  if (gap === -1) return 'ayer';
  return `el ${weekday(ymd)} ${mdy(ymd).slice(0, 5)}`;
}
/** 'mañana a las 10:00 am' */
export const when = (iso: string, now = Date.now()) => `${dayName(dayOf(iso), now)} a las ${clock(iso)}`;

/** ¿Todavía no pasó? */
export const isAhead = (iso: string, now = Date.now()) => !!iso && Date.parse(iso) > now;

export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '';
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const days = between(dayOf(iso), today(now));
  if (days < 1) return `hace ${Math.max(1, Math.round(min / 60))} h`;
  if (days === 1) return 'ayer';
  return days < 30 ? `hace ${days} días` : date(iso);
}
/** En qué tanda va una postulación al recorrer la lista. */
export function batch(iso: string, now = Date.now()): string {
  const gap = between(dayOf(iso), today(now));
  return gap <= 0 ? 'Hoy' : gap === 1 ? 'Ayer' : gap < 7 ? 'Últimos 7 días' : 'Antes';
}
/** Para las listas de mensajes: la hora si es de hoy, si no el día. */
export function stamp(iso: string, now = Date.now()): string {
  const gap = between(dayOf(iso), today(now));
  if (gap <= 0) return clock(iso);
  if (gap === 1) return 'ayer';
  return gap < 7 ? weekday(dayOf(iso)) : date(iso).slice(0, 5);
}

/** '+13055550123' → '(305) 555-0123' */
export function phone(raw: string): string {
  const d = String(raw || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : raw;
}
/** Un link larguísimo (el del calendario) se muestra corto: "calendar.google.com/…". */
export const shortLinks = (text: string) => String(text || '').replace(/https?:\/\/([^\s/]+)\/\S{24,}/g, '$1/…');
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'esta persona';
export function lasted(sec: number | null): string {
  if (!sec) return '';
  return `${Math.floor(sec / 60)}:${pad(Math.round(sec) % 60)}`;
}
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
