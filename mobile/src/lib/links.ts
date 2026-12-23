/** A dónde lleva tocar un aviso. Del aviso solo se usan estos tres datos y se revisan: nunca abre una dirección que venga adentro. */
export type Target = { pathname: '/persona/[id]'; params: { id: string } } | { pathname: '/chat/[phone]'; params: { phone: string; escribir?: '1' } } | '/postulantes' | '/mensajes';

const ID = /^[\w-]{1,80}$/;
const PHONE = /^\+?\d{7,15}$/;

/** El botón Llamar de un aviso: solo un número, nunca otra dirección. */
export const dialFor = (data: Record<string, unknown> | null | undefined) => (typeof data?.phone === 'string' && PHONE.test(data.phone) ? `tel:${data.phone}` : null);

/** `button`: el que se tocó, si no fue el aviso entero. Responder abre el chat con el teclado listo. */
export function targetFor(data: Record<string, unknown> | null | undefined, button = ''): Target | null {
  const kind = data?.kind;
  const person = typeof data?.person_id === 'string' && ID.test(data.person_id) ? data.person_id : null;
  const phone = typeof data?.phone === 'string' && PHONE.test(data.phone) ? data.phone : null;
  if (kind === 'messages') return phone ? { pathname: '/chat/[phone]', params: button === 'responder' ? { phone, escribir: '1' } : { phone } } : '/mensajes';
  if (kind === 'applications' || kind === 'interviews') return person ? { pathname: '/persona/[id]', params: { id: person } } : '/postulantes';
  return null;
}
