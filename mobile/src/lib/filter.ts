import { useSyncExternalStore } from 'react';
import type { Filter } from './types';

/** Qué se está mirando en Postulantes. Vive afuera de la pantalla porque Hoy también lo cambia. */
type View = { filter: Filter; brand: string };
const START: View = { filter: 'todos', brand: '' };
let view = START;
const listeners = new Set<() => void>();
export function setView(next: Partial<View>) {
  view = { ...view, ...next };
  listeners.forEach((fn) => fn());
}
export const resetView = () => setView(START);
export const useView = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => view, () => view);
