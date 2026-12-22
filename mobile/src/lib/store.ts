import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** La llave de la sesión va al llavero del teléfono. En web solo existe la demo: vive en memoria. */
const TOKEN = 'hrbot.session';
let webToken: string | null = null;

export const token = {
  async get() {
    return Platform.OS === 'web' ? webToken : SecureStore.getItemAsync(TOKEN);
  },
  async set(value: string) {
    if (Platform.OS === 'web') webToken = value;
    else await SecureStore.setItemAsync(TOKEN, value, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  },
  async clear() {
    if (Platform.OS === 'web') webToken = null;
    else await SecureStore.deleteItemAsync(TOKEN);
  },
};

/** Salidas hechas sin señal: HRBOT todavía cree que este teléfono sigue adentro. Se le avisa apenas se pueda. */
const LEAVING = 'hrbot.salidas';
export const leaving = {
  async get(): Promise<string[]> {
    if (Platform.OS === 'web') return [];
    const raw = await SecureStore.getItemAsync(LEAVING);
    return raw ? raw.split(',') : [];
  },
  async set(tokens: string[]) {
    if (Platform.OS === 'web') return;
    if (tokens.length) await SecureStore.setItemAsync(LEAVING, tokens.slice(-10).join(','), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    else await SecureStore.deleteItemAsync(LEAVING);
  },
};

export async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
export const writeJson = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));

/** Lo que se guarda para mostrar sin señal. Se borra al salir. */
export const CACHE = 'cache:';
export async function clearCache() {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(CACHE));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}
