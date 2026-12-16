import { memo, ReactNode, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { thumbUrl } from '@/go/lib/api';
import { foodEmoji } from '@/go/lib/food-emoji';
import { useLocale } from '@/go/lib/i18n';
import { Press } from '@/go/ui/kit';
import { font, themed, w } from '@/go/ui/theme';

interface Props {
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  price: string;
  oldPrice?: string | null;
  available: boolean;
  subtitle?: ReactNode;
  onOpen: () => void;
  onAdd: () => void;
}

/** The photo square of a row — the server sends it cut to this size (thumbUrl). */
const PHOTO = 68;

const useStyles = themed((c) => ({
  card: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 11, borderWidth: 1, borderColor: c.line, borderRadius: 16, backgroundColor: c.card },
  image: { width: PHOTO, height: PHOTO, borderRadius: 12, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  name: { fontSize: 15, color: c.ink, ...w(800) },
  desc: { fontSize: 12, color: c.muted, ...w(600) },
  price: { fontFamily: font.h600, fontSize: 14, color: c.accent },
  old: { textDecorationLine: 'line-through', color: c.ink, fontSize: 13, ...w(800) },
  out: { fontSize: 12, color: c.muted, ...w(700) },
  add: { width: 34, height: 34, borderRadius: 11, backgroundColor: c.crust, alignItems: 'center', justifyContent: 'center' },
  addText: { color: '#fff', fontSize: 20, lineHeight: 24, ...w(800) },
}));

/** components/ProductCard.tsx — one dish row (.menu-card-v2): photo or emoji, name, description, price, "+". */
function ProductCard({ name, description, imageUrl, price, oldPrice, available, subtitle, onOpen, onAdd }: Props) {
  const s = useStyles();
  const { t, locale } = useLocale();
  const discounted = !!oldPrice && Number(oldPrice) > Number(price);
  const pop = useRef(new Animated.Value(0)).current;

  function add() {
    onAdd();
    pop.setValue(0);
    Animated.timing(pop, { toValue: 1, duration: 380, useNativeDriver: true }).start();
  }

  return (
    <Press style={[s.card, { opacity: available ? 1 : 0.6 }]} onPress={onOpen}>
      <View style={s.image}>{discounted && (<View style={{ position: 'absolute', top: 3, left: 3, zIndex: 2, backgroundColor: '#e0182d', borderRadius: 7, paddingHorizontal: 4, paddingVertical: 1 }}><Text style={{ color: '#fff', fontSize: 10, ...w(800) }}>−{Math.round((1 - Number(price) / Number(oldPrice)) * 100)}%</Text></View>)}
        {imageUrl ? (
          <Image source={{ uri: thumbUrl(imageUrl, PHOTO, PHOTO) }} style={s.photo} contentFit="cover" cachePolicy="memory-disk" transition={120} recyclingKey={imageUrl} />
        ) : (
          <Text style={{ fontSize: 30 }}>{foodEmoji(name, description)}</Text>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text style={s.name}>{name}</Text>
        {subtitle}
        {!!description && (
          <Text style={s.desc} numberOfLines={2}>
            {description}
          </Text>
        )}
        {discounted ? (
          <View style={{ gap: 2 }}>
            <Text style={{ fontSize: 12, color: '#101413', ...w(700) }}>
              {locale === 'ru' ? 'В кафе' : 'Kafeda'}:{' '}
              <Text style={s.old}>
                {oldPrice} {t('common.sum')}
              </Text>
            </Text>
            <Text style={s.price}>
              {price} {t('common.sum')}
            </Text>
          </View>
        ) : (
          <Text style={s.price}>
            {price} {t('common.sum')}
          </Text>
        )}
        {!available && <Text style={s.out}>{t('catalog.outOfStock')}</Text>}
      </View>
      <Animated.View
        style={{
          transform: [
            { scale: pop.interpolate({ inputRange: [0, 0.4, 0.7, 1], outputRange: [1, 1.22, 0.92, 1] }) },
            { rotate: pop.interpolate({ inputRange: [0, 0.4, 0.7, 1], outputRange: ['0deg', '-8deg', '4deg', '0deg'] }) },
          ],
        }}
      >
        <Press sink={0.95} style={[s.add, !available && { opacity: 0.4 }]} disabled={!available} onPress={add} hitSlop={6} accessibilityLabel={t('modifiers.add')}>
          <Text style={s.addText}>+</Text>
        </Press>
      </Animated.View>
    </Press>
  );
}

export default memo(ProductCard);
