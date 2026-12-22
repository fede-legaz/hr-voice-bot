import NetInfo from '@react-native-community/netinfo';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { DEMO } from '@/lib/api';
import { registerPush, resetPush, usePushTaps } from '@/lib/push';
import { SessionProvider, useSession } from '@/lib/session';
import { useUpdateChecks } from '@/lib/updates';
import { Intro } from '@/ui/Intro';
import { brand, night } from '@/ui/theme';

export { Rescue as ErrorBoundary } from '@/ui/Rescue';

void SplashScreen.preventAutoHideAsync();

export default function Root() {
  return (
    <SessionProvider>
      <Screens />
      <Intro />
    </SessionProvider>
  );
}

function Screens() {
  const { me } = useSession();
  const inside = !!me;
  const email = me?.user.email;
  usePushTaps(inside);
  useUpdateChecks();

  useEffect(() => {
    // Con permiso ya dado, se renueva en silencio. El permiso se pide recién en Avisos.
    resetPush();
    if (!email || DEMO) return;
    // Si no hubo señal al entrar, se vuelve a probar sola. Ya anotado, no usa la red.
    const go = () => void registerPush(false).catch(() => {});
    go();
    const app = AppState.addEventListener('change', (s) => s === 'active' && go());
    const net = NetInfo.addEventListener((s) => s.isConnected && go());
    return () => {
      app.remove();
      net();
    };
  }, [email]);

  if (me === undefined) return null;
  return (
    <ThemeProvider value={{ ...DarkTheme, colors: { ...DarkTheme.colors, primary: brand.glow, background: brand.deep, card: brand.deep, text: night.ink, border: night.line } }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: brand.deep } }}>
        <Stack.Protected guard={inside}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="persona/[id]" />
          <Stack.Screen name="chat/[phone]" />
          <Stack.Screen name="avisos" />
          <Stack.Screen name="novedades" />
        </Stack.Protected>
        <Stack.Protected guard={!!me?.permissions.onboarding_manage}>
          <Stack.Screen name="ingreso/[id]" />
        </Stack.Protected>
        <Stack.Protected guard={!inside}>
          <Stack.Screen name="login" options={{ animation: 'fade' }} />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}
