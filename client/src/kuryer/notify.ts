import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * What makes the courier's phone ring, and that it rings once.
 *
 * Two things tell the phone about an order. A push from the Tarvuz Go server (Firebase) reaches the phone even when the
 * app has been closed by the system. The shift's own background service (kuryer/location.ts) asks the server every couple
 * of seconds and needs no push at all. Where both work, the push rings and the service keeps quiet; where the push does
 * not come within a few seconds — no Google services on the phone, a token that went stale — the service rings itself.
 */

/** The server names the channel of each push (fcm.service.ts): 'urgent' — an offer, a cancelled or changed order; 'orders' — the rest. */
export const URGENT = 'urgent';
export const ORDERS = 'orders';
const OFFER_SOUND = 'offer_alert_long.wav';
/** The channel the test builds of December rang on; removed, its job is URGENT's now. */
const OLD_CHANNEL = 'courier-offers';

const RUNG = 'kuryer.rungOffers.v1';
const PUSH = 'kuryer.push.v1';
/** A push may have reached the phone this long before the app first saw the offer itself. */
export const PUSH_LEAD_MS = 10_000;
/** How long the service waits for the push before it rings itself. */
export const PUSH_WAIT_MS = 5000;
/** A push about an order (cancelled, changed, given by the dispatcher) seen this recently covers what the service has just noticed. */
export const ORDER_PUSH_MS = 60_000;

let channelsReady = false;

/** Both channels are loud. URGENT has the long ring: the server's pushes use it too, so an offer rings the same way either way. */
export async function channels(): Promise<void> {
  if (channelsReady || Platform.OS !== 'android') return;
  channelsReady = true;
  try {
    await Notifications.setNotificationChannelAsync(URGENT, {
      name: 'Yangi buyurtmalar / Новые заказы',
      importance: Notifications.AndroidImportance.MAX,
      sound: OFFER_SOUND,
      enableVibrate: true,
      vibrationPattern: [0, 400, 200, 400, 200, 400],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      lightColor: '#0a4f3c',
    });
    await Notifications.setNotificationChannelAsync(ORDERS, {
      name: 'Buyurtmalar / Заказы',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      enableVibrate: true,
      vibrationPattern: [0, 400, 200, 400],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      lightColor: '#0a4f3c',
    });
    await Notifications.deleteNotificationChannelAsync(OLD_CHANNEL).catch(() => undefined);
  } catch {
    channelsReady = false; // tried again with the next notification
  }
}

/** A loud courier notification with the long ring. `after`: seconds to wait before it (the ring test of the profile). */
export async function ring(title: string, body: string, data: Record<string, string>, after = 0): Promise<void> {
  await channels();
  const channel = Platform.OS === 'android' ? { channelId: URGENT } : null;
  await Notifications.scheduleNotificationAsync({
    content: { title, body, sound: OFFER_SOUND, priority: Notifications.AndroidNotificationPriority.MAX, data: { type: 'courier', ...data } },
    trigger: after > 0 ? { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: after, ...channel } : channel,
  });
}

/** A courier notification with the ordinary sound: something to know, nothing to answer within seconds. */
export async function note(title: string, body: string): Promise<void> {
  await channels();
  await Notifications.scheduleNotificationAsync({
    content: { title, body, sound: 'default', data: { type: 'courier' } },
    trigger: Platform.OS === 'android' ? { channelId: ORDERS } : null,
  });
}

// ---- whether a push is set up for this courier on this phone

let pushToken: string | null | undefined; // undefined: not read from the disk yet

/** The push address the Tarvuz Go server has for this courier on this phone; null — none (the service rings by itself). */
export async function pushAddress(): Promise<string | null> {
  if (pushToken === undefined) pushToken = (await AsyncStorage.getItem(PUSH).catch(() => null)) || null;
  return pushToken;
}

export async function setPushAddress(token: string | null): Promise<void> {
  pushToken = token;
  await (token ? AsyncStorage.setItem(PUSH, token) : AsyncStorage.removeItem(PUSH)).catch(() => undefined);
}

// ---- what the pushes have already told the courier

/** When a push of each kind was last seen on this phone (ms). */
const pushed = { offer: 0, order: 0 };

/**
 * A push seen: on the screen (the app was open), tapped, or still lying in the notification shade. The server's titles
 * (notification.service.ts): an offer starts with the scooter, the rest are called "Tarvuz".
 */
export function notePush(title: string | null | undefined, at = Date.now()): void {
  if (!title) return;
  if (title.startsWith('🛵')) pushed.offer = Math.max(pushed.offer, at);
  else if (title.trim() === 'Tarvuz') pushed.order = Math.max(pushed.order, at);
}

/** A tapped push carries no title any more, only where it leads: it stands for both kinds. */
export function notePushTapped(at = Date.now()): void {
  pushed.offer = Math.max(pushed.offer, at);
  pushed.order = Math.max(pushed.order, at);
}

/** A push the system drew while the app slept leaves its trace only in the notification shade. */
async function lookInShade(): Promise<void> {
  try {
    for (const n of await Notifications.getPresentedNotificationsAsync()) {
      const content = n.request.content;
      if ((content.data as { type?: string } | null | undefined)?.type === 'courier') continue; // our own ring
      // the time comes in milliseconds on Android and in seconds on an iPhone
      notePush(content.title, n.date > 1e11 ? n.date : n.date * 1000);
    }
  } catch {
    /* cannot look: the wait below decides */
  }
}

async function rungOffers(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(RUNG);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

/** The offer has been rung for (by a push or by the phone itself): the last 30 are remembered. */
async function markRung(offerId: string, rung: string[]): Promise<void> {
  await AsyncStorage.setItem(RUNG, JSON.stringify([...rung, offerId].slice(-30))).catch(() => undefined);
}

/**
 * Rings once for an offer, at once: the open screen and the background service may both notice the same one, and an
 * open order stays in the list for a long time.
 */
export async function ringOnce(offerId: string, title: string, body: string): Promise<void> {
  try {
    const rung = await rungOffers();
    if (rung.includes(offerId)) return;
    await markRung(offerId, rung);
    await ring(title, body, { offerId });
  } catch {
    /* notifications refused: the screen still shows the offer */
  }
}

const firstSeen = new Map<string, number>();

/**
 * The app has noticed an offer (the shift screen, or the background service — it calls this with every look, every 2 s).
 * Without a push on this phone it rings at once. With one, the push is given PUSH_WAIT_MS to ring; if none has come by
 * then, the phone rings itself. Either way the offer rings once.
 */
export async function offerNoticed(offerId: string, title: string, body: string, now = Date.now()): Promise<void> {
  const rung = await rungOffers();
  if (rung.includes(offerId)) return;
  if (!(await pushAddress())) return ringOnce(offerId, title, body);

  let first = firstSeen.get(offerId);
  if (first === undefined) {
    first = now;
    if (firstSeen.size > 50) firstSeen.clear();
    firstSeen.set(offerId, first);
  }
  await lookInShade();
  if (pushed.offer >= first - PUSH_LEAD_MS) {
    await markRung(offerId, rung); // the push rang for it
    return;
  }
  if (now - first >= PUSH_WAIT_MS) await ringOnce(offerId, title, body);
}

/**
 * The service has noticed something about an order that the server also sends a push about (given by the dispatcher,
 * cancelled, taken away). With a push on this phone that has just told the courier, nothing more; otherwise the phone rings.
 */
export async function orderNoticed(title: string, body: string, data: Record<string, string>, now = Date.now()): Promise<void> {
  if (await pushAddress()) {
    await lookInShade();
    if (pushed.order >= now - ORDER_PUSH_MS) return;
  }
  await ring(title, body, data).catch(() => undefined);
}
