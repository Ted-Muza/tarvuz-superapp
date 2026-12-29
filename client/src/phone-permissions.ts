import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
import { phone } from '@/offer-alert';

/**
 * What the phone must allow for orders to come with the screen off, asked by the phone's own questions one after another —
 * no text to read. Location, notifications and "work in the background" are questions of the system. "Over other apps" is a
 * switch on a page of the settings: Android has no question for it, so the page is opened by itself after one line.
 * Each page is opened once; what was refused can be asked again from the profile.
 */
const ASKED = 'pro.permissionsAsked.v1';
type Say = (uz: string, ru: string) => string;

/** Comes back when the person has returned to the app from the page or the question that was opened. */
const back = () =>
  new Promise<void>((resolve) => {
    let left = AppState.currentState !== 'active';
    const end = () => {
      sub.remove();
      clearTimeout(never);
      clearTimeout(still);
      setTimeout(resolve, 400);
    };
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') left = true;
      else if (left) end();
    });
    const still = setTimeout(() => !left && end(), 2500); // nothing has opened
    const never = setTimeout(end, 120000);
  });

const line = (title: string, text: string, L: Say) =>
  new Promise<boolean>((resolve) =>
    Alert.alert(title, text, [
      { text: L('Keyin', 'Позже'), style: 'cancel', onPress: () => resolve(false) },
      { text: L('Yoqish', 'Включить'), onPress: () => resolve(true) },
    ], { cancelable: false }),
  );

let running = false;

/** `again`: from the profile, also what has been asked before. */
export async function askPhone(L: Say, again = false): Promise<void> {
  if (Platform.OS === 'web' || running) return;
  running = true;
  try {
    const asked: string[] = again ? [] : JSON.parse((await AsyncStorage.getItem(ASKED)) ?? '[]');
    const once = async (key: string, fn: () => Promise<unknown>) => {
      if (asked.includes(key)) return;
      asked.push(key);
      await AsyncStorage.setItem(ASKED, JSON.stringify(asked));
      await fn();
    };
    const place = await Location.getForegroundPermissionsAsync().catch(() => null);
    if (place && !place.granted && place.canAskAgain) await Location.requestForegroundPermissionsAsync().catch(() => undefined);
    else if (place && !place.granted && again) return void Linking.openSettings();
    const bell = await Notifications.getPermissionsAsync().catch(() => null);
    if (bell && !bell.granted && bell.canAskAgain) await Notifications.requestPermissionsAsync().catch(() => undefined);
    else if (bell && !bell.granted && again) return void Linking.openSettings();
    if (!phone) return;
    if (!phone.status().battery) await once('battery', async () => phone?.askBattery() && (await back()));
    if (!phone.status().overlay)
      await once('overlay', async () => {
        const yes = await line(L('Buyurtma boshqa ilovalar ustida', 'Заказ поверх других программ'), L('Ro‘yxatdan Tarvuz Pro ni toping va yoqing.', 'Найдите в списке Tarvuz Pro и включите.'), L);
        if (yes && phone?.openOverlay()) await back();
      });
    if (!phone.status().fullScreen) await once('fullScreen', async () => phone?.openFullScreen() && (await back()));
    if (phone.status().xiaomi)
      await once('xiaomi', async () => {
        const yes = await line(L('Xiaomi: yana ikki ruxsat', 'Xiaomi: ещё два разрешения'), L('«Qulf ekranida ko‘rsatish» va «Fonda oynalarni ochish»ni yoqing.', 'Включите «Экран блокировки» и «Всплывающие окна в фоне».'), L);
        if (yes && phone?.openXiaomi()) await back();
      });
  } catch {
    /* the app works with what it has */
  } finally {
    running = false;
  }
}

/** What an order cannot do without: looked at when the app comes to the front. null: all is allowed. */
export function usePhoneLacks(): 'bell' | 'place' | null {
  const [lacks, setLacks] = useState<'bell' | 'place' | null>(null);
  const look = useCallback(async () => {
    if (Platform.OS === 'web' || running) return;
    const bell = await Notifications.getPermissionsAsync().catch(() => null);
    const place = await Location.getForegroundPermissionsAsync().catch(() => null);
    setLacks(bell && !bell.granted ? 'bell' : place && !place.granted ? 'place' : null);
  }, []);
  useEffect(() => {
    void look();
    const sub = AppState.addEventListener('change', (s) => void (s === 'active' && look()));
    const timer = setInterval(() => void look(), 15000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [look]);
  return lacks;
}
