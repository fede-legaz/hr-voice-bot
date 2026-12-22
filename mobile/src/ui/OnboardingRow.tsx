import { router } from 'expo-router';
import { View } from 'react-native';
import type { Onboarding } from '@/lib/types';
import { Meter } from './charts';
import { Face } from './Face';
import { Card, Icon, Txt } from './kit';
import { brand, paper, space } from './theme';

export const missing = (o: Onboarding) => o.required - o.done;
export function OnboardingRow({ item: o, line }: { item: Onboarding; line?: boolean }) {
  const left = missing(o);
  const text = o.status === 'contratado' ? 'Ya está contratado' : !left ? 'Papeles completos' : left === 1 ? 'Falta 1 papel' : `Faltan ${left} papeles`;
  const ready = o.status !== 'faltan';
  return (
    <Card onPress={() => router.push({ pathname: '/ingreso/[id]', params: { id: o.id } })} label={`${o.name}, ${o.role_name}. ${text}. ${o.done} de ${o.required}`}
      style={{ borderRadius: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: space.lg, borderBottomWidth: line ? 1 : 0, borderBottomColor: paper.line }}>
      <Face name={o.name} photo={o.photo_url} brand={o.brand_key} />
      <View style={{ flex: 1, gap: 3 }}>
        <Txt kind="strong" numberOfLines={1}>{o.name}</Txt>
        <Txt kind="small" color="muted" numberOfLines={1}>{[o.role_name, o.brand_name].filter(Boolean).join(' · ')}</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 3 }}>
          <View style={{ flex: 1 }}><Meter value={o.required ? o.done / o.required : 0} color={ready ? paper.good : brand.vivid} height={7} /></View>
          <Txt kind="small" num color={ready ? 'good' : 'ink'} style={{ fontWeight: '700' }}>{text}</Txt>
        </View>
      </View>
      <Icon name="chevron-forward" size={18} color="muted" />
    </Card>
  );
}
export function OnboardingList({ items }: { items: Onboarding[] }) {
  return <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>{items.map((o, i) => <OnboardingRow key={o.id} item={o} line={i < items.length - 1} />)}</Card>;
}
