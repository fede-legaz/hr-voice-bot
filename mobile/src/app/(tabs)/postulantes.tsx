import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setView, useView } from '@/lib/filter';
import { plural } from '@/lib/format';
import { useMe } from '@/lib/session';
import { usePeople } from '@/lib/usePeople';
import { useSettled } from '@/lib/useSettled';
import { FILTERS } from '@/lib/words';
import { Chips } from '@/ui/Chips';
import { Empty, Loading, Notice, Txt } from '@/ui/kit';
import { PersonRow } from '@/ui/PersonRow';
import { Brand, Screen } from '@/ui/Screen';
import { Search } from '@/ui/Search';
import { radius, space } from '@/ui/theme';

export default function PeopleScreen() {
  const insets = useSafeAreaInsets();
  const { brands } = useMe();
  const { filter, brand } = useView();
  const [text, setText] = useState('');
  const q = useSettled(text);
  const { people, counts, total, data, error, loading, refresh, more, loadingMore, moreError, hasMore } = usePeople(filter, brand, q);
  const [pulling, setPulling] = useState(false);
  const options = FILTERS.map((f) => ({ ...f, count: counts?.[f.key] })).filter((f) => f.key === 'todos' || f.key === filter || f.count == null || f.count > 0);

  return (
    <Screen>
      <FlatList data={people} keyExtractor={(p) => p.id} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingTop: insets.top + space.md, paddingHorizontal: space.lg, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={pulling} tintColor="#fff" progressViewOffset={insets.top} onRefresh={async () => { setPulling(true); await refresh(); setPulling(false); }} />}
        onEndReachedThreshold={0.6} onEndReached={() => void more()}
        ListHeaderComponent={
          <View style={{ gap: space.lg, paddingBottom: space.lg }}>
            <Brand section="Postulantes" right={data ? plural(total, 'persona', 'personas') : undefined} />
            <Search value={text} onChange={setText} placeholder="Nombre, teléfono o puesto" />
            {brands.length > 1 ? <Chips value={brand} onPick={(key) => setView({ brand: key })} options={[{ key: '', text: 'Todos los locales' }, ...brands.map((b) => ({ key: b.key, text: b.name }))]} /> : null}
            <Chips value={filter} onPick={(key) => setView({ filter: key })} options={options} />
            {error ? <Notice text={error} action={{ label: 'Reintentar', onPress: refresh }} /> : null}
          </View>
        }
        renderItem={({ item, index }) => {
          const first = index === 0;
          const last = index === people.length - 1;
          return <View style={{ overflow: 'hidden', borderTopLeftRadius: first ? radius.lg : 0, borderTopRightRadius: first ? radius.lg : 0, borderBottomLeftRadius: last ? radius.lg : 0, borderBottomRightRadius: last ? radius.lg : 0 }}><PersonRow person={item} line={!last} showStatus={filter === 'todos' || filter === 'prueba' || filter === 'no_contesto'} /></View>;
        }}
        ListEmptyComponent={!data && loading ? <Loading size={150} /> : data ? <Empty icon="people-outline" title="No hay nadie acá" text={q.trim() ? 'Probá con otra parte del nombre o con el teléfono.' : 'Cuando alguien se postule o avance, aparece en esta lista.'} /> : undefined}
        ListFooterComponent={<View style={{ paddingTop: space.lg, alignItems: 'center' }}>{loadingMore ? <ActivityIndicator color="#fff" /> : moreError ? <Notice text={moreError} action={{ label: 'Reintentar', onPress: () => void more() }} /> : people.length > 10 && !hasMore ? <Txt kind="small" color="muted">Esos son todos.</Txt> : null}</View>}
      />
    </Screen>
  );
}
