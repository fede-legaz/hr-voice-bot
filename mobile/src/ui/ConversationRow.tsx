import { router } from 'expo-router';
import { View } from 'react-native';
import { phone, stamp } from '@/lib/format';
import type { Conversation } from '@/lib/types';
import { Face } from './Face';
import { Card, Txt } from './kit';
import { brand, paper, space } from './theme';

export function ConversationRow({ item: c, line }: { item: Conversation; line?: boolean }) {
  const name = c.name || phone(c.phone);
  const preview = `${c.inbound ? '' : 'Vos: '}${c.preview}`;
  return (
    <Card onPress={() => router.push({ pathname: '/chat/[phone]', params: { phone: c.phone } })} label={`${name}. ${preview}. ${stamp(c.at)}${c.waiting ? '. Sin contestar' : ''}`}
      style={{ borderRadius: 0, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: space.lg, borderBottomWidth: line ? 1 : 0, borderBottomColor: paper.line }}>
      <Face name={name} photo={c.photo_url} brand={c.brand_key} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
          <Txt kind="strong" numberOfLines={1} style={{ flex: 1 }}>{name}</Txt>
          <Txt kind="small" num color={c.waiting ? 'accent' : 'muted'} maxFontSizeMultiplier={1.2} style={{ fontSize: 13, fontWeight: c.waiting ? '700' : '400' }}>{stamp(c.at)}</Txt>
        </View>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Txt kind="small" color={c.waiting ? 'ink' : 'muted'} numberOfLines={2} style={{ flex: 1, fontWeight: c.waiting ? '600' : '400' }}>{preview}</Txt>
          {c.waiting ? <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: brand.vivid, marginTop: 5 }} /> : null}
        </View>
      </View>
    </Card>
  );
}
export function ConversationList({ items }: { items: Conversation[] }) {
  return <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>{items.map((c, i) => <ConversationRow key={c.phone} item={c} line={i < items.length - 1} />)}</Card>;
}
