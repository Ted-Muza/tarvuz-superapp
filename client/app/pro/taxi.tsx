import * as Location from 'expo-location';
import { Redirect, router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Alert, Animated, Linking, Pressable, ScrollView, Switch, Text, useWindowDimensions, Vibration, View } from 'react-native';
import WebMap from '@/go/components/WebMap';
import { useLocale } from '@/go/lib/i18n';
import { useL } from '@/l';
import { activeTimeSurcharges, BOKA, calculate, calculateContinuation, measure, MeterResult, pointInPolygon, Receipt, Tariff, tariffFromJson } from '@/taxi-meter/core';
import { getNavApp, getNavAuto, installedNavApps, NAV_APPS, NavApp, NavPoint, openExternalNav, setNavApp, setNavAuto } from '@/taxi-meter/extnav';
import Navigator from '@/taxi-meter/Navigator';
import { askNotify, notifyOrder } from '@/taxi-meter/notify';
import { IS_PRO, PRO_BUILD } from '@/config';
import { startOnline, stopOnline } from '@/taxi-meter/online';
import { isMeterRunning, MeterMeta, readFixes, readMeta, resumeMeter, startMeter, stopMeter, stopSeconds, toggleStop } from '@/taxi-meter/task';
import { getToken as courierToken } from '@/kuryer/api';
import { DriverOrder, DriverState, driverLogout, driverToken, NavRoute, TaxiError, taxiDriver } from '@/taxiDriver';
import { Field } from '@/ui';
// the look (colours, letters, the button, the slider) is shared with the courier's section
import { AMBER, AMBER_BG, AMBER_INK, AMBER_LINE, B5, B6, B7, BG, Box, Btn, G, GD, H, INK, LINE, MUTE, RED, Slide, Small, SOFT } from '@/pro-look';
import { BottomSheet, CountBtn, Empty, Icon, EtaBadge, FeedCard, LineBar, OrderPlate, PayBadge, Place, Row, SkipPill, Steps, TabBar, TabItem, Tile, TodayStrip, useStayAwake, useWorkBack } from '@/pro-kit';

const money = (n: number | null | undefined) => (n == null ? '—' : Math.round(n).toLocaleString('ru-RU').replace(/[\u00a0,]/g, ' '));
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Shown at the bottom of the driver's screen: tells builds apart when a trip is compared with another taximeter. */
const km = (m: number | null | undefined, unit = 'km') => (m == null ? '' : `${(m / 1000).toFixed(1).replace('.', ',')} ${unit}`);
const km2 = (v: number | null | undefined) => (v ?? 0).toFixed(2).replace('.', ',');
const hms = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}` : `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`);
const hm = (d: string) => new Date(d).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

type Live = { meter: MeterResult; receipt: Receipt; stopS: number; seconds: number; accuracy: number | null; fixes: number };
type Tab = 'map' | 'air' | 'orders' | 'profile';
/** Bo‘ka: where the map opens until the phone knows where it is. */
const BOKA_CENTER: [number, number] = [40.8111, 69.1986];
type Ledger = { at: string; amount: number; kind: string; orderId: number | null; note: string | null }[];


/**
 * The taxi driver's section of Tarvuz Pro: on the line, a new order with the countdown, the built-in navigator to the client,
 * waiting, the taximeter, a client from the street, the end of the trip, and the driver's own day and balance.
 */
export default function TaxiDriver() {
  useStayAwake(true, 'driver');
  const L = useL();
  const { locale, setLocale } = useLocale();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const ru = locale === 'ru';
  const SUM = ru ? 'сум' : 'so‘m';
  const KM = ru ? 'км' : 'km';
  const [signed, setSigned] = useState<boolean | null>(null);
  const [me, setMe] = useState<DriverState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [phone, setPhone] = useState('+998');
  const [password, setPassword] = useState('');
  const [live, setLive] = useState<Live | null>(null);
  const [meta, setMeta] = useState<MeterMeta | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [done, setDone] = useState<DriverOrder | null>(null);
  const [nav, setNav] = useState<NavRoute | null>(null);
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [refusing, setRefusing] = useState(false);
  const [reasons, setReasons] = useState<string[]>([]);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  // the navigator: which one the driver chose, whether it opens by itself, and whether ours is on the screen now
  const [navApp, setNavAppState] = useState<NavApp>('tarvuz');
  const [navAuto, setNavAutoState] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [navPick, setNavPick] = useState(false);
  const [navHave, setNavHave] = useState<NavApp[] | null>(null);
  const pos = useRef<{ lat: number; lon: number; acc: number | null } | null>(null);
  const lastOffer = useRef<number | null>(null);
  const [tab, setTab] = useState<Tab>('map');
  /** how much of the map the sheet covers */
  const [sheetH, setSheetH] = useState(300);
  const offerSpan = useRef<{ id: number; total: number }>({ id: 0, total: 15 });
  const wasOnline = useRef<boolean | null>(null);
  const meRef = useRef<DriverState | null>(null);
  meRef.current = me;
  const ruRef = useRef(ru);
  ruRef.current = ru;

  // The tariff comes from the server with every answer: the phone counts with the same numbers as the server, and a change
  // of the tariff in the office reaches the driver at once. The built-in copy is used only until the first answer.
  const tariffJson = me?.tariff ? JSON.stringify(me.tariff) : '';
  const tariff = useMemo<Tariff>(() => {
    try {
      return tariffJson ? tariffFromJson(JSON.parse(tariffJson)) : BOKA;
    } catch {
      return BOKA;
    }
  }, [tariffJson]);
  const tariffRef = useRef(tariff);
  tariffRef.current = tariff;

  const say = (e: unknown) => setError(e instanceof TaxiError ? e.message : L('Internetni tekshiring', 'Проверьте интернет'));

  const load = useCallback(async () => {
    if (!(await driverToken())) return setSigned(false);
    setSigned(true);
    try {
      const m = await taxiDriver.me();
      setMe(m);
      setError(null);
      // the background service follows the line state the server reports (also after the app is restarted, and when the
      // server itself took a silent driver off the line)
      if (wasOnline.current !== m.online) {
        wasOnline.current = m.online;
        // the phone refused to start the service (rare): tried again on the next look, in 5 seconds
        if (m.online) startOnline(m.id, 'Tarvuz Pro', ruRef.current ? 'Вы на линии' : 'Siz liniyadasiz', ruRef.current).catch(() => { wasOnline.current = null; });
        else stopOnline().catch(() => undefined);
      }
      if (m.order?.state === 'offered') {
        setLeft(m.offerLeftS);
        if (lastOffer.current !== m.order.id) {
          lastOffer.current = m.order.id;
          Vibration.vibrate([0, 600, 300, 600, 300, 600]);
          const o = m.order;
          notifyOrder(o.id, ruRef.current ? 'Новый заказ' : 'Yangi buyurtma', `${o.pickup.text}${o.destination ? ` → ${o.destination.text}` : ''}${o.estimate ? ` · ≈ ${money(o.estimate)}` : ''}`);
        }
      } else {
        lastOffer.current = null;
        setLeft(null);
      }
      if (m.order?.state !== 'assigned') setRefusing(false);
    } catch (e) {
      if (e instanceof TaxiError && e.status === 401) {
        await stopOnline();
        await driverLogout();
        setSigned(false);
        setMe(null);
      } else say(e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tick = useCallback(async () => {
    setNow(Date.now());
    const m0 = meRef.current;
    const o = m0?.order;
    if (o?.state !== 'in_trip') return setLive(null);
    const [fixes, m] = await Promise.all([readFixes(), readMeta()]);
    setMeta(m);
    if (!m) return setLive(null);
    const t = tariffRef.current;
    const poly = t.cityPolygon;
    const meter = measure(fixes, { idleSpeedKmh: t.idleSpeedKmh ?? 5 }, poly ? (la, lo) => pointInPolygon(la, lo, poly) : undefined);
    const stopS = stopSeconds(m);
    // the paid waiting before the trip is counted from the server's own times, exactly as the server will count it
    const waitMin = o.arrivedAt && o.startedAt ? Math.max(0, (new Date(o.startedAt).getTime() - new Date(o.arrivedAt).getTime()) / 60000) : 0;
    const trip = { segments: meter.segments, idleMin: meter.idleS / 60, stopMin: stopS / 60, waitMin };
    const receipt =
      o.continuesOrderId != null
        ? calculateContinuation(t, m0?.continuesSegments ?? [], trip, o.surcharges ?? [])
        : calculate(t, trip, [...activeTimeSurcharges(t, new Date(o.pickupAt ?? o.createdAt)), ...(o.surcharges ?? [])]);
    const last = fixes[fixes.length - 1];
    if (last) pos.current = { lat: last.lat, lon: last.lon, acc: last.accuracyM ?? null };
    setLive({ meter, receipt, stopS, seconds: Math.max(0, (Date.now() - m.startedAt) / 1000), accuracy: last?.accuracyM ?? null, fixes: fixes.length });
  }, []);

  // While the screen is open: the server is asked every 2 seconds, the position is sent every 5.
  useFocusEffect(
    useCallback(() => {
      load();
      const a = setInterval(load, 2000);
      const b = setInterval(() => {
        tick();
        const p = pos.current;
        if (p) setHere((h) => (h && Math.abs(h.lat - p.lat) < 0.00005 && Math.abs(h.lon - p.lon) < 0.00005 ? h : { lat: p.lat, lon: p.lon }));
      }, 1000);
      const c = setInterval(() => {
        const m = meRef.current;
        if (m?.online && pos.current) taxiDriver.position(m.id, pos.current.lat, pos.current.lon).catch(() => undefined);
      }, 5000);
      let sub: Location.LocationSubscription | undefined;
      let gone = false;
      (async () => {
        const p = await Location.requestForegroundPermissionsAsync().catch(() => null);
        if (!p?.granted || gone) return;
        sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 5 }, (l) => {
          pos.current = { lat: l.coords.latitude, lon: l.coords.longitude, acc: l.coords.accuracy ?? null };
        });
        if (gone) sub.remove();
      })();
      return () => {
        gone = true;
        clearInterval(a);
        clearInterval(b);
        clearInterval(c);
        sub?.remove();
      };
    }, [load, tick]),
  );

  // A running stop pulses, and the phone buzzes when the stop ends by itself (the car drove off) so the driver knows the
  // kilometres are being counted again.
  const stopSince = meta?.stopSince ?? null;
  const pulse = useRef(new Animated.Value(1)).current;
  const stopWas = useRef<number | null>(null);
  const stopByHand = useRef(false);
  useEffect(() => {
    if (stopWas.current != null && stopSince == null && !stopByHand.current) Vibration.vibrate([0, 250, 120, 250]);
    stopWas.current = stopSince;
    stopByHand.current = false;
    if (stopSince == null) return pulse.setValue(1);
    const loop = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 0.25, duration: 600, useNativeDriver: true }), Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [stopSince, pulse]);
  const pressStop = () => {
    stopByHand.current = true;
    Vibration.vibrate(60);
    toggleStop().then(tick);
  };

  // The countdown runs on the phone between the answers of the server.
  useEffect(() => {
    if (left == null || left <= 0) return;
    const t = setTimeout(() => setLeft((v) => (v == null ? v : Math.max(0, v - 1))), 1000);
    return () => clearTimeout(t);
  }, [left]);

  // If the app was closed in the middle of a trip, the taximeter keeps counting; if it somehow is not running, start it again
  // (a trip already being counted keeps its fixes: only the service comes back).
  useEffect(() => {
    if (me?.order?.state !== 'in_trip') return;
    isMeterRunning().then((on) => {
      if (on) return;
      const text = L('Taksometr ishlayapti', 'Таксометр работает');
      readMeta().then((m) => (!m || m.stoppedAt ? startMeter('Tarvuz Pro', text) : resumeMeter('Tarvuz Pro', text)).catch(() => undefined));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.order?.state, me?.order?.id]);

  // The built-in navigator: the way by road from where the driver is to the client (before the trip) or to the destination (in the trip).
  const target = me?.order ? (me.order.state === 'in_trip' ? me.order.destination : me.order.state === 'assigned' || me.order.state === 'arrived' ? me.order.pickup : null) : null;
  const tLat = target?.lat ?? null, tLon = target?.lon ?? null;
  const noPos = here == null;
  useEffect(() => {
    if (tLat == null || tLon == null) return setNav(null);
    let gone = false;
    const ask = () => {
      const p = pos.current;
      if (!p) return;
      taxiDriver.route({ lat: p.lat, lon: p.lon }, { lat: tLat, lon: tLon }, ru ? 'ru' : 'uz').then((r) => !gone && setNav(r)).catch(() => undefined);
    };
    ask();
    const t = setInterval(ask, 15000);
    return () => {
      gone = true;
      clearInterval(t);
    };
  }, [tLat, tLon, me?.order?.id, me?.order?.state, ru, noPos]);

  // The navigator the driver chose (ours by default) and whether it opens by itself.
  useEffect(() => {
    getNavApp().then(setNavAppState).catch(() => undefined);
    getNavAuto().then(setNavAutoState).catch(() => undefined);
  }, []);
  /** Opens the way to the point: in our own navigator, or in the outside app the driver chose. */
  const openNav = (p: NavPoint | null) => {
    if (!p) return;
    if (navApp === 'tarvuz' && p.lat != null && p.lon != null) return setNavOpen(true);
    openExternalNav(navApp, p, pos.current).then((ok) => {
      if (!ok) Alert.alert(L('Navigator', 'Навигатор'), L('Telefonda navigator ilovasi topilmadi.', 'На телефоне не нашлось программы-навигатора.'));
    });
  };
  // Our navigator closes when there is nowhere to drive (waiting for the client, the trip ended), and, if the driver
  // asked for it, opens by itself when an order is accepted and when the trip begins.
  const navStep = me?.order ? `${me.order.id}:${me.order.state}` : '';
  const navStepWas = useRef('');
  useEffect(() => {
    const was = navStepWas.current;
    navStepWas.current = navStep;
    const o = meRef.current?.order;
    const driving = o?.state === 'assigned' || o?.state === 'in_trip';
    if (!driving) return setNavOpen(false);
    if (was === navStep || !navAuto) return;
    const p = o.state === 'in_trip' ? o.destination : o.pickup;
    if (was !== '' && p && p.lat != null && p.lon != null) openNav(p); // not on the first look after the app was opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navStep, navAuto]);

  useWorkBack(tab === 'map', () => setTab('map'), () => {
    if (navOpen) setNavOpen(false);
    else if (refusing) setRefusing(false);
    else return false;
    return true;
  });
  // a new order, or its next step, is the thing to look at: the map comes to the front
  const orderKey = me?.order ? me.order.id : 0;
  useEffect(() => {
    if (orderKey) setTab('map');
  }, [orderKey]);

  const act = async (key: string, fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      say(e);
    } finally {
      setBusy(null);
    }
  };

  const position = async () => {
    if (pos.current) return pos.current;
    const p = await Location.requestForegroundPermissionsAsync();
    if (!p.granted) throw new TaxiError(L('Joylashuvga ruxsat bering', 'Разрешите доступ к геолокации'), 0);
    const l = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    pos.current = { lat: l.coords.latitude, lon: l.coords.longitude, acc: l.coords.accuracy ?? null };
    return pos.current;
  };

  const goOnline = () =>
    act('online', async () => {
      const m = meRef.current!;
      if (!m.online) {
        const p = await position();
        await askNotify();
        await taxiDriver.position(m.id, p.lat, p.lon);
      }
      await taxiDriver.online(m.id, !m.online);
      let started = true;
      if (!m.online) await startOnline(m.id, 'Tarvuz Pro', L('Siz liniyadasiz', 'Вы на линии'), ru).catch(() => { started = false; });
      else await stopOnline();
      wasOnline.current = started ? !m.online : null;
    });

  const meterOn = async () => {
    try {
      await startMeter('Tarvuz Pro', L('Taksometr ishlayapti', 'Таксометр работает'));
    } catch (e) {
      throw new TaxiError(e instanceof Error && e.message === 'permission' ? L('Joylashuvga ruxsat bering', 'Разрешите доступ к геолокации') : L('Taksometr ishga tushmadi', 'Таксометр не запустился'), 0);
    }
  };

  const startTrip = (o: DriverOrder) =>
    act('start', async () => {
      await meterOn();
      try {
        await taxiDriver.start(o.id);
      } catch (e) {
        await stopMeter();
        throw e;
      }
    });

  /** A client from the street, or the continuation of the order closed by mistake: the taximeter starts at once. */
  const streetTrip = (continueOf?: number) =>
    act('street', async () => {
      const p = await position();
      await meterOn();
      try {
        await taxiDriver.street({ lat: p.lat, lon: p.lon, continueOf });
        setDone(null);
      } catch (e) {
        await stopMeter();
        throw e;
      }
    });

  const finishTrip = (o: DriverOrder) =>
    act('finish', async () => {
      const [fixes, m] = await Promise.all([readFixes(), readMeta()]);
      const r = await taxiDriver.finish(o.id, { fixes: fixes.slice(-19000), stopMin: stopSeconds(m) / 60, payMethod: 'cash', appTotal: live?.receipt.total ?? 0 });
      await stopMeter();
      setDone(r);
    });

  const openRefuse = async () => {
    setRefusing(true);
    if (!reasons.length) taxiDriver.reasons().then((r) => setReasons(r.driver?.length ? r.driver : [L('Boshqa sabab', 'Другая причина')])).catch(() => setReasons([L('Boshqa sabab', 'Другая причина')]));
  };

  const call = (o: DriverOrder) => Linking.openURL(`tel:${o.contactPhone || o.client.phone}`).catch(() => undefined);

  const stopOn = me?.order?.state === 'in_trip' && stopSince != null;
  const title = <Stack.Screen options={{ title: stopOn ? L('TO‘XTASH', 'ОСТАНОВКА') : L('Taksi', 'Такси'), headerStyle: { backgroundColor: me?.order?.state === 'offered' ? G : stopOn ? AMBER : BG }, headerTintColor: me?.order?.state === 'offered' ? '#fff' : stopOn ? AMBER_INK : INK }} />;
  // the map screens have no header of their own: the map goes up to the top of the phone
  const noHead = <Stack.Screen options={{ headerShown: false }} />;
  const err = error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 14 }}>{error}</Text> : null;

  if (signed === null) return <View style={{ flex: 1, backgroundColor: BG, justifyContent: 'center' }}>{title}<ActivityIndicator color={G} /></View>;

  // in Tarvuz Pro a driver and a courier sign in on one screen (app/pro/enter.tsx)
  if (!signed && IS_PRO) return <Redirect href="/pro/enter" />;

  if (!signed)
    return (
      <ScrollView style={{ flex: 1, backgroundColor: BG }} contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
        {title}
        <Text style={{ fontFamily: H, fontSize: 20, color: INK }}>TARVUZ {L('HAYDOVCHI', 'ВОДИТЕЛЬ')}</Text>
        <Small>{L('Telefon va parolni administrator beradi', 'Телефон и пароль выдаёт администратор службы')}</Small>
        <Field value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+998 90 123 45 67" autoComplete="tel" />
        <Field value={password} onChangeText={setPassword} secureTextEntry placeholder={L('Parol', 'Пароль')} autoCapitalize="none" />
        {err}
        <Btn title={L('Kirish', 'Войти')} busy={busy === 'login'} onPress={() => act('login', async () => { await taxiDriver.login(phone, password); setPassword(''); })} />
      </ScrollView>
    );

  if (!me) return <View style={{ flex: 1, backgroundColor: BG, justifyContent: 'center', padding: 20, gap: 12 }}>{title}{err ?? <ActivityIndicator color={G} />}{error && courierToken() ? <Btn title={L('Kuryerlikka o‘tish', 'Перейти в доставку')} bg="#fff" fg={G} border={G} onPress={() => router.replace('/pro/courier')} /> : null}</View>;

  const o = me.order;
  // ---- a new order: the map, "skip" at the top, the order and the accept button with the countdown at the bottom ----
  // when the seconds are out the offer leaves the screen at once, without waiting for the server to take it away
  if (o?.state === 'offered' && (left == null || left > 0)) {
    const mine = o.estimate == null ? null : o.estimate - Math.round((o.estimate * me.commissionPercent) / 100) - me.commissionFixed;
    // the whole time given for the answer is not sent by the server: the first number seen for this offer is taken as it
    if (offerSpan.current.id !== o.id) offerSpan.current = { id: o.id, total: Math.max(1, left ?? me.offerLeftS ?? 15) };
    else if ((left ?? 0) > offerSpan.current.total) offerSpan.current.total = left ?? offerSpan.current.total;
    // metres to the passenger by a straight line, made 1.3 times longer for the roads (as the server does), at 30 km/h
    const toPickM = here && o.pickup.lat != null && o.pickup.lon != null ? Math.round(1.3 * 111320 * Math.hypot(o.pickup.lat - here.lat, (o.pickup.lon - here.lon) * Math.cos((here.lat * Math.PI) / 180))) : null;
    const marks = [
      ...(here ? [{ id: 'me', lat: here.lat, lng: here.lon, kind: 'pro' as const, label: 'car' }] : []),
      ...(o.pickup.lat != null && o.pickup.lon != null ? [{ id: 'from', lat: o.pickup.lat, lng: o.pickup.lon, kind: 'pro' as const, label: 'user' }] : []),
      ...(o.destination?.lat != null && o.destination?.lon != null ? [{ id: 'to', lat: o.destination.lat, lng: o.destination.lon, kind: 'pro' as const, label: 'drop' }] : []),
    ];
    const tags = [me.group, o.source === 'app' ? L('Ilovadan', 'Из приложения') : L('Telefon orqali', 'По телефону'), o.pickupAt ? `${L('Vaqtga', 'Ко времени')} ${hm(o.pickupAt)}` : null, ...o.surcharges.map((s) => s.name)].filter(Boolean) as string[];
    return (
      <View style={{ flex: 1, backgroundColor: BG }}>
        {noHead}
        <WebMap style={{ flex: 1, borderRadius: 0 }} state={{ markers: marks, center: BOKA_CENTER, zoom: 14, fit: true, top: insets.top + 66, bottom: sheetH }} />
        <View style={{ position: 'absolute', left: 0, right: 0, top: insets.top + 14 }}>
          <SkipPill title={L('O‘tkazib yuborish', 'Пропустить')} busy={busy === 'refuse'} onPress={() => act('refuse', () => taxiDriver.refuse(o.id))} />
        </View>
        <BottomSheet
          key={o.id}
          onHeight={setSheetH}
          inset={insets.bottom}
          head={
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: MUTE, fontFamily: B7, fontSize: 12, letterSpacing: 0.4 }}>{L('YANGI BUYURTMA', 'НОВЫЙ ЗАКАЗ')}</Text>
                {toPickM != null ? <EtaBadge text={`≈ ${Math.max(1, Math.round(toPickM / 500))} ${L('daq', 'мин')} · ${km(toPickM, KM)}`} /> : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginTop: -6 }}>
                <Text style={{ color: G, fontFamily: H, fontSize: 36, lineHeight: 42 }}>{o.estimate == null ? '—' : `≈ ${money(o.estimate)}`}</Text>
                <Text style={{ color: G, fontFamily: B7, fontSize: 18 }}>{SUM}</Text>
              </View>
              {mine != null && <Text style={{ color: MUTE, fontFamily: B6, fontSize: 14, marginTop: -8 }}>{`${L('Komissiyadan keyin sizga', 'Вам после комиссии')}: ${money(mine)} ${SUM}`}</Text>}
            </>
          }
          foot={
            <>
              {err}
              <CountBtn title={L('Qabul qilish', 'Принять заказ')} left={left} total={offerSpan.current.total} unit={L('s', 'с')} busy={busy === 'accept'} onPress={() => act('accept', () => taxiDriver.accept(o.id))} />
            </>
          }
        >
          <Place icon="user" color={GD} label={L('YO‘LOVCHINI OLISH', 'ЗАБРАТЬ ПАССАЖИРА')} title={o.pickup.text} />
          {o.destination && <Place icon="pin" color={RED} label={L('OLIB BORISH', 'ВЕЗТИ')} title={o.destination.text} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <PayBadge cash={o.payMethod !== 'card'} text={o.payMethod === 'card' ? L('Karta', 'Карта') : L('Naqd', 'Наличные')} />
            {tags.map((t, i) => (
              <View key={i} style={{ backgroundColor: BG, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 }}><Text style={{ color: '#33443B', fontFamily: B7, fontSize: 12.5 }}>{t}</Text></View>
            ))}
          </View>
          {!!o.comment && <Small>{`${L('Izoh', 'Комментарий')}: ${o.comment}`}</Small>}
        </BottomSheet>
      </View>
    );
  }

  /** Our navigator over the whole screen, with the order panel under the map. */
  const navModal = (panel: React.ReactNode) =>
    navOpen && target && target.lat != null && target.lon != null ? (
      <Navigator target={target} ru={ru} onClose={() => setNavOpen(false)}>
        {error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 13 }}>{error}</Text> : null}
        {panel}
      </Navigator>
    ) : null;

  // ---- the trip just ended: what the server counted ----
  if (done && !o) {
    const rc = done.receipt;
    const line = (a: string, b: number) => (b ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: INK, fontFamily: B5, fontSize: 14 }}>{a}</Text><Text style={{ color: INK, fontFamily: B6, fontSize: 14 }}>{money(b)}</Text></View> : null);
    return (
      <View style={{ flex: 1, backgroundColor: BG }}>
        {noHead}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: G, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={26} color="#fff" width={2.6} /></View>
          <Text style={{ flex: 1, color: INK, fontFamily: H, fontSize: 21 }}>{L('Safar yakunlandi', 'Поездка завершена')}</Text>
        </View>
        {err}
        <Box style={{ gap: 4, borderRadius: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: MUTE, fontFamily: B7, fontSize: 12, letterSpacing: 0.4 }}>{L('MIJOZDAN OLING', 'ПОЛУЧИТЕ С КЛИЕНТА')}</Text>
            <PayBadge cash={done.payMethod !== 'card'} text={done.payMethod === 'card' ? L('Karta', 'Карта') : L('Naqd', 'Наличные')} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text style={{ color: G, fontFamily: H, fontSize: 46, lineHeight: 56 }}>{money(done.total)}</Text>
            <Text style={{ color: G, fontFamily: B7, fontSize: 20 }}>{SUM}</Text>
          </View>
          <Small>{`${L('Buyurtma', 'Заказ')} ${done.id}`}</Small>
        </Box>
        <Box style={{ gap: 10, borderRadius: 20 }}>
          {rc && line(L('O‘tirish', 'Посадка'), rc.boarding)}
          {rc && line(`${L('Masofa', 'Расстояние')} ${km2(done.meter?.totalKm)} ${KM}`, rc.distance)}
          {(done.meter?.countryKm ?? 0) > 0 ? <Small>{`${L('shahar ichida', 'по городу')} ${km2(done.meter?.cityKm)} ${KM} · ${L('shahar tashqarisida', 'за городом')} ${km2(done.meter?.countryKm)} ${KM}`}</Small> : null}
          {rc && line(L('Kutish', 'Ожидание'), rc.waiting)}
          {rc && line(L('To‘xtashlar', 'Остановки'), rc.stops)}
          {rc?.surcharges.map((s, i) => <View key={i}>{line(s.name, s.amount)}</View>)}
          {done.startedAt && done.finishedAt ? <Small>{`${L('Yo‘lda', 'В пути')} ${hms(Math.max(0, (new Date(done.finishedAt).getTime() - new Date(done.startedAt).getTime()) / 1000))}`}</Small> : null}
          {done.needsReview ? <Small color={RED}>{L('Buyurtmani operator tekshiradi', 'Заказ проверит оператор')}</Small> : null}
        </Box>
        </ScrollView>
        <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(16, insets.bottom + 8), gap: 10 }}>
          <Btn title={L('Mijoz yana ketyapti: safarni davom ettirish', 'Клиент едет дальше: продолжить поездку')} bg="#fff" fg={G} border={G} busy={busy === 'street'} onPress={() => streetTrip(done.id)} />
          <Btn big title={L('Tayyor', 'Готово')} onPress={() => setDone(null)} />
        </View>
      </View>
    );
  }

  // ---- an order in hand: the map with the way, and the sheet with the one step to do now ----
  let orderView: React.ReactNode = null;
  if (o && o.state !== 'offered') {
    const steps = [L('Mijozga', 'К пассажиру'), L('Safar', 'Поездка'), L('To‘lov', 'Оплата')];
    const inTrip = o.state === 'in_trip';
    const has = target?.lat != null && target?.lon != null;
    const minutes = nav && has ? `${nav.minutes} ${L('daq', 'мин')}` : null;
    const far = nav && has ? `${nav.approx ? '≈ ' : ''}${String(nav.km).replace('.', ',')} ${KM}` : null;
    const street = o.source === 'street';
    const doing = inTrip ? (o.continuesOrderId != null ? L('Davomi', 'Продолжение') : street ? L('Yo‘ldan mijoz', 'Клиент с улицы') : L('Yo‘lda', 'В пути')) : o.state === 'arrived' ? L('Mijozni kutyapsiz', 'Ждёте клиента') : L('Mijozga ketyapsiz', 'Едете к клиенту');
    const row = (a: string, b: number) => (b ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: INK, fontFamily: B5, fontSize: 14.5 }}>{a}</Text><Text style={{ color: INK, fontFamily: B7, fontSize: 14.5 }}>{money(b)}</Text></View> : null);
    const mapView = (sheet: React.ReactNode, extra?: React.ReactNode) => (
      <View style={{ flex: 1 }}>
        <WebMap
          style={{ flex: 1, borderRadius: 0 }}
          state={{
            markers: [
              ...(here ? [{ id: 'me', lat: here.lat, lng: here.lon, kind: 'pro' as const, label: 'car' }] : []),
              ...(target?.lat != null && target?.lon != null ? [{ id: inTrip ? 'to' : 'from', lat: target.lat, lng: target.lon, kind: 'pro' as const, label: inTrip ? 'drop' : 'user' }] : []),
            ],
            route: nav?.line,
            center: BOKA_CENTER,
            fit: true,
            follow: true,
            top: insets.top + 86,
            bottom: sheetH,
          }}
        />
        <View style={{ position: 'absolute', left: 14, right: 14, top: insets.top + 12, gap: 8 }}>
          <OrderPlate small={`${doing} · ${L('buyurtma', 'заказ')} ${o.id}`} title={(inTrip ? o.destination?.text : null) || o.client.name || o.pickup.text} />
        </View>
        {sheet}
        {extra}
      </View>
    );

    if (!inTrip) {
      const waitS = o.arrivedAt ? Math.max(0, (now - new Date(o.arrivedAt).getTime()) / 1000) : 0;
      const freeS = (tariff.freeWaitMin ?? 0) * 60;
      const paid = Math.max(0, (waitS - freeS) / 60) * (tariff.waitPriceMin ?? 0);
      const arrived = o.state === 'arrived';
      const slide = arrived ? (
        <Slide key="start" title={L('Mijoz mashinada · boshlash', 'Клиент в машине · начать')} busy={busy === 'start'} onDone={() => startTrip(o)} />
      ) : (
        <Slide key="arrived" title={L('Men joydaman', 'Я на месте')} busy={busy === 'arrived'} onDone={() => act('arrived', () => taxiDriver.arrived(o.id))} />
      );
      orderView = mapView(
        <BottomSheet
          key={o.id}
          step={`${o.state}${refusing ? ':refuse' : ''}`}
          onHeight={setSheetH}
          head={
            <>
              <Steps names={steps} at={0} />
              <Place icon="user" color={GD} label={arrived ? L('MIJOZNI KUTISH', 'ЖДЁТЕ КЛИЕНТА') : L('OLIB KETISH', 'ПОДАЧА')} title={o.pickup.text} sub={o.comment || null} right={arrived ? clock(waitS) : minutes} rightSub={arrived ? L('kutish', 'ожидание') : far} hot={arrived && paid > 0} />
            </>
          }
          foot={
            <>
              {err}
              {slide}
            </>
          }
        >
          {arrived && (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: paid > 0 ? AMBER_BG : SOFT, borderRadius: 14, padding: 14 }}>
              <Text style={{ flex: 1, color: paid > 0 ? AMBER_INK : G, fontFamily: B7, fontSize: 14.5 }}>{waitS < freeS ? `${L('Bepul yana', 'Бесплатно ещё')} ${clock(freeS - waitS)}` : `${L('Pullik kutish', 'Платное ожидание')} · ${money(tariff.waitPriceMin ?? 0)} / ${L('daq', 'мин')}`}</Text>
              {paid > 0 && <Text style={{ color: AMBER_INK, fontFamily: B7, fontSize: 18 }}>{`+${money(paid)} ${SUM}`}</Text>}
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {!arrived && <Tile icon="nav" title={L('Navigator', 'Навигатор')} onPress={() => openNav(o.pickup)} />}
            <Tile icon="phone" title={L('Qo‘ng‘iroq', 'Позвонить')} onPress={() => call(o)} />
          </View>
          {o.destination && <Place icon="pin" color={RED} label={L('KEYIN OLIB BORISH', 'ПОТОМ ВЕЗТИ')} title={o.destination.text} />}
          <Small>{`${L('Taxminan', 'Примерно')}: ${money(o.estimate)} ${SUM}${o.surcharges.length ? ` · ${o.surcharges.map((x) => x.name).join(', ')}` : ''}${o.pickupAt ? ` · ${L('vaqtga', 'ко времени')} ${hm(o.pickupAt)}` : ''} · ${o.contactPhone || o.client.phone}`}</Small>
          {refusing ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: INK, fontFamily: B7, fontSize: 15 }}>{L('Nega rad etyapsiz?', 'Почему отказываетесь?')}</Text>
              {reasons.map((x) => <Btn key={x} title={x} bg="#fff" fg={RED} border="#E8B7BC" busy={busy === 'refuse'} onPress={() => act('refuse', () => taxiDriver.refuse(o.id, x))} />)}
              <Btn title={L('Orqaga', 'Назад')} bg="transparent" fg={MUTE} onPress={() => setRefusing(false)} />
            </View>
          ) : !arrived && (me.refuseLeftS ?? 0) > 0 ? (
            <Btn title={`${L('Buyurtmadan voz kechish', 'Отказаться от заказа')} · ${clock(me.refuseLeftS ?? 0)}`} bg="transparent" fg={RED} onPress={openRefuse} />
          ) : null}
          {arrived && <Btn title={L('Mijoz chiqmadi', 'Клиент не вышел')} bg="transparent" fg={RED} busy={busy === 'noshow'} onPress={() => Alert.alert(L('Mijoz chiqmadi', 'Клиент не вышел'), L('Buyurtma yopiladi', 'Заказ будет закрыт'), [{ text: L('Yo‘q', 'Нет'), style: 'cancel' }, { text: L('Ha', 'Да'), onPress: () => act('noshow', () => taxiDriver.noShow(o.id)) }])} />}
        </BottomSheet>,
        !arrived &&
          navModal(
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Small>{`${L('Mijoz kutmoqda', 'Клиент ждёт')} · ${L('buyurtma', 'заказ')} ${o.id}`}</Small>
                  <Text numberOfLines={2} style={{ color: INK, fontFamily: B7, fontSize: 16 }}>{o.pickup.text}</Text>
                </View>
                <Pressable onPress={() => call(o)} accessibilityRole="button" accessibilityLabel={L('Qo‘ng‘iroq', 'Позвонить')} style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, backgroundColor: BG, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
                  <Icon name="phone" size={23} color={G} />
                </Pressable>
              </View>
              {slide}
            </>,
          ),
      );
    } else {
      // ---- the taximeter ----
      const rc = live?.receipt;
      const zone = live?.meter.segments?.length ? (live.meter.segments[live.meter.segments.length - 1].zone === 'country' ? L('shahar tashqarisi', 'за городом') : L('shahar ichida', 'по городу')) : L('shahar ichida', 'по городу');
      const total = rc?.total ?? (o.continuesOrderId != null ? 0 : tariff.city.minCost);
      // the stop running now: its own clock and what it has added so far
      const stopNowS = stopSince != null ? Math.max(0, (now - stopSince) / 1000) : 0;
      const stopNowSum = (stopNowS / 60) * (tariff.stopPriceMin ?? 0);
      const good = live?.accuracy != null && live.accuracy <= 30;
      const finish = <Slide key="finish" title={`${L('Safarni tugatish', 'Завершить поездку')} · ${money(rc?.total)}`} color={RED} busy={busy === 'finish'} onDone={() => finishTrip(o)} />;
      const meterBox = (
        <View style={{ backgroundColor: stopOn ? AMBER : SOFT, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center', borderWidth: stopOn ? 2 : 0, borderColor: AMBER_LINE }}>
          {stopOn ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Animated.View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: RED, opacity: pulse }} />
              <Text style={{ color: AMBER_INK, fontFamily: H, fontSize: 15 }}>{`${L('TO‘XTASH', 'ОСТАНОВКА')} ${clock(stopNowS)}`}</Text>
              <Text style={{ color: AMBER_INK, fontFamily: B7, fontSize: 14 }}>{`+ ${money(stopNowSum)} ${SUM}`}</Text>
            </View>
          ) : (
            <Text numberOfLines={1} style={{ color: MUTE, fontFamily: B7, fontSize: 12.5 }}>{`${L('Tarif', 'Тариф')} «${tariff.name}» · ${zone}`}</Text>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text style={{ color: stopOn ? AMBER_INK : G, fontFamily: H, fontSize: 42, lineHeight: 52 }}>{money(total)}</Text>
            <Text style={{ color: stopOn ? AMBER_INK : G, fontFamily: B7, fontSize: 18 }}>{SUM}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Text style={{ color: stopOn ? AMBER_INK : INK, fontFamily: B7, fontSize: 14.5 }}>{`${km2(live?.meter.totalKm)} ${KM}`}</Text>
            <Text style={{ color: stopOn ? AMBER_INK : INK, fontFamily: B7, fontSize: 14.5 }}>{hms(live?.seconds ?? 0)}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: good ? G : RED }} />
              <Text style={{ color: stopOn ? AMBER_INK : MUTE, fontFamily: B6, fontSize: 13 }}>{live?.accuracy != null ? `GPS ${Math.round(live.accuracy)} ${ru ? 'м' : 'm'}` : 'GPS …'}</Text>
            </View>
          </View>
        </View>
      );
      const stopBtn = (
        <Pressable onPress={pressStop} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 56, borderRadius: 18, backgroundColor: stopOn ? AMBER_INK : AMBER_BG, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ color: stopOn ? AMBER : AMBER_INK, fontFamily: B7, fontSize: 17 }}>{stopOn ? L('Yo‘lda davom etish', 'Продолжить поездку') : L('To‘xtash', 'Остановка')}</Text>
          {stopOn && <Text style={{ color: '#E8D9A0', fontFamily: B5, fontSize: 12 }}>{L('mashina yursa, to‘xtash o‘zi tugaydi', 'остановка закончится сама, когда машина тронется')}</Text>}
        </Pressable>
      );
      orderView = mapView(
        <BottomSheet
          key={o.id}
          step={stopOn ? 'stop' : 'trip'}
          onHeight={setSheetH}
          maxBody={Math.min(130, Math.round(win.height * 0.14))}
          head={
            <>
              <Steps names={steps} at={1} />
              {meterBox}
              {(!stopOn || !!o.destination || !street) && (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {!stopOn && <Tile icon="clock" title={L('To‘xtash', 'Остановка')} hot onPress={pressStop} />}
                  {!!o.destination && <Tile icon="nav" title={L('Navigator', 'Навигатор')} onPress={() => openNav(o.destination)} />}
                  {!street && <Tile icon="phone" title={L('Qo‘ng‘iroq', 'Позвонить')} onPress={() => call(o)} />}
                </View>
              )}
            </>
          }
          foot={
            <>
              {err}
              {stopOn && stopBtn}
              {finish}
            </>
          }
        >
          {live != null && live.accuracy == null && <Small color={RED}>{L('GPS signali kutilmoqda: masofa hali hisoblanmayapti', 'Ждём сигнал GPS: расстояние пока не считается')}</Small>}
          {o.destination && <Place icon="pin" color={RED} label={L('OLIB BORISH', 'ВЕЗТИ')} title={o.destination.text} right={minutes} rightSub={far} />}
          {rc && (
            <View style={{ backgroundColor: BG, borderRadius: 16, padding: 14, gap: 8 }}>
              {row(L('O‘tirish', 'Посадка'), rc.boarding)}
              {row(L('Masofa', 'Расстояние'), rc.distance)}
              {(live?.meter.countryKm ?? 0) > 0 ? <Small>{`${L('shahar ichida', 'по городу')} ${km2(live?.meter.cityKm)} ${KM} · ${L('shahar tashqarisida', 'за городом')} ${km2(live?.meter.countryKm)} ${KM}`}</Small> : null}
              {row(L('Kutish', 'Ожидание'), rc.waiting)}
              {row(`${L('To‘xtashlar', 'Остановки')} ${clock(live?.stopS ?? 0)}`, rc.stops)}
              {row(L('Turish', 'Простой'), rc.idle)}
              {rc.surcharges.map((x, i) => <View key={i}>{row(x.name, x.amount)}</View>)}
              <Small>{L('Yakun 100 so‘mgacha yuqoriga yaxlitlanadi. Yakuniy summani server hisoblaydi.', 'Итог округляется до 100 сум вверх. Окончательную сумму считает сервер.')}</Small>
            </View>
          )}
        </BottomSheet>,
        navModal(
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Small>{stopOn ? `${L('TO‘XTASH', 'ОСТАНОВКА')} ${clock(stopNowS)} · + ${money(stopNowSum)} ${SUM}` : `${zone} · ${km2(live?.meter.totalKm)} ${KM} · ${hms(live?.seconds ?? 0)}`}</Small>
                <Text style={{ color: INK, fontFamily: H, fontSize: 28, lineHeight: 34 }}>{`${money(total)} ${SUM}`}</Text>
              </View>
              <Pressable onPress={pressStop} accessibilityRole="button" style={({ pressed }) => ({ paddingHorizontal: 16, height: 52, borderRadius: 16, backgroundColor: stopOn ? AMBER_INK : AMBER, justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
                <Text style={{ color: stopOn ? AMBER : AMBER_INK, fontFamily: B7, fontSize: 14 }}>{stopOn ? L('Davom etish', 'Продолжить') : L('To‘xtash', 'Остановка')}</Text>
              </Pressable>
            </View>
            {finish}
          </>,
        ),
      );
    }
  }

  // ---- free: the map with the line switch, the free orders ("Efir"), the driver's orders and day, the profile ----
  const low = me.balance < (me.minBalance ?? -5000);
  const KIND: Record<string, string> = {
    commission: L('Komissiya', 'Комиссия'), topup: L('To‘ldirish', 'Пополнение'), payout: L('To‘lov', 'Выплата'), fine: L('Jarima', 'Штраф'), bonus: L('Mukofot', 'Премия'),
    tax: L('Soliq', 'Налог'), card_income: L('Karta to‘lovi', 'Оплата картой'), manual: L('Tuzatish', 'Правка'),
  };
  // the server of the taxi gives no second order while one is in hand
  const air = me.online && !o ? me.air : [];
  // a list that could not be read is shown as empty with the reason above it, not as a wheel that never stops
  const openLedger = () => taxiDriver.ledger(me.id).then(setLedger).catch((e) => { say(e); setLedger([]); });
  const pickTab = (k: Tab) => {
    setTab(k);
    if (k === 'orders') openLedger();
  };
  const tabs: TabItem<Tab>[] = [
    { key: 'map', icon: 'map', title: L('Xarita', 'Карта') },
    { key: 'air', icon: 'list', title: L('Efir', 'Эфир'), badge: air.length },
    { key: 'orders', icon: 'doc', title: L('Buyurtmalar', 'Заказы') },
    { key: 'profile', icon: 'user', title: L('Profil', 'Профиль') },
  ];
  const todayStrip = (
    <TodayStrip label={L('BUGUN · SAFARLAR SUMMASI', 'СЕГОДНЯ · СУММА ПОЕЗДОК')} total={money(me.today?.total ?? 0)} unit={SUM} lines={[`${L('Buyurtmalar', 'Заказов')}: ${me.today?.orders ?? 0}`, `${L('Balans', 'Баланс')}: ${money(me.balance)}`]} />
  );
  const todayWhite = (
    <TodayStrip white label={L('BUGUN · SAFARLAR SUMMASI', 'СЕГОДНЯ · СУММА ПОЕЗДОК')} total={money(me.today?.total ?? 0)} unit={SUM} lines={[`${L('Buyurtmalar', 'Заказов')}: ${me.today?.orders ?? 0}`, `${L('Balans', 'Баланс')}: ${money(me.balance)}`]} />
  );
  const lowBox = low ? (
    <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 12, borderWidth: 2, borderColor: RED }}>
      <Text style={{ color: RED, fontFamily: B7, fontSize: 14 }}>{`${L('Balans past', 'Баланс ниже')} ${money(me.minBalance ?? -5000)}: ${L('buyurtmalar kelmaydi. Hisobni operator orqali to‘ldiring.', 'заказы не приходят. Пополните счёт у оператора.')}`}</Text>
    </View>
  ) : null;
  const pageTitle = (text: string, right?: React.ReactNode) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: INK, fontFamily: H, fontSize: 24 }}>{text}</Text>
      {right}
    </View>
  );
  const page = (children: React.ReactNode) => (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12, flexGrow: 1 }}>{children}</ScrollView>
  );
  const section = (text: string) => <Text style={{ color: MUTE, fontFamily: B7, fontSize: 12, letterSpacing: 0.4, marginTop: 4 }}>{text}</Text>;

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      {noHead}
      {tab === 'map' && orderView}
      {tab === 'map' && !orderView && (
        <View style={{ flex: 1 }}>
          <WebMap style={{ flex: 1, borderRadius: 0 }} state={{ markers: here ? [{ id: 'me', lat: here.lat, lng: here.lon, kind: 'pro', label: 'car' }] : [], center: BOKA_CENTER, zoom: 14, top: insets.top + 76, bottom: sheetH }} />
          <View style={{ position: 'absolute', left: 14, right: 14, top: insets.top + 12, gap: 8 }}>
            <LineBar online={me.online} status={me.online ? L('Liniyada', 'На линии') : L('Liniyada emas', 'Не на линии')} title={me.online ? L('Liniyadan chiqish', 'Уйти с линии') : L('Liniyaga chiqish', 'Выйти на линию')} busy={busy === 'online'} onPress={goOnline} />
            {lowBox}
            {error ? <View style={{ backgroundColor: '#fff', borderRadius: 14, padding: 10 }}>{err}</View> : null}
          </View>
          <BottomSheet step={me.online ? 'on' : 'off'} onHeight={setSheetH} head={<Text style={{ color: INK, fontFamily: B7, fontSize: 21 }}>{me.online ? L('Yaqin atrofdan buyurtma qidirilmoqda…', 'Ищем заказы рядом…') : L('Siz liniyada emassiz', 'Вы не на линии')}</Text>}>
            <Text style={{ color: MUTE, fontFamily: B5, fontSize: 14.5, marginTop: -6 }}>
              {me.online ? L('Buyurtma kelganda telefon jiringlaydi, ilova yopiq bo‘lsa ham.', 'Когда придёт заказ, телефон зазвонит, даже если приложение свёрнуто.') : L('Buyurtma olish uchun yuqoridagi «Liniyaga chiqish» tugmasini bosing.', 'Чтобы получать заказы, нажмите «Выйти на линию» наверху.')}
            </Text>
            {todayStrip}
            {me.online && me.canContinue && (
              <View style={{ gap: 8, borderWidth: 2, borderColor: G, borderRadius: 16, padding: 12 }}>
                <Text style={{ color: INK, fontFamily: B7, fontSize: 15 }}>{`${L('Buyurtma', 'Заказ')} ${me.canContinue.id} ${L('yopildi', 'закрыт')} ${hm(me.canContinue.finishedAt)} · ${money(me.canContinue.total)} ${SUM}`}</Text>
                <Small>{L('Adashib yopdingizmi va mijoz yana ketyaptimi? Davom ettiring: o‘tirish haqi ikkinchi marta olinmaydi.', 'Закрыли по ошибке, а клиент едет дальше? Продолжите: посадка второй раз не берётся.')}</Small>
                <Btn title={L('Safarni davom ettirish', 'Продолжить поездку')} busy={busy === 'street'} onPress={() => streetTrip(me.canContinue!.id)} />
              </View>
            )}
            {me.online && <Btn title={L('Yo‘ldan mijoz oldim · taksometr', 'Клиент с улицы · таксометр')} bg="#fff" fg={G} border={G} busy={busy === 'street'} onPress={() => Alert.alert(L('Yo‘ldan mijoz', 'Клиент с улицы'), L('Taksometr hozir boshlanadi, tarif bo‘yicha hisoblanadi.', 'Таксометр начнёт считать сейчас, по вашему тарифу.'), [{ text: L('Yo‘q', 'Нет'), style: 'cancel' }, { text: L('Boshlash', 'Начать'), onPress: () => streetTrip() }])} />}
          </BottomSheet>
        </View>
      )}

      {tab === 'air' &&
        page(
          <>
            {pageTitle(L('Efir', 'Эфир'), air.length ? <View style={{ backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 }}><Text style={{ color: INK, fontFamily: B7, fontSize: 13.5 }}>{`${L('Buyurtmalar', 'Заказов')}: ${air.length}`}</Text></View> : undefined)}
            <Text style={{ color: MUTE, fontFamily: B5, fontSize: 15, marginTop: -6 }}>{L('Bo‘sh buyurtmalar. Kim birinchi bossa, o‘sha oladi.', 'Свободные заказы. Кто первый нажал, тот взял.')}</Text>
            {err}
            {lowBox}
            {!me.online && <Empty icon="power" title={L('Siz liniyada emassiz', 'Вы не на линии')} text={L('Bo‘sh buyurtmalarni ko‘rish uchun liniyaga chiqing.', 'Чтобы видеть свободные заказы, выйдите на линию.')} button={L('Liniyaga chiqish', 'Выйти на линию')} busy={busy === 'online'} onPress={goOnline} />}
            {!!o && <Empty icon="car" title={L('Siz buyurtmadasiz', 'Вы на заказе')} text={L('Bo‘sh buyurtmalar bu safar tugagach ochiladi.', 'Свободные заказы откроются, когда закончите эту поездку.')} button={L('Buyurtmaga qaytish', 'Вернуться к заказу')} onPress={() => setTab('map')} />}
            {me.online && !o && !air.length && <Empty icon="list" title={L('Bo‘sh buyurtma yo‘q', 'Свободных заказов нет')} text={L('Ro‘yxat o‘zi yangilanadi. Yangi buyurtma kelganda telefon jiringlaydi.', 'Список обновляется сам. Когда придёт новый заказ, телефон зазвонит.')} />}
            {air.map((a) => {
              // minutes of the way: by the straight distance at a town speed of 30 km/h (the server gives metres, not minutes)
              const min = a.distanceM == null ? null : Math.max(1, Math.round((a.distanceM * 1.3) / 500));
              const net = a.estimate == null ? null : a.estimate - Math.round((a.estimate * me.commissionPercent) / 100) - me.commissionFixed;
              return (
                <FeedCard
                  key={a.id}
                  price={a.estimate == null ? '—' : money(a.estimate)}
                  unit={SUM}
                  eta={min == null ? null : `≈ ${min} ${L('daq', 'мин')}`}
                  note={net == null ? null : `${L('sizga', 'вам')} ≈ ${money(net)}`}
                  title={`${a.pickup}${a.destination ? ` → ${a.destination}` : ''}`}
                  sub={a.distanceM == null ? null : `${L('Yo‘lovchi sizdan', 'Пассажир от вас в')} ${km(a.distanceM, KM)}`}
                  button={L('Olish', 'Взять')}
                  busy={busy === `take${a.id}`}
                  onPress={() => act(`take${a.id}`, () => taxiDriver.accept(a.id))}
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
            {o ? (
              <Pressable accessibilityRole="button" onPress={() => setTab('map')} style={({ pressed }) => ({ backgroundColor: '#fff', borderRadius: 20, padding: 16, gap: 8, borderWidth: 1.5, borderColor: G, opacity: pressed ? 0.85 : 1 })}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ color: MUTE, fontFamily: B6, fontSize: 14 }}>{`${L('Buyurtma', 'Заказ')} ${o.id}`}</Text>
                  <View style={{ backgroundColor: G, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}><Text style={{ color: '#fff', fontFamily: B7, fontSize: 13 }}>{o.state === 'in_trip' ? L('Yo‘lda', 'В пути') : o.state === 'arrived' ? L('Kutish', 'Ждёте клиента') : L('Mijozga', 'Едете к клиенту')}</Text></View>
                </View>
                <Text style={{ color: INK, fontFamily: B7, fontSize: 17 }}>{[o.pickup.text, o.destination?.text].filter(Boolean).join(' → ')}</Text>
                <View style={{ height: 46, borderRadius: 14, backgroundColor: G, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontFamily: B7, fontSize: 16 }}>{L('Ochish', 'Открыть')}</Text></View>
              </Pressable>
            ) : <Box><Text style={{ color: MUTE, fontFamily: B6, fontSize: 15 }}>{me.online ? L('Hozir buyurtma yo‘q. Kelishi bilan shu yerda va xaritada ko‘rinadi.', 'Сейчас заказа нет. Как только придёт, он появится здесь и на карте.') : L('Siz liniyada emassiz.', 'Вы не на линии.')}</Text></Box>}
            {todayWhite}
            {me.canContinue && (
              <Box style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: INK, fontFamily: B7, fontSize: 15 }}>{`${L('Oxirgi buyurtma', 'Последний заказ')} ${me.canContinue.id}`}</Text>
                  <Small>{`${L('yopildi', 'закрыт')} ${hm(me.canContinue.finishedAt)}`}</Small>
                </View>
                <Text style={{ color: G, fontFamily: B7, fontSize: 16 }}>{`${money(me.canContinue.total)} ${SUM}`}</Text>
              </Box>
            )}
            {section(L('BALANS AMALLARI', 'ОПЕРАЦИИ ПО БАЛАНСУ'))}
            <Box style={{ gap: 6 }}>
              {!ledger ? <ActivityIndicator color={G} /> : null}
              {ledger?.slice(0, 25).map((x, i) => (
                <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: LINE, paddingTop: i ? 6 : 0 }}>
                  <View style={{ flex: 1 }}><Text style={{ color: INK, fontFamily: B6, fontSize: 14 }}>{`${KIND[x.kind] ?? x.kind}${x.orderId ? ` · ${L('buyurtma', 'заказ')} ${x.orderId}` : ''}`}</Text><Small>{`${new Date(x.at).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })} ${hm(x.at)}${x.note ? ` · ${x.note}` : ''}`}</Small></View>
                  <Text style={{ color: x.amount < 0 ? RED : G, fontFamily: B7, fontSize: 15 }}>{`${x.amount > 0 ? '+' : ''}${money(x.amount)}`}</Text>
                </View>
              ))}
              {ledger && !ledger.length ? <Small>{L('Hali amallar yo‘q', 'Операций пока нет')}</Small> : null}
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
                <Text style={{ color: '#fff', fontFamily: B7, fontSize: 20 }}>{me.name.split(/\s+/).map((p) => p[0] ?? '').join('').slice(0, 2).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: INK, fontFamily: B7, fontSize: 19 }}>{me.name}</Text>
                <Small>{[L('Haydovchi', 'Водитель'), me.car, me.callsign].filter(Boolean).join(' · ')}</Small>
              </View>
            </Box>
            <Box style={{ gap: 10 }}>
              <Text style={{ color: MUTE, fontFamily: B7, fontSize: 12, letterSpacing: 0.4 }}>{L('BUGUN · SAFARLAR SUMMASI', 'СЕГОДНЯ · СУММА ПОЕЗДОК')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: -6 }}>
                <Text style={{ color: G, fontFamily: H, fontSize: 30 }}>{money(me.today?.total ?? 0)}</Text>
                <Text style={{ color: G, fontFamily: B7, fontSize: 16 }}>{SUM}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1, backgroundColor: BG, borderRadius: 14, padding: 12 }}><Small>{L('Buyurtmalar', 'Заказов')}</Small><Text style={{ color: INK, fontFamily: B7, fontSize: 19 }}>{me.today?.orders ?? 0}</Text></View>
                <View style={{ flex: 1, backgroundColor: BG, borderRadius: 14, padding: 12 }}><Small>{L('Balans', 'Баланс')}</Small><Text style={{ color: low ? RED : INK, fontFamily: B7, fontSize: 19 }}>{money(me.balance)}</Text></View>
              </View>
              <Small>{L('Mijozlar to‘lagan summa, xizmat komissiyasi ayirilmagan.', 'Сколько заплатили клиенты, до комиссии службы.')}</Small>
              <Small>{`${L('Tarif', 'Тариф')} «${tariff.name}» · ${L('xizmat komissiyasi', 'комиссия службы')} ${me.commissionPercent}%${me.commissionFixed ? ` + ${money(me.commissionFixed)}` : ''}`}</Small>
            </Box>
            {lowBox}
            <Box style={{ paddingVertical: 4 }}>
              <View>
                <Row first title={L('Navigator', 'Навигатор')} value={(() => { const a = NAV_APPS.find((x) => x.id === navApp)!; return ru ? a.ru : a.uz; })()} onPress={() => { if (!navPick) installedNavApps().then(setNavHave).catch(() => undefined); setNavPick((v) => !v); }} />
              </View>
              {navPick &&
                NAV_APPS.map((a) => {
                  const missing = navHave != null && a.id !== 'tarvuz' && a.id !== 'ask' && !navHave.includes(a.id);
                  return (
                    <Pressable key={a.id} onPress={() => { setNavAppState(a.id); setNavApp(a.id).catch(() => undefined); }} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: LINE }}>
                      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: navApp === a.id ? G : '#C9D3CD', alignItems: 'center', justifyContent: 'center' }}>{navApp === a.id ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: G }} /> : null}</View>
                      <Text style={{ flex: 1, color: missing ? MUTE : INK, fontFamily: B6, fontSize: 15 }}>{ru ? a.ru : a.uz}</Text>
                      {missing ? <Small>{L('o‘rnatilmagan', 'не установлен')}</Small> : null}
                    </Pressable>
                  );
                })}
              {navPick && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: LINE, paddingVertical: 10 }}>
                  <Text style={{ flex: 1, color: INK, fontFamily: B6, fontSize: 14 }}>{L('Buyurtma qabul qilinganda va safar boshlanganda o‘zi ochilsin', 'Открывать самому, когда заказ принят и когда поездка началась')}</Text>
                  <Switch value={navAuto} onValueChange={(v) => { setNavAutoState(v); setNavAuto(v).catch(() => undefined); }} trackColor={{ true: G, false: '#C9D3CD' }} thumbColor="#fff" />
                </View>
              )}
              {navPick && (navApp === 'yandexnavi' || navApp === 'yandexmaps') && (
                <View style={{ paddingBottom: 10 }}><Small>{L('Yandex boshqa ilovalardan kuniga 5 martagacha ochiladi (xizmatning Yandex kaliti bo‘lmaguncha), keyin yo‘nalish brauzerda ochiladi.', 'Яндекс открывается из других программ до 5 раз в сутки, пока у службы нет своего ключа Яндекса; потом маршрут откроется в браузере.')}</Small></View>
              )}
              <Row title={L('Ish rejimi', 'Режим работы')} value={courierToken() ? L('Kuryerlikka o‘tish', 'Перейти в доставку') : L('Kuryer sifatida kirish', 'Войти и как курьер')} onPress={() => (courierToken() ? router.replace('/pro/courier') : router.replace({ pathname: '/pro/enter', params: { add: '1' } }))} />
              <Row title={L('Til', 'Язык')} value={ru ? 'Русский' : 'O‘zbekcha'} onPress={() => setLocale(ru ? 'uz' : 'ru')} />
            </Box>
            <Pressable
              // the server would take him off the line in the middle of a trip
              onPress={() => o ? Alert.alert(L('Buyurtma bor', 'У вас заказ'), L('Avval buyurtmani tugating, keyin chiqish mumkin.', 'Сначала закончите заказ, потом можно выйти.')) : Alert.alert(L('Chiqish', 'Выйти'), '', [{ text: L('Yo‘q', 'Нет'), style: 'cancel' }, { text: L('Ha', 'Да'), onPress: async () => { if (me.online) await taxiDriver.online(me.id, false).catch(() => undefined); await stopOnline(); await driverLogout(); setMe(null); setSigned(false); } }])}
              style={({ pressed }) => ({ height: 52, borderRadius: 16, borderWidth: 1.5, borderColor: '#D5DDD8', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
            >
              <Text style={{ color: RED, fontFamily: B7, fontSize: 16 }}>{L('Akkauntdan chiqish', 'Выйти из аккаунта')}</Text>
            </Pressable>
            <Text style={{ color: MUTE, fontFamily: B5, fontSize: 11, textAlign: 'center', marginTop: 'auto' }}>{`Tarvuz Pro ${PRO_BUILD}`}</Text>
          </>,
        )}
      <TabBar tabs={tabs} value={tab} onChange={pickTab} inset={insets.bottom} />
    </View>
  );
}
