import Constants from 'expo-constants';
import { ScrollView, View } from 'react-native';
import { mdy } from '@/lib/format';
import { VERSIONS } from '@/lib/versions';
import { Card, Pill, Txt } from '@/ui/kit';
import { Screen } from '@/ui/Screen';
import { space } from '@/ui/theme';

export default function News() {
  return (
    <Screen title="Novedades">
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 60 }}>
      {VERSIONS.map((v) => (
        <Card key={v.version}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
            <Txt kind="heading" num accessibilityRole="header">Versión {v.version}</Txt>
            {v.version === Constants.expoConfig?.version ? <Pill text="La que tenés" tone="good" /> : <Txt kind="small" color="muted" num>{mdy(v.day)}</Txt>}
          </View>
          {v.news.map((text) => <View key={text} style={{ flexDirection: 'row', gap: space.sm }}><Txt color="accent">•</Txt><Txt style={{ flex: 1 }}>{text}</Txt></View>)}
        </Card>
      ))}
    </ScrollView>
    </Screen>
  );
}
