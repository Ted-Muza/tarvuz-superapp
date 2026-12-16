import { Href, router } from 'expo-router';
import { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/go/lib/auth-context';
import { Locale, useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { ChevronRightIcon, PersonIcon } from '@/go/ui/icons';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { CarIcon, CraneIcon, MegaphoneIcon, RoadIcon, ScooterIcon, TruckIcon, WrenchIcon } from '@/icons';
import { ServiceKind, services } from '@/services';

const serviceIcon: Record<ServiceKind, (p: { color: string; size?: number }) => ReactNode> = {
  usta: WrenchIcon,
  yuk: TruckIcon,
  texnika: CraneIcon,
  shaharlararo: RoadIcon,
  elonlar: MegaphoneIcon,
};

/** The super app's home: taxi and delivery (working) on top, the stage 2 services below. */
export default function Home() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { client } = useAuth();
  const { locale, setLocale } = useLocale();
  const L = (uz: string, ru: string) => (locale === 'ru' ? ru : uz);
  const i = locale === 'ru' ? 1 : 0;

  /** Taxi needs an account; delivery asks for it itself at checkout, the service screens do not. */
  const open = (href: Href, needsLogin = false) => {
    if (needsLogin && !client) router.push({ pathname: '/login', params: { next: String(href) } });
    else router.push(href);
  };

  const pill = { height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: c.surface, alignItems: 'center' as const, justifyContent: 'center' as const, flexDirection: 'row' as const, gap: 6 };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 28, paddingHorizontal: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: font.h800, fontSize: 24, letterSpacing: 0.5, color: c.accent }}>TARVUZ</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Press style={pill} onPress={() => setLocale(locale === 'ru' ? 'uz' : ('ru' as Locale))}>
            <Text style={[{ color: c.ink, fontSize: 13 }, w(800)]}>{locale.toUpperCase()}</Text>
          </Press>
          <Press style={pill} onPress={() => (client ? router.push('/delivery/profile') : router.push('/login'))} accessibilityLabel={L('Profil', 'Профиль')}>
            <PersonIcon color={c.ink} size={18} />
            <Text style={[{ color: c.ink, fontSize: 13 }, w(800)]} numberOfLines={1}>
              {client ? client.firstName || L('Profil', 'Профиль') : L('Kirish', 'Войти')}
            </Text>
          </Press>
        </View>
      </View>

      <Text style={{ fontFamily: font.h800, fontSize: 22, lineHeight: 29, color: c.ink, marginTop: 22, marginBottom: 14 }}>
        {L('Bugun nima kerak?', 'Что нужно сегодня?')}
      </Text>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Hero
          bg={c.crust}
          title={L('Taksi', 'Такси')}
          sub={L('Komfort va biznes', 'Комфорт и бизнес')}
          icon={<CarIcon color="#fff" size={34} />}
          onPress={() => open('/taxi', true)}
        />
        <Hero
          bg="#e8194b"
          title={L('Yetkazish', 'Доставка')}
          sub={L('Taom va mahsulotlar', 'Еда и продукты')}
          icon={<ScooterIcon color="#fff" size={34} />}
          onPress={() => open('/delivery')}
        />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 26, marginBottom: 10 }}>
        <Text style={{ fontFamily: font.h800, fontSize: 16, color: c.ink }}>{L('Xizmatlar', 'Услуги')}</Text>
        <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: c.okBg }}>
          <Text style={[{ color: c.accent, fontSize: 11.5 }, w(800)]}>{L('Tez kunda', 'Скоро')}</Text>
        </View>
      </View>

      <View style={{ borderRadius: 20, backgroundColor: c.surface, overflow: 'hidden' }}>
        {services.map((sv, n) => {
          const Icon = serviceIcon[sv.kind];
          return (
            <Press
              key={sv.kind}
              sink={0.985}
              onPress={() => open({ pathname: '/service/[kind]', params: { kind: sv.kind } })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 14, borderTopWidth: n ? 1 : 0, borderTopColor: c.line }}
            >
              <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
                <Icon color={c.accent} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[{ color: c.ink, fontSize: 15.5 }, w(800)]}>{sv.title[i]}</Text>
                <Text style={[{ color: c.muted, fontSize: 13, marginTop: 1 }, w(600)]} numberOfLines={1}>
                  {sv.sub[i]}
                </Text>
              </View>
              <ChevronRightIcon color={c.muted} />
            </Press>
          );
        })}
      </View>
    </ScrollView>
  );
}

function Hero({ bg, title, sub, icon, onPress }: { bg: string; title: string; sub: string; icon: ReactNode; onPress: () => void }) {
  return (
    <Press onPress={onPress} sink={0.96} style={{ flex: 1, minHeight: 150, borderRadius: 24, padding: 16, backgroundColor: bg, justifyContent: 'space-between' }}>
      <View style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View>
        <Text style={{ color: '#fff', fontFamily: font.h800, fontSize: 17 }}>{title}</Text>
        <Text style={[{ color: '#fff', opacity: 0.85, fontSize: 12.5, marginTop: 3 }, w(600)]}>{sub}</Text>
      </View>
    </Press>
  );
}
