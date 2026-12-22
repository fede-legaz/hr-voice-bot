import { Pressable, TextInput, View } from 'react-native';
import { Icon } from './kit';
import { night, space } from './theme';

export function Search({ value, onChange, placeholder }: { value: string; onChange: (text: string) => void; placeholder: string }) {
  return (
    <View style={{ minHeight: 50, borderRadius: 25, backgroundColor: night.sunk, flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg, gap: space.sm }}>
      <Icon name="search" size={19} color="muted" />
      <TextInput accessibilityLabel={placeholder} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={night.muted} maxFontSizeMultiplier={1.4} autoCorrect={false} autoCapitalize="none" returnKeyType="search"
        style={[{ flex: 1, minHeight: 50, color: night.ink, fontSize: 17 }, { outlineStyle: 'none' } as object]} />
      {value ? <Pressable accessibilityRole="button" accessibilityLabel="Borrar la búsqueda" onPress={() => onChange('')} style={{ width: 48, height: 50, alignItems: 'center', justifyContent: 'center' }}><Icon name="close-circle" size={20} color="muted" /></Pressable> : null}
    </View>
  );
}
