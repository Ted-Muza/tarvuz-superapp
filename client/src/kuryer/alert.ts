import { Vibration } from 'react-native';
import { ring, ringOnce } from './location';

/** A courier offer is time-critical: a vibration pattern on every call. */
export function playAlert(): void {
  try {
    Vibration.vibrate([0, 250, 120, 250]);
  } catch {
    // no vibrator
  }
}

/**
 * A loud notification on the courier's channel (it rings even when the phone is in a pocket with the app open).
 * With `offerId` it rings once per offer, however many times the offer is noticed.
 */
export async function notifyOffer(title: string, body: string, offerId?: string): Promise<void> {
  if (offerId) return ringOnce(offerId, title, body);
  try {
    await ring(title, body, {});
  } catch {
    // notifications refused: the vibration still works
  }
}

/** The profile's check: the same ring as for an offer, in 8 seconds, so the courier can turn the screen off and listen. */
export async function testRing(title: string, body: string): Promise<void> {
  await ring(title, body, {}, 8);
}
