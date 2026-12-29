import { memo, useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { useCart } from '@/go/lib/cart-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { router } from 'expo-router';
import { BagIcon, BoxIcon, HomeIcon } from '@/go/ui/icons';
import { ScooterIcon } from '@/icons';
import { w } from '@/go/ui/theme';
import CartBar from './CartBar';

/** The delivery's own home wears the courier's scooter, so it is not taken for the super app's home. */
const DeliveryIcon = ({ color }: { active?: boolean; color: string; size?: number }) => <ScooterIcon size={26} primary={color} accent={color} detail="transparent" />;

const TABS: Record<string, { Icon: typeof HomeIcon; uz: string; ru: string }> = {
  '(home)': { Icon: DeliveryIcon as typeof HomeIcon, uz: 'Yetkazish', ru: 'Доставка' },
  cart: { Icon: BagIcon, uz: 'Savat', ru: 'Корзина' },
  orders: { Icon: BoxIcon, uz: 'Buyurtmalar', ru: 'Заказы' },
};

/**
 * The bar of the delivery section inside the super app: the super app's home first (the way back), then the delivery's
 * own screens — its home, the cart (with the count badge), its orders. The profile is the super app's (MainNav).
 */
function BottomNav({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { locale } = useLocale();
  const ru = locale === 'ru';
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
      <Pressable style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 6 }} onPress={() => router.navigate('/')} accessibilityRole="tab">
        <HomeIcon active={false} color={c.muted} />
        <Text style={[{ fontSize: 12, color: c.muted }, w(700)]}>{ru ? 'Главная' : 'Asosiy'}</Text>
      </Pressable>
      {[...state.routes].sort((x, y) => Object.keys(TABS).indexOf(x.name) - Object.keys(TABS).indexOf(y.name)).map((route) => {
        const index = state.routes.indexOf(route);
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
            <Text style={[{ fontSize: 12, color }, w(active ? 800 : 700)]}>{ru ? tab.ru : tab.uz}</Text>
          </Pressable>
        );
      })}
    </View>
    </View>
  );
}

export default memo(BottomNav);
