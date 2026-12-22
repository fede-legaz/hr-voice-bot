import { api } from './api';
import type { Guard, Interview, Message, Person } from './types';
import { touch } from './useData';

/** Todo lo que cambia algo en HRBOT. Después, las demás pantallas se refrescan solas. */
async function act<T = unknown>(path: string, body: object = {}): Promise<T> {
  try {
    return await api<T>(path, { method: 'POST', body, timeoutMs: 40_000 });
  } finally {
    // También si falló: pudo haberse hecho aunque la respuesta no llegara.
    touch();
  }
}
const cv = (p: Person) => `/admin/cv/${encodeURIComponent(p.id)}`;
const person = (p: Person) => `/app/people/${encodeURIComponent(p.id)}`;

/** Vale para todas las veces que esa persona se postuló al mismo puesto. '' = volver a considerarla. */
export const decide = (p: Person, decision: 'approved' | 'declined' | 'maybe' | 'hired' | '') => act('/admin/cv/status', { ids: p.ids, decision });

/** Le manda un SMS con el día y la hora. Va solo con la última postulación: HRBOT manda uno por cada una. */
export const scheduleTrial = (p: Person, iso: string) => act<{ notifications?: { /** Cuántos mensajes salieron. */ candidate_sent?: number } }>(`${cv(p)}/trial`, { trial_at: iso, ids: [p.id] });
export const cancelTrial = (p: Person) => act(`${cv(p)}/trial`, { trial_at: '', ids: p.ids });
export const reviewTrial = (p: Person, status: 'hired' | 'rejected' | 'pending') => act(`${cv(p)}/trial-review`, { status, ids: p.ids });

export const callNow = (p: Person) => act(`${person(p)}/call`);
export const cancelCall = (p: Person) => act(`${cv(p)}/scheduled-call`, { scheduled_call_at: '', ids: p.ids });

/** Con una sola postulación: con todas, HRBOT llamaría una vez por cada una. Si ya había una hora puesta, primero se borra. */
export async function scheduleCall(p: Person, iso: string) {
  if (p.scheduled_call_at) await cancelCall(p);
  await act(`/admin/cv/${encodeURIComponent(p.call_id)}/scheduled-call`, { scheduled_call_at: iso, ids: [p.call_id] });
}

/** Las notas viajan con el otro local y puesto sugeridos: si no, el servidor los borra. */
export const saveNotes = (i: Interview, notes: string) => act(`/admin/calls/${encodeURIComponent(i.id)}/notes`, { notes, alt_brand_key: i.alt_brand_key, alt_role_key: i.alt_role_key });

export const startOnboarding = (p: Person, type: 'w2' | '1099') => act<{ onboarding_id: string }>(`${person(p)}/onboarding`, { type });
export const sendPapersLink = (id: string) => act(`/admin/onboarding/${encodeURIComponent(id)}/send-sms`);
export const markHired = (id: string) => act(`/admin/onboarding/${encodeURIComponent(id)}/hire`);

export const sendMessage = (to: string, body: string) => act<{ message?: Message; guard?: Guard }>('/admin/messages/send', { to, body });
export const allowMore = (to: string) => act('/admin/messages/override', { to });
