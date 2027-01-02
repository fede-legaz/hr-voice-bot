import { router } from 'expo-router';
import { View } from 'react-native';
import { ago, clock, dayName, dayOf, isAhead, when } from '@/lib/format';
import type { Person } from '@/lib/types';
import { placeOf, positionsOf, statusOf } from '@/lib/words';
import { Score } from './charts';
import { Face } from './Face';
import { Card, Icon, Pill, Txt } from './kit';
import { paper, space } from './theme';

/** Qué contar de cada persona según en qué está. Con el estado al lado (`short`) alcanza con el cuándo. */
function detail(p: Person, short = false): string {
  if (short && p.trial_state === 'agendada') return when(p.trial_at);
  if (short && p.trial_state === 'por_decidir') return `prueba ${dayName(dayOf(p.trial_at))}`;
  if (p.trial_state === 'agendada') return `Prueba ${when(p.trial_at)}`;
  if (p.trial_state === 'por_decidir') return `Prueba ${dayName(dayOf(p.trial_at))}`;
  if (p.trial_state === 'en_espera') return 'Le diste más tiempo';
  if (isAhead(p.scheduled_call_at)) return `HRBOT llama ${when(p.scheduled_call_at)}`;
  if (!short && p.interview_at && p.stage === 'entrevistado') return `Entrevista ${ago(p.interview_at)}`;
  if (p.stage === 'no_contesto') return `${short ? '' : 'Se llamó '}${ago(p.last_call_at)}`;
  return `${short ? '' : 'Se postuló '}${ago(p.applied_at)}`;
}

export function PersonRow({ person: p, line, time, showStatus = true, place = true, position = true }: { person: Person; line?: boolean; /** Mostrar esta hora, bien grande, en vez del estado y el puntaje. */ time?: string; showStatus?: boolean; /** Con un filtro puesto, el local o el puesto sería igual en todos los renglones. */ place?: boolean; position?: boolean }) {
  const status = statusOf(p);
  const name = p.name || 'Sin nombre';
  const about = [(position || p.positions.length > 1) && positionsOf(p), place && placeOf(p.brand_name)].filter(Boolean).join(' · ');
  return (
    <Card onPress={() => router.push({ pathname: '/persona/[id]', params: { id: p.id } })} label={`${name}, ${positionsOf(p)}, ${p.brand_name}. ${status.text}. ${detail(p)}${p.score != null ? `. ${p.score} puntos` : ''}`}
      style={{ borderRadius: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: space.lg, borderBottomWidth: line ? 1 : 0, borderBottomColor: paper.line }}>
      <Face name={name} photo={p.photo_url} brand={p.brand_key} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt kind="strong" numberOfLines={1}>{name}</Txt>
        {about ? <Txt kind="small" color="muted" numberOfLines={2}>{about}</Txt> : null}
        {time ? null : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4, marginTop: 2 }}>
            {showStatus ? <Pill {...status} /> : null}
            <Txt kind="small" color="muted" num style={{ flexShrink: 1 }}>{detail(p, showStatus)}</Txt>
          </View>
        )}
      </View>
      {time ? <Txt kind="heading" color="accent" num>{clock(time)}</Txt> : p.score != null ? <Score value={p.score} /> : <Icon name="chevron-forward" size={18} color="muted" />}
    </Card>
  );
}

export function PersonList({ people, showStatus, timeOf }: { people: Person[]; showStatus?: boolean; timeOf?: (p: Person) => string }) {
  return <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>{people.map((p, i) => <PersonRow key={p.id} person={p} line={i < people.length - 1} showStatus={showStatus} time={timeOf?.(p)} />)}</Card>;
}
