import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import * as act from '@/lib/actions';
import { date, firstName, mdy, phone } from '@/lib/format';
import type { Onboarding } from '@/lib/types';
import { useAction } from '@/lib/useAction';
import { useData } from '@/lib/useData';
import { Meter } from '@/ui/charts';
import { Face } from '@/ui/Face';
import { Button, Card, Dock, Fact, Icon, Loading, Notice, Row, Txt } from '@/ui/kit';
import { missing } from '@/ui/OnboardingRow';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { brand, paper, space } from '@/ui/theme';

export default function OnboardingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, refresh } = useData<{ item: Onboarding }>(`/app/onboarding/${encodeURIComponent(id)}`, { everyMs: 30_000 });
  const { busy, error: failed, done, run, clear } = useAction();
  const [sheet, setSheet] = useState<{ name: 'link' | 'contratar'; open: boolean }>({ name: 'link', open: false });
  const [pulling, setPulling] = useState(false);
  const close = () => setSheet((s) => ({ ...s, open: false }));
  const o = data?.item;
  if (!o) return <Screen title="Ingreso"><View style={{ flex: 1, padding: space.lg, justifyContent: 'center' }}>{error ? <Notice text={error} action={{ label: 'Reintentar', onPress: refresh }} /> : loading ? <Loading size={150} /> : null}</View></Screen>;

  const first = firstName(o.name);
  const left = missing(o);
  const show = (name: 'link' | 'contratar') => { clear(); setSheet({ name, open: true }); };
  const go = async (key: string, work: () => Promise<unknown>, said: string) => { if (await run(key, work, said)) close(); await refresh(); };
  const problem = failed ? <Notice tone="bad" text={failed} /> : null;
  const said = failed && !sheet.open ? problem : done ? <Notice tone={done.tone} icon="checkmark-circle" text={done.text} /> : null;
  const open = o.status !== 'contratado';
  return (
    <Screen title="Ingreso">
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl, gap: space.lg }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor="#fff" onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
          <Face name={o.name} photo={o.photo_url} brand={o.brand_key} size={76} />
          <View style={{ flex: 1 }}><Txt kind="amount" accessibilityRole="header">{o.name}</Txt><Txt color="muted">{[o.role_name, o.brand_name].filter(Boolean).join(' · ')}</Txt></View>
        </View>
        {error ? <Notice text={error} action={{ label: 'Reintentar', onPress: refresh }} /> : null}
        <Card style={{ gap: space.lg }}>
          <View style={{ gap: space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <Txt kind="heading" accessibilityRole="header">{left ? (left === 1 ? 'Falta 1 papel' : `Faltan ${left} papeles`) : 'Papeles completos'}</Txt>
              <Txt kind="strong" color="muted" num>{o.done} de {o.required}</Txt>
            </View>
            <Meter value={o.required ? o.done / o.required : 0} color={left ? brand.vivid : paper.good} height={10} />
          </View>
          <View style={{ gap: 14 }}>
            {[...o.papers].sort((a, b) => Number(a.done) - Number(b.done)).map((p) => (
              <View key={p.key} accessible accessibilityLabel={`${p.label}: ${p.done ? 'listo' : 'falta'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <Icon name={p.done ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={p.done ? 'good' : 'ghost'} />
                <Txt style={{ flex: 1 }} color={p.done ? 'muted' : 'ink'}>{p.label}</Txt>
                <Txt kind="small" color={p.done ? 'good' : 'warn'} style={{ fontWeight: '700' }}>{p.done ? 'Listo' : 'Falta'}</Txt>
              </View>
            ))}
          </View>
        </Card>
        <Card>
          <Fact label="Cobra como" value={o.type === '1099' ? 'Contratista (1099)' : 'Empleado (W-2)'} />
          {o.start_date ? <Fact label="Empieza" value={mdy(o.start_date)} /> : null}
          <Fact label="Papeles pedidos" value={o.link_sent_at ? date(o.link_sent_at) : 'Todavía no'} />
          {o.phone ? <Fact label="Teléfono" value={phone(o.phone)} /> : null}
        </Card>
        <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
          {o.phone ? <Row icon="chatbubble-outline" title="Escribirle" text="Mensaje de texto" line={!!o.person_id} onPress={() => router.push({ pathname: '/chat/[phone]', params: { phone: o.phone } })} /> : null}
          {o.person_id ? <Row icon="person-outline" title="Ver su ficha" text="Entrevista y postulación" onPress={() => router.push({ pathname: '/persona/[id]', params: { id: o.person_id } })} /> : null}
        </Card>
        <Txt kind="small" color="muted" style={{ textAlign: 'center', paddingHorizontal: space.xl }}>Los papeles en sí se ven solo en el panel web, por seguridad.</Txt>
      </ScrollView>
      {o.status === 'contratado' && !said ? null : (
        <Dock>
          {said}
          {!open ? null : left ? <Button icon="paper-plane" label={o.link_sent_at ? 'Mandarle el link de nuevo' : 'Pedirle los papeles'} disabled={!o.phone} onPress={() => show('link')} /> : <Button icon="ribbon" label="Marcar como contratado" onPress={() => show('contratar')} />}
          {open && left ? <Button look="soft" label="Marcar como contratado" onPress={() => show('contratar')} /> : null}
        </Dock>
      )}
      {sheet.name === 'link' ? (
        <Sheet open={sheet.open} onClose={close} icon="paper-plane" title="Mandarle el link" text={`A ${first} le llega un mensaje de texto al ${phone(o.phone)} con el link para completar sus papeles.`}>
          {problem}
          <Button label="Mandar" busy={busy === 'link'} onPress={() => void go('link', () => act.sendPapersLink(o.id), `Listo, le mandamos el link a ${first}.`)} />
          <Button look="soft" label="Ahora no" onPress={close} />
        </Sheet>
      ) : (
        <Sheet open={sheet.open} onClose={close} icon="ribbon" title="¿Marcar como contratado?" text={left ? `Ojo: a ${first} todavía ${left === 1 ? 'le falta 1 papel' : `le faltan ${left} papeles`}.` : `${first} mandó todos sus papeles.`}>
          {problem}
          <Button icon="checkmark" label="Sí, marcar" busy={busy === 'contratar'} onPress={() => void go('contratar', () => act.markHired(o.id), `¡Listo! ${first} ya es parte del equipo.`)} />
          <Button look="soft" label="Todavía no" onPress={close} />
        </Sheet>
      )}
    </Screen>
  );
}
