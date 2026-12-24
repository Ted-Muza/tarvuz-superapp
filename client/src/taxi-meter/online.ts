import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { TAXI_CORE_URL } from '@/config';
import { notifyOrder } from './notify';

/**
 * While the taxi driver is on the line, his position goes to the dispatch server even with the screen off or the app in the
 * background: Android keeps a foreground service with a visible notification. Without it the server would lose the driver
 * the moment he opens another app, and orders would stop coming to him.
 */
export const ONLINE_TASK = 'tarvuz-taxi-online';
const WHO = 'taxiDriver.online.v1';

TaskManager.defineTask(ONLINE_TASK, async ({ data, error }) => {
  if (error || !data) return;
  const l = ((data as { locations?: Location.LocationObject[] }).locations ?? []).pop();
  if (!l) return;
  try {
    const raw = await AsyncStorage.getItem(WHO);
    const token = await AsyncStorage.getItem('taxiDriver.token.v1');
    if (!raw || !token) return;
    const { id, ru } = JSON.parse(raw) as { id: number; ru?: boolean };
    await fetch(`${TAXI_CORE_URL}/api/v1/drivers/${id}/position`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ lat: l.coords.latitude, lon: l.coords.longitude, t: Math.round(l.timestamp / 1000) }),
    });
    // The app may be in the background: ask whether an order has been offered and ring for it.
    const r = await fetch(`${TAXI_CORE_URL}/api/v1/drivers/me`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.ok) {
      const me = (await r.json()) as { order?: { id: number; state: string; pickup?: { text?: string }; destination?: { text?: string } | null; estimate?: number | null } | null };
      const o = me.order;
      if (o && o.state === 'offered') {
        const sum = o.estimate ? ` · ≈ ${Math.round(o.estimate).toLocaleString('ru-RU')}` : '';
        await notifyOrder(o.id, ru ? 'Новый заказ' : 'Yangi buyurtma', `${o.pickup?.text ?? ''}${o.destination?.text ? ` → ${o.destination.text}` : ''}${sum}`);
      }
    }
  } catch {
    /* no network right now: the next fix will go */
  }
});

export async function startOnline(driverId: number, title: string, body: string, ru = false): Promise<void> {
  await AsyncStorage.setItem(WHO, JSON.stringify({ id: driverId, ru }));
  if (await Location.hasStartedLocationUpdatesAsync(ONLINE_TASK).catch(() => false)) return;
  await Location.startLocationUpdatesAsync(ONLINE_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: 5000,
    distanceInterval: 0,
    deferredUpdatesInterval: 5000,
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.AutomotiveNavigation,
    showsBackgroundLocationIndicator: true,
    foregroundService: { notificationTitle: title, notificationBody: body, notificationColor: '#0F4D2E' },
  });
}

export async function stopOnline(): Promise<void> {
  await AsyncStorage.removeItem(WHO);
  if (await Location.hasStartedLocationUpdatesAsync(ONLINE_TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(ONLINE_TASK).catch(() => undefined);
}
