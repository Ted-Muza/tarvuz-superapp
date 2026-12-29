import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, PanResponder, Pressable, ScrollView, Switch, Text, useWindowDimensions, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useFocusEffect } from 'expo-router';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useL } from '@/l';
import { AMBER_BG, B5, B6, B7, BG, G, GD, H, INK, LINE, MUTE, RED, SOFT } from '@/pro-look';

/**
 * The parts of the agreed Tarvuz Pro mockups (December 2026) shared by the driver's and the courier's sections: the bottom
 * menu (map, free orders, my orders, profile), the plate with the line switch above the map, the "skip" pill, the accept
 * button that counts down, and the card of a free order.
 */
export const RED_DARK = '#B01F2E', RED_SOFT = '#FBE4E6', RED_LINE = '#E8B7BC', CASH_INK = '#4A3800';

export type IconName = 'map' | 'list' | 'doc' | 'user' | 'power' | 'close' | 'clock' | 'wallet' | 'check' | 'chev' | 'pin' | 'eye' | 'lock' | 'car' | 'bag' | 'nav' | 'phone' | 'chat' | 'help' | 'back' | 'swap' | 'star' | 'globe' | 'cash' | 'card' | 'box' | 'truck' | 'wrench' | 'cam' | 'bell' | 'exit' | 'plus' | 'send';
const PATHS: Record<IconName, string> = {
  map: 'M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4Zm0 0v13.5m6-11v13.5',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  doc: 'M8 4h8a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2Zm1 5h6m-6 4h6m-6 4h3',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.5 8.5a7.5 7.5 0 0 1 15 0',
  power: 'M12 3v8m5.7-5.2a8 8 0 1 1-11.4 0',
  close: 'M6 6l12 12M18 6 6 18',
  clock: 'M12 7.5V12l3 2',
  wallet: 'M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5Zm12 6h.01',
  check: 'M5 12.5 10 17.5 19 7',
  chev: 'M9 6l6 6-6 6',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Zm9.5 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  lock: 'M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v6.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5V12a1.5 1.5 0 0 1 1.5-1.5Z',
  car: 'M5.5 17v2m13-2v2M4 17h16v-4.5l-2-5.5H6l-2 5.5V17Zm0-4.5h16M7.5 14.75h.01m9 0h.01',
  bag: 'M6 8.5h12l1 11.5H5L6 8.5Zm3 0V7a3 3 0 0 1 6 0v1.5',
  nav: 'M12 3.5 19 20l-7-4-7 4 7-16.5Z',
  phone: 'M6.5 3.5h3L11 8 9 9.5a12 12 0 0 0 5.5 5.5l1.5-2 4.5 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2Z',
  chat: 'M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4.5 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  help: 'M4.5 13.5V12a7.5 7.5 0 0 1 15 0v1.5M6 12.5h1.5V18H6a1.5 1.5 0 0 1-1.5-1.5V14A1.5 1.5 0 0 1 6 12.5Zm12 0h-1.5V18H18a1.5 1.5 0 0 0 1.5-1.5V14a1.5 1.5 0 0 0-1.5-1.5Z',
  back: 'M19 12H5m6-6-6 6 6 6',
  star: 'm12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8L12 3.8Z',
  globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM3.8 12h16.4M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.3-3.5-8.5S9.600 5.900 12 3.500Z',
  cash: 'M4.500 6.500h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1ZM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM6.500 12h.01m11 0h.01',
  card: 'M4.500 5.500h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1ZM3.500 10h17M7 15h3',
  box: 'M4 8.500 12 4l8 4.500v7L12 20l-8-4.500v-7Zm0 0 8 4.500m0 0 8-4.500M12 13v7',
  truck: 'M3 6.500h10.500v10H3v-10Zm10.500 3.500H17l3.500 3.500v3h-7V10ZM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  wrench: 'M14.500 6.500a4 4 0 0 1 5-1L17 8l1 2 2 .5 1-1.500a4 4 0 0 1-5.500 4.500L9 20a2.100 2.100 0 0 1-3-3l6.500-6.500a4 4 0 0 1 2-4Z',
  cam: 'M4.500 8h3L9 5.500h6L16.500 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1ZM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400Z',
  bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15l1.500-2ZM10 20.500h4',
  exit: 'M14 4.500H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h8M10 12h10m-3.500-3.500L20 12l-3.500 3.500',
  plus: 'M12 5v14M5 12h14',
  send: 'M12 19V5m-6 6 6-6 6 6',
  swap: 'M4 8h15l-3-3M20 16H5l3 3',
  pin: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
};
export function Icon({ name, size = 22, color = INK, width = 2 }: { name: IconName; size?: number; color?: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {name === 'clock' ? <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={width} /> : null}
      <Path d={PATHS[name]} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** A round white button with one sign: back, call. */
export function RoundBtn({ icon, label, onPress, color = INK }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={23} color={color} />
    </Pressable>
  );
}

export type TabItem<K extends string> = { key: K; icon: IconName; title: string; badge?: number };
/** The bottom menu. `inset` is the phone's bottom safe area. */
export function TabBar<K extends string>({ tabs, value, onChange, inset = 0 }: { tabs: TabItem<K>[]; value: K; onChange: (k: K) => void; inset?: number }) {
  return (
    <View style={{ flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: LINE, paddingBottom: inset, height: 68 + inset }}>
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Pressable key={t.key} onPress={() => onChange(t.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
            <View style={{ width: 58, height: 30, borderRadius: 15, backgroundColor: on ? SOFT : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={t.icon} size={23} color={on ? G : MUTE} width={on ? 2.2 : 2} />
              {t.badge ? (
                <View style={{ position: 'absolute', top: -5, right: 4, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: RED, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
                  <Text style={{ color: '#fff', fontFamily: B7, fontSize: 11.5 }}>{t.badge > 99 ? '99+' : t.badge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={{ color: on ? G : MUTE, fontFamily: on ? B7 : B5, fontSize: 12.5 }}>{t.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The plate above the map: the line state on the left, the switch on the right (green to go on, soft red to leave). */
export function LineBar({ online, status, title, short, onPress, busy }: { online: boolean; status: string; title: string; /** the words for a narrow phone: the hours on the line must not be cut */ short: string; onPress: () => void; busy?: boolean }) {
  const narrow = useWindowDimensions().width < 380;
  const fg = online ? RED_DARK : '#fff';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 22, padding: 6, paddingLeft: 14, shadowColor: '#14211A', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 5 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: online ? G : '#9AA8A0' }} />
      <Text numberOfLines={1} style={{ flex: 1, color: INK, fontFamily: B7, fontSize: narrow ? 14 : 15 }}>{status}</Text>
      <Pressable onPress={busy ? undefined : onPress} accessibilityRole="button" style={({ pressed }) => ({ height: 48, borderRadius: 17, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: online ? RED_SOFT : G, borderWidth: online ? 1.5 : 0, borderColor: RED_LINE, opacity: pressed ? 0.8 : 1 })}>
        {busy ? <ActivityIndicator color={fg} /> : <Icon name="power" size={20} color={fg} width={2.3} />}
        <Text style={{ color: fg, fontFamily: B7, fontSize: 15 }}>{narrow ? short : title}</Text>
      </Pressable>
    </View>
  );
}

/** "Skip": white, dark red letters, at the top in the middle — away from the accept button, so one is not pressed for the other. */
export function SkipPill({ title, onPress, busy }: { title: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable onPress={busy ? undefined : onPress} accessibilityRole="button" style={({ pressed }) => ({ alignSelf: 'center', height: 48, borderRadius: 24, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderWidth: 2, borderColor: RED_LINE, opacity: pressed ? 0.8 : 1, shadowColor: '#14211A', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 4 })}>
      {busy ? <ActivityIndicator color={RED_DARK} /> : <Icon name="close" size={20} color={RED_DARK} width={2.4} />}
      <Text style={{ color: RED_DARK, fontFamily: B7, fontSize: 16 }}>{title}</Text>
    </Pressable>
  );
}

/** The accept button: the bright part shrinks as the seconds run out, the seconds left are written on it. */
export function CountBtn({ title, left, total, onPress, busy, unit }: { title: string; left: number | null; total: number; onPress: () => void; busy?: boolean; unit: string }) {
  const part = left == null ? 1 : Math.max(0, Math.min(1, left / Math.max(1, total)));
  // the time is out: the button is dead and grey until the offer leaves the screen
  const dead = left != null && left <= 0;
  return (
    <Pressable onPress={busy || dead ? undefined : onPress} disabled={dead} accessibilityRole="button" accessibilityState={{ disabled: dead }} style={({ pressed }) => ({ height: 64, borderRadius: 20, backgroundColor: dead ? '#9AA8A0' : GD, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.round(part * 100)}%`, backgroundColor: G }} />
      {busy ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ color: '#fff', fontFamily: B7, fontSize: 19 }}>{title}</Text>
          {left != null && !dead ? (
            <View style={{ backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 2 }}>
              <Text style={{ color: '#fff', fontFamily: B7, fontSize: 16 }}>{`${left} ${unit}`}</Text>
            </View>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

/** How the order is paid: cash is amber (money to take), card / paid is calm green. */
export function PayBadge({ cash, text }: { cash: boolean; text: string }) {
  const fg = cash ? CASH_INK : G;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: cash ? AMBER_BG : SOFT, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start' }}>
      <Icon name={cash ? 'cash' : 'check'} size={17} color={fg} width={2.2} />
      <Text style={{ color: fg, fontFamily: B7, fontSize: 13 }}>{text}</Text>
    </View>
  );
}

/** Minutes of the way to the order. */
export function EtaBadge({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: SOFT, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 }}>
      <Icon name="clock" size={16} color={G} width={2.2} />
      <Text style={{ color: G, fontFamily: B7, fontSize: 14 }}>{text}</Text>
    </View>
  );
}

/** A free order in "Efir": the money, the minutes to it, the way, how it is paid, and one wide button. */
export function FeedCard({ price, unit, eta, title, sub, pay, note, button, onPress, busy, tag, net }: { tag?: { text: string; icon: IconName; hot?: boolean } | null; /** what is left to him, under the price */ net?: string | null; price: string; unit: string; eta?: string | null; title: string; sub?: string | null; pay?: ReactNode; note?: string | null; button: string; onPress: () => void; busy?: boolean }) {
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 20, padding: 16, gap: 8 }}>
      {tag ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: tag.hot ? GD : BG, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 4 }}>
          <Icon name={tag.icon} size={15} color={tag.hot ? '#fff' : G} width={2.2} />
          <Text style={{ color: tag.hot ? '#fff' : G, fontFamily: B7, fontSize: 12.5 }}>{tag.text}</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1 }}>
          <Text numberOfLines={1} style={{ color: G, fontFamily: H, fontSize: 24 }}>{price}</Text>
          <Text style={{ color: G, fontFamily: B7, fontSize: 15 }}>{unit}</Text>
        </View>
        {eta ? <EtaBadge text={eta} /> : null}
      </View>
      {net ? <Text style={{ color: INK, fontFamily: B7, fontSize: 15.5, marginTop: -4 }}>{net}</Text> : null}
      <View>
        <Text numberOfLines={2} style={{ color: INK, fontFamily: B7, fontSize: 16 }}>{title}</Text>
        {sub ? <Text style={{ color: MUTE, fontFamily: B5, fontSize: 13.5 }}>{sub}</Text> : null}
      </View>
      {pay || note ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          {pay ?? <View />}
          {note ? <Text style={{ color: MUTE, fontFamily: B6, fontSize: 13 }}>{note}</Text> : null}
        </View>
      ) : null}
      <Pressable onPress={busy ? undefined : onPress} accessibilityRole="button" style={({ pressed }) => ({ height: 50, borderRadius: 15, backgroundColor: G, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontFamily: B7, fontSize: 17 }}>{button}</Text>}
      </Pressable>
    </View>
  );
}

/**
 * The white sheet over the map. It is dragged by the thumb: down, and only its head and its button stay (the map is seen
 * whole); up, and everything is back. A tap on the grey bar does the same. `head` and `foot` are always on the screen — the
 * action of the step is never hidden — and `children` is the part that folds away; when there is more of it than fits, it
 * scrolls. `step`: when it changes the sheet opens again, so what is new is not missed. `onHeight` tells the map how much of
 * it is covered.
 */
export function BottomSheet({ children, head, foot, step, maxBody, onHeight, inset = 0 }: { children?: ReactNode; head?: ReactNode; foot?: ReactNode; step?: string | number; maxBody?: number; onHeight?: (h: number) => void; inset?: number }) {
  const L = useL();
  const win = useWindowDimensions();
  const max = maxBody ?? Math.round(win.height * 0.28);
  const [content, setContent] = useState(0);
  const [open, setOpen] = useState(true);
  /** scrolled to the last line: nothing is hidden under the button */
  const [end, setEnd] = useState(false);
  const full = Math.min(content, max);
  const scrolls = content > max + 1;
  const h = useRef(new Animated.Value(0)).current;
  const now = useRef({ full: 0, open: true, at: 0, from: 0, scrolls: false, drag: false, dragged: 0 });
  now.current.full = full;
  now.current.scrolls = scrolls;

  const settle = useCallback(
    (to: boolean, fast = false) => {
      const n = now.current;
      n.open = to;
      n.drag = false;
      setOpen(to);
      const value = to ? n.full : 0;
      n.at = value;
      if (fast) h.setValue(value);
      else Animated.timing(h, { toValue: value, duration: 200, useNativeDriver: false }).start();
    },
    [h],
  );
  // the content has become taller or shorter: an open sheet follows it, a folded one stays folded
  useEffect(() => {
    const n = now.current;
    if (n.open && !n.drag) settle(true, n.at === 0);
  }, [full, settle]);
  useEffect(() => {
    if (!now.current.open) settle(true);
  }, [step, settle]);

  const make = (anywhere: boolean) =>
    PanResponder.create({
      // a list longer than the sheet scrolls under the thumb; the sheet itself is then dragged by its head
      onMoveShouldSetPanResponder: (_, g) => (anywhere || !now.current.scrolls) && now.current.full > 0 && Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
      onPanResponderGrant: () => {
        now.current.drag = true;
        now.current.from = now.current.at;
      },
      onPanResponderMove: (_, g) => {
        const n = now.current;
        n.at = Math.max(0, Math.min(n.full, n.from - g.dy));
        h.setValue(n.at);
      },
      onPanResponderRelease: (_, g) => {
        now.current.dragged = Date.now();
        settle(g.vy > 0.35 ? false : g.vy < -0.35 ? true : now.current.at > now.current.full / 2);
      },
      onPanResponderTerminate: () => settle(now.current.at > now.current.full / 2),
    });
  const headPan = useRef(make(true)).current;
  const bodyPan = useRef(make(false)).current;
  const told = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(told.current), []);

  return (
    <View
      onLayout={(e) => {
        // told once it has come to rest, not at every frame of the drag
        const height = Math.round(e.nativeEvent.layout.height);
        clearTimeout(told.current);
        told.current = setTimeout(() => onHeight?.(height), 250);
      }}
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingBottom: 16 + inset, shadowColor: '#14211A', shadowOpacity: 0.16, shadowRadius: 16, shadowOffset: { width: 0, height: -6 }, elevation: 12 }}
    >
      <View {...headPan.panHandlers}>
        <Pressable
          onPress={() => Date.now() - now.current.dragged > 400 && settle(!now.current.open)} // the end of a drag is not a tap
          disabled={!children}
          accessibilityRole="button"
          accessibilityLabel={open ? L('Pastga tushirish', 'Опустить шторку') : L('Yuqoriga ko‘tarish', 'Поднять шторку')}
          style={{ height: 28, marginHorizontal: -20, alignItems: 'center', justifyContent: 'center' }}
        >
          <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: '#C9D3CD' }} />
        </Pressable>
        {head ? <View style={{ gap: 10 }}>{head}</View> : null}
      </View>
      {children ? (
        <Animated.View {...bodyPan.panHandlers} style={{ height: h, overflow: 'hidden' }}>
          <ScrollView style={{ height: full || undefined, flexGrow: 0 }} scrollEnabled={scrolls} scrollEventThrottle={50} onScroll={(e) => setEnd(e.nativeEvent.contentOffset.y + e.nativeEvent.layoutMeasurement.height >= e.nativeEvent.contentSize.height - 8)} nestedScrollEnabled showsVerticalScrollIndicator={scrolls} keyboardShouldPersistTaps="handled" onContentSizeChange={(_, y) => setContent(Math.ceil(y))}>
            <View style={{ gap: 12, paddingTop: 12, paddingBottom: 6 }}>{children}</View>
          </ScrollView>
          {/* what goes on under the button fades out instead of being cut through a line */}
          {scrolls && !end ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 26 }}>
              <Svg width="100%" height="26">
                <Defs>
                  <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#fff" stopOpacity="0" />
                    <Stop offset="0.75" stopColor="#fff" stopOpacity="1" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="26" fill="url(#fade)" />
              </Svg>
            </View>
          ) : null}
        </Animated.View>
      ) : null}
      {foot ? <View style={{ gap: 8, paddingTop: scrolls && open ? 4 : 12 }}>{foot}</View> : null}
    </View>
  );
}

/** Where the order is: a green bar over every step that is behind or going on now. */
export function Steps({ names, at }: { names: string[]; at: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, marginBottom: 4 }}>
      {names.map((n, i) => (
        <View key={n} style={{ flex: 1, gap: 5 }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: i <= at ? G : LINE }} />
          <Text numberOfLines={1} style={{ color: i === at ? INK : MUTE, fontFamily: i === at ? B7 : B5, fontSize: 13 }}>{n}</Text>
        </View>
      ))}
    </View>
  );
}

/** One place of the order: its sign, what to do there, the address, and how far it is. */
export function Place({ icon, color, label, title, sub, note, right, rightSub, hot }: { /** what the client wrote about the place */ note?: string | null; icon: IconName; color: string; label: string; title: string; sub?: string | null; right?: string | null; rightSub?: string | null; hot?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={24} color="#fff" /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: MUTE, fontFamily: B7, fontSize: 11.5, letterSpacing: 0.4 }}>{label}</Text>
        <Text numberOfLines={2} style={{ color: INK, fontFamily: B7, fontSize: 17 }}>{title}</Text>
        {sub ? <Text numberOfLines={3} style={{ color: MUTE, fontFamily: B5, fontSize: 14 }}>{sub}</Text> : null}
        {note ? <Text style={{ color: INK, fontFamily: B7, fontSize: 14.5 }}>{note}</Text> : null}
      </View>
      {right ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: hot ? RED : G, fontFamily: B7, fontSize: 20 }}>{right}</Text>
          {rightSub ? <Text style={{ color: MUTE, fontFamily: B5, fontSize: 13 }}>{rightSub}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/** A square button with a sign over its word: navigator, call, chat. */
export function Tile({ icon, title, onPress, hot }: { icon: IconName; title: string; onPress: () => void; /** amber: what the counting depends on */ hot?: boolean }) {
  // a small phone has no height to spare: the sign stands beside its word
  const low = useWindowDimensions().height < 700;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => ({ flex: 1, minHeight: low ? 48 : 58, flexDirection: low ? 'row' : 'column', borderRadius: 16, backgroundColor: hot ? AMBER_BG : BG, alignItems: 'center', justifyContent: 'center', paddingHorizontal: low ? 4 : 0, gap: low ? 4 : 2, opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={low ? 15 : 22} color={hot ? CASH_INK : G} />
      <Text numberOfLines={1} style={{ flexShrink: 1, color: INK, fontFamily: B7, fontSize: low ? 12 : 13.5 }}>{title}</Text>
    </Pressable>
  );
}

/** The white plate over the map during an order: what is going on, with whom, and the call to the dispatcher. */
export function OrderPlate({ small, title, onHelp, helpTitle }: { small: string; title: string; onHelp?: () => void; helpTitle?: string }) {
  const low = useWindowDimensions().height < 700;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: low ? 16 : 20, paddingVertical: low ? 5 : 10, paddingLeft: 16, paddingRight: 10, minHeight: low ? 50 : 66, shadowColor: '#14211A', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 5 }}>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: MUTE, fontFamily: B6, fontSize: 13 }}>{small}</Text>
        <Text numberOfLines={1} style={{ color: INK, fontFamily: B7, fontSize: 17 }}>{title}</Text>
      </View>
      {onHelp ? (
        <Pressable onPress={onHelp} accessibilityRole="button" accessibilityLabel={helpTitle} style={({ pressed }) => ({ width: low ? 40 : 46, height: low ? 40 : 46, borderRadius: 23, backgroundColor: BG, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <Icon name="help" size={24} color={G} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * The phone's own "back" on a working screen: from another tab to the map, and from the map the app is put away, as other
 * drivers' apps do — it never throws a working person out to the choice of the section. `close` is asked first: it returns
 * true when it had something open to close.
 */
export function useWorkBack(onMap: boolean, toMap: () => void, close?: () => boolean) {
  const now = useRef({ onMap, toMap, close });
  now.current = { onMap, toMap, close };
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        const n = now.current;
        if (n.close?.()) return true;
        if (n.onMap) BackHandler.exitApp();
        else n.toMap();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
}

/** The screen stays on while a person works: an order must be seen at once. Let go only after the phone has really taken hold. */
export function useStayAwake(on: boolean, tag: string) {
  useEffect(() => {
    if (!on) return;
    const held = activateKeepAwakeAsync(tag).catch(() => undefined);
    return () => void held.then(() => deactivateKeepAwake(tag)).catch(() => undefined);
  }, [on, tag]);
}

/** The day so far: the money and what stands behind it. */
export function TodayStrip({ label, total, unit, lines, white }: { label: string; total: string; unit: string; lines: string[]; white?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: white ? '#fff' : BG, borderRadius: 16, paddingHorizontal: white ? 16 : 14, paddingVertical: white ? 14 : 10, gap: 10 }}>
      <View style={{ flexShrink: 1 }}>
        <Text numberOfLines={2} style={{ color: MUTE, fontFamily: B7, fontSize: 11.5, letterSpacing: 0.4 }}>{label}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
          <Text style={{ color: G, fontFamily: H, fontSize: 20 }}>{total}</Text>
          <Text style={{ color: G, fontFamily: B7, fontSize: 13 }}>{unit}</Text>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
        {lines.map((l, i) => <Text key={i} numberOfLines={1} style={{ color: '#33443B', fontFamily: B7, fontSize: 13.5 }}>{l}</Text>)}
      </View>
    </View>
  );
}

/** One row of the profile's list. */
export function Row({ title, value, onPress, danger, first, icon }: { icon?: IconName; title: string; value?: string | null; onPress?: () => void; danger?: boolean; first?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => ({ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: first ? 0 : 1, borderTopColor: LINE, opacity: pressed ? 0.7 : 1 })}>
      {icon ? <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: SOFT, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={20} color={danger ? RED : G} /></View> : null}
      <Text style={{ flex: 1, color: danger ? RED : INK, fontFamily: B6, fontSize: 16 }}>{title}</Text>
      {value ? <Text numberOfLines={1} style={{ color: MUTE, fontFamily: B5, fontSize: 14.5, maxWidth: '55%' }}>{value}</Text> : null}
      {onPress ? <Icon name="chev" size={18} color={MUTE} /> : null}
    </Pressable>
  );
}

/** A line with a switch: what it is, a word about it, on or off. `locked`: always on, and said so. */
export function Toggle({ icon, title, sub, on, onChange, first, locked, busy }: { icon: IconName; title: string; sub?: string | null; on: boolean; onChange?: (v: boolean) => void; first?: boolean; locked?: boolean; busy?: boolean }) {
  return (
    <View style={{ minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: first ? 0 : 1, borderTopColor: LINE, paddingVertical: 8 }}>
      <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: on ? G : SOFT, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={20} color={on ? '#fff' : G} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: INK, fontFamily: B7, fontSize: 16 }}>{title}</Text>
        {sub ? <Text style={{ color: MUTE, fontFamily: B5, fontSize: 13 }}>{sub}</Text> : null}
      </View>
      {busy ? <ActivityIndicator color={G} /> : locked ? <Icon name="lock" size={20} color={MUTE} /> : <Switch accessibilityLabel={title} value={on} onValueChange={onChange} disabled={!onChange} trackColor={{ true: G, false: '#C9D3CD' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} />}
    </View>
  );
}

/** The money of the last seven days as bars, today's one dark. A day is tapped to read its sum. */
export function WeekBars({ days, ru, unit }: { days: { date: string; total: number }[]; ru: boolean; unit: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.total), 1);
  const names = ru ? ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'] : ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];
  const at = picked ?? days.length - 1;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 92 }}>
        {days.map((d, i) => {
          const on = i === at;
          return (
            <Pressable key={d.date} onPress={() => setPicked(i)} accessibilityRole="button" accessibilityLabel={`${d.date}: ${d.total}`} style={{ flex: 1, height: 92, justifyContent: 'flex-end', gap: 5 }}>
              <View style={{ height: Math.max(6, Math.round((d.total / max) * 66)), borderRadius: 8, backgroundColor: on ? G : '#DCEAE1' }} />
              <Text style={{ color: on ? INK : MUTE, fontFamily: on ? B7 : B5, fontSize: 12.5, textAlign: 'center' }}>{names[new Date(`${d.date}T12:00:00`).getDay()]}</Text>
            </Pressable>
          );
        })}
      </View>
      {days[at] ? <Text style={{ color: MUTE, fontFamily: B6, fontSize: 13.5 }}>{`${days[at].date.slice(8)}.${days[at].date.slice(5, 7)} · ${String(Math.round(days[at].total)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ${unit}`}</Text> : null}
    </View>
  );
}

/** The next order, taken while the current one is still going on. */
export function NextBox({ label, price, title, sub, onPress, slim }: { /** one line: over the taximeter */ slim?: boolean; label: string; price?: string | null; title: string; sub?: string | null; onPress?: () => void }) {
  if (slim)
    return (
      <View style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: SOFT, borderWidth: 1.5, borderColor: G, borderRadius: 14, paddingHorizontal: 12 }}>
        <Text style={{ color: G, fontFamily: B7, fontSize: 12, letterSpacing: 0.2 }}>{label}</Text>
        <Text numberOfLines={1} style={{ flex: 1, color: INK, fontFamily: B7, fontSize: 14 }}>{title}</Text>
        {price ? <Text style={{ color: G, fontFamily: B7, fontSize: 14 }}>{price}</Text> : null}
      </View>
    );
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => ({ backgroundColor: SOFT, borderWidth: 1.5, borderColor: G, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 12, gap: 3, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}><Icon name="check" size={16} color={G} width={2.6} /><Text numberOfLines={1} style={{ flexShrink: 1, color: G, fontFamily: B7, fontSize: 12, letterSpacing: 0.2 }}>{label}</Text></View>
        {price ? <Text numberOfLines={1} style={{ flexShrink: 0, color: G, fontFamily: B7, fontSize: 15.5 }}>{price}</Text> : null}
      </View>
      <Text numberOfLines={2} style={{ color: INK, fontFamily: B7, fontSize: 15.5 }}>{title}</Text>
      {sub ? <Text style={{ color: MUTE, fontFamily: B5, fontSize: 13 }}>{sub}</Text> : null}
    </Pressable>
  );
}

/** An empty list: what it is, why it is empty and, when there is one, the step that fills it. */
export function Empty({ icon, title, text, button, onPress, busy }: { icon: IconName; title: string; text: string; button?: string; onPress?: () => void; busy?: boolean }) {
  return (
    <View style={{ flex: 1, minHeight: 320, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 24 }}>
      <View style={{ width: 84, height: 84, borderRadius: 28, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={42} color={G} width={1.8} /></View>
      <Text style={{ color: INK, fontFamily: B7, fontSize: 20, textAlign: 'center', marginTop: 6 }}>{title}</Text>
      <Text style={{ color: MUTE, fontFamily: B5, fontSize: 15, textAlign: 'center' }}>{text}</Text>
      {button && onPress ? (
        <Pressable onPress={busy ? undefined : onPress} accessibilityRole="button" style={({ pressed }) => ({ alignSelf: 'stretch', height: 56, borderRadius: 18, backgroundColor: G, alignItems: 'center', justifyContent: 'center', marginTop: 10, opacity: pressed ? 0.85 : 1 })}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontFamily: B7, fontSize: 17 }}>{button}</Text>}
        </Pressable>
      ) : null}
    </View>
  );
}
