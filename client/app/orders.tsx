import { router, useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, OrderSummary } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { DeliveryBadge, ServiceBadge, TaxiBadge } from '@/home-art';
import { shortDate } from '@/l';
import MainNav from '@/MainNav';
import { taxiApi, TaxiTrip } from '@/taxiApi';
import { withTaxi } from '@/taxiSession';
import { Button } from '@/ui';
import { BOOKING_STATUS, cat, isSpecial, JOB_STATUS, kindName, marketApi } from '@/market';
import { WrenchIcon } from '@/icons';

type Item = { key: string; at: number; taxi: boolean; service?: boolean; title: string; sub: string; sum: string; open: () => void; route?: string };

const sum = (n: number) => `${Math.round(n).toLocaleString('ru-RU')} so‘m`;

/** Every order of the client in one list, newest first: taxi trips (Taxi Master), delivery orders and service requests (Tarvuz Go backend). */
export default function Orders() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { client } = useAuth();
  const { locale, t } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [items, setItems] = useState<Item[] | null>(null);
  const [partial, setPartial] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!client) return;
      let alive = true;
      Promise.allSettled([api.get<{ items: OrderSummary[] }>('/orders'), withTaxi((tk) => taxiApi.history(tk)), marketApi.myJobs(), marketApi.myBookings()]).then(([d, x, mj, mb]) => {
        if (!alive) return;
        const list: Item[] = [];
        if (d.status === 'fulfilled')
          for (const o of d.value.items)
            list.push({
              key: `d${o.id}`,
              at: Date.parse(o.createdAt) || 0,
              taxi: false,
              title: o.partner.name,
              sub: t(`orders.status.${o.status}` as TranslationKey),
              sum: sum(Number(o.total)),
              open: () => router.push({ pathname: '/delivery/orders/[id]', params: { id: o.id } }),
            });
        if (x.status === 'fulfilled')
          for (const o of x.value.items as TaxiTrip[])
            list.push({
              key: `t${o.order_id}`,
              at: Date.parse(o.time) || 0,
              taxi: true,
              title: 'Tarvuz Taxi',
              route: [o.from, o.to].filter(Boolean).join(' → '),
              sub: o.finished ? L('Safar yakunlandi', 'Поездка завершена') : L('Bekor qilingan', 'Отменён'),
              sum: o.finished && o.sum ? sum(o.sum) : '',
              open: () => router.push({ pathname: '/taxi/[id]', params: { id: String(o.order_id) } }),
            });
        // The services market: requests (masters, freight) and bookings (machinery, trips).
        if (mj.status === 'fulfilled')
          for (const j of mj.value)
            list.push({
              key: `j${j.id}`,
              at: Date.parse(j.createdAt) || 0,
              taxi: false,
              service: true,
              // Father Frost, a sober driver, a jump start are their own services, not "a master"
              title: isSpecial(j.category) ? cat(j.category, ru) : `${kindName(j.kind, ru)} · ${cat(j.category, ru)}`,
              sub: JOB_STATUS[j.status][ru ? 1 : 0],
              sum: j.price != null ? sum(Number(j.price)) : '',
              open: () => router.push({ pathname: '/market/job/[id]', params: { id: j.id } }),
            });
        if (mb.status === 'fulfilled')
          for (const b of mb.value)
            list.push({
              key: `b${b.id}`,
              at: Date.parse(b.createdAt) || 0,
              taxi: false,
              service: true,
              title: b.listing.kind === 'TRIP' ? `${b.listing.fromPlace} → ${b.listing.toPlace}` : b.listing.title,
              sub: BOOKING_STATUS[b.status][ru ? 1 : 0],
              sum: sum(Number(b.total)),
              open: () => router.push('/market/bookings'),
            });
        list.sort((a, b) => b.at - a.at);
        setItems(list);
        // one of the two sources did not answer: the list is shown, and says it is not complete
        setPartial(d.status === 'rejected' || x.status === 'rejected' || mj.status === 'rejected' || mb.status === 'rejected');
      });
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [client, locale]),
  );

  const date = (at: number) => (at ? shortDate(at, ru) : '');
  let body: ReactNode;
  if (!client)
    body = (
      <View style={{ gap: 12, marginTop: 70, alignItems: 'stretch', paddingHorizontal: 8 }}>
        <View style={{ alignSelf: 'center' }}>
          <TaxiBadge size={96} />
        </View>
        <Text style={{ fontFamily: font.h800, fontSize: 19, color: c.ink, textAlign: 'center' }}>{L('Buyurtmalaringiz', 'Ваши заказы')}</Text>
        <Text style={[{ color: c.muted, fontSize: 14.5, lineHeight: 20, textAlign: 'center' }, w(600)]}>{L('Buyurtmalarni ko‘rish uchun kiring', 'Войдите, чтобы увидеть заказы')}</Text>
        <Button title={L('Kirish', 'Войти')} onPress={() => router.push({ pathname: '/login', params: { next: '/orders' } })} />
      </View>
    );
  else if (!items) body = <ActivityIndicator color={c.accent} style={{ marginTop: 40 }} />;
  else if (!items.length && !partial)
    body = (
      <View style={{ alignItems: 'center', gap: 10, marginTop: 70, paddingHorizontal: 24 }}>
        <TaxiBadge size={96} />
        <Text style={{ fontFamily: font.h800, fontSize: 19, color: c.ink, textAlign: 'center' }}>{L('Hali buyurtmalar yo‘q', 'Заказов пока нет')}</Text>
        <Text style={[{ color: c.muted, fontSize: 14.5, lineHeight: 20, textAlign: 'center' }, w(600)]}>{L('Taksi, yetkazish va xizmat buyurtmalari shu yerda ko‘rinadi', 'Здесь появятся поездки, доставки и заявки на услуги')}</Text>
        <Button title={L('Taksi chaqirish', 'Вызвать такси')} onPress={() => router.push('/taxi')} style={{ alignSelf: 'stretch', height: 54, marginTop: 6 }} />
      </View>
    );
  else
    body = (
      <>
        {partial && <Text style={[{ color: c.warnInk, backgroundColor: c.warnBg, fontSize: 13, padding: 12, borderRadius: 14, marginBottom: 6 }, w(600)]}>{L('Ro‘yxat to‘liq emas: xizmatlardan biri javob bermadi', 'Список неполный: один из сервисов не ответил')}</Text>}
        {items.map((o) => (
          <Press key={o.key} sink={0.985} onPress={o.open} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 20, backgroundColor: c.card, marginBottom: 8 }}>
            {o.service ? <ServiceBadge /> : o.taxi ? <TaxiBadge /> : <DeliveryBadge />}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[{ color: c.ink, fontSize: 15 }, w(800)]} numberOfLines={1}>
                {o.title}
              </Text>
              {!!o.route && (
                <Text style={[{ color: c.ink, fontSize: 13.5, lineHeight: 18 }, w(600)]} numberOfLines={2}>
                  {o.route}
                </Text>
              )}
              <Text style={[{ color: c.muted, fontSize: 13 }, w(600)]} numberOfLines={1}>
                {[date(o.at), o.sub].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {!!o.sum && <Text style={[{ color: c.ink, fontSize: 14 }, w(800)]}>{o.sum}</Text>}
          </Press>
        ))}
      </>
    );

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 24 }}>
        <Text style={{ fontFamily: font.h800, fontSize: 24, color: c.ink, marginBottom: 10 }}>{L('Buyurtmalar', 'Заказы')}</Text>
        {body}
      </ScrollView>
      <MainNav active="orders" />
    </View>
  );
}
