import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { unitOf } from '@/go/lib/money';
import { api, ApiError } from '@/kuryer/api';
import { openOnMain } from '@/kuryer/parts';
import { Items, Page } from '@/kuryer/pro-parts';
import { clientOf, CourierOrder, dropOf, isCourierCall, isOpen, itemCount, money, payOf, shopOf } from '@/kuryer/steps';
import { useL } from '@/l';
import { B6, B7, Box, G, H, INK, RED, Small } from '@/pro-look';

/**
 * One order of the courier's, to read: what it was, from where to where, what was in it, what it paid, and when each step
 * was made. An order still in hand is not read here — it is worked on the courier's main screen, so an open one leads there.
 */
export default function DeliveryDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const L = useL();
  const { locale, t } = useLocale();
  const ru = locale === 'ru';
  const [order, setOrder] = useState<CourierOrder | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    api
      .get<CourierOrder>(`/orders/${id}`)
      .then((o) => {
        if (gone) return;
        if (isOpen(o.status)) openOnMain(o.id);
        else setOrder(o);
      })
      .catch((e) => {
        if (gone) return;
        setError(
          e instanceof ApiError && (e.status === 403 || e.status === 404)
            ? L('Bu buyurtma endi sizda emas.', 'Этот заказ больше не у вас.')
            : e instanceof ApiError
              ? e.message
              : L('Internetni tekshiring', 'Проверьте интернет'),
        );
      });
    return () => {
      gone = true;
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = order?.orderNumber ? `${L('Buyurtma', 'Заказ')} № ${order.orderNumber}` : L('Buyurtma', 'Заказ');
  if (!order)
    return (
      <Page title={title}>
        {error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 15 }}>{error}</Text> : <ActivityIndicator color={G} style={{ marginTop: 40 }} />}
      </Page>
    );

  const SUM = unitOf(order.currency, t);
  const shop = shopOf(order);
  const drop = dropOf(order, ru);
  const client = clientOf(order);
  const pay = payOf(order);
  const delivered = order.status === 'DELIVERED';
  const hm = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : null);
  const day = order.delivery?.deliveredAt ?? order.createdAt;
  const steps = (
    [
      [L('Qabul qilindi', 'Принят'), order.delivery?.acceptedAt],
      [L('Olindi', 'Забран'), order.delivery?.pickedUpAt],
      [L('Mijoz oldida', 'У клиента'), order.delivery?.arrivedAt],
      [L('Yetkazildi', 'Доставлен'), order.delivery?.deliveredAt],
    ] as const
  ).filter(([, at]) => !!at);
  const line = (a: string, b: string) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
      <Text style={{ color: INK, fontFamily: B6, fontSize: 15, flexShrink: 1 }}>{a}</Text>
      <Text style={{ color: INK, fontFamily: B7, fontSize: 15 }}>{b}</Text>
    </View>
  );

  return (
    <Page title={title}>
      <View style={{ gap: 12 }}>
        <View style={{ backgroundColor: delivered ? G : '#fff', borderRadius: 20, padding: 20, alignItems: 'center', gap: 4, borderWidth: delivered ? 0 : 2, borderColor: RED }}>
          <Text style={{ color: delivered ? '#D5E6DA' : RED, fontFamily: B7, fontSize: 14 }}>
            {`${t(`orders.status.${order.status}` as TranslationKey)}${day ? ` · ${new Date(day).toLocaleDateString('ru-RU')}` : ''}`}
          </Text>
          {delivered && order.courierPay != null && (
            <>
              <Text style={{ color: '#fff', fontFamily: H, fontSize: 40, lineHeight: 50 }}>{money(order.courierPay)}</Text>
              <Text style={{ color: '#D5E6DA', fontFamily: B6, fontSize: 14 }}>{`${SUM} · ${L('sizning daromadingiz', 'ваш заработок')}`}</Text>
            </>
          )}
        </View>
        <Box style={{ gap: 10 }}>
          <View>
            <Small>{L('Olib ketish', 'Забрать')}</Small>
            <Text style={{ color: INK, fontFamily: B7, fontSize: 17 }}>{shop.name || '—'}</Text>
            {!!shop.address && <Small>{shop.address}</Small>}
          </View>
          <View>
            <Small>{L('Yetkazish', 'Доставить')}</Small>
            <Text style={{ color: INK, fontFamily: B7, fontSize: 17 }}>{drop.main || '—'}</Text>
            {!!drop.details && <Small>{drop.details}</Small>}
            {!!client.name && <Small>{`${client.forSomeoneElse ? L('Qabul qiluvchi', 'Получатель') : L('Mijoz', 'Клиент')}: ${client.name}`}</Small>}
          </View>
        </Box>
        {itemCount(order) > 0 && (
          <Box style={{ gap: 10 }}>
            <Text style={{ color: INK, fontFamily: B7, fontSize: 15 }}>{`${L('Buyurtma tarkibi', 'Состав заказа')} · ${itemCount(order)} ${L('dona', 'шт.')}`}</Text>
            <Items items={order.items ?? []} />
          </Box>
        )}
        <Box style={{ gap: 8 }}>
          {line(isCourierCall(order) ? L('Yetkazish narxi', 'Цена доставки') : L('Buyurtma summasi', 'Сумма заказа'), `${money(order.total)} ${SUM}`)}
          {line(
            L('To‘lov', 'Оплата'),
            pay.kind === 'cash' ? L('Naqd', 'Наличные') : pay.kind === 'paid' ? L('To‘langan', 'Оплачено') : pay.kind === 'meter' ? L('Hisoblagich bo‘yicha', 'По счётчику') : pay.method === 'card' ? L('Karta', 'Карта') : L('Onlayn', 'Онлайн'),
          )}
          {order.distanceKm != null && line(L('Masofa', 'Расстояние'), `${String(order.distanceKm).replace('.', ',')} ${L('km', 'км')}`)}
          {Number(order.deliveryFeeWaived ?? 0) > 0 && <Small>{L('Bepul yetkazib berish (1-buyurtma): pul balansga tushgan.', 'Бесплатная доставка (первый заказ): деньги пришли на баланс.')}</Small>}
        </Box>
        {steps.length > 0 && <Box style={{ gap: 8 }}>{steps.map(([name, at]) => <View key={name}>{line(name, hm(at) ?? '')}</View>)}</Box>}
      </View>
    </Page>
  );
}
