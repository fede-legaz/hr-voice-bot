import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

const EVERY_MS = 10 * 60_000;
let last = 0;
let busy = false;

/** Busca y baja lo último. true = quedó algo listo para usar. Volver a la versión instalada también cuenta. */
export async function fetchLatest(): Promise<boolean> {
  if (!Updates.isEnabled || __DEV__) return false;
  const found = await Updates.checkForUpdateAsync();
  if (!found.isAvailable && !found.isRollBackToEmbedded) return false;
  const got = await Updates.fetchUpdateAsync();
  return got.isNew || got.isRollBackToEmbedded;
}

async function look() {
  if (busy || Date.now() - last < EVERY_MS) return;
  busy = true;
  try {
    await fetchLatest();
    last = Date.now();
  } catch {
    // Sin señal: se vuelve a probar la próxima vez que se abra.
  } finally {
    busy = false;
  }
}

/** Al abrir de cero, la app ya busca sola. Esto cubre a quien la deja abierta por días: busca al volver.
 *  Nunca se reinicia sola, para no cortar algo a medio hacer: queda bajada y se usa al reabrir o al tocar el aviso. */
export function useUpdateChecks() {
  useEffect(() => {
    if (!Updates.isEnabled || __DEV__) return;
    last = Date.now();
    const app = AppState.addEventListener('change', (s) => s === 'active' && void look());
    return () => app.remove();
  }, []);
}
