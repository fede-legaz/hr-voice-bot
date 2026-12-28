import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import * as act from '@/lib/actions';
import { ago, clock, date, dayName, dayOf, firstName, isAhead, phone, plural, when } from '@/lib/format';
import type { Ask } from '@/lib/links';
import { useMe } from '@/lib/session';
import type { FullPerson, Interview } from '@/lib/types';
import { useAction } from '@/lib/useAction';
import { useData } from '@/lib/useData';
import { RECOMMEND, facts, statusOf } from '@/lib/words';
import { Meter, Score } from '@/ui/charts';
import { Face } from '@/ui/Face';
import { Button, Card, Dock, Empty, Field, Icon, Loading, Notice, Pill, Txt, tap, type IconName } from '@/ui/kit';
import { Player } from '@/ui/Player';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { brand, paper, night, space } from '@/ui/theme';
import { When } from '@/ui/When';

type SheetName = 'llamar' | 'llamar-hora' | 'prueba' | 'sin-prueba' | 'descartar' | 'papeles' | 'notas' | 'contratar';

export default function PersonScreen() {
  const { id, abrir } = useLocalSearchParams<{ id: string; /** Desde un aviso: qué hoja mostrar al llegar. */ abrir?: Ask }>();
  const me = useMe();
  const { data, error, loading, refresh } = useData<{ person: FullPerson }>(`/app/people/${encodeURIComponent(id)}`, { everyMs: 15_000 });
  const p = data?.person;
  const { busy, error: failed, done, run, clear } = useAction();
  // Una sola hoja que cambia de contenido: en iPhone, abrir una mientras otra se cierra a veces no abre nada.
  const [sheet, setSheet] = useState<{ name: SheetName; open: boolean }>({ name: abrir ?? 'llamar', open: !!abrir });
  const [pulling, setPulling] = useState(false);
  /** El día y la hora que se están eligiendo. */
  const [iso, setIso] = useState<string | null>(null);
  const show = (name: SheetName) => { clear(); setIso(null); setSheet({ name, open: true }); };
  const close = () => setSheet((now) => ({ ...now, open: false }));

  if (!p) {
    return (
      <Screen title="">
        <View style={{ flex: 1, padding: space.lg, justifyContent: 'center' }}>
          {error ? <Notice text={error} action={{ label: 'Reintentar', onPress: refresh }} /> : loading ? <Loading size={150} /> : <Empty icon="person-outline" title="No lo encontramos" text="Puede que lo hayan borrado desde el panel." />}
        </View>
      </Screen>
    );
  }

  const can = me.permissions;
  const name = p.name || 'Sin nombre';
  const first = firstName(p.name);
  const status = statusOf(p);
  const [latest, ...older] = p.interviews;
  const scheduled = isAhead(p.scheduled_call_at);
  const canInterview = can.cvs_call && me.can_call && !!p.call_id && !!p.phone && !p.in_call;
  /** Hace algo, refresca la ficha y cierra la hoja solo si salió bien. */
  const go = async (key: string, work: () => Promise<unknown>, said: string) => {
    const ok = await run(key, work, said);
    if (ok) close();
    await refresh();
    return ok;
  };

  async function papers(type: 'w2' | '1099') {
    let made = '';
    if (await go(type, async () => { made = (await act.startOnboarding(p!, type)).onboarding_id; }, 'Ingreso creado.')) router.push({ pathname: '/ingreso/[id]', params: { id: made } });
  }
  const trial = (iso: string) => go('prueba', async () => {
    const { notifications } = await act.scheduleTrial(p, iso);
    return !notifications?.candidate_sent ? { warning: `La prueba quedó agendada, pero el mensaje no salió. Avisale vos a ${first}.` } : null;
  }, `Prueba agendada. Ya le avisamos a ${first}.`);

  const problem = failed ? <Notice tone="bad" text={failed} /> : null;
  const [top, body] = ((): [{ title: string; text?: string; icon?: IconName; foot?: ReactNode }, ReactNode] => {
    switch (sheet.name) {
      case 'llamar': return [{ icon: 'mic', title: `Entrevistar a ${first}`, text: `HRBOT llama al ${phone(p.phone)}, conversa unos minutos y te deja el puntaje, el resumen y el audio.` }, <>
        {problem}
        <Button icon="call" label="Que llame ahora" busy={busy === 'llamar'} onPress={() => void go('llamar', () => act.callNow(p), `HRBOT está llamando a ${first}.`)} />
        {can.cvs_write ? <Button look="soft" icon="time" label="Elegir día y hora" onPress={() => show('llamar-hora')} /> : null}
      </>];
      case 'llamar-hora': return [{ icon: 'mic', title: '¿Cuándo llama HRBOT?', text: 'Hora de Miami.', foot: <>
        {problem}
        <Button label={iso ? `Llamar ${when(iso)}` : 'Elegí una hora'} disabled={!iso} busy={busy === 'hora'} onPress={() => iso && void go('hora', () => act.scheduleCall(p, iso), `Listo: HRBOT llama ${when(iso)}.`)} />
      </> }, <When key="llamada" from={9} to={20} days={7} onPick={setIso} />];
      case 'prueba': return [{ icon: 'calendar', title: 'Agendar la prueba', text: `Al confirmar, a ${first} le llega un mensaje de texto con el día y la hora.`, foot: <>
        {problem}
        <Button label={iso ? `Avisarle: ${when(iso)}` : 'Elegí una hora'} disabled={!iso} busy={busy === 'prueba'} onPress={() => iso && void trial(iso)} />
      </> }, <When key="prueba" from={7} to={22} days={14} onPick={setIso} />];
      case 'sin-prueba': return [{ title: '¿Cancelar la prueba?', text: `HRBOT no le avisa a ${first}: después escribile vos.` }, <>
        {problem}
        <Button look="stop" label="Cancelar la prueba" busy={busy === 'sin-prueba'} onPress={() => void go('sin-prueba', () => act.cancelTrial(p), `Prueba cancelada. Acordate de avisarle a ${first}.`)} />
        <Button look="soft" label="Dejarla como está" onPress={close} />
      </>];
      case 'descartar': return [{ title: `¿Descartar a ${first}?`, text: 'No se le avisa. Si cambiás de idea, está en Descartados.' }, <>
        {problem}
        <Button look="stop" label="Descartar" busy={busy === 'descartar'} onPress={() => void go('descartar', () => (p.trial_state ? act.reviewTrial(p, 'rejected') : act.decide(p, 'declined')), 'Listo, quedó en Descartados.')} />
        <Button look="soft" label="Mejor no" onPress={close} />
      </>];
      case 'contratar': return [{ icon: 'ribbon', title: `¿Contratar a ${first}?`, text: can.onboarding_manage ? 'Después le podés pedir los papeles desde acá.' : 'Queda en Contratados.' }, <>
        {problem}
        <Button icon="checkmark" label="Sí, contratar" busy={busy === 'contratar'} onPress={() => void go('contratar', () => (p.trial_state ? act.reviewTrial(p, 'hired') : act.decide(p, 'hired')), `¡Listo! ${first} ya es parte del equipo.`)} />
        <Button look="soft" label="Todavía no" onPress={close} />
      </>];
      case 'papeles': return [{ icon: 'document-text', title: 'Pedir los papeles', text: `¿Cómo va a cobrar ${first}? De eso depende qué papeles se piden. Todavía no se le manda nada.` }, <>
        {problem}
        <Button label="Empleado (W-2)" busy={busy === 'w2'} disabled={!!busy} onPress={() => void papers('w2')} />
        <Button look="soft" label="Contratista (1099)" busy={busy === '1099'} disabled={!!busy} onPress={() => void papers('1099')} />
      </>];
      case 'notas': return [{ icon: 'create', title: 'Nota del equipo', text: 'La ven todos los que entran a HRBOT.' }, latest ? <Notes key={latest.id} interview={latest} problem={problem} busy={busy === 'notas'} onSave={(text) => void go('notas', () => act.saveNotes(latest, text), 'Nota guardada.')} /> : null];
    }
  })();

  /** Lo que conviene hacer ahora con esta persona, a la altura del pulgar. */
  const dock = ((): ReactNode => {
    if (p.stage === 'contratado') {
      if (!can.onboarding_manage) return null;
      return p.onboarding_id
        ? <Button icon="document-text" label="Ver sus papeles" onPress={() => router.push({ pathname: '/ingreso/[id]', params: { id: p.onboarding_id } })} />
        : <Button icon="document-text" label="Pedir los papeles" onPress={() => show('papeles')} />;
    }
    if (!can.cvs_write) return null;
    if (p.stage === 'descartado') return <Button look="soft" icon="refresh" label="Volver a considerar" busy={busy === 'volver'} onPress={() => void go('volver', () => act.decide(p, ''), `${first} vuelve a la lista.`)} />;
    const drop = <Button look="danger" label="Descartar" style={{ flex: 1 }} onPress={() => show('descartar')} />;
    const approve = (main: boolean) => <Button look={main ? 'main' : 'soft'} icon={main ? 'checkmark' : undefined} label="Aprobar" busy={busy === 'aprobar'} style={main ? undefined : { flex: 1 }} onPress={() => void go('aprobar', () => act.decide(p, 'approved'), 'Listo, quedó en Aprobados. Ya podés agendar la prueba.')} />;
    if (p.trial_state === 'por_decidir') {
      return <>
        <Button icon="ribbon" label={`Contratar a ${first}`} onPress={() => show('contratar')} />
        <Pair><Button look="soft" label="Más tiempo" busy={busy === 'tiempo'} style={{ flex: 1 }} onPress={() => void go('tiempo', () => act.reviewTrial(p, 'pending'), 'Listo, tenés 48 horas más para decidir.')} />{drop}</Pair>
      </>;
    }
    if (p.stage === 'aprobado' || p.trial_state) {
      const hire = <Button look="soft" label="Contratar" style={{ flex: 1 }} onPress={() => show('contratar')} />;
      return p.trial_state === 'agendada'
        ? <Pair>{hire}{drop}</Pair>
        : <><Button icon="calendar" label="Agendar la prueba" onPress={() => show('prueba')} /><Pair>{hire}{drop}</Pair></>;
    }
    // Sin entrevista, lo primero es que HRBOT llame. Con entrevista (o si no se puede llamar), decidir.
    if (!p.interview_id && canInterview && !scheduled) return <><Button icon="mic" label="Entrevistar con HRBOT" onPress={() => show('llamar')} /><Pair>{approve(false)}{drop}</Pair></>;
    return <>{approve(true)}<Pair><Button look="soft" label="En duda" busy={busy === 'duda'} disabled={p.stage === 'indeciso'} style={{ flex: 1 }} onPress={() => void go('duda', () => act.decide(p, 'maybe'), 'Listo, quedó en duda.')} />{drop}</Pair></>;
  })();

  // Junto a los botones, así se ve aunque la ficha esté deslizada.
  const said = failed && !sheet.open ? problem : done && !p.in_call ? <Notice tone={done.tone} icon={done.tone === 'good' ? 'checkmark-circle' : 'alert-circle'} text={done.text} /> : null;

  return (
    <Screen title="" right={p.cv_url ? <Round icon="document-text-outline" label="Abrir el CV original" onPress={() => void Linking.openURL(p.cv_url)} /> : null}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.lg }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor="#fff" onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
        <View style={{ alignItems: 'center', gap: space.sm }}>
          <Face name={name} photo={p.photo_url} brand={p.brand_key} size={104} />
          <Txt kind="title" accessibilityRole="header" style={{ textAlign: 'center', marginTop: space.xs }}>{name}</Txt>
          <Txt color="muted" style={{ textAlign: 'center' }}>{[p.role_name, p.brand_name].filter(Boolean).join(' · ')}</Txt>
          <View style={{ alignSelf: 'center' }}><Pill {...status} /></View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.xl }}>
          <Quick icon="call" label="Llamar" off={!p.phone} onPress={() => void Linking.openURL(`tel:${p.phone}`)} />
          <Quick icon="chatbubble" label="Mensaje" off={!p.phone} onPress={() => router.push({ pathname: '/chat/[phone]', params: { phone: p.phone } })} />
          {can.cvs_call ? <Quick icon="mic" label="Entrevista" off={!canInterview} onPress={() => show('llamar')} /> : null}
        </View>

        {error ? <Notice text={error} action={{ label: 'Reintentar', onPress: refresh }} /> : null}
        {p.in_call ? <Notice tone="good" icon="mic" text={`HRBOT está hablando con ${first}. Cuando termine, la entrevista aparece acá.`} /> : null}

        {p.trial_state === 'agendada' ? (
          <Plan icon="calendar" title={`Prueba ${dayName(dayOf(p.trial_at))}`} text={`A las ${clock(p.trial_at)}`} actions={can.cvs_write ? [
            { label: 'Cambiar', onPress: () => show('prueba') },
            { label: 'Cancelar la prueba', onPress: () => show('sin-prueba') },
          ] : []} />
        ) : null}
        {p.trial_state === 'en_espera' ? <Plan icon="hourglass" title="Le diste más tiempo" text={`Hizo la prueba el ${date(p.trial_at)}.`} /> : null}
        {scheduled ? (
          <Plan icon="mic" title={`HRBOT llama ${dayName(dayOf(p.scheduled_call_at))}`} text={`A las ${clock(p.scheduled_call_at)}`} actions={can.cvs_write ? [
            { label: 'Cambiar', onPress: () => show('llamar-hora') },
            { label: busy === 'sin-llamada' ? 'Cancelando…' : 'Cancelar la llamada', onPress: () => void go('sin-llamada', () => act.cancelCall(p), 'Llamada cancelada.') },
          ] : []} />
        ) : null}

        {latest ? <Talk interview={latest} canHear={can.calls_audio} canNote={can.calls_notes} onNotes={() => show('notas')} /> : p.in_call ? null : (
          <Card style={{ alignItems: 'center', paddingVertical: space.xl }}>
            <Icon name="mic-outline" size={34} color="accent" />
            <Txt kind="heading" style={{ textAlign: 'center' }}>{p.stage === 'no_contesto' ? 'Todavía no hubo entrevista' : 'Sin entrevista todavía'}</Txt>
            <Txt color="muted" style={{ textAlign: 'center' }}>{p.stage === 'no_contesto' ? `${p.last_outcome}. Se llamó ${plural(p.calls, 'vez', 'veces')}, la última ${ago(p.last_call_at)}.` : `HRBOT puede llamar a ${first} y hacerle las preguntas del puesto.`}</Txt>
          </Card>
        )}

        <About person={p} />
        {older.length ? <Card><Txt kind="heading" accessibilityRole="header">Llamadas anteriores</Txt>{older.map((i) => (
          <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1 }}><Txt kind="strong" num>{date(i.at)}</Txt><Txt kind="small" color="muted" numberOfLines={3}>{i.outcome || i.summary || 'Sin resumen'}</Txt></View>
            {i.score != null ? <Score value={i.score} size={42} /> : null}
          </View>
        ))}</Card> : null}
      </ScrollView>

      {dock || said ? <Dock>{said}{dock}</Dock> : null}
      <Sheet open={sheet.open} onClose={close} {...top}>
        {body}
      </Sheet>
    </Screen>
  );
}

const Pair = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', gap: 10 }}>{children}</View>;

function Round({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: night.sunk, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={20} /></View></Pressable>;
}
function Quick({ icon, label, onPress, off }: { icon: IconName; label: string; onPress: () => void; off?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }} disabled={off} onPress={() => { tap(); onPress(); }} style={({ pressed }) => ({ alignItems: 'center', gap: 7, minWidth: 74, opacity: off ? 0.4 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
      <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={25} /></View>
      <Txt kind="small" maxFontSizeMultiplier={1.2} style={{ fontWeight: '700' }}>{label}</Txt>
    </Pressable>
  );
}

function Plan({ icon, title, text, actions = [] }: { icon: IconName; title: string; text: string; actions?: { label: string; onPress: () => void }[] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 14, padding: space.lg, borderRadius: 24, backgroundColor: 'rgba(211,243,107,0.12)', borderWidth: 1, borderColor: 'rgba(211,243,107,0.3)' }}>
      <Icon name={icon} size={26} color={brand.lime} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt kind="strong" num>{title}</Txt>
        <Txt kind="small" color="muted" num>{text}</Txt>
        {actions.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl, marginTop: 4 }}>{actions.map((a) => <Pressable key={a.label} accessibilityRole="button" onPress={() => { tap(); a.onPress(); }} hitSlop={6} style={{ minHeight: 38, justifyContent: 'center' }}><Txt kind="strong" color={brand.lime}>{a.label}</Txt></Pressable>)}</View> : null}
      </View>
    </View>
  );
}

function Talk({ interview: i, canHear, canNote, onNotes }: { interview: Interview; canHear: boolean; canNote: boolean; onNotes: () => void }) {
  const said = facts(i);
  const advice = RECOMMEND[i.recommendation];
  return (
    <>
      <Card style={{ gap: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
          {i.score != null ? <Score value={i.score} size={84} /> : null}
          <View style={{ flex: 1, gap: 6 }}>
            <Txt kind="heading" accessibilityRole="header">La entrevista</Txt>
            {advice ? <Pill text={advice.text} tone={advice.tone} /> : null}
            <Txt kind="small" color="muted" num>{date(i.at)}, {ago(i.at)}</Txt>
          </View>
        </View>
        {i.summary ? <Txt>{i.summary}</Txt> : i.outcome ? <Txt color="muted">{i.outcome}</Txt> : null}
        {i.warmth != null || i.fluency != null ? (
          <View style={{ flexDirection: 'row', gap: space.lg }}>
            {i.warmth != null ? <Trait label="Calidez" value={i.warmth} /> : null}
            {i.fluency != null ? <Trait label="Fluidez al hablar" value={i.fluency} /> : null}
          </View>
        ) : null}
        {i.has_audio && canHear ? <Player callId={i.id} seconds={i.duration_sec} /> : null}
      </Card>
      {said.length ? <Card style={{ gap: 14 }}><Txt kind="heading" accessibilityRole="header">Lo que contó</Txt>{said.map((f) => <View key={f.label} style={{ gap: 1 }}><Txt kind="small" color="muted" style={{ fontWeight: '600' }}>{f.label}</Txt><Txt>{f.value}</Txt></View>)}</Card> : null}
      {canNote ? (
        <Card onPress={onNotes} label={i.notes ? 'Cambiar la nota' : 'Agregar una nota'} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Icon name="create-outline" size={22} color="accent" />
          <View style={{ flex: 1 }}><Txt kind="strong">{i.notes ? 'Nota del equipo' : 'Agregar una nota'}</Txt>{i.notes ? <Txt color="muted">{i.notes}</Txt> : null}</View>
          <Icon name="chevron-forward" size={18} color="muted" />
        </Card>
      ) : i.notes ? <Card><Txt kind="strong">Nota del equipo</Txt><Txt color="muted">{i.notes}</Txt></Card> : null}
    </>
  );
}
function Trait({ label, value }: { label: string; value: number }) {
  return <View accessible accessibilityLabel={`${label}, ${value} de 10`} style={{ flex: 1, gap: 6 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Txt kind="small" color="muted">{label}</Txt><Txt kind="small" num style={{ fontWeight: '800' }}>{value}</Txt></View><Meter value={value / 10} color={brand.vivid} height={7} /></View>;
}

function About({ person: p }: { person: FullPerson }) {
  const [whole, setWhole] = useState(false);
  const text = p.cv_text.trim();
  const long = text.length > 320;
  return (
    <Card style={{ gap: 14 }}>
      <Txt kind="heading" accessibilityRole="header">Su postulación</Txt>
      <View style={{ gap: 6 }}>
        <Txt num>{date(p.applied_at)}{p.source_name ? `, por ${p.source_name}` : ''}</Txt>
        {p.times_applied > 1 ? <Txt color="muted">Se postuló {p.times_applied} veces a este puesto.</Txt> : null}
        {p.phone ? <Txt num selectable>{phone(p.phone)}</Txt> : <Txt color="bad">No dejó un teléfono.</Txt>}
      </View>
      {p.custom_question ? <View style={{ gap: 1 }}><Txt kind="small" color="muted" style={{ fontWeight: '600' }}>HRBOT le pregunta además</Txt><Txt>{p.custom_question}</Txt></View> : null}
      {text ? (
        <View style={{ gap: space.sm, padding: 14, borderRadius: 18, backgroundColor: paper.sunk }}>
          <Txt kind="small" selectable>{whole || !long ? text : `${text.slice(0, 280).trimEnd()}…`}</Txt>
          {long ? <Pressable accessibilityRole="button" onPress={() => { tap(); setWhole(!whole); }} hitSlop={8} style={{ minHeight: 32, justifyContent: 'center' }}><Txt kind="small" color="accent" style={{ fontWeight: '700' }}>{whole ? 'Ver menos' : 'Leer todo'}</Txt></Pressable> : null}
        </View>
      ) : null}
      {p.cv_url ? <Button look="soft" icon="document-text-outline" label="Abrir el CV" onPress={() => void Linking.openURL(p.cv_url)} /> : null}
    </Card>
  );
}

function Notes({ interview, onSave, busy, problem }: { interview: Interview; onSave: (text: string) => void; busy: boolean; problem: ReactNode }) {
  const [text, setText] = useState(interview.notes);
  return (
    <>
      <Field label="Nota" value={text} onChangeText={setText} multiline autoFocus style={{ minHeight: 130, paddingTop: 14, textAlignVertical: 'top' }} />
      {problem}
      <Button label="Guardar" busy={busy} disabled={text.trim() === interview.notes.trim()} onPress={() => onSave(text)} />
    </>
  );
}
