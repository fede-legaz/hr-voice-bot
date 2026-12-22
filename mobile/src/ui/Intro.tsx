import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { openedFromPush } from '@/lib/push';
import { useSession } from '@/lib/session';
import { LAP_MS, LogoLap } from './Logos';

/** Mismo color y mismo Yes! que la pantalla de carga del teléfono (expo-splash-screen en app.json): no se nota el cambio. */
const GREEN = '#06432F';
const FLAT = { width: 240, height: 240 };
const RESCUE_MS = 1500;

/** Al abrir de cero: una vuelta por los logos de los locales mientras la app busca lo suyo. Un toque la saltea.
 *  No aparece si se pidió menos movimiento o si se abrió tocando un aviso: ahí se va directo. */
export function Intro() {
  const known = useSession().me !== undefined;
  const calm = useReducedMotion();
  const [show, setShow] = useState(() => !calm && !openedFromPush());
  const [over, setOver] = useState(false);
  const player = useRef<Image>(null);
  const drawn = useRef(0);
  const lap = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flat = useSharedValue(1);
  const gone = useSharedValue(0);

  const skip = useCallback(() => { clearTimeout(lap.current); setOver(true); }, []);
  // Con los dos Yes! ya dibujados, el liso se funde en el de porcelana y arranca la vuelta.
  const ready = useCallback(() => {
    drawn.current += 1;
    if (drawn.current !== 2) return;
    SplashScreen.hide();
    flat.set(withTiming(0, { duration: 170, easing: Easing.inOut(Easing.quad) }));
    void player.current?.startAnimating().catch(() => {});
    lap.current = setTimeout(() => setOver(true), LAP_MS);
  }, [flat]);

  // Si los logos no llegan a dibujarse, la app abre igual.
  useEffect(() => {
    const rescue = setTimeout(() => { if (drawn.current < 2) setShow(false); }, RESCUE_MS);
    return () => { clearTimeout(rescue); clearTimeout(lap.current); };
  }, []);
  // Sin animación, la pantalla de carga se va cuando la app ya sabe quién es.
  useEffect(() => { if (!show && known) SplashScreen.hide(); }, [show, known]);
  const done = known && over;
  useEffect(() => {
    if (show && done) gone.set(withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) }, (ok) => { if (ok) scheduleOnRN(setShow, false); }));
  }, [show, done, gone]);

  const veil = useAnimatedStyle(() => ({ opacity: 1 - gone.get() }));
  const plain = useAnimatedStyle(() => ({ opacity: flat.get() }));
  if (!show) return null;
  return (
    <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents={done ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, { backgroundColor: GREEN }, veil]}>
      <Pressable onPress={skip} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <LogoLap size={300} player={player} onReady={ready} />
        <Animated.View pointerEvents="none" style={[{ position: 'absolute' }, plain]}>
          <Image source={require('../../assets/logos/yes.webp')} loading="eager" onDisplay={ready} style={FLAT} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}
