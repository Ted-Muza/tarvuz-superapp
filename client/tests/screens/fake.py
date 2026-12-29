"""
A stand-in for the Tarvuz Go server (and for the route of the taxi server) that the courier screens of Tarvuz Pro are checked
against in a browser (check.py). It keeps a courier's offers and orders in memory and answers the requests the screens make,
the way the real server does: the order of the steps, "picked up" only near the restaurant, an order that is still being
written over to the courier for a moment after he takes an offer.

Every name, phone and address here is made up.
"""
import json, re, time
from urllib.parse import urlparse, parse_qs

SHOP = (40.8112, 69.1985)
DOOR = (40.8236, 69.2147)

def iso(ts=None):
    return time.strftime('%Y-%m-%dT%H:%M:%S', time.gmtime(ts or time.time())) + '.000Z'

def order(oid, number, **over):
    o = {
        'id': oid, 'orderNumber': number, 'posNumber': '47', 'status': 'READY_FOR_DELIVERY', 'source': 'MINI_APP',
        'total': '86000.00', 'currency': 'UZS', 'paymentMethod': 'CASH', 'comment': 'Позвоните, когда подъедете',
        'deliveryComment': 'Навоий, 12, кв. 17, домофон 17К', 'deliveryLatitude': DOOR[0], 'deliveryLongitude': DOOR[1],
        'receiverPhone': None, 'receiverName': None, 'distanceKm': '2.4', 'deliveryFeeWaived': '0', 'createdAt': iso(time.time() - 900),
        'partner': {'id': 'p1', 'name': 'Oshxona Demo', 'phone': '+998000000101'},
        'branch': {'id': 'b1', 'name': 'Марказ', 'address': 'Мустақиллик кўчаси, 5', 'phone': '+998000000102', 'latitude': SHOP[0], 'longitude': SHOP[1],
                   'partner': {'name': 'Oshxona Demo', 'phone': '+998000000101'}},
        'client': {'id': 'c1', 'firstName': 'Азиз', 'lastName': None, 'phone': '+998000000201'},
        'deliveryAddress': {'label': 'Дом', 'district': None, 'street': 'Навоий', 'house': '12', 'apartment': '17', 'entrance': '2', 'floor': '5', 'comment': 'домофон 17К'},
        'delivery': {'acceptedAt': None, 'pickedUpAt': None, 'startedAt': None, 'arrivedAt': None, 'deliveredAt': None},
        'payment': {'method': 'CASH', 'status': 'PENDING', 'cashGiven': '100000.00', 'cashChange': '14000.00'},
        'items': [
            {'id': 'i1', 'quantity': 2, 'price': '32000', 'comment': None, 'product': {'name': 'Плов чайханский'}, 'modifiers': [{'modifier': {'name': 'большая порция'}}]},
            {'id': 'i2', 'quantity': 1, 'price': '12000', 'comment': 'без лука', 'product': {'name': 'Салат ачичук'}, 'modifiers': []},
            {'id': 'i3', 'quantity': 2, 'price': '5000', 'comment': None, 'product': {'name': 'Чай зелёный'}, 'modifiers': []},
        ],
        'statusHistory': [],
    }
    o.update(over)
    return o

class Fake:
    def __init__(self):
        self.status = 'ONLINE'
        self.offers = []          # {id, pool, expiresAt, courierPay, delivery: {order}}
        self.orders = {}          # id -> order (the courier's)
        self.gone = {}            # id -> http status for orders that are not his any more
        self.log = []
        self.fail = {}            # 'POST /orders/x/start' -> (status, message), once
        self.past_taxi = None     # the taxi driver's last orders, when a scenario needs its own
        self.refuse_accept = None  # what the server says instead of giving a free order (as the real one: 400 with its words)
        self.pay_after = 0        # seconds after "delivered" until the pay is known
        self.slow_accept = 0      # seconds between "accepted" and the order becoming the courier's on the server
        self.driver = None        # the taxi driver's state on the taxi server, when a driver is signed in
        # who may sign in with the stand-in password: a driver's account (his state on the taxi server) and/or a courier's
        self.phone = '+998901234567'
        self.driver_locked = False
        self.password = 'stand-in-password'
        self.shift = None         # the courier's shift as this phone has left it: 'start' / 'end'
        self.market = None        # the executor's side: {'profile', 'feed', 'work', 'listings'} when somebody is signed in there
        self.driver_account = None
        self.courier_account = False
        self.no_routes = False    # the route server does not answer
        self.released = []        # (order, reason) of every "I cannot deliver it"
        self.delivered_at = {}

    def offer(self, oid, number, pool=False, seconds=20, pay=9000, **over):
        self.offers.append({'id': 'offer-' + oid, 'pool': pool, 'expiresAt': iso(time.time() + seconds), '_exp': time.time() + seconds, 'courierPay': pay, 'delivery': {'order': order(oid, number, **over)}})

    def give(self, oid, number, status='COURIER_ACCEPTED', **over):
        o = order(oid, number, status=status, **over)
        o['delivery']['acceptedAt'] = iso()
        self.orders[oid] = o
        return o

    def handle(self, method, url, body):
        u = urlparse(url)
        path = re.sub(r'^/api/v1', '', u.path)
        self.log.append(f'{method} {path}')
        for o in self.orders.values():
            if o.get('_accept_at') and time.time() >= o['_accept_at']:
                o.pop('_accept_at'); o['status'] = 'COURIER_ACCEPTED'; o['delivery']['acceptedAt'] = iso()
        key = f'{method} {path}'
        if key in self.fail:
            st, msg = self.fail.pop(key)
            if st == 0:
                return None
            return st, {'message': msg}
        # the one sign-in of Tarvuz Pro tries the same phone and password at both servers (app/pro/enter.tsx)
        if path == '/auth/driver/login' and method == 'POST':
            if self.driver_locked:  # five wrong passwords close the real server's sign-in for 15 minutes
                return 403, {'message': 'слишком много неверных попыток, вход закрыт на 15 минут'}
            # the real servers look the person up by the phone exactly as it is kept: +998 and nine digits
            if self.driver_account and (body or {}).get('phone') == self.phone and (body or {}).get('password') == self.password:
                self.driver = self.driver_account
                return 201, {'token': 'stand-in-driver-session'}
            return 401, {'message': 'неверный телефон или пароль'}
        if path == '/auth/courier/login' and method == 'POST':
            if self.courier_account and (body or {}).get('login') == self.phone and (body or {}).get('password') == self.password:
                return 201, {'accessToken': 'stand-in-session-0123456789', 'courier': {'id': 'cr1', 'fullName': 'Курьер Демо', 'vehicle': 'MOTORCYCLE', 'status': self.status, 'photoUrl': None, 'rating': 4.9}}
            return 401, {'message': 'Invalid credentials'}
        if u.netloc.endswith('tarvuztaxi.uz'):
            # the taxi driver's own server: only what his screen asks first (the look of the two sections is shared)
            if path == '/drivers/me/week':
                import datetime
                t = datetime.date.today()
                return 200, [{'date': str(t - datetime.timedelta(days=6 - i)), 'orders': 2 + i, 'total': n, 'net': round(n * 0.9)} for i, n in enumerate([120000, 86000, 0, 143000, 97000, 160000, 31000])]
            if path == '/drivers/me/orders':
                if self.past_taxi is not None:
                    return 200, [{'at': iso(), 'pickup': 'Ленина, 5', 'destination': None, 'groupId': 3, 'payMethod': 'cash', 'reason': None, 'total': None, 'net': None, 'km': None, **x} for x in self.past_taxi]
                return 200, [{'id': 75, 'state': 'done', 'at': iso(), 'pickup': 'Школа 3', 'destination': 'Вокзал', 'groupId': 3, 'payMethod': 'cash', 'reason': None, 'total': 24000, 'net': 21600, 'km': 5.2},
                             {'id': 74, 'state': 'no_show', 'at': iso(), 'pickup': 'Базар', 'destination': None, 'groupId': 1, 'payMethod': 'cash', 'reason': None, 'total': None, 'net': None, 'km': None}]
            m = re.match(r'^/drivers/\d+/takes$', path)
            if m and method == 'POST' and self.driver:
                if (body or {}).get('groupIds') is not None:
                    for g in self.driver.get('groups', []):
                        g['on'] = g['main'] or g['id'] in body['groupIds']
                if isinstance((body or {}).get('courier'), bool):
                    self.driver['courierOn'] = body['courier']
                return 201, {'groups': self.driver.get('groups', [])}
            m = re.match(r'^/drivers/\d+/break$', path)
            if m and method == 'POST' and self.driver:
                if body.get('on') and self.driver.get('order'):
                    return 409, {'message': 'сейчас у вас заказ такси'}
                self.driver['onBreak'] = bool(body.get('on')); self.driver['breakReason'] = 'delivery' if body.get('on') else None
                return 201, {'onBreak': self.driver['onBreak']}
            nx = self.driver.get('next') if self.driver else None
            m = re.match(r'^/orders/(\d+)/(accept|refuse)$', path)
            if m and method == 'POST' and nx and nx['id'] == int(m.group(1)):
                if m.group(2) == 'refuse':
                    self.driver['next'] = None
                else:
                    nx['state'] = 'assigned'
                self.driver['nextLeftS'] = None
                return 201, {}
            m = re.match(r'^/orders/(\d+)/finish$', path)
            if m and method == 'POST' and self.driver and self.driver.get('order'):
                o = dict(self.driver['order'], state='done', total=24000, finishedAt=iso(), receipt={'boarding': 5000, 'distance': 19000, 'waiting': 0, 'stops': 0, 'idle': 0, 'surcharges': []}, meter={'totalKm': 5.2})
                self.driver['order'] = self.driver.get('next'); self.driver['next'] = None  # as the real server: the next one becomes the current
                return 201, o
            if path == '/drivers/me':
                return (200, self.driver) if self.driver else (401, {'message': 'нужен вход'})
            m = re.match(r'^/orders/(\d+)/arrived$', path)
            if m and method == 'POST' and self.driver and self.driver.get('order'):
                self.driver['order']['state'] = 'arrived'; self.driver['order']['arrivedAt'] = iso()
                return 201, {}
            m = re.match(r'^/orders/(\d+)/(accept|refuse)$', path)
            if m and method == 'POST' and self.driver:
                oid = int(m.group(1)); o = self.driver.get('order')
                if m.group(2) == 'refuse':
                    self.driver['order'] = None; self.driver['offerLeftS'] = None
                    return 201, {}
                if o and o['id'] == oid and o['state'] == 'offered':
                    o['state'] = 'assigned'; self.driver['offerLeftS'] = None
                    return 201, {}
                a = next((x for x in self.driver.get('air', []) if x['id'] == oid), None)
                if not a:
                    return 409, {'message': 'заказ уже взят'}
                self.driver['air'] = []
                self.driver['order'] = {'id': oid, 'state': 'assigned', 'source': 'app', 'client': {'phone': '+998000000402', 'name': 'Клиент'}, 'contactPhone': None, 'pickup': {'text': a['pickup'], 'lat': None, 'lon': None},
                                        'destination': None, 'comment': None, 'surcharges': [], 'estimate': a['estimate'], 'total': None, 'payMethod': 'cash', 'createdAt': iso()}
                return 201, {}
            if re.match(r'^/drivers/\d+/ledger$', path):
                return 200, [{'at': iso(), 'amount': -2400, 'kind': 'commission', 'orderId': 75, 'note': None}, {'at': iso(), 'amount': 20000, 'kind': 'topup', 'orderId': None, 'note': 'касса'}]
            if path.startswith('/drivers/') and method == 'POST':
                return 201, {}
            if path == '/route':
                return 200, {'km': 1.2, 'minutes': 3, 'approx': False, 'line': [[40.81, 69.2], [40.82, 69.21]], 'steps': []}
            if path == '/go/route':
                if self.no_routes:
                    return 502, {'message': 'route server is silent'}
                q = parse_qs(u.query)
                a = [float(x) for x in q['from'][0].split(',')]; b = [float(x) for x in q['to'][0].split(',')]
                mid = [(a[0] + b[0]) / 2 + 0.002, (a[1] + b[1]) / 2 - 0.001]
                km = round((((a[0]-b[0])*111)**2 + ((a[1]-b[1])*84)**2) ** 0.5 * 1.3, 1)
                return 200, {'km': km, 'minutes': max(1, round(km * 2.4)), 'meters': km * 1000, 'seconds': km * 144, 'approx': False,
                             'line': [a, mid, b], 'steps': [{'text': 'Поверните направо на улицу Навоий', 'm': 240, 'lat': mid[0], 'lon': mid[1], 'at': 240, 'turn': 'right'}]}
            return 404, {'message': 'not found'}
        if path in ('/couriers/me/shifts/start', '/couriers/me/shifts/end') and method == 'POST':
            self.shift = path.split('/')[-1]; self.status = 'ONLINE' if self.shift == 'start' else 'OFFLINE'
            return 201, {}
        if self.market is not None and path == '/clients/me':
            return 200, {'id': 'c9', 'firstName': 'Бахтиёр', 'lastName': 'Демо', 'phone': '+998000000900'}
        if self.market is not None and path.startswith('/market/'):
            k = self.market
            if path == '/market/executor': return 200, k['profile']
            if path == '/market/executor/jobs': return 200, k['feed']
            if path == '/market/executor/work': return 200, k['work']
            if path == '/market/executor/listings': return 200, k['listings']
            m = re.match(r'^/market/jobs/([^/]+)/(offer|accept)$', path)
            if m and method == 'POST':
                j = next(x for x in k['feed'] if x['id'] == m.group(1))
                if m.group(2) == 'accept':
                    k['feed'].remove(j); k['work'].insert(0, dict(j, status='ASSIGNED'))
                else:
                    j['myOffer'] = str(body['price']); j['offerCount'] += 1
                return 201, {}
            m = re.match(r'^/market/bookings/([^/]+)/(confirm|reject|done)$', path)
            if m and method == 'POST':
                for l in k['listings']:
                    for b in l['bookings']:
                        if b['id'] == m.group(1): b['status'] = {'confirm': 'CONFIRMED', 'reject': 'REJECTED', 'done': 'DONE'}[m.group(2)]
                return 201, {}
            m = re.match(r'^/market/jobs/([^/]+)$', path)
            if m: return 200, dict(next(x for x in k['work'] + k['feed'] if x['id'] == m.group(1)), role='executor', offers=[], executor=None, client={'name': 'Азиз', 'phone': '+998000000201'})
        if path == '/couriers/me' and method == 'GET':
            return 200, {'id': 'cr1', 'fullName': 'Курьер Демо', 'vehicle': 'MOTORCYCLE', 'status': self.status, 'photoUrl': None, 'rating': 4.9}
        if path == '/couriers/me/offers':
            self.offers = [o for o in self.offers if o['_exp'] > time.time()]
            return 200, [{k: v for k, v in o.items() if k != '_exp'} for o in self.offers]
        m = re.match(r'^/couriers/offers/([^/]+)/respond$', path)
        if m and method == 'POST':
            off = next((o for o in self.offers if o['id'] == m.group(1)), None)
            if not off:
                return 404, {'message': 'Offer not found'}
            if body.get('accept') and self.refuse_accept:
                return 400, {'message': self.refuse_accept}
            self.offers.remove(off)
            if body.get('accept'):
                o = off['delivery']['order']
                o['courierPay'] = off['courierPay']
                if self.slow_accept:
                    # as the real server: "accepted" is answered before the order has been written over to the courier
                    o['status'] = 'READY_FOR_DELIVERY'; o['_accept_at'] = time.time() + self.slow_accept
                else:
                    o['status'] = 'COURIER_ACCEPTED'; o['delivery']['acceptedAt'] = iso()
                self.orders[o['id']] = o
                return 201, {'accepted': True}
            return 201, {'accepted': False}
        if path == '/couriers/me/deliveries':
            open_ = [o for o in self.orders.values() if o['status'] in ('ASSIGNED', 'COURIER_ACCEPTED', 'PICKED_UP', 'IN_DELIVERY', 'ARRIVED')]
            return 200, [{'id': 'd-' + o['id'], 'prioritizedAt': None, 'order': {k: o[k] for k in ('id', 'orderNumber', 'status', 'total', 'currency', 'createdAt', 'partner', 'branch')}} for o in open_]
        if path == '/couriers/me/earnings':
            done = [o for o in self.orders.values() if o['status'] == 'DELIVERED']
            return 200, {'today': 27000 + 9000 * len(done), 'deliveriesToday': 3 + len(done), 'hoursOnlineToday': 4.3, 'thisWeek': 311000, 'thisMonth': 1240000, 'deliveriesCount': 141,
                         'last7Days': [{'date': f'2026-12-{21+i}', 'total': t} for i, t in enumerate([41000, 56000, 0, 38000, 62000, 47000, 27000])], 'recent': []}
        if path == '/couriers/me/balance':
            return 200, {'balance': 18500, 'blockBelow': -5000, 'blocked': False, 'entries': []}
        if path == '/couriers/me/dispatch-settings':
            return 200, {'groupPickupByBranch': True, 'courierSelfReleaseEnabled': True}
        if path == '/config/public':
            return 200, {'supportPhone': '+998000000001', 'supportTelegram': None}
        m = re.match(r'^/orders/([^/]+)$', path)
        if m and method == 'GET':
            oid = m.group(1)
            if oid in self.gone:
                return self.gone[oid], {'message': 'Not your delivery'}
            o = self.orders.get(oid)
            if not o:
                return 404, {'message': 'Order not found'}
            out = dict(o)
            if o['status'] == 'DELIVERED' and time.time() - self.delivered_at.get(oid, 0) < self.pay_after:
                out['courierPay'] = None
            return 200, out
        m = re.match(r'^/orders/([^/]+)/(accept|pickup|start|arrived|delivered)$', path)
        if m and method == 'POST':
            o = self.orders.get(m.group(1))
            if not o:
                return 404, {'message': 'Order not found'}
            a = m.group(2)
            want = {'accept': ('ASSIGNED', 'COURIER_ACCEPTED', 'acceptedAt'), 'pickup': ('COURIER_ACCEPTED', 'PICKED_UP', 'pickedUpAt'), 'start': ('PICKED_UP', 'IN_DELIVERY', 'startedAt'),
                    'arrived': ('IN_DELIVERY', 'ARRIVED', 'arrivedAt'), 'delivered': ('ARRIVED', 'DELIVERED', 'deliveredAt')}[a]
            if o['status'] != want[0]:
                return 400, {'message': f"Cannot go from {o['status']} to {want[1]}"}
            if a == 'pickup':
                lat = (body or {}).get('latitude'); lon = (body or {}).get('longitude')
                if lat is None:
                    return 400, {'message': 'Joylashuvingiz aniqlanmadi · Не удалось определить, где вы — включите геолокацию и нажмите снова'}
                metres = round((((lat - SHOP[0]) * 111195) ** 2 + ((lon - SHOP[1]) * 84200) ** 2) ** 0.5)
                if metres - min((body or {}).get('accuracy') or 0, 150) > 300:
                    return 400, {'message': f'Siz muassasadan {metres} m uzoqdasiz · Вы в {metres} м от заведения. «Забрал заказ» нажимается только у заведения (в пределах 300 м). Если заказ уже у вас — позвоните оператору'}
            o['status'] = want[1]; o['delivery'][want[2]] = iso()
            if a == 'delivered':
                self.delivered_at[o['id']] = time.time()
                if o['payment']: o['payment']['status'] = 'PAID' if o['payment']['status'] == 'PAID' else o['payment']['status']
            return 201, o
        m = re.match(r'^/orders/([^/]+)/messages$', path)
        if m:
            if method == 'POST':
                return 201, {}
            return 200, [{'id': 'm1', 'senderType': 'CLIENT', 'text': 'Здравствуйте! Домофон не работает, наберите меня.', 'createdAt': iso()}]
        m = re.match(r'^/orders/([^/]+)/meter$', path)
        if m:
            return 200, {'live': True, 'staffCall': False, 'fee': 14500, 'kmOutside': 1.2, 'distanceKm': 4.6, 'courierPay': 12300, 'updatedAt': iso()}
        m = re.match(r'^/couriers/me/deliveries/([^/]+)/release$', path)
        if m and method == 'POST':
            o = self.orders.get(m.group(1))
            self.released.append((m.group(1), (body or {}).get('reason')))
            # before the pick-up the order goes back to the office at once; with the bag in hand the dispatcher is only told
            if o and o['status'] in ('ASSIGNED', 'COURIER_ACCEPTED'):
                o['status'] = 'READY_FOR_DELIVERY'; self.gone[o['id']] = 403
                return 201, {'released': True}
            return 201, {'released': False}
        if method == 'GET':
            read = self.reading(path)
            if read:
                return read
        if method in ('POST', 'PATCH'):
            return 201, {}
        return 404, {'message': f'no stand-in for {method} {path}'}

    def reading(self, path):
        """The screens the courier only reads: history, the report and the rating."""
        if path == '/couriers/me/history':
            rows = []
            for i in range(4):
                rows.append({'deliveryId': f'h{i}', 'orderId': f'old{i}', 'orderNumber': 104400 + i, 'status': 'DELIVERED' if i != 2 else 'CANCELLED', 'finishedAt': iso(time.time() - 3600 * (i + 1)), 'createdAt': iso(time.time() - 3600 * (i + 1) - 1500),
                             'from': {'name': 'Oshxona Demo', 'address': 'Мустақиллик кўчаси, 5'}, 'to': 'Навоий, ' + str(10 + i), 'items': [{'name': 'Плов чайханский', 'quantity': 2}, {'name': 'Чай зелёный', 'quantity': 1}],
                             'total': 64000 + i * 9000, 'deliveryFee': 9000, 'currency': 'UZS', 'paymentMethod': 'CASH' if i % 2 == 0 else 'ONLINE', 'freeFirstDelivery': i == 3, 'distanceKm': 2.1 + i, 'courierPay': 9000 if i != 2 else None,
                             'minutesTotal': 24 + i, 'minutesOnTheWay': 9 + i})
            return 200, rows
        if path == '/courier-reports/me':
            return 200, {'from': '2026-12-27', 'to': '2026-12-27', 'totals': {'orders': 3, 'earned': 27000, 'km': 7.4, 'avgMinutes': 25, 'cash': 2, 'online': 1},
                         'days': [{'date': '2026-12-27', 'orders': 3, 'earned': 27000}],
                         'deliveries': [{'orderId': 'old0', 'orderNumber': 104400, 'deliveredAt': iso(time.time() - 3600), 'from': {'name': 'Oshxona Demo', 'address': 'Мустақиллик кўчаси, 5'}, 'to': {'address': 'Навоий, 10'},
                                         'distanceKm': 2.1, 'payment': 'CASH', 'minutesTotal': 24, 'minutesToPickup': 8, 'minutesDelivering': 9, 'earned': 9000}]}
        if path == '/courier-program/me/rating':
            return 200, {'score': 87, 'stars': 4.4, 'penalty': 0, 'complaints': 0, 'deliveries': 141, 'components': [{'key': 'speed', 'weight': 40, 'value': 90, 'detail': '25 мин в среднем'}, {'key': 'accept', 'weight': 30, 'value': 82, 'detail': '82% принято'}]}
        return None
