import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PartnerCard from '@/go/components/PartnerCard'; import PromoBanners from '@/go/components/PromoBanners';
import { api, Banner, clearApiCache, Partner, readSaved, SITE_URL, thumbUrl, writeSaved } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { partnerIsOpen } from '@/go/lib/branch-hours';
import { cityName, useCity } from '@/go/lib/city';
import { Locale, TranslationKey, useLocale } from '@/go/lib/i18n';
import { useOrdersOpen } from '@/go/lib/orders-open';
import { usePublicConfig } from '@/go/lib/public-config';
import { useTheme } from '@/go/lib/theme-context';
import { ClockIcon, PinIcon, SearchIcon } from '@/go/ui/icons';
import { H, Press, Txt } from '@/go/ui/kit';
import { SoftCard } from '@/go/ui/Sheet';
import { heading, themed, w } from '@/go/ui/theme';
import { useLightStatusBar } from '@/go/ui/statusbar';

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Sponsored first, then open, then closed, "coming soon" last; inside each group a new order on every visit. */
function homeOrder(list: Partner[]): Partner[] {
  const working = list.filter((p) => p.status === 'ACTIVE');
  const soon = working.filter((p) => p.comingSoon);
  const rest = working.filter((p) => !p.comingSoon);
  const promo = rest.filter((p) => p.promoPercent).sort((a, b) => (b.promoPercent ?? 0) - (a.promoPercent ?? 0)); const sponsored = rest.filter((p) => p.sponsored && !p.promoPercent);
  const plain = rest.filter((p) => !p.sponsored && !p.promoPercent);
  const open = plain.filter((p) => partnerIsOpen(p.branches));
  const closed = plain.filter((p) => !partnerIsOpen(p.branches));
  const others = [...shuffle(sponsored), ...shuffle(open), ...shuffle(closed), ...shuffle(soon)];
  // the promo restaurant is already the banner on top: its card comes 4th, not right under the banner
  return [...others.slice(0, 3), ...promo, ...others.slice(3)];
}

const CATEGORY_TYPES: { key: TranslationKey; type: Partner['type'] | null }[] = [
  { key: 'home.catAll', type: null },
  { key: 'home.catFood', type: 'RESTAURANT' },
  { key: 'home.catStore', type: 'STORE' },
  { key: 'home.catCafe', type: 'CAFE' },
];

type WelcomeOffer = { code: string; discountType: 'PERCENTAGE' | 'FIXED'; discountValue: number; minOrderAmount: number | null } | null;

const BANNER_W = 280;
const BANNER_H = 130;
/** One style object for every card: a new `{…}` per row would make each (memoised) card redraw with the screen. */
const CARD_STYLE = { marginHorizontal: 16, marginBottom: 14 };
const partnerKey = (p: Partner) => p.id;
const renderPartner = ({ item }: { item: Partner }) => <PartnerCard partner={item} style={CARD_STYLE} />;

const useStyles = themed((c) => ({
  header: { backgroundColor: c.crust, paddingHorizontal: 20, paddingBottom: 26, borderBottomLeftRadius: 26, borderBottomRightRadius: 26 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#fff', padding: 4 },
  brandText: { ...heading, fontSize: 17, color: '#fff' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.14)', paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999 },
  pillText: { color: '#fff', fontSize: 12, ...w(800) },
  greeting: { fontSize: 13, color: '#7ee29a', marginBottom: 4, ...w(700) },
  heading: { ...heading, fontSize: 26, lineHeight: 30, color: '#fff', letterSpacing: -0.26, marginBottom: 16 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 15, backgroundColor: c.bg, borderRadius: 16 },
  searchText: { color: c.muted, fontSize: 14, ...w(600) },
  page: { padding: 16, paddingBottom: 40 },
  catPill: { paddingVertical: 9, paddingHorizontal: 16, borderRadius: 999, backgroundColor: c.soft },
  catPillOn: { backgroundColor: c.crust },
  catText: { fontSize: 13, color: c.muted, ...w(700) },
  catTextOn: { color: '#fff', ...w(800) },
  offer: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14, padding: 16, borderRadius: 20, backgroundColor: c.hotBg },
  banner: { width: BANNER_W, height: BANNER_H, borderRadius: 14 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 22, marginBottom: 12 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6, marginTop: 28, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line },
  footerText: { fontSize: 12, color: c.muted, ...w(600) },
}));

/** app/page.tsx — the home screen. */
export default function HomeScreen() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { client } = useAuth();
  const { t, locale, setLocale } = useLocale();
  const ordersOpen = useOrdersOpen();
  const config = usePublicConfig();
  const { cities, city, cityId, canList, openPicker } = useCity();
  const [firstOrderPerk, setFirstOrderPerk] = useState<boolean | null>(null);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [activeType, setActiveType] = useState<Partner['type'] | null>(null);
  const [welcomeOffer, setWelcomeOffer] = useState<WelcomeOffer>(null);
  const [refreshing, setRefreshing] = useState(false);
  useLightStatusBar();

  const greetingKey = useMemo(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 11) return 'morning';
    if (hour >= 11 && hour < 16) return 'lunch';
    if (hour >= 16 && hour < 23) return 'evening';
    return 'night';
  }, []);

  const loadExtras = useCallback(() => {
    api.getCached<Banner[]>('/banners', 300_000).then(setBanners).catch(() => setBanners([]));
    api.get<WelcomeOffer>('/promo-codes/welcome-offer').then(setWelcomeOffer).catch(() => setWelcomeOffer(null));
  }, []);
  useEffect(loadExtras, [loadExtras]);

  useEffect(() => {
    if (!client) return setFirstOrderPerk(null);
    api
      .get<{ firstOrderFreeDelivery: boolean }>('/orders/my-perks')
      .then((r) => setFirstOrderPerk(r.firstOrderFreeDelivery))
      .catch(() => setFirstOrderPerk(null));
  }, [client]);

  const loadPartners = useCallback(async () => {
    if (!canList) return;
    const params: string[] = [];
    if (activeType) params.push(`type=${activeType}`);
    if (cityId) params.push(`cityId=${encodeURIComponent(cityId)}`);
    const path = `/partners${params.length ? `?${params.join('&')}` : ''}`;
    // the list from the last visit is shown at once; the fresh one replaces it when it arrives
    const saved = readSaved<Partner[]>(path);
    if (saved) setPartners((prev) => prev ?? homeOrder(saved));
    try {
      const fresh = await api.getCached<Partner[]>(path, 60_000);
      setPartners(homeOrder(fresh));
      writeSaved(path, fresh);
    } catch {
      setPartners((prev) => prev ?? []);
    }
  }, [activeType, canList, cityId]);
  useEffect(() => {
    loadPartners();
  }, [loadPartners]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    clearApiCache();
    loadExtras();
    await loadPartners();
    setRefreshing(false);
  }, [loadExtras, loadPartners]);

  const greeting = t(`home.greeting.${greetingKey}` as TranslationKey);
  const showPerk = client ? firstOrderPerk === true : config?.firstOrderFreeDelivery === true;

  const header = (
    <View>
      <View style={[s.header, { paddingTop: 14 + insets.top }]}>
        <View style={s.headerTop}>
          {/* Superapp: the brand takes the client back to the Tarvuz home screen (taxi, services). */}
          <Press style={s.brand} onPress={() => router.navigate('/')} accessibilityLabel="Tarvuz">
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 24, lineHeight: 28, marginTop: -2 }}>‹</Text>
            </View>
            <Image source={require('@/go/ui/tarvuz-icon.png')} style={s.logo} contentFit="contain" />
            <Text style={s.brandText}>Tarvuz</Text>
          </Press>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {cities.length > 1 && city && (
              <Press style={s.pill} onPress={openPicker} accessibilityLabel={t('city.change')}>
                <PinIcon size={14} color="#fff" />
                <Text style={s.pillText}>{cityName(city, locale)}</Text>
              </Press>
            )}
            <Press style={s.pill} onPress={() => setLocale(locale === 'ru' ? 'uz' : ('ru' as Locale))}>
              <Text style={s.pillText}>{locale.toUpperCase()}</Text>
            </Press>
          </View>
        </View>
        <Text style={s.greeting}>{client?.firstName ? `${greeting}, ${client.firstName}` : greeting}</Text>
        <Text style={s.heading}>{t('home.whatToBring')}</Text>
        <Press style={s.search} onPress={() => router.push('/delivery/partners')}>
          <SearchIcon color={c.muted} />
          <Text style={s.searchText} numberOfLines={1}>
            {t('home.searchPlaceholder')}
          </Text>
        </Press>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 16 }}><PromoBanners banners={banners} locale={locale} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }} style={{ marginBottom: 4, marginHorizontal: -16 }}>
          <View style={{ width: 8 }} />
          {CATEGORY_TYPES.map((cat) => {
            const on = activeType === cat.type;
            return (
              <Press key={cat.key} style={[s.catPill, on && s.catPillOn]} onPress={() => setActiveType(cat.type)}>
                <Text style={[s.catText, on && s.catTextOn]}>{t(cat.key)}</Text>
              </Press>
            );
          })}
          <View style={{ width: 8 }} />
        </ScrollView>

        {showPerk && (
          <SoftCard style={{ backgroundColor: c.okBg, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 }}>
            <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Image source={require('@/go/ui/tarvuz-icon.png')} style={{ width: 30, height: 30 }} contentFit="contain" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt weight={800} style={{ color: c.accent, fontSize: 12.5, lineHeight: 17 }}>{t('home.firstOrderFree')}</Txt>
              <Txt weight={600} style={{ fontSize: 12, marginTop: 4 }}>{t('home.firstOrderFreeHint')}</Txt>
            </View>
            <View style={{ backgroundColor: '#E8194B', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
              <Txt weight={800} style={{ color: '#fff', fontSize: 11, letterSpacing: 0.4 }}>{t('home.freeBadge').toUpperCase()}</Txt>
            </View>
          </SoftCard>
        )}

        {ordersOpen.closed && (
          <SoftCard style={{ backgroundColor: c.warnBg, alignItems: 'center', gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <ClockIcon size={17} color={c.warnInk} />
              <Txt weight={800} style={{ color: c.warnInk, textAlign: 'center', flexShrink: 1 }}>
                {t('orders.closedUntil')} {ordersOpen.opensAtText}
              </Txt>
            </View>
            <Txt weight={600} style={{ fontSize: 12, color: c.warnInk, textAlign: 'center' }}>{t('orders.closedHint')}</Txt>
          </SoftCard>
        )}

        {welcomeOffer && (
          <Press style={[s.offer, { marginTop: 12 }]} onPress={() => router.navigate('/delivery/cart')}>
            <Text style={[heading, { fontSize: 30, color: '#e8194b', lineHeight: 34 }]}>
              {welcomeOffer.discountType === 'PERCENTAGE' ? `${welcomeOffer.discountValue}%` : `${welcomeOffer.discountValue}`}
            </Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt weight={800} style={{ fontSize: 14 }}>{t('home.welcomeOfferTitle')}</Txt>
              <Txt weight={700} style={{ fontSize: 12, color: c.hotInk, marginTop: 2 }}>
                {t('home.welcomeOfferCode')}: {welcomeOffer.code}
                {welcomeOffer.minOrderAmount != null && ` · ${t('home.welcomeOfferMin')} ${welcomeOffer.minOrderAmount} ${t('common.sum')}`}
              </Txt>
            </View>
            <Text style={{ fontSize: 18, color: '#e8194b' }}>→</Text>
          </Press>
        )}

        <View style={s.sectionHead}>
          <H style={{ fontSize: 19, letterSpacing: -0.38 }}>{t('home.partnersNearby')}</H>
          <Pressable onPress={() => router.push('/delivery/partners')} hitSlop={8}>
            <Txt weight={800} style={{ fontSize: 13, color: c.accent }}>{t('home.seeAll')}</Txt>
          </Pressable>
        </View>
        {partners === null && <Txt muted style={{ fontSize: 13 }}>{t('auth.loading')}</Txt>}
      </View>
    </View>
  );

  const footer = (
    <View style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
      <View style={s.footer}>
        <Text style={[s.footerText, { textDecorationLine: 'underline' }]} onPress={() => Linking.openURL(`${SITE_URL}/privacy.html`)}>
          {t('footer.privacy')}
        </Text>
        <Text style={[s.footerText, { textDecorationLine: 'underline' }]} onPress={() => Linking.openURL(`${SITE_URL}/account-deletion.html`)}>
          {t('footer.deleteAccount')}
        </Text>
        <Text style={s.footerText}>© Tarvuz</Text>
      </View>
    </View>
  );

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      data={partners ?? []}
      keyExtractor={partnerKey}
      renderItem={renderPartner}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      initialNumToRender={4}
      windowSize={7}
      removeClippedSubviews
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} progressViewOffset={insets.top} />}
    />
  );
}
