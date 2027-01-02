import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { EVERYONE, setView, type View as Looking } from '@/lib/filter';
import type { Filter, People, Store } from '@/lib/types';
import { FILTERS, placeOf } from '@/lib/words';
import { Icon, Txt, tap } from './kit';
import { Sheet } from './Sheet';
import { StoreLogo } from './StoreLogo';
import { brand as colors, night, paper, space } from './theme';

type Kind = 'position' | 'brand' | 'filter';
type Option = { key: string; text: string; hint?: string; count?: number };
const WORDS: Record<Kind, { button: string; title: string; all: string }> = {
  position: { button: 'Puesto', title: 'Elegí el puesto', all: 'Todos los puestos' },
  brand: { button: 'Local', title: 'Elegí el local', all: 'Todos los locales' },
  filter: { button: 'Estado', title: 'Elegí el estado', all: 'Todos los estados' },
};

/** Puesto, local y estado. Abajo queda escrito qué está filtrado, y cada cosa se saca con un toque. */
export function Filters({ view, options, stores }: { view: Looking; options: People | null; stores: Store[] }) {
  // Una sola hoja que cambia de contenido, como en la ficha. Al cerrarse se sigue viendo lo que tenía.
  const [sheet, setSheet] = useState<{ kind: Kind; open: boolean }>({ kind: 'position', open: false });
  const lists: Record<Kind, Option[]> = {
    position: (options?.positions ?? []).map((p) => ({ key: p.key, text: p.name, count: p.count })),
    // Los que no traen cuenta no son locales: es la marca que comparten los dos Yes.
    brand: stores.filter((s) => !options || s.key in options.stores).map((s) => ({ key: s.key, text: s.name, count: options?.stores[s.key] })),
    filter: FILTERS.map((f) => ({ ...f, count: options?.counts[f.key] })),
  };
  const chosen: Record<Kind, string> = { position: view.position?.key ?? '', brand: view.brand, filter: view.filter === 'todos' ? '' : view.filter };
  const nameOf = (kind: Kind) => (kind === 'position' ? view.position?.name : kind === 'brand' ? shortName(view.brand, stores) : lists.filter.find((o) => o.key === view.filter)?.text) ?? WORDS[kind].button;
  const kinds = (['position', 'brand', 'filter'] as const).filter((kind) => kind !== 'brand' || lists.brand.length > 1 || view.brand);
  const on = kinds.filter((kind) => chosen[kind]);
  const pick = (kind: Kind, o: Option | null) => {
    setView(!o ? { [kind]: EVERYONE[kind] } : kind === 'position' ? { position: { key: o.key, name: o.text } } : kind === 'brand' ? { brand: o.key } : { filter: o.key as Filter });
    setSheet({ kind, open: false });
  };
  const { kind } = sheet;

  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {kinds.map((k) => <Opener key={k} text={WORDS[k].button} on={on.includes(k)} onPress={() => setSheet({ kind: k, open: true })} />)}
      </View>
      {on.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm }}>
          {on.map((k) => <Chosen key={k} text={nameOf(k)} onRemove={() => setView({ [k]: EVERYONE[k] })} />)}
          {on.length > 1 ? <Pressable accessibilityRole="button" accessibilityLabel="Limpiar los filtros" onPress={() => { tap(); setView(EVERYONE); }} hitSlop={6} style={{ minHeight: 36, paddingHorizontal: space.sm, justifyContent: 'center' }}><Txt kind="small" color="accent" style={{ fontWeight: '700' }}>Limpiar todo</Txt></Pressable> : null}
        </View>
      ) : null}
      <Sheet open={sheet.open} onClose={() => setSheet({ kind, open: false })} title={WORDS[kind].title}>
        <View style={{ marginHorizontal: -space.sm }}>
          <Choice kind={kind} option={{ key: '', text: WORDS[kind].all }} on={!chosen[kind]} onPress={() => pick(kind, null)} />
          {lists[kind].map((o) => <Choice key={o.key} kind={kind} option={o} on={o.key === chosen[kind]} onPress={() => pick(kind, o)} />)}
        </View>
      </Sheet>
    </View>
  );
}

/** El local sin la dirección, que al lado de los otros filtros no entra. Si así quedaran dos iguales, entero. */
function shortName(key: string, stores: Store[]) {
  const name = stores.find((s) => s.key === key)?.name;
  return name && stores.filter((s) => placeOf(s.name) === placeOf(name)).length === 1 ? placeOf(name) : name;
}

function Opener({ text, on, onPress }: { text: string; on: boolean; onPress: () => void }) {
  const fg = on ? colors.deep : night.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Filtrar por ${text.toLowerCase()}`} accessibilityState={{ selected: on }} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ flex: 1, minHeight: 48, borderRadius: 24, paddingHorizontal: space.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: on ? '#fff' : night.sunk, opacity: pressed ? 0.8 : 1 })}>
      <Txt color={fg} numberOfLines={1} maxFontSizeMultiplier={1.25} style={{ fontSize: 16, lineHeight: 22, fontWeight: '700' }}>{text}</Txt>
      <Icon name="chevron-down" size={16} color={fg} />
    </Pressable>
  );
}

function Chosen({ text, onRemove }: { text: string; onRemove: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Sacar el filtro ${text}`} onPress={() => { tap(); onRemove(); }} hitSlop={4}
      style={({ pressed }) => ({ maxWidth: '100%', minHeight: 36, borderRadius: 18, paddingLeft: 14, paddingRight: 10, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: night.accentSoft, borderWidth: 1, borderColor: 'rgba(111,240,188,0.45)', opacity: pressed ? 0.7 : 1 })}>
      <Txt kind="small" numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ flexShrink: 1, fontWeight: '700' }}>{text}</Txt>
      <Icon name="close" size={17} color="accent" />
    </Pressable>
  );
}

function Choice({ kind, option: o, on, onPress }: { kind: Kind; option: Option; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={o.count == null ? o.text : `${o.text}, ${o.count}`} accessibilityState={{ selected: on }} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ minHeight: 56, borderRadius: 16, paddingHorizontal: space.md, paddingVertical: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.md, opacity: o.count === 0 && !on ? 0.45 : 1, backgroundColor: on ? paper.accentSoft : pressed ? paper.sunk : 'transparent' })}>
      {kind === 'brand' ? o.key ? <StoreLogo brand={o.key} name={o.text} size={36} /> : <View style={{ width: 36, alignItems: 'center' }}><Icon name="storefront-outline" size={24} color="accent" /></View> : null}
      <View style={{ flex: 1 }}>
        <Txt kind="strong" color={on ? 'accent' : 'ink'}>{o.text}</Txt>
        {o.hint ? <Txt kind="small" color="muted">{o.hint}</Txt> : null}
      </View>
      {o.count != null ? <Txt num color={on ? 'accent' : 'muted'} style={{ fontWeight: '700' }}>{o.count}</Txt> : null}
      <View style={{ width: 22, alignItems: 'center' }}>{on ? <Icon name="checkmark" size={22} color="accent" /> : null}</View>
    </Pressable>
  );
}
