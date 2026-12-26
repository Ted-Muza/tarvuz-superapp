import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import { ComponentType, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { TAXI_CORE_URL } from '@/config';
import { NavRoute, taxiDriver } from '@/taxiDriver';
import { NavPoint, openExternalNav } from './extnav';

// react-native-webview's class typings do not line up with the React 19 types yet
const Web = WebView as unknown as ComponentType<any>;
const G = '#0F4D2E', INK = '#14211A', MUTE = '#4D5E55', BG = '#EEF2EF', RED = '#D62839';
const B7 = 'Manrope_700Bold', B5 = 'Manrope_500Medium';

type Pos = { lat: number; lon: number; heading: number; speed: number; acc: number };
type Voice = 'ru' | 'uz' | 'none';
/** Who answers with the way by road. */
type RouteFn = (from: { lat: number; lon: number }, to: { lat: number; lon: number }, lang: 'ru' | 'uz') => Promise<NavRoute>;

/**
 * The navigator built into Tarvuz Pro: the whole screen is our own map that turns with the car, with the next manoeuvre on
 * top, the rest of the way at the bottom and spoken prompts. The map page itself lives on our taxi server (/nav/), so it can
 * be improved without a new build of the app; this component feeds it the car's position once a second and the route from
 * our own route server, speaks what the page asks to say, and asks for a new route when the driver leaves the old one.
 * `children` is the order panel under the map (the step slider, the fare, the stop): the driver never has to leave the map.
 * `route` is who answers with the way: the taxi driver's own session by default; a courier of Tarvuz Go passes his
 * (kuryer/route.ts), because he is signed in to another server.
 */
export default function Navigator({ target, ru, onClose, children, route }: { target: NavPoint; ru: boolean; onClose: () => void; children?: ReactNode; route?: RouteFn }) {
  const insets = useSafeAreaInsets();
  const web = useRef<{ injectJavaScript: (js: string) => void; reload: () => void } | null>(null);
  const ready = useRef(false);
  const pos = useRef<Pos | null>(null);
  const hasRoute = useRef(false);
  const asking = useRef(false);
  const askedAt = useRef(0);
  const [voice, setVoice] = useState<Voice | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const tLat = target.lat, tLon = target.lon, tText = target.text;
  const lang = ru ? 'ru' : 'uz';
  const routeFn = useRef<RouteFn>(route ?? taxiDriver.route);
  routeFn.current = route ?? taxiDriver.route;

  // Which voice the phone has: Uzbek for the Uzbek interface when it is installed, otherwise Russian, otherwise silence.
  useEffect(() => {
    let gone = false;
    (async () => {
      let v: Voice = 'ru';
      try {
        const voices = await Promise.race([Speech.getAvailableVoicesAsync(), new Promise<Speech.Voice[]>((r) => setTimeout(() => r([]), 1500))]);
        const has = (p: string) => voices.some((x) => String(x.language ?? '').toLowerCase().startsWith(p));
        if (voices.length) v = !ru && has('uz') ? 'uz' : has('ru') ? 'ru' : 'none';
      } catch {
        /* the list is unknown: Russian is on nearly every phone */
      }
      if (!gone) setVoice(v);
    })();
    return () => {
      gone = true;
    };
  }, [ru]);

  const run = useCallback((code: string) => web.current?.injectJavaScript(`try{${code}}catch(e){};true;`), []);

  const askRoute = useCallback(
    async (why?: 'silent') => {
      const p = pos.current;
      if (!p || tLat == null || tLon == null || asking.current || Date.now() - askedAt.current < 5000) return;
      asking.current = true;
      askedAt.current = Date.now();
      try {
        const r = await routeFn.current({ lat: p.lat, lon: p.lon }, { lat: tLat, lon: tLon }, lang);
        hasRoute.current = true;
        run(`window.nav.route(${JSON.stringify(r)}${why ? `,'${why}'` : ''})`);
      } catch {
        /* no network right now: the next position asks again */
      } finally {
        asking.current = false;
      }
    },
    [tLat, tLon, lang, run],
  );

  // A new destination (the trip began: now to where the client goes): the old route is dropped and a new one is asked.
  useEffect(() => {
    hasRoute.current = false;
    askedAt.current = 0;
    if (!ready.current) return;
    run(`window.nav.target(${JSON.stringify({ lat: tLat, lon: tLon, text: tText })});window.nav.route(null)`);
    askRoute();
  }, [tLat, tLon, tText, run, askRoute]);

  // The car's position once a second, with the course and the speed the receiver reports.
  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    let gone = false;
    (async () => {
      const p = await Location.requestForegroundPermissionsAsync().catch(() => null);
      if (!p?.granted || gone) return;
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 }, (l) => {
        const c = l.coords;
        const next: Pos = { lat: c.latitude, lon: c.longitude, heading: typeof c.heading === 'number' && c.heading >= 0 ? c.heading : -1, speed: typeof c.speed === 'number' && c.speed >= 0 ? c.speed : -1, acc: c.accuracy ?? 0 };
        pos.current = next;
        if (!ready.current) return;
        run(`window.nav.pos(${JSON.stringify(next)})`);
        if (!hasRoute.current) askRoute();
      });
      if (gone) sub.remove();
    })();
    return () => {
      gone = true;
      sub?.remove();
      Speech.stop().catch(() => undefined);
    };
  }, [run, askRoute]);

  const onMessage = (e: { nativeEvent: { data: string } }) => {
    let m: { type?: string; text?: unknown; lang?: unknown };
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.type === 'ready') {
      ready.current = true;
      run(`window.nav.target(${JSON.stringify({ lat: tLat, lon: tLon, text: tText })})`);
      if (pos.current) run(`window.nav.pos(${JSON.stringify(pos.current)})`);
      askedAt.current = 0;
      askRoute();
    } else if (m.type === 'say' && typeof m.text === 'string' && m.text.length <= 200) {
      Speech.speak(m.text, { language: m.lang === 'uz' ? 'uz-UZ' : 'ru-RU', rate: 1.0 });
    } else if (m.type === 'reroute') {
      askedAt.current = 0;
      askRoute();
    } else if (m.type === 'arrive') Vibration.vibrate(200);
    else if (m.type === 'external') openExternalNav('ask', target, pos.current);
    else if (m.type === 'close') onClose();
  };

  const uri = useMemo(() => `${TAXI_CORE_URL}/nav/?lang=${lang}&voice=${voice ?? 'ru'}`, [lang, voice]);
  const retry = () => {
    ready.current = false;
    hasRoute.current = false;
    setFailed(false);
    setAttempt((n) => n + 1);
  };
  const btn = (title: string, onPress: () => void, primary = false) => (
    <Pressable onPress={onPress} style={({ pressed }) => ({ minHeight: 52, borderRadius: 14, backgroundColor: primary ? G : '#fff', borderWidth: primary ? 0 : 1, borderColor: '#C9D3CD', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, opacity: pressed ? 0.8 : 1 })}>
      <Text style={{ color: primary ? '#fff' : INK, fontFamily: B7, fontSize: 15 }}>{title}</Text>
    </Pressable>
  );

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: BG }}>
        <View style={{ flex: 1 }}>
          {voice == null ? (
            <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={G} /></View>
          ) : failed ? (
            <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12 }}>
              <Text style={{ color: INK, fontFamily: B7, fontSize: 18, textAlign: 'center' }}>{ru ? 'Навигатор не открылся' : 'Navigator ochilmadi'}</Text>
              <Text style={{ color: MUTE, fontFamily: B5, fontSize: 14, textAlign: 'center' }}>{ru ? 'Проверьте интернет и попробуйте ещё раз, или откройте маршрут в другом навигаторе.' : 'Internetni tekshirib, qayta urinib ko‘ring yoki yo‘nalishni boshqa navigatorda oching.'}</Text>
              {btn(ru ? 'Повторить' : 'Qayta urinish', retry, true)}
              {btn(ru ? 'Другой навигатор' : 'Boshqa navigator', () => openExternalNav('ask', target, pos.current))}
              <Pressable onPress={onClose} style={{ alignItems: 'center', padding: 12 }}><Text style={{ color: RED, fontFamily: B7, fontSize: 15 }}>{ru ? 'Закрыть' : 'Yopish'}</Text></Pressable>
            </View>
          ) : (
            <Web
              key={attempt}
              ref={web}
              source={{ uri }}
              originWhitelist={[TAXI_CORE_URL]}
              javaScriptEnabled
              domStorageEnabled
              cacheEnabled
              geolocationEnabled={false}
              androidLayerType="hardware"
              overScrollMode="never"
              setSupportMultipleWindows={false}
              textZoom={100}
              style={{ flex: 1, backgroundColor: '#dfe5e0' }}
              onMessage={onMessage}
              onError={() => setFailed(true)}
              onHttpError={(e: { nativeEvent: { statusCode: number; url?: string } }) => { if (e.nativeEvent.statusCode >= 400 && String(e.nativeEvent.url ?? '').includes('/nav/')) setFailed(true); }}
              onRenderProcessGone={retry}
            />
          )}
        </View>
        {children ? <View style={{ backgroundColor: BG, paddingHorizontal: 12, paddingTop: 10, paddingBottom: Math.max(12, insets.bottom + 6), gap: 10 }}>{children}</View> : null}
      </View>
    </Modal>
  );
}
