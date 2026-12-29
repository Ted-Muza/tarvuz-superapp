import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { TAXI_CORE_URL } from '@/config';
import { offerCard, phone } from '@/offer-alert';
import { driverToken, taxiDriver } from '@/taxiDriver';
import { clearHeld } from './notify';

/**
 * Push of the taxi server: an order reaches the driver even when the phone has closed the app (Xiaomi does it often). The
 * message is plain data, the card is drawn by modules/offer-alert. Needs a build with the Firebase settings (extra.push) and
 * the Firebase key on the server; without either the line's own service goes on asking, as before.
 */
const BUILT_WITH_PUSH = (Constants.expoConfig?.extra as { push?: boolean } | undefined)?.push === true;
let given: string | null = null;
let triedAt = 0;
let listening = false;
/** signing out: a look of the service that began a moment earlier must not write the session back */
let leaving = false;

/** With the start of the line; the line's service calls it too, and once in a minute it is tried again until it has worked. */
export async function registerTaxiPush(): Promise<void> {
  if (leaving) return;
  triedAt = Date.now();
  try {
    const session = await driverToken();
    if (!session) return;
    phone?.taxiSession(`${TAXI_CORE_URL}/api/v1`, session);
    if (!BUILT_WITH_PUSH || !offerCard) return;
    if (!listening) {
      listening = true;
      // Google gives the phone a new address from time to time
      Notifications.addPushTokenListener((fresh) => {
        given = null;
        triedAt = 0;
        if (typeof fresh.data === 'string' && fresh.data) void registerTaxiPush();
      });
    }
    const device = await Notifications.getDevicePushTokenAsync();
    if (typeof device.data !== 'string' || !device.data) return;
    await taxiDriver.device(device.data);
    given = device.data;
  } catch {
    /* no Google services, no network, or a server that knows no pushes yet */
  }
}

export function keepTaxiPush(): void {
  if (!given && BUILT_WITH_PUSH && offerCard && Date.now() - triedAt > 60000) void registerTaxiPush();
}

/**
 * Signing out: this phone gets no more of this driver's orders. Call while the session is still there (`expired`: it is not
 * any more). The phone itself stops showing them at once, whether or not the server has been reached.
 */
export async function forgetTaxiPush(expired = false): Promise<void> {
  leaving = true;
  setTimeout(() => (leaving = false), 5000);
  try {
    phone?.taxiSession('', '');
    phone?.stop(null);
    phone?.stop(null); // and the one that waited its turn
  } catch {
    /* no module */
  }
  await clearHeld();
  const token = given;
  given = null;
  triedAt = Date.now();
  if (expired || !BUILT_WITH_PUSH || !offerCard) return;
  try {
    const address = token ?? String((await Notifications.getDevicePushTokenAsync()).data || '');
    if (address) await taxiDriver.forgetDevice(address);
  } catch {
    /* the phone does not show them all the same */
  }
}
