import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setBadges } from '@/lib/badges';
import { EVERYONE, setView, useView } from '@/lib/filter';
import { batch, plural } from '@/lib/format';
import { useMe } from '@/lib/session';
import type { Conversation } from '@/lib/types';
import { useData } from '@/lib/useData';
import { usePeople } from '@/lib/usePeople';
import { useSettled } from '@/lib/useSettled';
import { Filters } from '@/ui/Filters';
import { Button, Empty, Loading, Notice, Txt } from '@/ui/kit';
import { PersonRow } from '@/ui/PersonRow';
import { Brand, Screen } from '@/ui/Screen';
import { Search } from '@/ui/Search';
import { UpdateNotice } from '@/ui/UpdateNotice';
import { radius, space } from '@/ui/theme';

export default function PeopleScreen() {
  const insets = useSafeAreaInsets();
  const { brands } = useMe();
  const view = useView();
  const { filter, brand, position } = view;
  const [text, setText] = useState('');
  const q = useSettled(text);
  const { people, options, total, data, error, loading, refresh, more, loadingMore, moreError, hasMore } = usePeople(view, q);
  const [pulling, setPulling] = useState(false);
  // Es la primera pantalla: también trae el numerito de Mensajes.
  const chats = useData<{ items: Conversation[] }>('/app/conversations', { everyMs: 60_000 }).data;
  const unread = chats?.items.filter((c) => c.waiting).length;
  useEffect(() => { if (unread != null) setBadges({ mensajes: unread }); }, [unread]);

  const filtered = filter !== 'todos' || !!brand || !!position;
  const searching = !!q.trim();
  // Las pruebas vienen ordenadas por el día de la prueba, no por cuándo se postularon.
  const batches = filter === 'prueba' ? [] : people.map((p) => batch(p.applied_at));
  const split = new Set(batches).size > 1 || (!!batches[0] && batches[0] !== 'Antes');

  return (
    <Screen>
      <FlatList data={people} keyExtractor={(p) => p.id} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingTop: insets.top + space.md, paddingHorizontal: space.lg, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor="#fff" progressViewOffset={insets.top} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}
        onEndReachedThreshold={0.6} onEndReached={() => void more()}
        ListHeaderComponent={
          <View style={{ gap: space.md, paddingBottom: space.lg }}>
            <Brand section="Postulantes" right={data ? plural(total, 'persona', 'personas') : undefined} />
            <UpdateNotice />
            <Search value={text} onChange={setText} placeholder="Nombre o teléfono" />
            <Filters view={view} options={options} stores={brands} />
            {error ? <Notice text={error} action={{ label: 'Reintentar', onPress: refresh }} /> : null}
          </View>
        }
        renderItem={({ item, index }) => {
          const first = index === 0 || (split && batches[index] !== batches[index - 1]);
          const last = index === people.length - 1 || (split && batches[index] !== batches[index + 1]);
          const [top, bottom] = [first ? radius.lg : 0, last ? radius.lg : 0];
          return (
            <View>
              {first && split ? <Txt kind="heading" accessibilityRole="header" style={{ paddingTop: index ? space.xl : 0, paddingBottom: 10 }}>{batches[index]}</Txt> : null}
              <View style={{ overflow: 'hidden', borderTopLeftRadius: top, borderTopRightRadius: top, borderBottomLeftRadius: bottom, borderBottomRightRadius: bottom }}>
                <PersonRow person={item} line={!last} showStatus={['todos', 'prueba', 'no_contesto'].includes(filter)} place={item.brand_key !== brand} position={!position} />
              </View>
            </View>
          );
        }}
        ListEmptyComponent={!data && loading ? <Loading size={150} /> : data ? (
          <View>
            <Empty icon="people-outline" title="No hay nadie acá" text={searching && filtered ? 'No está con estos filtros. Limpialos para buscar entre todos.' : searching ? 'Probá con otra parte del nombre o con el teléfono.' : filtered ? 'Nadie cumple con todo lo que elegiste.' : 'Cuando alguien se postule, aparece en esta lista.'} />
            {filtered ? <Button look="soft" label="Limpiar los filtros" onPress={() => setView(EVERYONE)} /> : null}
          </View>
        ) : undefined}
        ListFooterComponent={<View style={{ paddingTop: space.lg, alignItems: 'center' }}>{loadingMore ? <ActivityIndicator color="#fff" /> : moreError ? <Notice text={moreError} action={{ label: 'Reintentar', onPress: () => void more() }} /> : people.length > 10 && !hasMore ? <Txt kind="small" color="muted">Esos son todos.</Txt> : null}</View>}
      />
    </Screen>
  );
}
