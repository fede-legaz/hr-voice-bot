import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import type { ComponentProps, ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { WaitingLogos } from './Logos';
import { Surface, brand, paper, radius, space, useTheme, type Theme } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
/** Un color puede ser el nombre de uno del tema: "muted" se ve bien sobre el fondo y sobre una tarjeta. */
type Color = keyof Theme | (string & {});
const pick = (t: Theme, color: Color) => (color in t ? t[color as keyof Theme] : color);
export function Icon({ color = 'ink', ...rest }: Omit<ComponentProps<typeof Ionicons>, 'color'> & { color?: Color }) {
  return <Ionicons {...rest} color={pick(useTheme(), color)} />;
}

const kinds = {
  huge: { fontSize: 50, lineHeight: 56, fontWeight: '800', letterSpacing: -1.4 },
  title: { fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.8 },
  amount: { fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5 },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3 },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 20 },
} satisfies Record<string, TextStyle>;

export function Txt({ kind = 'body', color, num, style, ...rest }: TextProps & { kind?: keyof typeof kinds; color?: Color; num?: boolean }) {
  const t = useTheme();
  // Los números grandes no crecen sin límite con la letra agrandada: si no, se cortan.
  return <Text maxFontSizeMultiplier={kind === 'huge' || kind === 'title' || kind === 'amount' ? 1.2 : 1.6} {...rest} style={[kinds[kind], { color: pick(t, color || 'ink') }, num && { fontVariant: ['tabular-nums'] }, style]} />;
}

export const tap = () => void (Platform.OS !== 'web' && Haptics.selectionAsync());
export const buzz = (ok: boolean) => void (Platform.OS !== 'web' && Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error));

type ButtonProps = { label: string; onPress: () => void; icon?: IconName; look?: 'main' | 'soft' | 'danger' | 'stop'; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; hint?: string };
export function Button({ label, onPress, icon, look = 'main', busy, disabled, style, hint }: ButtonProps) {
  const t = useTheme();
  const [bg, fg] = look === 'main' ? [t.main, t.onMain] : look === 'danger' ? [t.badSoft, t.bad] : look === 'stop' ? ['#C62F3E', '#FFFFFF'] : [t.sunk, t.ink];
  const off = disabled || busy;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off}
      onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [s.button, { backgroundColor: bg, opacity: disabled ? 0.55 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={20} color={fg} /> : null}
      <Txt kind="strong" color={fg} style={{ flexShrink: 1, textAlign: 'center' }}>{label}</Txt>
    </Pressable>
  );
}

export function Card({ children, style, onPress, label }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string }) {
  const base = [s.card, style];
  if (!onPress) return <Surface value={paper}><View style={base}>{children}</View></Surface>;
  return <Surface value={paper}><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }} style={({ pressed }) => [base, pressed && { opacity: 0.8, transform: [{ scale: 0.985 }] }]}>{children}</Pressable></Surface>;
}

type Tone = 'good' | 'bad' | 'warn' | 'even';
export const toneColors = (t: Theme, tone: Tone) => (tone === 'good' ? [t.good, t.goodSoft] : tone === 'bad' ? [t.bad, t.badSoft] : tone === 'warn' ? [t.warn, t.warnSoft] : [t.muted, t.sunk]) as [string, string];

export function Pill({ text, tone }: { text: string; tone: Tone }) {
  const [fg, bg] = toneColors(useTheme(), tone);
  return <View style={[s.pill, { backgroundColor: bg }]}><Txt kind="small" color={fg} num style={{ fontWeight: '600' }}>{text}</Txt></View>;
}

export function Notice({ text, tone = 'warn', icon = 'alert-circle', action }: { text: string; tone?: Tone; icon?: IconName; action?: { label: string; onPress: () => void } }) {
  const [fg, bg] = toneColors(useTheme(), tone);
  return (
    <View accessibilityRole="alert" style={[s.notice, { backgroundColor: bg }]}>
      <Icon name={icon} size={20} color={fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: space.xs }}>
        <Txt kind="small" color={fg}>{text}</Txt>
        {action ? <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={12} style={{ paddingVertical: space.xs }}><Txt kind="small" color={fg} style={{ fontWeight: '700', textDecorationLine: 'underline' }}>{action.label}</Txt></Pressable> : null}
      </View>
    </View>
  );
}

/** Ícono dentro de un cuadrado redondeado. */
export function Tile({ icon, bg, fg, size = 46, children }: { icon?: IconName; bg: string; fg: string; size?: number; children?: ReactNode }) {
  return <View style={[s.tile, { width: size, height: size, borderRadius: size * 0.36, backgroundColor: bg }]}>{children || (icon ? <Icon name={icon} size={size * 0.48} color={fg} /> : null)}</View>;
}

/** Renglón tocable de una lista. Van dentro de una Card sin relleno. */
export function Row({ icon, title, text, onPress, line }: { icon: IconName; title: string; text: string; onPress: () => void; line?: boolean }) {
  return (
    <Card onPress={onPress} label={title} style={{ borderRadius: 0, flexDirection: 'row', alignItems: 'center', borderBottomWidth: line ? 1 : 0, borderBottomColor: paper.line }}>
      <Tile icon={icon} bg={paper.accentSoft} fg="accent" />
      <View style={{ flex: 1 }}><Txt kind="strong">{title}</Txt><Txt kind="small" color="muted">{text}</Txt></View>
      <Icon name="chevron-forward" size={18} color="muted" />
    </Card>
  );
}

/** Barra fija de abajo, para la acción principal. */
export function Dock({ children }: { children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return <View style={[s.dock, { paddingBottom: Math.max(bottom, space.lg) }]}>{children}</View>;
}

export function Empty({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  const t = useTheme();
  return (
    <View style={s.empty}>
      <Tile icon={icon} size={68} bg={t.accentSoft} fg={t.accent} />
      <Txt kind="heading" style={{ textAlign: 'center' }}>{title}</Txt>
      <Txt kind="small" color={t.muted} style={{ textAlign: 'center', maxWidth: 300 }}>{text}</Txt>
    </View>
  );
}

/** Toda espera se ve igual: los logos de los locales, chicos. Con menos movimiento, la ruedita de siempre. */
export function Loading({ label = 'Cargando', size = 96 }: { label?: string; size?: number }) {
  const { accent } = useTheme();
  const calm = useReducedMotion();
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ minHeight: size, alignItems: 'center', justifyContent: 'center' }}>{calm ? <ActivityIndicator color={accent} /> : <WaitingLogos size={size} />}</View>;
}

export function Field({ label, style, ...rest }: TextInputProps & { label: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Txt kind="small" color={t.muted} style={{ fontWeight: '600' }}>{label}</Txt>
      <TextInput accessibilityLabel={label} placeholderTextColor="#6E877B" maxFontSizeMultiplier={1.4} {...rest}
        style={[s.input, style]} />
    </View>
  );
}

export function Fact({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={s.fact}>
      <Txt kind="small" color={t.muted}>{label}</Txt>
      <Txt kind="small" num style={{ flex: 1, textAlign: 'right', fontWeight: '600' }}>{value}</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  button: { minHeight: 54, borderRadius: 99, paddingHorizontal: space.lg, paddingVertical: space.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  card: { borderRadius: radius.lg, padding: 18, gap: space.md, backgroundColor: paper.card },
  dock: { backgroundColor: brand.deep, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.15)', padding: space.lg, gap: space.md },
  tile: { alignItems: 'center', justifyContent: 'center' },
  pill: { paddingHorizontal: 11, paddingVertical: 4, borderRadius: 99, alignSelf: 'flex-start' },
  notice: { flexDirection: 'row', gap: 10, padding: space.md, borderRadius: radius.md },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: 48, paddingHorizontal: space.xl },
  input: { minHeight: 56, borderRadius: radius.md, backgroundColor: paper.card, borderWidth: 1.5, borderColor: paper.ghost, color: paper.ink, paddingHorizontal: space.lg, fontSize: 17, outlineColor: paper.main },
  fact: { flexDirection: 'row', gap: space.md, justifyContent: 'space-between' },
});
