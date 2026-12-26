/**
 * Checks of src/kuryer/track.ts and src/kuryer/clock.ts: the courier's road as the phone keeps and sends it.
 * Run: node tests/courier-track.test.cjs
 */
const assert = require('node:assert/strict');
const { load, storage, run, metres, noise } = require('./harness.cjs');

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * A phone with the track module, and a server that takes batches the way the Tarvuz Go server does: a point for a moment
 * it already has is not stored twice. `server.mode`: 'ok' | 'down' (no network) | 'old' (no batch request) |
 * 'lost' (the request arrives, its answer does not) | 'refuse' (400) | 'expired' (401).
 */
function phone({ disk, server } = {}) {
  const store = storage(disk);
  server ??= { mode: 'ok', points: new Map(), batches: [], single: [] };
  const api = {
    post: async (path, body) => {
      if (server.mode === 'down') throw new ApiError(0, 'no network');
      if (server.mode === 'hang') await new Promise(() => undefined); // never answers
      if (path === '/couriers/me/locations') {
        if (server.mode === 'old') throw new ApiError(404, 'Cannot POST');
        if (server.mode === 'refuse') throw new ApiError(400, 'points must be a non-empty list');
        if (server.mode === 'expired') throw new ApiError(401, 'Unauthorized');
        if (server.mode === 'broken') throw new ApiError(500, 'Internal server error');
        if (server.mode === 'restarting') throw new ApiError(502, 'Bad gateway');
        server.batches.push(body.points.length);
        for (const p of body.points) if (!server.points.has(p.at)) server.points.set(p.at, p);
        if (server.mode === 'lost') throw new ApiError(0, 'the answer did not come back');
        return { saved: body.points.length };
      }
      if (path === '/couriers/me/location') {
        server.single.push(body);
        return {};
      }
      throw new Error(`unexpected ${path}`);
    },
  };
  const clock = load('kuryer/clock.ts', { '@react-native-async-storage/async-storage': store.module });
  const track = load('kuryer/track.ts', { '@react-native-async-storage/async-storage': store.module, './api': { api, ApiError }, './clock': clock });
  return { track, clock, server, disk: store.disk };
}

const T0 = 1_800_000_000_000;
const HOME = { latitude: 40.8, longitude: 69.2 };
const M_LAT = 1 / 111_320;
const M_LNG = 1 / (111_320 * Math.cos((40.8 * Math.PI) / 180));
/** A fix `north`/`east` metres from HOME at second `s`. */
const fix = (s, north = 0, east = 0, accuracy = 5, extra = {}) => ({ t: T0 + s * 1000, latitude: HOME.latitude + north * M_LAT, longitude: HOME.longitude + east * M_LNG, accuracy, ...extra });
const road = (points) => points.slice(1).reduce((sum, p, i) => sum + metres(points[i], p), 0);
/** What the server's taximeter makes of the points: a new piece of road every 25 m (odometer.ts). */
function serverMeter(points) {
  let anchor = points[0];
  let m = 0;
  for (const p of points) {
    const d = metres(anchor, p);
    if (d < 25) continue;
    m += d;
    anchor = p;
  }
  return m;
}
/**
 * 400 m north, 600 m east, 1000 m north at 10 m/s: 2 km, a fix every second with `spread` metres of error.
 * `speed`: what the receiver says of its own speed (undefined: a phone that gives none).
 */
function ride(accuracy, spread, seed, speed) {
  const rnd = noise(seed);
  const out = [];
  let north = 0;
  let east = 0;
  for (let s = 0; s <= 200; s++) {
    if (s > 0) {
      if (s > 40 && s <= 100) east += 10;
      else north += 10;
    }
    out.push(fix(s, north + rnd() * 2 * spread, east + rnd() * 2 * spread, accuracy, speed === undefined ? {} : { speed }));
  }
  return out;
}
/**
 * A phone lying still that guesses its place: the error drifts (it does not jump anew every second), `sigma` metres wide.
 * This is what a receiver does indoors; the phone calls it `accuracy` metres and reports no speed.
 */
function wander(seconds, sigma, accuracy, seed, from = 0) {
  const rnd = noise(seed);
  const keep = Math.exp(-1 / 25);
  const push = sigma * Math.sqrt(1 - keep * keep) * 3.46; // rnd() is even over ±0.5: ×3.46 makes it one wide
  let north = 0;
  let east = 0;
  return Array.from({ length: seconds }, (_, s) => {
    north = keep * north + push * rnd();
    east = keep * east + push * rnd();
    return fix(from + s, north, east, accuracy, { speed: 0 });
  });
}

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// ---- which fixes become points of the road

test('standing with a good signal: "still here" every 5 seconds, not a metre of road', () => {
  const { track } = phone();
  const rnd = noise(7);
  const fixes = Array.from({ length: 600 }, (_, s) => fix(s, rnd() * 6, rnd() * 6, 4));
  const points = track.sift({ kept: null, mocked: 0 }, fixes);
  assert.equal(points.length, 120);
  assert.equal(road(points), 0);
  assert.equal(serverMeter(points), 0);
  assert.deepEqual(points.slice(0, 3).map((p) => (p.at - T0) / 1000), [0, 5, 10]);
  // sent as they come, the same fixes would have put road on the taximeter of a phone that guesses worse
  const rough = Array.from({ length: 600 }, (_, s) => fix(s, rnd() * 80, rnd() * 80, 60));
  assert.ok(serverMeter(rough) > 3000, `the old way counts ${Math.round(serverMeter(rough))} m for standing still`);
  assert.equal(serverMeter(track.sift({ kept: null, mocked: 0 }, rough)), 0);
});

test('riding: the road is the road that was ridden', () => {
  const { track } = phone();
  const points = track.sift({ kept: null, mocked: 0 }, ride(5, 2, 3));
  assert.ok(points.length >= 90, `${points.length} points`);
  const km = serverMeter(points) / 1000;
  assert.ok(km > 1.94 && km < 2.06, `the server's taximeter reads ${km.toFixed(3)} km of 2`);
});

const movesOf = (points) => points.filter((p, i) => i > 0 && metres(points[i - 1], p) > 0).length;

test('riding with a poor signal: still the road, a point each time the move is beyond doubt', () => {
  const { track } = phone();
  // the receiver says it is going 10 m/s: its rough fixes are believed as moves
  const points = track.sift({ kept: null, mocked: 0 }, ride(45, 12, 5, 10));
  assert.ok(movesOf(points) >= 12 && movesOf(points) <= 20, `${movesOf(points)} moves`);
  const km = serverMeter(points) / 1000;
  assert.ok(km > 1.8 && km < 2.2, `the server's taximeter reads ${km.toFixed(3)} km of 2`);
});

test('a poor signal on a phone that gives no speed: the courier is still found, in longer pieces that cut the corners', () => {
  const { track } = phone();
  // A phone with its GPS off knows its place roughly and its speed not at all: the same fixes as a phone lying indoors.
  // It is believed only for a move four times its doubt, so the road comes in pieces of 250 m and reads a little short.
  const points = track.sift({ kept: null, mocked: 0 }, ride(45, 12, 5));
  assert.ok(movesOf(points) >= 5 && movesOf(points) <= 9, `${movesOf(points)} moves`);
  const km = serverMeter(points) / 1000;
  assert.ok(km > 1.5 && km <= 2.02, `the server's taximeter reads ${km.toFixed(3)} km of 2: short, never long`);
  assert.ok(metres(points.at(-1), fix(200, 1400, 600)) < 300, 'the last point is near where the courier is');
});

test('ten minutes indoors, the phone guessing its place within 60 m: next to no road', () => {
  const { track } = phone();
  let old = 0;
  let pro = 0;
  let worst = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const fixes = wander(600, 60, 45, seed);
    const m = serverMeter(track.sift({ kept: null, mocked: 0 }, fixes));
    old += serverMeter(fixes);
    pro += m;
    worst = Math.max(worst, m);
  }
  // sent as they come, the server's taximeter reads kilometres for a phone lying on a table
  if (process.env.SHOW) console.log(`     indoors 10 min: old ${Math.round(old / 20)} m, track ${Math.round(pro / 20)} m on average, worst ${Math.round(worst)} m`);
  assert.ok(old / 20 > 1500, `the old way: ${Math.round(old / 20)} m on average`);
  assert.ok(pro / 20 < 150, `the track: ${Math.round(pro / 20)} m on average`);
  assert.ok(worst <= 600, `the track at worst: ${Math.round(worst)} m`);
});

test('a rough first position is replaced as soon as an exact one comes', () => {
  const { track } = phone();
  const state = { kept: null, mocked: 0 };
  const points = track.sift(state, [fix(0, 90, 0, 150), fix(1, 92, 3, 140), fix(2, 0, 0, 6), fix(3, 1, 1, 6)]);
  assert.equal(points.length, 2);
  assert.equal(points[1].accuracy, 6);
  assert.ok(metres(points[1], HOME) < 1);
  // and exact fixes then follow the usual rule: a move clearly beyond what both may be off by (17 m for ±6 m)
  assert.equal(track.sift(state, [fix(4, 9, 0, 6), fix(5, 18, 0, 6)]).length, 1);
});

test('the first point waits 20 seconds for a real fix: a cell tower a kilometre off is not where the courier is', () => {
  const { track } = phone();
  // the satellites are found at second 8
  const state = { kept: null, mocked: 0 };
  const start = [...Array.from({ length: 8 }, (_, s) => fix(s, 900, -700, 1500)), fix(8, 3, 2, 12), fix(9, 4, 2, 8)];
  const points = track.sift(state, start);
  assert.deepEqual(points.map((p) => [(p.at - T0) / 1000, p.accuracy]), [[8, 12]]);
  assert.ok(metres(points[0], HOME) < 10);
  // no satellites at all (a shift started deep indoors): after 20 seconds the rough place is better than none
  const indoors = track.sift({ kept: null, mocked: 0 }, Array.from({ length: 30 }, (_, s) => fix(s, 900, -700, 1500)));
  assert.equal((indoors[0].at - T0) / 1000, 20);
  assert.equal(road(indoors), 0, 'and it adds no road while nothing better comes');
});

test('the phone restarted the service: the road goes on from the last point kept on the disk', async () => {
  const first = phone();
  const state = { kept: null, mocked: 0 };
  await first.track.add(first.track.sift(state, [fix(0), fix(1, 20), fix(2, 40)]));
  await first.track.flush();
  assert.equal(await first.track.waiting(), 0);
  await new Promise((r) => setImmediate(r));
  // a new start with the same disk: everything was sent, and the last point is still known
  const again = phone({ disk: first.disk, server: first.server });
  const last = await again.track.lastPoint();
  assert.equal((last.at - T0) / 1000, 2);
  // the first fix after it is a cell tower's: from the last point it is no move, taken as it is it would be a kilometre
  const after = [fix(40, 900, -700, 1500), fix(41, 62, 0, 6), fix(42, 64, 0, 6), fix(43, 66, 0, 6)];
  const resumed = again.track.sift({ kept: last, mocked: 0 }, after);
  assert.ok(road(resumed) < 30, `${Math.round(road(resumed))} m of road`);
  // taken as it is (a road with no point for more than 20 seconds), the tower's fix would have put a kilometre on it
  const blind = again.track.sift({ kept: null, mocked: 0, first: T0 }, after);
  assert.ok(road(blind) > 1000, `${Math.round(road(blind))} m: what the restart would have cost without it`);
  // the end of the shift: the next one starts from its own first fix
  await again.track.forget();
  await new Promise((r) => setImmediate(r));
  assert.equal(await phone({ disk: first.disk, server: first.server }).track.lastPoint(), null);
});

test('a fix from a mock-location app is never a point', () => {
  const { track } = phone();
  const state = { kept: null, mocked: 0 };
  const points = track.sift(state, [fix(0), fix(1, 5000, 0, 5, { mocked: true }), fix(2, 5010, 0, 5, { mocked: true }), fix(6)]);
  assert.equal(state.mocked, 2);
  assert.equal(points.length, 2);
  assert.equal(road(points), 0);
});

test('one fix from somewhere else is ignored; a new place the phone insists on is taken', () => {
  const { track } = phone();
  const state = { kept: null, mocked: 0 };
  let points = track.sift(state, [fix(0), fix(1, 3000, 0, 8), fix(2, 3, 0, 5), fix(3, 5, 0, 5), fix(1, 50, 0, 5)]);
  assert.equal(points.length, 1, 'the jump, and a fix older than one already looked at, add nothing');
  points = track.sift(state, [fix(4, 3000, 0, 8), fix(5, 3005, 0, 8), fix(6, 3010, 0, 8)]);
  assert.equal(points.length, 1);
  assert.ok(Math.abs(metres(points[0], HOME) - 3010) < 10);
});

test('the time of a fix: the receiver\'s stamp where it can be believed, the arrival where it cannot', () => {
  const { track } = phone();
  const now = T0;
  // the usual: stamped by the phone's clock a moment ago, or handed over late in a batch
  assert.equal(track.fixTime(now - 300, now), now - 300);
  assert.equal(track.fixTime(now - 4 * 60_000, now), now - 4 * 60_000);
  // a chip that stamps years off (the week counter of old receivers), no stamp at all, a stamp from the future
  assert.equal(track.fixTime(now - 19.6 * 365 * 86_400_000, now), now);
  assert.equal(track.fixTime(NaN, now), now);
  assert.equal(track.fixTime(now + 60_000, now), now);
  // the phone's clock is 7 minutes behind (the server's time = the phone's + 7 min)
  const offset = 7 * 60_000;
  assert.equal(track.fixTime(now - 300, now, offset), now - 300 + offset, 'stamped by the phone\'s clock: corrected');
  assert.equal(track.fixTime(now + offset - 300, now, offset), now + offset - 300, 'stamped by the satellites: already right, not moved twice');
  // …or 7 minutes ahead
  assert.equal(track.fixTime(now - 300, now, -offset), now - 300 - offset);
  assert.equal(track.fixTime(now - offset - 300, now, -offset), now - offset - 300);
  // either way the result is never later than "now" by the server's clock by more than a few seconds
  for (const stamp of [now - 300, now + offset - 300, now - offset - 300, now + 3_600_000, 0]) {
    for (const o of [0, offset, -offset]) assert.ok(track.fixTime(stamp, now, o) <= now + o + 5000);
  }
});

test('the times are the server\'s when the phone\'s clock is wrong', () => {
  const { track } = phone();
  const points = track.sift({ kept: null, mocked: 0 }, [fix(0), fix(5)], 300_000);
  assert.deepEqual(points.map((p) => p.at), [T0 + 300_000, T0 + 305_000]);
});

// ---- keeping and sending

/**
 * `seconds` of a ride north at 20 m/s from second `from` (every fix is a point of the road); the track is offered to the
 * network after every fix, as the service does. Returns how many points the road got.
 */
async function rideAndSend(p, from, seconds, state) {
  let kept = 0;
  for (let s = from; s < from + seconds; s++) {
    const points = p.track.sift(state, [fix(s, s * 20)]);
    kept += points.length;
    await p.track.add(points);
    await p.track.send(T0 + s * 1000).catch(() => undefined);
  }
  assert.equal(kept, seconds, 'every fix of this ride is a point');
  return kept;
}
const inOrder = (server) => [...server.points.keys()].every((at, i, all) => i === 0 || at > all[i - 1]);

test('with a network: every point reaches the server once, a request every 2 seconds', async () => {
  const p = phone();
  await rideAndSend(p, 0, 60, { kept: null, mocked: 0 });
  assert.equal(p.server.batches.length, 30);
  assert.equal(p.server.points.size + (await p.track.waiting()), 60);
  assert.ok((await p.track.waiting()) <= 1, 'only the point of the last second still waits');
  assert.ok(inOrder(p.server));
});

test('before "delivered" and at the end of the shift everything that waits is sent at once', async () => {
  const p = phone();
  const state = { kept: null, mocked: 0 };
  p.server.mode = 'down';
  await rideAndSend(p, 0, 330, state);
  assert.equal(await p.track.flush(), false, 'no network: said so, and nothing is lost');
  assert.equal(await p.track.waiting(), 330);
  p.server.mode = 'ok';
  assert.equal(await p.track.flush(), true);
  assert.equal(p.server.points.size, 330, 'the server has the whole road before it is asked to price it');
  assert.equal(await p.track.waiting(), 0);
  assert.equal(await p.track.flush(), true, 'nothing waiting: nothing sent');
  assert.deepEqual(p.server.batches, [250, 80], 'a full page per request, then what the open page has');
});

test('a network that neither answers nor refuses: "delivered" is held for the budget and no longer', async () => {
  const p = phone();
  const state = { kept: null, mocked: 0 };
  await rideAndSend(p, 0, 20, state);
  assert.equal(await p.track.flush(), true);
  p.server.mode = 'hang';
  await p.track.add(p.track.sift(state, [fix(20, 400), fix(21, 420)]));
  const started = Date.now();
  assert.equal(await p.track.flush(300), false);
  const took = Date.now() - started;
  assert.ok(took >= 250 && took < 1500, `gave up after ${took} ms`);
  assert.equal(await p.track.waiting(), 2, 'and the points wait for a better moment');
});

test('ten minutes with no network: the whole stretch arrives when it is back', async () => {
  const p = phone();
  const state = { kept: null, mocked: 0 };
  await rideAndSend(p, 0, 30, state);
  await p.track.flush();
  p.server.mode = 'down';
  await rideAndSend(p, 30, 600, state);
  assert.equal(p.server.points.size, 30);
  assert.equal(await p.track.waiting(), 600);
  p.server.mode = 'ok';
  await rideAndSend(p, 630, 30, state);
  await p.track.flush();
  assert.equal(p.server.points.size, 660, 'not one point of the road is lost');
  assert.equal(await p.track.waiting(), 0);
  assert.deepEqual([...p.disk.keys()].filter((k) => k.includes('.page.')), [], 'the pages are gone from the disk');
  // the stretch went in full pages: a few requests carried what 600 single ones would have lost
  assert.ok(p.server.batches.filter((n) => n === p.track.PAGE_POINTS).length >= 2, `batches of ${p.server.batches.join(', ')}`);
});

test('the app is closed and opened in the middle of it: what was kept before still arrives', async () => {
  const first = phone();
  first.server.mode = 'down';
  await rideAndSend(first, 0, 250, { kept: null, mocked: 0 });
  await new Promise((r) => setImmediate(r));
  // a new start: the same disk and server, nothing in memory
  const again = phone({ disk: first.disk, server: first.server });
  assert.equal(await again.track.waiting(), 250);
  again.server.mode = 'ok';
  await rideAndSend(again, 250, 10, { kept: null, mocked: 0 });
  await again.track.flush();
  assert.equal(again.server.points.size, 260);
});

test('the answer is lost on the way: the batch goes again and the server holds each point once', async () => {
  const p = phone();
  p.server.mode = 'lost';
  const state = { kept: null, mocked: 0 };
  await rideAndSend(p, 0, 20, state);
  assert.equal(await p.track.waiting(), 20, 'the phone does not know the server has them');
  p.server.mode = 'ok';
  await rideAndSend(p, 20, 10, state);
  await p.track.flush();
  assert.equal(p.server.points.size, 30);
  assert.equal(await p.track.waiting(), 0);
});

test('a server that takes no batches yet: the newest position the old way, nothing piles up; batches once it can', async () => {
  const p = phone();
  p.server.mode = 'old';
  const state = { kept: null, mocked: 0 };
  await rideAndSend(p, 0, 60, state);
  assert.equal(p.server.points.size, 0);
  assert.ok(p.server.single.length >= 29 && p.server.single.length <= 31, `${p.server.single.length} single positions`);
  assert.deepEqual(Object.keys(p.server.single[0]).sort(), ['accuracy', 'latitude', 'longitude']);
  const last = p.server.single.at(-1);
  assert.ok(Math.abs(metres(last, HOME) - 59 * 20) <= 40, 'the newest position, not an old one');
  assert.ok((await p.track.waiting()) <= 2);
  // the server is updated; the app asks again within ten minutes, without being restarted
  p.server.mode = 'ok';
  await rideAndSend(p, 60, 540, state);
  assert.equal(p.server.points.size, 0, 'not asked again yet');
  await rideAndSend(p, 600, 120, state);
  assert.ok(p.server.points.size >= 100, `${p.server.points.size} points in batches after the server learned them`);
});

test('what a shift left behind with no network goes when the app is opened again — but never as "where he is now"', async () => {
  const p = phone();
  p.server.mode = 'down';
  await rideAndSend(p, 0, 40, { kept: null, mocked: 0 });
  assert.equal(await p.track.flush(), false, 'the shift ended with no network');
  await new Promise((r) => setImmediate(r));
  // the app is opened an hour later, with a network
  const again = phone({ disk: p.disk, server: p.server });
  again.server.mode = 'ok';
  assert.equal(await again.track.flush(8000, true), true);
  assert.equal(again.server.points.size, 40, 'the road of that shift is on the server, at its own times');
  assert.equal(again.server.single.length, 0);

  // the same with a server that takes no batches: it would stamp the old position with the time now, so it gets nothing
  const old = phone();
  old.server.mode = 'down';
  await rideAndSend(old, 0, 40, { kept: null, mocked: 0 });
  await new Promise((r) => setImmediate(r));
  const later = phone({ disk: old.disk, server: old.server });
  later.server.mode = 'old';
  assert.equal(await later.track.flush(8000, true), true);
  assert.equal(later.server.single.length, 0, 'no position from an hour ago sent as the courier\'s place');
  assert.equal(await later.track.waiting(), 0);
});

test('a batch the server refuses does not hold up the road behind it', async () => {
  const p = phone();
  p.server.mode = 'refuse';
  const state = { kept: null, mocked: 0 };
  await rideAndSend(p, 0, 4, state); // two requests, both refused
  assert.ok((await p.track.waiting()) <= 2);
  p.server.mode = 'ok';
  await rideAndSend(p, 4, 10, state);
  assert.ok(p.server.points.size >= 9, `${p.server.points.size} points after the refused ones`);
  assert.equal(p.server.single.length, 0, 'still in batches: one or two bad batches are not a server that takes none');
});

test('a server that refuses every batch: after three the old way, so the courier stays on the map', async () => {
  const p = phone();
  p.server.mode = 'refuse';
  const state = { kept: null, mocked: 0 };
  await rideAndSend(p, 0, 30, state);
  assert.ok(p.server.single.length >= 10, `${p.server.single.length} single positions after the third refusal`);
  assert.ok(metres(p.server.single.at(-1), HOME) > 400, 'and they are where the courier is now');
  assert.ok((await p.track.waiting()) <= 2, 'nothing piles up behind a server that will not take it');
});

test('the batch request is broken on the server (500 every time): the old way after five; a restarting server is waited for', async () => {
  const p = phone();
  p.server.mode = 'broken';
  const state = { kept: null, mocked: 0 };
  await rideAndSend(p, 0, 30, state);
  assert.ok(p.server.single.length >= 8, `${p.server.single.length} single positions once the batches were given up`);

  // 502 while the server restarts (every update of Tarvuz Go): nothing is given up, the road waits and then goes whole
  const q = phone();
  q.server.mode = 'restarting';
  const road2 = { kept: null, mocked: 0 };
  await rideAndSend(q, 0, 60, road2);
  assert.equal(q.server.single.length, 0);
  assert.equal(await q.track.waiting(), 60);
  q.server.mode = 'ok';
  await rideAndSend(q, 60, 5, road2);
  await q.track.flush();
  assert.equal(q.server.points.size, 65);
});

test('the session ran out: the points wait for the courier to sign in again', async () => {
  const p = phone();
  p.server.mode = 'expired';
  await rideAndSend(p, 0, 20, { kept: null, mocked: 0 });
  assert.equal(await p.track.waiting(), 20);
});

test('more than two hours with no network: the newest 7 500 points are kept', async () => {
  const p = phone();
  p.server.mode = 'down';
  const { PAGE_POINTS, MAX_PAGES } = p.track;
  assert.equal(PAGE_POINTS * MAX_PAGES, 7500);
  // two full pages more than the phone keeps, and 50 points in the page being filled
  const all = Array.from({ length: (MAX_PAGES + 2) * PAGE_POINTS + 50 }, (_, s) => ({ at: T0 + s * 1000, latitude: 40.8 + s * 10 * M_LAT, longitude: 69.2, accuracy: 5 }));
  for (let i = 0; i < all.length; i += 50) await p.track.add(all.slice(i, i + 50));
  assert.equal(await p.track.waiting(), MAX_PAGES * PAGE_POINTS + 50);
  await new Promise((r) => setImmediate(r)); // the writes are queued one after another: let them finish
  assert.equal([...p.disk.keys()].filter((k) => k.includes('.page.')).length, MAX_PAGES, 'the dropped pages are gone from the disk too');
  p.server.mode = 'ok';
  for (let s = 0; s < 80; s++) await p.track.send(T0 + (9000 + s) * 1000);
  assert.equal(p.server.points.size, MAX_PAGES * PAGE_POINTS + 50);
  assert.equal(Math.min(...p.server.points.keys()), T0 + 2 * PAGE_POINTS * 1000, 'the two oldest pages went');
  assert.ok(Math.max(...p.server.batches) <= 500, 'no request is bigger than the server takes');
});

// ---- the clock

const httpDate = (ms) => new Date(ms).toUTCString();

test('a phone whose clock is right is left alone, whatever the network does', () => {
  const { clock } = phone();
  const rnd = noise(11);
  for (let i = 0; i < 200; i++) {
    const sent = T0 + i * 3000;
    const took = 100 + Math.floor((rnd() + 0.5) * 3500);
    clock.noteServerTime(httpDate(sent + took / 2), sent, sent + took);
  }
  clock.noteServerTime(httpDate(T0 + 700_000 + 30_000), T0 + 700_000, T0 + 760_000); // a request that hung for a minute
  clock.noteServerTime(null, T0, T0 + 100);
  clock.noteServerTime('not a date', T0, T0 + 100);
  assert.equal(clock.clockOffset(), 0);
});

test('a phone five minutes behind: one correction, the same from answer to answer', () => {
  const { clock } = phone();
  const behind = 300_000;
  clock.noteServerTime(httpDate(T0 + behind + 400), T0, T0 + 800);
  const first = clock.clockOffset();
  assert.ok(Math.abs(first - behind) <= 1500, `corrected by ${first}`);
  const rnd = noise(13);
  for (let i = 1; i < 100; i++) {
    const sent = T0 + i * 2000;
    const took = 80 + Math.floor((rnd() + 0.5) * 2000);
    clock.noteServerTime(httpDate(sent + behind + took / 2), sent, sent + took);
    assert.equal(clock.clockOffset(), first, 'a correction that moved would shuffle the points');
  }
  // the phone's clock is set right (the network gave it the time): the correction goes
  clock.noteServerTime(httpDate(T0 + 900_000 + 200), T0 + 900_000, T0 + 900_400);
  assert.equal(clock.clockOffset(), 0);
});

test('the correction found earlier is there before the first answer after a restart', async () => {
  const first = phone();
  first.clock.noteServerTime(httpDate(T0 - 600_000 + 300), T0, T0 + 600);
  assert.ok(first.clock.clockOffset() < -590_000);
  await new Promise((r) => setImmediate(r));
  const again = phone({ disk: first.disk });
  assert.equal(again.clock.clockOffset(), 0);
  await again.clock.restoreClock();
  assert.equal(again.clock.clockOffset(), first.clock.clockOffset());
});

run(tests);
