import { useState } from 'react';
import { api, errorText } from './api';
import type { View } from './filter';
import type { People, Person } from './types';
import { useData } from './useData';

/** Los postulantes, de a 30. Al bajar trae más; al refrescar, vuelve a empezar por los más nuevos. */
export function usePeople({ filter, brand, position }: View, q: string) {
  const path = `/app/people?filter=${filter}&brand=${encodeURIComponent(brand)}&position=${encodeURIComponent(position?.key ?? '')}&q=${encodeURIComponent(q.trim())}`;
  const first = useData<People>(path, { everyMs: 60_000 });
  const [rest, setRest] = useState<{ path: string; people: Person[]; next: number | null; busy: boolean; error: string | null }>({ path, people: [], next: null, busy: false, error: null });
  // Mientras llega lo del filtro nuevo, los botones siguen con los nombres y las cuentas de antes.
  const [known, setKnown] = useState(first.data);
  if (first.data && first.data !== known) setKnown(first.data);
  const mine = rest.path === path ? rest : { path, people: [], next: null, busy: false, error: null };
  const next = mine.people.length ? mine.next : first.data?.next_offset ?? null;

  async function more() {
    if (next == null || mine.busy) return;
    setRest({ ...mine, busy: true, error: null });
    try {
      const page = await api<People>(`${path}&offset=${next}`);
      setRest((r) => (r.path === path ? { path, people: [...r.people, ...page.people], next: page.next_offset, busy: false, error: null } : r));
    } catch (e) {
      setRest((r) => (r.path === path ? { ...r, busy: false, error: errorText(e) } : r));
    }
  }
  // Si mientras tanto entró alguien nuevo, la segunda tanda puede repetir a uno de la primera.
  const seen = new Set<string>();
  const people = [...(first.data?.people || []), ...mine.people].filter((p) => !seen.has(p.id) && seen.add(p.id));
  return { ...first, people, options: first.data ?? known, total: first.data?.total ?? 0, more, loadingMore: mine.busy, moreError: mine.error, hasMore: next != null };
}
