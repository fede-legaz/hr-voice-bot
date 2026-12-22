import * as Updates from 'expo-updates';
import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fetchLatest } from '@/lib/updates';

async function fix(done: () => void) {
  try {
    if (await fetchLatest()) return await Updates.reloadAsync();
  } catch {
    // Sin señal: queda el botón.
  }
  done();
}

/** Si una pantalla se rompe, en vez de cerrarse la app busca sola un arreglo. A propósito no usa nada de
 *  ui/kit: si lo roto está ahí, esto tiene que andar igual. */
export function Rescue({ error, retry }: ErrorBoundaryProps) {
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    console.error(error);
    void SplashScreen.hideAsync().catch(() => {});
    void fix(() => setBusy(false));
  }, [error]);
  const button = (label: string, onPress: () => void, main?: boolean) => (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={[s.button, main && s.main, busy && { opacity: 0.55 }]}><Text style={s.label}>{label}</Text></Pressable>
  );
  return (
    <View style={s.page}>
      <Text accessibilityRole="header" style={s.title}>Algo no anduvo</Text>
      <Text style={s.text}>{busy ? 'Buscando un arreglo…' : 'Probá de nuevo. Lo que ya cargaste no se pierde.'}</Text>
      {button('Probar de nuevo', () => void retry(), true)}
      {button('Buscar arreglo', () => { setBusy(true); void fix(() => setBusy(false)); })}
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#06432F', justifyContent: 'center', padding: 24, gap: 16 },
  title: { color: '#FFFFFF', fontSize: 30, fontWeight: '800' },
  text: { color: '#CDE8DB', fontSize: 17, lineHeight: 24 },
  button: { minHeight: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  main: { backgroundColor: '#008557' },
  label: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
});
