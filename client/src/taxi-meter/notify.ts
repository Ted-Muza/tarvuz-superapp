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
        id: `taxi:${o.id}`, sound: 'taxi', title: o.title, sum: o.sum, place: o.place,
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

// ---- the orders he holds (the current one and the next): one that disappears is said, unless it was his own doing

const HELD = 'taxiDriver.held.v2';
let held: number[] | undefined; // undefined: not read from the disk yet
const own = new Set<number>();
type Holding = { order?: { id: number; state: string } | null; next?: { id: number; state: string } | null };

/** He has pressed "take": the order that becomes his is not one the dispatcher has given. */
const took = new Set<number>();
export function tookOrder(orderId: number): () => void {
  took.add(orderId);
  return () => took.delete(orderId);
}

/** Signed out: the next driver on this phone starts with nothing. */
export async function clearHeld(): Promise<void> {
  held = undefined;
  own.clear();
  took.clear();
  await AsyncStorage.removeItem(HELD).catch(() => undefined);
}

/** Called with every answer of the server. gone: the orders he held a moment ago and does not hold now; given: one the dispatcher has put on him. */
export async function watchHeld(me: Holding): Promise<{ gone: number[]; given: number | null }> {
  if (!held) {
    const raw = await AsyncStorage.getItem(HELD).catch(() => null);
    // the first look on this phone, or after another driver: what he holds is only remembered
    if (!raw) {
      held = [me.order, me.next].flatMap((o) => (o && o.state !== 'offered' ? [o.id] : []));
      await AsyncStorage.setItem(HELD, JSON.stringify(held)).catch(() => undefined);
      return { gone: [], given: null };
    }
    held = JSON.parse(raw) as number[];
  }
  const before = held;
  // an answer asked a moment before he took the order still calls it "offered": it is his all the same
  const now = [me.order, me.next].flatMap((o) => (o && (o.state !== 'offered' || before.includes(o.id)) ? [o.id] : []));
  if (now.join() === before.join()) return { gone: [], given: null };
  held = now;
  await AsyncStorage.setItem(HELD, JSON.stringify(now)).catch(() => undefined);
  const fresh = [me.order, me.next].find((o) => o?.state === 'assigned' && !before.includes(o.id) && !took.has(o.id));
  return { gone: before.filter((id) => !now.includes(id) && !own.has(id)), given: fresh?.id ?? null };
}

/** He is finishing, refusing or closing it himself. Gives back the way to take it back when the server has not agreed. */
export function releaseHeld(orderId: number): () => void {
  own.add(orderId);
  return () => own.delete(orderId);
}

/** What to say about an order that is gone; null: it was finished (the operator can close a trip too). `past`: his last orders. */
export function goneWords(id: number, past: { id: number; state: string }[] | null, ru: boolean): [string, string] | null {
  // no answer about it: only what is certain
  if (!past) return [ru ? 'Заказа больше нет' : 'Buyurtma endi yo‘q', ru ? 'Уточните у диспетчера' : 'Dispetcherdan so‘rang'];
  const state = past.find((x) => x.id === id)?.state;
  if (state === 'done' || state === 'no_show') return null;
  return state === 'cancelled'
    ? [ru ? 'Заказ отменён' : 'Buyurtma bekor qilindi', ru ? 'К этому клиенту ехать не нужно' : 'Bu mijozga borish shart emas']
    : [ru ? 'Заказ снят с вас' : 'Buyurtma sizdan olindi', ru ? 'Его передал диспетчер' : 'Uni dispetcher boshqaga berdi'];
}

/** Two falling notes, once. */
export async function notifyLost(title: string, body: string): Promise<void> {
  await ringCancelled(title, body, {}).catch(() => undefined);
}
