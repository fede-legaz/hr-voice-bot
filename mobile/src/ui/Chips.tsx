import { Pressable, ScrollView, View } from 'react-native';
import { Icon, Txt, tap, type IconName } from './kit';
import { brand, night, space, useTheme } from './theme';

type Option<K> = { key: K; text: string; count?: number; icon?: IconName };
/** Fila de opciones que se desliza de costado. */
export function Chips<K extends string>({ options, value, onPick, inset = space.lg }: { options: Option<K>[]; value: K; onPick: (key: K) => void; inset?: number }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -inset, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: inset, gap: space.sm }}>
      {options.map(({ key, ...o }) => <Chip key={key} {...o} on={key === value} onPress={() => onPick(key)} />)}
    </ScrollView>
  );
}

export function Chip({ text, count, icon, on, onPress, disabled }: { text: string; count?: number; icon?: IconName; on: boolean; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  const dark = t === night;
  const fg = on ? (dark ? brand.deep : '#fff') : t.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on, disabled: !!disabled }} accessibilityLabel={count == null ? text : `${text}, ${count}`} disabled={disabled} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: on ? (dark ? '#fff' : t.main) : t.sunk, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 })}>
      {icon ? <Icon name={icon} size={17} color={fg} /> : null}
      <Txt color={fg} maxFontSizeMultiplier={1.3} style={{ fontSize: 15, lineHeight: 20, fontWeight: '700' }}>{text}</Txt>
      {count != null ? <View style={{ minWidth: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', backgroundColor: on ? (dark ? '#D3F4E4' : 'rgba(255,255,255,0.25)') : dark ? 'rgba(255,255,255,0.14)' : t.ghost }}><Txt num maxFontSizeMultiplier={1.2} color={on && dark ? '#00734B' : fg} style={{ fontSize: 13, lineHeight: 20, fontWeight: '800' }}>{count}</Txt></View> : null}
    </Pressable>
  );
}
