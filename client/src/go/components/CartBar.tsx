import { memo, useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useCart } from '@/go/lib/cart-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { BagSmallIcon } from '@/go/ui/icons';
import { Press } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';

/** components/CartBar.tsx — the coral "N items · total →" bar floating above the tab bar on every screen but the cart. */
function CartBar({ hidden }: { hidden: boolean }) {
  const cart = useCart();
  const { locale, t } = useLocale();
  const { c } = useTheme();
  const itemCount = cart.lines.reduce((sum, l) => sum + l.quantity, 0);
  const visible = !hidden && itemCount > 0;
  const appear = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) {
      appear.setValue(0);
      Animated.timing(appear, { toValue: 1, duration: 250, useNativeDriver: true }).start();
    }
  }, [visible, appear]);
  if (!visible) return null;

  const itemsLabel = locale === 'uz' ? `${itemCount} mahsulot` : `${itemCount} товар${itemCount === 1 ? '' : itemCount < 5 ? 'а' : 'ов'}`;
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        bottom: '100%',
        marginBottom: -8, // tucks a little behind the bottom menu
        opacity: appear,
        transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
      }}
    >
      <Press
        sink={0.95}
        onPress={() => router.navigate('/delivery/cart')}
        style={{
          backgroundColor: c.coral,
          borderRadius: 18,
          paddingVertical: 15,
          paddingHorizontal: 18,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          shadowColor: '#e8194b',
          shadowOpacity: 0.55,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 10 },
          elevation: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <BagSmallIcon size={16} color="#fff" />
          <Text style={[{ color: '#fff', fontSize: 14 }, w(800)]}>{itemsLabel}</Text>
        </View>
        <Text style={[{ color: '#fff', fontSize: 14 }, w(800)]}>
          {cart.productsTotal} {t('common.sum')} →
        </Text>
      </Press>
    </Animated.View>
  );
}

export default memo(CartBar);
