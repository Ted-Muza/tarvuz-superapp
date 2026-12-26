import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid, Platform } from 'react-native';
import { haversineM } from './core';
import type { Fix } from './core';

/**
 * The trial taximeter of Tarvuz Pro. While a trip runs, Android keeps a foreground service with a visible notification,
 * and every GPS fix is appended to the phone's storage, so the trip survives the screen going off and the app being
 * swept away. Nothing is sent to a server in this trial.
 */
export const METER_TASK = 'tarvuz-taxi-meter';
const FIXES = 'taxiMeter.fixes.v1';
const META = 'taxiMeter.meta.v1';

/** stopS: finished stops in seconds; stopSince: when the stop running now began; stopLat/stopLon: where the car stood when it began. */
export type MeterMeta = { startedAt: number; stoppedAt?: number; stopS?: number; stopSince?: number; stopLat?: number; stopLon?: number };

// Writes go one after another: two batches arriving together must not lose each other's fixes.
let chain: Promise<unknown> = Promise.resolve();
function queue<T>(fn: () => Promise<T>): Promise<T> {
  const p = chain.then(fn, fn);
  chain = p.catch(() => undefined);
  return p;
}

async function append(fixes: Fix[]) {
  const raw = await AsyncStorage.getItem(FIXES);
  const all: Fix[] = raw ? JSON.parse(raw) : [];
  all.push(...fixes);
  await AsyncStorage.setItem(FIXES, JSON.stringify(all));
}

/**
 * A stop ends by itself once the car has moved 20 m away from where it stood, the same rule TMDriver uses.
 * It runs here, in the background task, so it works with the screen off; the stop is counted up to the moment of that fix.
 */
async function autoEndStop(fixes: Fix[]) {
  const raw = await AsyncStorage.getItem(META);
  if (!raw) return;
  let meta = JSON.parse(raw) as MeterMeta;
  if (!meta.stopSince || meta.stoppedAt) return;
  let changed = false;
  for (const f of fixes) {
    if (f.t * 1000 < meta.stopSince! || (f.accuracyM ?? 999) > 20) continue;
    if (meta.stopLat == null || meta.stopLon == null) {
      meta = { ...meta, stopLat: f.lat, stopLon: f.lon };
      changed = true;
      continue;
    }
    if (haversineM(meta.stopLat, meta.stopLon, f.lat, f.lon) > 20) {
      const seconds = Math.max(0, (f.t * 1000 - meta.stopSince!) / 1000);
      meta = { ...meta, stopS: (meta.stopS ?? 0) + seconds, stopSince: undefined, stopLat: undefined, stopLon: undefined };
      changed = true;
      break;
    }
  }
  if (changed) await AsyncStorage.setItem(META, JSON.stringify(meta));
}

// Must be defined at the top level of a module that the app loads on start (app/_layout.tsx imports this file):
// Android may start the app only to deliver fixes to this task.
TaskManager.defineTask(METER_TASK, async ({ data, error }) => {
  if (error || !data) return;
  const locations = (data as { locations?: Location.LocationObject[] }).locations ?? [];
  const fixes: Fix[] = locations.map((l) => ({
    t: l.timestamp / 1000,
    lat: l.coords.latitude,
    lon: l.coords.longitude,
    accuracyM: l.coords.accuracy ?? 999,
    mock: l.mocked === true,
    // the receiver's own speed, m/s: kept in the track for trip analysis, the fare does not use it
    ...(typeof l.coords.speed === 'number' && l.coords.speed >= 0 ? { speed: Math.round(l.coords.speed * 100) / 100 } : {}),
  }));
  if (fixes.length) await queue(async () => {
    await append(fixes);
    await autoEndStop(fixes);
  });
});

export async function isMeterRunning(): Promise<boolean> {
  try {
    return await Location.hasStartedLocationUpdatesAsync(METER_TASK);
  } catch {
    return false;
  }
}

/** Throws Error('permission') when the driver refused the location permission. */
export async function startMeter(notificationTitle: string, notificationBody: string): Promise<void> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) throw new Error('permission');
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    // Without it the service still runs, but its notification is hidden.
    await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never).catch(() => undefined);
  }
  const meta: MeterMeta = { startedAt: Date.now() };
  await AsyncStorage.multiSet([
    [FIXES, '[]'],
    [META, JSON.stringify(meta)],
  ]);
  await Location.startLocationUpdatesAsync(METER_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 2000,
    distanceInterval: 0,
    deferredUpdatesInterval: 2000,
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.AutomotiveNavigation,
    showsBackgroundLocationIndicator: true,
    foregroundService: { notificationTitle, notificationBody, notificationColor: '#0F4D2E' },
  });
}

export async function stopMeter(): Promise<void> {
  if (await isMeterRunning()) await Location.stopLocationUpdatesAsync(METER_TASK);
  const meta = await readMeta();
  if (meta && !meta.stoppedAt) await AsyncStorage.setItem(META, JSON.stringify({ ...meta, stoppedAt: Date.now() }));
}

export async function readFixes(): Promise<Fix[]> {
  const raw = await AsyncStorage.getItem(FIXES);
  return raw ? (JSON.parse(raw) as Fix[]) : [];
}

export async function readMeta(): Promise<MeterMeta | null> {
  const raw = await AsyncStorage.getItem(META);
  return raw ? (JSON.parse(raw) as MeterMeta) : null;
}

/** Seconds of stops so far, the one running now included. */
export function stopSeconds(meta: MeterMeta | null, now = Date.now()): number {
  if (!meta) return 0;
  const open = meta.stopSince ? Math.max(0, ((meta.stoppedAt ?? now) - meta.stopSince) / 1000) : 0;
  return (meta.stopS ?? 0) + open;
}

/** The driver marks a stop on the way (the client asked to wait): press once to begin it, once more to end it. */
export async function toggleStop(): Promise<void> {
  await queue(async () => {
    const meta = await readMeta();
    if (!meta || meta.stoppedAt) return;
    const next: MeterMeta = meta.stopSince
      ? { ...meta, stopS: stopSeconds(meta), stopSince: undefined, stopLat: undefined, stopLon: undefined }
      : { ...meta, stopSince: Date.now() };
    await AsyncStorage.setItem(META, JSON.stringify(next));
  });
}
