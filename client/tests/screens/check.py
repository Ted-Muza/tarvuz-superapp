"""
The courier screens of Tarvuz Pro, opened in a real browser and walked through like a courier walks through an order.

A phone is not needed: the app is exported for the web (the same screens, drawn by the browser), the Tarvuz Go server is
played by fake.py, and this script taps, drags the step slider and reads what the screen says. What it cannot show is what
only a phone has: the map itself, the built-in navigator's page, GPS in the background, calls, vibration and push.

How to run (from client/):

    npm install --no-save react-native-web@~0.21.4 @expo/metro-runtime@~58.0.17     # the web side, not kept in package.json
    APP_VARIANT=pro npx expo export --platform web --output-dir /tmp/web-pro
    python3 tests/screens/check.py /tmp/web-pro [folder for pictures]

It needs Python with Playwright and a Chrome (CHROME=/path/to/chrome when Playwright's own is not installed).
ONLY=navigator runs just the walks whose name has that word. Ends with "N checks passed" and code 0, or names what failed
and ends with code 1.
"""
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright  # noqa: E402

import web  # noqa: E402
from fake import DOOR, SHOP, Fake  # noqa: E402
from mapfix import MAP_JS  # noqa: E402

ROOT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/web-pro'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
PORT = int(os.environ.get('PORT', '3210'))  # several scenarios at once: each run takes its own
BASE = f'http://127.0.0.1:{PORT}'
CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
FAR = (SHOP[0] + 0.009, SHOP[1] - 0.004)  # about a kilometre from the restaurant

passed = 0
failed = []


def check(what, ok, seen=''):
    global passed
    if ok:
        passed += 1
    else:
        failed.append(f'{what}' + (f'\n      on the screen: {seen[:400]}' if seen else ''))
        print('FAIL', what)


class Phone:
    """A browser the size of a phone, signed in as a courier, with the stand-in server behind it."""

    def __init__(self, p, fake, lang='ru', signed_in=True, picture_map=False):
        self.fake = fake
        chrome = os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)
        self.browser = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']) if chrome else p.chromium.launch()
        self.ctx = self.browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, geolocation={'latitude': FAR[0], 'longitude': FAR[1], 'accuracy': 8}, permissions=['geolocation'], locale='ru-RU')
        session = "localStorage.setItem('web.tarvuz_pro_courier_token','stand-in-session-0123456789');" if signed_in else ''
        self.ctx.add_init_script(session + f"localStorage.setItem('web.delivery_mini_app_locale','{lang}');localStorage.setItem('web.courier_power_tips_ok','1');")
        if picture_map:
            self.ctx.add_init_script(MAP_JS)
        self.ctx.route('**/*', self.route)
        self.page = self.ctx.new_page()
        self.page.set_default_timeout(8000)
        self.errors = []
        self.page.on('pageerror', lambda e: self.errors.append('page error: ' + str(e)))
        # the browser's own remark about vibration before the first tap is not the app's error
        self.page.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and 'navigator.vibrate' not in m.text and self.errors.append('console: ' + m.text[:300]))

    def route(self, r):
        url = r.request.url
        if url.startswith(BASE):
            return r.continue_()
        if 'api.tarvuzgo.uz' in url or 'tarvuztaxi.uz/api/' in url:
            if r.request.method == 'OPTIONS':
                return r.fulfill(status=204, headers=CORS)
            try:
                body = json.loads(r.request.post_data) if r.request.post_data else None
            except Exception:
                body = None
            answer = self.fake.handle(r.request.method, url, body)
            if answer is None:
                return r.abort()  # the network dropped
            status, data = answer
            return r.fulfill(status=status, headers={**CORS, 'content-type': 'application/json'}, body=json.dumps(data))
        return r.abort()  # nothing else is reached from here

    def open(self, path='/pro/courier', wait=2500):
        self.page.goto(BASE + path)
        self.page.wait_for_timeout(wait)

    def wait(self, ms):
        self.page.wait_for_timeout(ms)

    def move(self, point, accuracy=8):
        self.ctx.set_geolocation({'latitude': point[0], 'longitude': point[1], 'accuracy': accuracy})

    def text(self):
        # numbers written by the phone's own formatter come with unbreakable spaces: read here as plain ones
        return self.page.inner_text('body').replace('\n', ' | ').replace('\u00a0', ' ').replace('\u202f', ' ')

    def tap(self, text, exact=True, last=False):
        found = self.page.get_by_text(text, exact=exact)
        (found.last if last else found.first).click()

    def slide(self):
        """Drags the knob of the step slider to its right end, as a thumb does."""
        box = self.page.get_by_text('››').last.bounding_box()
        x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        self.page.mouse.move(x, y)
        self.page.mouse.down()
        for i in range(1, 21):
            self.page.mouse.move(x + i * 16, y)
            self.page.wait_for_timeout(15)
        self.page.mouse.up()

    def pull_sheet(self, up=False):
        """Drags the white sheet by its bar, as a thumb does; gives back how tall it was and is."""
        bar = self.page.get_by_role('button', name='Поднять шторку' if up else 'Опустить шторку')
        before = bar.bounding_box()
        x, y = before['x'] + before['width'] / 2, before['y'] + before['height'] / 2
        self.page.mouse.move(x, y)
        self.page.mouse.down()
        for d in [2, 5, 9, 12, *range(20, 280, 18)]:  # a thumb starts slowly: the mouse is still over the sheet when the drag begins
            self.page.mouse.move(x, y + (-d if up else d))
            self.page.wait_for_timeout(15)
        self.page.mouse.up()
        self.page.wait_for_timeout(600)
        after = self.page.get_by_role('button', name='Опустить шторку' if up else 'Поднять шторку').bounding_box()
        return before['y'], after['y']

    def drag_sheet(self, by, start):
        """A drag down by `by` points that begins on the sheet itself, not on its bar."""
        y = min(start + 60, 640)
        self.page.mouse.move(120, y)
        self.page.mouse.down()
        for d in [2, 5, 9, 14, *range(20, by, 12), by]:
            self.page.mouse.move(120, y + d)
            self.page.wait_for_timeout(20)
        self.page.wait_for_timeout(120)
        self.page.mouse.up()
        self.page.wait_for_timeout(600)

    def stop(self, number):
        """A tap on one of the stops when there are several orders in hand."""
        self.page.get_by_role('button', name=number, exact=True).click()

    def shot(self, name):
        if SHOTS:
            os.makedirs(SHOTS, exist_ok=True)
            self.page.screenshot(path=os.path.join(SHOTS, name + '.png'))

    def sees(self, what, *parts):
        seen = self.text()
        check(what, all(part in seen for part in parts), seen)

    def sees_no(self, what, *parts):
        seen = self.text()
        check(what, not any(part in seen for part in parts), seen)

    def done(self, name):
        check(f'{name}: no errors on the page', not self.errors, ' ; '.join(self.errors))
        self.browser.close()


def steps(fake, order_id):
    return [line.split('/')[-1] for line in fake.log if line.startswith(f'POST /orders/{order_id}/')]


def free_on_the_line(p):
    f = Fake()
    ph = Phone(p, f, picture_map=True)
    ph.open()
    ph.sees('on the line, nothing to do: the screen waits for an order', 'На линии', 'Уйти с линии', 'Ищем заказы рядом', 'СЕГОДНЯ', 'Доставок: 3', 'Карта', 'Эфир', 'Заказы', 'Профиль')
    ph.shot('1-на-линии')

    top, low = ph.pull_sheet()
    check('the sheet goes down under the thumb', low > top + 60, f'{top} -> {low}')
    ph.shot('1a-шторка-внизу')
    low, top = ph.pull_sheet(up=True)
    check('…and comes back up', top < low - 60, f'{low} -> {top}')

    f.offer('pool', 104500, pool=True, seconds=120, pay=7000, total='41000.00', paymentMethod='ONLINE', payment={'method': 'ONLINE', 'status': 'PAID'})
    ph.wait(2600)
    ph.tap('Эфир')
    ph.wait(500)
    ph.sees('an order anyone may take is listed in "Efir", with what it pays and how it is paid', 'Кто первый нажал', '7 000', 'вам за доставку', 'Oshxona Demo · Марказ → Навоий, 12', 'Оплачено', 'мин', 'Взять')
    ph.sees_no('no "minutes ago", no filters, no "new" mark', 'назад', 'Дороже', 'НОВЫЙ')
    ph.shot('1b-эфир')
    ph.tap('Заказы')
    ph.wait(400)
    ph.sees('my orders: now and today', 'Мои заказы', 'СЕЙЧАС', 'СЕГОДНЯ', 'История заказов')
    ph.shot('1c-заказы')
    ph.tap('Профиль')
    ph.wait(400)
    ph.sees('the profile: the earnings of the day inside it', 'ЗАРАБОТОК · СЕГОДНЯ', '27 000', 'Подробнее', 'Профиль и транспорт', 'Навигатор')
    ph.shot('1d-профиль')
    ph.tap('Карта')

    ph.done('free on the line')


def one_order_from_offer_to_delivered(p):
    f = Fake()
    ph = Phone(p, f, picture_map=True)
    ph.open()
    f.offer('pool', 104500, pool=True, seconds=120, pay=7000, total='41000.00')
    f.offer('o1', 104512, seconds=20, pay=9000)
    ph.wait(2600)
    ph.sees('an order for this courier takes the whole screen, with the countdown', 'Пропустить', 'НОВЫЙ ЗАКАЗ', '9 000', 'вам', 'ЗАБРАТЬ', 'Состав · 5 шт.: Плов чайханский ×2', 'ДОСТАВИТЬ', 'С клиента наличными: 86 000 сум', 'Принять заказ')
    ph.sees_no('…and nothing else is on it, and no "time is up" screen', 'Уйти с линии', 'Кто первый нажал', 'Время вышло', 'Отказаться')
    ph.shot('2-новый-заказ')

    ph.tap('Принять заказ')
    ph.wait(2500)
    ph.sees('accepted: the way to the restaurant, the contents, the three buttons', 'Едете в заведение · заказ № 104512', 'К заведению', 'К клиенту', 'Вручение', 'ЗАБРАТЬ ЗАКАЗ', 'Oshxona Demo · Марказ', 'Состав заказа · 5 шт.', 'Плов чайханский ×2', 'Салат ачичук: без лука', 'Показать', 'Навигатор', 'Позвонить', 'Чат', 'Потом доставить', 'Я на месте')
    ph.sees('the bottom menu stays during an order', 'Карта', 'Эфир', 'Заказы', 'Профиль')
    ph.shot('3-в-заведение')
    top, low = ph.pull_sheet()
    check('the sheet of the order goes down', low > top + 100, f'{top} -> {low}')
    check('…its slider stays on the screen', ph.page.get_by_text('Я на месте').first.bounding_box()['y'] < 844 - 68)
    ph.shot('3b-шторка-внизу')
    ph.pull_sheet(up=True)

    f.offer('pool2', 104520, pool=True, seconds=120, pay=8000)
    ph.wait(2600)
    ph.tap('Эфир')
    ph.wait(500)
    ph.sees('the free orders open during an order', 'Кто первый нажал', 'Заказ № 104512 · Едете за ним', 'сначала закончите тот, что на руках', '8 000', 'Взять следом')
    ph.shot('3c-эфир-во-время-заказа')
    ph.tap('Заказы')
    ph.wait(1200)
    ph.sees('my orders: the one in hand and what is done today', 'СЕЙЧАС', 'Заказ № 104512', 'Открыть', 'Навоий, 12', '9 000')
    ph.shot('3d-мои-заказы')
    ph.tap('Открыть')
    ph.wait(600)
    ph.sees('…and "open" leads back to the order', 'Едете в заведение · заказ № 104512')
    f.offers = [o for o in f.offers if o['id'] != 'offer-pool2']

    ph.slide()
    ph.wait(1200)
    ph.sees('at the counter: the number to say and the list to check', 'Проверьте заказ', 'Номер заказа — назовите в заведении', '№ 104512', 'Чек ресторана № 47', 'Плов чайханский', '+ большая порция', 'без лука', '2×', 'Чего-то нет? Позвонить в заведение', 'Отмечено 0 из 3')
    ph.sees('far from the restaurant the screen says "picked up" will not be taken', 'принимается только у заведения')
    ph.tap('Плов чайханский')
    ph.sees('a line is ticked by a tap', 'Отмечено 1 из 3')
    ph.shot('4-проверьте-заказ')
    ph.sees('"picked up" a kilometre away: the slider is locked and says why', 'Подъезжайте ближе: 1,1 км')
    check('…and nothing is sent', steps(f, 'o1') == [], str(steps(f, 'o1')))
    ph.tap('Уже на месте? Нажмите')
    ph.wait(2500)
    ph.slide()
    ph.wait(2500)
    ph.sees('the phone may be wrong about the place: he may try, and the server says no in its own words', 'Проверьте заказ', 'нажимается только у заведения')

    ph.move((SHOP[0] + 0.0003, SHOP[1] + 0.0002))
    ph.wait(4500)
    ph.sees_no('…the far-away hint and the refusal for being far are gone', 'принимается только у заведения', 'нажимается только у заведения')
    ph.page.get_by_role('button', name='Назад').click()
    ph.wait(500)
    ph.sees('the arrow leads back to the map', 'Вы у заведения · заказ № 104512')
    ph.slide()
    ph.wait(1200)
    ph.move((SHOP[0] + 0.0055, SHOP[1]))
    ph.wait(4500)
    ph.sees_no('the position jumps away inside the building: "picked up" is not locked, he was at the door a moment ago', 'Подъезжайте ближе')
    ph.sees('…the slider is there', 'Забрал заказ')
    ph.move((SHOP[0] + 0.0003, SHOP[1] + 0.0002))
    ph.wait(4500)

    ph.slide()
    ph.wait(3000)
    check('"picked up" sends both steps of the server: picked up, on the way', steps(f, 'o1') == ['pickup', 'pickup', 'start'] and f.orders['o1']['status'] == 'IN_DELIVERY', str(steps(f, 'o1')))
    ph.sees('to the client: the address with the flat, the client, his note, what to take', 'Везёте клиенту · заказ № 104512', 'Навоий, 12', 'кв. 17 · подъезд 2 · этаж 5', 'Азиз', 'домофон 17К', 'Получить наличными', '86 000 сум', 'Клиент даст 100 000 · сдача 14 000', 'Я на месте')
    ph.sees_no('…the refusal of the step before is not this step\'s news', 'нажимается только у заведения')
    ph.shot('5-к-клиенту')

    ph.tap('Чат')
    ph.wait(1500)
    ph.sees('the chat with the client opens over the whole screen', 'Чат с клиентом', 'Азиз', 'Буду через 5 минут', 'Здравствуйте! Домофон не работает')
    ph.shot('5b-чат')
    ph.page.get_by_role('button', name='Назад').click()
    ph.wait(500)

    ph.move((DOOR[0] + 0.0001, DOOR[1]))
    ph.slide()
    ph.wait(3000)
    ph.sees('at the door: the waiting clock, whom to give it to, what to take', 'Вы у клиента · заказ № 104512', 'ожидание', 'ОТДАТЬ', 'Получить наличными', 'Доставил · получил 86 000')
    ph.shot('6-у-клиента')

    f.pay_after = 3
    ph.slide()
    ph.wait(1200)
    ph.sees('delivered: while the pay is being counted the screen says so', 'Заказ № 104512 доставлен', 'заработок считается', 'С клиента получено наличными: 86 000 сум')
    ph.wait(5000)
    ph.sees('…and then shows it', '9 000', 'ВЫ ЗАРАБОТАЛИ', 'Готово')
    check('the five steps went to the server in order', steps(f, 'o1') == ['pickup', 'pickup', 'start', 'arrived', 'delivered'], str(steps(f, 'o1')))
    ph.shot('7-доставлено')

    ph.tap('Готово')
    ph.wait(2500)
    ph.sees('back on the line, with the day counted', 'Ищем заказы рядом', 'Доставок: 4', '36 000')
    ph.done('one order')


def orders_the_office_gives_and_takes(p):
    f = Fake()
    ph = Phone(p, f)
    ph.open()
    ph.tap('Профиль')
    f.give('a1', 104600, status='ASSIGNED')
    ph.wait(6500)
    ph.sees('an order left waiting for his "accept" is shown', 'Заказ назначен вам · заказ № 104600')
    ph.wait(5000)
    ph.sees('…with the button once it has waited', 'Принять заказ')
    ph.tap('Принять заказ')
    ph.wait(2500)
    ph.sees('accepted', 'Едете в заведение · заказ № 104600')

    f.orders['a1']['status'] = 'CANCELLED'
    ph.wait(5000)
    ph.sees('cancelled before the pick-up: the whole screen says so', 'Заказ № 104600 отменён', 'Доставлять его не нужно', 'Понятно')
    ph.sees_no('…without "the order is with you"', 'Заказ у вас')
    ph.tap('Понятно')
    ph.wait(1500)
    ph.sees('then free again', 'Ищем заказы рядом')

    f.give('a2', 104601, status='IN_DELIVERY')
    ph.wait(6500)
    ph.sees('an order passed to him on the way is on the screen by itself', 'Везёте клиенту · заказ № 104601')
    f.gone['a2'] = 403
    f.orders['a2']['status'] = 'TAKEN'
    ph.wait(5500)
    ph.sees('taken from him with the bag in hand: said, with what to do', 'Заказ № 104601 снят с вас', 'Заказ у вас: спросите у диспетчера', 'Позвонить диспетчеру')
    ph.tap('Понятно')
    ph.wait(800)

    # "I cannot deliver it": before the pick-up the order goes back to the office, with the reason
    f.give('a3', 104602, status='COURIER_ACCEPTED')
    ph.wait(6500)
    ph.tap('Не могу доставить')
    ph.wait(500)
    ph.sees('the reasons to choose from', 'Проблема с транспортом', 'Здоровье', 'Другое', 'Отправить диспетчеру')
    ph.tap('Здоровье')
    ph.tap('Отправить диспетчеру')
    ph.wait(2500)
    check('…the reason reaches the server', f.released == [('a3', 'Здоровье')], str(f.released))
    ph.sees('given back before the pick-up: said plainly, no need to drive to the restaurant', 'Заказ № 104602 возвращён диспетчеру', 'Ехать в заведение не нужно')
    ph.tap('Понятно')
    ph.wait(1500)
    ph.sees('free again, and the order does not come back', 'Ищем заказы рядом')

    # with the bag in hand the dispatcher is told, and the order stays on the screen
    f.give('a4', 104603, status='IN_DELIVERY')
    ph.wait(6500)
    ph.tap('Не могу доставить')
    ph.wait(500)
    ph.sees('with the bag in hand the screen says what will happen', 'Заказ у вас: диспетчер пришлёт другого курьера')
    ph.tap('Отправить диспетчеру')
    ph.wait(2500)
    ph.sees('told: the dispatcher knows', 'Диспетчер получил сообщение')
    ph.tap('Понятно')
    ph.wait(500)
    ph.sees('…and the order stays with him', 'Везёте клиенту · заказ № 104603')
    ph.done('given and taken')


def several_orders_and_how_they_are_paid(p):
    f = Fake()
    ph = Phone(p, f)
    f.give('b1', 104700, status='IN_DELIVERY', paymentMethod='ONLINE', payment={'method': 'ONLINE', 'status': 'PAID'}, total='128000.00', comment=None, receiverPhone='+998000000301', receiverName='Мадина',
           deliveryAddress=None, deliveryComment='Бунёдкор, 7, у ворот', courierPay=11000)
    f.give('b2', 104701, status='COURIER_ACCEPTED', source='PARTNER_COURIER', items=[], total='12000.00', comment='Торт, везти аккуратно', deliveryAddress=None, deliveryComment='Истиқлол, 3', payment=None, paymentMethod='CASH')
    f.give('b3', 104702, status='COURIER_ACCEPTED', paymentMethod='CARD', payment={'method': 'CARD', 'status': 'PENDING'}, comment=None)
    ph.open(wait=8000)
    ph.sees('three orders: the stops in the order they are best made, what waits near by first', '1 · Забрать ×2 | Oshxona Demo · Марказ | 2 · Отвезти | Бунёдкор, 7, у ворот', 'Едете в заведение · заказ № 104701')
    ph.shot('8a-три-остановки')
    ph.stop('№ 104700')
    ph.wait(2500)
    ph.sees('a tap on another stop opens its order', 'Везёте клиенту · заказ № 104700')
    ph.sees('paid online, for another person: take nothing, call the receiver', 'Оплачено', 'С клиента ничего не берите', 'Получатель: Мадина', 'Заказ для другого человека')
    ph.sees_no('…and no cash is asked for', 'Получить наличными')

    ph.stop('№ 104701')
    ph.wait(2500)
    ph.sees('a restaurant\'s call for a courier: only the delivery, priced by the meter', 'Едете в заведение · заказ № 104701', 'Заказ ресторана — только доставка', 'Получить с получателя', '14 500 сум', '12 300 сум')
    ph.sees('two orders from one restaurant: take both in one visit', 'Здесь же заберите ещё: № 104702')

    ph.stop('№ 104701')  # the same stop once more: its second order
    ph.wait(2500)
    ph.move(SHOP)
    ph.wait(4500)
    ph.slide()
    ph.wait(1200)
    f.fail['POST /orders/b3/start'] = (0, '')  # the network drops right after "picked up"
    ph.slide()
    ph.wait(2500)
    ph.sees('"picked up" went through, the step after it was lost: the screen moves on, no error', 'Везёте клиенту · заказ № 104702')
    ph.sees_no('…no error is shown for it', 'Проверьте интернет', 'Нет интернета')
    ph.sees('card, not confirmed as paid: no cash is taken', 'Оплата картой', 'Наличные с клиента не берите')
    ph.wait(9000)
    check('…and the lost step is sent again by itself', f.orders['b3']['status'] == 'IN_DELIVERY', f.orders['b3']['status'] + ' ' + str(steps(f, 'b3')))

    ph.tap('Заказы')
    ph.wait(800)
    ph.sees('my orders: all three of them', '№ 104700', '№ 104701', '№ 104702')
    ph.wait(900)
    ph.sees('…each with the place it goes to', '→ Навоий, 12', '→ Бунёдкор, 7, у ворот', '→ Истиқлол, 3')
    ph.shot('8-три-заказа')
    ph.tap('Порядок доставок')
    ph.wait(2500)
    ph.sees('the list of deliveries', 'Мои доставки', 'ТЕКУЩАЯ ДОСТАВКА', 'Сделать первым')
    ph.tap('№ 104701 · 12 000 сум')
    ph.wait(3000)
    ph.sees('an order tapped in the list opens on the main screen', 'Вы у заведения · заказ № 104701', 'Заказ ресторана — только доставка')
    check('…the main screen itself, not a second copy of it', ph.page.get_by_text('Эфир', exact=True).count() == 1, str(ph.page.get_by_text('Эфир', exact=True).count()))
    ph.done('several orders')


def the_moment_after_accepting_and_the_navigator(p):
    f = Fake()
    f.slow_accept = 6
    ph = Phone(p, f)
    ph.open()
    f.offer('s1', 104900, seconds=20)
    ph.wait(2600)
    ph.tap('Принять заказ')
    ph.wait(1500)
    ph.sees('the server says "accepted" before the order is his: the screen waits', 'Заказ назначен вам · заказ № 104900')
    ph.sees_no('…and does not call the order stopped', 'остановлен', 'отменён', 'снят с вас')
    ph.wait(8000)
    ph.sees('…and goes on when it is', 'Едете в заведение · заказ № 104900')

    ph.move(SHOP)
    ph.wait(4000)
    ph.tap('Навигатор', last=True)
    ph.wait(1500)
    ph.slide()  # the slider under the navigator's map
    ph.wait(1200)
    ph.sees('"I am here" from the navigator opens the list to check', 'Проверьте заказ')
    ph.slide()
    ph.wait(3000)
    check('"picked up" after it', f.orders['s1']['status'] == 'IN_DELIVERY', f.orders['s1']['status'])
    ph.tap('Навигатор', last=True)
    ph.wait(1500)
    ph.slide()
    ph.wait(3000)
    check('"I am here" from the navigator too', f.orders['s1']['status'] == 'ARRIVED', f.orders['s1']['status'])
    ph.sees('at the door there is nowhere to drive: the navigator has closed', 'Вы у клиента · заказ № 104900', 'ожидание')
    ph.done('the navigator')


def no_route_server(p):
    f = Fake()
    f.no_routes = True
    ph = Phone(p, f)
    f.give('r1', 105100, status='COURIER_ACCEPTED')
    ph.open(wait=6000)
    ph.sees('the route server is silent: the order is worked all the same, the distance is given as the crow flies', 'Едете в заведение · заказ № 105100', '≈ 1,1 км', 'Навигатор', 'Я на месте')
    ph.done('no routes')


def uzbek_and_off_the_line(p):
    f = Fake()
    f.status = 'OFFLINE'
    ph = Phone(p, f, lang='uz')
    ph.open()
    ph.sees('off the line, in Uzbek', 'Liniyada emas', 'Liniyaga chiqish', 'Siz liniyada emassiz', 'Xarita', 'Efir', 'Buyurtmalar', 'Profil')
    f.status = 'ONLINE'
    f.give('u1', 105000, status='ARRIVED')
    f.orders['u1']['delivery']['arrivedAt'] = time.strftime('%Y-%m-%dT%H:%M:%S', time.gmtime(time.time() - 11 * 60)) + '.000Z'
    ph.page.reload()
    ph.wait(5000)
    ph.sees('ten minutes at the door with no client: told to call again and tell the dispatcher', 'Siz mijoz oldidasiz · № 105000', 'Mijoz 10 daqiqadan beri chiqmayapti', 'Dispetcherga qo‘ng‘iroq', 'Mijozdan naqd oling', 'xon. 17 · kirish 2 · qavat 5', 'Yetkazdim · 86 000 oldim')
    ph.done('uzbek')


def the_screens_he_only_reads(p):
    f = Fake()
    ph = Phone(p, f)
    f.give('old1', 104401, status='DELIVERED', courierPay=9000)
    ph.open('/pro/courier/earnings')
    ph.sees('earnings', 'Мой заработок', 'Баланс', '18 500', 'Неделя', 'История заказов')
    ph.tap('Неделя')
    ph.wait(300)
    ph.sees('…and the week\'s money by a tap', '311 000')
    ph.shot('9-заработок')
    ph.open('/pro/courier/history')
    ph.sees('history', 'История заказов', '№ 104400', '+9 000 сум', 'Наличные 64 000', 'Не доставлен')
    ph.shot('9b-история')
    ph.open('/pro/courier/delivery/old1')
    ph.sees('a finished order to read', 'Заказ № 104401', 'Доставлен', 'ваш заработок', 'Плов чайханский', 'Сумма заказа')
    ph.open('/pro/courier/delivery/old0')
    ph.sees('an order that is not his any more', 'Этот заказ больше не у вас')
    ph.open('/pro/courier/work')
    ph.sees('his work: the report', 'Моя работа', 'Отчёт', 'Рейтинг', 'Заработано')
    ph.open('/pro/courier/profile')
    ph.shot('9c-профиль')
    ph.sees('profile', 'Транспорт и данные', 'МОЙ ТРАНСПОРТ', 'Проверить уведомления', 'Выйти', 'Tarvuz Pro')
    ph.done('reading screens')



def one_sign_in_for_the_driver_and_the_courier(p):
    """Tarvuz Pro opens with one sign-in: the phone and the password, tried at the taxi server and at the delivery server."""
    def sign_in(ph, password, phone='90 123 45 67'):
        ph.page.get_by_placeholder('90 123 45 67').fill(phone)
        ph.page.get_by_placeholder('Пароль').fill(password)
        ph.tap('Войти')
        ph.wait(3000)

    f = Fake()
    f.courier_account = True
    ph = Phone(p, f, signed_in=False, picture_map=True)
    ph.open('/pro')
    ph.sees('signed out: one sign-in by phone and password', 'Вход в Tarvuz Pro', 'Номер телефона', 'Пароль', 'Войти', 'Заявка: стать курьером')
    ph.sees_no('no SMS code, no PIN, no Telegram', 'СМС', 'ПИН', 'Telegram', 'Логин')
    ph.shot('вход-1')
    ph.open('/pro/courier')
    ph.sees('the courier section of a signed-out phone leads to the same sign-in', 'Вход в Tarvuz Pro')
    sign_in(ph, 'not-the-password')
    ph.sees('a wrong password is said plainly', 'Неверный телефон или пароль')
    f.driver_locked = True
    sign_in(ph, 'not-the-password')
    ph.sees('a closed sign-in is not called a wrong password', 'Слишком много попыток', '15 минут')
    f.driver_locked = False
    before = len(f.log)
    sign_in(ph, f.password, '99 812 34 56')
    check('a number that begins with 99 8 is sent whole', 'POST /auth/driver/login' in f.log[before:], str(f.log[before:]))
    ph.sees('…and, unknown to both, is refused plainly', 'Неверный телефон или пароль')
    sign_in(ph, f.password, '998 90 123 45 67')
    ph.sees('a courier lands on his map', 'Уйти с линии', 'Ищем заказы рядом', 'Эфир')
    check('the phone is sent in full to both servers', 'POST /auth/driver/login' in f.log and 'POST /auth/courier/login' in f.log, str(f.log[:12]))
    # a courier who also drives a taxi: the second sign-in is added from "the work I do", the first stays
    ph.tap('Профиль')
    ph.wait(500)
    ph.tap('Режим работы')
    ph.wait(1500)
    ph.sees('the choice of the work, with the other one to add', 'Режим работы', 'Курьер', 'Войти и как водитель', 'Грузоперевозки, мастера, техника')
    ph.shot('вход-3-добавить')
    f.driver_account = {'id': 7, 'name': 'Водитель Демо', 'callsign': '00077', 'car': 'Cobalt 01 A 000 AA', 'online': False, 'balance': 12000, 'group': 'Стандарт', 'commissionPercent': 10, 'commissionFixed': 0, 'minBalance': -5000, 'order': None, 'offerLeftS': None, 'refuseLeftS': 0, 'air': [], 'today': {'orders': 2, 'total': 31000}}
    ph.tap('Войти и как водитель')
    ph.wait(1200)
    sign_in(ph, 'not-the-password')
    ph.sees('a wrong password for the second role is said, the first is kept', 'Неверный телефон или пароль', 'Назад')
    sign_in(ph, f.password)
    ph.sees('…the right one opens the taxi', 'Вы не на линии', 'СЕГОДНЯ ВАМ')
    ph.tap('Профиль')
    ph.wait(500)
    ph.tap('Режим работы')
    ph.wait(1500)
    ph.tap('Курьер')
    ph.wait(3000)
    ph.sees('…and the courier is still signed in', 'Ищем заказы рядом', 'Доставок')
    ph.done('sign-in: courier')

    f = Fake()
    f.courier_account = True
    f.driver_account = {'id': 7, 'name': 'Водитель Демо', 'callsign': '00077', 'car': 'Cobalt 01 A 000 AA', 'online': False, 'balance': 12000, 'group': 'Стандарт', 'commissionPercent': 10, 'commissionFixed': 0, 'minBalance': -5000, 'order': None, 'offerLeftS': None, 'refuseLeftS': 0, 'air': [], 'today': {'orders': 2, 'total': 31000}}
    ph = Phone(p, f, signed_in=False, picture_map=True)
    ph.open('/pro')
    sign_in(ph, f.password)
    ph.sees('known to both services: he chooses what he works as', 'Режим работы', 'Водитель такси', 'Курьер', 'Войти под другим номером')
    ph.shot('вход-2-режим')
    ph.tap('Водитель такси')
    ph.wait(3500)
    ph.sees('…and the driver lands on his map', 'Не на линии', 'Выйти на линию', 'Вы не на линии')
    ph.done('sign-in: both')

    # the same person, but the administrator has not opened the deliveries to him
    f = Fake()
    f.courier_account = True
    f.driver_account = driver(online=False, courierAccess=False)
    ph = Phone(p, f, signed_in=False, picture_map=True)
    ph.open('/pro')
    sign_in(ph, f.password)
    ph.wait(800)
    ph.sees('no permission: the taxi is open to him, the deliveries are not', 'Водитель такси', 'Доставку водителю открывает администратор')
    ph.sees_no('…and there is no way to the courier\'s side', 'Tarvuz Go')
    ph.open('/pro/courier', wait=4000)
    ph.sees('…even by a direct way', 'Доставка вам не открыта', 'Перейти в такси')
    ph.shot('вход-4-доставка-закрыта')
    f.give('left', 104950, status='IN_DELIVERY')
    ph.open('/pro/courier', wait=6000)
    ph.sees('…but an order already in his hands is finished', 'Везёте клиенту · заказ № 104950')
    ph.done('sign-in: no deliveries')


GROUPS = [{'id': 3, 'name': 'Комфорт', 'level': 3, 'percent': 10, 'fixed': 0, 'main': True, 'on': True}, {'id': 2, 'name': 'Эконом', 'level': 2, 'percent': 8, 'fixed': 0, 'main': False, 'on': False}, {'id': 1, 'name': 'Старт', 'level': 1, 'percent': 5, 'fixed': 0, 'main': False, 'on': True}]


def driver(**over):
    return {'id': 7, 'name': 'Водитель Демо', 'callsign': '00077', 'car': 'Cobalt 01 A 000 AA', 'online': True, 'onlineSince': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(time.time() - 5040)), 'balance': 12000, 'group': 'Комфорт',
            'commissionPercent': 10, 'commissionFixed': 0, 'minBalance': -5000, 'order': None, 'offerLeftS': None, 'refuseLeftS': 0, 'air': [], 'today': {'orders': 2, 'total': 31000}, 'rating': 4.9,
            'groups': json.loads(json.dumps(GROUPS)), 'courierAccess': True, 'courierOn': False, 'onBreak': False, 'breakReason': None, 'next': None, 'nextLeftS': None, 'nextRadiusM': None, **over}


def taxi_order(oid, state, **over):
    now = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
    return {'id': oid, 'groupId': 3, 'state': state, 'source': 'phone', 'client': {'phone': '+998000000401', 'name': 'Дилшод'}, 'contactPhone': None, 'pickup': {'text': 'Ленина, 5', 'lat': DOOR[0], 'lon': DOOR[1]},
            'destination': {'text': 'Автовокзал Бока', 'lat': SHOP[0], 'lon': SHOP[1]}, 'comment': None, 'surcharges': [], 'estimate': 24000, 'total': None, 'payMethod': 'cash', 'createdAt': now, 'startedAt': now, **over}


def phone_of_driver(p, f, courier=False, **kw):
    ph = Phone(p, f, signed_in=courier, picture_map=True, **kw)
    ph.ctx.add_init_script("localStorage.setItem('taxiDriver.token.v1','stand-in-driver-session');")
    ph.open('/pro/taxi', wait=4000)
    return ph


def one_line_for_taxi_and_deliveries(p):
    f = Fake()
    f.status = 'OFFLINE'
    f.driver = driver(courierAccess=False)
    ph = phone_of_driver(p, f, courier=True)
    ph.sees('the line with the hours on it, and what the driver takes', 'На линии · 1:24', 'Беру:', 'Комфорт', 'Старт')
    ph.tap('Профиль')
    ph.wait(900)
    ph.sees('the classes with their own commissions; delivery is opened by the administrator', 'КАКИЕ ЗАКАЗЫ БРАТЬ', 'ваш класс · комиссия 10%', 'Эконом', 'по желанию · комиссия 8%', 'по желанию · комиссия 5%', 'открывает администратор', 'ВАМ ОСТАЛОСЬ', '4,9')
    ph.shot('taxi-9-классы')
    ph.page.get_by_role('switch', name='Эконом').click()
    ph.wait(2800)
    check('a lower class is turned on at the server', [g['on'] for g in f.driver['groups']] == [True, True, True], str(f.driver['groups']))
    check('…and no delivery shift was opened without the permission', f.shift is None, str(f.shift))
    f.driver['courierAccess'] = True
    ph.wait(2600)
    ph.page.get_by_role('switch', name='Доставка').click()
    ph.wait(4500)
    check('delivery is turned on: the courier\'s shift opens by itself', f.driver['courierOn'] and f.shift == 'start', f'{f.driver["courierOn"]} {f.shift}')

    f.offer('g1', 104800, pool=True, seconds=120, pay=9000)
    f.driver['air'] = [{'id': 81, 'groupId': 1, 'pickup': 'Ленина, 5', 'destination': 'Автовокзал', 'estimate': 24000, 'distanceM': 800, 'tripM': 6100, 'payMethod': 'cash'}]
    ph.wait(3500)
    ph.tap('Эфир')
    ph.wait(600)
    ph.sees('one list: the passenger of a lower class with its own commission, and the delivery', 'Заказов: 2', 'Старт', 'Вам 22 800 сум', 'поездка ≈ 6,1 км · 12 мин', 'Доставка', '9 000', 'вам за доставку', 'Взять доставку')
    ph.shot('taxi-10-эфир-общий')
    f.refuse_accept = 'Offer has already been responded to'
    ph.tap('Взять доставку')
    ph.wait(1000)
    ph.sees('a delivery gone to another: said so, and not "check the internet"', 'Эту доставку уже не взять')
    ph.sees_no('…in our words', 'Проверьте интернет', 'already been')
    ph.wait(2500)
    check('…and passengers are offered again', not f.driver['onBreak'], str(f.driver['onBreak']))
    f.refuse_accept = None
    f.slow_accept = 4  # the order is written over to him only some seconds after "accepted"
    ph.tap('Взять доставку')
    seen = []
    for _ in range(16):
        ph.wait(500)
        seen.append(bool(f.driver['onBreak']))
    f.slow_accept = 0
    check('the break does not fall while the delivery is being written over to him', True in seen and all(seen[seen.index(True):]), str(seen))
    check('the taxi is on a break while he delivers', f.driver['onBreak'] and f.driver['breakReason'] == 'delivery', str(f.driver['onBreak']))
    ph.sees('…and the delivery is worked on the courier\'s screen', 'Едете в заведение · заказ № 104800')
    f.orders['g1']['status'] = 'CANCELLED'
    ph.wait(5500)
    ph.tap('Понятно')
    ph.wait(7500)
    check('nothing left to deliver: the taxi goes on by itself', not f.driver['onBreak'], str(f.driver['onBreak']))
    ph.sees('…and his screen is back', 'Ищем заказы рядом', 'Беру:', 'Доставка')

    f.driver['order'] = taxi_order(90, 'assigned')
    ph.wait(4500)
    check('a passenger is his: the delivery shift is closed, nothing is offered there', f.shift == 'end', str(f.shift))
    f.driver['order'] = None
    ph.wait(5000)
    check('…and opens again when he is free', f.shift == 'start', str(f.shift))
    ph.done('one line')


def the_next_order_by_the_end_of_the_trip(p):
    f = Fake()
    f.driver = driver(order=taxi_order(77, 'in_trip'), nextRadiusM=500)
    f.driver['air'] = [{'id': 82, 'groupId': 3, 'pickup': 'Центр, Мира, 7', 'destination': 'Базар', 'estimate': 12000, 'distanceM': 450, 'lat': SHOP[0] + 0.003, 'lon': SHOP[1], 'tripM': 2400, 'payMethod': 'cash'}]
    ph = phone_of_driver(p, f)
    ph.sees('the trip goes on', 'В пути · 3 мин · 1,2 км')
    ph.tap('Эфир')
    ph.wait(500)
    ph.sees('during a trip: only the orders by its end, taken as the next one', 'не дальше 500 м', 'От точки Б', 'Центр, Мира, 7 → Базар', 'Взять следом')
    ph.shot('taxi-11-эфир-в-поездке')
    f.driver['next'] = taxi_order(83, 'offered', pickup={'text': 'Центр, Мира, 7', 'lat': SHOP[0] + 0.003, 'lon': SHOP[1]}, destination={'text': 'Базар', 'lat': SHOP[0] + 0.02, 'lon': SHOP[1]}, estimate=12000)
    f.driver['nextLeftS'] = 14
    ph.wait(3000)
    ph.sees('the next order is offered over the trip', 'СЛЕДУЮЩИЙ ЗАКАЗ РЯДОМ', '≈ 12 000', 'Вам после комиссии: 10 800', 'от точки Б', 'Пропустить', 'Взять следом', 'завершите как обычно')
    ph.shot('taxi-12-следующий')
    ph.tap('Взять следом')
    ph.wait(3500)
    check('it is taken at the server', 'POST /orders/83/accept' in f.log and f.driver['next']['state'] == 'assigned', str(f.driver['next']))
    ph.tap('Карта')
    ph.wait(500)
    ph.sees('…and waits over the taximeter', 'ДАЛЕЕ', 'Центр, Мира, 7 → Базар', 'Завершить поездку')
    ph.shot('taxi-13-взят-следом')
    ph.slide()
    ph.wait(3500)
    ph.sees('the trip is closed: its money first, then the next passenger', 'Поездка завершена', '24 000', 'вам после комиссии 21 600', 'СЛЕДУЮЩИЙ ЗАКАЗ ЖДЁТ', 'К следующему пассажиру')
    ph.shot('taxi-14-завершена')
    ph.tap('К следующему пассажиру')
    ph.wait(1500)
    ph.sees('…and he drives to the next one', 'Едете к клиенту · заказ 83', 'Центр, Мира, 7')
    ph.done('the next order')


def cargo_and_masters(p):
    f = Fake()
    ph = Phone(p, f, signed_in=False)
    ph.open('/pro')
    ph.tap('Грузоперевозки, мастера, техника')
    ph.wait(1200)
    ph.sees('what the work is, before signing in', 'Грузовые, мастера и техника', 'Комиссии пока нет', 'Войти по номеру телефона', 'код по СМС')
    ph.shot('груз-1-вход')
    ph.browser.close()

    job = {'id': 'j1', 'kind': 'YUK', 'category': 'labo', 'description': 'Диван и холодильник, 3 этаж', 'photos': [], 'address': 'Навоий, 12', 'toAddress': 'Мира, 7', 'loaders': 2, 'scheduledAt': None, 'price': '120000', 'status': 'OPEN', 'rating': None, 'createdAt': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()), 'offerCount': 0, 'myOffer': None}
    f = Fake()
    f.market = {'profile': {'id': 'e1', 'name': 'Бахтиёр Демо', 'about': None, 'vehicle': 'Labo 01 B 111 BB', 'kinds': ['YUK', 'TEXNIKA'], 'categories': ['labo'], 'status': 'PENDING', 'rejectReason': None, 'ratingSum': 0, 'ratingCount': 0},
                'feed': [job, dict(job, id='j2', category='isuzu', price=None, description='Перевезти шкаф', loaders=0)], 'work': [],
                'listings': [{'id': 'l1', 'kind': 'TEXNIKA', 'category': 'excavator', 'title': 'Экскаватор JCB', 'description': None, 'photos': [], 'price': '250000', 'minHours': 2, 'fromPlace': None, 'toPlace': None, 'departAt': None, 'seats': 0, 'seatsLeft': 0, 'status': 'ACTIVE', 'executor': None,
                              'bookings': [{'id': 'b1', 'startAt': job['createdAt'], 'hours': 4, 'seats': None, 'pickup': None, 'note': 'Выкопать траншею', 'total': '1000000', 'status': 'PENDING', 'rating': None, 'createdAt': job['createdAt'], 'client': {'name': 'Сардор', 'phone': '+998000000333'}}]}]}
    ph = Phone(p, f, signed_in=False)
    ph.ctx.add_init_script("localStorage.setItem('web.delivery_mini_app_token','stand-in-client-session');")
    ph.open('/pro', wait=4000)
    ph.sees('the only work this person has opens by itself; the form waits for the operator', 'Анкета на проверке')
    f.market['profile']['status'] = 'APPROVED'
    ph.wait(9000)
    ph.sees('approved: the requests, with a price and without', 'Заявки', 'Грузовые · Лабо', '120 000', 'Навоий, 12 → Мира, 7', 'Грузчиков: 2', 'Взять заказ', 'Предложить', 'выбирает клиент')
    ph.shot('груз-2-заявки')
    f.fail['POST /market/jobs/j1/accept'] = (409, 'This job is no longer open')
    ph.tap('Взять заказ')
    ph.wait(1500)
    ph.sees('somebody was faster: said in his language', 'Эту заявку уже взял другой исполнитель')
    ph.page.get_by_placeholder('Ваша цена, сум').fill('150000')
    ph.tap('Предложить')
    ph.wait(1500)
    check('his price goes to the client', f.market['feed'][1]['myOffer'] == '150000', str(f.market['feed'][1]))
    ph.tap('Моя техника')
    ph.wait(500)
    ph.sees('his machinery and who wants it', 'Экскаватор JCB', '4 ч', 'Сардор', 'Подтвердить', 'Отклонить')
    ph.shot('груз-3-техника')
    ph.tap('Подтвердить')
    ph.wait(1500)
    ph.sees('confirmed: the client\'s phone is open', 'Подтверждено', 'Позвонить', 'Выполнено')
    ph.tap('Заявки')
    ph.wait(400)
    ph.tap('Взять заказ')
    ph.wait(2500)
    ph.sees('the order he has taken: where, what, the client and one button', 'В работе', 'ОТКУДА', 'КУДА', '120 000 сум', 'Азиз', 'Работа выполнена')
    check('the order with a price is his', f.market['work'] and f.market['work'][0]['id'] == 'j1', str(f.market['work'])[:200])
    ph.shot('груз-4-заказ')
    ph.open('/pro?exec=1', wait=3500)
    ph.tap('Мои заказы')
    ph.wait(500)
    ph.sees('…and stands among his orders', 'В работе', 'Навоий, 12 → Мира, 7', 'Открыть')
    ph.tap('Профиль')
    ph.wait(400)
    ph.sees('his profile', 'Бахтиёр Демо', 'Анкета', 'Режим работы', 'Выйти из аккаунта')
    ph.shot('груз-5-профиль')
    ph.done('cargo')


def the_taxi_drivers_screen_with_the_shared_look(p):
    """The buttons and the slider are one for the two sections: the driver's screen must still draw and work with them."""
    f = Fake()
    f.driver = {'id': 7, 'name': 'Водитель Демо', 'callsign': '00077', 'car': 'Cobalt 01 A 000 AA', 'online': True, 'balance': 12000, 'group': 'Стандарт', 'commissionPercent': 10, 'commissionFixed': 0,
                'minBalance': -5000, 'order': None, 'offerLeftS': None, 'refuseLeftS': 0, 'air': [], 'today': {'orders': 2, 'total': 31000}}
    ph = Phone(p, f, picture_map=True)
    ph.ctx.add_init_script("localStorage.setItem('taxiDriver.token.v1','stand-in-driver-session');")
    ph.open('/pro/taxi', wait=4000)
    ph.sees('the driver on the line: the map with the line switch and the day', 'На линии', 'Уйти с линии', 'Ищем заказы рядом', 'СЕГОДНЯ ВАМ', '27 900', 'Карта', 'Эфир', 'Заказы', 'Профиль')
    ph.shot('taxi-1-map')
    f.driver['air'] = [{'id': 81, 'pickup': 'Ленина, 5', 'destination': 'Автовокзал', 'estimate': 24000, 'distanceM': 800}, {'id': 82, 'pickup': 'Центр', 'destination': None, 'estimate': 12000, 'distanceM': 1400}]
    ph.wait(2500)
    ph.tap('Эфир')
    ph.wait(500)
    ph.sees('free orders: the money, the minutes to the passenger, one button', 'Ленина, 5 → Автовокзал', '24 000', '≈ 2 мин', 'Пассажир от вас в 0,8 км', 'Вам 21 600 сум', 'Взять')
    ph.sees_no('no "minutes ago" and no filters in the free orders', 'назад', 'Дороже', 'НОВЫЙ')
    ph.shot('taxi-2-air')
    ph.tap('Заказы')
    ph.wait(800)
    ph.sees('my orders: now, today, the balance operations', 'Мои заказы', 'СЕЙЧАС', 'СЕГОДНЯ', 'ОПЕРАЦИИ ПО БАЛАНСУ', 'ВЫПОЛНЕНО СЕГОДНЯ', 'Школа 3 → Вокзал', '24 000', 'вам 21 600', 'клиент не вышел')
    ph.tap('Показать')
    ph.wait(400)
    ph.sees('the balance operations open under them', 'Комиссия · заказ 75', '-2 400', 'Пополнение', '+20 000')
    ph.shot('taxi-3-orders')
    ph.tap('Профиль')
    ph.wait(500)
    ph.sees('the profile: the earnings of the day inside it', 'Водитель Демо', 'ВАМ ОСТАЛОСЬ', '27 900', 'Клиенты заплатили: 31 000', 'Навигатор', 'Язык', 'Выйти из аккаунта')
    ph.shot('taxi-4-profile')
    f.driver['air'] = []
    f.driver['offerLeftS'] = 12
    f.driver['order'] = {'id': 76, 'state': 'offered', 'source': 'app', 'client': {'phone': '+998000000400', 'name': 'Клиент'}, 'contactPhone': None, 'pickup': {'text': 'Ленина, 5', 'lat': DOOR[0], 'lon': DOOR[1]},
                         'destination': {'text': 'Автовокзал Бока', 'lat': SHOP[0], 'lon': SHOP[1]}, 'comment': None, 'surcharges': [], 'estimate': 24000, 'total': None, 'payMethod': 'cash', 'createdAt': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())}
    ph.wait(3000)
    ph.sees('a new order: skip at the top, accept with the countdown at the bottom', 'Пропустить', 'НОВЫЙ ЗАКАЗ', '≈ 24 000', 'ЗАБРАТЬ ПАССАЖИРА', 'Ленина, 5', 'ВЕЗТИ', 'Автовокзал Бока', 'Наличные', 'Принять заказ')
    ph.sees_no('no "time is up" screen', 'Время вышло', 'Заказ недоступен')
    ph.shot('taxi-5-offer')
    f.driver['offerLeftS'] = 0  # the seconds are out, the server has not taken the order away yet
    ph.wait(3000)
    ph.sees_no('when the seconds are out the offer leaves the screen by itself, nothing is said', 'НОВЫЙ ЗАКАЗ', 'Принять заказ', 'Время вышло', 'недоступен')
    ph.tap('Карта')
    ph.wait(400)
    ph.sees('…and the driver is back on his map', 'Ищем заказы рядом')
    offer = dict(f.driver['order'])
    f.driver['order'] = None; f.driver['offerLeftS'] = None
    ph.wait(2500)
    f.driver['order'] = dict(offer, id=78); f.driver['offerLeftS'] = 14
    ph.wait(3000)
    ph.tap('Пропустить')
    ph.wait(3000)
    check('skip refuses the order at the server', 'POST /orders/78/refuse' in f.log, str([line for line in f.log if 'orders' in line]))
    ph.sees('…and the map is back', 'Ищем заказы рядом')
    f.driver['order'] = dict(offer, id=79); f.driver['offerLeftS'] = 14
    ph.wait(3000)
    ph.tap('Принять заказ', exact=False)
    ph.wait(3500)
    check('accept takes the order at the server', 'POST /orders/79/accept' in f.log, str([line for line in f.log if 'orders' in line]))
    ph.sees('…and the driver is on the way to the client', 'Едете к клиенту · заказ 79')
    f.driver['order'] = None
    f.driver['air'] = [{'id': 81, 'pickup': 'Ленина, 5', 'destination': 'Автовокзал', 'estimate': 24000, 'distanceM': 800}]
    ph.wait(3000)
    ph.tap('Эфир')
    ph.wait(500)
    ph.tap('Взять')
    ph.wait(3500)
    check('"take" in the free orders takes the order at the server', 'POST /orders/81/accept' in f.log, str([line for line in f.log if 'orders' in line]))
    ph.sees('…and the order is his', 'Едете к клиенту · заказ 81')
    f.driver['online'] = False; f.driver['order'] = None; f.driver['air'] = []
    ph.wait(3000)
    ph.tap('Эфир')
    ph.wait(500)
    ph.sees('off the line the free orders say why they are empty and give the button', 'Вы не на линии', 'Выйти на линию')
    ph.shot('taxi-6-air-off')
    f.driver['online'] = True
    f.driver['offerLeftS'] = None
    f.driver['order'] = {'id': 77, 'state': 'assigned', 'source': 'phone', 'client': {'phone': '+998000000401', 'name': 'Клиент'}, 'contactPhone': None, 'pickup': {'text': 'Навоий, 12', 'lat': DOOR[0], 'lon': DOOR[1]},
                         'destination': None, 'comment': None, 'surcharges': [], 'estimate': 9000, 'total': None, 'payMethod': 'cash', 'createdAt': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())}
    ph.wait(3500)
    ph.sees('an order: on the way to the client, with the slider', 'Едете к клиенту · заказ 77', 'ПОДАЧА', 'Навоий, 12', 'Позвонить', 'Я на месте')
    ph.shot('taxi-6b-к-клиенту')
    ph.slide()
    ph.wait(3500)
    check('the slider sends the step', 'POST /orders/77/arrived' in f.log, str([line for line in f.log if 'orders' in line]))
    ph.sees('…and the screen moves on', 'Ждёте клиента · заказ 77', 'ожидание', 'Клиент в машине · начать', 'Клиент не вышел')
    ph.shot('taxi-7-ждёт')
    top, low = ph.pull_sheet()
    check('the sheet of the driver\'s order goes down too', low > top + 60, f'{top} -> {low}')
    ph.pull_sheet(up=True)
    ph.tap('Эфир')
    ph.wait(500)
    ph.sees('the free orders during a trip: said plainly why there are none', 'Сначала заберите клиента', 'Вернуться к заказу')
    ph.tap('Заказы')
    ph.wait(500)
    ph.sees('my orders: the one in hand', 'Заказ 77', 'Навоий, 12', 'Открыть')
    ph.tap('Открыть')
    f.driver['order'].update(state='in_trip', startedAt=time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()), destination={'text': 'Автовокзал Бока', 'lat': SHOP[0], 'lon': SHOP[1]})
    ph.wait(3500)
    ph.sees('the trip: the taximeter on the sheet', 'В пути · 3 мин · 1,2 км', 'Тариф', 'Ждём GPS: расстояние не считается', 'Остановка', 'Завершить поездку', 'ВЕЗТИ', 'Автовокзал Бока')
    ph.shot('taxi-8-поездка')
    ph.tap('расчёт')
    ph.wait(500)
    ph.sees('a tap on the sum opens what it is made of', 'Посадка', 'Окончательную сумму считает сервер')
    ph.done('taxi')


def the_taxi_card_and_a_lost_order(p):
    """What the acceptance check of 30 December found: "take" on the card while the app knows nothing yet, and an order that is gone."""
    f = Fake()
    f.driver = driver()
    ph = phone_of_driver(p, f)
    ph.page.evaluate("history.pushState({}, '', '/pro/taxi?accept=501'); dispatchEvent(new PopStateEvent('popstate'))")
    ph.wait(2500)
    ph.sees_no('"take" on the card, the order is not known to the screen yet: it waits', 'Этого заказа уже нет')
    f.driver.update(order=taxi_order(501, 'offered'), offerLeftS=14)
    ph.wait(4000)
    check('…and takes it when it is there', 'POST /orders/501/accept' in f.log, str([x for x in f.log if '501' in x]))

    f.driver.update(order=taxi_order(501, 'assigned'), offerLeftS=None)
    ph.wait(3000)
    f.past_taxi = [{'id': 501, 'state': 'cancelled'}]
    f.driver.update(order=None)
    ph.wait(3500)
    ph.sees('cancelled by the office: said', 'Заказ отменён. К этому клиенту ехать не нужно')

    f.driver.update(order=taxi_order(502, 'in_trip'), next=taxi_order(503, 'assigned'))
    ph.wait(9000)
    f.past_taxi = [{'id': 503, 'state': 'cancelled'}]
    f.driver.update(next=None)
    ph.wait(3000)
    ph.sees('the next order is cancelled while he still drives: said too', 'Заказ отменён')
    ph.wait(7000)
    f.past_taxi = [{'id': 502, 'state': 'done'}]
    f.driver.update(order=None)
    ph.wait(3500)
    ph.sees_no('the operator has closed the trip: not called a cancelled order', 'Заказ отменён', 'снят с вас')
    ph.done('taxi card')


def the_order_signal_screen(p):
    """What the phone must allow for the card over other apps, the check and the sounds; Android's own part is played by a stand-in."""
    ph = Phone(p, Fake())
    ph.ctx.add_init_script("""window.tarvuzOfferStandIn={calls:[],now:{sdk:35,overlay:false,fullScreen:true,battery:true,xiaomi:true,popup:false,lock:null},status(){return this.now},
      show:()=>true,stop(){},session(){},taxiSession(){},language(){},showCard(){},hideCard(){},askBattery:()=>true,openOverlay(){this.calls.push('overlay');return true},openFullScreen:()=>true,
      openXiaomi(){this.calls.push('xiaomi');return true},openDetails(){this.calls.push('details');return true},openBell:()=>true,play(s){this.calls.push('play '+s)},test(j,ms){this.calls.push('test '+ms)}}""")
    ph.open('/pro/phone', wait=3500)
    ph.sees('each switch with what it is now', 'Сигнал о заказе', 'Поверх других программ', 'Всплывающие окна в фоне', 'На заблокированном экране', 'Прислать пробный заказ')
    ph.sees_no('the way round the ban of Android 15 is not shown before it is needed', 'Разрешить ограниченные настройки')
    ph.page.get_by_role('button', name='Включить: Поверх других программ').click()
    ph.wait(500)
    ph.sees('the switch did not go on: said how to allow it', 'Разрешить ограниченные настройки', 'Открыть страницу приложения')
    ph.shot('11-сигнал-о-заказе')
    ph.tap('Открыть страницу приложения')
    ph.tap('Прислать пробный заказ')
    ph.wait(300)
    ph.sees('the check says what to do now', 'Сверните приложение')
    ph.tap('Заказ отменён')
    calls = ph.page.evaluate('tarvuzOfferStandIn.calls')
    check('each button does its own thing', calls == ['overlay', 'details', 'test 6000', 'play cancelled'], str(calls))
    ph.page.evaluate("Object.assign(tarvuzOfferStandIn.now,{overlay:true,popup:true,lock:true})")
    ph.wait(3500)
    ph.sees_no('all is on: nothing left to press', 'Включить', 'Разрешить ограниченные настройки')
    ph.done('order signal')


def a_call_from_the_map_and_the_card(p):
    """The owner's own order of 30 December: long names in two languages, no address yet; and "take" pressed on the card over another app."""
    f = Fake()
    ph = Phone(p, f, picture_map=True)
    o = f.give('m1', 107062, status='COURIER_ACCEPTED', source='PARTNER_COURIER', items=[], total='8000.00', comment=None, deliveryAddress=None, payment=None, paymentMethod='CASH',
               deliveryComment='Адрес сообщит диспетчер — позвоните / Manzilni dispetcher aytadi — qo‘ng‘iroq qiling', receiverPhone='+998000000301', receiverName='Oqtepa Lavash, Фастфуд / Fastfud')
    o['partner'] = {**(o.get('partner') or {}), 'name': 'Tarvuz Kuryer — вызовы с карты'}
    o['branch'] = {**o['branch'], 'name': 'Oqtepa Lavash, Фастфуд / Fastfud', 'address': 'Oqtepa Lavash, Фастфуд / Fastfud'}
    o['deliveryLatitude'] = o['deliveryLongitude'] = None
    ph.open(wait=6000)
    ph.sees('a call from the map: the place itself, in one language, and the sum to take', 'Oqtepa Lavash, Фастфуд', 'Получить с получателя', '14 500 сум', 'Подробнее', 'Я на месте')
    ph.sees_no('…without the service name and the other language', 'вызовы с карты', 'Fastfud')
    ph.shot('10-вызов-с-карты')
    bar = lambda: ph.page.get_by_role('button', name='Опустить шторку').bounding_box()['y']
    middle = bar()
    ph.tap('Подробнее')
    ph.wait(500)
    check('"more" pulls the sheet up', bar() < middle - 40, f'{middle} -> {bar()}')
    ph.shot('10b-шторка-вверху')
    ph.drag_sheet(60, middle)
    check('a drag down from the middle of the sheet brings it back', abs(bar() - middle) < 12, f'{middle} -> {bar()}')
    ph.drag_sheet(60, middle)
    low = ph.page.get_by_role('button', name='Поднять шторку').bounding_box()['y']
    check('…and the next one puts it down, from any place of it', low > middle + 80, f'{middle} -> {low}')
    ph.shot('10c-шторка-внизу')
    o['status'] = 'IN_DELIVERY'
    ph.wait(5000)
    ph.sees('no address yet: the dispatcher is to be phoned', 'Адрес уточняется', 'Диспетчер', 'Клиенту')
    ph.sees_no('…and no navigator to nowhere', 'Навигатор', 'Manzilni')
    ph.shot('10d-нет-адреса')
    ph.done('call from the map')

    f = Fake()
    ph = Phone(p, f)
    f.offer('k1', 104950, seconds=40)
    ph.open('/pro/courier?accept=offer-k1', wait=6000)
    ph.sees('"take" on the card over another app: the order is his', 'Едете в заведение · заказ № 104950')
    ph.done('taken on the card')
    f = Fake()
    ph = Phone(p, f)
    ph.open('/pro/courier?accept=offer-gone', wait=10500)
    ph.sees('…and when it has gone meanwhile, it is said', 'Этого заказа уже нет')
    ph.done('gone')


if __name__ == '__main__':
    if not os.path.isfile(os.path.join(ROOT, 'index.html')):
        sys.exit(f'{ROOT} has no web export of Tarvuz Pro: see the top of this file')
    web.serve(ROOT, PORT)
    with sync_playwright() as playwright:
        for scenario in (free_on_the_line, one_order_from_offer_to_delivered, orders_the_office_gives_and_takes, several_orders_and_how_they_are_paid, the_moment_after_accepting_and_the_navigator, no_route_server, uzbek_and_off_the_line, the_screens_he_only_reads, one_sign_in_for_the_driver_and_the_courier,
                         the_taxi_drivers_screen_with_the_shared_look, one_line_for_taxi_and_deliveries, the_next_order_by_the_end_of_the_trip, cargo_and_masters, a_call_from_the_map_and_the_card, the_taxi_card_and_a_lost_order, the_order_signal_screen):
            if os.environ.get('ONLY') and os.environ['ONLY'] not in scenario.__name__:
                continue
            before = len(failed)
            try:
                scenario(playwright)
            except Exception as e:  # a tap that found nothing to tap
                failed.append(f'{scenario.__name__} stopped: {str(e).splitlines()[0]}')
            print(('ok   ' if len(failed) == before else 'FAIL ') + scenario.__name__.replace('_', ' '))
    for line in failed:
        print('  -', line)
    print(f'{passed} checks passed' + (f', {len(failed)} failed' if failed else ''))
    sys.exit(1 if failed else 0)
