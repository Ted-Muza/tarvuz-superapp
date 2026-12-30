import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from '@/go/lib/api';
import { channels, ORDERS } from '@/kuryer/notify';

/**
 * Push for an executor of services in Tarvuz Pro (a master, cargo, Father Frost).
 *
 * The Tarvuz Go server sends a push to every executor a new job suits (market.service.ts: tellExecutors). It needs this
 * phone's push address under the executor's own account (the client account of Tarvuz, an SMS code). A build made
 * without the Firebase settings has no address: then the list of jobs rings only while it is open.
 */
const BUILT_WITH_PUSH = (Constants.expoConfig?.extra as { push?: boolean } | undefined)?.push === true;

let given = '';

/** Asks for the permission once, and gives the server this phone's address. Safe to call on every look at the list. */
export async function registerExecutorPush(): Promise<void> {
  if (given) return;
  await channels();
  const current = await Notifications.getPermissionsAsync();
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted || !BUILT_WITH_PUSH) return;
  try {
    const device = await Notifications.getDevicePushTokenAsync();
    if (typeof device.data !== 'string' || !device.data) return;
    await api.post('/push/device', { token: device.data, offerScreen: false, platform: Platform.OS });
    given = device.data;
  } catch {
    // no Google services or no network: asked again with the next look at the list
  }
}

/** A new job seen while the list is open: the phone rings as for an order. */
export async function ringNewJob(title: string, body: string): Promise<void> {
  try {
    await channels();
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: 'default', data: { url: '/market' } },
      trigger: Platform.OS === 'android' ? { channelId: ORDERS } : null,
    });
  } catch {
    /* no permission: the phone still buzzes */
  }
}
