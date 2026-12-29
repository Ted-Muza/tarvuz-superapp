import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/go/lib/theme-context';
import { BoxIcon, HomeIcon, PersonIcon } from '@/go/ui/icons';
import { Press } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';
import { NewsIcon } from './icons';
import { useL } from './l';

/**
 * The super app's own bottom bar: Home, Orders (every service in one list), the news of the district, Profile. Orders sits here and not behind a
 * menu because past and running orders are what people come back for; promotions get no tab.
 */
export default function MainNav({ active }: { active: 'home' | 'orders' | 'news' | 'profile' }) {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const L = useL();
  const items = [
    { key: 'home', label: L('Asosiy', 'Главная'), Icon: HomeIcon, go: () => router.navigate('/') },
    { key: 'orders', label: L('Buyurtmalar', 'Заказы'), Icon: BoxIcon, go: () => router.navigate('/orders') },
    { key: 'news', label: L('Yangiliklar', 'Новости'), Icon: ({ color }: { active?: boolean; color: string }) => <NewsIcon size={24} primary={color} accent={color} detail={c.card} />, go: () => router.navigate({ pathname: '/board', params: { kind: 'NEWS' } }) },
    { key: 'profile', label: L('Profil', 'Профиль'), Icon: PersonIcon, go: () => router.navigate('/delivery/profile') },
  ];
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.card, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 10) }}>
      {items.map(({ key, label, Icon, go }) => {
        const on = key === active;
        return (
          <Press key={key} onPress={on ? undefined : go} style={{ flex: 1, alignItems: 'center', gap: 2 }} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            {/* where we are now: a filled pill under the icon and a bold label */}
            <View style={{ width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.okBg : 'transparent' }}>
              <Icon active={on} color={on ? c.accent : c.muted} />
            </View>
            <Text style={[{ fontSize: 12, color: on ? c.accent : c.muted }, w(on ? 800 : 600)]}>{label}</Text>
          </Press>
        );
      })}
    </View>
  );
}
