import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { DEMO, api } from './api';
import { targetFor } from './links';
import { touch } from './useData';

const available = Platform.OS !== 'web' && !DEMO;

if (available) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
}

/** 'failed': hay permiso pero este teléfono no quedó anotado en HRBOT. */
export type PushState = 'on' | 'ask' | 'blocked' | 'unavailable' | 'failed';
let registered = false;
let registering: Promise<PushState> | null = null;
/** Cambió la persona o la sesión: hay que anotarlo de nuevo. */
export const resetPush = () => void (registered = false);

async function permission(): Promise<PushState> {
  if (DEMO) return 'on';
  if (!available || !Device.isDevice) return 'unavailable';
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'on' : p.canAskAgain ? 'ask' : 'blocked';
}

/** Deja este teléfono anotado para recibir avisos. `ask`: mostrar el cartel del sistema. */
export async function registerPush(ask: boolean): Promise<PushState> {
  const state = await permission();
  if (DEMO || state === 'unavailable' || state === 'blocked' || (state === 'ask' && !ask)) return state;
  if (state === 'ask' && !(await Notifications.requestPermissionsAsync()).granted) return permission();
  if (registered) return 'on';
  registering ??= register().finally(() => void (registering = null));
  return registering;
}

async function register(): Promise<PushState> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return 'unavailable';
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api('/app/push', { body: { token: data } });
    registered = true;
    return 'on';
  } catch (error) {
    console.warn('[avisos]', error);
    return 'failed';
  }
}

/** Al salir, este teléfono deja de recibir aunque HRBOT no se haya enterado. */
export async function unregisterPush() {
  registered = false;
  if (available && Device.isDevice) await Notifications.unregisterForNotificationsAsync().catch(() => {});
}

/** La app arrancó porque se tocó un aviso: se va directo a eso. */
export const openedFromPush = () => available && !!Notifications.getLastNotificationResponse();

/** Tocar un aviso abre su pantalla, también si la app estaba cerrada. */
export function usePushTaps(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !available) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const target = targetFor(response?.notification.request.content.data);
      if (!target) return;
      Notifications.clearLastNotificationResponse();
      router.push(target);
    };
    open(Notifications.getLastNotificationResponse());
    const taps = Notifications.addNotificationResponseReceivedListener(open);
    // Con la app abierta, lo que llega también refresca lo que se está mirando.
    const arrivals = Notifications.addNotificationReceivedListener(touch);
    return () => { taps.remove(); arrivals.remove(); };
  }, [enabled]);
}
