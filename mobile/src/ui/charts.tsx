import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { mdy, weekday } from '@/lib/format';
import { scoreTone } from '@/lib/words';
import { Txt } from './kit';
import { brand, space, useTheme } from './theme';

/** El puntaje de la entrevista, de 0 a 100. El color dice de un vistazo si conviene avanzar. */
export function Score({ value, size = 48 }: { value: number; size?: number }) {
  const t = useTheme();
  const w = Math.max(4, size * 0.095);
  const r = (size - w) / 2;
  const c = size / 2;
  const round = 2 * Math.PI * r;
  const color = { good: t.good, warn: '#E08A00', bad: t.bad, even: t.muted }[scoreTone(value)];
  const ring = (length: number, stroke: string) => <Circle cx={c} cy={c} r={r} stroke={stroke} strokeWidth={w} fill="none" strokeLinecap="round" strokeDasharray={`${length} ${round}`} transform={`rotate(-90 ${c} ${c})`} />;
  return (
    <View accessible accessibilityLabel={`${value} puntos de 100`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={c} cy={c} r={r} stroke={t.ghost} strokeWidth={w} fill="none" />
        {value > 0 ? ring((round * Math.min(100, value)) / 100, color) : null}
      </Svg>
      <Txt num maxFontSizeMultiplier={1.05} style={{ fontSize: size * 0.34, lineHeight: size * 0.44, fontWeight: '800', letterSpacing: -0.3 }}>{Math.round(value)}</Txt>
    </View>
  );
}

/** Barra fina, de 0 a 1. */
export function Meter({ value, color, height = 6 }: { value: number; color: string; height?: number }) {
  const t = useTheme();
  return <View style={{ height, borderRadius: height, backgroundColor: t.ghost, overflow: 'hidden' }}><View style={{ height, borderRadius: height, backgroundColor: color, width: `${Math.max(0, Math.min(1, value)) * 100}%` }} /></View>;
}

/** Postulaciones de los últimos 7 días. Hoy va en verde fuerte. */
export function WeekBars({ days, height = 96 }: { days: { date: string; count: number }[]; height?: number }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  return (
    <View accessible accessibilityLabel={days.map((d) => `${weekday(d.date)} ${mdy(d.date).slice(0, 5)}: ${d.count}`).join(', ')} style={{ flexDirection: 'row', gap: space.sm }}>
      {days.map((d, i) => <Day key={d.date} order={i} today={i === days.length - 1} label={weekday(d.date).slice(0, 3)} count={d.count} full={(d.count / max) * height} height={height} />)}
    </View>
  );
}

function Day({ count, full, height, label, today, order }: { count: number; full: number; height: number; label: string; today: boolean; order: number }) {
  const t = useTheme();
  // Crecen una sola vez, al aparecer. Con "reducir movimiento" ya salen en su lugar.
  const grown = useSharedValue(0.25);
  useEffect(() => { grown.set(withDelay(order * 30, withTiming(1, { duration: 420 }))); }, [grown, order]);
  const h = Math.max(6, full);
  const size = useAnimatedStyle(() => ({ height: h * grown.get() }));
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 6 }}>
      <View style={{ height: height + 24, alignSelf: 'stretch', justifyContent: 'flex-end', alignItems: 'center', gap: 4 }}>
        <Txt kind="small" num maxFontSizeMultiplier={1.1} color={count ? 'ink' : 'muted'} style={{ fontWeight: '800' }}>{count}</Txt>
        <Animated.View style={[{ alignSelf: 'stretch', borderRadius: 10, backgroundColor: !count ? t.ghost : today ? brand.vivid : '#8FD9B8' }, size]} />
      </View>
      <Txt kind="small" maxFontSizeMultiplier={1.1} color={today ? 'accent' : 'muted'} style={{ fontSize: 12, fontWeight: '700' }}>{today ? 'hoy' : label}</Txt>
    </View>
  );
}
