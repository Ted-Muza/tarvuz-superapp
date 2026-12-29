import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { offerCard, offerSession, inRussian } from '@/offer-alert';
import { api, apiBaseUrl, getToken } from './api';
import { clockOffset } from './clock';
import { channels, notePush, notePushTapped, pushAddress, setPushAddress } from './notify';

/**
 * Push for the courier in Tarvuz Pro.
 *
 * The Tarvuz Go server already sends a push for an offer, an order given by the dispatcher, a cancelled or changed order
 * (Firebase; notification.service.ts). It needs this phone's push address. A build made with the Firebase settings
 * (app.config.js: extra.push) asks the phone for it and gives it to the server; a build without them, or a phone
 * without Google services, has none — then the shift's own service finds the orders and rings (kuryer/notify.ts).
 */
const BUILT_WITH_PUSH = (Constants.expoConfig?.extra as { push?: boolean } | undefined)?.push === true;

async function giveAddress(token: string): Promise<void> {
  try {
    // android-pro: and an order the dispatcher has given, and it takes one offer off by its number
    // offerScreen: this app draws an offer itself, the server sends it as data (Android, modules/offer-alert)
    await api.post('/push/device', { token, offerScreen: offerCard, platform: offerCard ? 'android-pro' : Platform.OS });
    await setPushAddress(token);
  } catch {
    /* no network right now: asked again with the next start of a shift */
  }
}

let listeningForAddress = false;

/**
 * Asks for the permission to show notifications (Android 13+ asks once), prepares the loud channels, and gives the
 * server this phone's push address when the build can have one.
 */
export async function registerPush(): Promise<void> {
  offerSession(apiBaseUrl(), getToken() ?? '', inRussian(), clockOffset());
  await channels();
  const current = await Notifications.getPermissionsAsync();
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted || !BUILT_WITH_PUSH) return;
  try {
    const device = await Notifications.getDevicePushTokenAsync();
    if (typeof device.data === 'string' && device.data) await giveAddress(device.data);
  } catch {
    // no Google services on this phone: the shift's own service rings
    return;
  }
  if (!listeningForAddress) {
    listeningForAddress = true;
    // Google gives the phone a new address from time to time: the server gets it at once
    Notifications.addPushTokenListener((fresh) => {
      if (getToken() && typeof fresh.data === 'string' && fresh.data) void giveAddress(fresh.data);
    });
  }
}

/**
 * For the courier's profile, so that a courier or the office can see why a phone does not ring from a push:
 * 'off' — this build was made without push; 'none' — made with it, but the phone has given no address yet (no
 * permission, no Google services, or no network when it tried); 'on' — the server knows this phone's address.
 */
export async function pushStatus(): Promise<'off' | 'none' | 'on'> {
  if (!BUILT_WITH_PUSH) return 'off';
  return (await pushAddress()) ? 'on' : 'none';
}

/** Signing out: this phone stops getting this courier's pushes. Call while the session is still there. */
export async function forgetPush(): Promise<void> {
  offerSession(apiBaseUrl(), '', inRussian(), clockOffset());
  const token = await pushAddress();
  if (token) await api.post('/push/device/forget', { token }).catch(() => undefined);
  await setPushAddress(null);
}

let listening = false;
let handled = '';

/**
 * Courier notifications, from the app's root screen, once: a tap opens the courier's section, and a push shown while the
 * app is open is remembered, so the phone does not ring for the same thing itself.
 */
export function listenCourierTaps(): void {
  if (listening) return;
  listening = true;
  Notifications.addNotificationReceivedListener((shown) => {
    const content = shown.request.content;
    if ((content.data as { type?: string } | null | undefined)?.type !== 'courier') notePush(content.title);
  });
  const open = (response: Notifications.NotificationResponse) => {
    const request = response.notification.request;
    const data = request.content.data as { type?: string; orderId?: unknown; url?: unknown } | null | undefined;
    const rungByPhone = data?.type === 'courier';
    const fromServer = typeof data?.url === 'string'; // a push of the Tarvuz Go server says where it leads
    if ((!rungByPhone && !fromServer) || request.identifier === handled) return; // a taxi order's notification is not ours
    handled = request.identifier;
    if (fromServer) notePushTapped();
    try {
      const orderId = typeof data?.orderId === 'string' && data.orderId ? data.orderId : null;
      // Everything leads to the courier's main screen; a notification about one order names it, and the screen shows that
      // order (an offer, a cancelled or a changed order come without one from the server: '/courier').
      if (orderId && (rungByPhone || data?.url !== '/courier')) router.navigate({ pathname: '/pro/courier', params: { order: orderId } });
      else router.navigate('/pro/courier');
    } catch {
      /* the screens are not ready yet: the app opens on its home */
    }
  };
  Notifications.addNotificationResponseReceivedListener(open);
  // the tap that started a closed app happened before anything listened for it
  try {
    const first = Notifications.getLastNotificationResponse();
    if (first) open(first);
  } catch {
    /* not available on this phone */
  }
}
