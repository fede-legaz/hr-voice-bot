import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { View } from 'react-native';
import { initials } from '@/lib/format';
import { Txt } from './kit';
import { StoreLogo } from './StoreLogo';
import { paper } from './theme';

const COLORS = [['#FF6FB5', '#C2085F'], ['#B79BFF', '#6A3FD0'], ['#4FD9C2', '#00796A'], ['#FFB26B', '#C95A00'], ['#FF8E8E', '#B3261E'], ['#7FB2FF', '#2A55C4']] as const;
const pick = (name: string) => COLORS[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLORS.length];

/** La foto que mandó la persona o, si no hay, sus iniciales. Con `brand`, el logo del local en la esquina. */
export function Face({ name, photo, brand, size = 52 }: { name: string; photo?: string; brand?: string; size?: number }) {
  const [broken, setBroken] = useState('');
  const badge = size * 0.46;
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <LinearGradient colors={pick(name)} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <Txt color="#fff" maxFontSizeMultiplier={1} style={{ fontSize: size * 0.36, lineHeight: size * 0.48, fontWeight: '800' }}>{initials(name)}</Txt>
        {photo && broken !== photo ? <Image source={{ uri: photo }} contentFit="cover" cachePolicy="memory" onError={() => setBroken(photo)} style={{ position: 'absolute', width: size, height: size }} /> : null}
      </LinearGradient>
      {brand ? (
        <View style={{ position: 'absolute', right: -size * 0.1, bottom: -size * 0.06, width: badge, height: badge, borderRadius: badge / 2, backgroundColor: paper.card, alignItems: 'center', justifyContent: 'center' }}>
          <StoreLogo brand={brand} size={badge * 0.74} />
        </View>
      ) : null}
    </View>
  );
}
