import { Image } from 'expo-image';
import type { ReactNode, Ref } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { brand, night, useTheme } from './theme';

/** Los logos de los locales en porcelana y oro rosa: cada uno gira y del otro lado aparece el siguiente, de Yes! a Yes!.
 *  Las dos son la misma vuelta sobre transparente; la chica se repite. */
const LAP = require('../../assets/logos/vuelta.webp');
const SMALL_LAP = require('../../assets/logos/vuelta-chica.webp');
const GLOW = require('../../assets/logos/resplandor.png');
/** Lo que dura una vuelta en los dos archivos. */
export const LAP_MS = 2100;

function Frame({ size, children }: { size: number; children: ReactNode }) {
  return <View pointerEvents="none" style={{ width: size, height: size }}><Image source={GLOW} loading="eager" style={{ position: 'absolute', width: size, height: size }} />{children}</View>;
}

/** La vuelta de la apertura: una sola, y arranca cuando se le pide. */
export function LogoLap({ size, player, onReady }: { size: number; player: Ref<Image>; onReady: () => void }) {
  return <Frame size={size}><Image ref={player} source={LAP} autoplay={false} useAppleWebpCodec={false} cachePolicy="none" loading="eager" onDisplay={onReady} style={{ width: size, height: size }} /></Frame>;
}

/** Para las esperas: aparece recién si la espera se nota, así lo que carga al toque no parpadea.
 *  Dentro de una tarjeta clara va en un círculo oscuro, porque el blanco no se vería. */
export function WaitingLogos({ size }: { size: number }) {
  const onPaper = useTheme() !== night;
  // El logo ocupa el centro del cuadro: el cuadro se pasa un poco del lugar para que se vea del tamaño pedido.
  const frame = size * (onPaper ? 1.2 : 1.35);
  return (
    <Animated.View entering={FadeIn.delay(180).duration(180)} style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, onPaper && { borderRadius: size / 2, overflow: 'hidden', backgroundColor: brand.gradient[1] }]}>
      <Frame size={frame}><Image source={SMALL_LAP} useAppleWebpCodec={false} loading="eager" style={{ width: frame, height: frame }} /></Frame>
    </Animated.View>
  );
}
