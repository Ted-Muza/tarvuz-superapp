import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AuthGate from '@/go/components/AuthGate';
import { api, ApiError, OrderSummary, ReorderPreview } from '@/go/lib/api';
import { useCart } from '@/go/lib/cart-context';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { unitOf } from '@/go/lib/money';
import { useTheme } from '@/go/lib/theme-context';
import { H, Press, Row, Txt } from '@/go/ui/kit';
import { themed, w } from '@/go/ui/theme';

const useStyles = themed((c) => ({
  card: { padding: 15, borderWidth: 1, borderColor: c.line, borderRadius: 18, gap: 9, backgroundColor: c.bg },
  status: { paddingVertical: 5, paddingHorizontal: 11, borderRadius: 999 },
  statusText: { fontSize: 12, ...w(800) },
  action: { paddingVertical: 8, paddingHorizontal: 13, borderRadius: 11, backgroundColor: c.soft },
  actionText: { fontSize: 12, color: c.ink, ...w(800) },
}));

const statusKey = (status: string) => `orders.status.${status}` as TranslationKey;

/** app/orders/page.tsx — the client's orders. */
export default function OrdersScreen() {
  return (
    <AuthGate>
      <OrdersList />
    </AuthGate>
  );
}

function OrdersList() {
  const s = useStyles();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { t, locale } = useLocale();
  const cart = useCart();
  const [orders, setOrders] = useState<OrderSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      api
        .get<{ items: OrderSummary[] }>('/delivery/orders')
        .then((res) => {
          setOrders(res.items);
          setError(null);
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : t('orders.loadError'))),
    [t],
  );
  // fresh every time the tab is opened (an order placed a minute ago is already on the list)
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function repeatOrder(orderId: string) {
    setReorderingId(orderId);
    setError(null);
    try {
      const preview = await api.get<ReorderPreview>(`/orders/${orderId}/reorder`);
      if (preview.items.length === 0) {
        setError(t('orderDetail.reorderError'));
        return;
      }
      cart.clear();
      const seenLines = new Map<string, number>();
for (const item of preview.items) {
cart.addItem(preview.partnerId, preview.branchId, item.product, item.modifierIds, undefined, item.quantity);
// the per-dish note of the old order goes with the dish into the new cart
const lineKey = item.product.id + '|' + [...item.modifierIds].sort().join(',');
let lineIndex = seenLines.get(lineKey);
if (lineIndex === undefined) {
lineIndex = seenLines.size;
seenLines.set(lineKey, lineIndex);
}
if (item.comment) cart.setComment(lineIndex, item.comment);
}
      router.navigate('/delivery/cart');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('orderDetail.reorderError'));
    } finally {
      setReorderingId(null);
    }
  }

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, paddingBottom: 110, gap: 10 }}
      data={orders ?? []}
      keyExtractor={(o) => o.id}
      initialNumToRender={8}
      windowSize={7}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
          tintColor={c.accent}
          colors={[c.accent]}
        />
      }
      ListHeaderComponent={
        <View>
          <H style={{ fontSize: 22, marginBottom: 6 }}>{t('orders.title')}</H>
          {error && <Txt style={{ marginTop: 8 }}>{error}</Txt>}
          {!orders && !error && <Txt muted style={{ fontSize: 13, marginTop: 8 }}>{t('auth.loading')}</Txt>}
          {orders?.length === 0 && <Txt muted style={{ fontSize: 13, marginTop: 8 }}>{t('orders.empty')}</Txt>}
        </View>
      }
      renderItem={({ item: order }) => {
        const canReorder = ['DELIVERED', 'CANCELLED'].includes(order.status);
        const isCancelled = order.status === 'CANCELLED';
        const isDelivered = order.status === 'DELIVERED';
        return (
          <Press style={s.card} onPress={() => router.push({ pathname: '/delivery/orders/[id]', params: { id: order.id } })}>
            <Row>
              <Txt weight={800} style={{ fontSize: 15, flexShrink: 1 }} numberOfLines={1}>
                {order.partner.name}
              </Txt>
              <View style={[s.status, { backgroundColor: isCancelled ? c.hotBg : isDelivered ? c.okBg : c.soft }]}>
                <Text style={[s.statusText, { color: isCancelled ? c.hotInk : isDelivered ? c.accent : c.muted }]}>{t(statusKey(order.status))}</Text>
              </View>
            </Row>
            <Row>
              <Txt weight={600} muted style={{ fontSize: 12 }}>
                #{order.orderNumber ?? order.id.slice(0, 8)} · {new Date(order.createdAt).toLocaleDateString(locale === 'uz' ? 'uz-UZ' : 'ru-RU')}
              </Txt>
              <Txt weight={800} style={{ fontSize: 14, color: c.accent }}>
                {order.total} {unitOf(order.currency, t)}
              </Txt>
            </Row>
            {canReorder && (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
                <Press style={s.action} disabled={reorderingId === order.id} onPress={() => repeatOrder(order.id)}>
                  <Text style={s.actionText}>{reorderingId === order.id ? t('auth.loading') : t('orders.repeat')}</Text>
                </Press>
                <View style={s.action}>
                  <Text style={s.actionText}>{t('orders.receipt')}</Text>
                </View>
              </View>
            )}
          </Press>
        );
      }}
    />
  );
}
