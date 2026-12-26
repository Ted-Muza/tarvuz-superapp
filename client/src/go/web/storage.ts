import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * The website keeps its small settings in localStorage, read synchronously while a screen draws. The phone has the same
 * thing here: everything is read from the disk once, before the first screen (hydrateStorage), and kept in memory, so the
 * screens ported from the website read it the same way, without waiting. Writes go to memory at once and to the disk in
 * the background. The session tokens (the client's and, in Tarvuz Pro, the courier's) live in the phone's secure keystore instead.
 */
const PREFIX = 'web.';
const SECURE = new Set(Platform.OS === 'web' ? [] : ['delivery_mini_app_token', 'tarvuz_pro_courier_token']);
const mem = new Map<string, string>();
let hydrating: Promise<void> | null = null;

/** Reads the disk once, however many callers ask (the first screen, and a background service started without screens). */
export function hydrateStorage(): Promise<void> {
  return (hydrating ??= readDisk());
}

async function readDisk(): Promise<void> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    const pairs = await AsyncStorage.multiGet(keys);
    for (const [k, v] of pairs) if (v != null) mem.set(k.slice(PREFIX.length), v);
  } catch {
    // an unreadable disk starts the app as on a first visit
  }
  for (const key of SECURE) {
    try {
      const v = await SecureStore.getItemAsync(key.replace(/[^A-Za-z0-9._-]/g, '_'));
      if (v) mem.set(key, v);
    } catch {
      // no keystore: signed out
    }
  }
}

export const storage = {
  getItem(key: string): string | null {
    return mem.has(key) ? mem.get(key)! : null;
  },
  setItem(key: string, value: string) {
    mem.set(key, String(value));
    if (SECURE.has(key)) SecureStore.setItemAsync(key, String(value)).catch(() => {});
    else AsyncStorage.setItem(PREFIX + key, String(value)).catch(() => {});
  },
  removeItem(key: string) {
    mem.delete(key);
    if (SECURE.has(key)) SecureStore.deleteItemAsync(key).catch(() => {});
    else AsyncStorage.removeItem(PREFIX + key).catch(() => {});
  },
};
