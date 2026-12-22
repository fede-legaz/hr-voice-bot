import * as Updates from 'expo-updates';
import { useState } from 'react';
import { Notice } from './kit';

/** Aparece cuando ya se bajó una actualización. */
export function UpdateNotice() {
  const { isUpdatePending } = Updates.useUpdates();
  const [failed, setFailed] = useState(false);
  if (!isUpdatePending) return null;
  if (failed) return <Notice tone="even" icon="sparkles" text="Cerrá la app y volvé a abrirla para ver lo nuevo." />;
  return <Notice tone="good" icon="sparkles" text="Hay una actualización de HRBOT, ya lista." action={{ label: 'Actualizar ahora', onPress: () => void Updates.reloadAsync().catch(() => setFailed(true)) }} />;
}
