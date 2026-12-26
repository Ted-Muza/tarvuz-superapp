import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, ApiError } from './api';
import { clockOffset } from './clock';

/**
 * The courier's road, kept the way the taximeter keeps a trip.
 *
 * The separate courier app sends the position it has at the moment, one per request, and forgets it: what the network did
 * not take is lost, and what arrives late is stamped with the wrong time. The server works out the taximeter of a courier
 * call and the order's track from those positions, so a weak network took kilometres off the price, and a phone guessing
 * its place indoors added some.
 *
 * Here, as in the taximeter of Tarvuz Pro:
 * - a position becomes a point of the road only when it shows a move beyond doubt — clearly further than the phone itself
 *   says it may be off (sift below); standing still says "still here" every few seconds, in the same place, so the server
 *   knows the courier is alive and no road is added;
 * - every point is written to the phone's disk with the time it was taken, and stays there until the server has it;
 * - the points go in batches (POST /couriers/me/locations); after a stretch with no network the whole stretch goes.
 * A server that does not take batches yet gets the newest position the old way, so the app works with it too.
 */
export type TrackPoint = { at: number; latitude: number; longitude: number; accuracy: number };
/** speed: what the receiver itself says (m/s; it measures it from the satellites' signal, not from the positions). */
export type Fix = { t: number; latitude: number; longitude: number; accuracy: number | null; speed?: number | null; mocked?: boolean };

/** A new point when the courier has moved this far… */
export const STEP_M = 10;
/** …or, standing still, a "still here" this often. */
export const STILL_MS = 5000;
/** A fix that may be further off than this never counts as a move. */
export const WORST_M = 200;
/** As exact as the taximeter asks of a fix it counts (taxi-meter/core.ts: maxAccuracyM). */
export const GOOD_M = 30;
/** How long the first point of a road waits for a fix better than WORST_M before it takes whatever there is. */
export const FIRST_WAIT_MS = 20_000;
/** The receiver's own speed that means "really going" (m/s; 3.6 km/h). */
const GOING_MPS = 1;
/** A fix that does not say how exact it is. */
const UNKNOWN_M = 100;
/** Faster than this over more than JUMP_M is not a road but a fix from somewhere else (m/s; 200 km/h). */
const JUMP_MPS = 55;
const JUMP_M = 300;

/**
 * kept: the last point of the road; seen: the time of the last fix looked at; mocked: fixes refused as made up;
 * far: fixes that looked like a jump, while they agree with each other; first: since when a road with no point yet has
 * been waiting for a usable fix.
 */
export type Sift = { kept: TrackPoint | null; mocked: number; seen?: number; far?: { latitude: number; longitude: number; times: number } | null; first?: number };

/** A fix may reach the app this late (the phone hands fixes over in batches when it is busy or saving its battery)… */
const LATE_OK_MS = 10 * 60_000;
/** …and be stamped this far ahead of the clock it is compared with. */
const AHEAD_OK_MS = 5000;

/**
 * When a fix was taken, by the server's time. `stamp`: the time the receiver put on it; `now`: the phone's clock when the
 * app got it; `offset`: what to add to the phone's clock to get the server's (clock.ts).
 *
 * The stamp is usually the phone's own clock, but a receiver may stamp by the satellites instead — right when the phone's
 * clock is wrong — and some chips stamp years off. So the stamp is believed only where it says the fix is at most a few
 * minutes old: read by the phone's clock, or, when that clock is known to be wrong, as the true time (the reading that
 * makes the fix newer wins). A stamp that fits neither is not believed, and the fix is timed by its arrival.
 */
export function fixTime(stamp: number, now: number, offset = 0): number {
  const server = now + offset;
  if (!Number.isFinite(stamp)) return server;
  let best = server;
  let bestAge = Infinity;
  for (const read of offset === 0 ? [stamp] : [stamp + offset, stamp]) {
    const age = server - read;
    if (age >= -AHEAD_OK_MS && age <= LATE_OK_MS && Math.abs(age) < bestAge) {
      best = read;
      bestAge = Math.abs(age);
    }
  }
  return Math.round(best);
}

function metres(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * Which of the new fixes become points of the road. `offset`: the correction of the phone's clock (clock.ts).
 * A fix from a mock-location app is never a point (counted in state.mocked).
 */
export function sift(state: Sift, fixes: Fix[], offset = 0): TrackPoint[] {
  const out: TrackPoint[] = [];
  for (const f of fixes) {
    if (f.mocked) {
      state.mocked++;
      continue;
    }
    if (!Number.isFinite(f.latitude) || !Number.isFinite(f.longitude) || !Number.isFinite(f.t)) continue;
    const at = Math.round(f.t + offset);
    const accuracy = f.accuracy != null && f.accuracy > 0 ? Math.round(f.accuracy * 10) / 10 : UNKNOWN_M;
    const here: TrackPoint = { at, latitude: round6(f.latitude), longitude: round6(f.longitude), accuracy };
    if (state.seen !== undefined && at <= state.seen) continue; // an older fix delivered late
    state.seen = at;
    const kept = state.kept;
    let point: TrackPoint | null = null;
    if (!kept) {
      // The first point. A phone that has not found the satellites yet names the cell tower, a kilometre off: such a fix
      // is passed over while a real one may still come, and taken after FIRST_WAIT_MS so the courier is on the map at all.
      state.first ??= at;
      if (accuracy <= WORST_M || at - state.first >= FIRST_WAIT_MS) point = here;
    } else {
      const moved = metres(kept, here);
      const jump = moved > JUMP_M && moved / ((at - kept.at) / 1000) > JUMP_MPS;
      if (jump) {
        // Too far, too fast: a fix from somewhere else — unless the phone says the same new place three times running:
        // then it is the old point that was wrong.
        const again = state.far && metres(state.far, here) <= 100 ? state.far.times + 1 : 1;
        state.far = { latitude: here.latitude, longitude: here.longitude, times: again };
        if (again < 3) continue;
        point = here;
      }
      // A move is believed when it is clearly bigger than what the two positions together may be off by: twice that for
      // a fix as exact as the taximeter asks, or one the receiver itself calls moving. A rough fix with no speed is the
      // phone guessing its place indoors (±60 m means jumps of a hundred): it needs four times, so wandering adds no
      // road, and a courier who really went somewhere is still found.
      else if (accuracy <= WORST_M && moved >= Math.max(STEP_M, (accuracy <= GOOD_M || (f.speed ?? 0) >= GOING_MPS ? 2 : 4) * Math.hypot(accuracy, kept.accuracy))) point = here;
      // the same place, known at least twice as exactly now
      else if (accuracy <= kept.accuracy / 2) point = here;
      // still here: the same place again, so the server hears from the courier and no road is added
      else if (at - kept.at >= STILL_MS) point = { at, latitude: kept.latitude, longitude: kept.longitude, accuracy: kept.accuracy };
      state.far = null;
    }
    if (point) {
      state.kept = point;
      state.first = undefined;
      out.push(point);
    }
  }
  return out;
}

// ---- the points waiting on the phone's disk: full pages, written once, and the page being filled

const OPEN = 'kuryer.track.open.v1';
const PAGES = 'kuryer.track.pages.v1';
const pageKey = (id: number) => `kuryer.track.page.${id}`;
export const PAGE_POINTS = 250;
/** 7 500 points: two hours of driving with no network at all. Beyond it the oldest page goes. */
export const MAX_PAGES = 30;

let open: TrackPoint[] = [];
/** The newest point of the road, kept after it has been sent: where a service the phone restarted goes on from. */
let last: TrackPoint | null = null;
let pages: number[] = [];
let ready: Promise<void> | null = null;
let disk: Promise<unknown> = Promise.resolve();

function load(): Promise<void> {
  return (ready ??= (async () => {
    try {
      const [o, p] = await Promise.all([AsyncStorage.getItem(OPEN), AsyncStorage.getItem(PAGES)]);
      const kept = o ? (JSON.parse(o) as { points?: TrackPoint[]; last?: TrackPoint | null }) : null;
      open = Array.isArray(kept?.points) ? kept.points : [];
      last = kept?.last ?? null;
      pages = p ? (JSON.parse(p) as number[]) : [];
    } catch {
      open = [];
      last = null;
      pages = [];
    }
  })());
}

const saveOpen = () => save(OPEN, { points: open, last });

/** Writes go to the disk one after another, each with the value as it was when asked for. */
function save(key: string, value: unknown | null): void {
  const text = value === null ? null : JSON.stringify(value);
  disk = disk.then(() => (text === null ? AsyncStorage.removeItem(key) : AsyncStorage.setItem(key, text))).catch(() => undefined);
}

export async function add(points: TrackPoint[]): Promise<void> {
  if (points.length === 0) return;
  await load();
  for (const p of points) {
    open.push(p);
    if (open.length < PAGE_POINTS) continue;
    const id = (pages.length ? Math.max(...pages) : 0) + 1;
    save(pageKey(id), open);
    pages.push(id);
    open = [];
    if (pages.length > MAX_PAGES) save(pageKey(pages.shift() as number), null);
    save(PAGES, pages);
  }
  last = points[points.length - 1];
  saveOpen();
}

/** The newest point of the road this phone has recorded (sent or not); null after forget(). */
export async function lastPoint(): Promise<TrackPoint | null> {
  await load();
  return last;
}

/** The shift is over (or a new one begins): the next road starts from its own first fix. */
export async function forget(): Promise<void> {
  await load();
  last = null;
  saveOpen();
}

export type Batch = { page: number | null; points: TrackPoint[] };

/** The oldest points not yet on the server: a full page, else what the page being filled has. */
export async function next(): Promise<Batch | null> {
  await load();
  while (pages.length > 0) {
    const id = pages[0];
    try {
      await disk; // the page may still be on its way to the disk
      const raw = await AsyncStorage.getItem(pageKey(id));
      const points = raw ? (JSON.parse(raw) as TrackPoint[]) : [];
      if (points.length > 0) return { page: id, points };
    } catch {
      /* unreadable: dropped below */
    }
    pages.shift();
    save(pageKey(id), null);
    save(PAGES, pages);
  }
  return open.length > 0 ? { page: null, points: open.slice() } : null;
}

/** The server has the batch. Points added while it was on its way stay. */
export async function done(batch: Batch): Promise<void> {
  if (batch.page !== null) {
    pages = pages.filter((id) => id !== batch.page);
    save(pageKey(batch.page), null);
    save(PAGES, pages);
    return;
  }
  const sent = batch.points[batch.points.length - 1].at;
  open = open.filter((p) => p.at > sent);
  saveOpen();
}

/** Nothing waits any more (a new shift; a server that cannot place old points in time). */
export async function clear(): Promise<void> {
  await load();
  for (const id of pages) save(pageKey(id), null);
  pages = [];
  open = [];
  save(PAGES, pages);
  saveOpen();
}

/** How many points wait for the network. */
export async function waiting(): Promise<number> {
  await load();
  return pages.length * PAGE_POINTS + open.length;
}

/** For the courier's profile: how many points wait, and whether the server takes batches (null: not asked yet). */
export async function trackStatus(): Promise<{ waiting: number; batches: boolean | null }> {
  return { waiting: await waiting(), batches };
}

// ---- sending

/** Whether the server takes batches: null — not asked yet. An older server is asked again every ASK_AGAIN_MS. */
let batches: boolean | null = null;
let askedAt = 0;
let lastStart = 0;
/** Batches the server refused, in a row. One may be a bad batch; three are a server this app cannot talk to in batches. */
let refusedInARow = 0;
/** Batches the server failed on (HTTP 500), in a row: the request itself is broken there, not the network. */
let failedInARow = 0;
const ASK_AGAIN_MS = 10 * 60_000;
/** With nothing piled up, a request this often is enough for the live map. */
const GAP_MS = 2000;

/**
 * One request with what is waiting (the caller keeps it to one at a time). `now`: the clock of the fixes.
 * No network or a server error: throws, and the points wait. A batch the server refuses as wrong is dropped, so it
 * cannot hold up everything behind it. `onlyBatches`: what waits is from an earlier shift — a server that cannot place it
 * in time is not given an old position as if it were the courier's place now; the points are dropped.
 */
export async function send(now: number, onlyBatches = false): Promise<void> {
  await load();
  if (pages.length === 0 && now - lastStart < GAP_MS) return;
  const batch = await next();
  if (!batch) return;
  lastStart = now;

  if (batches !== false || now - askedAt >= ASK_AGAIN_MS) {
    try {
      await api.post('/couriers/me/locations', { sentAt: Date.now() + clockOffset(), points: batch.points });
      batches = true;
      refusedInARow = 0;
      failedInARow = 0;
      await done(batch);
      return;
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      // the server has no such request yet
      const absent = status === 404 || status === 405 || status === 501;
      const refused = !absent && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;
      if (refused) {
        await done(batch);
        refusedInARow++;
      }
      // 500 is the request breaking on the server; 502–504 are the server restarting, and no network has no number
      failedInARow = status === 500 ? failedInARow + 1 : 0;
      // Refused three times running, or broken five times running: the server and this app cannot do batches now. The
      // old way keeps the courier on the map, and the batches are tried again later.
      if (!absent && refusedInARow < 3 && failedInARow < 5) throw e;
      batches = false;
      askedAt = now;
      refusedInARow = 0;
      failedInARow = 0;
    }
  }
  // An older server: one position per request, stamped with the time it arrives. Only the newest is worth sending —
  // an old point would be put at the wrong moment — so nothing is kept waiting either.
  const newest = open[open.length - 1] ?? batch.points[batch.points.length - 1];
  await clear();
  if (onlyBatches) return;
  await api.post('/couriers/me/location', { latitude: newest.latitude, longitude: newest.longitude, accuracy: newest.accuracy });
}

/**
 * Everything that waits, now: before an action the server prices by the road ("delivered" fixes the taximeter of a courier
 * call — the road must be there first), and at the end of a shift. True when nothing is left waiting; gives up after
 * `budgetMs` or at the first request that fails.
 */
export async function flush(budgetMs = 8000, onlyBatches = false): Promise<boolean> {
  const until = Date.now() + budgetMs;
  await load();
  while (pages.length > 0 || open.length > 0) {
    const left = until - Date.now();
    if (left <= 0) return false;
    lastStart = 0; // no waiting between the requests
    // a request that neither succeeds nor fails must not hold the courier's button longer than the budget
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<'late'>((resolve) => {
      timer = setTimeout(() => resolve('late'), left);
    });
    try {
      if ((await Promise.race([send(Date.now(), onlyBatches), late])) === 'late') return false;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
  return true;
}

