import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { hourLabel, mdy, miamiToIso, weekday } from '@/lib/format';
import { nextDays, slots } from '@/lib/slots';
import { Txt, tap } from './kit';
import { paper, space } from './theme';

const PARTS = [{ title: 'Mañana', from: 0, to: 12 * 60 }, { title: 'Tarde', from: 12 * 60, to: 18 * 60 }, { title: 'Noche', from: 18 * 60, to: 24 * 60 }];

/** Elegir día y hora de Miami con dos toques, sin ruedas. `onPick` recibe el instante exacto, o null si todavía falta la hora. */
export function When({ from, to, days = 14, onPick }: { from: number; to: number; days?: number; onPick: (iso: string | null) => void }) {
  const [list] = useState(() => nextDays(days, from, to));
  const [day, setDay] = useState(list[0]);
  const [minute, setMinute] = useState<number | null>(null);
  const free = slots(day, from, to);
  const choose = (nextDay: string, nextMinute: number | null) => {
    tap();
    const still = nextMinute != null && slots(nextDay, from, to).includes(nextMinute) ? nextMinute : null;
    setDay(nextDay);
    setMinute(still);
    onPick(still == null ? null : miamiToIso(nextDay, still));
  };
  return (
    <View style={{ gap: space.lg }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.sm }}>
        {list.map((d) => {
          const on = d === day;
          return (
            <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${weekday(d)} ${mdy(d)}`} onPress={() => choose(d, minute)}
              style={{ width: 66, paddingVertical: 10, borderRadius: 20, alignItems: 'center', backgroundColor: on ? paper.main : paper.sunk }}>
              <Txt kind="small" maxFontSizeMultiplier={1.1} color={on ? '#fff' : 'muted'} style={{ fontWeight: '700' }}>{weekday(d).slice(0, 3)}</Txt>
              <Txt num maxFontSizeMultiplier={1.1} color={on ? '#fff' : 'ink'} style={{ fontSize: 17, lineHeight: 24, fontWeight: '800' }}>{mdy(d).slice(0, 5)}</Txt>
            </Pressable>
          );
        })}
      </ScrollView>
      {PARTS.map((part) => {
        const hours = free.filter((m) => m >= part.from && m < part.to);
        if (!hours.length) return null;
        return (
          <View key={part.title} style={{ gap: space.sm }}>
            <Txt kind="small" color="muted" style={{ fontWeight: '700' }}>{part.title}</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {hours.map((m) => {
                const on = m === minute;
                return (
                  <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={hourLabel(m)} onPress={() => choose(day, m)}
                    style={{ width: '22.6%', flexGrow: 1, maxWidth: '24%', minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? paper.main : paper.sunk }}>
                    <Txt num maxFontSizeMultiplier={1.1} color={on ? '#fff' : 'ink'} style={{ fontSize: 14, lineHeight: 20, fontWeight: '700' }}>{hourLabel(m)}</Txt>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}
