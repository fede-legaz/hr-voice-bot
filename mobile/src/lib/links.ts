/** A dónde lleva tocar un aviso. Del aviso solo se usan estos tres datos y se revisan: nunca abre una dirección que venga adentro. */
export type Target = { pathname: '/persona/[id]'; params: { id: string; abrir?: Ask } } | { pathname: '/chat/[phone]'; params: { phone: string; escribir?: '1' } } | '/postulantes' | '/mensajes';

/** Lo que se abre solo al llegar a la ficha. */
export type Ask = 'llamar' | 'llamar-hora';
const ASKS: Record<string, Ask> = { llamar: 'llamar', programar: 'llamar-hora', 'otra-hora': 'llamar-hora' };

const ID = /^[\w-]{1,80}$/;
const PHONE = /^\+?\d{7,15}$/;

/** `button`: el que se tocó, si no fue el aviso entero. Llamar y programar se resuelven en el mismo aviso
 *  (targets/abierto); si llegan hasta acá, se abre la ficha con eso adelante. Responder abre el chat con el teclado listo. */
export function targetFor(data: Record<string, unknown> | null | undefined, button = ''): Target | null {
  const kind = data?.kind;
  const person = typeof data?.person_id === 'string' && ID.test(data.person_id) ? data.person_id : null;
  const phone = typeof data?.phone === 'string' && PHONE.test(data.phone) ? data.phone : null;
  const ask = ASKS[button];
  if (person && ask) return { pathname: '/persona/[id]', params: { id: person, abrir: ask } };
  if (kind === 'messages') return phone ? { pathname: '/chat/[phone]', params: button === 'responder' ? { phone, escribir: '1' } : { phone } } : '/mensajes';
  if (kind === 'applications' || kind === 'interviews') return person ? { pathname: '/persona/[id]', params: { id: person } } : '/postulantes';
  return null;
}
