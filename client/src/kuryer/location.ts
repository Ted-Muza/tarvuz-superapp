import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';
import { hydrateStorage } from '@/go/web/storage';
import { hubHas, hubStart, hubStop, oneAtATime, onFixes } from '@/location-hub';
import { api, ApiError, getToken } from './api';

/**
 * Where the courier is, while he is on shift — also with the screen off (the app's one location service keeps a visible
 * notification, see location-hub.ts). The Tarvuz Go server uses it for dispatch, the admin live map and the client's tracking.
 *
 * In Tarvuz Pro the same service also looks for new offers whenever the shift screen is not in front: the phone rings for
 * an order when the courier has the taxi section, a navigator or another app open, or the screen is off. (The separate
 * courier app gets this through a push service; Tarvuz Pro asks the server itself, so it needs none.)
 */
export const OFFER_CHANNEL = 'courier-offers';
const RUNG = 'kuryer.rungOffers.v1';
const WATCH = 'kuryer.deliveries.v1';
const OFFER_SOUND = 'offer_alert_long.wav';

let lastSent = 0;
let lastOffers = 0;
let lastShiftCheck = 0;
let lastDeliveries = 0;
let channelReady = false;
let shiftScreen = false;

/** The shift screen asks for offers itself while it is in front; the background service leaves them to it then. */
export function setShiftScreen(inFront: boolean): void {
  shiftScreen = inFront;
}

/** The loud channel of courier offers: a long ring, vibration, shown on the lock screen. */
export async function offerChannel(): Promise<void> {
  if (channelReady || Platform.OS !== 'android') return;
  channelReady = true;
  await Notifications.setNotificationChannelAsync(OFFER_CHANNEL, {
    name: 'Kuryer buyurtmalari / Заказы курьера',
    importance: Notifications.AndroidImportance.MAX,
    sound: OFFER_SOUND,
    enableVibrate: true,
    vibrationPattern: [0, 400, 200, 400, 200, 400],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    lightColor: '#0a4f3c',
  }).catch(() => undefined);
}

/** A loud courier notification. `after`: seconds to wait before it (the ring test of the profile). */
export async function ring(title: string, body: string, data: Record<string, string>, after = 0): Promise<void> {
  await offerChannel();
  const channel = Platform.OS === 'android' ? { channelId: OFFER_CHANNEL } : null;
  await Notifications.scheduleNotificationAsync({
    content: { title, body, sound: OFFER_SOUND, priority: Notifications.AndroidNotificationPriority.MAX, data: { type: 'courier', ...data } },
    trigger: after > 0 ? { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: after, ...channel } : channel,
  });
}

/**
 * Rings once for an offer: the open screen and the background service may both notice the same one, and an open order
 * stays in the list for a long time. The last 30 offers rung for are remembered.
 */
export async function ringOnce(offerId: string, title: string, body: string): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(RUNG);
    const rung: string[] = raw ? JSON.parse(raw) : [];
    if (rung.includes(offerId)) return;
    await AsyncStorage.setItem(RUNG, JSON.stringify([...rung, offerId].slice(-30)));
    await ring(title, body, { offerId });
  } catch {
    /* notifications refused: the screen still shows the offer */
  }
}

type OfferLite = { id: string; pool?: boolean; delivery?: { order?: { total?: string; branch?: { partner?: { name?: string } } } } };

type Watched = Record<string, { status: string; name: string; rung?: boolean }>;

/**
 * The courier's open deliveries, looked at every 15 seconds: the phone rings when the dispatcher has given him an order
 * (it waits for "accept") and when an order he was carrying is cancelled or taken from him — he must not drive to the
 * restaurant for nothing. The separate courier app is told this by a push; here the service finds it out itself.
 */
async function watchDeliveries(): Promise<void> {
  const list = await api.get<{ order: { id: string; status: string; partner?: { name?: string } } }[]>('/couriers/me/deliveries');
  const raw = await AsyncStorage.getItem(WATCH);
  const before: Watched | null = raw ? JSON.parse(raw) : null;
  const open: Watched = {};
  for (const d of list) open[d.order.id] = { status: d.order.status, name: d.order.partner?.name ?? '', rung: before?.[d.order.id]?.rung };
  const rings: [string, string, Record<string, string>][] = [];
  if (before) {
    for (const [id, d] of Object.entries(open)) {
      // seen waiting for "accept" twice in a row: an offer the courier took himself passes this state in a moment
      if (d.status === 'ASSIGNED' && before[id]?.status === 'ASSIGNED' && !d.rung) {
        d.rung = true;
        rings.push(['Sizga buyurtma biriktirildi · Вам назначен заказ', d.name, { orderId: id }]);
      }
    }
    for (const [id, d] of Object.entries(before)) {
      if (open[id]) continue;
      // gone from the list: delivered by the courier himself (silence), cancelled, or given to another courier
      let status: string;
      try {
        status = (await api.get<{ status: string }>(`/orders/${id}`)).status;
      } catch (e) {
        if (!(e instanceof ApiError) || (e.status !== 403 && e.status !== 404)) {
          open[id] = d; // no answer: look again next time
          continue;
        }
        status = 'TAKEN';
      }
      if (status === 'CANCELLED') rings.push(['Buyurtma bekor qilindi · Заказ отменён', d.name, { orderId: id }]);
      else if (status !== 'DELIVERED') rings.push(['Buyurtma sizdan olindi · Заказ снят с вас', d.name, {}]);
    }
  }
  await AsyncStorage.setItem(WATCH, JSON.stringify(open));
  for (const [title, body, data] of rings) await ring(title, body, data).catch(() => undefined);
}

const sendPoint = oneAtATime();
const askOffers = oneAtATime();
const askShift = oneAtATime();
const askDeliveries = oneAtATime();

// Registered at the top level of a module that is loaded on start (imported from app/_layout.tsx).
// The fix never waits for the server: each request is started and left to finish by itself (see oneAtATime).
onFixes('courier', async (locations) => {
  // a service the phone restarted by itself runs without the screens: read the session from the disk first
  await hydrateStorage();
  if (!getToken()) {
    // signed out: nobody's shift
    await hubStop('courier');
    return;
  }
  const last = locations[locations.length - 1];
  const now = Date.now();
  // live map: a fresh point every second (the server stores the latest one)
  if (now - lastSent >= 1000) {
    lastSent = now;
    const { latitude, longitude, accuracy } = last.coords;
    sendPoint(now, () => api.post('/couriers/me/location', { latitude, longitude, ...(accuracy != null ? { accuracy } : {}) }));
  }
  // the shift screen is not in front: ask for offers here, as often as the screen does, and ring for a new one
  if (!(shiftScreen && AppState.currentState === 'active') && now - lastOffers >= 2000) {
    lastOffers = now;
    askOffers(now, async () => {
      const offers = await api.get<OfferLite[]>('/couriers/me/offers');
      // a personal offer comes before an open one, as on the shift screen
      const offer = [...offers].sort((a, b) => Number(!!a.pool) - Number(!!b.pool))[0];
      if (!offer) return;
      const order = offer.delivery?.order;
      await ringOnce(offer.id, 'Yangi buyurtma · Новый заказ', [order?.branch?.partner?.name, order?.total].filter(Boolean).join(' · '));
    });
  }
  if (now - lastDeliveries >= 15000) {
    lastDeliveries = now;
    askDeliveries(now, watchDeliveries);
  }
  // Off shift, no position is sent. The shift can end without this phone (the dispatcher ended it, the session ran out):
  // once a minute the service asks, and stops itself when the courier is not on shift any more.
  if (now - lastShiftCheck >= 60000) {
    lastShiftCheck = now;
    askShift(now, async () => {
      try {
        const me = await api.get<{ status?: string }>('/couriers/me');
        if (me?.status !== 'ONLINE' && me?.status !== 'BUSY') await hubStop('courier');
      } catch (e) {
        // no network is not a reason to stop; a session that ran out is
        if (e instanceof ApiError && e.status === 401) await hubStop('courier');
      }
    });
  }
});

/**
 * Location "while the app is in use" is enough in Tarvuz Pro: the shift starts with the app open, and the service with its
 * notification keeps the points coming with the screen off. Call only after the courier has read the disclosure.
 */
export async function requestLocationPermissions(): Promise<boolean> {
  return (await Location.requestForegroundPermissionsAsync()).granted;
}

export async function hasLocationPermission(): Promise<boolean> {
  return (await Location.getForegroundPermissionsAsync()).granted;
}

export async function startLocationUpdates(notificationTitle: string, notificationBody: string): Promise<void> {
  await offerChannel();
  lastShiftCheck = Date.now(); // the screen has just seen the courier on shift
  // a new shift starts with a clean list of deliveries to watch
  if (!(await hubHas('courier'))) await AsyncStorage.removeItem(WATCH).catch(() => undefined);
  await hubStart('courier', { title: notificationTitle, body: notificationBody, everyMs: 1000, best: true, deferMs: 0 });
  // one point right away, so dispatch sees him at once
  const now = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
  if (now) {
    lastSent = Date.now();
    await api.post('/couriers/me/location', { latitude: now.coords.latitude, longitude: now.coords.longitude }).catch(() => {});
  }
}

export async function stopLocationUpdates(): Promise<void> {
  await hubStop('courier');
}
