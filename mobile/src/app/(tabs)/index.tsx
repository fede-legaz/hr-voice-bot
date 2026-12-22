import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setBadges } from '@/lib/badges';
import { setView } from '@/lib/filter';
import { clock, date, plural } from '@/lib/format';
import type { Filter, Person, Today } from '@/lib/types';
import { useData } from '@/lib/useData';
import { WeekBars } from '@/ui/charts';
import { ConversationList } from '@/ui/ConversationRow';
import { Card, Icon, Loading, Notice, Tile, Txt, tap, type IconName } from '@/ui/kit';
import { OnboardingList } from '@/ui/OnboardingRow';
import { PersonList } from '@/ui/PersonRow';
import { Brand, Screen } from '@/ui/Screen';
import { StoreLogo } from '@/ui/StoreLogo';
import { UpdateNotice } from '@/ui/UpdateNotice';
import { brand, paper, night, space } from '@/ui/theme';

const SHOWN = 3;
const openPeople = (filter: Filter, store = '') => { setView({ filter, brand: store }); router.navigate('/postulantes'); };

export default function TodayScreen() {
  const insets = useSafeAreaInsets();
  const { data, error, loading, refresh } = useData<Today>('/app/today', { everyMs: 60_000 });
  const [pulling, setPulling] = useState(false);
  const unread = data?.mensajes.total;
  useEffect(() => { if (unread != null) setBadges({ mensajes: unread }); }, [unread]);

  const trials = data ? data.pruebas_hoy.total + data.pruebas_por_decidir.total : 0;
  const total = data ? data.nuevos.total + data.entrevistas.total + trials + data.mensajes.total : 0;
  return (
    <Screen>
      <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingTop: insets.top + space.md, paddingHorizontal: space.lg, paddingBottom: 120, gap: space.xl }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor="#fff" progressViewOffset={insets.top} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
        <Brand section="Hoy" right={data ? `${date(data.now).slice(0, 5)} · ${clock(data.now)}` : undefined} />
        <UpdateNotice />
        {error ? <Notice text={data ? `${error} Lo que ves es de las ${clock(data.now)}.` : error} action={{ label: 'Reintentar', onPress: refresh }} /> : null}
        {!data && loading ? <Loading size={150} /> : null}
        {data ? (
          <>
            <View style={{ gap: space.lg }}>
              {total ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <Txt kind="huge" num style={{ fontSize: 76, lineHeight: 82, letterSpacing: -3 }}>{total}</Txt>
                  <Txt kind="heading" color="muted" style={{ flex: 1 }}>{total === 1 ? 'cosa espera\ntu respuesta' : 'cosas esperan\ntu respuesta'}</Txt>
                </View>
              ) : (
                <View style={{ gap: space.xs }}><Txt kind="huge">Todo al día</Txt><Txt kind="heading" color="muted">Nadie espera tu respuesta.</Txt></View>
              )}
              <View style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Big icon="sparkles" color={brand.glow} count={data.nuevos.total} label={data.nuevos.total === 1 ? 'Nuevo' : 'Nuevos'} onPress={() => openPeople('nuevo')} />
                  <Big icon="mic" color={brand.lime} count={data.entrevistas.total} label="Para decidir" onPress={() => openPeople('entrevistado')} />
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Big icon="calendar" color={brand.sky} count={trials} label={trials === 1 ? 'Prueba' : 'Pruebas'} onPress={() => openPeople('prueba')} />
                  <Big icon="chatbubble" color={brand.sun} count={data.mensajes.total} label="Sin contestar" onPress={() => router.navigate('/mensajes')} />
                </View>
              </View>
            </View>

            <People title="Pruebas de hoy" list={data.pruebas_hoy} timeOf={(p) => p.trial_at} filter="prueba" />
            <People title="¿Cómo les fue en la prueba?" list={data.pruebas_por_decidir} showStatus={false} filter="prueba" />
            <People title="Ya entrevistados" list={data.entrevistas} showStatus={false} filter="entrevistado" />
            {data.mensajes.total ? <Section title="Esperan que les contestes" total={data.mensajes.total} onMore={data.mensajes.total > SHOWN ? () => router.navigate('/mensajes') : undefined}><ConversationList items={data.mensajes.items.slice(0, SHOWN)} /></Section> : null}
            <People title="HRBOT los llama hoy" list={data.llamadas} timeOf={(p) => p.scheduled_call_at} filter="todos" />
            <People title="Recién postulados" list={data.nuevos} showStatus={false} filter="nuevo" />
            {data.ingresos?.total ? <Section title="Les faltan papeles" total={data.ingresos.total} onMore={data.ingresos.total > SHOWN ? () => router.navigate('/ingresos') : undefined}><OnboardingList items={data.ingresos.items.slice(0, SHOWN)} /></Section> : null}

            {data.stores.length > 1 ? (
              <Section title="Por local">
                <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>{data.stores.map((s, i) => <StoreRow key={s.brand_key} store={s} line={i < data.stores.length - 1} />)}</Card>
              </Section>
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

function Big({ icon, color, count, label, onPress }: { icon: IconName; color: string; count: number; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${count}, ${label}`} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ flex: 1, borderRadius: 24, padding: space.lg, backgroundColor: night.sunk, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', opacity: count ? 1 : 0.62, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Txt kind="title" num style={{ fontSize: 38, lineHeight: 44 }}>{count}</Txt>
        <Tile icon={icon} bg="rgba(255,255,255,0.1)" fg={color} size={40} />
      </View>
      <Txt kind="small" color={color} numberOfLines={1} adjustsFontSizeToFit style={{ fontWeight: '700', fontSize: 15 }}>{label}</Txt>
    </Pressable>
  );
}

function Section({ title, total, onMore, children }: { title: string; total?: number; onMore?: () => void; children: ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Txt kind="heading" accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>
        {onMore ? <Pressable accessibilityRole="button" accessibilityLabel={`${title}: ver los ${total}`} hitSlop={12} onPress={() => { tap(); onMore(); }}><Txt kind="strong" color="accent" num>Ver los {total}</Txt></Pressable> : null}
      </View>
      {children}
    </View>
  );
}

function People({ title, list, filter, showStatus, timeOf }: { title: string; list: { total: number; people: Person[] }; filter: Filter; showStatus?: boolean; timeOf?: (p: Person) => string }) {
  if (!list.total) return null;
  return <Section title={title} total={list.total} onMore={list.total > SHOWN ? () => openPeople(filter) : undefined}><PersonList people={list.people.slice(0, SHOWN)} showStatus={showStatus} timeOf={timeOf} /></Section>;
}

function StoreRow({ store: s, line }: { store: Today['stores'][number]; line: boolean }) {
  const parts = [s.nuevos && plural(s.nuevos, 'nuevo', 'nuevos'), s.entrevistas && `${s.entrevistas} para decidir`, s.pruebas && plural(s.pruebas, 'prueba', 'pruebas')].filter(Boolean).join(' · ');
  return (
    <Card onPress={() => openPeople('todos', s.brand_key)} label={`${s.brand_name}: ${parts}`} style={{ borderRadius: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: space.lg, borderBottomWidth: line ? 1 : 0, borderBottomColor: paper.line }}>
      <StoreLogo brand={s.brand_key} name={s.brand_name} size={44} />
      <View style={{ flex: 1 }}><Txt kind="strong" numberOfLines={1}>{s.brand_name}</Txt><Txt kind="small" color="muted" num>{parts}</Txt></View>
      <Txt kind="amount" num>{s.nuevos + s.entrevistas + s.pruebas}</Txt>
      <Icon name="chevron-forward" size={18} color="muted" />
    </Card>
  );
}
