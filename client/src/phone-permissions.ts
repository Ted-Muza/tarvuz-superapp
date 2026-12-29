import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { phone } from '@/offer-alert';

/**
 * What the phone must allow for orders to come with the screen off. Location, notifications and "work in the background" are
 * the system's own questions, asked one after another. "Over other apps" and Xiaomi's switches have no question in Android:
 * they are on one screen of ours (app/pro/phone.tsx), with what is on, what is off and a check. It opens by itself once.
 */
const ASKED = 'pro.permissionsAsked.v2';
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

let running = false;

/** The switches the phone has no question for. */
export const overMissing = () => {
  const p = phone?.status();
  return !!p && (!p.overlay || !p.fullScreen || p.popup === false || p.lock === false);
};

/** Once, with the first look at the work screen. */
export async function askPhone(): Promise<void> {
  if (Platform.OS === 'web' || running) return;
  running = true;
  try {
    const place = await Location.getForegroundPermissionsAsync().catch(() => null);
    if (place && !place.granted && place.canAskAgain) await Location.requestForegroundPermissionsAsync().catch(() => undefined);
    const bell = await Notifications.getPermissionsAsync().catch(() => null);
    if (bell && !bell.granted && bell.canAskAgain) await Notifications.requestPermissionsAsync().catch(() => undefined);
    if (!phone || (await AsyncStorage.getItem(ASKED))) return;
    await AsyncStorage.setItem(ASKED, '1');
    if (!phone.status().battery && phone.askBattery()) await back();
    if (overMissing()) router.push('/pro/phone');
  } catch {
    /* the app works with what it has */
  } finally {
    running = false;
  }
}

/** What an order cannot do without: looked at when the app comes to the front. null: all is allowed. */
export function usePhoneLacks(): 'bell' | 'place' | 'over' | null {
  const [lacks, setLacks] = useState<'bell' | 'place' | 'over' | null>(null);
  const look = useCallback(async () => {
    if (Platform.OS === 'web' || running) return;
    const bell = await Notifications.getPermissionsAsync().catch(() => null);
    const place = await Location.getForegroundPermissionsAsync().catch(() => null);
    setLacks(bell && !bell.granted ? 'bell' : place && !place.granted ? 'place' : overMissing() ? 'over' : null);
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

export const lackWords = (lacks: 'bell' | 'place' | 'over', L: (uz: string, ru: string) => string) =>
  lacks === 'bell'
    ? L('Telefon jiringlamaydi: bildirishnomalar o‘chiq. Yoqish uchun bosing', 'Телефон не зазвонит: уведомления выключены. Нажмите, чтобы включить')
    : lacks === 'place'
      ? L('Joylashuv o‘chiq: buyurtma kelmaydi. Yoqish uchun bosing', 'Место выключено: заказы не придут. Нажмите, чтобы включить')
      : L('Buyurtma boshqa ilovalar ustida chiqmaydi. Yoqish uchun bosing', 'Заказ не появится поверх других программ. Нажмите, чтобы включить');
