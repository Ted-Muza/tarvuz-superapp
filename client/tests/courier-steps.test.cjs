/**
 * Checks of src/kuryer/steps.ts: the rules of the courier's one-screen order (app/pro/courier/index.tsx): which step the
 * screen shows, which steps of the server a confirmation sends, where the courier is against the restaurant, what he takes
 * from the client, what the address and the people of the order read as.
 * Run: node tests/courier-steps.test.cjs
 */
const assert = require('node:assert/strict');
const { load, run } = require('./harness.cjs');

const S = load('kuryer/steps.ts', {});

/** An order as the server of Tarvuz Go gives it to a courier. */
const order = (over = {}) => ({
  id: 'o1',
  orderNumber: 104512,
  status: 'COURIER_ACCEPTED',
  source: 'MINI_APP',
  total: '85000.00',
  currency: 'UZS',
  paymentMethod: 'CASH',
  comment: null,
  deliveryComment: 'Навоий кўчаси, 12',
  deliveryLatitude: 40.82,
  deliveryLongitude: 69.21,
  partner: { name: 'Oshxona', phone: '+998901112233' },
  branch: { name: 'Oshxona', address: 'Мустақиллик, 5', phone: null, latitude: 40.81, longitude: 69.2 },
  client: { firstName: 'Азиз', lastName: null, phone: '+998935550011' },
  deliveryAddress: null,
  delivery: {},
  payment: { method: 'CASH', status: 'PENDING', cashGiven: null, cashChange: null },
  items: [
    { quantity: 2, product: { name: 'Плов' } },
    { quantity: 1, product: { name: 'Чай' } },
  ],
  ...over,
});

run([
  [
    'каждому состоянию заказа свой шаг на экране',
    () => {
      assert.equal(S.stageOf('ASSIGNED'), 'assigned');
      assert.equal(S.stageOf('COURIER_ACCEPTED'), 'toShop');
      // «забрал» и «в пути» для курьера один шаг: он везёт заказ клиенту
      assert.equal(S.stageOf('PICKED_UP'), 'toClient');
      assert.equal(S.stageOf('IN_DELIVERY'), 'toClient');
      assert.equal(S.stageOf('ARRIVED'), 'atClient');
      assert.equal(S.stageOf('DELIVERED'), 'done');
      for (const s of ['CANCELLED', 'FAILED']) assert.equal(S.stageOf(s), 'off');
      assert.deepEqual(['ASSIGNED', 'COURIER_ACCEPTED', 'PICKED_UP', 'IN_DELIVERY', 'ARRIVED'].map(S.isOpen), [true, true, true, true, true]);
      assert.deepEqual(['DELIVERED', 'CANCELLED', 'FAILED'].map(S.isOpen), [false, false, false]);
      assert.deepEqual(['assigned', 'toShop', 'toClient', 'atClient', 'done', 'off'].map(S.goalOf), ['accept', 'pickup', 'arrived', 'delivered', null, null]);
    },
  ],
  [
    'заказ, который сервер ещё переписывает на курьера, не считается отменённым',
    () => {
      // после «принять» в предложении заказ мгновение ещё «готов к доставке»: сервер пишет «назначен» и «принят» следом
      assert.equal(S.stageOf('READY_FOR_DELIVERY'), 'assigned');
      assert.equal(S.isOpen('READY_FOR_DELIVERY'), true);
      // состояние, которого эта сборка не знает: заказ остаётся на экране, а не объявляется оконченным
      assert.equal(S.stageOf('SOMETHING_NEW'), 'assigned');
      assert.equal(S.stageOf(undefined), 'assigned');
      // подтверждать в таком состоянии нечего: серверу ничего не уходит
      assert.deepEqual(S.actionsFor('READY_FOR_DELIVERY', 'accept'), []);
      assert.deepEqual(S.actionsFor('READY_FOR_DELIVERY', 'pickup'), []);
    },
  ],
  [
    'подтверждение курьера — шаги сервера по порядку: «забрал» сразу начинает доставку',
    () => {
      assert.deepEqual(S.actionsFor('ASSIGNED', 'accept'), ['accept']);
      assert.deepEqual(S.actionsFor('COURIER_ACCEPTED', 'pickup'), ['pickup', 'start']);
      assert.deepEqual(S.actionsFor('IN_DELIVERY', 'arrived'), ['arrived']);
      assert.deepEqual(S.actionsFor('ARRIVED', 'delivered'), ['delivered']);
    },
  ],
  [
    'шаг оборвался на полпути: следующее подтверждение доделывает пропущенное',
    () => {
      // «забрал» прошло, «в пути» нет (пропала связь): «я на месте» отправит оба недостающих шага
      assert.deepEqual(S.actionsFor('PICKED_UP', 'pickup'), ['start']);
      assert.deepEqual(S.actionsFor('PICKED_UP', 'arrived'), ['start', 'arrived']);
      assert.deepEqual(S.actionsFor('IN_DELIVERY', 'delivered'), ['arrived', 'delivered']);
      assert.deepEqual(S.actionsFor('PICKED_UP', 'delivered'), ['start', 'arrived', 'delivered']);
    },
  ],
  [
    'шаг уже сделан с другого телефона или диспетчером, заказ отменён: отправлять нечего',
    () => {
      assert.deepEqual(S.actionsFor('IN_DELIVERY', 'pickup'), []);
      assert.deepEqual(S.actionsFor('ARRIVED', 'arrived'), []);
      assert.deepEqual(S.actionsFor('DELIVERED', 'delivered'), []);
      assert.deepEqual(S.actionsFor('COURIER_ACCEPTED', 'accept'), []);
      for (const s of ['CANCELLED', 'FAILED', 'NEW', undefined]) assert.deepEqual(S.actionsFor(s, 'delivered'), []);
    },
  ],
  [
    'метры по прямой',
    () => {
      const shop = { lat: 40.81, lon: 69.2 };
      assert.equal(S.metres(shop, shop), 0);
      // 0,001° широты — 111 м
      assert.ok(Math.abs(S.metres(shop, { lat: 40.811, lon: 69.2 }) - 111) <= 1);
      // 0,01° долготы на этой широте — около 842 м
      assert.ok(Math.abs(S.metres(shop, { lat: 40.81, lon: 69.21 }) - 842) <= 3);
    },
  ],
  [
    'у заведения: как считает сервер (300 м для «забрал», 120 м «на месте», погрешность GPS в пользу курьера до 150 м)',
    () => {
      const shop = { lat: 40.81, lon: 69.2 };
      const at = (m, accuracy) => ({ lat: 40.81 + m / 111195, lon: 69.2, accuracy });
      assert.deepEqual(S.shopState(at(50, 10), shop), { metres: 50, near: true, canPick: true });
      assert.deepEqual(S.shopState(at(200, 10), shop), { metres: 200, near: false, canPick: true });
      assert.deepEqual(S.shopState(at(320, 10), shop), { metres: 320, near: false, canPick: false });
      // в помещении GPS врёт на 100 м: 380 м с такой погрешностью сервер ещё примет
      assert.deepEqual(S.shopState(at(380, 100), shop), { metres: 380, near: false, canPick: true });
      // но погрешность засчитывается не больше 150 м
      assert.equal(S.shopState(at(480, 400), shop).canPick, false);
      assert.equal(S.shopState(at(440, 400), shop).canPick, true);
      assert.equal(S.shopState(at(200, 100), shop).near, true);
    },
  ],
  [
    'нет своего места или у заведения нет точки на карте: расстояние неизвестно, ползунок не запрещён',
    () => {
      assert.deepEqual(S.shopState(null, { lat: 40.81, lon: 69.2 }), { metres: null, near: false, canPick: true });
      assert.deepEqual(S.shopState({ lat: 40.81, lon: 69.2 }, null), { metres: null, near: false, canPick: true });
    },
  ],
  [
    'оплата: наличные — сколько взять, с какой купюры и сколько сдачи',
    () => {
      assert.deepEqual(S.payOf(order()), { kind: 'cash', amount: 85000, given: null, change: null });
      assert.deepEqual(S.payOf(order({ payment: { method: 'CASH', status: 'PENDING', cashGiven: '100000.00', cashChange: '15000.00' } })), { kind: 'cash', amount: 85000, given: 100000, change: 15000 });
      // сервер знает только купюру: сдача считается
      assert.deepEqual(S.payOf(order({ payment: { method: 'CASH', status: 'PENDING', cashGiven: 200000 } })), { kind: 'cash', amount: 85000, given: 200000, change: 115000 });
      // купюра меньше суммы — это не сдача
      assert.deepEqual(S.payOf(order({ payment: { method: 'CASH', status: 'PENDING', cashGiven: 50000 } })), { kind: 'cash', amount: 85000, given: 50000, change: null });
      // записи об оплате нет вовсе: способ берётся из самого заказа
      assert.deepEqual(S.payOf(order({ payment: null })), { kind: 'cash', amount: 85000, given: null, change: null });
    },
  ],
  [
    'оплата: оплачено — ничего не брать; карта и онлайн без подтверждения — наличные не брать',
    () => {
      assert.deepEqual(S.payOf(order({ paymentMethod: 'ONLINE', payment: { method: 'ONLINE', status: 'PAID' } })), { kind: 'paid' });
      // наличный заказ, который уже отмечен оплаченным, тоже «оплачено»
      assert.deepEqual(S.payOf(order({ payment: { method: 'CASH', status: 'PAID' } })), { kind: 'paid' });
      assert.deepEqual(S.payOf(order({ paymentMethod: 'CARD', payment: { method: 'CARD', status: 'PENDING' } })), { kind: 'cashless', method: 'card' });
      assert.deepEqual(S.payOf(order({ paymentMethod: 'ONLINE', payment: null })), { kind: 'cashless', method: 'online' });
      assert.deepEqual(S.payOf(order({ paymentMethod: 'CRYPTO', payment: null })), { kind: 'cashless', method: 'other' });
    },
  ],
  [
    'вызов курьера заведением: цена по счётчику, блюд нет',
    () => {
      const call = order({ source: 'PARTNER_COURIER', items: [], total: '12000.00' });
      assert.equal(S.isCourierCall(call), true);
      assert.deepEqual(S.payOf(call), { kind: 'meter' });
      assert.equal(S.itemCount(call), 0);
      assert.equal(S.isCourierCall(order()), false);
      assert.equal(S.itemCount(order()), 3);
    },
  ],
  [
    'заведение: название, адрес, телефон и точка',
    () => {
      assert.deepEqual(S.shopOf(order()), { name: 'Oshxona', address: 'Мустақиллик, 5', phone: '+998901112233', point: { lat: 40.81, lon: 69.2 } });
      // у филиала своё имя и свой телефон
      const o = order({ branch: { name: 'Чилонзор', address: 'Бунёдкор, 1', phone: '+998712000000', latitude: null, longitude: null } });
      assert.deepEqual(S.shopOf(o), { name: 'Oshxona · Чилонзор', address: 'Бунёдкор, 1', phone: '+998712000000', point: null });
      // имя филиала уже содержит название заведения: не повторяется
      assert.equal(S.shopOf(order({ branch: { name: 'Oshxona Чилонзор' } })).name, 'Oshxona');
      assert.deepEqual(S.shopOf(order({ partner: null, branch: null })), { name: '', address: '', phone: null, point: null });
      // в предложении заведение лежит внутри филиала
      const offered = order({ partner: undefined, branch: { name: 'Марказ', address: 'Навоий, 1', latitude: 40.81, longitude: 69.2, partner: { name: 'Gusto', phone: '+998900000001' } } });
      assert.deepEqual(S.shopOf(offered), { name: 'Gusto · Марказ', address: 'Навоий, 1', phone: '+998900000001', point: { lat: 40.81, lon: 69.2 } });
    },
  ],
  [
    'клиент: кому отдать и кому звонить; заказ для другого человека; клиент из Telegram без телефона',
    () => {
      assert.deepEqual(S.clientOf(order()), { name: 'Азиз', phone: '+998935550011', forSomeoneElse: false });
      assert.deepEqual(S.clientOf(order({ receiverPhone: '+998977770000', receiverName: 'Мадина' })), { name: 'Мадина', phone: '+998977770000', forSomeoneElse: true });
      // получатель без имени: имя заказчика, телефон получателя
      assert.deepEqual(S.clientOf(order({ receiverPhone: '+998977770000' })), { name: 'Азиз', phone: '+998977770000', forSomeoneElse: true });
      assert.deepEqual(S.clientOf(order({ client: { firstName: 'Азиз', lastName: 'К.', phone: 'tg:12345' } })), { name: 'Азиз К.', phone: null, forSomeoneElse: false });
      assert.deepEqual(S.clientOf(order({ client: null })), { name: '', phone: null, forSomeoneElse: false });
    },
  ],
  [
    'адрес доставки: улица и дом крупно, квартира, подъезд и этаж под ними, слова клиента один раз',
    () => {
      // только текст адреса: он и есть главная строка, повторять его в примечании не нужно
      assert.deepEqual(S.dropOf(order(), true), { main: 'Навоий кўчаси, 12', details: '', note: '', point: { lat: 40.82, lon: 69.21 } });
      const full = order({
        deliveryComment: 'домофон не работает, позвоните',
        deliveryAddress: { label: 'Дом', district: 'Бўка', street: 'Навоий', house: '12', apartment: '17', entrance: '2', floor: '5', comment: 'код 1234' },
      });
      assert.deepEqual(S.dropOf(full, true), { main: 'Навоий, 12', details: 'кв. 17 · подъезд 2 · этаж 5', note: 'код 1234 · домофон не работает, позвоните', point: { lat: 40.82, lon: 69.21 } });
      assert.equal(S.dropOf(full, false).details, 'xon. 17 · kirish 2 · qavat 5');
      // точки на карте нет, адрес только названием
      assert.deepEqual(S.dropOf(order({ deliveryComment: null, deliveryLatitude: null, deliveryLongitude: null, deliveryAddress: { label: 'Офис' } }), true), { main: 'Офис', details: '', note: '', point: null });
      // сохранённый адрес: сервер сам складывает строку «улица, дом, кв., комментарий» — она не повторяется примечанием
      const saved = order({
        deliveryComment: 'Навоий, 12, кв. 17, код 1234',
        deliveryAddress: { street: 'Навоий', house: '12', apartment: '17', comment: 'код 1234' },
      });
      assert.deepEqual(S.dropOf(saved, true), { main: 'Навоий, 12', details: 'кв. 17', note: 'код 1234', point: { lat: 40.82, lon: 69.21 } });
      // одно и то же в двух полях говорится один раз
      assert.equal(S.dropOf(order({ deliveryComment: 'у ворот', deliveryAddress: { street: 'Навоий', house: '3', comment: 'у ворот' } }), true).note, 'у ворот');
    },
  ],
  [
    'ожидание у клиента считается от «я на месте»',
    () => {
      const at = new Date('2026-12-27T10:00:00Z').getTime();
      assert.equal(S.waitedS(order({ delivery: { arrivedAt: '2026-12-27T10:00:00Z' } }), at + 95_000), 95);
      assert.equal(S.waitedS(order({ delivery: {} }), at), 0);
      assert.equal(S.waitedS(order({ delivery: { arrivedAt: '2026-12-27T10:00:00Z' } }), at - 5000), 0); // часы телефона отстают
      assert.equal(S.WAIT_HINT_S, 600);
    },
  ],
  [
    'предложения: личное — на весь экран (то, что истекает раньше), свободные — списком, истёкшие не показываются',
    () => {
      const now = new Date('2026-12-27T10:00:00Z').getTime();
      const offer = (id, pool, inS) => ({ id, pool, expiresAt: new Date(now + inS * 1000).toISOString(), delivery: { order: order({ id }) } });
      const r = S.splitOffers([offer('pool-late', true, 50), offer('mine-late', false, 20), offer('gone', false, -1), offer('mine-soon', false, 8), offer('pool-soon', true, 15)], now);
      assert.equal(r.mine.id, 'mine-soon');
      assert.deepEqual(r.open.map((o) => o.id), ['pool-soon', 'pool-late']);
      assert.deepEqual(S.splitOffers([offer('p', true, 30)], now), { mine: null, open: [offer('p', true, 30)] });
      assert.deepEqual(S.splitOffers([], now), { mine: null, open: [] });
      assert.equal(S.secondsLeft(offer('x', false, 17).expiresAt, now), 17);
      assert.equal(S.secondsLeft(offer('x', false, -5).expiresAt, now), 0);
    },
  ],
  [
    'числа и слова',
    () => {
      assert.equal(S.money('85000.00'), '85 000');
      assert.equal(S.money(1234567), '1 234 567');
      assert.equal(S.money(900), '900');
      assert.equal(S.money(null), '—');
      assert.equal(S.money('abc'), '—');
      assert.equal(S.distanceText(1240, true), '1,2 км');
      assert.equal(S.distanceText(84, true), '80 м');
      assert.equal(S.distanceText(84, false), '80 m');
      assert.equal(S.distanceText(null, true), '');
      assert.equal(S.clock(75), '01:15');
      assert.equal(S.clock(0), '00:00');
    },
  ],
]);
