import * as Location from 'expo-location';
import { api } from './api';
import { flushTrack, isTracking } from './location';
import { Action, actionsFor, Goal } from './steps';

type Fix = { latitude: number; longitude: number; accuracy?: number };

/** Where the phone is right now: the last known fix is instant; a fresh one only when there is none, and not for long. */
async function freshPosition(): Promise<Fix | null> {
  try {
    const p =
      (await Location.getLastKnownPositionAsync({ maxAge: 10000, requiredAccuracy: 100 }).catch(() => null)) ??
      (await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), new Promise<null>((r) => setTimeout(() => r(null), 4000))]));
    if (!p) return null;
    const { latitude, longitude, accuracy } = p.coords;
    return { latitude, longitude, ...(accuracy != null ? { accuracy } : {}) };
  } catch {
    return null; // no position: the step still goes
  }
}

/**
 * Before a step the server measures by the courier's place or road. On shift the track has the road (kuryer/track.ts):
 * everything still waiting on the phone is sent first, so "delivered" prices a courier call by the whole road. Off shift
 * there is no track, and the position read right now is reported the old way.
 */
async function reportPosition(action: Action): Promise<Fix | null> {
  const onShift = await isTracking();
  // "delivered" fixes the price of a courier call by the road: a long stretch kept without a network gets the time to go
  if (onShift) await flushTrack(action === 'delivered' ? 30000 : 8000);
  if (action !== 'pickup' && onShift) return null;
  const fix = await freshPosition();
  if (fix && !onShift) await api.post('/couriers/me/location', fix).catch(() => undefined);
  return fix;
}

/** One step of the order on the server of Tarvuz Go. */
export async function sendStep(orderId: string, action: Action): Promise<void> {
  // "picked up" is measured against the restaurant: the position read right now goes with it
  const fix = action === 'pickup' || action === 'arrived' || action === 'delivered' ? await reportPosition(action) : null;
  await api.post(`/orders/${orderId}/${action}`, action === 'pickup' && fix ? fix : undefined);
}

/**
 * What the courier confirmed on the screen, as the steps of the server, one after another (steps.ts: actionsFor).
 * Gives back the steps that went through; a step the server refuses or the network loses is thrown, and `sent` is told
 * about every step before it, so the screen knows how far the order really got.
 */
export async function confirm(orderId: string, status: string, goal: Goal, sent?: (action: Action) => void): Promise<Action[]> {
  const done: Action[] = [];
  for (const action of actionsFor(status, goal)) {
    await sendStep(orderId, action);
    done.push(action);
    sent?.(action);
  }
  return done;
}
