import { NativeTabs } from 'expo-router/native-tabs';
import { useBadges } from '@/lib/badges';
import { useSession } from '@/lib/session';
import { brand, night } from '@/ui/theme';

export default function Tabs() {
  const { me } = useSession();
  const { mensajes } = useBadges();
  return (
    <NativeTabs tintColor={brand.glow} backgroundColor={brand.deep} indicatorColor={night.main} iconColor={{ default: night.muted, selected: brand.glow }} labelStyle={{ color: night.muted }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: 'sun.max', selected: 'sun.max.fill' }} md="today" />
        <NativeTabs.Trigger.Label>Hoy</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="postulantes">
        <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} md="group" />
        <NativeTabs.Trigger.Label>Postulantes</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="mensajes">
        <NativeTabs.Trigger.Icon sf={{ default: 'bubble.left', selected: 'bubble.left.fill' }} md="chat" />
        <NativeTabs.Trigger.Label>Mensajes</NativeTabs.Trigger.Label>
        {mensajes ? <NativeTabs.Trigger.Badge>{String(mensajes)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="ingresos" hidden={!me?.permissions.onboarding_manage}>
        <NativeTabs.Trigger.Icon sf={{ default: 'checklist', selected: 'checklist' }} md="checklist" />
        <NativeTabs.Trigger.Label>Ingresos</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="mas">
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="account_circle" />
        <NativeTabs.Trigger.Label>Más</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
