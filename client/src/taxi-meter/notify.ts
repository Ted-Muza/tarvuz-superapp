import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * A new taxi order must be heard: the phone rings and shows a banner even when Tarvuz Pro is in the background or the
 * screen is off. These are local notifications raised by the app itself (no push service is involved).
 */
const CHANNEL = 'taxi-orders';
const LAST = 'taxiDriver.notified.v1';

// Shown and played also while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let channelReady = false;
async function channel() {
  if (channelReady || Platform.OS !== 'android') return;
  channelReady = true;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Taksi buyurtmalari / Заказы такси',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    enableVibrate: true,
    vibrationPattern: [0, 600, 300, 600, 300, 600],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  }).catch(() => undefined);
}

/** Asks for the permission to show notifications (Android 13+ asks the driver once). */
export async function askNotify(): Promise<void> {
  try {
    await channel();
    const p = await Notifications.getPermissionsAsync();
    if (!p.granted) await Notifications.requestPermissionsAsync();
  } catch {
    /* the app works without notifications, only silently */
  }
}

/** Rings once for an order: the open screen and the background task may both notice the same order. */
export async function notifyOrder(orderId: number, title: string, body: string): Promise<void> {
  try {
    if ((await AsyncStorage.getItem(LAST)) === String(orderId)) return;
    await AsyncStorage.setItem(LAST, String(orderId));
    await channel();
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: 'default', priority: Notifications.AndroidNotificationPriority.MAX, data: { orderId } },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
    });
  } catch {
    /* no permission: the screen still shows the order */
  }
}
