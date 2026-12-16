import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { serviceByKind } from '@/services';
import { Button, Card, s, Screen } from '@/ui';

/** Services of stage 2 (masters, freight, machinery, intercity, classifieds): a "coming soon" page for now. */
export default function Service() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const info = serviceByKind(kind);

  return (
    <Screen>
      <Stack.Screen options={{ title: info?.title ?? '' }} />
      <Card style={{ gap: 8, alignItems: 'center', paddingVertical: 28 }}>
        <Text style={{ fontSize: 44 }}>{info?.glyph ?? '✨'}</Text>
        <Text style={s.h1}>{info ? `${info.title} · ${info.ru}` : 'Xizmat'}</Text>
        <Text style={[s.muted, { textAlign: 'center' }]}>{info?.about}</Text>
        <Text style={[s.body, { marginTop: 8 }]}>Tez kunda · Скоро</Text>
      </Card>
      <Button title="Bosh sahifa · На главную" kind="ghost" onPress={() => router.back()} />
    </Screen>
  );
}
