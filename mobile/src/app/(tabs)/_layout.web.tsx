import { Tabs } from 'expo-router';
import { useBadges } from '@/lib/badges';
import { useSession } from '@/lib/session';
import { Icon, type IconName } from '@/ui/kit';
import { brand, night } from '@/ui/theme';

/** Solo para la demo en el navegador: en el teléfono la barra es la del sistema. */
export default function WebTabs() {
  const { me } = useSession();
  const { mensajes } = useBadges();
  const tab = (title: string, icon: IconName, show = true, badge = 0) => ({
    title,
    href: show ? undefined : null,
    tabBarBadge: badge || undefined,
    tabBarBadgeStyle: { backgroundColor: night.main, color: '#fff' },
    tabBarIcon: ({ color, focused }: { color: unknown; focused: boolean }) => <Icon name={focused ? icon : (`${icon}-outline` as IconName)} size={24} color={color as string} />,
  });
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: brand.glow, tabBarInactiveTintColor: night.muted, tabBarStyle: { backgroundColor: brand.deep, borderTopColor: night.line, height: 64, paddingTop: 6, paddingBottom: 8 } }}>
      <Tabs.Screen name="index" options={tab('Hoy', 'sunny')} />
      <Tabs.Screen name="postulantes" options={tab('Postulantes', 'people')} />
      <Tabs.Screen name="mensajes" options={tab('Mensajes', 'chatbubble', true, mensajes)} />
      <Tabs.Screen name="ingresos" options={tab('Ingresos', 'checkbox', !!me?.permissions.onboarding_manage)} />
      <Tabs.Screen name="mas" options={tab('Más', 'person-circle')} />
    </Tabs>
  );
}
