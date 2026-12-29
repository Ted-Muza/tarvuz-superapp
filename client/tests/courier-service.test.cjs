/**
 * Checks of src/kuryer/location.ts and src/kuryer/notify.ts: what the courier's shift does on every fix of the background
 * location service (the road, new offers, what happens to his orders, stopping itself when the shift is over) and that
 * the phone rings once — together with the server's push where there is one.
 * Run: node tests/courier-service.test.cjs
 */
const assert = require('node:assert/strict');
const { load, storage } = require('./harness.cjs');

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function phone({ token = 'session', offers = [], status = 'ONLINE', push = null, disk = undefined, card = false } = {}) {
  const store = storage(disk); // the same disk again: the app was restarted (its memory is empty, its storage is not)
  if (push) store.disk.set('kuryer.push.v1', push);
  const state = {
    token,
    offers,
    status,
    deliveries: [], // [orderId, status]
    orders: {}, // orderId -> status, or an ApiError
    meFails: null,
    hang: false,
    appState: 'background',
    disk: store.disk,
    requests: [], // 'GET /couriers/me/offers', ...
    cards: [],
    stops: [],
    rings: [], // { title, body, data, sound, trigger }
    dismissed: [],
    shade: [], // what lies in the notification shade: { title, at, data? }
    channels: {},
    deleted: [],
    hub: [], // ['start', name, need] | ['stop', name]
    track: { fixes: 0, points: [], sends: 0, flushes: 0, last: null, forgets: 0, kept: [], speeds: [], times: [] },
    handler: null,
    now: 1_800_000_000_000,
  };
  const api = {
    post: async (p) => void state.requests.push(`POST ${p}`),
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
      if (p === '/couriers/me/deliveries') return state.deliveries.map(([id, s]) => ({ order: { id, status: s, partner: { name: 'Gusto' } } }));
      if (p.startsWith('/orders/')) {
        const answer = state.orders[p.slice('/orders/'.length)];
        if (answer instanceof Error) throw answer;
        return { status: answer };
      }
      throw new Error(`unexpected ${p}`);
    },
  };
  // the module reads the clock through Date.now: the test moves it
  const FakeDate = class extends Date {};
  FakeDate.now = () => state.now;
  const notifications = {
    AndroidImportance: { MAX: 5 },
    AndroidNotificationVisibility: { PUBLIC: 1 },
    AndroidNotificationPriority: { MAX: 'max' },
    SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
    setNotificationChannelAsync: async (id, channel) => void (state.channels[id] = channel),
    deleteNotificationChannelAsync: async (id) => void state.deleted.push(id),
    scheduleNotificationAsync: async (n) => void state.rings.push({ ...n.content, trigger: n.trigger }),
    dismissNotificationAsync: async (id) => void state.dismissed.push(id),
    getPresentedNotificationsAsync: async () => state.shade.map((n) => ({ date: n.at, request: { identifier: n.id, content: { title: n.title, data: n.data ?? {} } } })),
  };
  const rn = { AppState: { get currentState() { return state.appState; } }, Platform: { OS: 'android' } };
  const hub = load('location-hub.ts', {
    '@react-native-async-storage/async-storage': storage().module,
    'expo-location': { Accuracy: {}, ActivityType: {} },
    'expo-task-manager': { defineTask: () => undefined },
    'react-native': { AppState: { addEventListener: () => undefined } },
  });
  // the card over other apps (Android's own part): what it was told to show and when to fall silent
  const offerAlert = {
    offerCard: card,
    inRussian: () => true,
    showOffer: (o) => void (state.cards.some((x) => x.id === o.id) || state.cards.push(o)),
    offerLanguage: () => undefined,
    stopOffer: (id = null) => void state.stops.push(id),
  };
  const notify = load('kuryer/notify.ts', { '@react-native-async-storage/async-storage': store.module, 'expo-notifications': notifications, 'react-native': rn, '@/offer-alert': offerAlert }, { Date: FakeDate });
  const alert = load('kuryer/alert.ts', { 'react-native': { Vibration: { vibrate() {} } }, './api': { api, apiBaseUrl: () => 'https://api', getToken: () => state.token }, './clock': { clockOffset: () => 0 }, './notify': notify, './steps': load('kuryer/steps.ts', {}), '@/offer-alert': offerAlert }, { Date: FakeDate });
  const courier = load(
    'kuryer/location.ts',
    {
      '@react-native-async-storage/async-storage': store.module,
      'expo-location': {
        Accuracy: { Balanced: 3 },
        requestForegroundPermissionsAsync: async () => ({ granted: true }),
        getForegroundPermissionsAsync: async () => ({ granted: true }),
        getCurrentPositionAsync: async () => ({ coords: { latitude: 40.8, longitude: 69.2, accuracy: 9 } }),
      },
      'react-native': rn,
      '@/go/web/storage': { hydrateStorage: async () => void (state.hydrated = true) },
      '@/location-hub': {
        oneAtATime: hub.oneAtATime, // the real "one request at a time"
        onFixes: (name, fn) => void (state.handler = fn),
        hubHas: async () => state.hub.some((h) => h[0] === 'start') && state.hub.at(-1)[0] !== 'stop',
        hubStart: async (name, need) => void state.hub.push(['start', name, need]),
        hubStop: async (name) => void state.hub.push(['stop', name]),
      },
      './api': { api, ApiError, getToken: () => state.token },
      './clock': { clockOffset: () => 0, restoreClock: async () => void (state.clockRestored = true) },
      './notify': notify,
      './alert': alert,
      '@/offer-alert': offerAlert,
      // the road itself is checked in courier-track.test.cjs: here only that every fix reaches it
      './track': {
        // the time of a fix is checked in courier-track.test.cjs: here the receiver's stamp is passed on with the clock
        fixTime: (stamp, now, offset) => {
          state.track.times.push([stamp, now, offset]);
          return stamp;
        },
        sift: (road, fixes) => {
          state.track.fixes += fixes.length;
          state.track.kept.push(road.kept); // where the road stood when these fixes came
          state.track.speeds.push(...fixes.map((f) => f.speed));
          const kept = fixes.filter((f) => !f.mocked);
          road.mocked += fixes.length - kept.length;
          return kept.map((f) => ({ at: f.t, latitude: f.latitude, longitude: f.longitude, accuracy: f.accuracy }));
        },
        add: async (points) => void state.track.points.push(...points),
        lastPoint: async () => state.track.last,
        forget: async () => {
          state.track.forgets++;
          state.track.last = null;
        },
        clear: async () => {
          state.track.clears = (state.track.clears ?? 0) + 1;
          state.track.points = [];
        },
        send: async () => void state.track.sends++,
        flush: async () => {
          state.track.flushes++;
          return true;
        },
      },
    },
    { Date: FakeDate },
  );
  const fix = (extra = {}) => [{ timestamp: state.now, coords: { latitude: 40.8, longitude: 69.2, accuracy: 6, speed: 7.5 }, ...extra }];
  /** `seconds` of shift: one fix a second; the requests a fix started finish by themselves. */
  const run = async (seconds, extra) => {
    for (let i = 0; i < seconds; i++) {
      state.now += 1000;
      await state.handler(fix(extra));
      await new Promise((r) => setImmediate(r));
    }
  };
  return { courier, notify, alert, state, run };
}

const offer = (id, pool = false) => ({ id, pool, expiresAt: new Date(1_800_000_000_000 + 60_000).toISOString(), courierPay: 9000, delivery: { order: { id: `o-${id}`, total: '85000', branch: { partner: { name: 'Gusto' } } } } });
const count = (state, request) => state.requests.filter((r) => r === request).length;
const serverPush = (state, title = '🛵 Новый заказ', secondsAgo = 0) => state.shade.push({ title, at: state.now - secondsAgo * 1000 });

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('on shift in the background: every fix goes to the road, offers are asked for every 2 seconds', async () => {
  const { state, run } = phone();
  await run(10);
  assert.equal(state.track.fixes, 10);
  assert.equal(state.track.points.length, 10);
  assert.equal(state.track.sends, 10, 'the road is offered to the network with every fix (the track itself spaces the requests)');
  assert.equal(count(state, 'POST /couriers/me/location'), 0, 'no single positions any more');
  assert.equal(count(state, 'GET /couriers/me/offers'), 5);
  assert.deepEqual([...new Set(state.track.speeds)], [7.5], 'with the speed the receiver itself reports');
  assert.deepEqual(state.track.times.at(-1), [state.now, state.now, 0], 'and its time weighed against the phone\'s clock');
  assert.equal(state.hydrated, true, 'the session is read from the disk before anything is sent');
  assert.equal(state.clockRestored, true);
  assert.deepEqual(state.rings, []);
});

test('a new offer rings once, with the long sound, however long it stays', async () => {
  const { state, run } = phone({ offers: [offer('open-1', true), offer('mine-1')] });
  await run(20);
  assert.equal(state.rings.length, 1);
  assert.equal(state.rings[0].body, 'Gusto · 85000');
  assert.equal(state.rings[0].sound, 'offer_alert_long.wav');
  assert.deepEqual(state.rings[0].data, { type: 'courier', offerId: 'mine-1' }, 'a personal offer comes before an open one');
  assert.deepEqual(state.rings[0].trigger, { channelId: 'new-orders-v2' });
  assert.equal(state.channels['new-orders-v2'].sound, 'offer_alert_long.wav');
  assert.equal(state.channels['order-cancelled-v2'].sound, 'order_cancelled.wav');
  assert.equal(state.channels.urgent, undefined, 'the channel that got the ring of a new order in the earlier builds is not made again');
  assert.equal(state.channels.orders.sound, 'default');
  assert.deepEqual(state.deleted, ['urgent', 'order-cancelled-v2'.replace('v2', 'v1'), 'courier-offers'], 'the channel of the first test builds is removed');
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
  assert.equal(state.track.points.length, 10, 'the road still goes');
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
  const { notify, state, run } = phone({ offers: [offer('a')] });
  await run(2);
  assert.equal(state.rings.length, 1);
  await notify.offerNoticed('a', 'НОВЫЙ ЗАКАЗ', 'Gusto', state.now);
  assert.equal(state.rings.length, 1);
  await notify.offerNoticed('b', 'НОВЫЙ ЗАКАЗ', 'Gusto', state.now);
  assert.equal(state.rings.length, 2);
});

test('with the card of our own: shown over other apps, rings until answered, falls silent when the offer is gone', async () => {
  const { state, run } = phone({ card: true, push: 'fcm-address', offers: [offer('a')] });
  await run(6);
  assert.equal(state.rings.length, 0, 'no second ring beside it');
  assert.equal(state.cards.length, 1);
  const c = state.cards[0];
  assert.deepEqual([c.id, c.sum, c.place, c.insist, c.card], ['go:a', '9 000 сум', 'Gusto', true, true]);
  assert.equal(c.acceptUrl, 'tarvuzpro://pro/courier?accept=a');
  assert.equal(c.declineUrl, 'https://api/couriers/offers/a/respond');
  assert.deepEqual(state.stops, []);
  state.offers = []; // another courier was first, or the time ran out
  await run(2);
  assert.deepEqual(state.stops, ['go:a']);
  // free for everybody: once, and not for longer than 25 seconds
  state.offers = [offer('b', true)];
  await run(2);
  assert.equal(state.cards[1].insist, false);
  assert.ok(state.cards[1].expiresAt <= state.now + 25000);
});

test('the dispatcher gives an order: the same card over other apps, with "open"; while the app is in front only the sound', async () => {
  const { state, run } = phone({ card: true });
  await run(1);
  state.deliveries = [['given', 'COURIER_ACCEPTED']];
  await run(6);
  assert.equal(state.rings.length, 0, 'no ordinary notification beside the card');
  assert.deepEqual(state.cards.map((c) => [c.id, c.sound, c.given, c.card, c.insist, c.acceptUrl]), [['given:given', 'given', true, true, true, 'tarvuzpro://pro/courier?order=given']]);
  state.appState = 'active';
  state.deliveries.push(['second', 'COURIER_ACCEPTED']);
  await run(6);
  assert.deepEqual([state.cards[1].card, state.cards[1].insist], [false, false]);
});

test('a cancelled order is said once by the screen and the service together, and does not silence a new one that rings', async () => {
  const { alert, state, run } = phone({ card: true });
  state.deliveries = [['a', 'COURIER_ACCEPTED']];
  await run(16);
  await alert.notifyGone('Заказ отменён', '№ 1', 'a'); // the screen saw it first
  state.deliveries = [];
  state.orders = { a: 'CANCELLED' };
  await run(30);
  assert.equal(state.rings.length, 1);
  assert.equal(state.rings[0].sound, 'order_cancelled.wav');
  assert.deepEqual(state.stops, []);
});

// ---- with a push from the server on this phone

test('with a push: the push rings, the phone does not ring a second time', async () => {
  const { state, run } = phone({ push: 'fcm-address', offers: [] });
  await run(4);
  state.offers = [offer('a')];
  serverPush(state); // the server's push is in the shade as the service first sees the offer
  await run(30);
  assert.equal(state.rings.length, 0);
  // the push came a moment before the service saw the offer, and the courier has already swiped it away
  const second = phone({ push: 'fcm-address', offers: [] });
  await second.run(2);
  second.notify.notePush('🛵 Свободный заказ', second.state.now); // shown while the app was open
  second.state.offers = [offer('b', true)];
  await second.run(30);
  assert.equal(second.state.rings.length, 0);
});

test('with a push that does not come: the phone rings itself after 5 seconds, once', async () => {
  const { state, run } = phone({ push: 'fcm-address', offers: [offer('a')] });
  await run(4);
  assert.equal(state.rings.length, 0, 'the push is given its time');
  await run(4);
  assert.equal(state.rings.length, 1);
  assert.deepEqual(state.rings[0].data, { type: 'courier', offerId: 'a' });
  await run(30);
  assert.equal(state.rings.length, 1);
});

test('a push for an earlier offer does not stand for a new one', async () => {
  const { state, run } = phone({ push: 'fcm-address', offers: [] });
  serverPush(state, '🛵 Новый заказ', 0); // rang for an offer that is gone by now
  await run(40);
  state.offers = [offer('later')];
  await run(8);
  assert.equal(state.rings.length, 1, 'its own push did not come: the phone rings');
});

test('a tapped push counts: the courier opened the app from it', async () => {
  const { notify, state, run } = phone({ push: 'fcm-address', offers: [offer('a')] });
  await run(2);
  notify.notePushTapped(state.now);
  await run(20);
  assert.equal(state.rings.length, 0);
});

test('our own ring in the shade is not taken for a push', async () => {
  const { state, run } = phone({ push: 'fcm-address', offers: [offer('a')] });
  state.shade.push({ title: '🛵 looks like one', at: state.now, data: { type: 'courier' } });
  await run(8);
  assert.equal(state.rings.length, 1);
});

// ---- what happens to his orders

test('an order the dispatcher gave rings at once; one the courier took himself does not', async () => {
  const { courier, state, run } = phone();
  state.appState = 'active'; // whatever is on the screen, this is watched
  await run(1); // the first look: nothing to compare with
  assert.equal(count(state, 'GET /couriers/me/deliveries'), 1);
  // he answers "yes" to an offer on the screen: said to the service before the answer goes to the server
  await courier.willTake('took-myself', 'Gusto');
  state.deliveries = [['took-myself', 'ASSIGNED']];
  await run(15);
  state.deliveries = [['took-myself', 'COURIER_ACCEPTED']]; // accepted a moment later
  await run(15);
  assert.equal(state.rings.length, 0);
  // the dispatcher puts an order on him: the server accepts it for him at once, so it never waits for his "accept"
  state.deliveries = [['took-myself', 'COURIER_ACCEPTED'], ['from-dispatcher', 'COURIER_ACCEPTED']];
  await run(15);
  assert.equal(state.rings.length, 1, 'on the first sight');
  assert.equal(state.rings[0].title, 'Sizga buyurtma biriktirildi · Вам назначен заказ');
  assert.deepEqual(state.rings[0].data, { type: 'courier', orderId: 'from-dispatcher' });
  await run(60);
  assert.equal(state.rings.length, 1, 'once');
});

test('another courier\'s order passed to him on the way rings too', async () => {
  const { state, run } = phone();
  state.deliveries = [['mine', 'IN_DELIVERY']];
  await run(16);
  state.deliveries = [['mine', 'IN_DELIVERY'], ['passed-on', 'PICKED_UP']];
  await run(15);
  assert.deepEqual(state.rings.map((r) => [r.title, r.data.orderId]), [['Sizga buyurtma biriktirildi · Вам назначен заказ', 'passed-on']]);
});

test('an order left waiting for his "accept" rings once, also when it was first seen that way', async () => {
  const { state, run } = phone();
  state.deliveries = [['waits', 'ASSIGNED']];
  await run(2); // the first look of the shift: remembered, not rung for
  assert.equal(state.rings.length, 0);
  await run(15); // still waiting at the next look
  assert.equal(state.rings.length, 1);
  assert.deepEqual(state.rings[0].data, { type: 'courier', orderId: 'waits' });
  await run(60);
  assert.equal(state.rings.length, 1, 'once');
});

test('an offer he answered and did not get: nothing is said, neither "given" nor "taken away"', async () => {
  const { courier, state, run } = phone();
  await run(16); // the service has looked once: there is something to compare with
  await courier.willTake('lost-race', 'Gusto'); // another courier was first: the order never becomes his
  state.orders = { 'lost-race': new ApiError(403, 'Forbidden') };
  await run(200);
  assert.deepEqual(state.rings, []);
  assert.equal(count(state, 'GET /orders/lost-race'), 0, 'not even asked about');
  assert.deepEqual(JSON.parse(state.disk.get('kuryer.deliveries.v1')), {}, 'and forgotten');
  // the same order given to him by the dispatcher later is news again
  state.deliveries = [['lost-race', 'COURIER_ACCEPTED']];
  await run(15);
  assert.equal(state.rings.length, 1);
});

test('the service was looking at his deliveries at the very moment he answered: its list written over the mark does not make it ring', async () => {
  const { courier, state, run } = phone();
  await run(16);
  await courier.willTake('raced', 'Gusto');
  // what a look that had read the list a moment earlier leaves on the disk: the list without the mark
  state.disk.set('kuryer.deliveries.v1', JSON.stringify({}));
  state.deliveries = [['raced', 'COURIER_ACCEPTED']];
  await run(30);
  assert.deepEqual(state.rings, []);
});

test('the app was restarted between his answer and the next look: the mark is on the disk, no ring', async () => {
  const first = phone();
  await first.run(16);
  await first.courier.willTake('kept', 'Gusto');
  const again = phone({ disk: first.state.disk });
  again.state.deliveries = [['kept', 'COURIER_ACCEPTED']];
  await again.run(30);
  assert.deepEqual(again.state.rings, []);
  // and what the dispatcher gives after it still rings
  again.state.deliveries = [['kept', 'COURIER_ACCEPTED'], ['given', 'COURIER_ACCEPTED']];
  await again.run(15);
  assert.deepEqual(again.state.rings.map((r) => r.data.orderId), ['given']);
});

test('he takes an offer before the service has looked at his deliveries: still no ring for it', async () => {
  const { courier, state, run } = phone();
  await courier.willTake('early', 'Gusto');
  state.deliveries = [['early', 'COURIER_ACCEPTED']];
  await run(40);
  assert.deepEqual(state.rings, []);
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
  assert.deepEqual(state.rings.map((r) => [r.sound, r.trigger.channelId]), [['order_cancelled.wav', 'order-cancelled-v2'], ['order_cancelled.wav', 'order-cancelled-v2']], 'not the ring of a new order');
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

test('with a push: a cancelled order is said with its own sound all the same (the push has only the ordinary one)', async () => {
  const { state, run } = phone({ push: 'fcm-address' });
  state.deliveries = [['a', 'COURIER_ACCEPTED'], ['b', 'COURIER_ACCEPTED']];
  await run(16);
  state.deliveries = [['b', 'COURIER_ACCEPTED']];
  state.orders = { a: 'CANCELLED' };
  serverPush(state, 'Tarvuz'); // "order … was cancelled", from the server
  await run(15);
  assert.equal(state.rings.length, 1);
  // ten minutes later another one is cancelled and no push comes for it: the phone says it
  state.shade = [];
  await run(600);
  state.deliveries = [];
  state.orders = { b: 'CANCELLED' };
  await run(15);
  assert.equal(state.rings.length, 2);
  assert.equal(state.rings[0].title, 'Buyurtma bekor qilindi · Заказ отменён');
});

test('a new shift does not ring for what was left from the last one', async () => {
  const { courier, state, run } = phone();
  state.disk.set('kuryer.deliveries.v1', JSON.stringify({ old: { status: 'PICKED_UP', name: 'Gusto' } }));
  state.orders = { old: 'CANCELLED' };
  await courier.startLocationUpdates('title', 'body');
  await run(31);
  assert.equal(state.rings.length, 0);
});

// ---- the shift itself

test('the shift starts: the service at the taximeter\'s accuracy, one position at once', async () => {
  const { courier, state } = phone();
  await courier.startLocationUpdates('Tarvuz Pro — курьер на смене', 'Отправляем ваше местоположение диспетчеру');
  assert.deepEqual(state.hub[0], ['start', 'courier', { title: 'Tarvuz Pro — курьер на смене', body: 'Отправляем ваше местоположение диспетчеру', everyMs: 1000, best: true, deferMs: 0 }]);
  assert.equal(count(state, 'POST /couriers/me/location'), 1);
  assert.equal(await courier.isTracking(), true);
  assert.equal(state.track.forgets, 1, 'a new shift: the road starts from its own first fix');
  // the screens call it again on every opening: the running service is not asked for a second "first position"
  await courier.startLocationUpdates('Tarvuz Pro — курьер на смене', 'Отправляем ваше местоположение диспетчеру');
  assert.equal(count(state, 'POST /couriers/me/location'), 1);
  assert.equal(state.track.forgets, 1, 'and the road of a shift that is running is left alone');
});

test('the phone restarted the service in the middle of a shift: the road goes on from its last point', async () => {
  const { state, run } = phone();
  // what the run before this one left on the disk, half a minute ago
  const before = { at: state.now - 30_000, latitude: 40.81, longitude: 69.21, accuracy: 5 };
  state.track.last = before;
  await run(3);
  assert.deepEqual(state.track.kept[0], before, 'the first fix is weighed against the road so far, not taken as it is');
  assert.equal(state.track.forgets, 0);

  // …but not from a point of long ago: the courier may be anywhere by now
  const later = phone();
  later.state.track.last = { ...before, at: later.state.now - 11 * 60_000 };
  await later.run(1);
  assert.equal(later.state.track.kept[0], null);
});

test('the shift ends: the road still on the phone goes to the server', async () => {
  const { courier, state, run } = phone();
  await courier.startLocationUpdates('t', 'b');
  await run(5);
  await courier.stopLocationUpdates();
  assert.deepEqual(state.hub.at(-1), ['stop', 'courier']);
  assert.equal(state.track.flushes, 1);
  assert.equal(state.track.forgets, 2, 'at the start and at the end: the next shift does not go on from this road');
  assert.equal(await courier.isTracking(), false);
  assert.equal(await courier.flushTrack(), true);
});

test('signing out: what could not be sent is dropped, so the next courier on this phone does not send it as his own', async () => {
  const { courier, state, run } = phone();
  await courier.startLocationUpdates('t', 'b');
  await run(5);
  assert.equal(state.track.points.length, 5);
  await courier.stopLocationUpdates(); // sends what it can while the session stands
  await courier.dropTrack();
  assert.equal(state.track.points.length, 0);
  assert.equal(state.track.clears, 1);
  assert.equal(state.track.last, null);
});

test('the shift was ended without this phone: the service stops itself within a minute', async () => {
  const { courier, state, run } = phone();
  await courier.startLocationUpdates('t', 'b');
  await run(59);
  assert.equal(count(state, 'GET /couriers/me'), 0);
  await run(120);
  assert.equal(count(state, 'GET /couriers/me'), 2);
  assert.equal(state.hub.filter((h) => h[0] === 'stop').length, 0, 'on shift: goes on');
  state.status = 'OFFLINE';
  await run(60);
  assert.deepEqual(state.hub.at(-1), ['stop', 'courier']);
});

test('the session ran out or the courier signed out: nothing is sent, the service stops', async () => {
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
  assert.equal(signedOut.state.track.fixes, 0);
  assert.deepEqual(signedOut.state.hub, [['stop', 'courier'], ['stop', 'courier'], ['stop', 'courier']]);
});

test('a mock-location app: its fixes are not on the road, and the courier is told why, not more than every ten minutes', async () => {
  const { state, run } = phone();
  await run(120, { mocked: true });
  assert.equal(state.track.points.length, 0);
  assert.equal(state.rings.length, 1);
  assert.equal(state.rings[0].title, 'GPS soxtalashtirilmoqda · Подмена GPS');
  assert.deepEqual(state.rings[0].trigger, { channelId: 'orders' }, 'a note, not the long ring');
  await run(600, { mocked: true });
  assert.equal(state.rings.length, 2);
});

test('a connection that hangs: the fixes are not held, and requests do not pile up', async () => {
  const { state, run } = phone({ offers: [offer('a')] });
  state.hang = true;
  const started = Date.now();
  await run(40);
  assert.ok(Date.now() - started < 2000, 'handling a fix does not wait for the server');
  assert.equal(state.track.points.length, 40, 'the road goes on');
  assert.equal(count(state, 'GET /couriers/me/offers'), 3, 'one unanswered request at a time, a new one every 15 seconds');
  // the connection is back: the next request is answered and the offer rings
  state.hang = false;
  await run(16);
  assert.equal(state.rings.length, 1);
});

test('the ring check of the profile comes in 8 seconds on the loud channel', async () => {
  const { notify, state } = phone();
  await notify.ring('НОВЫЙ ЗАКАЗ', 'Проверить уведомления', {}, 8);
  assert.deepEqual(state.rings[0].trigger, { type: 'timeInterval', seconds: 8, channelId: 'new-orders-v2' });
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
