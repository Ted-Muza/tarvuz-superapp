import { Vibration } from 'react-native';
import { api } from './api';
import { Offer, dropOf, money, shopOf } from './steps';
import { PUSH_WAIT_MS, firstWord, offerNoticed, orderNoticed, pushAddress, ring } from './notify';
import { apiBaseUrl, getToken } from './api';
import { clockOffset } from './clock';
import { inRussian, offerCard, OfferShown } from '@/offer-alert';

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
export async function notifyOffer(title: string, body: string, offer: Offer): Promise<void> {
  const offerId = offer.id;
  await offerNoticed(offerId, title, body, Date.now(), cardOf(offer, false));
  if (offerCard) return;
  if (await pushAddress()) setTimeout(() => void offerNoticed(offerId, title, body), PUSH_WAIT_MS + 500);
}

/** What the card over other apps says about an offer and what its buttons do. A free order stands for 25 seconds and rings once. */
export function cardOf(offer: Offer, card: boolean): Omit<OfferShown, 'id' | 'title'> {
  const o = offer.delivery.order;
  const ru = inRussian();
  const ends = new Date(offer.expiresAt).getTime() - clockOffset();
  const pay = offer.courierPay ?? o.total;
  return {
    sum: pay != null ? `${money(pay)} ${ru ? 'сум' : 'so‘m'}` : '',
    place: [shopOf(o, ru).name, dropOf(o, ru).main].filter(Boolean).join(' → '),
    expiresAt: offer.pool ? Math.min(ends, Date.now() + 25000) : ends,
    sound: offer.pool ? 'free' : 'order',
    insist: !offer.pool,
    card,
    acceptUrl: `tarvuzpro://pro/courier?accept=${encodeURIComponent(offer.id)}`,
    openUrl: 'tarvuzpro://pro/courier',
    declineUrl: `${apiBaseUrl()}/couriers/offers/${encodeURIComponent(offer.id)}/respond`,
    declineBody: '{"accept":false}',
    token: getToken(),
  };
}

/** The order on the screen has been cancelled or taken away: heard at once, and once. */
export async function notifyGone(title: string, body: string, orderId: string): Promise<void> {
  if (firstWord(orderId)) await orderNoticed(title, body, { orderId }, Date.now(), 'gone');
}

/** Something changed in an order the courier is carrying (the client moved the point): said loudly, once. */
export async function notifyOrderChange(title: string, body: string, orderId: string): Promise<void> {
  await orderNoticed(title, body, { orderId }, Date.now(), 'changed');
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
