import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setBadges } from '@/lib/badges';
import type { Conversation } from '@/lib/types';
import { useData } from '@/lib/useData';
import { useSettled } from '@/lib/useSettled';
import { Chips } from '@/ui/Chips';
import { ConversationList } from '@/ui/ConversationRow';
import { Empty, Loading, Notice } from '@/ui/kit';
import { Brand, Screen } from '@/ui/Screen';
import { Search } from '@/ui/Search';
import { space } from '@/ui/theme';

export default function MessagesScreen() {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [only, setOnly] = useState<'todos' | 'faltan'>('todos');
  const [pulling, setPulling] = useState(false);
  const q = useSettled(text).trim();
  const { data, error, loading, refresh } = useData<{ items: Conversation[] }>(`/app/conversations${q ? `?q=${encodeURIComponent(q)}` : ''}`, { everyMs: 20_000 });
  const waiting = data?.items.filter((c) => c.waiting) || [];
  const unread = data && !q ? waiting.length : null;
  useEffect(() => { if (unread != null) setBadges({ mensajes: unread }); }, [unread]);
  const shown = only === 'faltan' ? waiting : data?.items || [];
  return (
    <Screen>
      <ScrollView contentInsetAdjustmentBehavior="never" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingTop: insets.top + space.md, paddingHorizontal: space.lg, paddingBottom: 120, gap: space.lg }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor="#fff" progressViewOffset={insets.top} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}>
        <Brand section="Mensajes" right={data ? (waiting.length ? `${waiting.length} sin contestar` : 'Todo contestado') : undefined} />
        <Search value={text} onChange={setText} placeholder="Nombre o teléfono" />
        {data?.items.length ? <Chips value={only} onPick={setOnly} options={[{ key: 'todos', text: 'Todos' }, { key: 'faltan', text: 'Sin contestar', count: waiting.length }]} /> : null}
        {error ? <Notice text={error} action={{ label: 'Reintentar', onPress: refresh }} /> : null}
        {!data && loading ? <Loading size={150} /> : null}
        {shown.length ? <ConversationList items={shown} /> : data ? <Empty icon="chatbubbles-outline" title={only === 'faltan' ? 'Todo contestado' : q ? 'No encontramos a nadie' : 'Todavía no hay mensajes'} text={only === 'faltan' ? 'Nadie está esperando que le escribas.' : q ? 'Probá con otra parte del nombre o con el teléfono.' : 'Para escribirle a alguien, entrá a su ficha y tocá Mensaje.'} /> : null}
      </ScrollView>
    </Screen>
  );
}
