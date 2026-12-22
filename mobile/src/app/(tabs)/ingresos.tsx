import { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Onboarding } from '@/lib/types';
import { useData } from '@/lib/useData';
import { Chips } from '@/ui/Chips';
import { Empty, Loading, Notice, Txt } from '@/ui/kit';
import { OnboardingList } from '@/ui/OnboardingRow';
import { Brand, Screen } from '@/ui/Screen';
import { space } from '@/ui/theme';

type Status = Onboarding['status'];
const TABS: { key: Status; text: string }[] = [{ key: 'faltan', text: 'Faltan papeles' }, { key: 'completo', text: 'Completos' }, { key: 'contratado', text: 'Contratados' }];

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { data, error, loading, refresh } = useData<{ items: Onboarding[] }>('/app/onboarding', { everyMs: 60_000 });
  const [status, setStatus] = useState<Status>('faltan');
  const [pulling, setPulling] = useState(false);
  const count = (key: Status) => data?.items.filter((o) => o.status === key).length || 0;
  const shown = data?.items.filter((o) => o.status === status) || [];
  const pending = count('faltan');
  return (
    <Screen>
      <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingTop: insets.top + space.md, paddingHorizontal: space.lg, paddingBottom: 120, gap: space.lg }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor="#fff" progressViewOffset={insets.top} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
        <Brand section="Ingresos" />
        {error ? <Notice text={error} action={{ label: 'Reintentar', onPress: refresh }} /> : null}
        {!data && loading ? <Loading size={150} /> : null}
        {data?.items.length ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Txt kind="huge" num style={{ fontSize: 64, lineHeight: 70, letterSpacing: -2 }}>{pending}</Txt>
              <Txt kind="heading" color="muted" style={{ flex: 1 }}>{pending === 1 ? 'persona todavía\ntiene que mandar papeles' : 'personas todavía\ntienen que mandar papeles'}</Txt>
            </View>
            <Chips value={status} onPick={setStatus} options={TABS.map((t) => ({ ...t, count: count(t.key) }))} />
            {shown.length ? <OnboardingList items={shown} /> : <Empty icon="checkmark-done-circle-outline" title={status === 'faltan' ? 'No falta ningún papel' : 'Nadie por ahora'} text="Cuando alguien avance con sus papeles, aparece acá." />}
          </>
        ) : data ? <Empty icon="document-text-outline" title="Todavía no hay ingresos" text="Cuando apruebes a alguien, desde su ficha le pedís los papeles." /> : null}
      </ScrollView>
    </Screen>
  );
}
