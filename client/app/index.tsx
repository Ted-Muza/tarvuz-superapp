import { Redirect, router } from 'expo-router';
import { IS_PRO } from '@/config';
import { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RindStripes, Seeds, Snow } from '@/brand';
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
const RED = '#e8194b';
/** Father Frost's own red, on the plate under his icon. The button itself is light, so delivery stays the one solid red block. */
const SANTA = '#b3122f';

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
 * The super app's home, built around the taxi: it is what people here need several times a day, delivery once or twice
 * (docs/design.md). From the top:
 * 1. orders running now — their status without opening a service;
 * 2. the taxi block: "where to?", a ride home / to work in one tap, a ride without an address;
 * 3. in the New Year season, one festive button: call Father Frost home;
 * 4. delivery and places — the second line;
 * 5. the services that work (classifieds, news), then the ones not launched yet — a quiet grid at the bottom.
 */
export default function Root() {
  return IS_PRO ? <Redirect href="/pro" /> : <Home />;
}

function Home() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { client } = useAuth();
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
  // Father Frost is a season, not a tile: while staff keep it on, it is one festive button under the taxi.
  const santaOn = stateOf('qorbobo') === 'LIVE';
  const liveServices = services.filter((sv) => sv.kind !== 'qorbobo' && sv.live && stateOf(sv.kind) === 'LIVE');
  const soonServices = services.filter((sv) => sv.kind !== 'qorbobo' && stateOf(sv.kind) !== 'HIDDEN' && !(sv.live && stateOf(sv.kind) === 'LIVE'));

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

  const pill = { height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: c.surface, alignItems: 'center' as const, justifyContent: 'center' as const };
  /** Icon tones on a light tile of the given colour. */
  const tones = (tile: string) => ({ primary: c.accent, accent: c.coral, detail: tile });
  const hasActive = !!data.taxi || data.delivery.length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: font.h800, fontSize: 22, letterSpacing: 0.5, color: c.accent }}>TARVUZ</Text>
            <Press style={pill} onPress={() => setLocale(ru ? 'uz' : ('ru' as Locale))} accessibilityLabel={L('Til', 'Язык')}>
              <Text style={[{ color: c.ink, fontSize: 13 }, w(800)]}>{locale.toUpperCase()}</Text>
            </Press>
          </View>

          <Text style={[{ color: c.muted, fontSize: 14, marginTop: 20 }, w(700)]}>
            {greeting(ru)}
            {client?.firstName ? `, ${client.firstName}` : ''}
          </Text>
          <Text style={{ fontFamily: font.h800, fontSize: 24, lineHeight: 31, color: c.ink, marginTop: 2 }}>{taxiOn ? L('Qayerga boramiz?', 'Куда едем?') : L('Nima kerak?', 'Что нужно?')}</Text>

          {hasActive && (
            <View style={{ gap: 8, marginTop: 14 }}>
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

          {/* Taxi: the main block. A tap anywhere on it opens the taxi; the buttons inside take their own taps. */}
          {taxiOn && (
          <Press sink={0.99} onPress={() => openTaxi()} style={{ borderRadius: 30, backgroundColor: GREEN, padding: 16, marginTop: 14, overflow: 'hidden', gap: 14 }}>
            <RindStripes opacity={0.4} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
                <CarIcon size={32} {...onColor(GREEN)} />
              </View>
              <View>
                <Text style={{ color: '#fff', fontFamily: font.h800, fontSize: 19 }}>{L('Taksi', 'Такси')}</Text>
                <Text style={[{ color: '#fff', fontSize: 12.5, opacity: 0.9 }, w(700)]}>{L('Komfort va biznes', 'Комфорт и бизнес')}</Text>
              </View>
            </View>
            <Press sink={0.985} onPress={() => router.push('/search')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 54, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 16 }}>
              <SearchIcon color="#6b7671" />
              <Text style={[{ color: '#101413', fontSize: 16, flex: 1 }, w(800)]} numberOfLines={1}>
                {L('Qayerga?', 'Куда?')}
              </Text>
              <ChevronRightIcon color="#6b7671" />
            </Press>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Quick icon={<HomeIcon color="#fff" size={18} />} title={L('Uyga', 'Домой')} dim={!data.home} onPress={() => shortcut(data.home, 'home')} />
              <Quick icon={<PinIcon color="#fff" size={16} />} title={L('Ishga', 'На работу')} dim={!data.work} onPress={() => shortcut(data.work, 'work')} />
              <Quick icon={<CarIcon size={20} {...onColor(GREEN)} />} title="Ketdik" onPress={() => openTaxi()} />
            </View>
          </Press>
          )}

          {santaOn && (
            <Press
              sink={0.985}
              onPress={() => router.push({ pathname: '/market/job-new', params: { kind: 'USTA', category: 'santa' } })}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 84, borderRadius: 26, padding: 14, marginTop: 12, backgroundColor: c.hotBg, borderWidth: 1, borderColor: c.dark ? 'rgba(255,140,166,0.25)' : '#ffd0da', overflow: 'hidden' }}
            >
              <Snow color={c.dark ? 'rgba(255,255,255,0.10)' : '#ffffff'} />
              <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: SANTA, alignItems: 'center', justifyContent: 'center' }}>
                <SantaIcon size={36} {...onColor(SANTA)} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 16 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {L('Qorboboni chaqirish', 'Вызвать Деда Мороза')}
                </Text>
                <Text style={[{ color: c.hotInk, fontSize: 12.5, lineHeight: 17, marginTop: 3 }, w(700)]} numberOfLines={2}>
                  {L('Uyingizga keladi, bolalarni tabriklaydi', 'Придёт домой и поздравит детей')}
                </Text>
              </View>
              <ChevronRightIcon color={c.hotInk} />
            </Press>
          )}

          {/* The second line: delivery (used less often than the taxi) and places. */}
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
            {deliveryOn && (
            <Press onPress={() => router.push('/delivery')} sink={0.97} style={{ flex: 1.25, height: 128, borderRadius: 26, padding: 14, backgroundColor: RED, justifyContent: 'space-between', overflow: 'hidden' }}>
              <Seeds />
              <ScooterIcon size={40} {...onColor(RED)} />
              <View>
                <Text style={{ color: '#fff', fontFamily: font.h800, fontSize: 17 }}>{L('Yetkazish', 'Доставка')}</Text>
                <Text style={[{ color: '#fff', fontSize: 12.5 }, w(700)]} numberOfLines={1}>
                  {data.lastDelivery ? `${L('Yana', 'Снова')}: ${data.lastDelivery.partner.name}` : L('Taom va mahsulotlar', 'Еда и продукты')}
                </Text>
              </View>
            </Press>
            )}
            {placesOn && (
            <Press onPress={() => router.push('/search')} sink={0.97} style={{ flex: 1, height: 128, borderRadius: 26, padding: 14, backgroundColor: c.surface, justifyContent: 'space-between' }}>
              <PlacesIcon size={40} {...tones(c.surface)} />
              <View>
                <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 17 }}>{L('Joylar', 'Места')}</Text>
                <Text style={[{ color: c.muted, fontSize: 12.5 }, w(700)]} numberOfLines={1}>
                  {L('Dorixona, bozor', 'Аптека, базар')}
                </Text>
              </View>
            </Press>
            )}
          </View>
        </View>

        {/* Services that work: tiles of one height, two in a row; the name and the line under it are never cut. */}
        {liveServices.length > 0 && (
          <Text style={{ fontFamily: font.h800, fontSize: 16, color: c.ink, marginTop: 26, paddingHorizontal: 16 }}>{L('Xizmatlar', 'Услуги')}</Text>
        )}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16, marginTop: 12 }}>
          {liveServices.map((sv) => {
              const Icon = serviceIcon[sv.kind];
              return (
                <Press key={sv.kind} sink={0.97} onPress={() => router.push(sv.live as never)} style={{ flexBasis: '45%', flexGrow: 1, maxWidth: '48.4%', minHeight: 164, borderRadius: 26, backgroundColor: c.surface, paddingVertical: 14, paddingHorizontal: 12, gap: 12, justifyContent: 'space-between' }}>
                  <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon size={36} {...tones(c.card)} />
                  </View>
                  <View>
                    <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 15, lineHeight: 19 }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85}>
                      {sv.title[i]}
                    </Text>
                    <Text style={[{ color: c.muted, fontSize: 12.5, lineHeight: 17, marginTop: 3 }, w(700)]} numberOfLines={2}>
                      {sv.sub[i]}
                    </Text>
                  </View>
                </Press>
              );
            })}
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
                  style={{ flexBasis: '45%', flexGrow: 1, borderRadius: 18, backgroundColor: c.surface, paddingVertical: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                >
                  <Icon size={28} {...tones(c.surface)} />
                  <Text style={[{ color: c.ink, fontSize: 13.5, flex: 1 }, w(800)]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                    {sv.title[i]}
                  </Text>
                </Press>
              );
            })}
        </View>
        {/* For the people who do the work: masters, drivers, machinery owners. */}
        <Press onPress={() => router.push('/pro')} sink={0.98} style={{ marginHorizontal: 16, marginTop: 18, borderRadius: 20, borderWidth: 1, borderColor: c.line, padding: 14 }}>
          <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 14.5 }}>{L('Tarvuz bilan ishlang', 'Работайте с Tarvuz')}</Text>
          <Text style={[{ color: c.muted, fontSize: 13, marginTop: 3 }, w(600)]}>{L('Usta, haydovchi yoki texnika egasimisiz? Buyurtma oling', 'Мастер, водитель или владелец техники? Получайте заказы')}</Text>
        </Press>
      </ScrollView>
      <MainNav active="home" />
    </View>
  );
}

/** A one-tap ride inside the taxi block. `dim` = the place is not saved yet (the tap opens the form that saves it). */
function Quick({ icon, title, dim, onPress }: { icon: ReactNode; title: string; dim?: boolean; onPress: () => void }) {
  return (
    <Press onPress={onPress} style={{ flex: 1, height: 44, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.16)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, opacity: dim ? 0.7 : 1 }}>
      {icon}
      <Text style={[{ color: '#fff', fontSize: 13.5 }, w(800)]} numberOfLines={1}>
        {dim ? `+ ${title}` : title}
      </Text>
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
