/**
 * Checks of src/kuryer/confirm.ts: what the phone sends when the courier confirms a step of the order — the steps of the
 * server in order, the road flushed before a step the server measures, the fresh position with "picked up".
 * Run: node tests/courier-confirm.test.cjs
 */
const assert = require('node:assert/strict');
const { load, run } = require('./harness.cjs');

function phone({ onShift = true, known = { latitude: 40.81, longitude: 69.2, accuracy: 12 }, fails = {} } = {}) {
  const log = [];
  const steps = load('kuryer/steps.ts', {});
  const confirm = load('kuryer/confirm.ts', {
    'expo-location': {
      Accuracy: { High: 4 },
      getLastKnownPositionAsync: async () => (known ? { coords: known } : null),
      getCurrentPositionAsync: async () => {
        log.push('gps');
        return known ? { coords: known } : new Promise(() => undefined);
      },
    },
    './api': {
      api: {
        post: async (path, body) => {
          log.push(body === undefined ? `POST ${path}` : `POST ${path} ${JSON.stringify(body)}`);
          const failure = fails[path];
          if (failure) throw failure;
        },
      },
    },
    './location': {
      isTracking: async () => onShift,
      flushTrack: async (ms) => {
        log.push(`flush ${ms}`);
        return true;
      },
    },
    './steps': steps,
  });
  return { log, confirm: confirm.confirm, sendStep: confirm.sendStep };
}

run([
  [
    '«забрал заказ»: дорога отправлена, место уходит вместе с шагом, сразу за ним «в пути»',
    async () => {
      const p = phone();
      const done = await p.confirm('o1', 'COURIER_ACCEPTED', 'pickup');
      assert.deepEqual(done, ['pickup', 'start']);
      assert.deepEqual(p.log, ['flush 8000', 'POST /orders/o1/pickup {"latitude":40.81,"longitude":69.2,"accuracy":12}', 'POST /orders/o1/start']);
    },
  ],
  [
    '«я на месте» и «доставил»: перед шагом уходит вся дорога (у «доставил» на это до 30 секунд), место отдельно не шлётся',
    async () => {
      const p = phone();
      assert.deepEqual(await p.confirm('o1', 'IN_DELIVERY', 'arrived'), ['arrived']);
      assert.deepEqual(await p.confirm('o1', 'ARRIVED', 'delivered'), ['delivered']);
      assert.deepEqual(p.log, ['flush 8000', 'POST /orders/o1/arrived', 'flush 30000', 'POST /orders/o1/delivered']);
    },
  ],
  [
    '«принять заказ» места не требует',
    async () => {
      const p = phone();
      assert.deepEqual(await p.confirm('o1', 'ASSIGNED', 'accept'), ['accept']);
      assert.deepEqual(p.log, ['POST /orders/o1/accept']);
    },
  ],
  [
    'не на смене пути нет: место сообщается по-старому перед шагом',
    async () => {
      const p = phone({ onShift: false });
      await p.confirm('o1', 'IN_DELIVERY', 'arrived');
      assert.deepEqual(p.log, ['POST /couriers/me/location {"latitude":40.81,"longitude":69.2,"accuracy":12}', 'POST /orders/o1/arrived']);
    },
  ],
  [
    '«в пути» не прошло после «забрал»: ошибка наружу, но экран знает, что «забрал» прошло',
    async () => {
      const lost = new Error('нет интернета');
      const p = phone({ fails: { '/orders/o1/start': lost } });
      const sent = [];
      await assert.rejects(p.confirm('o1', 'COURIER_ACCEPTED', 'pickup', (a) => sent.push(a)), lost);
      assert.deepEqual(sent, ['pickup']);
      // следующее подтверждение доделывает: «в пути», затем «на месте»
      const again = phone();
      assert.deepEqual(await again.confirm('o1', 'PICKED_UP', 'arrived'), ['start', 'arrived']);
      assert.deepEqual(again.log, ['POST /orders/o1/start', 'flush 8000', 'POST /orders/o1/arrived']);
    },
  ],
  [
    'сервер отказал в «забрал» (далеко от заведения): дальше ничего не шлётся',
    async () => {
      const far = new Error('Вы в 900 м от заведения');
      const p = phone({ fails: { '/orders/o1/pickup': far } });
      const sent = [];
      await assert.rejects(p.confirm('o1', 'COURIER_ACCEPTED', 'pickup', (a) => sent.push(a)), far);
      assert.deepEqual(sent, []);
      assert.equal(p.log.some((l) => l.includes('/start')), false);
    },
  ],
  [
    'шаг уже сделан (другой телефон, диспетчер): ничего не шлётся',
    async () => {
      const p = phone();
      assert.deepEqual(await p.confirm('o1', 'IN_DELIVERY', 'pickup'), []);
      assert.deepEqual(await p.confirm('o1', 'CANCELLED', 'delivered'), []);
      assert.deepEqual(p.log, []);
    },
  ],
  [
    'телефон не знает своего места: «забрал» всё равно уходит (решает сервер), без места в запросе',
    async () => {
      const p = phone({ known: null });
      const started = Date.now();
      await p.sendStep('o1', 'pickup');
      assert.ok(Date.now() - started >= 3500, 'ждёт свежее место не дольше нескольких секунд');
      assert.deepEqual(p.log, ['flush 8000', 'gps', 'POST /orders/o1/pickup']);
    },
  ],
]);
