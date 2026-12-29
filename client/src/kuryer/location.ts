import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { AppState } from 'react-native';
import { hydrateStorage } from '@/go/web/storage';
import { hubHas, hubStart, hubStop, oneAtATime, onFixes } from '@/location-hub';
import { api, ApiError, getToken } from './api';
import { clockOffset, restoreClock } from './clock';
import { cardOf } from './alert';
import { inRussian, offerCard } from '@/offer-alert';
import { channels, firstWord, hushOffer, note, offerNoticed, orderNoticed, showGiven } from './notify';
import type { Offer } from './steps';
import { add, clear, fixTime, flush, forget, lastPoint, send, sift, Sift } from './track';

/**
 * The courier's shift in the background: his road, new offers, what happens to his orders.
 *
 * It runs on the app's one location service (location-hub.ts) — the one the taximeter runs on — with the screen off and
 * with any other app in front. On every fix:
 * - the road: the fix goes through the track (kuryer/track.ts), which keeps the points on the phone and sends them in
 *   batches, so the Tarvuz Go server gets the whole road for dispatch, the live map and the taximeter of a courier call;
 * - offers: whenever the shift screen is not in front, the service asks the server itself and the phone rings for a new one
 *   (kuryer/notify.ts: once, together with the server's push where there is one);
 * - his open deliveries: an order the dispatcher gave him, and one cancelled or taken away, ring too;
 * - the shift itself: when it has ended without this phone, the service stops.
 */
const WATCH = 'kuryer.deliveries.v1';

let lastOffers = 0;
let lastShiftCheck = 0;
let lastDeliveries = 0;
let lastMockNote = 0;
let shiftScreen = false;
const road: Sift = { kept: null, mocked: 0 };
/** Whether this run of the app has looked on the disk for the road it was keeping (a service the phone restarted). */
let roadResumed = false;
/** A point of the road older than this is not gone on from: the first fix starts the road anew. */
const RESUME_MS = 10 * 60_000;

/** The shift screen asks for offers itself while it is in front; the background service leaves them to it then. */
export function setShiftScreen(inFront: boolean): void {
  shiftScreen = inFront;
}

/** The offer the service has rung for, while it is still open. */
let ringing: string | null = null;
type Watched = Record<string, { status: string; name: string; rung?: boolean; /** first seen, ms */ at?: number }>;

/** An order the courier is taking himself on this phone: kept among the watched ones under this state until it is his. */
const TAKING = 'TAKING';
/** …and remembered here for a couple of minutes (the same run of the app answers the offer and watches the deliveries). */
const taking = new Map<string, number>();
const TAKING_MS = 2 * 60_000;

/**
 * The courier is answering "yes" to an offer on this phone. Call BEFORE the answer goes to the server: the order may appear
 * among his deliveries before the answer comes back, and the watcher must not ring "an order was given to you" for an
 * order he is taking himself. An offer he did not get after all (another courier was first) is forgotten without a word.
 */
export async function willTake(orderId: string, name = '', now = Date.now()): Promise<void> {
  taking.set(orderId, now);
  const raw = await AsyncStorage.getItem(WATCH);
  if (!raw) return; // nothing has been watched yet: the first look rings for nothing anyway
  const watched: Watched = JSON.parse(raw);
  if (watched[orderId]) return;
  watched[orderId] = { status: TAKING, name };
  await AsyncStorage.setItem(WATCH, JSON.stringify(watched));
}

/**
 * The courier's open deliveries, looked at every 5 seconds. The phone rings when an order he did not take himself is
 * among them — the dispatcher gave it to him, or passed him another courier's — and when an order he had is cancelled or
 * taken from him: he must not drive to the restaurant for nothing. Where the server's push has just said it, the phone
 * does not say it again.
 */
async function watchDeliveries(now: number): Promise<void> {
  const list = await api.get<{ order: { id: string; status: string; partner?: { name?: string } } }[]>('/couriers/me/deliveries');
  const raw = await AsyncStorage.getItem(WATCH);
  const before: Watched | null = raw ? JSON.parse(raw) : null;
  const open: Watched = {};
  for (const d of list) open[d.order.id] = { status: d.order.status, name: d.order.partner?.name ?? '', rung: before?.[d.order.id]?.rung, at: before?.[d.order.id]?.at ?? now };
  for (const [id, at] of taking) if (now - at > TAKING_MS || now < at) taking.delete(id);
  const rings: [string, string, Record<string, string>, 'gone'?][] = [];
  if (before) {
    for (const [id, d] of Object.entries(open)) {
      if (!before[id] && !taking.has(id)) {
        // not among his deliveries a moment ago, and not an offer he answered himself: the office put it on him
        d.rung = true;
        rings.push(['Sizga buyurtma biriktirildi · Вам назначен заказ', d.name, { orderId: id }]);
      } else if (d.status === 'ASSIGNED' && before[id]?.status === 'ASSIGNED' && !d.rung && now - (d.at ?? now) >= 12000) {
        // still waiting for his "accept" after a while (an offer he took himself passes this state in a moment)
        d.rung = true;
        rings.push(['Sizga buyurtma biriktirildi · Вам назначен заказ', d.name, { orderId: id }]);
      }
    }
    for (const [id, d] of Object.entries(before)) {
      if (open[id]) continue;
      // an offer he answered and did not get, or one whose answer is still on its way: not an order that was taken from him
      if (d.status === TAKING) {
        if (taking.has(id)) open[id] = d;
        continue;
      }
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
      if (status === 'CANCELLED') {
        if (firstWord(id, now)) rings.push(['Buyurtma bekor qilindi · Заказ отменён', d.name, { orderId: id }, 'gone']);
      } else if (status !== 'DELIVERED' && firstWord(id, now)) rings.push(['Buyurtma sizdan olindi · Заказ снят с вас', d.name, {}, 'gone']);
    }
  }
  await AsyncStorage.setItem(WATCH, JSON.stringify(open));
  const front = AppState.currentState === 'active';
  for (const [title, body, data, gone] of rings) {
    if (offerCard && !gone) {
      const id = data.orderId;
      showGiven(id, inRussian() ? 'Диспетчер дал вам заказ' : 'Dispetcher sizga buyurtma berdi', body, `tarvuzpro://pro/courier?order=${encodeURIComponent(id)}`, !front, now);
    } else await orderNoticed(title, body, data, now, gone);
  }
}

const sendRoad = oneAtATime(20000);
const askOffers = oneAtATime();
const askShift = oneAtATime();
const askDeliveries = oneAtATime();

// Registered at the top level of a module that is loaded on start (imported from app/_layout.tsx).
// The fix never waits for the server: each request is started and left to finish by itself (see oneAtATime).
onFixes('courier', async (locations) => {
  // a service the phone restarted by itself runs without the screens: read the session and the clock from the disk first
  await hydrateStorage();
  if (!getToken()) {
    // signed out: nobody's shift
    await hubStop('courier');
    return;
  }
  await restoreClock();
  const now = Date.now();

  // The phone restarted the service in the middle of a shift: the road goes on from its last point, so the first fix
  // after it is weighed like any other (a rough one must not be taken for a move of a kilometre).
  if (!roadResumed) {
    roadResumed = true;
    if (!road.kept) {
      const last = await lastPoint().catch(() => null);
      if (last && Math.abs(now + clockOffset() - last.at) < RESUME_MS) road.kept = last;
    }
  }

  // the road: which fixes are points of it, onto the disk, and off to the server
  const mockedBefore = road.mocked;
  // each fix with the time it was taken, already by the server's clock (track.ts: fixTime)
  const offset = clockOffset();
  const fixes = locations.map((l) => ({ t: fixTime(l.timestamp, now, offset), latitude: l.coords.latitude, longitude: l.coords.longitude, accuracy: l.coords.accuracy, speed: l.coords.speed, mocked: l.mocked === true }));
  await add(sift(road, fixes));
  sendRoad(now, () => send(now));
  // a mock-location app is feeding the phone: its fixes are not sent, and the courier is told why he is not seen
  if (road.mocked > mockedBefore && now - lastMockNote >= 10 * 60_000) {
    lastMockNote = now;
    void note('GPS soxtalashtirilmoqda · Подмена GPS', 'Soxta joylashuv ilovasi yoqilgan: joylashuvingiz yuborilmayapti · Включена программа подмены местоположения: ваше место не отправляется').catch(() => undefined);
  }

  // the shift screen is not in front: ask for offers here, as often as the screen does, and ring for a new one
  if (!(shiftScreen && AppState.currentState === 'active') && now - lastOffers >= 2000) {
    lastOffers = now;
    askOffers(now, async () => {
      const offers = await api.get<Offer[]>('/couriers/me/offers');
      // answered, run out or taken by another: it must not go on ringing
      if (ringing && !offers.some((o) => o.id === ringing)) {
        await hushOffer(ringing);
        ringing = null;
      }
      // a personal offer comes before an open one, as on the shift screen
      const offer = [...offers].sort((a, b) => Number(!!a.pool) - Number(!!b.pool))[0];
      if (!offer) return;
      const order = offer.delivery?.order;
      ringing = offer.id;
      await offerNoticed(offer.id, 'Yangi buyurtma · Новый заказ', [order?.branch?.partner?.name, order?.total].filter(Boolean).join(' · '), Date.now(), cardOf(offer, AppState.currentState !== 'active'));
    });
  }
  if (now - lastDeliveries >= 5000) {
    lastDeliveries = now;
    askDeliveries(now, () => watchDeliveries(Date.now()));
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
  await channels();
  lastShiftCheck = Date.now(); // the screen has just seen the courier on shift
  const running = await hubHas('courier');
  // a new shift starts with a clean list of deliveries to watch, and its road from its own first fix
  if (!running) {
    await AsyncStorage.removeItem(WATCH).catch(() => undefined);
    road.kept = null;
    road.first = undefined;
    roadResumed = true;
    await forget().catch(() => undefined);
  }
  // Every second, the best accuracy the phone has: what the taximeter itself asks for, and more often.
  await hubStart('courier', { title: notificationTitle, body: notificationBody, everyMs: 1000, best: true, deferMs: 0 });
  if (running) return;
  // one point right away, so dispatch sees him at once (the track follows with the first fix of the service)
  const now = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
  if (now) await api.post('/couriers/me/location', { latitude: now.coords.latitude, longitude: now.coords.longitude, ...(now.coords.accuracy != null ? { accuracy: now.coords.accuracy } : {}) }).catch(() => {});
}

/** The end of the shift: the service stops, and the road it still holds goes to the server. */
export async function stopLocationUpdates(): Promise<void> {
  const onShift = await hubHas('courier').catch(() => false);
  await hubStop('courier');
  road.kept = null;
  road.first = undefined;
  // off shift already (signing out later): what is left is an earlier shift's, not where the courier is now
  if (getToken()) await flush(8000, !onShift).catch(() => false);
  await forget().catch(() => undefined);
}

/**
 * Signing out: whatever of the road could not be sent is dropped. It belongs to this courier's session, and the next
 * sign-in on this phone may be another courier's.
 */
export async function dropTrack(): Promise<void> {
  road.kept = null;
  road.first = undefined;
  await clear().catch(() => undefined);
  await forget().catch(() => undefined);
}

/** Whether the shift's service is running (the track is being kept). */
export function isTracking(): Promise<boolean> {
  return hubHas('courier').catch(() => false);
}

/**
 * Everything of the road that still waits on the phone, sent now (before a step the server prices by the road).
 * `leftovers`: it is what an earlier shift left behind, not where the courier is now (see track.ts: send).
 */
export function flushTrack(budgetMs?: number, leftovers = false): Promise<boolean> {
  return flush(budgetMs, leftovers).catch(() => false);
}
