import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as act from '@/lib/actions';
import { clock, dayName, dayOf, phone as pretty, shortLinks } from '@/lib/format';
import { useMe } from '@/lib/session';
import type { Message, Thread } from '@/lib/types';
import { useAction } from '@/lib/useAction';
import { useData } from '@/lib/useData';
import { Face } from '@/ui/Face';
import { Empty, Icon, Loading, Notice, Txt, tap, type IconName } from '@/ui/kit';
import { Screen } from '@/ui/Screen';
import { brand, night, space } from '@/ui/theme';

const MAX = 1000;
const mine = (m: Message) => m.direction !== 'inbound';
const failed = (m: Message) => /fail|undeliver/i.test(m.status || '');

export default function Chat() {
  const { phone, escribir } = useLocalSearchParams<{ phone: string; escribir?: string }>();
  const { permissions } = useMe();
  const { bottom } = useSafeAreaInsets();
  const { data, error, loading, refresh } = useData<Thread>(`/admin/messages/thread?phone=${encodeURIComponent(phone)}`, { everyMs: 8_000 });
  const [text, setText] = useState('');
  const { busy, error: problem, run } = useAction();
  const c = data?.contact;
  const name = c?.candidate_name || pretty(phone);
  const messages = [...(data?.messages || [])].reverse();
  const body = text.trim();

  const send = () => run('mandar', async () => {
    await act.sendMessage(phone, body);
    setText('');
    await refresh();
  });
  const allow = () => run('permitir', async () => { await act.allowMore(phone); await refresh(); });

  return (
    <Screen title="" head={
      <Pressable accessibilityRole="button" accessibilityLabel={`${name}. Ver su ficha`} disabled={!c?.cv_id} onPress={() => { tap(); router.push({ pathname: '/persona/[id]', params: { id: c!.cv_id } }); }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Face name={name} brand={c?.brand_key} size={42} />
        <View style={{ flex: 1 }}><Txt kind="strong" accessibilityRole="header" numberOfLines={1}>{name}</Txt><Txt kind="small" color="muted" numberOfLines={1}>{c?.role ? `${c.role} · ver ficha` : pretty(phone)}</Txt></View>
      </Pressable>
    } right={<Round icon="call" label={`Llamar a ${name}`} onPress={() => void Linking.openURL(`tel:${phone}`)} />}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <FlatList inverted={messages.length > 0} data={messages} keyExtractor={(m) => String(m.id)} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: space.lg, gap: 6, flexGrow: messages.length ? undefined : 1, justifyContent: messages.length ? undefined : 'center' }}
          renderItem={({ item, index }) => <Bubble message={item} newDay={index === messages.length - 1 || dayOf(messages[index + 1].created_at) !== dayOf(item.created_at)} />}
          ListEmptyComponent={!data && loading ? <Loading size={150} /> : error && !data ? <Notice text={error} action={{ label: 'Reintentar', onPress: refresh }} /> : <Empty icon="chatbubbles-outline" title="Todavía no se escribieron" text="Lo que mandes le llega como un mensaje de texto común." />}
        />
        <View style={{ backgroundColor: brand.deep, borderTopWidth: 1, borderTopColor: night.line, paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: Math.max(bottom, space.md), gap: space.md }}>
          {problem ? <Notice tone="bad" text={problem} /> : null}
          {data?.opted_out ? <Notice text="Pidió no recibir más mensajes de texto. Llamala por teléfono." /> : !permissions.cvs_write ? <Notice tone="even" icon="eye-outline" text="Podés leer la conversación, pero no escribir." /> : data?.guard.blocked_pending ? (
            <Notice text="Ya le mandaste varios mensajes sin respuesta. Mejor esperar o llamar." action={{ label: busy === 'permitir' ? 'Un momento…' : 'Escribir igual', onPress: () => void allow() }} />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
              <TextInput accessibilityLabel="Mensaje" autoFocus={escribir === '1'} value={text} onChangeText={setText} placeholder="Escribí un mensaje" placeholderTextColor={night.muted} multiline maxLength={MAX} maxFontSizeMultiplier={1.4}
                style={[{ flex: 1, minHeight: 48, maxHeight: 130, borderRadius: 24, backgroundColor: night.sunk, color: night.ink, fontSize: 17, lineHeight: 22, paddingHorizontal: 18, paddingTop: 13, paddingBottom: 13 }, { outlineStyle: 'none' } as object]} {...(Platform.OS === 'web' ? { rows: Math.min(4, 1 + Math.floor(text.length / 27)) } : null)} />
              <Pressable accessibilityRole="button" accessibilityLabel="Mandar" accessibilityState={{ disabled: !body, busy: busy === 'mandar' }} disabled={!body || !!busy} onPress={() => { tap(); void send(); }}
                style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: night.main, alignItems: 'center', justifyContent: 'center', opacity: body ? 1 : 0.45, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
                {busy === 'mandar' ? <ActivityIndicator color="#fff" /> : <Icon name="arrow-up" size={24} color="#fff" />}
              </Pressable>
            </View>
          )}
          {text.length > MAX - 100 ? <Txt kind="small" color="muted" num style={{ textAlign: 'right' }}>{MAX - text.length} letras más</Txt> : null}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function Round({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: night.sunk, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={19} /></View></Pressable>;
}

function Bubble({ message: m, newDay }: { message: Message; newDay: boolean }) {
  const own = mine(m);
  const bad = own && failed(m);
  return (
    <View style={{ gap: 6 }}>
      {newDay ? <Txt kind="small" color="muted" num style={{ textAlign: 'center', marginVertical: space.sm, fontWeight: '600', textTransform: 'capitalize' }}>{dayName(dayOf(m.created_at)).replace(/^el /, '')}</Txt> : null}
      <View accessible accessibilityLabel={`${own ? 'Vos' : 'Te escribió'}: ${shortLinks(m.body)}. ${clock(m.created_at)}`} style={{ alignSelf: own ? 'flex-end' : 'flex-start', maxWidth: '84%', borderRadius: 22, borderBottomRightRadius: own ? 6 : 22, borderBottomLeftRadius: own ? 22 : 6, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: own ? night.main : night.card }}>
        <Txt selectable color={own ? '#fff' : '#0E2A20'}>{shortLinks(m.body)}</Txt>
        <Txt num color={own ? '#CFF5E3' : '#546D62'} style={{ fontSize: 12, lineHeight: 17, alignSelf: 'flex-end' }}>{clock(m.created_at)}</Txt>
      </View>
      {bad ? <Txt kind="small" color="bad" style={{ alignSelf: 'flex-end' }}>No le llegó</Txt> : null}
    </View>
  );
}
