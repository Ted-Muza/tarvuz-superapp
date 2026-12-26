import { memo, useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { BoxIcon, HomeIcon, PersonIcon } from '@/go/ui/icons';
import { w } from '@/go/ui/theme';

const TABS: Record<string, { Icon: typeof HomeIcon; label: TranslationKey }> = {
  index: { Icon: HomeIcon, label: 'nav.home' },
  deliveries: { Icon: BoxIcon, label: 'nav.deliveries' },
  profile: { Icon: PersonIcon, label: 'nav.profile' },
};

/** components/BottomNav.tsx, courier side (.courier-dark-scope) — Home / Deliveries / Profile; the earnings tab is reached from the shell. */
function BottomNav({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { t } = useLocale();
  const { c } = useTheme();
  const cartCount = 0;

  // the badge bounces when the count goes up (never on the first load, never on a decrease)
  const bump = useRef(new Animated.Value(1)).current;
  const prev = useRef(cartCount);
  useEffect(() => {
    if (cartCount > prev.current) {
      Animated.sequence([
        Animated.timing(bump, { toValue: 1.45, duration: 140, useNativeDriver: true }),
        Animated.timing(bump, { toValue: 0.9, duration: 100, useNativeDriver: true }),
        Animated.timing(bump, { toValue: 1, duration: 160, useNativeDriver: true }),
      ]).start();
    }
    prev.current = cartCount;
  }, [cartCount, bump]);

  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: c.bg,
        borderTopWidth: 1,
        borderTopColor: c.line,
        paddingTop: 10,
        paddingHorizontal: 12,
        paddingBottom: Math.max(10, insets.bottom),
      }}
    >
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        // the earnings tab lights up "Home" (it is one of the shell's three pills)
        const current = state.routes[state.index]?.name;
        const active = state.index === index || (route.name === 'index' && current === 'earnings');
        // inactive courier icons are brighter and a touch bolder than the client's (thin strokes on dark green)
        const color = active ? c.accent : '#eef7f1';
        const badge = route.name === 'cart' ? cartCount : 0;
        return (
          <Pressable
            key={route.key}
            style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 6 }}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!active && !event.defaultPrevented) navigateToTab(route.key);
            }}
          >
            <View>
              <tab.Icon active={active} color={color} strokeWidth={active ? undefined : 2.1} />
              {!!badge && (
                <Animated.View
                  style={{
                    position: 'absolute',
                    top: -6,
                    right: -9,
                    minWidth: 18,
                    height: 18,
                    paddingHorizontal: 5,
                    borderRadius: 9,
                    backgroundColor: c.coral,
                    alignItems: 'center',
                    justifyContent: 'center',
                    transform: [{ scale: bump }],
                  }}
                >
                  <Text style={[{ color: '#fff', fontSize: 12, lineHeight: 16 }, w(800)]}>{badge}</Text>
                </Animated.View>
              )}
            </View>
            <Text style={[{ fontSize: 12, color }, w(active ? 800 : 700)]}>{t(tab.label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default memo(BottomNav);
