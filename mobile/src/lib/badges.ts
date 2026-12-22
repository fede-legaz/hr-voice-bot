import { useSyncExternalStore } from 'react';

/** Los numeritos de la barra de abajo. Los pone Hoy, que es quien los sabe. */
let now = { mensajes: 0 };
const listeners = new Set<() => void>();
export function setBadges(next: typeof now) {
  if (next.mensajes === now.mensajes) return;
  now = next;
  listeners.forEach((fn) => fn());
}
export const useBadges = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => now, () => now);
