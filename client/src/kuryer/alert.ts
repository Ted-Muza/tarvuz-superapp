import { Vibration } from 'react-native';
import { api } from './api';
import { PUSH_WAIT_MS, offerNoticed, orderNoticed, pushAddress, ring } from './notify';

/** A courier offer is time-critical: a vibration pattern on every call. */
export function playAlert(): void {
  try {
    Vibration.vibrate([0, 250, 120, 250]);
  } catch {
    // no vibrator
  }
}

/**
 * The shift screen has a new offer on it: the phone must ring even in a pocket with the app open — once (kuryer/notify.ts).
 * Where the server's push rings for it, the phone does not ring a second time; where no push has come in a few seconds,
 * it rings itself.
 */
export async function notifyOffer(title: string, body: string, offerId: string): Promise<void> {
  await offerNoticed(offerId, title, body);
  if (await pushAddress()) setTimeout(() => void offerNoticed(offerId, title, body), PUSH_WAIT_MS + 500);
}

/** Something changed in an order the courier is carrying (the client moved the point): said loudly, once. */
export async function notifyOrderChange(title: string, body: string, orderId: string): Promise<void> {
  await orderNoticed(title, body, { orderId });
}

/**
 * The profile's check, in 8 seconds, so the courier can turn the screen off and listen. With a push on this phone the
 * server sends a real one — the whole way is checked; without, the phone rings by itself, as it does for an offer.
 */
export async function testRing(title: string, body: string): Promise<'push' | 'phone'> {
  if (await pushAddress()) {
    await api.post('/push/test', { delaySeconds: 8 });
    return 'push';
  }
  await ring(title, body, {}, 8);
  return 'phone';
}
