import { Image } from 'expo-image';
import { View } from 'react-native';
import { initials } from '@/lib/format';
import { Txt } from './kit';
import { paper } from './theme';

/** Por la clave del local, que no cambia aunque en el panel le cambien el nombre. */
const LOGOS: [RegExp, number][] = [
  [/campo/i, require('../../assets/locales/campo.png')],
  [/mexi/i, require('../../assets/locales/mexi.png')],
  [/pizza/i, require('../../assets/locales/yes-pizza.png')],
  [/yes/i, require('../../assets/locales/yes-cafe.png')],
];

/** Logo del local; si es uno nuevo, sus iniciales. */
export function StoreLogo({ brand, name = '', size = 46 }: { brand: string; name?: string; size?: number }) {
  const logo = LOGOS.find(([is]) => is.test(brand))?.[1];
  if (logo) return <Image source={logo} contentFit="contain" style={{ width: size, height: size }} accessible={false} />;
  return <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: paper.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Txt kind="strong" color={paper.accent} maxFontSizeMultiplier={1} style={{ fontSize: size * 0.36, lineHeight: size * 0.46 }}>{initials(name || brand)}</Txt></View>;
}
