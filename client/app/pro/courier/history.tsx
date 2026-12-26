import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError } from '@/kuryer/api';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { unitOf } from '@/go/lib/money';
import { useTheme } from '@/go/lib/theme-context';
import { H, Press, SecondaryButton, Txt } from '@/go/ui/kit';
import { BackButton } from '@/kuryer/parts';
import { w } from '@/go/ui/theme';

interface HistoryEntry {
  deliveryId: string;
  orderId: string;
  orderNumber: number | null;
  status: string;
  finishedAt: string;
  createdAt: string;
  from: { name: string; address: string | null };
  to: string | null;
  items: { name: string; quantity: number }[];
  total: number;
  deliveryFee: number;
  currency: string;
  paymentMethod: string | null;
  freeFirstDelivery?: boolean;
  distanceKm: number | null;
  courierPay: number | null;
  minutesTotal: number | null;
  minutesOnTheWay: number | null;
}

const PAGE = 30;

/** Earnings → "Buyurtmalar tarixi": every order the courier finished, newest first — number, A → B, contents, price, his pay, minutes. */
export default function CourierHistoryScreen() {
  const { t, locale } = useLocale();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const uz = locale === 'uz';
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (before?: string) => {
      try {
        const page = await api.get<HistoryEntry[]>(`/couriers/me/history?limit=${PAGE}${before ? `&before=${encodeURIComponent(before)}` : ''}`);
        setEntries((prev) => (before && prev ? [...prev, ...page] : page));
        setMore(page.length === PAGE);
        setError(null);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : uz ? "Tarixni yuklab bo'lmadi" : 'Не удалось загрузить историю');
      }
    },
    [uz],
  );

  useEffect(() => {
    load();
  }, [load]);

  async function loadMore() {
    if (!entries || entries.length === 0) return;
    setLoadingMore(true);
    await load(entries[entries.length - 1].createdAt);
    setLoadingMore(false);
  }

  const money = (n: number, currency: string) => `${Math.round(n).toLocaleString('ru-RU')} ${unitOf(currency, t)}`;
  const when = (iso: string) =>
    new Date(iso).toLocaleString(uz ? 'uz-UZ' : 'ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const label = { fontSize: 12, color: c.muted, ...w(800) };
  // How the client paid: cash at the door (the courier holds it) or online/card (paid in the weekly payout).
  const payLabel = (m: string) =>
    m === 'CASH' ? (uz ? '💵 Naqd' : '💵 Наличные') : m === 'CARD' ? (uz ? '💳 Karta' : '💳 Карта') : m === 'ONLINE' ? (uz ? '💳 Onlayn' : '💳 Онлайн') : m;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, paddingBottom: 40 + insets.bottom }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor={c.accent}
            colors={[c.accentBright]}
          />
        }
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <BackButton />
          <H style={{ fontSize: 22, flex: 1, letterSpacing: -0.44 }}>{uz ? 'Buyurtmalar tarixi' : 'История заказов'}</H>
        </View>

        {error && !entries && <Txt style={{ color: c.hotInk }}>{error}</Txt>}
        {!entries && !error && <Txt muted style={{ fontSize: 13 }}>{t('auth.loading')}</Txt>}
        {entries && entries.length === 0 && (
          <View style={{ alignItems: 'center', paddingTop: 44 }}>
            <Text style={{ fontSize: 40, marginBottom: 10 }}>📭</Text>
            <Txt muted style={{ fontSize: 13 }}>{uz ? "Hali yakunlangan buyurtma yo'q" : 'Завершённых заказов пока нет'}</Txt>
          </View>
        )}

        {entries?.map((e) => {
          const delivered = e.status === 'DELIVERED';
          return (
            <Press
              key={e.deliveryId}
              onPress={() => router.push({ pathname: '/pro/courier/delivery/[id]', params: { id: e.orderId } })}
              style={{ gap: 8, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: 14, marginBottom: 12 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Txt weight={800} style={{ fontSize: 16, flex: 1 }}>
                  🧾 {e.orderNumber ? `№${e.orderNumber}` : '—'}
                </Txt>
                <View style={{ paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: delivered ? c.okBg : c.soft }}>
                  <Text style={[{ fontSize: 12, color: delivered ? c.accent : c.hotInk }, w(700)]}>{t(`orders.status.${e.status}` as TranslationKey)}</Text>
                </View>
              </View>
              <Txt muted style={{ fontSize: 12 }}>{when(e.finishedAt)}</Txt>
              {(e.paymentMethod || e.freeFirstDelivery) && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {e.paymentMethod && <Chip text={payLabel(e.paymentMethod)} bg={e.paymentMethod === 'CASH' ? c.soft : c.okBg} color={e.paymentMethod === 'CASH' ? c.ink : c.accent} />}
                  {e.freeFirstDelivery && <Chip text={uz ? '🎁 Bepul 1-buyurtma · pul balansga' : '🎁 Бесплатная 1-я доставка · деньги на баланс'} bg={c.okBg} color={c.accent} />}
                </View>
              )}

              <View style={{ gap: 4 }}>
                <Txt style={{ fontSize: 13 }}>
                  <Text style={label}>🏪 A · </Text>
                  {e.from.name}
                  {e.from.address ? `, ${e.from.address}` : ''}
                </Txt>
                <Txt style={{ fontSize: 13 }}>
                  <Text style={label}>📍 B · </Text>
                  {e.to || '—'}
                  {e.distanceKm != null ? ` · ${e.distanceKm} km` : ''}
                </Txt>
              </View>

              {e.items.length > 0 && (
                <Txt style={{ fontSize: 13 }}>
                  <Text style={label}>🍽 </Text>
                  {e.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                </Txt>
              )}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Chip text={`${uz ? 'Narxi' : 'Сумма'}: ${money(e.total, e.currency)}`} bg={c.soft} color={c.ink} />
                {e.deliveryFee > 0 && <Chip text={`${uz ? 'Yetkazish' : 'Доставка'}: ${money(e.deliveryFee, e.currency)}`} bg={c.soft} color={c.ink} />}
                {e.courierPay != null && <Chip text={`💰 ${uz ? 'Sizga' : 'Вам'}: ${money(e.courierPay, e.currency)}`} bg={c.okBg} color={c.accent} />}
                {e.minutesTotal != null && (
                  <Chip
                    text={`⏱ ${e.minutesTotal} ${uz ? 'daqiqa' : 'мин'}${e.minutesOnTheWay != null ? ` (${uz ? "yo'lda" : 'в пути'} ${e.minutesOnTheWay})` : ''}`}
                    bg={c.soft}
                    color={c.ink}
                  />
                )}
              </View>
            </Press>
          );
        })}

        {more && <SecondaryButton title={loadingMore ? '…' : uz ? "Yana ko'rsatish" : 'Показать ещё'} disabled={loadingMore} onPress={loadMore} />}
        {error && entries && <Txt style={{ color: c.hotInk, fontSize: 13, marginTop: 8 }}>{error}</Txt>}
      </ScrollView>
    </View>
  );
}

function Chip({ text, bg, color }: { text: string; bg: string; color: string }) {
  return (
    <View style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 10, backgroundColor: bg }}>
      <Text style={[{ fontSize: 12, color }, w(800)]}>{text}</Text>
    </View>
  );
}
