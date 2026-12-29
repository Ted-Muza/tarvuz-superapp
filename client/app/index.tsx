import { Redirect, router, useFocusEffect } from 'expo-router';
import { IS_PRO } from '@/config';
import { ReactNode, useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { boardApi, BoardPost } from '@/board';
import { Snow } from '@/brand';
import PromoBanners from '@/go/components/PromoBanners';
import { api, Banner } from '@/go/lib/api';
import { cityName, useCity } from '@/go/lib/city';
import { BagArt, TaxiArt } from '@/home-art';
import { useAuth } from '@/go/lib/auth-context';
import { Locale, TranslationKey, useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { ChevronRightIcon, HomeIcon, PinIcon, SearchIcon } from '@/go/ui/icons';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { SavedAddress, useHomeData } from '@/home-data';
import { BatteryIcon, CarIcon, CraneIcon, IconProps, MegaphoneIcon, NewsIcon, onColor, PlacesIcon, RoadIcon, SantaIcon, ScooterIcon, TruckIcon, WheelIcon, WrenchIcon } from '@/icons';
import MainNav from '@/MainNav';
import { useServiceStates } from '@/service-states';
import { ServiceKind, services } from '@/services';
import { stateText } from '@/taxiApi';

const GREEN = '#0a4f3c';
/** Father Frost's own red, on the plate under his icon. The button itself is light, so delivery stays the one solid red block. */
const SANTA = '#b3122f';

/** The order of the services on the home screen: the four seen at once come first. */
const SERVICE_ORDER: ServiceKind[] = ['yuk', 'usta', 'shaharlararo', 'texnika', 'hushyor', 'quvvat', 'elonlar', 'yangiliklar', 'qorbobo'];

const serviceIcon: Record<ServiceKind, (p: IconProps) => ReactNode> = {
  usta: WrenchIcon,
  yuk: TruckIcon,
  texnika: CraneIcon,
  shaharlararo: RoadIcon,
  elonlar: MegaphoneIcon,
  yangiliklar: NewsIcon,
  qorbobo: SantaIcon,
  hushyor: WheelIcon,
  quvvat: BatteryIcon,
};

function greeting(ru: boolean): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return ru ? 'Доброе утро' : 'Xayrli tong';
  if (h >= 11 && h < 17) return ru ? 'Добрый день' : 'Xayrli kun';
  if (h >= 17 && h < 23) return ru ? 'Добрый вечер' : 'Xayrli kech';
  return ru ? 'Доброй ночи' : 'Xayrli tun';
}

/**
 * The super app's home, in the agreed layout "A: tiles". From the top:
 * 1. where the client is, and the language;
 * 2. orders running now — their status without opening a service;
 * 3. taxi and delivery, side by side, each with its picture;
 * 4. "where to?" with the saved home and work under it — a ride there is one tap;
 * 5. in the New Year season, one festive button: call Father Frost home;
 * 6. services (four at once, the rest behind "all"), the news of the district with the restaurants' promotions, places nearby.
 */
export default function Root() {
  return IS_PRO ? <Redirect href="/pro" /> : <Home />;
}

function Home() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { client } = useAuth();
  const { city } = useCity();
  const { locale, setLocale, t } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const i = ru ? 1 : 0;
  const data = useHomeData();
  // Staff switch services per city in the admin site. Taxi, delivery and places are shown only when they work there;
  // the other services are a working tile (if this app can run them), a "coming soon" tile, or nothing.
  const stateOf = useServiceStates();
  const taxiOn = stateOf('taxi') === 'LIVE';
  const deliveryOn = stateOf('delivery') === 'LIVE';
  const placesOn = stateOf('places') === 'LIVE';
  const newsOn = stateOf('yangiliklar') === 'LIVE';
  // Father Frost is a season, not a tile: while staff keep it on, it is one festive button under the search card.
  const santaOn = stateOf('qorbobo') === 'LIVE';
  // The news of the district has its own block and its own tab, so it is not repeated among the services.
  const inGrid = (sv: (typeof services)[number]) => sv.kind !== 'qorbobo' && sv.kind !== 'yangiliklar';
  const liveServices = services
    .filter((sv) => inGrid(sv) && sv.live && stateOf(sv.kind) === 'LIVE')
    .sort((x, y) => SERVICE_ORDER.indexOf(x.kind) - SERVICE_ORDER.indexOf(y.kind));
  const soonServices = services.filter((sv) => inGrid(sv) && stateOf(sv.kind) !== 'HIDDEN' && !(sv.live && stateOf(sv.kind) === 'LIVE'));
  const [allServices, setAllServices] = useState(false);
  const shownServices = allServices ? liveServices : liveServices.slice(0, 4);

  // Promotions of the restaurants (Admin → Bannerlar) and the latest news of the district.
  const [banners, setBanners] = useState<Banner[]>([]);
  const [news, setNews] = useState<BoardPost[]>([]);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      api.getCached<Banner[]>('/banners', 300_000).then((b) => alive && Array.isArray(b) && setBanners(b)).catch(() => {});
      if (newsOn) boardApi.feed('NEWS', { cityId: city?.id }).then((r) => alive && setNews(r.items.slice(0, 2))).catch(() => {});
      return () => {
        alive = false;
      };
    }, [newsOn, city?.id]),
  );

  const needLogin = (next: string) => router.push({ pathname: '/login', params: { next } });
  const openTaxi = (to?: SavedAddress | null) => {
    if (!client) return needLogin('/taxi');
    if (to) router.push({ pathname: '/taxi', params: { dstLat: String(to.latitude), dstLon: String(to.longitude), dstText: to.street || to.label || '' } });
    else router.push('/taxi');
  };
  /** A saved place → a ride there; not saved yet → the form that saves it. */
  const shortcut = (addr: SavedAddress | null, kind: 'home' | 'work') => {
    if (!client) return needLogin('/');
    if (addr) openTaxi(addr);
    else router.push({ pathname: '/delivery/profile/addresses', params: { new: kind } });
  };

  /** Icon tones on a light tile of the given colour. */
  const tones = (tile: string) => ({ primary: c.accent, accent: c.coral, detail: tile });
  const hasActive = !!data.taxi || data.delivery.length > 0;
  const sand = c.dark ? '#3a2a14' : '#fff1de';
  const sandInk = c.dark ? '#ffd9a0' : '#8a5a00';
  const cardShadow = c.dark ? {} : { shadowColor: '#0a2a20', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 3 };
  const head = { fontFamily: font.h800, fontSize: 17, color: c.ink } as const;
  const more = [{ color: c.accent, fontSize: 13.5 }, w(800)] as const;

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: 16 }}>
          {/* Where the client is, and the language. */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center' }}>
              <PinIcon color={c.accent} size={18} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[{ color: c.muted, fontSize: 12.5 }, w(700)]}>{L('Siz shu yerdasiz', 'Вы здесь')}</Text>
              <Text style={{ fontFamily: font.h800, fontSize: 16, color: c.ink }} numberOfLines={1}>
                {city ? cityName(city, ru ? 'ru' : 'uz') : 'Tarvuz'}
              </Text>
            </View>
            <Press style={{ height: 44, minWidth: 44, paddingHorizontal: 12, borderRadius: 22, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }} onPress={() => setLocale(ru ? 'uz' : ('ru' as Locale))} accessibilityLabel={L('Til', 'Язык')}>
              <Text style={[{ color: c.ink, fontSize: 13 }, w(800)]}>{locale.toUpperCase()}</Text>
            </Press>
          </View>

          {hasActive && (
            <View style={{ gap: 8, marginTop: 12 }}>
              {data.taxi && (
                <Active
                  icon={<CarIcon size={24} {...onColor(GREEN)} />}
                  title={stateText(data.taxi.state_kind, ru)}
                  sub={[data.taxi.car, data.taxi.car_number].filter(Boolean).join(' · ') || L('Taksi', 'Такси')}
                  onPress={() => router.push({ pathname: '/taxi/[id]', params: { id: String(data.taxi!.order_id) } })}
                />
              )}
              {data.delivery.map((o) => (
                <Active
                  key={o.id}
                  icon={<ScooterIcon size={24} {...onColor(GREEN)} />}
                  title={t(`orders.status.${o.status}` as TranslationKey)}
                  sub={o.partner.name}
                  onPress={() => router.push({ pathname: '/delivery/orders/[id]', params: { id: o.id } })}
                />
              ))}
            </View>
          )}

          {/* The two main services, side by side: a picture, a name, one line. */}
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 14 }}>
            {taxiOn && (
              <Press sink={0.97} onPress={() => openTaxi()} accessibilityRole="button" style={{ flex: 1, height: 112, borderRadius: 24, backgroundColor: c.okBg, padding: 14, overflow: 'hidden' }}>
                <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 18 }}>{L('Taksi', 'Такси')}</Text>
                <Text style={[{ color: c.accent, fontSize: 12.5, marginTop: 2, maxWidth: '62%' }, w(700)]} numberOfLines={1}>
                  {L('Shahar bo‘ylab', 'По городу')}
                </Text>
                <View style={{ position: 'absolute', right: 6, bottom: 6 }}>
                  <TaxiArt width={104} glass={c.dark ? '#0d3a2d' : '#0a4f3c'} />
                </View>
              </Press>
            )}
            {deliveryOn && (
              <Press sink={0.97} onPress={() => router.push('/delivery')} accessibilityRole="button" style={{ flex: 1, height: 112, borderRadius: 24, backgroundColor: sand, padding: 14, overflow: 'hidden' }}>
                <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 18 }}>{L('Yetkazish', 'Доставка')}</Text>
                <Text style={[{ color: sandInk, fontSize: 12.5, lineHeight: 16, marginTop: 2, maxWidth: '62%' }, w(700)]} numberOfLines={2}>
                  {data.lastDelivery ? `${L('Yana', 'Снова')}: ${data.lastDelivery.partner.name}` : L('Taom va mahsulotlar', 'Еда и товары')}
                </Text>
                <View style={{ position: 'absolute', right: 8, bottom: 4 }}>
                  <BagArt width={62} />
                </View>
              </Press>
            )}
          </View>

          {/* "Where to?" with the saved places right under it: a ride home is one tap. */}
          {taxiOn && (
            <View style={[{ borderRadius: 24, backgroundColor: c.card, marginTop: 12, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4 }, cardShadow]}>
              <Press sink={0.985} onPress={() => router.push('/search')} accessibilityRole="search" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 56, borderRadius: 18, backgroundColor: c.surface, paddingHorizontal: 12 }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                  <SearchIcon color="#fff" />
                </View>
                <Text style={{ fontFamily: font.h800, fontSize: 18, color: c.ink, flex: 1 }} numberOfLines={1}>
                  {L('Qayerga boramiz?', 'Куда поедем?')}
                </Text>
                <ChevronRightIcon color={c.muted} />
              </Press>
              <Saved icon={<HomeIcon color={c.accent} size={18} />} title={L('Uy', 'Дом')} sub={data.home ? data.home.street || data.home.label || '' : L('Manzil qo‘shish', 'Добавить адрес')} onPress={() => shortcut(data.home, 'home')} line />
              <Saved icon={<PinIcon color={c.accent} size={16} />} title={L('Ish', 'Работа')} sub={data.work ? data.work.street || data.work.label || '' : L('Manzil qo‘shish', 'Добавить адрес')} onPress={() => shortcut(data.work, 'work')} />
            </View>
          )}

          {santaOn && (
            <Press
              sink={0.985}
              onPress={() => router.push({ pathname: '/market/job-new', params: { kind: 'USTA', category: 'santa' } })}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 80, borderRadius: 24, padding: 14, marginTop: 12, backgroundColor: c.hotBg, borderWidth: 1, borderColor: c.dark ? 'rgba(255,140,166,0.25)' : '#ffd0da', overflow: 'hidden' }}
            >
              <Snow color={c.dark ? 'rgba(255,255,255,0.10)' : '#ffffff'} />
              <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: SANTA, alignItems: 'center', justifyContent: 'center' }}>
                <SantaIcon size={36} {...onColor(SANTA)} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 15.5, lineHeight: 20 }} numberOfLines={2}>
                  {L('Qorboboni chaqirish', 'Вызвать Деда Мороза')}
                </Text>
                <Text style={[{ color: c.hotInk, fontSize: 12.5, lineHeight: 17, marginTop: 3 }, w(700)]} numberOfLines={2}>
                  {L('Uyingizga keladi, bolalarni tabriklaydi', 'Придёт домой и поздравит детей')}
                </Text>
              </View>
              <ChevronRightIcon color={c.hotInk} />
            </Press>
          )}

          {/* Services: four at once, the rest behind "all". Each is an icon and a name, nothing to read. */}
          {liveServices.length > 0 && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 10 }}>
                <Text style={head}>{L('Xizmatlar', 'Услуги')}</Text>
                {liveServices.length > 4 && (
                  <Press onPress={() => setAllServices(!allServices)} hitSlop={12}>
                    <Text style={more}>{allServices ? L('Yig‘ish', 'Свернуть') : L('Hammasi', 'Все')}</Text>
                  </Press>
                )}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {shownServices.map((sv) => {
                  const Icon = serviceIcon[sv.kind];
                  return (
                    <Press key={sv.kind} sink={0.97} onPress={() => router.push(sv.live as never)} accessibilityRole="button" style={{ flexBasis: '45%', flexGrow: 1, maxWidth: '48.6%', minHeight: 60, borderRadius: 18, backgroundColor: c.card, paddingVertical: 10, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center' }}>
                        <Icon size={28} {...tones(c.okBg)} />
                      </View>
                      <Text style={[{ color: c.ink, fontSize: 14, lineHeight: 18, flex: 1 }, w(800)]} numberOfLines={2}>
                        {sv.title[i]}
                      </Text>
                    </Press>
                  );
                })}
              </View>
            </>
          )}

          {/* The news of the district, with the restaurants' promotions as its picture strip. */}
          {(newsOn || banners.length > 0) && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 10 }}>
                <Text style={head}>{L('Yangiliklar', 'Новости')}</Text>
                {newsOn && (
                  <Press onPress={() => router.navigate({ pathname: '/board', params: { kind: 'NEWS' } })} hitSlop={12}>
                    <Text style={more}>{L('Hammasi', 'Все')}</Text>
                  </Press>
                )}
              </View>
              {banners.length > 0 && <PromoBanners banners={banners} locale={locale} />}
              {news.map((p) => (
                <Press key={p.id} sink={0.985} onPress={() => router.push({ pathname: '/board/post/[id]', params: { id: p.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, backgroundColor: c.card, padding: 12, marginTop: 10 }}>
                  <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center' }}>
                    <NewsIcon size={26} {...tones(c.okBg)} />
                  </View>
                  <Text style={[{ color: c.ink, fontSize: 14.5, lineHeight: 19, flex: 1 }, w(700)]} numberOfLines={2}>
                    {p.title}
                  </Text>
                  <ChevronRightIcon color={c.muted} />
                </Press>
              ))}
            </>
          )}

          {placesOn && (
            <Row icon={<PlacesIcon size={28} {...tones(c.okBg)} />} title={L('Yaqin joylar', 'Места рядом')} sub={L('Kafe, do‘kon, dorixona', 'Кафе, магазины, аптеки')} onPress={() => router.push('/search')} top={22} />
          )}
        </View>

        {soonServices.length > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 24, marginBottom: 10, paddingHorizontal: 16 }}>
            <Text style={{ fontFamily: font.h800, fontSize: 15, color: c.ink }}>{L('Tez kunda', 'Скоро')}</Text>
            <Text style={[{ color: c.muted, fontSize: 13 }, w(600)]}>{L('yangi xizmatlar', 'новые услуги')}</Text>
          </View>
        )}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16 }}>
          {soonServices.map((sv) => {
              const Icon = serviceIcon[sv.kind];
              return (
                <Press
                  key={sv.kind}
                  onPress={() => router.push({ pathname: '/service/[kind]', params: { kind: sv.kind } })}
                  style={{ flexBasis: '45%', flexGrow: 1, borderRadius: 18, backgroundColor: c.card, paddingVertical: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                >
                  <Icon size={28} {...tones(c.card)} />
                  <Text style={[{ color: c.ink, fontSize: 13.5, flex: 1 }, w(800)]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                    {sv.title[i]}
                  </Text>
                </Press>
              );
            })}
        </View>
        {/* For the people who do the work: masters, drivers, machinery owners. */}
        <View style={{ paddingHorizontal: 16 }}>
          <Row icon={<WrenchIcon size={28} {...tones(c.okBg)} />} title={L('Tarvuz bilan ishlang', 'Работайте с Tarvuz')} sub={L('Usta, haydovchi, texnika egasi', 'Мастер, водитель, владелец техники')} onPress={() => router.push('/pro')} top={12} />
        </View>
      </ScrollView>
      <MainNav active="home" />
    </View>
  );
}

/** One saved place under "where to?". `line` draws the hair line above it. */
function Saved({ icon, title, sub, onPress, line }: { icon: ReactNode; title: string; sub: string; onPress: () => void; line?: boolean }) {
  const { c } = useTheme();
  return (
    <Press sink={0.985} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 4, marginTop: line ? 6 : 0, borderTopWidth: line ? 0 : 1, borderTopColor: c.line }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[{ color: c.ink, fontSize: 15 }, w(800)]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[{ color: c.muted, fontSize: 12.5 }, w(600)]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <ChevronRightIcon color={c.muted} />
    </Press>
  );
}

/** A whole-width row that opens something: an icon, a name, one line, an arrow. */
function Row({ icon, title, sub, onPress, top }: { icon: ReactNode; title: string; sub: string; onPress: () => void; top: number }) {
  const { c } = useTheme();
  return (
    <Press sink={0.985} onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, borderRadius: 20, backgroundColor: c.card, paddingVertical: 10, paddingHorizontal: 12, marginTop: top }}>
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[{ color: c.ink, fontSize: 15 }, w(800)]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[{ color: c.muted, fontSize: 12.5 }, w(600)]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <ChevronRightIcon color={c.muted} />
    </Press>
  );
}

/** An order that is running now: one line of status, a tap opens it. */
function Active({ icon, title, sub, onPress }: { icon: ReactNode; title: string; sub: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Press sink={0.985} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 20, backgroundColor: c.okBg }}>
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.crust, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[{ color: c.ink, fontSize: 15 }, w(800)]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[{ color: c.muted, fontSize: 13 }, w(600)]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <ChevronRightIcon color={c.accent} />
    </Press>
  );
}
