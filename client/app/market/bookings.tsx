import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Text, View } from 'react-native';
import { ApiError } from '@/go/lib/api';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { w } from '@/go/ui/theme';
import { BOOKING_STATUS, marketApi, MyBooking, sum } from '@/market';
import { dayHourText, Stars, StatusPill } from '@/market-ui';
import { Body, Button, Card, ErrorText, Label, Screen } from '@/ui';

/** The client's bookings of machinery and trip seats. */
export default function Bookings() {
  const { c } = useTheme();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [list, setList] = useState<MyBooking[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');
  const load = useCallback(() => marketApi.myBookings().then((b) => (setList(b), setError(null))).catch((e) => (setList([]), fail(e))), []);
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, 15000);
      return () => clearInterval(timer);
    }, [load]),
  );
  const act = (fn: () => Promise<unknown>) => fn().then(load).catch(fail);

  return (
    <Screen>
      <Stack.Screen options={{ title: L('Mening bronlarim', 'Мои брони') }} />
      {list == null && <ActivityIndicator color={c.accent} style={{ marginTop: 30 }} />}
      {list?.length === 0 && !error && <Body muted>{L('Hali bron yo‘q.', 'Броней пока нет.')}</Body>}
      <ErrorText>{error}</ErrorText>
      {list?.map((b) => {
        const trip = b.listing.kind === 'TRIP';
        const live = b.status === 'PENDING' || b.status === 'CONFIRMED';
        return (
          <Card key={b.id} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text numberOfLines={1} style={[{ color: c.ink, fontSize: 15.5, flex: 1 }, w(800)]}>{trip ? `${b.listing.fromPlace} → ${b.listing.toPlace}` : b.listing.title}</Text>
              <StatusPill text={BOOKING_STATUS[b.status][ru ? 1 : 0]} tone={b.status === 'PENDING' ? 'wait' : b.status === 'CONFIRMED' || b.status === 'DONE' ? 'ok' : 'off'} />
            </View>
            <Label>{`${dayHourText(b.startAt, ru)} · ${trip ? `${b.seats} ${L('o‘rin', 'мест')}` : `${b.hours} ${L('soat', 'ч')}`}`}</Label>
            {!!b.pickup && <Label>{b.pickup}</Label>}
            <Text style={[{ color: c.accent, fontSize: 14.5 }, w(800)]}>{sum(b.total)}</Text>
            {b.executor && <Label>{`${b.executor.name}${b.executor.vehicle ? ` · ${b.executor.vehicle}` : ''}`}</Label>}
            {b.status === 'CONFIRMED' && !!b.executor?.phone && <Button title={`${L('Qo‘ng‘iroq', 'Позвонить')} · ${b.executor.phone}`} onPress={() => Linking.openURL(`tel:${b.executor!.phone}`)} style={{ height: 46 }} />}
            {live && (
              <Button
                title={L('Bekor qilish', 'Отменить')}
                kind="danger"
                style={{ height: 46 }}
                onPress={() =>
                  Alert.alert(L('Bron bekor qilinsinmi?', 'Отменить бронь?'), undefined, [
                    { text: L('Yo‘q', 'Нет'), style: 'cancel' },
                    { text: L('Ha', 'Да'), onPress: () => act(() => marketApi.cancelBooking(b.id)) },
                  ])
                }
              />
            )}
            {b.status === 'DONE' && b.rating == null && <Stars onRate={(n) => act(() => marketApi.rateBooking(b.id, n))} />}
            {b.status === 'DONE' && b.rating != null && <Label>{`${L('Bahoyingiz', 'Ваша оценка')}: ${b.rating}★`}</Label>}
          </Card>
        );
      })}
    </Screen>
  );
}
