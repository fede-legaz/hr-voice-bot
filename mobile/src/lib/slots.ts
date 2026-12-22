import { addDays, minutesNow, today } from './format.ts';

/** Horas que se ofrecen: cada 30 minutos, y las de hoy solo si faltan al menos 10. */
export function slots(ymd: string, from: number, to: number, now = Date.now()): number[] {
  const first = ymd === today(now) ? minutesNow(now) + 10 : 0;
  const list: number[] = [];
  for (let m = from * 60; m <= to * 60; m += 30) if (m >= first) list.push(m);
  return list;
}
/** Los próximos días que todavía tienen alguna hora libre. */
export const nextDays = (count: number, from: number, to: number, now = Date.now()) =>
  Array.from({ length: count + 1 }, (_, i) => addDays(today(now), i)).filter((d) => slots(d, from, to, now).length).slice(0, count);
