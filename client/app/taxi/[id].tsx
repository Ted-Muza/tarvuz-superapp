import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { font, w } from '@/go/ui/theme';
import { ApiError } from '@/http';
import { isFinal, stateText, taxiApi, TaxiOrder } from '@/taxiApi';
import { withTaxi } from '@/taxiSession';
import { Body, Button, Card, ErrorText, Label, Screen } from '@/ui';

/** A running taxi order: status every 5 seconds, driver and car, call the driver, cancel. */
export default function TaxiOrderStatus() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderId = Number(id);
  const { c } = useTheme();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [order, setOrder] = useState<TaxiOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const o = await withTaxi((t) => taxiApi.status(t, orderId));
        if (!alive) return;
        setOrder(o);
        setError(null);
        if (isFinal(o.state_kind)) return;
      } catch (e) {
        if (alive) setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');
      }
      if (alive) timer = setTimeout(tick, 5000);
    };
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [orderId]);

  const cancel = async () => {
    setBusy(true);
    try {
      await withTaxi((t) => taxiApi.cancel(t, orderId));
      setOrder((o) => (o ? { ...o, state_kind: 'aborted' } : o));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');
    } finally {
      setBusy(false);
    }
  };

  const kind = order?.state_kind ?? null;
  const done = isFinal(kind);
  // Once the client is in the car the trip is not cancelled from the app.
  const canCancel = !!order && !done && kind !== 'client_inside';

  return (
    <Screen>
      <View style={{ borderRadius: 24, padding: 20, gap: 6, backgroundColor: kind === 'aborted' ? c.hotBg : c.crust }}>
        <Text style={{ color: kind === 'aborted' ? c.hotInk : '#fff', fontFamily: font.h800, fontSize: 20, lineHeight: 27 }}>
          {order ? stateText(kind, ru) : L('Yuklanmoqda…', 'Загружаем…')}
        </Text>
        {order?.eta_min != null && <Text style={[{ color: '#fff', opacity: 0.9, fontSize: 15 }, w(700)]}>~{order.eta_min} {L('daqiqa', 'мин')}</Text>}
      </View>

      {!!order?.car && (
        <Card style={{ gap: 4 }}>
          <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 16 }}>{order.car_number}</Text>
          <Body>{order.car}</Body>
          {!!order.driver_name && <Label>{order.driver_name}</Label>}
        </Card>
      )}

      {!!order && (!!order.from || !!order.to) && (
        <Card style={{ gap: 10 }}>
          {!!order.from && (
            <View>
              <Label>{L('Qayerdan', 'Откуда')}</Label>
              <Body>{order.from}</Body>
            </View>
          )}
          {!!order.to && (
            <View>
              <Label>{L('Qayerga', 'Куда')}</Label>
              <Body>{order.to}</Body>
            </View>
          )}
          {order.sum != null && (
            <View>
              <Label>{L('Narx', 'Цена')}</Label>
              <Body>{Math.round(order.sum).toLocaleString('ru-RU')} so‘m</Body>
            </View>
          )}
        </Card>
      )}

      {!!order?.driver_phone && !done && <Button title={L('Haydovchiga qo‘ng‘iroq', 'Позвонить водителю')} onPress={() => Linking.openURL(`tel:${order.driver_phone}`)} />}
      <ErrorText>{error}</ErrorText>
      {canCancel && <Button title={L('Bekor qilish', 'Отменить заказ')} kind="danger" onPress={cancel} busy={busy} />}
      {done && <Button title={L('Bosh sahifa', 'На главную')} kind="ghost" onPress={() => router.replace('/')} />}
    </Screen>
  );
}
