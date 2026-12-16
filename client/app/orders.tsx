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
import { CarIcon, ScooterIcon } from '@/icons';
import MainNav from '@/MainNav';
import { taxiApi, TaxiTrip } from '@/taxiApi';
import { withTaxi } from '@/taxiSession';
import { Button } from '@/ui';

type Item = { key: string; at: number; taxi: boolean; title: string; sub: string; sum: string; open: () => void };

const sum = (n: number) => `${Math.round(n).toLocaleString('ru-RU')} so‘m`;

/** Every order of the client in one list, newest first: taxi trips (Taxi Master) and delivery orders (Tarvuz Go). */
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
      Promise.allSettled([api.get<{ items: OrderSummary[] }>('/delivery/orders'), withTaxi((tk) => taxiApi.history(tk))]).then(([d, x]) => {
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
              title: o.to || o.from || L('Taksi', 'Такси'),
              sub: o.finished ? L('Safar yakunlandi', 'Поездка завершена') : L('Bekor qilingan', 'Отменён'),
              sum: o.finished && o.sum ? sum(o.sum) : '',
              open: () => router.push({ pathname: '/taxi/[id]', params: { id: String(o.order_id) } }),
            });
        list.sort((a, b) => b.at - a.at);
        setItems(list);
        // one of the two sources did not answer: the list is shown, and says it is not complete
        setPartial(d.status === 'rejected' || x.status === 'rejected');
      });
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [client, locale]),
  );

  const date = (at: number) => (at ? new Date(at).toLocaleDateString(ru ? 'ru-RU' : 'uz-UZ', { day: 'numeric', month: 'short' }) : '');
  let body: ReactNode;
  if (!client)
    body = (
      <View style={{ gap: 14, marginTop: 40 }}>
        <Text style={[{ color: c.muted, fontSize: 15, textAlign: 'center' }, w(600)]}>{L('Buyurtmalarni ko‘rish uchun kiring', 'Войдите, чтобы увидеть заказы')}</Text>
        <Button title={L('Kirish', 'Войти')} onPress={() => router.push({ pathname: '/login', params: { next: '/orders' } })} />
      </View>
    );
  else if (!items) body = <ActivityIndicator color={c.accent} style={{ marginTop: 40 }} />;
  else if (!items.length && !partial) body = <Text style={[{ color: c.muted, fontSize: 15, textAlign: 'center', marginTop: 40 }, w(600)]}>{L('Hali buyurtmalar yo‘q', 'Заказов пока нет')}</Text>;
  else
    body = (
      <>
        {partial && <Text style={[{ color: c.warnInk, backgroundColor: c.warnBg, fontSize: 13, padding: 12, borderRadius: 14, marginBottom: 6 }, w(600)]}>{L('Ro‘yxat to‘liq emas: xizmatlardan biri javob bermadi', 'Список неполный: один из сервисов не ответил')}</Text>}
        {items.map((o) => (
          <Press key={o.key} sink={0.985} onPress={o.open} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.line }}>
            <View style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: o.taxi ? c.okBg : c.hotBg, alignItems: 'center', justifyContent: 'center' }}>
              {o.taxi ? <CarIcon size={26} primary={c.accent} accent={c.coral} detail={c.okBg} /> : <ScooterIcon size={26} primary={c.accent} accent={c.coral} detail={c.hotBg} />}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[{ color: c.ink, fontSize: 15 }, w(800)]} numberOfLines={1}>
                {o.title}
              </Text>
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
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 24 }}>
        <Text style={{ fontFamily: font.h800, fontSize: 24, color: c.ink, marginBottom: 10 }}>{L('Buyurtmalar', 'Заказы')}</Text>
        {body}
      </ScrollView>
      <MainNav active="orders" />
    </View>
  );
}
