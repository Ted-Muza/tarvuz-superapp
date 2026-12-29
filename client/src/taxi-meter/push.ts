import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { TAXI_CORE_URL } from '@/config';
import { offerCard, phone } from '@/offer-alert';
import { driverToken, taxiDriver } from '@/taxiDriver';

/**
 * Push of the taxi server: an order reaches the driver even when the phone has closed the app (Xiaomi does it often). The
 * message is plain data, the card is drawn by modules/offer-alert. Needs a build with the Firebase settings (extra.push) and
 * the Firebase key on the server; without either the line's own service goes on asking, as before.
 */
const BUILT_WITH_PUSH = (Constants.expoConfig?.extra as { push?: boolean } | undefined)?.push === true;
let given: string | null = null;

/** With the start of the line, and again with every start of the app on the line: the phone's address changes from time to time. */
export async function registerTaxiPush(ru: boolean): Promise<void> {
  try {
    const session = await driverToken();
    if (!session) return;
    phone?.taxiSession(`${TAXI_CORE_URL}/api/v1`, session, ru);
    if (!BUILT_WITH_PUSH || !offerCard) return;
    const device = await Notifications.getDevicePushTokenAsync();
    if (typeof device.data !== 'string' || !device.data) return;
    await taxiDriver.device(device.data);
    given = device.data;
  } catch {
    /* no Google services, no network, or a server that knows no pushes yet */
  }
}

/** Signing out: this phone gets no more of this driver's orders. Call while the session is still there. */
export async function forgetTaxiPush(): Promise<void> {
  phone?.taxiSession('', '', false);
  try {
    const token = given ?? (BUILT_WITH_PUSH ? String((await Notifications.getDevicePushTokenAsync()).data || '') : '');
    if (token) await taxiDriver.forgetDevice(token);
  } catch {
    /* the server drops a dead address by itself */
  }
  given = null;
}
