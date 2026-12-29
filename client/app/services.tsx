import { router, Stack } from 'expo-router';
import { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { ChevronRightIcon } from '@/go/ui/icons';
import { Press } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';
import { BatteryIcon, CraneIcon, IconProps, MegaphoneIcon, NewsIcon, RoadIcon, SantaIcon, TruckIcon, WheelIcon, WrenchIcon } from '@/icons';
import { useServiceStates } from '@/service-states';
import { ServiceKind, services } from '@/services';

export const serviceIcon: Record<ServiceKind, (p: IconProps) => ReactNode> = {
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
/** The order of the services everywhere they are listed. */
export const SERVICE_ORDER: ServiceKind[] = ['usta', 'yuk', 'texnika', 'shaharlararo', 'hushyor', 'quvvat', 'qorbobo', 'elonlar', 'yangiliklar'];

/**
 * Every service of the town in one list (the agreed screen "U1"): an icon, a name, one line of what it is, an arrow.
 * A service staff switched to "soon" is shown too, marked, and opens its description; a hidden one is not shown.
 */
export default function Services() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const i = ru ? 1 : 0;
  const stateOf = useServiceStates();
  const list = services.filter((sv) => stateOf(sv.kind) !== 'HIDDEN').sort((x, y) => SERVICE_ORDER.indexOf(x.kind) - SERVICE_ORDER.indexOf(y.kind));

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <Stack.Screen options={{ title: ru ? 'Услуги' : 'Xizmatlar' }} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: Math.max(insets.bottom, 48) + 24 }}>
        {list.map((sv) => {
          const Icon = serviceIcon[sv.kind];
          const live = !!sv.live && stateOf(sv.kind) === 'LIVE';
          return (
            <Press
              key={sv.kind}
              sink={0.985}
              onPress={() => (live ? router.push(sv.live as never) : router.push({ pathname: '/service/[kind]', params: { kind: sv.kind } }))}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, borderRadius: 22, backgroundColor: c.card, paddingVertical: 12, paddingHorizontal: 14 }}
            >
              <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={30} primary={c.accent} accent={c.coral} detail={c.okBg} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[{ color: c.ink, fontSize: 16.5, flexShrink: 1 }, w(800)]} numberOfLines={1}>
                    {sv.title[i]}
                  </Text>
                  {!live && (
                    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: c.warnBg }}>
                      <Text style={[{ color: c.warnInk, fontSize: 11.5 }, w(800)]}>{ru ? 'Скоро' : 'Tez kunda'}</Text>
                    </View>
                  )}
                </View>
                <Text style={[{ color: c.muted, fontSize: 13.5, lineHeight: 18, marginTop: 2 }, w(600)]} numberOfLines={2}>
                  {sv.sub[i]}
                </Text>
              </View>
              <ChevronRightIcon color={c.muted} />
            </Press>
          );
        })}
      </ScrollView>
    </View>
  );
}
