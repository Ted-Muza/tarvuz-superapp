import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, Text, View } from 'react-native';
import { useLocale } from '@/go/lib/i18n';
import { unitOf } from '@/go/lib/money';
import { api, ApiError } from '@/kuryer/api';
import { Page } from '@/kuryer/pro-parts';
import { money } from '@/kuryer/steps';
import { useL } from '@/l';
import { Empty, PayBadge } from '@/pro-kit';
import { B6, B7, Btn, G, INK, MUTE, RED, Small } from '@/pro-look';

type Entry = {
  deliveryId: string;
  orderId: string;
  orderNumber: number | null;
  status: string;
  finishedAt: string;
  from: { name: string; address: string | null };
  to: string | null;
  items: { name: string; quantity: number }[];
  total: number;
  currency: string;
  paymentMethod: string | null;
  freeFirstDelivery?: boolean;
  distanceKm: number | null;
  courierPay: number | null;
  minutesTotal: number | null;
};
const PAGE = 30;

/** Every order the courier has finished, by days, newest first; a tap opens the order itself. */
export default function History() {
  const L = useL();
  const { t } = useLocale();
  const [list, setList] = useState<Entry[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (before?: string) => {
    setBusy(true);
    try {
      const page = await api.get<Entry[]>(`/couriers/me/history?limit=${PAGE}${before ? `&before=${encodeURIComponent(before)}` : ''}`);
      setList((prev) => (before && prev ? [...prev, ...page] : page));
      setMore(page.length === PAGE);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : L('Tarixni yuklab bo‘lmadi', 'Не удалось загрузить историю'));
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => void load(), [load]);

  const day = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return (
    <Page title={L('Buyurtmalar tarixi', 'История заказов')} refreshControl={<RefreshControl refreshing={busy && !!list} onRefresh={() => void load()} colors={[G]} tintColor={G} />}>
      <View style={{ gap: 10 }}>
        {error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 15 }}>{error}</Text> : null}
        {!list && !error ? <ActivityIndicator color={G} style={{ marginTop: 40 }} /> : null}
        {list && !list.length ? <Empty icon="clock" title={L('Hali buyurtma yo‘q', 'Заказов пока нет')} text={L('Yetkazgan buyurtmalaringiz shu yerda ko‘rinadi.', 'Здесь будут ваши доставленные заказы.')} /> : null}
        {list?.map((e, i) => {
          const ok = e.status === 'DELIVERED';
          const cash = e.paymentMethod === 'CASH';
          return (
            <View key={e.deliveryId} style={{ gap: 10 }}>
              {(!i || day(list[i - 1].finishedAt) !== day(e.finishedAt)) && <Text style={{ color: MUTE, fontFamily: B7, fontSize: 12.5, letterSpacing: 0.4, marginTop: i ? 8 : 0 }}>{day(e.finishedAt)}</Text>}
              <Pressable onPress={() => router.push({ pathname: '/pro/courier/delivery/[id]', params: { id: e.orderId } })} accessibilityRole="button" style={({ pressed }) => ({ backgroundColor: '#fff', borderRadius: 20, padding: 16, gap: 8, opacity: pressed ? 0.85 : 1 })}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <Small>{[e.orderNumber ? `№ ${e.orderNumber}` : null, new Date(e.finishedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }), e.minutesTotal != null ? `${e.minutesTotal} ${L('daq', 'мин')}` : null].filter(Boolean).join(' · ')}</Small>
                  {ok ? e.courierPay != null && <Text style={{ color: G, fontFamily: B7, fontSize: 18 }}>{`+${money(e.courierPay)} ${unitOf(e.currency, t)}`}</Text> : <Text style={{ color: RED, fontFamily: B7, fontSize: 14 }}>{L('Yetkazilmadi', 'Не доставлен')}</Text>}
                </View>
                <Text style={{ color: INK, fontFamily: B7, fontSize: 16 }}>{[e.from.name, e.to].filter(Boolean).join(' → ')}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  {!ok ? <Small>{`${L('Buyurtma summasi', 'Сумма заказа')} ${money(e.total)}`}</Small> : <PayBadge cash={cash} text={cash ? `${L('Naqd', 'Наличные')} ${money(e.total)}` : L('Naqdsiz', 'Безналичные')} />}
                  <Small>{[e.items.length ? `${e.items.reduce((n, x) => n + x.quantity, 0)} ${L('dona', 'шт.')}` : null, e.distanceKm != null ? `${String(e.distanceKm).replace('.', ',')} ${L('km', 'км')}` : null].filter(Boolean).join(' · ')}</Small>
                </View>
                {e.freeFirstDelivery ? <Small>{L('Bepul 1-buyurtma: pul balansga tushgan', 'Бесплатная первая доставка: деньги на балансе')}</Small> : null}
              </Pressable>
            </View>
          );
        })}
        {more && list && <Btn title={L('Yana ko‘rsatish', 'Показать ещё')} bg="#fff" fg={G} border={G} busy={busy} onPress={() => void load(list[list.length - 1].finishedAt)} />}
      </View>
    </Page>
  );
}
