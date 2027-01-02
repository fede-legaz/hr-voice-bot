import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setBadges } from '@/lib/badges';
import { EVERYONE, setView } from '@/lib/filter';
import { clock, date, firstName, phone, plural } from '@/lib/format';
import type { Filter, Person, Today } from '@/lib/types';
import { useData } from '@/lib/useData';
import { WeekBars } from '@/ui/charts';
import { Card, Empty, Loading, Notice, Row, Txt, tap } from '@/ui/kit';
import { PersonList } from '@/ui/PersonRow';
import { Brand, Screen } from '@/ui/Screen';
import { space } from '@/ui/theme';

const SHOWN = 3;
/** "Ana, Martina, Paula y 2 más" */
const names = (list: string[], total: number) => `${list.slice(0, SHOWN).join(', ')}${total > SHOWN ? ` y ${total - SHOWN} más` : ''}`;

export default function TodayScreen() {
  const insets = useSafeAreaInsets();
  const { data, error, loading, refresh } = useData<Today>('/app/today', { everyMs: 60_000 });
  const [pulling, setPulling] = useState(false);
  const unread = data?.mensajes.total;
  useEffect(() => { if (unread != null) setBadges({ mensajes: unread }); }, [unread]);

  const papers = data?.ingresos?.total || 0;
  const nothing = !!data && ![data.pruebas_hoy, data.pruebas_por_decidir, data.llamadas, data.entrevistas, data.mensajes].some((s) => s.total) && !papers;
  return (
    <Screen>
      <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingTop: insets.top + space.md, paddingHorizontal: space.lg, paddingBottom: 120, gap: space.xl }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor="#fff" progressViewOffset={insets.top} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
        <Brand section="Hoy" right={data ? date(data.now) : undefined} />
        {error ? <Notice text={data ? `${error} Lo que ves es de las ${clock(data.now)}.` : error} action={{ label: 'Reintentar', onPress: refresh }} /> : null}
        {!data && loading ? <Loading size={150} /> : null}
        {data ? (
          <>
            {nothing ? <Empty icon="checkmark-done-circle-outline" title="Todo al día" text="Hoy no hay pruebas ni llamadas, y nadie espera tu respuesta." /> : null}
            <People title="Pruebas de hoy" list={data.pruebas_hoy} timeOf={(p) => p.trial_at} />
            <People title="HRBOT los llama hoy" list={data.llamadas} timeOf={(p) => p.scheduled_call_at} />
            <People title="¿Cómo les fue en la prueba?" list={data.pruebas_por_decidir} />
            <People title="Para decidir" list={data.entrevistas} max={SHOWN} all="entrevistado" />
            {data.mensajes.total || papers ? (
              <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
                {data.mensajes.total ? <Row icon="chatbubble-outline" title={plural(data.mensajes.total, 'mensaje sin contestar', 'mensajes sin contestar')} text={names(data.mensajes.items.map((c) => (c.name ? firstName(c.name) : phone(c.phone))), data.mensajes.total)} onPress={() => router.navigate('/mensajes')} line={!!papers} /> : null}
                {papers ? <Row icon="document-text-outline" title={`${papers} con papeles pendientes`} text={names(data.ingresos!.items.map((o) => firstName(o.name)), papers)} onPress={() => router.navigate('/ingresos')} /> : null}
              </Card>
            ) : null}
            <Card style={{ gap: space.lg }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
                <Txt kind="heading" accessibilityRole="header" style={{ flex: 1 }}>Postulaciones</Txt>
                <Txt kind="small" color="muted" num>{data.week.reduce((sum, d) => sum + d.count, 0)} en 7 días</Txt>
              </View>
              <WeekBars days={data.week} />
            </Card>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function Section({ title, onMore, children }: { title: string; onMore?: () => void; children: ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Txt kind="heading" accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>
        {onMore ? <Pressable accessibilityRole="button" accessibilityLabel={`${title}: ver todos`} hitSlop={12} onPress={() => { tap(); onMore(); }}><Txt kind="strong" color="accent">Ver todos</Txt></Pressable> : null}
      </View>
      {children}
    </View>
  );
}

/** El servidor manda hasta 12 de cada cosa. `all`: con qué estado se ven los demás en Postulantes. */
function People({ title, list, timeOf, max = 12, all }: { title: string; list: { total: number; people: Person[] }; timeOf?: (p: Person) => string; max?: number; all?: Filter }) {
  if (!list.total) return null;
  const onMore = all && list.total > max ? () => { setView({ ...EVERYONE, filter: all }); router.navigate('/'); } : undefined;
  return <Section title={title} onMore={onMore}><PersonList people={list.people.slice(0, max)} showStatus={false} timeOf={timeOf} /></Section>;
}
