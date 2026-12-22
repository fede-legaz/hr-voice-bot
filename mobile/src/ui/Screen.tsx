import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, Txt } from './kit';
import { brand, night, space } from './theme';

/** Fondo verde. Con `title` pone arriba la barra para volver (o cerrar, si es una hoja). */
export function Screen({ children, title, close, right, head }: { children: ReactNode; title?: string; close?: boolean; right?: ReactNode; /** En vez del título. */ head?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={brand.gradient} locations={[0, 0.42, 1]} start={{ x: 1, y: 0 }} end={{ x: 0.15, y: 1 }} style={{ flex: 1 }}>
      <StatusBar style="light" />
      {title != null ? (
        <View style={{ paddingTop: insets.top + space.xs, paddingHorizontal: space.sm, paddingBottom: space.xs, flexDirection: 'row', alignItems: 'center' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={close ? 'Cerrar' : 'Volver'} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: night.sunk, alignItems: 'center', justifyContent: 'center' }}><Icon name={close ? 'close' : 'chevron-back'} size={22} color="ink" /></View>
          </Pressable>
          {head ?? <Txt kind="heading" accessibilityRole="header" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>{title}</Txt>}
          <View style={{ width: 48, alignItems: 'center' }}>{right}</View>
        </View>
      ) : null}
      {children}
    </LinearGradient>
  );
}

export const YesMark = ({ width = 50 }: { width?: number }) => <Image source={require('../../assets/yes-blanco.png')} contentFit="contain" style={{ width, height: width * 0.84 }} accessibilityLabel="Yes!" />;

/** Encabezado de cada pestaña: Yes!, la sección en verde y un dato a la derecha. */
export function Brand({ section, right }: { section: string; right?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <YesMark />
      <View style={{ backgroundColor: night.main, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 5 }}><Txt kind="small" color="#fff" accessibilityRole="header" style={{ fontWeight: '800', letterSpacing: 0.6 }}>{section.toUpperCase()}</Txt></View>
      {right ? <Txt kind="small" color="muted" num style={{ flex: 1, textAlign: 'right', fontWeight: '600' }}>{right}</Txt> : null}
    </View>
  );
}
