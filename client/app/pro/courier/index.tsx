import * as Location from 'expo-location';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, useWindowDimensions, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WebMap from '@/go/components/WebMap';
import { useLocale } from '@/go/lib/i18n';
import { unitOf } from '@/go/lib/money';
import { usePublicConfig } from '@/go/lib/public-config';
import { usePolling } from '@/go/lib/use-polling';
import { PRO_BUILD } from '@/config';
import { notifyGone, notifyOffer, notifyOrderChange, playAlert } from '@/kuryer/alert';
import { hushOffer } from '@/kuryer/notify';
import { askPhone, usePhoneLacks } from '@/phone-permissions';
import { api, ApiError } from '@/kuryer/api';
import { useAuth } from '@/kuryer/auth-context';
import { clockOffset } from '@/kuryer/clock';
import ProChat from '@/kuryer/components/ProChat';
import { confirm, sendStep } from '@/kuryer/confirm';
import { setShiftScreen, willTake } from '@/kuryer/location';
import { Cant, Meter, NavChoice, Notice, PayBox, useNavChoice } from '@/kuryer/pro-parts';
import { courierRoute } from '@/kuryer/route';
import { useShift } from '@/kuryer/shift';
import {
  clientOf,
  clock,
  CourierOrder,
  distanceText,
  dropOf,
  Goal,
  isCourierCall,
  itemCount,
  metres,
  money,
  Offer,
  payOf,
  Point,
  secondsLeft,
  shopOf,
  shopState,
  noAddress,
  splitOffers,
  stageOf,
  WAIT_HINT_S,
  waitedS,
} from '@/kuryer/steps';
import { useL } from '@/l';
import { AMBER_BG, AMBER_INK, B5, B6, B7, BG, Box, Btn, G, GD, H, INK, LINE, MUTE, RED, Slide, Small, SOFT } from '@/pro-look';
import { NavPoint, openExternalNav } from '@/taxi-meter/extnav';
import Navigator from '@/taxi-meter/Navigator';
import { pauseTaxi, resumeTaxi, takingDelivery } from '@/both';
import { NavRoute, TaxiError } from '@/taxiDriver';
import { BottomSheet, MiniLine, Stop, StopsBar, CountBtn, Empty, EtaBadge, FeedCard, Icon, LineBar, OrderPlate, PayBadge, Place, Row, SkipPill, Steps, TabBar, TabItem, Tile, TodayStrip, useStayAwake, useWorkBack, WeekBars } from '@/pro-kit';

type Tab = 'map' | 'air' | 'orders' | 'profile';
/** Bo‘ka: where the map opens until the phone knows where it is. */
const BOKA_CENTER: [number, number] = [40.8111, 69.1986];
/** How fast a courier gets to a place, in metres a minute: for the minutes written on an order (the server gives none). */
const PACE: Record<string, number> = { WALK: 80, BICYCLE: 200, MOTORCYCLE: 400, CAR: 500 };

/** An order the courier holds, as the list of his open deliveries gives it (the server puts them in the order to do them). */
type OpenDelivery = { id: string; order: { id: string; orderNumber?: number | null; status: string; partner?: { name?: string | null } | null; branch?: { id?: string; name?: string | null } | null } };
type Today = { today: number; deliveriesToday: number; hoursOnlineToday: number };
/** A finished order in the list of his work (GET /couriers/me/history). */
type Past = { orderId: string; orderNumber: number | null; status: string; finishedAt: string; from: { name: string }; to: string | null; distanceKm: number | null; courierPay: number | null };
type Balance = { balance: number; blockBelow: number; blocked: boolean };
type Settings = { groupPickupByBranch?: boolean; courierSelfReleaseEnabled?: boolean };
/** What became of an order that is not the courier's job any more, said once on the whole screen. */
type Ended = { number: string; kind: 'cancelled' | 'failed' | 'taken' | 'released'; carrying: boolean };

const numberOf = (o: { orderNumber?: number | null } | null | undefined) => (o?.orderNumber ? `№ ${o.orderNumber}` : '');
/** Hours on the line as h:mm (2:05): the same in Uzbek and Russian. */
const hoursText = (hours: number) => {
  const total = Math.max(0, Math.round(hours * 60));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/**
 * The courier's section of Tarvuz Pro, made the way the taxi driver's section is (app/pro/taxi.tsx): one screen that shows
 * the one thing to do now, and one slider that confirms it.
 *
 *   on the line → a new order with its countdown → to the restaurant → "picked up" → to the client → "I am here" → "delivered"
 *
 * What is on it at each step is a courier's, not a driver's: where to take the order from and its number to say at the
 * counter, what is in the bag, who the client is and how to find the door, what to take from him (cash and the change, or
 * nothing), the call and the chat. The steps and the words on them follow what courier services do (Yandex Delivery,
 * Wolt, Glovo): the pick-up and the hand-over are each one confirmation, made at the place.
 */
export default function CourierHome() {
  const L = useL();
  const { locale, setLocale, t } = useLocale();
  const ru = locale === 'ru';
  const { courier, refreshCourier } = useAuth();
  const shift = useShift();
  const nav = useNavChoice();
  const config = usePublicConfig();
  const insets = useSafeAreaInsets();
  /** a small phone: less air between the parts, one line where there are two */
  const winH = useWindowDimensions().height;
  const low = winH < 700;
  const params = useLocalSearchParams<{ order?: string; from?: string; accept?: string }>();

  const [offers, setOffers] = useState<Offer[]>([]);
  const [deliveries, setDeliveries] = useState<OpenDelivery[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [order, setOrder] = useState<CourierOrder | null>(null);
  const [done, setDone] = useState<CourierOrder | null>(null);
  const [ended, setEnded] = useState<Ended | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now() + clockOffset());
  const [here, setHere] = useState<Point | null>(null);
  const [route, setRoute] = useState<NavRoute | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [cant, setCant] = useState(false);
  const [chat, setChat] = useState(false);
  const [contents, setContents] = useState(false);
  /** at the restaurant's counter: the list of what must be in the bag is open; `ticked` are its lines already put in */
  const [checking, setChecking] = useState(false);
  const [ticked, setTicked] = useState<number[]>([]);
  const [past, setPast] = useState<Past[] | null>(null);
  /** how much of the map the sheet covers */
  const [sheetH, setSheetH] = useState(300);
  const [week, setWeek] = useState<{ date: string; total: number }[] | null>(null);
  const [today, setToday] = useState<Today | null>(null);
  const [balance, setBalance] = useState<Balance | null>(null);
  const [settings, setSettings] = useState<Settings>({});
  /** the client moved the point or changed the address while the courier was on the way */
  const [moved, setMoved] = useState(false);
  /** every order in hand but the one on the screen, whole: the list of deliveries names only the restaurant */
  const [others, setOthers] = useState<Record<string, CourierOrder>>({});
  /** how many looks in a row found the order his but not yet accepted (waiting for his "accept", or still being written over to him) */
  const [waitsAccept, setWaitsAccept] = useState(0);
  const [locating, setLocating] = useState<'busy' | 'ok' | 'fail' | null>(null);
  const [tab, setTab] = useState<Tab>('map');
  const offerSpan = useRef<{ id: string; total: number }>({ id: '', total: 20 });

  const pos = useRef<(Point & { accuracy: number | null }) | null>(null);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selected;
  const orderRef = useRef<CourierOrder | null>(null);
  orderRef.current = order;
  const busyRef = useRef<string | null>(null);
  /**
   * Orders whose end the courier has just been shown, and when: a list of deliveries asked a moment earlier may still name
   * one, and it must not come back onto the screen. Only for half a minute — the dispatcher can give him the same order again.
   */
  const finished = useRef(new Map<string, number>());
  const justEnded = (id: string) => {
    const at = finished.current.get(id);
    return at != null && Date.now() - at < 30000;
  };
  const lastStart = useRef(0);
  /** the order on the map was chosen by the app, not by him */
  const byItself = useRef(0);
  const lacks = usePhoneLacks();
  /** when he was last seen at the restaurant of this order: the server looks at the best place of the last three minutes, not at the last one */
  const wasNear = useRef<{ id: string; at: number }>({ id: '', at: 0 });
  /** the order for which he has asked to try "picked up" anyway: the phone's place may be wrong, the server decides */
  const [tryPick, setTryPick] = useState<string | null>(null);
  const lastAddress = useRef<string | null>(null);

  const say = (e: unknown) => setError(e instanceof ApiError ? e.message : e instanceof TaxiError ? (e.status === 409 ? L('Taksida buyurtmangiz bor yoki taksi javob bermadi. Taksi ekranini tekshiring.', 'У вас заказ такси, или такси не дало паузу. Проверьте экран такси.') : e.message) : L('Internetni tekshiring', 'Проверьте интернет'));
  // an error says what has just gone wrong: it does not stay on the screen once that is long past
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 15000);
    return () => clearTimeout(timer);
  }, [error]);

  // ── what the server says ────────────────────────────────────────────────────────────────────────────────────────

  const loadDay = useCallback(() => {
    api.get<Today & { last7Days?: { date: string; total: number }[] }>('/couriers/me/earnings').then((x) => { setToday(x); setWeek(x.last7Days ?? null); }).catch(() => undefined);
    api.get<Balance>('/couriers/me/balance').then(setBalance).catch(() => undefined);
  }, []);

  /** The order on the screen has reached its end: delivered (the result is shown), or cancelled, stopped or taken away. */
  const close = useCallback(
    (o: CourierOrder | null, kind: 'done' | Ended['kind']) => {
      const was = orderRef.current;
      const id = o?.id ?? was?.id ?? selectedRef.current;
      if (id) finished.current.set(id, Date.now());
      if (kind === 'done' && o) setDone(o);
      else {
        // not for what he has just done himself
        if (kind !== 'released' && id) void notifyGone(kind === 'cancelled' ? L('Buyurtma bekor qilindi', 'Заказ отменён') : L('Buyurtma sizdan olindi', 'Заказ снят с вас'), numberOf(o ?? was), id);
        setEnded({ number: numberOf(o ?? was), kind: kind as Ended['kind'], carrying: ['toClient', 'atClient'].includes(stageOf(was?.status)) });
      }
      setSelected(null);
      setOrder(null);
      setNavOpen(false);
      setCant(false);
      setChat(false);
      loadDay();
    },
    [loadDay],
  );

  /** The order on the screen, asked from the server. Gives the fresh order back (null: no answer, or it is not on the screen any more). */
  const loadOrder = useCallback(async (): Promise<CourierOrder | null> => {
    const id = selectedRef.current;
    if (!id) return null;
    let o: CourierOrder;
    try {
      o = await api.get<CourierOrder>(`/orders/${id}`);
    } catch (e) {
      // "not your delivery": the dispatcher gave it to another courier
      if (e instanceof ApiError && (e.status === 403 || e.status === 404) && selectedRef.current === id) close(null, 'taken');
      return null;
    }
    if (selectedRef.current !== id) return null; // the courier has switched to another order meanwhile
    const stage = stageOf(o.status);
    if (stage === 'done') close(o, 'done');
    else if (stage === 'off') close(o, o.status === 'CANCELLED' ? 'cancelled' : 'failed');
    else {
      setOrder(o);
      setWaitsAccept((n) => (stage === 'assigned' ? n + 1 : 0));
      // "Picked up" went through but the step after it did not (the network dropped between the two): finished quietly,
      // so the client is told the courier is on the way.
      if (o.status === 'PICKED_UP' && !busyRef.current && Date.now() - lastStart.current > 8000) {
        lastStart.current = Date.now();
        sendStep(o.id, 'start').catch(() => undefined);
      }
    }
    return o;
  }, [close]);

  const loadDeliveries = useCallback(async () => {
    try {
      setDeliveries(await api.get<OpenDelivery[]>('/couriers/me/deliveries'));
    } catch {
      // the last list stays
    }
  }, []);

  const loadOffers = useCallback(async () => {
    try {
      const fetched = await api.get<Offer[]>('/couriers/me/offers');
      setOffers((prev) => (prev.length === fetched.length && prev.every((o, i) => o.id === fetched[i].id) ? prev : fetched));
    } catch {
      // the last list stays
    }
  }, []);

  const isOnline = shift.isOnline;
  useStayAwake(isOnline || !!selected, 'courier');
  useEffect(() => {
    if (isOnline) loadOffers();
    else setOffers([]);
  }, [isOnline, loadOffers]);
  // an offer waits about 20 seconds for an answer: it must be on the screen within a couple of them
  usePolling(loadOffers, 2000, isOnline);
  usePolling(loadDeliveries, 5000);
  usePolling(() => void loadOrder(), 4000, !!selected);
  // the dispatcher can end the shift or block the courier from the office
  usePolling(() => void refreshCourier().catch(() => undefined), 20000);

  useFocusEffect(
    useCallback(() => {
      // while this screen is in front it finds the offers itself; anywhere else the shift's background service does (and rings)
      setShiftScreen(true);
      loadDeliveries();
      loadDay();
      void loadOrder();
      const tick = setInterval(() => {
        setNow(Date.now() + clockOffset());
        const p = pos.current;
        if (p) setHere((h) => (h && Math.abs(h.lat - p.lat) < 0.00005 && Math.abs(h.lon - p.lon) < 0.00005 ? h : { lat: p.lat, lon: p.lon }));
      }, 1000);
      return () => {
        setShiftScreen(false);
        clearInterval(tick);
      };
    }, [loadDeliveries, loadDay, loadOrder]),
  );

  useEffect(() => {
    api.get<Settings>('/couriers/me/dispatch-settings').then(setSettings).catch(() => undefined);
  }, []);

  // Where the phone is, for the map, the way and the distance to the restaurant. The permission is asked when the shift
  // starts (after the courier has read why it is needed), never from here.
  useFocusEffect(
    useCallback(() => {
      let sub: Location.LocationSubscription | undefined;
      let gone = false;
      (async () => {
        const p = await Location.getForegroundPermissionsAsync().catch(() => null);
        if (!p?.granted || gone) return;
        sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 5 }, (l) => {
          pos.current = { lat: l.coords.latitude, lon: l.coords.longitude, accuracy: l.coords.accuracy ?? null };
        });
        if (gone) sub.remove();
      })();
      return () => {
        gone = true;
        sub?.remove();
      };
      // asked again when the shift starts: that is when the permission is given
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOnline]),
  );

  // ── which order is on the screen ────────────────────────────────────────────────────────────────────────────────

  // The first of his open deliveries, unless he chose another; never while the end of the last one is still being shown.
  useEffect(() => {
    if (selected || done || ended || !deliveries) return;
    const next = stops(deliveries)[0];
    if (!next) return;
    // the ways to the stops are not known yet at the first look: the choice is made anew when they are
    byItself.current = Date.now();
    setSelected(next.id);
    setTab('map'); // the order is the thing to do now
  }, [deliveries, selected, done, ended]);

  useEffect(() => {
    const list = (deliveries ?? []).filter((d) => !justEnded(d.order.id));
    // only in the first seconds, while he has touched nothing: later the screen must not change under his hand
    if (!byItself.current) return;
    if (list.length < 2 || Date.now() - byItself.current > 10000 || chat || navOpen || cant || checking || busyRef.current) {
      byItself.current = 0;
      return;
    }
    if (!here || list.some((d) => !others[d.order.id])) return;
    byItself.current = 0;
    const best = stops(list)[0];
    if (best && best.id !== selected) setSelected(best.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [others, deliveries, here]);

  // A notification or the list of deliveries leads to one order: shown here while it is open, on its own page once it is not.
  const wanted = typeof params.order === 'string' && params.order ? params.order : null;
  const wantedDone = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted) wantedDone.current = null;
    // once for each time it is asked: the list of deliveries comes again every few seconds, the courier's own choice stays
    if (!wanted || !deliveries || wantedDone.current === wanted) return;
    wantedDone.current = wanted;
    router.setParams({ order: undefined });
    if (deliveries.some((d) => d.order.id === wanted)) {
      setDone(null);
      setEnded(null);
      byItself.current = 0;
      setSelected(wanted);
      setTab('map');
    } else if (!justEnded(wanted)) router.push({ pathname: '/pro/courier/delivery/[id]', params: { id: wanted } });
  }, [wanted, deliveries]);

  // another order chosen: its own details, from the start
  useEffect(() => {
    setOrder((o) => (o && o.id === selected ? o : null));
    setRoute(null);
    setMoved(false);
    setCant(false);
    setChat(false);
    setContents(false);
    setChecking(false);
    setTicked([]);
    setWaitsAccept(0);
    setError(null);
    lastAddress.current = null;
    if (selected) void loadOrder();
  }, [selected, loadOrder]);

  // the pay for a delivered order is written a moment after it closes: asked again a few times instead of showing nothing
  const doneId = done?.id;
  const doneHasPay = done?.courierPay != null;
  useEffect(() => {
    if (!doneId || doneHasPay) return;
    const timers = [700, 1600, 3000, 5000, 8000].map((ms) =>
      setTimeout(() => {
        api
          .get<CourierOrder>(`/orders/${doneId}`)
          .then((o) => setDone((d) => (d && d.id === o.id ? o : d)))
          .catch(() => undefined);
      }, ms),
    );
    return () => timers.forEach(clearTimeout);
  }, [doneId, doneHasPay]);

  // the client moved the point or changed the address on the way: said loudly
  const addressKey = order ? `${order.deliveryLatitude ?? ''}|${order.deliveryLongitude ?? ''}|${order.deliveryComment ?? ''}|${order.receiverPhone ?? ''}` : null;
  useEffect(() => {
    if (addressKey === null) return;
    if (lastAddress.current !== null && lastAddress.current !== addressKey) {
      setMoved(true);
      notifyOrderChange(L('Mijoz manzili yangilandi', 'Адрес клиента обновлён'), orderRef.current?.deliveryComment || '', String(orderRef.current?.id ?? ''));
      Vibration.vibrate([0, 250, 120, 250]);
    }
    lastAddress.current = addressKey;
  }, [addressKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── offers ──────────────────────────────────────────────────────────────────────────────────────────────────────

  const { mine, open } = splitOffers(offers, now);
  // a new offer rings: an order for this courier alone every 3 seconds until he answers, an open one once
  const mineId = mine?.id;
  useEffect(() => {
    if (!mine) return;
    const o = mine.delivery.order;
    playAlert();
    notifyOffer(L('Yangi buyurtma', 'Новый заказ'), [shopOf(o, ru).name, `${money(o.total)} ${unitOf(o.currency, t)}`].filter(Boolean).join(' · '), mine);
    const timer = setInterval(playAlert, 3000);
    const id = mine.id;
    // answered, run out or gone: the ring stops with it
    return () => {
      clearInterval(timer);
      void hushOffer(id);
    };
  }, [mineId]); // eslint-disable-line react-hooks/exhaustive-deps
  const rung = useRef(new Set<string>());
  const openIds = open.map((o) => o.id).join(',');
  useEffect(() => {
    const fresh = open.filter((offer) => !rung.current.has(offer.id));
    for (const offer of fresh) rung.current.add(offer.id);
    // several open orders that came together ring once between them
    const first = fresh[0];
    if (!first) return;
    const o = first.delivery.order;
    playAlert();
    notifyOffer(L('Bo‘sh buyurtma', 'Свободный заказ'), [shopOf(o, ru).name, `${money(o.total)} ${unitOf(o.currency, t)}`].filter(Boolean).join(' · '), first);
  }, [openIds]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── the way ─────────────────────────────────────────────────────────────────────────────────────────────────────

  const stage = order ? stageOf(order.status) : null;
  const shop = order ? shopOf(order, ru) : null;
  const drop = order ? dropOf(order, ru) : null;
  /** where the courier drives now: the restaurant until the order is picked up, then the client */
  const target: NavPoint | null =
    !order || !shop || !drop
      ? null
      : stage === 'assigned' || stage === 'toShop'
        ? { lat: shop.point?.lat ?? null, lon: shop.point?.lon ?? null, text: [shop.name, shop.address].filter(Boolean).join(', ') }
        : stage === 'toClient'
          ? { lat: drop.point?.lat ?? null, lon: drop.point?.lon ?? null, text: drop.main }
          : null;
  const tLat = target?.lat ?? null;
  const tLon = target?.lon ?? null;
  const noPos = here == null;
  useEffect(() => {
    if (tLat == null || tLon == null) return setRoute(null);
    let gone = false;
    const ask = () => {
      const p = pos.current;
      if (!p) return;
      courierRoute({ lat: p.lat, lon: p.lon }, { lat: tLat, lon: tLon }, ru ? 'ru' : 'uz')
        .then((r) => !gone && setRoute(r))
        .catch(() => undefined);
    };
    ask();
    const timer = setInterval(ask, 15000);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [tLat, tLon, order?.id, stage, ru, noPos]);

  // He has reached the restaurant: a refusal of "picked up" for being far from it is not true any more.
  const atCounter = stage === 'toShop' && !!shop && shopState(pos.current, shop.point).near;
  useEffect(() => {
    if (atCounter) setError(null);
  }, [atCounter]);

  /** Opens the way to the point: in our own navigator, or in the outside app the courier chose. */
  const openNav = (p: NavPoint | null) => {
    if (!p) return;
    if (nav.app === 'tarvuz' && p.lat != null && p.lon != null) return setNavOpen(true);
    openExternalNav(nav.app, p, pos.current).then((ok) => {
      if (!ok) Alert.alert(L('Navigator', 'Навигатор'), L('Telefonda navigator ilovasi topilmadi.', 'На телефоне не нашлось программы-навигатора.'));
    });
  };
  // Our navigator closes when there is nowhere to drive (at the client's door, the order ended), and, if the courier asked
  // for it, opens by itself when an order is taken and when it is picked up.
  const navStep = order && stage ? `${order.id}:${stage}` : '';
  const navStepWas = useRef('');
  useEffect(() => {
    const was = navStepWas.current;
    navStepWas.current = navStep;
    if (was !== navStep) {
      setError(null); // what went wrong at the last step is not this step's news
      setChecking(false);
    }
    const driving = stage === 'toShop' || stage === 'toClient';
    if (!driving) return setNavOpen(false);
    if (was === navStep || !nav.auto) return;
    if (was !== '' && target && target.lat != null && target.lon != null) openNav(target); // not on the first look after the app was opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navStep, nav.auto]);

  // ── what the courier does ───────────────────────────────────────────────────────────────────────────────────────

  const act = async (key: string, fn: () => Promise<unknown>) => {
    if (busyRef.current) return;
    busyRef.current = key;
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      say(e);
    } finally {
      busyRef.current = null;
      setBusy(null);
    }
  };

  /** The courier confirmed a step of the order on the screen. */
  const step = (goal: Goal) =>
    act(goal, async () => {
      byItself.current = 0;
      const o = orderRef.current;
      if (!o) return;
      const before = stageOf(o.status);
      try {
        await confirm(o.id, o.status, goal);
      } catch (e) {
        // What the courier confirmed may have gone through with only the step after it lost ("picked up" yes, "on the
        // way" no): the screen follows the order, and the rest is finished by itself.
        const fresh = await loadOrder();
        if (fresh && stageOf(fresh.status) !== before) return;
        throw e;
      }
      const fresh = await loadOrder();
      // taken here: what else is to be taken near by comes first, then the nearest client
      if (goal === 'pickup' && fresh && (deliveries?.length ?? 0) > 1) {
        const rest = stops((deliveries ?? []).map((d) => (d.order.id === fresh.id ? { ...d, order: { ...d.order, status: fresh.status } } : d)), fresh.id);
        if (rest[0]?.take && rest[0].rank === 0) setSelected(rest[0].id);
      }
    });

  const respond = (offer: Offer, accept: boolean) =>
    act(`${accept ? 'take' : 'refuse'}:${offer.id}`, async () => {
      void hushOffer(offer.id);
      const orderId = offer.delivery.order.id;
      if (accept) {
        // a person who drives a taxi too: no passenger is offered to him while he carries this order
        try {
          await pauseTaxi();
        } catch (e) {
          if (e instanceof TaxiError && e.message === 'TAXI_ORDER') return setError(L('Sizda taksi buyurtmasi bor: avval uni yakunlang.', 'У вас заказ такси: сначала закончите его.'));
          throw e;
        }
      }
      try {
        // the shift's service must not ring "an order was given to you" for an order he is taking himself
        if (accept) await willTake(orderId, shopOf(offer.delivery.order, ru).name).catch(() => undefined);
        const result = await api.post<{ accepted: boolean }>(`/couriers/offers/${offer.id}/respond`, { accept });
        setOffers((prev) => prev.filter((o) => o.id !== offer.id));
        if (!result.accepted) return;
        finished.current.delete(orderId);
        // with an order already in hand the new one waits its turn in the list above; otherwise it is the screen
        if (!selectedRef.current) {
          setDone(null);
          setEnded(null);
          setSelected(orderId);
          setTab('map');
        }
        await loadDeliveries();
      } catch (e) {
        setOffers((prev) => prev.filter((o) => o.id !== offer.id));
        // the order went to another courier or its time is out: it just leaves the screen, nothing is said
        if (e instanceof ApiError && /already been responded to|^Offer not found|has expired/i.test(e.message)) return;
        throw e;
      }
    });

  // "take" pressed on the card over another app or over the lock screen: the app has been opened to do it
  const taking = typeof params.accept === 'string' && params.accept ? params.accept : null;
  useEffect(() => {
    if (!taking) return;
    const offer = offers.find((x) => x.id === taking);
    if (offer) {
      router.setParams({ accept: undefined });
      void respond(offer, true);
      return;
    }
    void loadOffers();
    const timer = setTimeout(() => {
      router.setParams({ accept: undefined });
      if (!selectedRef.current) setError(L('Bu buyurtma endi yo‘q: vaqti tugadi yoki boshqa kuryer oldi', 'Этого заказа уже нет: вышло время или его взял другой курьер'));
    }, 8000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taking, offers]);
  // what the phone must allow is asked once, by the phone's own questions
  useEffect(() => {
    void askPhone(L).then(() => refreshCourier().catch(() => undefined));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateLocation = async () => {
    setLocating('busy');
    try {
      const perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) throw new Error('denied');
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await api.post('/couriers/me/location', { latitude: p.coords.latitude, longitude: p.coords.longitude, ...(p.coords.accuracy != null ? { accuracy: p.coords.accuracy } : {}) });
      setLocating('ok');
    } catch {
      setLocating('fail');
    }
  };

  const call = (phone: string | null | undefined) => {
    if (phone) Linking.openURL(`tel:${phone}`).catch(() => undefined);
  };

  useEffect(() => {
    if ((deliveries?.length ?? 0) < 2) return;
    for (const d of deliveries ?? []) {
      const id = d.order.id;
      if (others[id]?.status === d.order.status) continue;
      api.get<CourierOrder>(`/orders/${id}`).then((o) => setOthers((v) => ({ ...v, [id]: { ...o, status: d.order.status } }))).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliveries]);
  // what he has finished today, for "my orders": asked when he looks there
  useEffect(() => {
    if (tab === 'orders') api.get<Past[]>('/couriers/me/history?limit=30').then(setPast).catch(() => undefined);
  }, [tab, today?.deliveriesToday]);
  /**
   * The stops of several orders in the order they are best made: what waits at this restaurant or close by (1,5 km) is taken
   * first, then the clients from the nearest one, then what is still to be taken far away. He may go his own way: a tap.
   */
  const stops = (list: OpenDelivery[], skip?: string) =>
    list
      .filter((d) => d.order.id !== skip && !justEnded(d.order.id))
      .map((d) => {
        const o = order?.id === d.order.id ? order : others[d.order.id];
        const take = ['assigned', 'toShop'].includes(stageOf(o?.status ?? d.order.status) ?? '');
        const point = o ? (take ? shopOf(o, ru).point : dropOf(o, ru).point) : null;
        const p = here ?? pos.current;
        const way = p && point ? metres(p, point) : 5000;
        const place = o ? (take ? shopOf(o, ru).name : dropOf(o, ru).main) : d.order.branch?.name || d.order.partner?.name;
        return { id: d.order.id, take, place: place || '—', number: numberOf(d.order), point, rank: take ? (way <= 1500 ? 0 : 2) : 1, way };
      })
      .sort((a, b) => a.rank - b.rank || a.way - b.way);
  // Nothing is left to deliver: the taxi offers passengers again. Opened from the taxi's screen, this one gives way to it.
  const idle = !!deliveries && !deliveries.length && !selected && !done && !ended && !mine && !busy;
  const fromTaxi = params.from === 'taxi';
  useEffect(() => {
    if (!idle) return;
    const timer = setInterval(() => {
      // just taken on the taxi's screen: it is his, though the list does not name it yet
      if (takingDelivery()) return;
      clearInterval(timer);
      resumeTaxi().catch(() => undefined);
      if (!fromTaxi || tab !== 'map') return;
      if (router.canGoBack()) router.back();
      else router.replace('/pro/taxi');
    }, 3500); // the list and the offers have been asked at least once by then
    return () => clearInterval(timer);
  }, [idle, fromTaxi, tab]);
  // an order the office put on him counts too: the taxi is told he is busy
  // said again while the order is in his hands: one answer lost on the way must not leave him open to passengers
  useEffect(() => {
    if (!selected) return;
    const say2 = () => void pauseTaxi().catch(() => undefined);
    say2();
    const timer = setInterval(say2, 20000);
    return () => clearInterval(timer);
  }, [selected]);
  useWorkBack(tab === 'map', () => setTab('map'), () => {
    if (chat) setChat(false);
    else if (navOpen) setNavOpen(false);
    else if (cant) setCant(false);
    else if (checking) setChecking(false);
    else return false;
    return true;
  });

  // ── the screen ──────────────────────────────────────────────────────────────────────────────────────────────────

  if (!courier) return null;
  const SUM = unitOf(order?.currency ?? done?.currency, t);
  const blocked = courier.status === 'BLOCKED';
  const err = error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 14 }}>{error}</Text> : null;
  /** A whole screen of its own, with its action fixed at the bottom: the order is delivered, cancelled, checked at the counter. */
  const frame = (children: React.ReactNode, bottom?: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {bottom ? <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(16, insets.bottom + 8), gap: 8 }}>{bottom}</View> : null}
    </View>
  );
  const bigTitle = (text: string, icon: 'check' | 'close', color: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 }}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={26} color="#fff" width={2.6} /></View>
      <Text style={{ flex: 1, color: INK, fontFamily: H, fontSize: 21 }}>{text}</Text>
    </View>
  );
  /** What an order pays the courier, in one line (the first order of a client is delivered free: the platform pays him). */
  const earnLine = (o: CourierOrder, pay: number | null | undefined) =>
    pay == null
      ? isCourierCall(o)
        ? L('To‘lov yetkazib berish joyiga qarab aniqlanadi', 'Оплата определится по месту доставки')
        : null
      : Number(o.deliveryFeeWaived ?? 0) > 0
        ? `${L('Bepul yetkazib berish (1-buyurtma): mijozdan yetkazish puli olinmaydi. Balansingizga', 'Бесплатная доставка (первый заказ): с клиента за доставку не берите. Вам на баланс')} ${money(pay)} ${unitOf(o.currency, t)}`
        : `${L('Siz topasiz', 'Вы заработаете')} ${money(pay)} ${unitOf(o.currency, t)}`;
  const payChip = (o: CourierOrder) => {
    const p = payOf(o);
    return p.kind === 'cash' ? L('Naqd', 'Наличные') : p.kind === 'paid' ? L('To‘langan', 'Оплачено') : p.kind === 'meter' ? L('Hisoblagich bo‘yicha', 'По счётчику') : p.method === 'card' ? L('Karta', 'Карта') : L('Onlayn', 'Онлайн');
  };

  /** Minutes of the way from where the courier is to a point, by the straight line and his kind of transport. */
  const etaMin = (p: Point | null) => (here && p ? Math.max(1, Math.round(metres(here, p) / (PACE[courier.vehicle] ?? 400))) : null);

  // ---- a new order for this courier: the map, "skip" at the top, the order and the accept button with the countdown ----
  if (mine && !busy?.match(/^(accept|pickup|arrived|delivered)$/)) {
    const o = mine.delivery.order;
    const from = shopOf(o, ru);
    const to = dropOf(o, ru);
    const count = itemCount(o);
    const pay = earnLine(o, mine.courierPay);
    const cash = payOf(o);
    const unit = unitOf(o.currency, t);
    const leftS = secondsLeft(mine.expiresAt, now);
    // the whole time given for the answer is not sent by the server: the first number seen for this offer is taken as it
    if (offerSpan.current.id !== mine.id) offerSpan.current = { id: mine.id, total: Math.max(1, leftS) };
    else if (leftS > offerSpan.current.total) offerSpan.current.total = leftS;
    const names = (o.items ?? []).map((i) => `${i.product.name}${i.quantity > 1 ? ` ×${i.quantity}` : ''}`).join(', ');
    const eta = etaMin(from.point);
    const marks = [
      ...(here ? [{ id: 'me', lat: here.lat, lng: here.lon, kind: 'pro' as const, label: 'bike' }] : []),
      ...(from.point ? [{ id: 'from', lat: from.point.lat, lng: from.point.lon, kind: 'pro' as const, label: 'bag' }] : []),
      ...(to.point ? [{ id: 'to', lat: to.point.lat, lng: to.point.lon, kind: 'pro' as const, label: 'drop' }] : []),
    ];
    return (
      <View style={{ flex: 1, backgroundColor: BG }}>
        <StatusBar style="dark" />
        <WebMap style={{ flex: 1, borderRadius: 0 }} state={{ markers: marks, center: BOKA_CENTER, zoom: 14, fit: true, top: insets.top + 66, bottom: sheetH }} />
        <View style={{ position: 'absolute', left: 0, right: 0, top: insets.top + 14 }}>
          <SkipPill title={L('O‘tkazib yuborish', 'Пропустить')} busy={busy === `refuse:${mine.id}`} onPress={() => respond(mine, false)} />
        </View>
        <BottomSheet
          key={mine.id}
          onHeight={setSheetH}
          maxBody={low ? 206 : undefined}
          inset={insets.bottom}
          head={
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: MUTE, fontFamily: B7, fontSize: 12, letterSpacing: 0.4 }}>{selected ? L('KEYINGI BUYURTMA', 'СЛЕДУЮЩИЙ ЗАКАЗ') : L('YANGI BUYURTMA', 'НОВЫЙ ЗАКАЗ')}</Text>
                {eta != null ? <EtaBadge text={`≈ ${eta} ${L('daq', 'мин')}`} /> : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginTop: -6 }}>
                <Text style={{ color: mine.courierPay != null ? G : INK, fontFamily: H, fontSize: mine.courierPay != null ? 36 : 28, lineHeight: 42 }}>{money(mine.courierPay ?? o.total)}</Text>
                <Text style={{ color: mine.courierPay != null ? G : INK, fontFamily: B7, fontSize: 18 }}>{unit}</Text>
                <Text style={{ color: MUTE, fontFamily: B6, fontSize: 14 }}>
                  {[mine.courierPay != null ? L('sizga', 'вам') : isCourierCall(o) ? L('yetkazish narxi', 'цена доставки') : L('buyurtma summasi', 'сумма заказа'), o.distanceKm != null ? `${String(o.distanceKm).replace('.', ',')} ${L('km', 'км')}` : null].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <PayBadge cash={cash.kind === 'cash'} text={cash.kind === 'cash' ? `${L('Mijozdan naqd', 'С клиента наличными')}: ${money(cash.amount)} ${unit}` : payChip(o)} />
            </>
          }
          foot={
            <>
              {err}
              <CountBtn title={L('Qabul qilish', 'Принять заказ')} left={leftS} total={offerSpan.current.total} unit={L('s', 'с')} busy={busy === `take:${mine.id}`} onPress={() => respond(mine, true)} />
            </>
          }
        >
          {(mine.courierPay == null || Number(o.deliveryFeeWaived ?? 0) > 0) && !!pay && <Text style={{ color: G, fontFamily: B7, fontSize: 14, marginTop: -6 }}>{pay}</Text>}
          <Place icon="bag" color={GD} label={L('OLIB KETISH', 'ЗАБРАТЬ')} title={from.name || '—'} sub={from.address || null} />
          <Place icon="pin" color={RED} label={L('YETKAZISH', 'ДОСТАВИТЬ')} title={to.main || '—'} note={o.comment || null} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: BG, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 }}>
            <Icon name="doc" size={19} color={G} />
            <Text numberOfLines={low ? 1 : 2} style={{ flex: 1, color: INK, fontFamily: B6, fontSize: 14 }}>
              {count > 0 ? `${L('Tarkibi', 'Состав')} · ${count} ${L('dona', 'шт.')}${low ? '' : `: ${names}`}` : L('Faqat yetkazib berish', 'Только доставка')}
            </Text>
          </View>
        </BottomSheet>
      </View>
    );
  }

  // ---- the order just delivered: what the courier earned ----
  if (done) {
    const pay = payOf(done);
    const took = done.delivery?.acceptedAt && done.delivery?.deliveredAt ? Math.max(1, Math.round((new Date(done.delivery.deliveredAt).getTime() - new Date(done.delivery.acceptedAt).getTime()) / 60000)) : null;
    const nextUp = (deliveries ?? []).find((d) => d.order.id !== done.id && !justEnded(d.order.id));
    return frame(
      <>
        {bigTitle(`${L('Buyurtma', 'Заказ')} ${numberOf(done)} ${L('yetkazildi', 'доставлен')}`, 'check', G)}
        <Box style={{ gap: 4, borderRadius: 20 }}>
          <Text style={{ color: MUTE, fontFamily: B7, fontSize: 12, letterSpacing: 0.4 }}>{L('SIZ ISHLADINGIZ', 'ВЫ ЗАРАБОТАЛИ')}</Text>
          {done.courierPay != null ? (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={{ color: G, fontFamily: H, fontSize: 44, lineHeight: 54 }}>{money(done.courierPay)}</Text>
              <Text style={{ color: G, fontFamily: B7, fontSize: 20 }}>{SUM}</Text>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54 }}><ActivityIndicator color={G} /><Text style={{ color: MUTE, fontFamily: B6, fontSize: 15 }}>{L('daromad hisoblanmoqda…', 'заработок считается…')}</Text></View>
          )}
          <Text style={{ color: MUTE, fontFamily: B5, fontSize: 14 }}>{[[shopOf(done).name, dropOf(done, ru).main].filter(Boolean).join(' → '), took != null ? `${took} ${L('daq', 'мин')}` : null].filter(Boolean).join(' · ')}</Text>
        </Box>
        {(pay.kind === 'cash' || pay.kind === 'meter') && (
          <View style={{ backgroundColor: AMBER_BG, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name="wallet" size={21} color={AMBER_INK} />
            <Text style={{ flex: 1, color: AMBER_INK, fontFamily: B7, fontSize: 15.5 }}>{pay.kind === 'cash' ? `${L('Mijozdan naqd olindi', 'С клиента получено наличными')}: ${money(pay.amount).replace(/ /g, '\u00a0')}\u00a0${SUM}` : `${L('Qabul qiluvchidan hisoblagich bo‘yicha', 'С получателя по счётчику')}: ${money(done.total)} ${SUM}`}</Text>
          </View>
        )}
        {pay.kind === 'paid' && <PayBadge cash={false} text={L('Buyurtma oldindan to‘langan', 'Заказ был оплачен заранее')} />}
        {Number(done.deliveryFeeWaived ?? 0) > 0 && <Small>{L('Bepul yetkazib berish (1-buyurtma): pul balansingizga tushadi.', 'Бесплатная доставка (первый заказ): деньги придут на ваш баланс.')}</Small>}
        {nextUp && (
          <View style={{ backgroundColor: SOFT, borderWidth: 1.5, borderColor: G, borderRadius: 20, padding: 16, gap: 8 }}>
            <Text style={{ color: G, fontFamily: B7, fontSize: 12.5, letterSpacing: 0.4 }}>{L('KEYINGI BUYURTMA KUTMOQDA', 'СЛЕДУЮЩИЙ ЗАКАЗ ЖДЁТ')}</Text>
            <Place icon="bag" color={GD} label={numberOf(nextUp.order)} title={nextUp.order.partner?.name || nextUp.order.branch?.name || '—'} />
          </View>
        )}
        {err}
      </>,
      <Btn big title={nextUp ? L('Keyingi buyurtmaga', 'К следующему заказу') : L('Tayyor', 'Готово')} onPress={() => { setTab('map'); setDone(null); }} />,
    );
  }

  // ---- the order was cancelled, stopped or given to another courier ----
  if (ended) {
    const title = [
      L('Buyurtma', 'Заказ'),
      ended.number,
      ended.kind === 'cancelled' ? L('bekor qilindi', 'отменён') : ended.kind === 'taken' ? L('sizdan olindi', 'снят с вас') : ended.kind === 'released' ? L('dispetcherga qaytarildi', 'возвращён диспетчеру') : L('to‘xtatildi', 'остановлен'),
    ]
      .filter(Boolean)
      .join(' ');
    const text =
      ended.kind === 'cancelled'
        ? L('Uni yetkazish shart emas.', 'Доставлять его не нужно.')
        : ended.kind === 'taken'
          ? L('U boshqa kuryerga berildi.', 'Его передали другому курьеру.')
          : ended.kind === 'released'
            ? L('Uni boshqa kuryer oladi. Muassasaga borish shart emas.', 'Его получит другой курьер. Ехать в заведение не нужно.')
            : L('Yetkazishda muammo: dispetcher bilan bog‘laning.', 'Проблема с доставкой: свяжитесь с диспетчером.');
    return frame(
      <>
        {bigTitle(title, 'close', RED)}
        <Box style={{ gap: 8, borderRadius: 20 }}>
          <Text style={{ color: INK, fontFamily: B6, fontSize: 16 }}>{text}</Text>
          {ended.carrying && <Text style={{ color: INK, fontFamily: B7, fontSize: 16 }}>{L('Buyurtma sizda: nima qilishni dispetcherdan so‘rang.', 'Заказ у вас: спросите у диспетчера, что с ним делать.')}</Text>}
        </Box>
        {!!config?.supportPhone && <Btn title={L('Dispetcherga qo‘ng‘iroq', 'Позвонить диспетчеру')} bg="#fff" fg={INK} border="#C9D3CD" onPress={() => call(config.supportPhone)} />}
      </>,
      <Btn big title={L('Tushunarli', 'Понятно')} onPress={() => { setTab('map'); setEnded(null); }} />,
    );
  }

  /** The step of an order in two or three words, for the lists. */
  const stageName = (status: string) =>
    ({ assigned: L('Biriktirildi', 'Назначен'), toShop: L('Muassasaga', 'Едете за ним'), toClient: L('Mijozga', 'Везёте клиенту'), atClient: L('Mijoz oldida', 'Вы у клиента'), done: L('Yetkazildi', 'Доставлен'), off: L('To‘xtatildi', 'Остановлен') })[stageOf(status)];

  // ---- the chat with the client, over the whole screen ----
  if (chat && order) {
    const who = clientOf(order, ru);
    return <ProChat orderId={order.id} name={who.name} number={numberOf(order)} phone={who.phone} onClose={() => setChat(false)} />;
  }

  // ---- "I cannot deliver it": the reasons and the button to send, on a screen of their own ----
  if (cant && order)
    return frame(
      <>
        <Pressable onPress={() => setCant(false)} accessibilityRole="button" accessibilityLabel={L('Orqaga', 'Назад')} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" size={23} />
        </Pressable>
        <Cant orderId={order.id} carrying={stage === 'toClient' || stage === 'atClient'} L={L} onClose={() => setCant(false)} onReleased={() => close(null, 'released')} />
      </>,
    );

  // ---- at the counter: what must be in the bag, line by line, and "picked up" ----
  const count = order ? itemCount(order) : 0;
  const tooFar = shop ? shopState(pos.current, shop.point) : null;
  if (order && tooFar?.metres != null && tooFar.canPick) wasNear.current = { id: order.id, at: Date.now() };
  const pickLocked = !!order && tooFar?.metres != null && !tooFar.canPick && tryPick !== order.id && !(wasNear.current.id === order.id && Date.now() - wasNear.current.at < 170000);
  /** the grey "picked up" was pressed: the place is read again, and the step is left to him and to the server */
  const checkPlace = async () => {
    if (!order) return;
    setLocating('busy');
    const p = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null),
      new Promise<null>((r) => setTimeout(() => r(null), 5000)),
    ]);
    if (p) pos.current = { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy ?? null };
    setLocating(null);
    setTryPick(order.id);
  };
  const farNote =
    stage === 'toShop' && tooFar?.metres != null && !tooFar.canPick ? (
      <Text style={{ color: MUTE, fontFamily: B6, fontSize: 13.5, textAlign: 'center' }}>{L('«Buyurtmani oldim» faqat muassasa yonida qabul qilinadi', '«Забрал заказ» принимается только у заведения')}</Text>
    ) : null;
  // other orders to take from the same restaurant: both in one visit
  const sameShop = settings.groupPickupByBranch && order?.branch?.id && stage === 'toShop' ? (deliveries ?? []).filter((d) => d.order.id !== order.id && d.order.branch?.id === order.branch?.id && ['ASSIGNED', 'COURIER_ACCEPTED'].includes(d.order.status)) : [];
  const sameShopEl =
    sameShop.length > 0 ? (
      <Text style={{ color: G, fontFamily: B7, fontSize: 14 }}>{`${L('Shu yerdan yana oling', 'Здесь же заберите ещё')}: ${sameShop.map((d) => numberOf(d.order)).filter(Boolean).join(', ')}`}</Text>
    ) : null;
  if (checking && order && shop && stage === 'toShop') {
    const lines = order.items ?? [];
    return frame(
      <>
        <Pressable onPress={() => setChecking(false)} accessibilityRole="button" accessibilityLabel={L('Orqaga', 'Назад')} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="back" size={23} />
        </Pressable>
        <Text style={{ color: INK, fontFamily: H, fontSize: 23 }}>{L('Buyurtmani tekshiring', 'Проверьте заказ')}</Text>
        <View style={{ backgroundColor: G, borderRadius: 20, padding: 14, alignItems: 'center' }}>
          <Text style={{ color: '#D5E6DA', fontFamily: B5, fontSize: 13 }}>{L('Buyurtma raqami — muassasada ayting', 'Номер заказа — назовите в заведении')}</Text>
          <Text style={{ color: '#fff', fontFamily: H, fontSize: 32, lineHeight: 42 }}>{numberOf(order) || '—'}</Text>
          <Text style={{ color: '#fff', fontFamily: B6, fontSize: 14, textAlign: 'center' }}>{[shop.name, order.posNumber ? `${L('Restoran cheki', 'Чек ресторана')} № ${order.posNumber}` : null].filter(Boolean).join(' · ')}</Text>
        </View>
        {err}
        {sameShopEl}
        {lines.length > 0 ? (
          <Box style={{ borderRadius: 20, paddingVertical: 4 }}>
            {lines.map((item, i) => {
              const on = ticked.includes(i);
              const options = (item.modifiers ?? []).map((m) => m.modifier?.name).filter(Boolean).join(', ');
              return (
                <Pressable key={i} onPress={() => setTicked((v) => (on ? v.filter((x) => x !== i) : [...v, i]))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={{ minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 14, borderTopWidth: i ? 1 : 0, borderTopColor: LINE, paddingVertical: 8 }}>
                  <View style={{ width: 32, height: 32, borderRadius: 10, borderWidth: on ? 0 : 2, borderColor: '#C9D3CD', backgroundColor: on ? G : '#fff', alignItems: 'center', justifyContent: 'center' }}>{on ? <Icon name="check" size={20} color="#fff" width={2.8} /> : null}</View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: INK, fontFamily: B7, fontSize: 17 }}>{item.product.name}</Text>
                    {options ? <Small>{`+ ${options}`}</Small> : null}
                    {item.comment ? <Text style={{ color: RED, fontFamily: B7, fontSize: 14 }}>{item.comment}</Text> : null}
                  </View>
                  <View style={{ backgroundColor: SOFT, borderRadius: 10, minWidth: 44, height: 34, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: G, fontFamily: B7, fontSize: 16 }}>{`${item.quantity}×`}</Text></View>
                </Pressable>
              );
            })}
          </Box>
        ) : (
          <Box><Small>{L('Restoran buyurtmasi — faqat yetkazib berish', 'Заказ ресторана — только доставка')}</Small></Box>
        )}
        {!!order.comment && <Notice title={L('Izoh', 'Комментарий')} text={order.comment} />}
        {!!shop.phone && (
          <Pressable onPress={() => call(shop.phone)} accessibilityRole="button" style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <Icon name="phone" size={20} color={G} />
            <Text style={{ color: G, fontFamily: B7, fontSize: 15.5 }}>{L('Biror narsa yo‘qmi? Muassasaga qo‘ng‘iroq', 'Чего-то нет? Позвонить в заведение')}</Text>
          </Pressable>
        )}
      </>,
      <>
        {lines.length > 0 && ticked.length < lines.length && <Text style={{ color: MUTE, fontFamily: B6, fontSize: 13.5, textAlign: 'center' }}>{`${L('Belgilandi', 'Отмечено')} ${ticked.length} ${L('/', 'из')} ${lines.length}`}</Text>}
        {farNote}
        <Slide title={L('Buyurtmani oldim', 'Забрал заказ')} busy={busy === 'pickup' || locating === 'busy'} lockedHint={locating === 'busy' ? L('Joy aniqlanmoqda…', 'Проверяем место…') : L('Shu yerdamisiz? Bosing', 'Уже на месте? Нажмите')} onLocked={checkPlace} locked={pickLocked && tooFar?.metres != null ? L(`Yaqinroq boring: ${distanceText(tooFar.metres, false)}`, `Подъезжайте ближе: ${distanceText(tooFar.metres, true)}`) : null} onDone={() => step('pickup')} />
      </>,
    );
  }

  // ---- an order in hand: the map with the way, and the sheet with the one step to do now ----
  let orderView: React.ReactNode = null;
  if (selected) {
    if (!order || !stage || !shop || !drop) {
      orderView = (
        <View style={{ flex: 1 }}>
          <WebMap style={{ flex: 1, borderRadius: 0 }} state={{ markers: here ? [{ id: 'me', lat: here.lat, lng: here.lon, kind: 'pro', label: 'bike' }] : [], center: BOKA_CENTER, zoom: 14 }} />
          <BottomSheet head={err ?? <ActivityIndicator color={G} style={{ marginVertical: 20 }} />} />
        </View>
      );
    } else {
      const number = numberOf(order);
      const client = clientOf(order, ru);
      const pay = payOf(order);
      const courierCall = isCourierCall(order);
      const beforePickup = stage === 'assigned' || stage === 'toShop';
      const atDoor = stage === 'atClient';
      const waited = waitedS(order, now);
      const late = atDoor && waited >= WAIT_HINT_S;
      const hasPoint = target?.lat != null && target?.lon != null;
      const aim = beforePickup ? shop.point : drop.point;
      // until the way by road comes (or when the route server is silent): as the crow flies
      const minutes = atDoor ? null : route ? `${route.minutes} ${L('daq', 'мин')}` : hasPoint && here ? `≈ ${etaMin(aim)} ${L('daq', 'мин')}` : null;
      const far = atDoor ? null : route ? `${String(route.km).replace('.', ',')} ${L('km', 'км')}` : here && aim ? `≈ ${distanceText(metres(here, aim), ru)}` : null;
      const doing = stage === 'assigned' ? L('Buyurtma sizga biriktirildi', 'Заказ назначен вам') : stage === 'toShop' ? (atCounter ? L('Siz muassasa yonidasiz', 'Вы у заведения') : L('Muassasaga ketyapsiz', 'Едете в заведение')) : atDoor ? L('Siz mijoz oldidasiz', 'Вы у клиента') : L('Mijozga olib boryapsiz', 'Везёте клиенту');
      // orders of one restaurant are one stop
      const inOrder = stops(deliveries ?? []);
      const joined: Stop[] = [];
      for (const x of inOrder) {
        const same = x.take && joined.find((y) => y.take && y.place === x.place);
        if (same) same.ids.push(x.id);
        else joined.push({ id: x.id, take: x.take, place: x.place, number: x.number, ids: [x.id] });
      }
      const queue = inOrder.length > 1 ? <StopsBar stops={joined} value={selected} onPick={(id) => { byItself.current = 0; setSelected(id); }} /> : null;
      const composition =
        count > 0 ? (
          <View style={{ backgroundColor: BG, borderRadius: 16, padding: 12, gap: 4 }}>
            <Pressable onPress={() => setContents((v) => !v)} accessibilityRole="button" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text style={{ flex: 1, color: MUTE, fontFamily: B7, fontSize: 13 }}>{`${L('Buyurtma tarkibi', 'Состав заказа')} · ${count} ${L('dona', 'шт.')}`}</Text>
              {<Text style={{ color: G, fontFamily: B7, fontSize: 13.5 }}>{contents ? L('Yopish', 'Скрыть') : L('Ochish', 'Показать')}</Text>}
            </Pressable>
            {/* folded: the names in a line and, always whole, what was asked to be done differently */}
            {!contents && <Text numberOfLines={1} style={{ color: INK, fontFamily: B6, fontSize: 14.5 }}>{(order.items ?? []).map((x) => `${x.product.name}${x.quantity > 1 ? ` ×${x.quantity}` : ''}`).join(', ')}</Text>}
            {!contents && (order.items ?? []).filter((x) => x.comment).map((x, i) => <Text key={`c${i}`} style={{ color: RED, fontFamily: B7, fontSize: 14 }}>{`${x.product.name}: ${x.comment}`}</Text>)}
            {(contents ? order.items ?? [] : []).map((item, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ backgroundColor: '#DCEAE1', borderRadius: 8, minWidth: 34, height: 26, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: G, fontFamily: B7, fontSize: 13.5 }}>{`${item.quantity}×`}</Text></View>
                <Text style={{ flex: 1, color: INK, fontFamily: B6, fontSize: 15 }}>
                  {[item.product.name, ...(item.modifiers ?? []).map((m) => m.modifier?.name).filter(Boolean)].join(' + ')}
                  {item.comment ? <Text style={{ color: RED, fontFamily: B7 }}>{` · ${item.comment}`}</Text> : null}
                </Text>
              </View>
            ))}
          </View>
        ) : courierCall ? (
          <Small>{L('Restoran buyurtmasi — faqat yetkazib berish', 'Заказ ресторана — только доставка')}</Small>
        ) : null;
      const cantEl = settings.courierSelfReleaseEnabled ? (
        <Btn title={L('Yetkaza olmayman', 'Не могу доставить')} bg="transparent" fg={RED} onPress={() => setCant(true)} />
      ) : null;
      const phone = beforePickup ? shop.phone : client.phone;
      const support = config?.supportPhone;
      const lost = !beforePickup && !hasPoint && noAddress(drop.main);
      // a client who came through Telegram has no chat here: the dispatcher reaches him
      const canChat = !String(order.client?.phone ?? '').startsWith('tg:');
      const tiles = (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {!atDoor && !lost && <Tile icon="nav" title={L('Navigator', 'Навигатор')} onPress={() => openNav(target)} />}
          {!!phone && <Tile icon="phone" title={lost ? L('Mijozga', 'Клиенту') : L('Qo‘ng‘iroq', 'Позвонить')} onPress={() => call(phone)} />}
          {lost && !!support && <Tile icon="help" title={L('Dispetcher', 'Диспетчер')} hot onPress={() => call(support)} />}
          {canChat && <Tile icon="chat" title={L('Chat', 'Чат')} onPress={() => setChat(true)} />}
        </View>
      );
      const payEl = courierCall ? <Meter orderId={order.id} unit={SUM} L={L} /> : <PayBox pay={pay} unit={SUM} L={L} short={stage === 'toClient'} />;
      const earn = earnLine(order, order.courierPay);
      const handOver = pay.kind === 'cash' ? (ru ? `Доставил · получил ${money(pay.amount)}` : `Yetkazdim · ${money(pay.amount)} oldim`) : L('Yetkazdim', 'Доставил');
      const slide =
        stage === 'toShop' ? (
          <Slide key="shop" title={L('Men joydaman', 'Я на месте')} onDone={() => { setNavOpen(false); setChecking(true); }} />
        ) : stage === 'toClient' ? (
          <Slide key="client" title={L('Men joydaman', 'Я на месте')} busy={busy === 'arrived'} onDone={() => step('arrived')} />
        ) : atDoor ? (
          <Slide key="door" title={handOver} busy={busy === 'delivered'} onDone={() => step('delivered')} />
        ) : order.status === 'ASSIGNED' && waitsAccept >= 2 ? (
          // the dispatcher's order waits for his word (one he took himself passes this state in a moment, without the button)
          <Btn big title={L('Buyurtmani qabul qilish', 'Принять заказ')} busy={busy === 'accept'} onPress={() => step('accept')} />
        ) : (
          <View style={{ minHeight: 64, justifyContent: 'center', gap: 6 }}>
            <ActivityIndicator color={G} />
            {waitsAccept >= 6 && <Small>{L('Buyurtma rasmiylashtirilmoqda. Uzoq davom etsa — dispetcherga qo‘ng‘iroq qiling.', 'Заказ оформляется. Если это длится долго — позвоните диспетчеру.')}</Small>}
          </View>
        );
      // what the client wrote, in one quiet box: amber on this screen is for the money alone
      const words = (list: (string | null | undefined)[]) => {
        const said = list.filter(Boolean);
        return said.length ? (
          <View style={{ backgroundColor: BG, borderRadius: 16, padding: 14, gap: 3 }}>
            <Text style={{ color: MUTE, fontFamily: B7, fontSize: 13 }}>{L('Izoh', 'Комментарий')}</Text>
            {said.map((x, i) => <Text key={i} style={{ color: INK, fontFamily: B7, fontSize: 15.5 }}>{x}</Text>)}
          </View>
        ) : null;
      };
      // read once: what is seen when the sheet is pulled up
      const more = (
        <>
          {composition}
          {beforePickup && words([order.comment])}
          {stage === 'toClient' && !lost && !!(drop.details || drop.note) && (
            <View style={{ gap: 3 }}>
              <Small>{L('Eshik oldida', 'У двери')}</Small>
              <Text style={{ color: INK, fontFamily: B7, fontSize: 15.5 }}>{[drop.details, drop.note].filter(Boolean).join('\n')}</Text>
            </View>
          )}
          {stage === 'toClient' && pay.kind === 'cash' && pay.given != null && <Small>{`${L('Mijoz beradi', 'Клиент даст')} ${money(pay.given)}${pay.change != null ? ` · ${L('qaytim', 'сдача')} ${money(pay.change)}` : ''}`}</Small>}
          {beforePickup && (
            <View style={{ gap: 3 }}>
              <Small>{L('Keyin yetkazish', 'Потом доставить')}</Small>
              <Text style={{ color: INK, fontFamily: B7, fontSize: 16 }}>{drop.main || '—'}</Text>
              {!courierCall && <Small>{[pay.kind === 'cash' ? `${L('Naqd', 'Наличные')} ${money(pay.amount)} ${SUM}` : payChip(order), order.distanceKm != null ? `${String(order.distanceKm).replace('.', ',')} ${L('km', 'км')}` : null].filter(Boolean).join(' · ')}</Small>}
              {!courierCall && !!earn && <Text style={{ color: G, fontFamily: B7, fontSize: 14 }}>{earn}</Text>}
            </View>
          )}
          {!beforePickup && !!client.name && client.forSomeoneElse && <Text style={{ color: INK, fontFamily: B6, fontSize: 15 }}>{`${L('Qabul qiluvchi', 'Получатель')}: ${client.name}`}</Text>}
          {!beforePickup && client.forSomeoneElse && <Small>{L('Buyurtma boshqa odam uchun: qabul qiluvchiga qo‘ng‘iroq qiling.', 'Заказ для другого человека: звоните получателю.')}</Small>}
          {courierCall && <Meter orderId={order.id} unit={SUM} L={L} details />}
          {cantEl}
        </>
      );
      orderView = (
        <View style={{ flex: 1 }}>
          <WebMap
            style={{ flex: 1, borderRadius: 0 }}
            state={{
              markers: [
                ...(here ? [{ id: 'me', lat: here.lat, lng: here.lon, kind: 'pro' as const, label: 'bike' }] : []),
                ...inOrder.filter((x) => x.id !== selected && x.point).map((x) => ({ id: `alt-${x.id}`, lat: x.point!.lat, lng: x.point!.lon, kind: 'pro' as const, label: x.take ? 'alt-bag' : 'alt-drop' })),
                ...(aim ? [{ id: beforePickup ? 'shop' : 'to', lat: aim.lat, lng: aim.lon, kind: 'pro' as const, label: beforePickup ? 'bag' : 'drop' }] : []),
              ],
              route: route?.line,
              center: BOKA_CENTER,
              fit: true,
              follow: true,
              top: insets.top + (queue ? 146 : 86),
              bottom: sheetH,
            }}
          />
          <View style={{ position: 'absolute', left: 14, right: 14, top: insets.top + 12, gap: 8 }}>
            <OrderPlate small={`${doing}${number ? ` · ${ru ? 'заказ ' : ''}${number}` : ''}`} title={beforePickup ? shop.name || '—' : lost ? L('Manzil aniqlanmoqda', 'Адрес уточняется') : client.name || drop.main || '—'} helpTitle={L('Dispetcherga qo‘ng‘iroq', 'Позвонить диспетчеру')} onHelp={support ? () => call(support) : undefined} />
            {queue}
          </View>
          <BottomSheet
            key={order.id}
            step={stage}
            onHeight={setSheetH}
            mini={<MiniLine title={beforePickup ? shop.name || '—' : drop.main || '—'} right={atDoor ? clock(waited) : minutes} />}
            more={more}
            head={
              <>
                {!low && <Steps names={[L('Muassasaga', 'К заведению'), L('Mijozga', 'К клиенту'), L('Topshirish', 'Вручение')]} at={beforePickup ? 0 : atDoor ? 2 : 1} />}
                {beforePickup ? (
                  <Place icon="bag" color={GD} label={L('BUYURTMANI OLISH', 'ЗАБРАТЬ ЗАКАЗ')} title={(low && shop.address) || shop.name || '—'} sub={low || shop.address === shop.name ? null : shop.address || null} right={minutes} rightSub={far} />
                ) : (
                  <Place
                    icon="pin"
                    color={RED}
                    label={atDoor ? L('TOPSHIRISH', 'ОТДАТЬ') : L('YETKAZISH', 'ДОСТАВИТЬ')}
                    title={drop.main || '—'}
                    sub={atDoor ? [drop.details, drop.note].filter(Boolean).join('\n') || null : null}
                    note={order.comment !== drop.note ? order.comment || null : null}
                    right={atDoor ? clock(waited) : minutes}
                    rightSub={atDoor ? L('kutish', 'ожидание') : far}
                    hot={late}
                  />
                )}
              </>
            }
            foot={
              <>
                {err}
                {slide}
              </>
            }
          >
            {moved && <Notice title={L('Diqqat', 'Внимание')} text={L('Mijoz manzili yangilandi', 'Адрес клиента обновлён')} />}
            {late && <Notice title={L('Mijoz 10 daqiqadan beri chiqmayapti', 'Клиент не выходит 10 минут')} text={L('Yana qo‘ng‘iroq qiling. Javob bermasa — dispetcherga xabar bering.', 'Позвоните ещё раз. Если не отвечает — сообщите диспетчеру.')} />}
            {late && !!support && <Btn title={L('Dispetcherga qo‘ng‘iroq', 'Позвонить диспетчеру')} bg="#fff" fg={INK} border="#C9D3CD" onPress={() => call(support)} />}
            {!atDoor && !hasPoint && !lost && <Small>{L('Xaritada nuqta yo‘q: navigator manzilni nomi bo‘yicha qidiradi', 'Нет точки на карте: навигатор поищет адрес по названию')}</Small>}
            {!atDoor && hasPoint && noPos && <Small>{L('Joylashuvingiz aniqlanmadi: telefonda geolokatsiyani yoqing', 'Ваше место не определено: включите геолокацию на телефоне')}</Small>}
            {!beforePickup && payEl}
            {beforePickup && sameShopEl}
            {tiles}
          </BottomSheet>
          {/* our navigator over the whole screen, with the step under the map: the courier does not have to leave the map to confirm */}
          {navOpen && target && target.lat != null && target.lon != null && (stage === 'toShop' || stage === 'toClient') ? (
            <Navigator target={target} ru={ru} onClose={() => setNavOpen(false)} route={courierRoute}>
              {error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 13 }}>{error}</Text> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Small>{`${beforePickup ? L('Olib ketish', 'Забрать') : L('Mijoz kutmoqda', 'Клиент ждёт')}${number ? ` · ${number}` : ''}`}</Small>
                  <Text numberOfLines={2} style={{ color: INK, fontFamily: B7, fontSize: 16 }}>{beforePickup ? shop.name || shop.address : [drop.main, drop.details].filter(Boolean).join(' · ')}</Text>
                </View>
                {phone ? (
                  <Pressable onPress={() => call(phone)} accessibilityRole="button" accessibilityLabel={L('Qo‘ng‘iroq', 'Позвонить')} style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, backgroundColor: BG, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
                    <Icon name="phone" size={23} color={G} />
                  </Pressable>
                ) : null}
              </View>
              {slide}
            </Navigator>
          ) : null}
        </View>
      );
    }
  }

  // ---- free: the map with the line switch, the free orders ("Efir"), the courier's orders and day, the profile ----
  const unit0 = unitOf(null, t);
  const vehicleName = { WALK: L('Piyoda', 'Пешком'), BICYCLE: L('Velosiped', 'Велосипед'), MOTORCYCLE: L('Skuter / moto', 'Скутер / мото'), CAR: L('Avtomobil', 'Автомобиль') }[courier.vehicle] ?? courier.vehicle;
  // the free orders stay open to him during an order too: what he takes then waits for its turn
  const air = isOnline ? open : [];
  // the one on the map first, the rest in the order they are to be done
  const inHand = (deliveries ?? []).filter((d) => !justEnded(d.order.id)).sort((a, b) => Number(b.order.id === selected) - Number(a.order.id === selected));
  const tabs: TabItem<Tab>[] = [
    { key: 'map', icon: 'map', title: L('Xarita', 'Карта') },
    { key: 'air', icon: 'list', title: L('Efir', 'Эфир'), badge: air.length },
    { key: 'orders', icon: 'doc', title: L('Buyurtmalar', 'Заказы') },
    { key: 'profile', icon: 'user', title: L('Profil', 'Профиль') },
  ];
  const todayStrip = (
    <TodayStrip label={L('BUGUN', 'СЕГОДНЯ')} total={today ? money(today.today) : '—'} unit={unit0} lines={[`${L('Yetkazildi', 'Доставок')}: ${today?.deliveriesToday ?? '—'}`, `${L('Balans', 'Баланс')}: ${balance ? money(balance.balance) : '—'}`]} />
  );
  const todayWhite = (
    <TodayStrip white label={L('BUGUN', 'СЕГОДНЯ')} total={today ? money(today.today) : '—'} unit={unit0} lines={[`${L('Yetkazildi', 'Доставок')}: ${today?.deliveriesToday ?? '—'}`, `${L('Balans', 'Баланс')}: ${balance ? money(balance.balance) : '—'}`]} />
  );
  const warn = (text: string) => (
    <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 12, borderWidth: 2, borderColor: RED }}>
      <Text style={{ color: RED, fontFamily: B7, fontSize: 14 }}>{text}</Text>
    </View>
  );
  const warnings = (
    <>
      {lacks && (
        <Pressable onPress={() => void askPhone(L, true)} accessibilityRole="button">
          {warn(lacks === 'bell' ? L('Telefon jiringlamaydi: bildirishnomalar o‘chiq. Yoqish uchun bosing', 'Телефон не зазвонит: уведомления выключены. Нажмите, чтобы включить') : L('Joylashuv o‘chiq: buyurtma kelmaydi. Yoqish uchun bosing', 'Место выключено: заказы не придут. Нажмите, чтобы включить'))}
        </Pressable>
      )}
      {blocked && warn(L('Akkauntingiz bloklangan: dispetcherga murojaat qiling.', 'Ваш аккаунт заблокирован: обратитесь к диспетчеру.'))}
      {balance?.blocked && warn(t('balance.blocked').replace('{limit}', money(balance.blockBelow)))}
    </>
  );
  const pageTitle = (text: string, right?: React.ReactNode) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: INK, fontFamily: H, fontSize: 24 }}>{text}</Text>
      {right}
    </View>
  );
  const page = (children: React.ReactNode) => (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12, flexGrow: 1 }}>{children}</ScrollView>
  );
  const pastToday = (past ?? []).filter((x) => new Date(x.finishedAt).toDateString() === new Date(now).toDateString());
  const section = (text: string) => <Text style={{ color: MUTE, fontFamily: B7, fontSize: 12, letterSpacing: 0.4, marginTop: 4 }}>{text}</Text>;

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      {tab === 'map' && orderView}
      {tab === 'map' && !orderView && (
        <View style={{ flex: 1 }}>
          <WebMap style={{ flex: 1, borderRadius: 0 }} state={{ markers: here ? [{ id: 'me', lat: here.lat, lng: here.lon, kind: 'pro', label: 'bike' }] : [], center: BOKA_CENTER, zoom: 14, top: insets.top + 76, bottom: sheetH }} />
          <View style={{ position: 'absolute', left: 14, right: 14, top: insets.top + 12, gap: 8 }}>
            <LineBar online={isOnline} status={isOnline ? `${L('Liniyada', 'На линии')}${today ? ` · ${hoursText(today.hoursOnlineToday)}` : ''}` : L('Liniyada emas', 'Не на линии')} title={isOnline ? L('Liniyadan chiqish', 'Уйти с линии') : L('Liniyaga chiqish', 'Выйти на линию')} short={isOnline ? L('Chiqish', 'Уйти') : L('Boshlash', 'Выйти')} busy={shift.toggling} onPress={shift.toggle} />
            {warnings}
            {shift.error || error ? (
              <View style={{ backgroundColor: '#fff', borderRadius: 14, padding: 10, gap: 4 }}>
                {shift.error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 14 }}>{shift.error}</Text> : null}
                {err}
              </View>
            ) : null}
          </View>
          <BottomSheet step={isOnline ? 'on' : 'off'} onHeight={setSheetH} head={<Text style={{ color: INK, fontFamily: B7, fontSize: 21 }}>{isOnline ? L('Yaqin atrofdan buyurtma qidirilmoqda…', 'Ищем заказы рядом…') : L('Siz liniyada emassiz', 'Вы не на линии')}</Text>}>
            <Text style={{ color: MUTE, fontFamily: B5, fontSize: 14.5, marginTop: -6 }}>
              {isOnline ? L('Buyurtma kelganda telefon jiringlaydi, ilova yopiq bo‘lsa ham.', 'Когда придёт заказ, телефон зазвонит, даже если приложение свёрнуто.') : L('Liniyada joylashuvingizni dispetcher va mijoz ko‘radi, ilova yig‘ilgan bo‘lsa ham.', 'На линии ваше место видят диспетчер и клиент, даже когда приложение свёрнуто.')}
            </Text>
            {todayStrip}
            {isOnline && (
              <Btn
                title={locating === 'busy' ? '…' : locating === 'ok' ? L('Joylashuv yangilandi', 'Место обновлено') : locating === 'fail' ? L('Joylashuvni yuborib bo‘lmadi', 'Не удалось отправить место') : L('Joylashuvni yangilash', 'Обновить моё место')}
                bg="#fff"
                fg={G}
                border={G}
                onPress={updateLocation}
              />
            )}
          </BottomSheet>
        </View>
      )}

      {tab === 'air' &&
        page(
          <>
            {pageTitle(L('Efir', 'Эфир'), air.length ? <View style={{ backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 }}><Text style={{ color: INK, fontFamily: B7, fontSize: 13.5 }}>{`${air.length}`}</Text></View> : undefined)}
            <Text style={{ color: MUTE, fontFamily: B5, fontSize: 15, marginTop: -6 }}>{L('Kim birinchi bossa, o‘sha oladi.', 'Кто первый нажал, тот взял.')}</Text>
            {err}
            {order && drop && shop && (
              <Pressable onPress={() => setTab('map')} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: SOFT, borderRadius: 14, padding: 14, opacity: pressed ? 0.8 : 1 })}>
                <Icon name="pin" size={20} color={G} />
                <Text numberOfLines={1} style={{ flex: 1, color: G, fontFamily: B7, fontSize: 15 }}>{`${L('Buyurtma', 'Заказ')} ${numberOf(order)} · ${stageName(order.status)}`}</Text>
                <Icon name="chev" size={18} color={G} />
              </Pressable>
            )}
            {inHand.length > 0 && <Text style={{ color: MUTE, fontFamily: B5, fontSize: 14 }}>{L('Hozir olgan buyurtmangiz keyingi bo‘ladi: avval qo‘ldagisini tugatasiz.', 'Взятый сейчас заказ станет следующим: сначала закончите тот, что на руках.')}</Text>}
            {!isOnline && <Empty icon="power" title={L('Siz liniyada emassiz', 'Вы не на линии')} text={L('Bo‘sh buyurtmalarni ko‘rish uchun liniyaga chiqing.', 'Чтобы видеть свободные заказы, выйдите на линию.')} button={L('Liniyaga chiqish', 'Выйти на линию')} busy={shift.toggling} onPress={shift.toggle} />}
            {isOnline && !air.length && <Empty icon="list" title={L('Bo‘sh buyurtma yo‘q', 'Свободных заказов нет')} text={inHand.length ? L('Qo‘lingizda buyurtma bor. Bir vaqtda nechta olish mumkinligini dispetcher belgilaydi: chegara to‘lgan bo‘lsa, yangilari keyin ko‘rinadi.', 'У вас уже есть заказ. Сколько можно брать сразу, задаёт диспетчер: если предел достигнут, новые появятся после доставки.') : L('Ro‘yxat o‘zi yangilanadi. Yangi buyurtma kelganda telefon jiringlaydi.', 'Список обновляется сам. Когда придёт новый заказ, телефон зазвонит.')} />}
            {air.map((offer) => {
              const o = offer.delivery.order;
              const from = shopOf(o, ru);
              const cash = payOf(o);
              const unit = unitOf(o.currency, t);
              const count = itemCount(o);
              const eta = etaMin(from.point);
              const far = here && from.point ? distanceText(metres(here, from.point), ru) : null;
              return (
                <FeedCard
                  key={offer.id}
                  price={money(offer.courierPay ?? o.total)}
                  unit={unit}
                  eta={eta == null ? null : `≈ ${eta} ${L('daq', 'мин')}`}
                  title={[from.name, dropOf(o, ru).main].filter(Boolean).join(' → ')}
                  sub={[offer.courierPay != null ? L('sizga yetkazish uchun', 'вам за доставку') : earnLine(o, offer.courierPay), far ? `${L('muassasa sizdan', 'заведение от вас в')} ${far}` : null].filter(Boolean).join(' · ') || null}
                  pay={<PayBadge cash={cash.kind === 'cash'} text={cash.kind === 'cash' ? `${L('Naqd', 'Наличные')} ${money(cash.amount)}` : payChip(o)} />}
                  note={[count > 0 ? `${count} ${L('dona', 'шт.')}` : null, o.distanceKm != null ? `${String(o.distanceKm).replace('.', ',')} ${L('km', 'км')}` : null].filter(Boolean).join(' · ') || null}
                  button={inHand.length ? L('Keyingi qilib olish', 'Взять следом') : L('Olish', 'Взять')}
                  busy={busy === `take:${offer.id}`}
                  onPress={() => respond(offer, true)}
                />
              );
            })}
          </>,
        )}

      {tab === 'orders' &&
        page(
          <>
            {pageTitle(L('Buyurtmalarim', 'Мои заказы'))}
            {err}
            {section(L('HOZIR', 'СЕЙЧАС'))}
            {inHand.map((d) => {
              const now1 = d.order.id === selected;
              const full = now1 && order ? order : null;
              const to2 = full ? dropOf(full, ru).main : others[d.order.id] ? dropOf(others[d.order.id], ru).main : null;
              return (
                <Pressable key={d.order.id} accessibilityRole="button" onPress={() => { byItself.current = 0; setSelected(d.order.id); setTab('map'); }} style={({ pressed }) => ({ backgroundColor: '#fff', borderRadius: 20, padding: 16, gap: 8, borderWidth: 1.5, borderColor: now1 ? G : LINE, opacity: pressed ? 0.85 : 1 })}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ color: MUTE, fontFamily: B6, fontSize: 14 }}>{`${L('Buyurtma', 'Заказ')} ${numberOf(d.order)}`}</Text>
                    <View style={{ backgroundColor: now1 ? G : SOFT, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}><Text style={{ color: now1 ? '#fff' : G, fontFamily: B7, fontSize: 13 }}>{stageName(d.order.status)}</Text></View>
                  </View>
                  <View>
                    <Text style={{ color: INK, fontFamily: B7, fontSize: 17 }}>{d.order.partner?.name || d.order.branch?.name || '—'}</Text>
                    {!!to2 && <Text style={{ color: INK, fontFamily: B6, fontSize: 16 }}>{`→ ${to2}`}</Text>}
                  </View>
                  {full?.courierPay != null && <Text style={{ color: G, fontFamily: B7, fontSize: 16 }}>{`${money(full.courierPay)} ${unitOf(full.currency, t)}`}</Text>}
                  {now1 ? <View style={{ height: 48, borderRadius: 14, backgroundColor: G, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontFamily: B7, fontSize: 16 }}>{L('Ochish', 'Открыть')}</Text></View> : null}
                </Pressable>
              );
            })}
            {!inHand.length && <Box><Text style={{ color: MUTE, fontFamily: B6, fontSize: 15 }}>{isOnline ? L('Hozir buyurtma yo‘q. Kelishi bilan shu yerda va xaritada ko‘rinadi.', 'Сейчас заказа нет. Как только придёт, он появится здесь и на карте.') : L('Siz liniyada emassiz.', 'Вы не на линии.')}</Text></Box>}
            {todayWhite}
            {pastToday.length > 0 && section(L('BUGUN BAJARILGAN', 'ВЫПОЛНЕНО СЕГОДНЯ'))}
            {pastToday.length > 0 && (
              <Box style={{ paddingVertical: 4 }}>
                {pastToday.map((x, i) => (
                  <Pressable key={x.orderId} onPress={() => router.push({ pathname: '/pro/courier/delivery/[id]', params: { id: x.orderId } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: LINE }}>
                    <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: SOFT, alignItems: 'center', justifyContent: 'center' }}><Icon name="bag" size={21} color={G} /></View>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ color: INK, fontFamily: B7, fontSize: 15 }}>{x.from.name}</Text>
                      {!!x.to && <Text numberOfLines={2} style={{ color: INK, fontFamily: B6, fontSize: 14.5 }}>{`→ ${x.to}`}</Text>}
                      <Small>{[new Date(x.finishedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }), x.distanceKm != null ? `${String(x.distanceKm).replace('.', ',')} ${L('km', 'км')}` : null].filter(Boolean).join(' · ')}</Small>
                      {x.status !== 'DELIVERED' && <Text style={{ color: RED, fontFamily: B6, fontSize: 13 }}>{L('yetkazilmadi', 'не доставлен')}</Text>}
                    </View>
                    {x.courierPay != null && <Text style={{ color: G, fontFamily: B7, fontSize: 16 }}>{`+${money(x.courierPay)}`}</Text>}
                  </Pressable>
                ))}
              </Box>
            )}
            <Box style={{ paddingVertical: 4 }}>
              <Row first icon="clock" title={L('Buyurtmalar tarixi', 'История заказов')} onPress={() => router.push('/pro/courier/history')} />
              {inHand.length > 1 && <Row icon="box" title={L('Yetkazish tartibi', 'Порядок доставок')} onPress={() => router.push('/pro/courier/deliveries')} />}
            </Box>
          </>,
        )}

      {tab === 'profile' &&
        page(
          <>
            {pageTitle(L('Profil', 'Профиль'))}
            {err}
            <Box style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: G, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontFamily: B7, fontSize: 20 }}>{courier.fullName.split(/\s+/).map((p) => p[0] ?? '').join('').slice(0, 2).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: INK, fontFamily: B7, fontSize: 19 }}>{courier.fullName}</Text>
                <Small>{[L('Kuryer', 'Курьер'), vehicleName, typeof courier.rating === 'number' ? `★ ${courier.rating.toFixed(1)}` : null].filter(Boolean).join(' · ')}</Small>
              </View>
            </Box>
            <Pressable onPress={() => router.push('/pro/courier/earnings')} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
              <Box style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ color: MUTE, fontFamily: B7, fontSize: 12, letterSpacing: 0.4 }}>{L('DAROMAD · BUGUN', 'ЗАРАБОТОК · СЕГОДНЯ')}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                    <Text style={{ color: G, fontFamily: B7, fontSize: 14 }}>{L('Batafsil', 'Подробнее')}</Text>
                    <Icon name="chev" size={17} color={G} />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: -6 }}>
                  <Text style={{ color: G, fontFamily: H, fontSize: 30 }}>{today ? money(today.today) : '—'}</Text>
                  <Text style={{ color: G, fontFamily: B7, fontSize: 16 }}>{unit0}</Text>
                </View>
                {week && <WeekBars days={week} ru={ru} unit={unit0} />}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1, backgroundColor: BG, borderRadius: 14, padding: 12 }}><Small>{L('Yetkazildi', 'Доставок')}</Small><Text style={{ color: INK, fontFamily: B7, fontSize: 19 }}>{today?.deliveriesToday ?? '—'}</Text></View>
                  <View style={{ flex: 1, backgroundColor: BG, borderRadius: 14, padding: 12 }}><Small>{L('Balans', 'Баланс')}</Small><Text style={{ color: balance?.blocked ? RED : INK, fontFamily: B7, fontSize: 19 }}>{balance ? money(balance.balance) : '—'}</Text></View>
                </View>
              </Box>
            </Pressable>
            {warnings}
            <Box style={{ paddingVertical: 4 }}>
              <Row first icon="user" title={L('Profil va transport', 'Профиль и транспорт')} onPress={() => router.push('/pro/courier/profile')} />
              <Row icon="star" title={L('Mening ishim: hisobot, reyting', 'Моя работа: отчёт, рейтинг')} onPress={() => router.push('/pro/courier/work')} />
              <Row icon="swap" title={L('Ish rejimi', 'Режим работы')} value={L('Kuryer', 'Курьер')} onPress={() => router.replace({ pathname: '/pro/enter', params: { choose: '1' } })} />
              <Row icon="globe" title={L('Til', 'Язык')} value={ru ? 'Русский' : 'O‘zbekcha'} onPress={() => setLocale(ru ? 'uz' : 'ru')} />
              {!!config?.supportPhone && <Row icon="help" title={L('Dispetcherga qo‘ng‘iroq', 'Позвонить диспетчеру')} onPress={() => call(config.supportPhone)} />}
              <Row icon="power" title={L('Telefon ruxsatlari', 'Разрешения телефона')} onPress={() => void askPhone(L, true)} />
            </Box>
            <NavChoice nav={nav} ru={ru} L={L} autoText={L('Buyurtma qabul qilinganda va olinganda o‘zi ochilsin', 'Открывать самому, когда заказ принят и когда он забран')} />
            <Text style={{ color: MUTE, fontFamily: B5, fontSize: 11, textAlign: 'center', marginTop: 'auto' }}>{`Tarvuz Pro ${PRO_BUILD}`}</Text>
          </>,
        )}
      <TabBar tabs={tabs} value={tab} onChange={setTab} inset={insets.bottom} />
    </View>
  );
}
