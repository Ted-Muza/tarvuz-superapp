import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Text } from 'react-native';
import { useAuth, withTaxi } from '@/auth';
import { ApiError } from '@/http';
import { isFinal, stateText, taxiApi, TaxiOrder } from '@/taxiApi';
import { Button, Card, ErrorText, s, Screen } from '@/ui';

/** A running taxi order: status every 5 seconds, driver and car, call the driver, cancel. */
export default function TaxiOrderStatus() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderId = Number(id);
  const auth = useAuth();
  const [order, setOrder] = useState<TaxiOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const o = await withTaxi(auth, (t) => taxiApi.status(t, orderId));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const cancel = async () => {
    setBusy(true);
    try {
      await withTaxi(auth, (t) => taxiApi.cancel(t, orderId));
      setOrder((o) => (o ? { ...o, state_kind: 'aborted' } : o));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');
    } finally {
      setBusy(false);
    }
  };

  const kind = order?.state_kind ?? null;
  const canCancel = kind === null || kind === 'new_order' || kind === 'driver_assigned' || kind === 'car_at_place';

  return (
    <Screen>
      <Card style={{ gap: 6 }}>
        <Text style={s.h1}>{stateText(kind)}</Text>
        {order?.eta_min != null && <Text style={s.body}>~{order.eta_min} daqiqa · мин</Text>}
        {!!order?.from && <Text style={s.muted}>Qayerdan: {order.from}</Text>}
        {!!order?.to && <Text style={s.muted}>Qayerga: {order.to}</Text>}
      </Card>

      {!!order?.car && (
        <Card style={{ gap: 4 }}>
          <Text style={s.h2}>
            {order.car} · {order.car_number}
          </Text>
          {!!order.driver_name && <Text style={s.body}>{order.driver_name}</Text>}
        </Card>
      )}

      {!!order?.driver_phone && !isFinal(kind) && (
        <Button title="Haydovchiga qo‘ng‘iroq · Позвонить" onPress={() => Linking.openURL(`tel:${order.driver_phone}`)} />
      )}
      <ErrorText>{error}</ErrorText>
      {canCancel ? (
        <Button title="Bekor qilish · Отменить" kind="danger" onPress={cancel} busy={busy} />
      ) : isFinal(kind) ? (
        <Button title="Bosh sahifa · На главную" kind="ghost" onPress={() => router.replace('/')} />
      ) : null}
    </Screen>
  );
}
