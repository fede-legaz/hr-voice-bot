import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { DEMO, api } from './api';
import { targetFor, type Target } from './links';
import type { FullPerson } from './types';
import { touch } from './useData';

const available = Platform.OS !== 'web' && !DEMO;

if (available) {
  Notifications.setNotificationHandler({
    handleNotification: async ({ request }) => {
      // Uno que ya había llegado y se puso al día (HRBOT ya llamó): cambia en la lista, sin cartel ni sonido.
      const fresh = !request.content.data?.update;
      return { shouldPlaySound: fresh, shouldSetBadge: false, shouldShowBanner: fresh, shouldShowList: true };
    },
  });
  void setUpButtons().catch((error) => console.warn('[avisos]', error));
}

/** Los botones que aparecen al mantener apretado un aviso. El servidor elige el grupo por su nombre (mobile-api/push.js).
 *  En el iPhone los reemplaza la pieza que dibuja el aviso (targets/abierto), que los resuelve sin abrir la app.
 *  Estos quedan para donde esa pieza no está, como el reloj: por eso abren la app. */
async function setUpButtons() {
  const button = (identifier: string, buttonTitle: string) => ({ identifier, buttonTitle, options: { opensAppToForeground: true } });
  const cv = button('cv', 'Ver el CV');
  const call = [button('llamar', 'Que llame HRBOT'), button('programar', 'Programar la llamada')];
  const groups = { cv_llamar: [...call, cv], cv: [cv], llamar: call, mensaje: [button('responder', 'Responder'), ...call] };
  // De a uno: dos a la vez se pisan y queda registrado uno solo.
  for (const [name, buttons] of Object.entries(groups)) await Notifications.setNotificationCategoryAsync(name, buttons);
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

/** iPhone no deja abrir el teléfono ni el navegador hasta que la app está adelante. */
const inFront = () => new Promise<void>((resolve) => {
  if (AppState.currentState === 'active') return resolve();
  const sub = AppState.addEventListener('change', (state) => {
    if (state !== 'active') return;
    sub.remove();
    resolve();
  });
});

/** Ver el CV, además de abrir la ficha. Si algo falla, queda la ficha, que tiene el mismo botón. */
async function openCv(target: Target) {
  if (typeof target !== 'object' || !('id' in target.params)) return;
  // La dirección del CV vence: se pide en el momento.
  const url = (await api<{ person: FullPerson }>(`/app/people/${encodeURIComponent(target.params.id)}`)).person.cv_url;
  if (!url) return;
  await inFront();
  await Linking.openURL(url);
}

/** Al abrir la app desde un aviso, el mismo toque puede llegar por los dos caminos de abajo. */
let handled = '';

/** Tocar un aviso abre su pantalla, también si la app estaba cerrada. */
export function usePushTaps(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !available) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const data = response?.notification.request.content.data;
      const target = targetFor(data, response?.actionIdentifier);
      if (!response || !target) return;
      Notifications.clearLastNotificationResponse();
      const key = `${response.notification.request.identifier} ${response.actionIdentifier}`;
      if (key === handled) return;
      handled = key;
      router.push(target);
      // Al tocarlo, iPhone lo saca de la lista: que HRBOT no lo actualice acá, porque volvería a aparecer.
      if (data?.kind === 'applications') void api('/app/push/opened', { body: { person_id: data.person_id } }).catch(() => {});
      if (response.actionIdentifier === 'cv') void openCv(target).catch((error) => console.warn('[avisos]', error));
    };
    open(Notifications.getLastNotificationResponse());
    const taps = Notifications.addNotificationResponseReceivedListener(open);
    // Con la app abierta, lo que llega también refresca lo que se está mirando.
    const arrivals = Notifications.addNotificationReceivedListener(touch);
    return () => { taps.remove(); arrivals.remove(); };
  }, [enabled]);
}
