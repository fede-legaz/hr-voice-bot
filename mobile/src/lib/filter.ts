import { useSyncExternalStore } from 'react';
import type { Filter } from './types';

/** Qué se está mirando en Postulantes. Vive afuera de la pantalla porque Hoy también lo cambia.
 *  El puesto va con su nombre: si se queda sin nadie, el servidor ya no lo manda. */
export type View = { filter: Filter; brand: string; position: { key: string; name: string } | null };
export const EVERYONE: View = { filter: 'todos', brand: '', position: null };
let view = EVERYONE;
const listeners = new Set<() => void>();
export function setView(next: Partial<View>) {
  view = { ...view, ...next };
  listeners.forEach((fn) => fn());
}
export const resetView = () => setView(EVERYONE);
export const useView = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => view, () => view);
