import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { offerChannel } from './location';

/**
 * Courier notifications in Tarvuz Pro are raised by the app itself (kuryer/location.ts): the shift's service asks the
 * Tarvuz Go server for offers and rings. Nothing is registered with a push service, so there is nothing to forget on
 * sign-out either. This asks for the permission to show them (Android 13+ asks once) and prepares the loud channel.
 */
export async function registerPush(): Promise<void> {
  await offerChannel();
  const current = await Notifications.getPermissionsAsync();
  if (!current.granted) await Notifications.requestPermissionsAsync();
}

let listening = false;
let handled = '';

/** A tap on a courier notification opens the courier's section. Called once, from the app's root screen. */
export function listenCourierTaps(): void {
  if (listening) return;
  listening = true;
  const open = (response: Notifications.NotificationResponse) => {
    const request = response.notification.request;
    const data = request.content.data as { type?: string; orderId?: string } | undefined;
    if (data?.type !== 'courier' || request.identifier === handled) return; // a taxi order's notification is not ours
    handled = request.identifier;
    try {
      if (data.orderId) router.push({ pathname: '/pro/courier/delivery/[id]', params: { id: data.orderId } });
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
