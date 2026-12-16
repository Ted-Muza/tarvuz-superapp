import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Banner, thumbUrl } from '@/go/lib/api';
import { w } from '@/go/ui/theme';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** December and the first half of January: the cards and the banner band wear their New Year look. */
export function isNewYearSeason(now: Date = new Date()): boolean {
  const month = now.getMonth();
  return month === 11 || (month === 0 && now.getDate() <= 15);
}

/** "−30%" written anywhere in a banner's title ("Non Kabob −30% gacha") becomes the red tag hanging on it. */
export function bannerTag(title: string | null | undefined): number | null {
  const match = /[−–-]\s?(\d{1,2})\s?%/.exec(title ?? '');
  return match ? Number(match[1]) : null;
}

/** A link to one of our own restaurants opens its menu inside the app; anything else opens in the browser. */
function openBannerLink(url: string) {
  const branch = /\/branches\/([0-9a-f-]{36})/i.exec(url);
  if (branch) {
    router.push({ pathname: '/delivery/branches/[id]', params: { id: branch[1] } });
    return;
  }
  Linking.openURL(url.startsWith('/') ? `https://app.tarvuzgo.uz${url}` : url).catch(() => undefined);
}

/** A gift box, for the New Year label and pill. */
export function GiftIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={3} y={8} width={18} height={4} rx={1} />
      <Path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13" />
      <Path d="M12 8C10.5 5 7 4.5 7 6.8 7 8 9.5 8 12 8zM12 8c1.5-3 5-3.5 5-1.2C17 8 14.5 8 12 8z" />
    </Svg>
  );
}

/** A delivery van, for the "free delivery" pill. */
export function TruckIcon({ size = 14, color = '#fff' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round">
      <Path d="M2 6h11v10H2zM13 10h5l4 4v2h-9z" />
      <Circle cx={6} cy={18} r={2} />
      <Circle cx={17} cy={18} r={2} />
    </Svg>
  );
}

/** The New Year garland over the banner: a green wire with red, yellow and green lights. */
function Garland() {
  const lights: [number, number, string][] = [
    [30, 14, '#e0182d'], [62, 19, '#f5c443'], [96, 19, '#1f9d6a'], [128, 16, '#e0182d'], [160, 11, '#f5c443'],
    [198, 11, '#1f9d6a'], [230, 16, '#e0182d'], [262, 19, '#f5c443'], [296, 19, '#1f9d6a'], [328, 14, '#e0182d'],
  ];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 30, zIndex: 3 }}>
      <Svg width="100%" height={30} viewBox="0 0 358 30" preserveAspectRatio="none">
        <Path d="M4 6 Q 90 26 179 8 Q 268 26 354 6" fill="none" stroke="#2c5e3f" strokeWidth={2} />
        {lights.map(([cx, cy, fill]) => <Circle key={cx} cx={cx} cy={cy} r={5} fill={fill} />)}
      </Svg>
    </View>
  );
}

/** "YANGI YIL AKSIYASI" pill in the banner's top-left corner (the season only). */
function NewYearPill({ locale }: { locale: string }) {
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 5, paddingLeft: 5, paddingRight: 11, borderRadius: 999, backgroundColor: '#c8102e', elevation: 4 }}
    >
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#f5c443', alignItems: 'center', justifyContent: 'center' }}>
        <GiftIcon size={15} color="#a50f1f" />
      </View>
      <Text style={{ color: '#fff', fontFamily: 'Unbounded_800ExtraBold', fontSize: 11, letterSpacing: 0.3 }}>
        {locale === 'ru' ? 'НОВОГОДНЯЯ АКЦИЯ' : 'YANGI YIL AKSIYASI'}
      </Text>
    </View>
  );
}

/** The thin festive stripe on top of a promo restaurant's card. */
export function PromoCardStripe() {
  const colors = ['#e0182d', '#ffffff', '#1f9d6a', '#ffffff'];
  const widths = [14, 8, 14, 8];
  return (
    <View style={{ height: 6, flexDirection: 'row', overflow: 'hidden' }}>
      {Array.from({ length: 40 }, (_, i) => <View key={i} style={{ width: widths[i % 4], backgroundColor: colors[i % 4] }} />)}
    </View>
  );
}

/** The red tag that hangs on a card or a banner: "−30%" and, under it, "up to". */
export function PromoTag({ percent, locale, big, outside }: { percent: number; locale: string; big?: boolean; outside?: boolean }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: big ? -7 : outside ? 0 : 6, right: big ? 14 : outside ? 16 : 10, zIndex: 3, alignItems: 'center', transform: [{ rotate: '6deg' }] }}>
      {big && <View style={{ width: 2, height: 58, backgroundColor: '#f5c443' }} />}
      {big && <View style={{ width: 17, height: 17, borderRadius: 9, borderWidth: 3, borderColor: '#f5c443', backgroundColor: '#c8102e', marginTop: -2, marginBottom: -4, zIndex: 1 }} />}
      {outside && <View style={{ width: 2, height: 16, backgroundColor: '#f5c443' }} />}
      <View
        style={{
          backgroundColor: '#e0182d',
          borderWidth: 3,
          borderColor: '#fff',
          borderRadius: big ? 14 : 12,
          paddingHorizontal: big ? 11 : 9,
          paddingTop: big ? 7 : 5,
          paddingBottom: big ? 6 : 4,
          alignItems: 'center',
          shadowColor: '#000',
          shadowOpacity: 0.3,
          shadowRadius: 9,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        }}
      >
        <Text style={{ color: '#fff', fontFamily: 'Unbounded_800ExtraBold', fontSize: big ? 22 : outside ? 24 : 18, lineHeight: big ? 26 : outside ? 28 : 22, letterSpacing: -0.8 }}>−{percent}%</Text>
        {!outside && (
          <Text style={{ color: '#fff', fontSize: 9, letterSpacing: 0.5, ...w(800) }}>{locale === 'ru' ? 'СКИДКА ДО' : big ? 'GACHA CHEGIRMA' : 'GACHA'}</Text>
        )}
      </View>
    </View>
  );
}

/** The line over a discounted restaurant's name: "YANGI YIL AKSIYASI" in the season, "AKSIYA" the rest of the year. */
export function PromoLabel({ locale }: { locale: string }) {
  const ru = locale === 'ru';
  const text = isNewYearSeason() ? (ru ? 'НОВОГОДНЯЯ АКЦИЯ' : 'YANGI YIL AKSIYASI') : ru ? 'АКЦИЯ' : 'AKSIYA';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#c8102e', alignItems: 'center', justifyContent: 'center' }}>
        <GiftIcon size={14} color="#f5c443" />
      </View>
      <Text style={{ fontSize: 11, color: '#e0182d', letterSpacing: 0.4, ...w(800) }}>{text}</Text>
    </View>
  );
}

/** Snow of the New Year band: [left %, top %, size]. */
const SNOW: [number, number, number][] = [
  [4, 8, 5],
  [20, 3, 3],
  [82, 5, 4],
  [95, 30, 6],
  [2, 60, 4],
  [96, 72, 3],
  [58, 93, 3],
  [12, 90, 5],
];

/**
 * The banners of the home screen (Admin → Bannerlar), one at a time, turning by themselves every few seconds; a swipe or a dot
 * turns them by hand. In the New Year season they stand on a burgundy band with snow. Nothing is drawn when there are none.
 */
export default function PromoBanners({ banners, locale }: { banners: Banner[]; locale: string }) {
  const count = banners.length;
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);

  // Turns by itself every 4 s; a swipe or a dot starts the 4 s over.
  useEffect(() => {
    if (count < 2) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), 4000);
    return () => clearTimeout(timer);
  }, [count, index]);

  // All the banners side by side on one strip that slides to the current one.
  const current = Math.min(index, Math.max(0, count - 1));
  const [width, setWidth] = useState(0);
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(slide, { toValue: -current * width, duration: 550, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [current, width, slide]);

  if (!count) return null;
  const festive = isNewYearSeason();
  const gap = festive ? 12 : 6;

  return (
    <View
      style={{ borderRadius: 24, overflow: 'hidden', marginBottom: 14, backgroundColor: festive ? '#6d0a1a' : 'transparent', paddingTop: festive ? 16 : 0, paddingBottom: festive ? 14 : 0 }}
      onTouchStart={(e) => {
        touchX.current = e.nativeEvent.pageX;
      }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        touchX.current = null;
        const end = e.nativeEvent.pageX;
        if (start == null || count < 2 || Math.abs(end - start) < 40) return;
        setIndex((i) => (i + (end < start ? 1 : count - 1)) % count);
      }}
    >
      {festive &&
        SNOW.map(([left, top, size]) => (
          <View key={`${left}-${top}`} style={{ position: 'absolute', left: `${left}%`, top: `${top}%`, width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(255,255,255,0.35)' }} />
        ))}
      {/* The whole banners (frame, picture, tag) stand side by side on one strip that slides from one to the next. */}
      <View style={{ overflow: 'hidden', marginHorizontal: festive ? 0 : -gap }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Animated.View style={{ flexDirection: 'row', width: width ? width * count : '100%', transform: [{ translateX: slide }] }}>
          {banners.map((b) => {
            const percent = bannerTag(b.title);
            return (
              <View key={b.id} style={{ width: width || '100%', paddingHorizontal: gap, paddingTop: festive ? 18 : 10 }}>
                <View>
                  <Pressable
                    disabled={!b.linkUrl}
                    onPress={() => b.linkUrl && openBannerLink(b.linkUrl)}
                    style={{
                      aspectRatio: 2.1,
                      borderRadius: 22,
                      overflow: 'hidden',
                      borderWidth: 2,
                      borderColor: '#f5c443',
                      backgroundColor: '#5f03a0',
                    }}
                  >
                    <Image
                      source={{ uri: thumbUrl(b.imageUrl, 360, 172) }}
                      style={{ width: '100%', height: '100%' }}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      transition={200}
                      accessibilityLabel={b.title}
                    />
                    {festive && <NewYearPill locale={locale} />}
                  </Pressable>
                  {percent !== null && <PromoTag percent={percent} locale={locale} big />}
                </View>
              </View>
            );
          })}
        </Animated.View>
      </View>
      {festive && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 16, left: 12, right: 12 }}>
          <Garland />
        </View>
      )}
      {count > 1 && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 12 }}>
          {banners.map((b, i) => (
            <Pressable key={b.id} onPress={() => setIndex(i)} hitSlop={8} accessibilityLabel={`${i + 1} / ${count}`}>
              <View
                style={{
                  width: i === current ? 22 : 7,
                  height: 7,
                  borderRadius: 4,
                  backgroundColor: festive ? (i === current ? '#fff' : 'rgba(255,255,255,0.45)') : i === current ? '#0a6b4f' : 'rgba(0,0,0,0.2)',
                }}
              />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
