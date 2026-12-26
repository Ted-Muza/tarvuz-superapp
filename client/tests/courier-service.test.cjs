/**
 * Checks of src/kuryer/location.ts: what the courier's shift does on every fix of the background location service
 * (the position for the dispatcher, new offers and their ring, stopping itself when the shift is over).
 * Run: node tests/courier-service.test.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const compile = (file) => ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const compiled = compile('kuryer/location.ts');

// the real "one request at a time" of the location service (the rest of that module is replaced by a stand-in)
const hub = { exports: {} };
new Function('require', 'module', 'exports', compile('location-hub.ts'))(
  (name) =>
    ({
      '@react-native-async-storage/async-storage': { __esModule: true, default: { getItem: async () => null, setItem: async () => undefined } },
      'expo-location': { Accuracy: {}, ActivityType: {} },
      'expo-task-manager': { defineTask: () => undefined },
      'react-native': { AppState: { addEventListener: () => undefined } },
    })[name],
  hub,
  hub.exports,
);
hub.oneAtATime = hub.exports.oneAtATime;

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function phone({ token = 'session', offers = [], status = 'ONLINE' } = {}) {
  const state = {
    token,
    offers,
    status,
    deliveries: [], // [orderId, status]
    orders: {}, // orderId -> status, or an ApiError
    meFails: null,
    appState: 'background',
    disk: new Map(),
    requests: [], // 'GET /couriers/me/offers', ...
    rings: [], // { title, body, data, trigger }
    hub: [], // ['start', name, need] | ['stop', name]
    handler: null,
    now: 1_700_000_000_000,
  };
  const api = {
    post: async (p, body) => {
      state.requests.push(`POST ${p}`);
      state.lastBody = body;
    },
    get: async (p) => {
      state.requests.push(`GET ${p}`);
      if (p === '/couriers/me/offers') {
        if (state.hang) await new Promise(() => undefined); // a connection that never answers
        return state.offers;
      }
      if (p === '/couriers/me') {
        if (state.meFails) throw state.meFails;
        return { status: state.status };
      }
      if (p === '/couriers/me/deliveries') return state.deliveries.map(([id, status]) => ({ order: { id, status, partner: { name: 'Gusto' } } }));
      if (p.startsWith('/orders/')) {
        const answer = state.orders[p.slice('/orders/'.length)];
        if (answer instanceof Error) throw answer;
        return { status: answer };
      }
      throw new Error(`unexpected ${p}`);
    },
  };
  const mocks = {
    '@react-native-async-storage/async-storage': {
      __esModule: true,
      default: { getItem: async (k) => state.disk.get(k) ?? null, setItem: async (k, v) => void state.disk.set(k, v), removeItem: async (k) => void state.disk.delete(k) },
    },
    'expo-location': {
      Accuracy: { Balanced: 3 },
      requestForegroundPermissionsAsync: async () => ({ granted: true }),
      getForegroundPermissionsAsync: async () => ({ granted: true }),
      getCurrentPositionAsync: async () => ({ coords: { latitude: 40.8, longitude: 69.2 } }),
    },
    'expo-notifications': {
      AndroidImportance: { MAX: 5 },
      AndroidNotificationVisibility: { PUBLIC: 1 },
      AndroidNotificationPriority: { MAX: 'max' },
      SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
      setNotificationChannelAsync: async (id, channel) => void (state.channel = { id, ...channel }),
      scheduleNotificationAsync: async (n) => void state.rings.push({ ...n.content, trigger: n.trigger }),
    },
    'react-native': { AppState: { get currentState() { return state.appState; } }, Platform: { OS: 'android' } },
    '@/go/web/storage': { hydrateStorage: async () => void (state.hydrated = true) },
    '@/location-hub': {
      oneAtATime: hub.oneAtATime,
      onFixes: (name, fn) => void (state.handler = fn),
      hubHas: async () => state.hub.some((h) => h[0] === 'start'),
      hubStart: async (name, need) => void state.hub.push(['start', name, need]),
      hubStop: async (name) => void state.hub.push(['stop', name]),
    },
    './api': { api, ApiError, getToken: () => state.token },
  };
  const module = { exports: {} };
  const realNow = Date.now;
  // the module reads the clock through Date.now: the test moves it
  const sandboxDate = class extends Date {};
  sandboxDate.now = () => state.now;
  new Function('require', 'module', 'exports', 'Date', compiled)(
    (name) => {
      if (!mocks[name]) throw new Error(`unexpected import ${name}`);
      return mocks[name];
    },
    module,
    module.exports,
    sandboxDate,
  );
  void realNow;
  const fix = () => [{ timestamp: state.now, coords: { latitude: 40.8, longitude: 69.2, accuracy: 6 } }];
  /** `seconds` of shift: one fix a second. */
  const run = async (seconds) => {
    for (let i = 0; i < seconds; i++) {
      state.now += 1000;
      await state.handler(fix());
      // the requests the fix started finish by themselves
      await new Promise((r) => setImmediate(r));
    }
  };
  return { courier: module.exports, state, run };
}

const offer = (id, pool = false) => ({ id, pool, delivery: { order: { total: '85000', branch: { partner: { name: 'Gusto' } } } } });
const count = (state, request) => state.requests.filter((r) => r === request).length;

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('on shift in the background: the position every second, offers every 2 seconds', async () => {
  const { state, run } = phone();
  await run(10);
  assert.equal(count(state, 'POST /couriers/me/location'), 10);
  assert.equal(count(state, 'GET /couriers/me/offers'), 5);
  assert.deepEqual(state.lastBody, { latitude: 40.8, longitude: 69.2, accuracy: 6 });
  assert.equal(state.hydrated, true, 'the session is read from the disk before anything is sent');
  assert.deepEqual(state.rings, []);
});

test('a new offer rings once, with the long sound, however long it stays', async () => {
  const { state, run } = phone({ offers: [offer('open-1', true), offer('mine-1')] });
  await run(20);
  assert.equal(state.rings.length, 1);
  assert.equal(state.rings[0].body, 'Gusto · 85000');
  assert.equal(state.rings[0].sound, 'offer_alert_long.wav');
  assert.deepEqual(state.rings[0].data, { type: 'courier', offerId: 'mine-1' }, 'a personal offer comes before an open one');
  assert.deepEqual(state.rings[0].trigger, { channelId: 'courier-offers' });
  assert.equal(state.channel.sound, 'offer_alert_long.wav');
  // the personal one is gone: the open order rings, once; then both come and go in turns without ringing again
  state.offers = [offer('open-1', true)];
  await run(6);
  assert.equal(state.rings.length, 2);
  state.offers = [offer('mine-1')];
  await run(4);
  state.offers = [offer('open-1', true)];
  await run(4);
  assert.equal(state.rings.length, 2);
  state.offers = [offer('mine-2')];
  await run(2);
  assert.equal(state.rings.length, 3);
});

test('the shift screen in front finds the offers itself; behind another screen or app the service does', async () => {
  const { courier, state, run } = phone({ offers: [offer('a')] });
  state.appState = 'active';
  courier.setShiftScreen(true);
  await run(10);
  assert.equal(count(state, 'GET /couriers/me/offers'), 0);
  assert.equal(count(state, 'POST /couriers/me/location'), 10, 'the position still goes');
  // the courier opened the taxi section: the app is on the screen, the shift screen is not
  courier.setShiftScreen(false);
  await run(4);
  assert.equal(count(state, 'GET /couriers/me/offers'), 2);
  assert.equal(state.rings.length, 1);
  // back on the shift screen, then the phone is locked with it open
  courier.setShiftScreen(true);
  state.offers = [offer('b')];
  await run(4);
  assert.equal(state.rings.length, 1);
  state.appState = 'background';
  await run(2);
  assert.equal(state.rings.length, 2);
});

test('the screen and the service ring once between them for the same offer', async () => {
  const { courier, state, run } = phone({ offers: [offer('a')] });
  await run(2);
  assert.equal(state.rings.length, 1);
  await courier.ringOnce('a', 'НОВЫЙ ЗАКАЗ', 'Gusto');
  assert.equal(state.rings.length, 1);
  await courier.ringOnce('b', 'НОВЫЙ ЗАКАЗ', 'Gusto');
  assert.equal(state.rings.length, 2);
});

test('the shift was ended without this phone: the service stops itself within a minute', async () => {
  const { courier, state, run } = phone();
  await courier.startLocationUpdates('Tarvuz Pro — курьер на смене', 'Отправляем ваше местоположение диспетчеру');
  assert.deepEqual(state.hub[0], ['start', 'courier', { title: 'Tarvuz Pro — курьер на смене', body: 'Отправляем ваше местоположение диспетчеру', everyMs: 1000, best: true, deferMs: 0 }]);
  await run(59);
  assert.equal(count(state, 'GET /couriers/me'), 0);
  await run(120);
  assert.equal(count(state, 'GET /couriers/me'), 2);
  assert.equal(state.hub.filter((h) => h[0] === 'stop').length, 0, 'on shift: goes on');
  state.status = 'OFFLINE';
  await run(60);
  assert.deepEqual(state.hub.at(-1), ['stop', 'courier']);
});

test('the session ran out or the courier signed out: no position is sent, the service stops', async () => {
  const expired = phone();
  expired.state.meFails = new ApiError(401, 'Unauthorized');
  await expired.run(1);
  assert.deepEqual(expired.state.hub.at(-1), ['stop', 'courier']);
  // no network is not a reason to stop
  const offline = phone();
  offline.state.meFails = new ApiError(0, 'no internet');
  await offline.run(61);
  assert.equal(offline.state.hub.length, 0);
  const signedOut = phone({ token: null });
  await signedOut.run(3);
  assert.deepEqual(signedOut.state.requests, []);
  assert.deepEqual(signedOut.state.hub, [['stop', 'courier'], ['stop', 'courier'], ['stop', 'courier']]);
});

test('an order the dispatcher gave rings; one the courier took himself does not', async () => {
  const { state, run } = phone();
  state.appState = 'active'; // whatever is on the screen, this is watched
  await run(1); // the first look: nothing to compare with
  assert.equal(count(state, 'GET /couriers/me/deliveries'), 1);
  state.deliveries = [['took-myself', 'ASSIGNED']];
  await run(15);
  state.deliveries = [['took-myself', 'COURIER_ACCEPTED']]; // accepted a moment later
  await run(15);
  assert.equal(state.rings.length, 0);
  state.deliveries = [['took-myself', 'COURIER_ACCEPTED'], ['from-dispatcher', 'ASSIGNED']];
  await run(15);
  assert.equal(state.rings.length, 0, 'not on the first sight');
  await run(15);
  assert.equal(state.rings.length, 1);
  assert.equal(state.rings[0].title, 'Sizga buyurtma biriktirildi · Вам назначен заказ');
  assert.deepEqual(state.rings[0].data, { type: 'courier', orderId: 'from-dispatcher' });
  await run(60);
  assert.equal(state.rings.length, 1, 'once');
});

test('an order cancelled or taken away rings; one the courier delivered does not', async () => {
  const { state, run } = phone();
  state.deliveries = [['a', 'PICKED_UP'], ['b', 'COURIER_ACCEPTED'], ['c', 'COURIER_ACCEPTED'], ['d', 'IN_DELIVERY']];
  await run(16);
  state.deliveries = [['d', 'IN_DELIVERY']];
  state.orders = { a: 'DELIVERED', b: 'CANCELLED', c: new ApiError(403, 'Forbidden') };
  await run(15);
  assert.deepEqual(state.rings.map((r) => [r.title, r.data.orderId]), [
    ['Buyurtma bekor qilindi · Заказ отменён', 'b'],
    ['Buyurtma sizdan olindi · Заказ снят с вас', undefined],
  ]);
  // no answer about a vanished order: asked again, rung for when the answer comes
  state.deliveries = [];
  state.orders = { d: new ApiError(0, 'no internet') };
  await run(15);
  assert.equal(state.rings.length, 2);
  state.orders = { d: 'CANCELLED' };
  await run(15);
  assert.equal(state.rings.length, 3);
  await run(30);
  assert.equal(state.rings.length, 3);
});

test('a new shift does not ring for what was left from the last one', async () => {
  const { courier, state, run } = phone();
  state.disk.set('kuryer.deliveries.v1', JSON.stringify({ old: { status: 'PICKED_UP', name: 'Gusto' } }));
  state.orders = { old: 'CANCELLED' };
  await courier.startLocationUpdates('title', 'body');
  await run(31);
  assert.equal(state.rings.length, 0);
});

test('a connection that hangs: the fixes are not held, and requests do not pile up', async () => {
  const { state } = phone({ offers: [offer('a')] });
  state.hang = true;
  const started = Date.now();
  for (let i = 0; i < 40; i++) {
    state.now += 1000;
    await state.handler([{ timestamp: state.now, coords: { latitude: 40.8, longitude: 69.2, accuracy: 6 } }]);
    await new Promise((r) => setImmediate(r));
  }
  assert.ok(Date.now() - started < 2000, 'handling a fix does not wait for the server');
  assert.equal(count(state, 'POST /couriers/me/location'), 40, 'the position goes on');
  assert.equal(count(state, 'GET /couriers/me/offers'), 3, 'one unanswered request at a time, a new one every 15 seconds');
  // the connection is back: the next request is answered and the offer rings
  state.hang = false;
  for (let i = 0; i < 16; i++) {
    state.now += 1000;
    await state.handler([{ timestamp: state.now, coords: { latitude: 40.8, longitude: 69.2, accuracy: 6 } }]);
    await new Promise((r) => setImmediate(r));
  }
  assert.equal(state.rings.length, 1);
});

test('the ring check of the profile comes in 8 seconds on the offers channel', async () => {
  const { courier, state } = phone();
  await courier.ring('НОВЫЙ ЗАКАЗ', 'Проверить уведомления', {}, 8);
  assert.deepEqual(state.rings[0].trigger, { type: 'timeInterval', seconds: 8, channelId: 'courier-offers' });
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`ok   ${name}`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${name}\n     ${String(e && e.stack).split('\n').slice(0, 12).join('\n     ')}`);
    }
  }
  console.log(`${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
