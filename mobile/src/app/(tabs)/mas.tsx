import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BASE } from '@/lib/api';
import { useMe, useSession } from '@/lib/session';
import { Button, Card, Row, Txt } from '@/ui/kit';
import { Face } from '@/ui/Face';
import { Brand, Screen } from '@/ui/Screen';
import { StoreLogo } from '@/ui/StoreLogo';
import { UpdateNotice } from '@/ui/UpdateNotice';
import { paper, space } from '@/ui/theme';

const ROLES = { admin: 'Administración', interviewer: 'Entrevistas', viewer: 'Solo lectura' };

export default function More() {
  const insets = useSafeAreaInsets();
  const { leave } = useSession();
  const { user, brands } = useMe();
  const [busy, setBusy] = useState(false);
  const out = async () => { setBusy(true); await leave(); };
  const ask = () => {
    if (Platform.OS === 'web') return void out();
    Alert.alert('¿Salir de HRBOT?', 'Vas a dejar de recibir avisos en este teléfono.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Salir', style: 'destructive', onPress: () => void out() }]);
  };
  const name = user.email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <Screen>
      <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingTop: insets.top + space.md, paddingHorizontal: space.lg, paddingBottom: 120, gap: space.xl }}>
        <Brand section="Mi cuenta" />
        <UpdateNotice />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
          <Face name={name} photo={user.photo_url} size={72} />
          <View style={{ flex: 1 }}>
            <Txt kind="title" numberOfLines={1} adjustsFontSizeToFit>{name}</Txt>
            <Txt color="muted" numberOfLines={1}>{user.email}</Txt>
            <Txt kind="small" color="accent" style={{ fontWeight: '700' }}>{ROLES[user.role] || user.role}</Txt>
          </View>
        </View>
        <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
          <Row icon="notifications-outline" title="Avisos" text="Elegí qué te llega a este teléfono" onPress={() => router.push('/avisos')} line />
          <Row icon="globe-outline" title="Panel completo" text="Preguntas, páginas de empleo y papeles, en la web" onPress={() => void Linking.openURL(`${BASE}/admin/ui`)} line />
          <Row icon="sparkles-outline" title="Novedades" text={`Tenés la versión ${Constants.expoConfig?.version}`} onPress={() => router.push('/novedades')} />
        </Card>
        {brands.length ? (
          <View style={{ gap: space.md }}>
            <Txt kind="heading" accessibilityRole="header">{user.all_brands ? 'Ves todos los locales' : brands.length === 1 ? 'Tu local' : 'Tus locales'}</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {brands.map((b) => <View key={b.key} accessible accessibilityLabel={b.name} style={{ width: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 18, backgroundColor: paper.card }}><StoreLogo brand={b.key} name={b.name} size={38} /><Txt kind="small" color={paper.ink} numberOfLines={2} style={{ flex: 1, fontWeight: '700' }}>{b.name}</Txt></View>)}
            </View>
          </View>
        ) : null}
        <Button look="danger" label="Salir" busy={busy} onPress={ask} />
      </ScrollView>
    </Screen>
  );
}
