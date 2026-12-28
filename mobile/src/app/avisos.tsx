import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, ScrollView, Switch, View } from 'react-native';
import { api, errorText } from '@/lib/api';
import { registerPush, type PushState } from '@/lib/push';
import { useMe, useSession } from '@/lib/session';
import type { PushKind } from '@/lib/types';
import { Button, Card, Icon, Notice, Txt, type IconName } from '@/ui/kit';
import { Screen } from '@/ui/Screen';
import { paper, space } from '@/ui/theme';

const KINDS: { kind: PushKind; icon: IconName; label: string; help: string }[] = [
  { kind: 'applications', icon: 'sparkles-outline', label: 'Postulaciones', help: 'Cuando alguien se postula' },
  { kind: 'interviews', icon: 'mic-outline', label: 'Entrevistas', help: 'Cuando HRBOT termina una, con el puntaje' },
  { kind: 'messages', icon: 'chatbubble-outline', label: 'Mensajes', help: 'Cuando un candidato te escribe' },
];

export default function Alerts() {
  const { push } = useMe();
  const { reload } = useSession();
  const [state, setState] = useState<PushState | null>(null);
  const [changing, setChanging] = useState<Partial<Record<PushKind, boolean>>>({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const look = useCallback(() => void registerPush(false).then(setState).catch(() => setState('failed')), []);
  useEffect(() => {
    look();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => sub.remove();
  }, [look]);

  async function turnOn() {
    setBusy(true);
    setProblem('');
    try {
      setState(await registerPush(true));
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function toggle(kind: PushKind, on: boolean) {
    setChanging((c) => ({ ...c, [kind]: on }));
    setProblem('');
    try {
      await api('/app/push/prefs', { method: 'PUT', body: { prefs: { [kind]: on } } });
      await reload();
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setChanging(({ [kind]: _, ...rest }) => rest);
    }
  }
  return (
    <Screen title="Avisos">
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }}>
        {state === 'ask' ? <Card><Txt kind="heading">Enterate al momento</Txt><Txt color="muted">Te avisamos cuando alguien se postula, termina una entrevista o te escribe.</Txt><Button icon="notifications" label="Activar avisos" busy={busy} onPress={() => void turnOn()} /></Card> : null}
        {state === 'blocked' ? <Notice text="Los avisos están bloqueados para HRBOT en este teléfono." action={{ label: 'Abrir Ajustes', onPress: () => void Linking.openSettings() }} /> : null}
        {state === 'failed' ? <Notice text="No pudimos activar los avisos en este teléfono." action={{ label: 'Reintentar', onPress: () => void turnOn() }} /> : null}
        {state === 'unavailable' ? <Notice tone="even" text="Los avisos no están disponibles en este teléfono." /> : null}
        {problem ? <Notice tone="bad" text={problem} /> : null}
        <Card style={{ gap: space.xl }}>
          {KINDS.map((k) => (
            <View key={k.kind} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Icon name={k.icon} size={24} color="accent" />
              <View style={{ flex: 1 }}><Txt kind="strong">{k.label}</Txt><Txt kind="small" color="muted">{k.help}</Txt></View>
              <Switch accessibilityLabel={k.label} value={changing[k.kind] ?? push.prefs[k.kind]} disabled={k.kind in changing} onValueChange={(on) => void toggle(k.kind, on)} trackColor={{ true: paper.main, false: '#B4C9BE' }} thumbColor="#FFFFFF" ios_backgroundColor="#B4C9BE" {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : null)} />
            </View>
          ))}
        </Card>
        <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Icon name="hand-left-outline" size={24} color="accent" />
          <View style={{ flex: 1 }}><Txt kind="strong">Mantené apretado un aviso</Txt><Txt kind="small" color="muted">Ahí mismo escuchás la entrevista, hacés que HRBOT llame o programás la llamada, sin entrar a la app.</Txt></View>
        </Card>
        <Txt kind="small" color="muted" style={{ textAlign: 'center' }}>Solo te llegan los de tus locales.</Txt>
      </ScrollView>
    </Screen>
  );
}
