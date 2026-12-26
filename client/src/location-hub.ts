import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { AppState } from 'react-native';

/**
 * One background location service for the whole of Tarvuz Pro.
 *
 * Three parts of the app need the position with the screen off: the taximeter, the taxi driver's "on the line" state and
 * the courier's shift. They used to be three separate location tasks. On Android all such tasks share one foreground
 * service and one "last fix" mark, so they got in each other's way: stopping any of them (the taximeter at the end of a
 * trip) took the foreground service away from the others, and a fix handed to one task was not handed to another.
 *
 * So there is exactly one task. A part says when it needs the position and how often; the service runs while at least one
 * part needs it, at the fastest rate asked for, and each part gets the fixes at its own rate.
 */
export const HUB_TASK = 'tarvuz-pro-location';
const PARTS = 'locationHub.parts.v1';
const APPLIED = 'locationHub.applied.v1';

export type PartName = 'meter' | 'online' | 'courier';
/**
 * title, body: the part's line in the service's notification; everyMs: how often it wants a fix; best: navigation-grade
 * accuracy; deferMs: how long fixes may be held back while the app is in the background (the same as everyMs when omitted).
 */
export type PartNeed = { title: string; body: string; everyMs: number; best: boolean; deferMs?: number };
type Parts = Partial<Record<PartName, PartNeed>>;
type Handler = (locations: Location.LocationObject[]) => Promise<void>;

/** The notification names the parts in this order; the first one gives the title. */
const ORDER: PartName[] = ['meter', 'online', 'courier'];
/** The tasks of the earlier builds: a trip or a line that was running when the app was updated is taken over, not lost. */
const LEGACY: Record<string, { part: PartName; need: PartNeed }> = {
  'tarvuz-taxi-meter': { part: 'meter', need: { title: 'Tarvuz Pro', body: 'Taksometr', everyMs: 2000, best: true } },
  'tarvuz-taxi-online': { part: 'online', need: { title: 'Tarvuz Pro', body: 'Liniya', everyMs: 5000, best: false } },
};

const handlers = new Map<PartName, Handler>();
const lastGiven: Partial<Record<PartName, number>> = {};
let cache: Parts | null = null;
/** What the service was last started with (kept on the disk too: a freshly opened app does not start a running service again). */
let applied: string | null = null;

/** A part's own work on new fixes. Register at the top level of a module the app loads on start. */
export function onFixes(name: PartName, handler: Handler): void {
  handlers.set(name, handler);
}

async function read(): Promise<Parts> {
  if (!cache) {
    try {
      cache = JSON.parse((await AsyncStorage.getItem(PARTS)) ?? '{}') as Parts;
    } catch {
      cache = {};
    }
  }
  return cache;
}

async function write(parts: Parts): Promise<void> {
  cache = parts;
  await AsyncStorage.setItem(PARTS, JSON.stringify(parts));
}

function names(parts: Parts): PartName[] {
  return ORDER.filter((n) => !!parts[n]);
}

/** What the one service must do for the parts that need it now. */
export function serviceOptions(parts: Parts): Location.LocationTaskOptions | null {
  const on = names(parts);
  if (!on.length) return null;
  const interval = Math.min(...on.map((n) => parts[n]!.everyMs));
  const defer = Math.min(...on.map((n) => parts[n]!.deferMs ?? parts[n]!.everyMs));
  return {
    accuracy: on.some((n) => parts[n]!.best) ? Location.Accuracy.BestForNavigation : Location.Accuracy.High,
    timeInterval: interval,
    distanceInterval: 0,
    deferredUpdatesInterval: defer,
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.AutomotiveNavigation,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: parts[on[0]]!.title,
      notificationBody: on.map((n) => parts[n]!.body).join(' · '),
      notificationColor: '#0F4D2E',
    },
  };
}

/**
 * The fixes one part gets out of a batch. The part that asked for the fastest rate gets all of them; a slower part gets
 * them thinned to its own rate, so that, say, the taximeter counts a trip the same way whether or not a courier's shift
 * is running beside it.
 */
export function thin(name: PartName, locations: Location.LocationObject[], everyMs: number, interval: number): Location.LocationObject[] {
  if (everyMs <= interval) return locations;
  const out: Location.LocationObject[] = [];
  let last = lastGiven[name] ?? 0;
  for (const l of locations) {
    if (l.timestamp - last >= everyMs * 0.8) {
      out.push(l);
      last = l.timestamp;
    }
  }
  lastGiven[name] = last;
  return out;
}

async function started(task: string): Promise<boolean> {
  try {
    return await Location.hasStartedLocationUpdatesAsync(task);
  } catch {
    return false;
  }
}

async function apply(parts: Parts): Promise<void> {
  const options = serviceOptions(parts);
  const running = await started(HUB_TASK);
  if (!options) {
    applied = '';
    await AsyncStorage.removeItem(APPLIED).catch(() => undefined);
    if (running) await Location.stopLocationUpdatesAsync(HUB_TASK);
    return;
  }
  applied ??= (await AsyncStorage.getItem(APPLIED).catch(() => null)) ?? '';
  const key = JSON.stringify(options);
  // the same needs again: the GPS request is not restarted for nothing
  if (running && key === applied) return;
  await Location.startLocationUpdatesAsync(HUB_TASK, options);
  applied = key;
  await AsyncStorage.setItem(APPLIED, key).catch(() => undefined);
}

// Changes go one after another: "the taximeter stops" and "the line starts" arriving together must not undo each other.
let chain: Promise<unknown> = Promise.resolve();
function queue<T>(fn: () => Promise<T>): Promise<T> {
  const p = chain.then(fn, fn);
  chain = p.catch(() => undefined);
  return p;
}

let adopted: Promise<void> | null = null;
/** Once per start of the app: a task of an earlier build that is still running is stopped and its work moved here. */
function adopt(): Promise<void> {
  adopted ??= queue(async () => {
    try {
      const parts = { ...(await read()) };
      let changed = false;
      for (const [task, { part, need }] of Object.entries(LEGACY)) {
        if (!(await started(task))) continue;
        if (!parts[part]) parts[part] = need;
        changed = true;
        await Location.stopLocationUpdatesAsync(task).catch(() => undefined);
      }
      if (!changed) return;
      await write(parts);
      await apply(parts);
    } catch {
      /* the next change of a part applies it again */
    }
  });
  return adopted;
}

/**
 * The part needs the position from now on. Throws when the phone refuses to start the service for it (no permission).
 * A part that is already being served never loses the service here: if the phone refuses a change to it (a new text in
 * the notification while the app is in the background), the service goes on as it was and the change is applied when the
 * app comes back to the screen.
 */
export async function hubStart(name: PartName, need: PartNeed): Promise<void> {
  await adopt();
  await queue(async () => {
    const before = await read();
    const parts: Parts = { ...before, [name]: need };
    const same = JSON.stringify(before[name] ?? null) === JSON.stringify(need);
    if (!same) await write(parts);
    try {
      await apply(parts);
    } catch (e) {
      if (before[name] && (await started(HUB_TASK))) return;
      // the service did not start: the part is not recorded as running
      const rest = { ...parts };
      delete rest[name];
      await write(rest);
      await apply(rest).catch(() => undefined);
      throw e;
    }
  });
}

/** The part does not need the position any more. The service goes on for the others, or stops with the last one. */
export async function hubStop(name: PartName): Promise<void> {
  await adopt();
  await queue(async () => {
    const before = await read();
    if (!before[name]) {
      // nothing recorded for the part, but make sure no service is left running for nobody
      if (!names(before).length && (await started(HUB_TASK))) await apply(before).catch(() => undefined);
      return;
    }
    const parts = { ...before };
    delete parts[name];
    delete lastGiven[name];
    await write(parts);
    await apply(parts).catch(() => undefined);
  });
}

/** Whether the service is running for this part right now. */
export async function hubHas(name: PartName): Promise<boolean> {
  await adopt();
  return queue(async () => !!(await read())[name] && (await started(HUB_TASK)));
}

/**
 * For a part's talk with a server. A fix must never wait for the network: on a bad connection a request can hang for
 * minutes, the phone would queue the next fixes behind it and, past a limit, drop the oldest — the taximeter's fixes too.
 * So a part starts its request and lets the fix go; this keeps it to one request of a kind at a time. A request that got
 * no answer within `giveUpMs` is given up and the next may start. It is counted by the clock of the fixes themselves:
 * the phone does not run timers for an app in the background.
 */
export function oneAtATime(giveUpMs = 15000): (now: number, start: () => Promise<unknown>) => void {
  let since = 0;
  return (now, start) => {
    if (since && now - since < giveUpMs) return;
    since = now;
    void start()
      .catch(() => undefined)
      .finally(() => {
        if (since === now) since = 0;
      });
  };
}

/** New fixes for the parts that need them: each part's own work runs beside the others. */
export async function deliver(locations: Location.LocationObject[]): Promise<void> {
  if (!locations.length) return;
  const parts = await read();
  const on = names(parts);
  if (!on.length) {
    // a service left running for nobody (the app's storage was cleared): stop it
    await Location.stopLocationUpdatesAsync(HUB_TASK).catch(() => undefined);
    return;
  }
  const interval = Math.min(...on.map((n) => parts[n]!.everyMs));
  await Promise.all(
    on.map(async (name) => {
      const handler = handlers.get(name);
      if (!handler) return;
      const mine = thin(name, locations, parts[name]!.everyMs, interval);
      if (mine.length) await handler(mine).catch(() => undefined);
    }),
  );
}

// Android lets the service's notification and rate be changed only while the app is on the screen. A change made in the
// background (or a service the phone restarted by itself) is brought in line when the app comes back.
AppState.addEventListener('change', (state) => {
  if (state !== 'active') return;
  void queue(async () => {
    const parts = await read();
    if (names(parts).length) await apply(parts).catch(() => undefined);
  });
});

// Must be defined at the top level of a module that the app loads on start (app/_layout.tsx imports the parts, and they
// import this file): Android may start the app only to deliver fixes to this task.
TaskManager.defineTask(HUB_TASK, async ({ data, error }) => {
  if (error || !data) return;
  await deliver((data as { locations?: Location.LocationObject[] }).locations ?? []);
});

// A task of an earlier build that is still registered keeps working until the app is opened and it is taken over.
for (const [task, { part }] of Object.entries(LEGACY)) {
  TaskManager.defineTask(task, async ({ data, error }) => {
    if (error || !data) return;
    const locations = (data as { locations?: Location.LocationObject[] }).locations ?? [];
    if (locations.length) await handlers.get(part)?.(locations).catch(() => undefined);
  });
}
