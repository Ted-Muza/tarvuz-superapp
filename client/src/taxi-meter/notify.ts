import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { TAXI_CORE_URL } from '@/config';
import { ringCancelled } from '@/kuryer/notify';
import { offerCard, showOffer } from '@/offer-alert';

/**
 * A new taxi order must be heard: the phone rings and shows a banner even when Tarvuz Pro is in the background or the
 * screen is off. These are local notifications raised by the app itself (no push service is involved).
 */
const CHANNEL = 'taxi-orders';
const LAST = 'taxiDriver.notified.v1';

// Shown and played also while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let channelReady = false;
async function channel() {
  if (channelReady || Platform.OS !== 'android') return;
  channelReady = true;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Taksi buyurtmalari / Заказы такси',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    enableVibrate: true,
    vibrationPattern: [0, 600, 300, 600, 300, 600],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  }).catch(() => undefined);
}

/** Asks for the permission to show notifications (Android 13+ asks the driver once). */
export async function askNotify(): Promise<void> {
  try {
    await channel();
    const p = await Notifications.getPermissionsAsync();
    if (!p.granted) await Notifications.requestPermissionsAsync();
  } catch {
    /* the app works without notifications, only silently */
  }
}

/** A taxi order as the card over other apps shows it (offer-alert.ts). `leftS`: seconds left to answer. */
export type TaxiOffer = { id: number; title: string; sum: string; place: string; leftS: number | null | undefined; token: string | null; card: boolean };

/** Rings once for an order: the open screen and the background task may both notice the same order. */
export async function notifyOrder(o: TaxiOffer): Promise<void> {
  try {
    if (offerCard)
      return showOffer({
        id: `taxi:${o.id}`, title: o.title, sum: o.sum, place: o.place,
        expiresAt: Date.now() + Math.max(1, o.leftS ?? 15) * 1000,
        insist: true, card: o.card,
        acceptUrl: `tarvuzpro://pro/taxi?accept=${o.id}`, openUrl: 'tarvuzpro://pro/taxi',
        declineUrl: `${TAXI_CORE_URL}/api/v1/orders/${o.id}/refuse`, declineBody: JSON.stringify({ reason: 'Отказ водителя' }), token: o.token,
      });
    if ((await AsyncStorage.getItem(LAST)) === String(o.id)) return;
    await AsyncStorage.setItem(LAST, String(o.id));
    await channel();
    await Notifications.scheduleNotificationAsync({
      content: { title: o.title, body: [o.place, o.sum].filter(Boolean).join(' · '), sound: 'default', priority: Notifications.AndroidNotificationPriority.MAX, data: { orderId: o.id } },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
    });
  } catch {
    /* no permission: the screen still shows the order */
  }
}

// ---- the order he holds: its disappearance is said, unless it was his own doing

const HELD = 'taxiDriver.held.v1';
let held: number | null | undefined; // undefined: not read from the disk yet
const own = new Set<number>();

/** Called with every answer of the server. true: the order he held was cancelled or taken away just now. */
export async function watchHeld(order: { id: number; state: string } | null | undefined): Promise<boolean> {
  if (held === undefined) held = Number(await AsyncStorage.getItem(HELD).catch(() => null)) || null;
  if (order && order.id === held) return false;
  const now = order && order.state !== 'offered' ? order.id : null;
  if (now === held) return false;
  const lost = held !== null && !own.has(held);
  held = now;
  await AsyncStorage.setItem(HELD, String(now ?? '')).catch(() => undefined);
  return lost;
}

/** He has finished, refused or closed it himself: nothing is said when it is gone. */
export function releaseHeld(orderId: number): void {
  own.add(orderId);
}

/** Two falling notes, once. */
export async function notifyLost(title: string, body: string): Promise<void> {
  await ringCancelled(title, body, {}).catch(() => undefined);
}
