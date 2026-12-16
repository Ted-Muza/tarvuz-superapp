import { memo, useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { useCart } from '@/go/lib/cart-context';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { BagIcon, BoxIcon, HomeIcon, PersonIcon } from '@/go/ui/icons';
import { w } from '@/go/ui/theme';
import CartBar from './CartBar';

const TABS: Record<string, { Icon: typeof HomeIcon; label: TranslationKey }> = {
  '(home)': { Icon: HomeIcon, label: 'nav.home' },
  orders: { Icon: BoxIcon, label: 'nav.orders' },
  cart: { Icon: BagIcon, label: 'nav.cart' },
  profile: { Icon: PersonIcon, label: 'nav.profile' },
};

/** components/BottomNav.tsx — Home / Orders / Cart (with the count badge) / Profile. */
function BottomNav({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { t } = useLocale();
  const { c } = useTheme();
  const { lines } = useCart();
  const cartCount = lines.reduce((sum, l) => sum + l.quantity, 0);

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
    <View>
    <CartBar hidden={state.routes[state.index]?.name === 'cart'} />
    <View
    style={{
    flexDirection: 'row',
    backgroundColor: c.bg,
    borderTopWidth: 1,
    borderTopColor: c.line,
    paddingTop: 10,
    paddingHorizontal: 12,
    paddingBottom: Math.max(10, insets.bottom),
    // above the coral cart bar, so the bar tucks slightly behind the menu
    zIndex: 2,
    elevation: 11,
    shadowColor: 'transparent',
    }}
    >
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const active = state.index === index;
        const color = active ? c.accent : c.muted;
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
              <tab.Icon active={active} color={color} />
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
    </View>
  );
}

export default memo(BottomNav);
