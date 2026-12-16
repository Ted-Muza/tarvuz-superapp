import { router } from 'expo-router';
import { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RindStripes, Seeds } from '@/brand';
import { useAuth } from '@/go/lib/auth-context';
import { Locale, TranslationKey, useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { ChevronRightIcon, ClockIcon, HomeIcon, PinIcon, SearchIcon } from '@/go/ui/icons';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { SavedAddress, useHomeData } from '@/home-data';
import { CarIcon, CraneIcon, MegaphoneIcon, RoadIcon, ScooterIcon, TruckIcon, WrenchIcon } from '@/icons';
import MainNav from '@/MainNav';
import { ServiceKind, services } from '@/services';
import { stateText } from '@/taxiApi';

const serviceIcon: Record<ServiceKind, (p: { color: string; size?: number }) => ReactNode> = {
  usta: WrenchIcon,
  yuk: TruckIcon,
  texnika: CraneIcon,
  shaharlararo: RoadIcon,
  elonlar: MegaphoneIcon,
};

function greeting(ru: boolean): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return ru ? 'Доброе утро' : 'Xayrli tong';
  if (h >= 11 && h < 17) return ru ? 'Добрый день' : 'Xayrli kun';
  if (h >= 17 && h < 23) return ru ? 'Добрый вечер' : 'Xayrli kech';
  return ru ? 'Доброй ночи' : 'Xayrli tun';
}

/**
 * The super app's home. Its order follows what people do in such apps (docs/design.md):
 * 1. orders running now — their status without opening a service;
 * 2. one search over everything, for those who start from "what", not "which service";
 * 3. the two services almost everyone uses, big and always in the same place;
 * 4. personal shortcuts (a ride home, the last order again);
 * 5. the services that are not launched yet — one quiet row, not half of the screen.
 */
export default function Home() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { client } = useAuth();
  const { locale, setLocale, t } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const i = ru ? 1 : 0;
  const data = useHomeData();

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
          <Text style={{ fontFamily: font.h800, fontSize: 24, lineHeight: 31, color: c.ink, marginTop: 2 }}>{L('Nima kerak?', 'Что нужно?')}</Text>

          <Press sink={0.985} onPress={() => router.push('/search')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, borderRadius: 18, backgroundColor: c.surface, paddingHorizontal: 16, marginTop: 14 }}>
            <SearchIcon color={c.muted} />
            <Text style={[{ color: c.muted, fontSize: 15, flex: 1 }, w(600)]} numberOfLines={1}>
              {L('Manzil, taom yoki do‘kon', 'Адрес, блюдо или магазин')}
            </Text>
          </Press>

          {hasActive && (
            <View style={{ gap: 8, marginTop: 14 }}>
              {data.taxi && (
                <Active
                  icon={<CarIcon color="#fff" size={22} />}
                  title={stateText(data.taxi.state_kind, ru)}
                  sub={[data.taxi.car, data.taxi.car_number].filter(Boolean).join(' · ') || L('Taksi', 'Такси')}
                  onPress={() => router.push({ pathname: '/taxi/[id]', params: { id: String(data.taxi!.order_id) } })}
                />
              )}
              {data.delivery.map((o) => (
                <Active
                  key={o.id}
                  icon={<ScooterIcon color="#fff" size={22} />}
                  title={t(`orders.status.${o.status}` as TranslationKey)}
                  sub={o.partner.name}
                  onPress={() => router.push({ pathname: '/delivery/orders/[id]', params: { id: o.id } })}
                />
              ))}
            </View>
          )}

          <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
            <Hero bg="#0a4f3c" pattern={<RindStripes />} icon={<CarIcon color="#fff" size={30} />} title={L('Taksi', 'Такси')} sub={L('Qayerga boramiz?', 'Куда едем?')} onPress={() => openTaxi()} />
            <Hero bg="#e8194b" pattern={<Seeds />} icon={<ScooterIcon color="#fff" size={30} />} title={L('Yetkazish', 'Доставка')} sub={L('Taom va mahsulotlar', 'Еда и продукты')} onPress={() => router.push('/delivery')} />
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} style={{ marginTop: 14 }}>
          <Chip icon={<HomeIcon color={c.accent} size={18} />} title={L('Uyga', 'Домой')} sub={data.home ? L('taksi', 'такси') : L('manzil qo‘shish', 'добавить адрес')} onPress={() => shortcut(data.home, 'home')} />
          <Chip icon={<PinIcon color={c.accent} size={16} />} title={L('Ishga', 'На работу')} sub={data.work ? L('taksi', 'такси') : L('manzil qo‘shish', 'добавить адрес')} onPress={() => shortcut(data.work, 'work')} />
          {data.lastDelivery && (
            <Chip icon={<ClockIcon color={c.accent} size={16} />} title={data.lastDelivery.partner.name} sub={L('yana buyurtma', 'заказать снова')} onPress={() => router.push('/delivery/orders')} />
          )}
        </ScrollView>

        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 26, marginBottom: 10, paddingHorizontal: 16 }}>
          <Text style={{ fontFamily: font.h800, fontSize: 15, color: c.ink }}>{L('Tez kunda', 'Скоро')}</Text>
          <Text style={[{ color: c.muted, fontSize: 13 }, w(600)]}>{L('yangi xizmatlar', 'новые услуги')}</Text>
        </View>
        {/* All five at once (three and two): a sideways row hid the last two behind the edge of the screen. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16 }}>
          {services.map((sv) => {
            const Icon = serviceIcon[sv.kind];
            return (
              <Press
                key={sv.kind}
                onPress={() => router.push({ pathname: '/service/[kind]', params: { kind: sv.kind } })}
                style={{ flexBasis: '30%', flexGrow: 1, minHeight: 92, borderRadius: 20, backgroundColor: c.surface, padding: 14, justifyContent: 'space-between', gap: 12 }}
              >
                <Icon color={c.muted} size={26} />
                <Text style={[{ color: c.ink, fontSize: 13.5, lineHeight: 17 }, w(800)]} numberOfLines={2}>
                  {sv.title[i]}
                </Text>
              </Press>
            );
          })}
        </View>
      </ScrollView>
      <MainNav active="home" />
    </View>
  );
}

function Hero({ bg, pattern, icon, title, sub, onPress }: { bg: string; pattern: ReactNode; icon: ReactNode; title: string; sub: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} sink={0.96} style={{ flex: 1, height: 168, borderRadius: 28, padding: 16, backgroundColor: bg, justifyContent: 'space-between', overflow: 'hidden' }}>
      {pattern}
      <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View>
        <Text style={{ color: '#fff', fontFamily: font.h800, fontSize: 18 }}>{title}</Text>
        <Text style={[{ color: '#fff', fontSize: 13, marginTop: 3 }, w(700)]}>{sub}</Text>
      </View>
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

function Chip({ icon, title, sub, onPress }: { icon: ReactNode; title: string; sub: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Press onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingLeft: 10, paddingRight: 16, borderRadius: 18, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, maxWidth: 220 }}>
      <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flexShrink: 1 }}>
        <Text style={[{ color: c.ink, fontSize: 14 }, w(800)]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[{ color: c.muted, fontSize: 12 }, w(600)]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </Press>
  );
}
