import { ReactNode, useRef } from 'react';
import { ActivityIndicator, Animated, PanResponder, Pressable, Text, Vibration, View } from 'react-native';

/**
 * The look of an executor's working screen in Tarvuz Pro: the taxi driver's section (app/pro/taxi.tsx) and the courier's
 * (app/pro/courier) are drawn with the same colours, letters, buttons and the same slider, so a person who works in one
 * knows the other at a glance. It follows the agreed mockups (driver: new order, driver: taximeter).
 */
export const G = '#0F4D2E', GD = '#0A3520', RED = '#D62839', BG = '#EEF2EF', INK = '#14211A', MUTE = '#4D5E55', SOFT = '#E7F1EB', LINE = '#E1E7E3';
// A stop on the way is shown in amber: the driver must see at a glance that the stop is being counted (and must not forget it).
export const AMBER = '#FFC400', AMBER_BG = '#FFF3C4', AMBER_INK = '#231A00', AMBER_LINE = '#E0A800';
export const H = 'Inter_800ExtraBold', B7 = 'Inter_700Bold', B6 = 'Inter_600SemiBold', B5 = 'Inter_500Medium';

export function Btn({ title, onPress, bg = G, fg = '#fff', border, busy, big }: { title: string; onPress: () => void; bg?: string; fg?: string; border?: string; busy?: boolean; big?: boolean }) {
  return (
    <Pressable onPress={busy ? undefined : onPress} style={({ pressed }) => ({ minHeight: big ? 64 : 52, borderRadius: 16, backgroundColor: bg, borderWidth: border ? 2 : 0, borderColor: border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, opacity: pressed ? 0.8 : 1 })}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontFamily: B7, fontSize: big ? 19 : 15, textAlign: 'center' }}>{title}</Text>}
    </Pressable>
  );
}

/**
 * A step of the order is confirmed by dragging the knob to the right end, not by a tap: a phone in a holder gets touched by
 * accident, and a trip must not start or end from that.
 */
export function Slide({ title, onDone, color = G, busy, locked, onLocked, lockedHint }: { title: string; onDone: () => void; color?: string; busy?: boolean; /** why the step will not be taken now: said on the slider itself, which is grey */ locked?: string | null; /** what a tap on the grey slider does, and its words */ onLocked?: () => void; lockedHint?: string }) {
  const K = 56;
  const x = useRef(new Animated.Value(0)).current;
  const max = useRef(1);
  const done = useRef(onDone);
  done.current = onDone;
  const off = useRef(!!busy);
  off.current = !!busy || !!locked;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !off.current,
      onMoveShouldSetPanResponder: () => !off.current,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(Math.max(0, Math.min(max.current, g.dx))),
      onPanResponderRelease: (_, g) => {
        if (g.dx >= max.current * 0.85) {
          Animated.timing(x, { toValue: max.current, duration: 90, useNativeDriver: false }).start(() => {
            Vibration.vibrate(40);
            done.current();
            setTimeout(() => x.setValue(0), 700);
          });
        } else Animated.spring(x, { toValue: 0, useNativeDriver: false, bounciness: 0 }).start();
      },
    }),
  ).current;
  if (locked)
    return (
      <Pressable onPress={busy ? undefined : onLocked} accessibilityRole="button" style={{ minHeight: 64, borderRadius: 32, backgroundColor: '#D5DDD8', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 }}>
        <Text style={{ color: '#33443B', fontFamily: B7, fontSize: 16, textAlign: 'center' }}>{locked}</Text>
        {lockedHint ? <Text style={{ color: '#33443B', fontFamily: B6, fontSize: 13, textAlign: 'center' }}>{lockedHint}</Text> : null}
      </Pressable>
    );
  return (
    <View onLayout={(e) => (max.current = Math.max(1, e.nativeEvent.layout.width - K - 8))} style={{ height: 64, borderRadius: 32, backgroundColor: color, justifyContent: 'center', padding: 4, overflow: 'hidden', opacity: busy ? 0.7 : 1 }}>
      <Text style={{ position: 'absolute', left: K + 8, right: 12, textAlign: 'center', color: '#fff', fontFamily: B7, fontSize: 17 }}>{title}</Text>
      <Animated.View {...pan.panHandlers} style={{ width: K, height: K, borderRadius: K / 2, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', transform: [{ translateX: x }] }}>
        {busy ? <ActivityIndicator color={color} /> : <Text style={{ color, fontSize: 28, lineHeight: 32, fontFamily: B7, letterSpacing: -4, marginLeft: -4 }}>››</Text>}
      </Animated.View>
    </View>
  );
}
export const Box = ({ children, style }: { children: ReactNode; style?: object }) => <View style={[{ backgroundColor: '#fff', borderRadius: 16, padding: 16 }, style]}>{children}</View>;
export const Small = ({ children, color = MUTE }: { children: ReactNode; color?: string }) => <Text style={{ color, fontFamily: B5, fontSize: 12.5 }}>{children}</Text>;
