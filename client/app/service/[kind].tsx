import { Stack, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { font, w } from '@/go/ui/theme';
import { serviceByKind } from '@/services';
import { Body, Card, Screen, Title } from '@/ui';

/** A stage 2 service before its launch: what it will offer, how an order goes and how the price is set. Nothing can be ordered yet. */
export default function Service() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const { c } = useTheme();
  const { locale } = useLocale();
  const i = locale === 'ru' ? 1 : 0;
  const info = serviceByKind(kind);
  if (!info) return <Screen><Body muted>—</Body></Screen>;

  return (
    <Screen>
      <Stack.Screen options={{ title: info.title[i] }} />
      <View style={{ borderRadius: 24, padding: 20, backgroundColor: c.crust, gap: 8 }}>
        <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.16)' }}>
          <Text style={[{ color: '#fff', fontSize: 12 }, w(800)]}>{i ? 'Скоро' : 'Tez kunda'}</Text>
        </View>
        <Text style={{ color: '#fff', fontFamily: font.h800, fontSize: 22 }}>{info.title[i]}</Text>
        <Text style={[{ color: '#fff', opacity: 0.85, fontSize: 14 }, w(600)]}>{info.sub[i]}</Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {info.categories.map((cat) => (
          <View key={cat[0]} style={{ paddingHorizontal: 13, paddingVertical: 8, borderRadius: 14, backgroundColor: c.surface }}>
            <Text style={[{ color: c.ink, fontSize: 13.5 }, w(700)]}>{cat[i]}</Text>
          </View>
        ))}
      </View>

      <Card style={{ gap: 14 }}>
        <Title size={15}>{i ? 'Как это работает' : 'Qanday ishlaydi'}</Title>
        {info.steps.map((step, n) => (
          <View key={n} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: c.accent, fontFamily: font.h800, fontSize: 12 }}>{n + 1}</Text>
            </View>
            <Body style={{ flex: 1 }}>{step[i]}</Body>
          </View>
        ))}
      </Card>

      <Card style={{ backgroundColor: c.okBg }}>
        <Body style={{ color: c.accent }}>{info.price[i]}</Body>
      </Card>
    </Screen>
  );
}
