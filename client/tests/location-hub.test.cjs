/**
 * Checks of src/location-hub.ts, the one background location service of Tarvuz Pro.
 * Run: node tests/location-hub.test.cjs   (needs nothing but the project's own TypeScript)
 *
 * The phone's parts (storage, location, tasks, app state) are replaced by small stand-ins that record what was asked of them.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'location-hub.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;

/** A fresh phone: nothing stored, no task running. `started`: tasks left running by an earlier build. */
function phone({ stored = {}, started = {} } = {}) {
  const state = {
    disk: new Map(Object.entries(stored)),
    tasks: new Map(Object.entries(started)), // task name -> options
    defined: new Map(),
    calls: [], // ['start', task, options] | ['stop', task]
    failStart: null, // an Error to throw from the next starts
    appState: null,
  };
  const mocks = {
    '@react-native-async-storage/async-storage': {
      __esModule: true,
      default: {
        getItem: async (k) => (state.disk.has(k) ? state.disk.get(k) : null),
        setItem: async (k, v) => void state.disk.set(k, String(v)),
        removeItem: async (k) => void state.disk.delete(k),
      },
    },
    'expo-location': {
      Accuracy: { High: 4, BestForNavigation: 6 },
      ActivityType: { AutomotiveNavigation: 2 },
      hasStartedLocationUpdatesAsync: async (task) => state.tasks.has(task),
      startLocationUpdatesAsync: async (task, options) => {
        if (state.failStart) throw state.failStart;
        state.calls.push(['start', task, options]);
        state.tasks.set(task, options);
      },
      stopLocationUpdatesAsync: async (task) => {
        if (!state.tasks.has(task)) throw new Error(`Task '${task}' not found`);
        state.calls.push(['stop', task]);
        state.tasks.delete(task);
      },
    },
    'expo-task-manager': { defineTask: (name, fn) => void state.defined.set(name, fn) },
    'react-native': { AppState: { addEventListener: (_event, fn) => void (state.appState = fn) } },
  };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled)(
    (name) => {
      if (!mocks[name]) throw new Error(`unexpected import ${name}`);
      return mocks[name];
    },
    module,
    module.exports,
  );
  return { hub: module.exports, state };
}

const fix = (seconds) => ({ timestamp: 1_700_000_000_000 + Math.round(seconds * 1000), coords: { latitude: 40.8, longitude: 69.2, accuracy: 5 } });
const METER = { title: 'Tarvuz Pro', body: 'Таксометр работает', everyMs: 2000, best: true };
const ONLINE = { title: 'Tarvuz Pro', body: 'Вы на линии', everyMs: 5000, best: false };
const COURIER = { title: 'Tarvuz Pro — курьер на смене', body: 'Отправляем местоположение', everyMs: 1000, best: true, deferMs: 0 };
const HUB = 'tarvuz-pro-location';

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('the line alone: every 5 seconds, ordinary accuracy, its own notification', async () => {
  const { hub, state } = phone();
  await hub.hubStart('online', ONLINE);
  const o = state.tasks.get(HUB);
  assert.equal(o.timeInterval, 5000);
  assert.equal(o.deferredUpdatesInterval, 5000);
  assert.equal(o.accuracy, 4);
  assert.deepEqual(o.foregroundService, { notificationTitle: 'Tarvuz Pro', notificationBody: 'Вы на линии', notificationColor: '#0F4D2E' });
  assert.equal(await hub.hubHas('online'), true);
  assert.equal(await hub.hubHas('meter'), false);
});

test('a trip on the line: the service is never stopped at the end of the trip, the line goes on', async () => {
  const { hub, state } = phone();
  await hub.hubStart('online', ONLINE);
  await hub.hubStart('meter', METER);
  let o = state.tasks.get(HUB);
  assert.equal(o.timeInterval, 2000);
  assert.equal(o.deferredUpdatesInterval, 2000);
  assert.equal(o.accuracy, 6);
  assert.equal(o.foregroundService.notificationBody, 'Таксометр работает · Вы на линии');
  await hub.hubStop('meter');
  assert.deepEqual(state.calls.filter((c) => c[0] === 'stop'), [], 'the foreground service must not be stopped while the driver is on the line');
  o = state.tasks.get(HUB);
  assert.equal(o.timeInterval, 5000);
  assert.equal(o.accuracy, 4);
  assert.equal(o.foregroundService.notificationBody, 'Вы на линии');
  assert.equal(await hub.hubHas('meter'), false);
  assert.equal(await hub.hubHas('online'), true);
  await hub.hubStop('online');
  assert.equal(state.tasks.has(HUB), false);
});

test('the same need again does not restart the GPS request', async () => {
  const { hub, state } = phone();
  await hub.hubStart('online', ONLINE);
  await hub.hubStart('online', { ...ONLINE });
  await hub.hubStart('online', { ...ONLINE });
  assert.equal(state.calls.filter((c) => c[0] === 'start').length, 1);
  await hub.hubStart('online', { ...ONLINE, body: 'Siz liniyadasiz' });
  assert.equal(state.calls.filter((c) => c[0] === 'start').length, 2);
  assert.equal(state.tasks.get(HUB).foregroundService.notificationBody, 'Siz liniyadasiz');
});

test('every fix reaches the taximeter; the line gets them at its own slower rate', async () => {
  const { hub, state } = phone();
  const got = { meter: [], online: [] };
  hub.onFixes('meter', async (l) => void got.meter.push(...l));
  hub.onFixes('online', async (l) => void got.online.push(...l));
  await hub.hubStart('online', ONLINE);
  await hub.hubStart('meter', METER);
  const run = state.defined.get(HUB);
  for (let s = 0; s <= 60; s += 2) await run({ data: { locations: [fix(s)] } });
  assert.equal(got.meter.length, 31, 'the taximeter gets every fix');
  assert.equal(got.online.length, 16, 'the line: every 4 seconds out of fixes that come every 2');
  // a batch held back while the phone slept comes whole
  await run({ data: { locations: [fix(62), fix(64), fix(66)] } });
  assert.equal(got.meter.length, 34);
});

test('a courier shift beside a trip: the taximeter still counts on fixes every 2 seconds', async () => {
  const { hub, state } = phone();
  const got = { meter: [], courier: [], online: [] };
  for (const name of Object.keys(got)) hub.onFixes(name, async (l) => void got[name].push(...l));
  await hub.hubStart('online', ONLINE);
  await hub.hubStart('meter', METER);
  await hub.hubStart('courier', COURIER);
  const o = state.tasks.get(HUB);
  assert.equal(o.timeInterval, 1000);
  assert.equal(o.deferredUpdatesInterval, 0);
  assert.equal(o.foregroundService.notificationBody, 'Таксометр работает · Вы на линии · Отправляем местоположение');
  const run = state.defined.get(HUB);
  // one fix a second with the jitter a real receiver has
  const jitter = [0, 0.08, -0.06, 0.03, -0.09, 0.05, 0, -0.04, 0.07, -0.02];
  for (let s = 0; s < 120; s++) await run({ data: { locations: [fix(s + jitter[s % 10])] } });
  assert.equal(got.courier.length, 120);
  assert.equal(got.meter.length, 60, 'every other fix');
  const gaps = got.meter.slice(1).map((l, i) => (l.timestamp - got.meter[i].timestamp) / 1000);
  assert.ok(Math.min(...gaps) >= 1.8 && Math.max(...gaps) <= 2.2, `gaps ${Math.min(...gaps)}..${Math.max(...gaps)}`);
  assert.ok(got.online.length >= 24 && got.online.length <= 30, `the line got ${got.online.length}`);
  // the shift ends: the taximeter gets every fix again, at once
  await hub.hubStop('courier');
  assert.equal(state.tasks.get(HUB).timeInterval, 2000);
  const before = got.meter.length;
  await run({ data: { locations: [fix(121)] } });
  await run({ data: { locations: [fix(123)] } });
  assert.equal(got.meter.length, before + 2);
});

test('one part failing does not stop the others getting the fix', async () => {
  const { hub, state } = phone();
  const got = [];
  hub.onFixes('online', async () => {
    throw new Error('no network');
  });
  hub.onFixes('meter', async (l) => void got.push(...l));
  await hub.hubStart('online', ONLINE);
  await hub.hubStart('meter', METER);
  await state.defined.get(HUB)({ data: { locations: [fix(0)] } });
  assert.equal(got.length, 1);
});

test('the phone refuses to start the service: the part is not recorded, the others go on', async () => {
  const { hub, state } = phone();
  await hub.hubStart('online', ONLINE);
  state.failStart = new Error('ForegroundServiceStartNotAllowed');
  await assert.rejects(hub.hubStart('meter', METER), /ForegroundServiceStartNotAllowed/);
  state.failStart = null;
  assert.equal(await hub.hubHas('meter'), false);
  assert.equal(await hub.hubHas('online'), true);
  assert.equal(state.tasks.get(HUB).timeInterval, 5000);
  // and nothing at all running when the only part could not start
  const second = phone();
  second.state.failStart = new Error('no permission');
  await assert.rejects(second.hub.hubStart('meter', METER));
  second.state.failStart = null;
  assert.equal(await second.hub.hubHas('meter'), false);
  assert.equal(second.state.tasks.size, 0);
});

test('changes arriving together do not undo each other', async () => {
  const { hub, state } = phone();
  await hub.hubStart('meter', METER);
  await Promise.all([hub.hubStop('meter'), hub.hubStart('online', ONLINE), hub.hubStart('courier', COURIER)]);
  assert.equal(await hub.hubHas('meter'), false);
  assert.equal(await hub.hubHas('online'), true);
  assert.equal(await hub.hubHas('courier'), true);
  assert.equal(state.tasks.get(HUB).foregroundService.notificationBody, 'Вы на линии · Отправляем местоположение');
  assert.equal(state.tasks.get(HUB).timeInterval, 1000);
  // and the other way round, all at once
  await Promise.all([hub.hubStop('online'), hub.hubStop('courier'), hub.hubStart('meter', METER), hub.hubStop('meter')]);
  assert.equal(state.tasks.has(HUB), false);
  assert.equal(await hub.hubHas('meter'), false);
});

test('a trip and a line started by the earlier build are taken over, not lost', async () => {
  const { hub, state } = phone({ started: { 'tarvuz-taxi-meter': { timeInterval: 2000 }, 'tarvuz-taxi-online': { timeInterval: 5000 } } });
  const got = [];
  hub.onFixes('meter', async (l) => void got.push(...l));
  // until the app is opened, the old task keeps feeding the taximeter
  await state.defined.get('tarvuz-taxi-meter')({ data: { locations: [fix(0)] } });
  assert.equal(got.length, 1);
  assert.equal(await hub.hubHas('meter'), true);
  assert.equal(state.tasks.has('tarvuz-taxi-meter'), false);
  assert.equal(state.tasks.has('tarvuz-taxi-online'), false);
  assert.equal(state.tasks.get(HUB).timeInterval, 2000);
  assert.equal(await hub.hubHas('online'), true);
  // the screen then names the line in the driver's language
  await hub.hubStart('online', ONLINE);
  assert.equal(state.tasks.get(HUB).foregroundService.notificationBody, 'Taksometr · Вы на линии');
});

test('after a restart of the app the recorded parts are still there', async () => {
  const first = phone();
  await first.hub.hubStart('online', ONLINE);
  await first.hub.hubStart('meter', METER);
  const again = phone({ stored: Object.fromEntries(first.state.disk), started: Object.fromEntries(first.state.tasks) });
  assert.equal(await again.hub.hubHas('meter'), true);
  const got = [];
  again.hub.onFixes('meter', async (l) => void got.push(...l));
  await again.state.defined.get(HUB)({ data: { locations: [fix(0)] } });
  assert.equal(got.length, 1);
  await again.hub.hubStop('meter');
  assert.equal(again.state.tasks.get(HUB).timeInterval, 5000);
});

test('opening the app again does not touch a running service', async () => {
  const first = phone();
  await first.hub.hubStart('online', ONLINE);
  // a new start of the app: the same phone (disk and running task), fresh memory
  const again = phone({ stored: Object.fromEntries(first.state.disk), started: Object.fromEntries(first.state.tasks) });
  again.state.failStart = new Error('ForegroundServiceStartNotAllowed'); // any call to the phone would fail right now
  await again.hub.hubStart('online', { ...ONLINE });
  assert.deepEqual(again.state.calls, [], 'nothing is asked of the phone');
  assert.equal(await again.hub.hubHas('online'), true);
  // the driver switched the language while the phone refuses changes: the service goes on, the new text waits
  await again.hub.hubStart('online', { ...ONLINE, body: 'Siz liniyadasiz' });
  assert.equal(await again.hub.hubHas('online'), true);
  assert.equal(again.state.tasks.get(HUB).foregroundService.notificationBody, 'Вы на линии');
  assert.deepEqual(again.state.calls, []);
  again.state.failStart = null;
  again.state.appState('active');
  await again.hub.hubHas('online');
  assert.equal(again.state.tasks.get(HUB).foregroundService.notificationBody, 'Siz liniyadasiz');
});

test('a service left running for nobody is stopped', async () => {
  const { hub, state } = phone({ started: { [HUB]: { timeInterval: 2000 } } });
  await state.defined.get(HUB)({ data: { locations: [fix(0)] } });
  assert.equal(state.tasks.has(HUB), false);
  const other = phone({ started: { [HUB]: { timeInterval: 2000 } } });
  await other.hub.hubStop('online');
  assert.equal(other.state.tasks.has(HUB), false);
});

test('a change the phone refused in the background is applied when the app comes back', async () => {
  const { hub, state } = phone();
  await hub.hubStart('online', ONLINE);
  await hub.hubStart('meter', METER);
  state.failStart = new Error('ForegroundServiceStartNotAllowed');
  await hub.hubStop('meter'); // must not throw
  assert.equal(state.tasks.get(HUB).timeInterval, 2000, 'still the old rate');
  state.failStart = null;
  state.appState('background');
  state.appState('active');
  await hub.hubHas('online'); // waits for the queue
  assert.equal(state.tasks.get(HUB).timeInterval, 5000);
  assert.equal(state.tasks.get(HUB).foregroundService.notificationBody, 'Вы на линии');
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`ok   ${name}`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${name}\n     ${String(e && e.message).split('\n').join('\n     ')}`);
    }
  }
  console.log(`${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
