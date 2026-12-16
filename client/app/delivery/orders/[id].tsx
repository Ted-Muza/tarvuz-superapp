import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AuthGate from '@/go/components/AuthGate';
import OrderChat from '@/go/components/OrderChat';
import StatusIcon, { TrackedStatus } from '@/go/components/StatusIcon';
import WebMap from '@/go/components/WebMap';
import { api, ApiError, assetUrl, OrderDetail, ReorderPreview } from '@/go/lib/api';
import { useCart } from '@/go/lib/cart-context';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { unitOf } from '@/go/lib/money';
import { useTheme } from '@/go/lib/theme-context';
import { usePolling } from '@/go/lib/use-polling';
import { PhoneIcon } from '@/go/ui/icons';
import { Card, H, PrimaryButton, Press, SecondaryButton, Txt } from '@/go/ui/kit';
import { BackButton } from '@/go/ui/parts';
import { SoftCard } from '@/go/ui/Sheet';
import { heading, w } from '@/go/ui/theme';

interface CourierPoint {
  latitude: number;
  longitude: number;
}

function timelineStatusFor(status: string): string {
  if (status === 'COURIER_ACCEPTED') return 'ASSIGNED';
  if (status === 'ARRIVED') return 'IN_DELIVERY';
  return status;
}

const STATUS_EMOJI: Record<string, string> = {
  NEW: '🧾', CONFIRMED: '👍', PROCESSING: '👨‍🍳', READY_FOR_DELIVERY: '📦', ASSIGNED: '🛵',
  COURIER_ACCEPTED: '🛵', PICKED_UP: '🛍️', IN_DELIVERY: '🛵', ARRIVED: '📍', DELIVERED: '✅', FAILED: '⚠️',
};
const FINAL_STATUSES = ['DELIVERED', 'CANCELLED', 'FAILED'];
const TRACKING_STATUSES = ['NEW', 'CONFIRMED', 'PROCESSING', 'READY_FOR_DELIVERY', 'ASSIGNED', 'PICKED_UP', 'IN_DELIVERY', 'DELIVERED'] as const;
const PICKUP_TRACKING_STATUSES = ['NEW', 'CONFIRMED', 'PROCESSING', 'READY_FOR_DELIVERY', 'DELIVERED'] as const;

/** An honest estimate from the courier's live position at an average city speed (the website's rule). */
function estimateEtaMinutes(courierLat: number, courierLng: number, destLat: number, destLng: number): number {
  const R = 6371;
  const dLat = ((destLat - courierLat) * Math.PI) / 180;
  const dLng = ((destLng - courierLng) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((courierLat * Math.PI) / 180) * Math.cos((destLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  const distanceKm = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(1, Math.round((distanceKm / 18) * 60));
}

/** app/orders/[id]/page.tsx — one order: what is happening now, the courier on the map, the timeline, the receipt. */
export default function OrderScreen() {
  return (
    <AuthGate>
      <OrderDetailContent />
    </AuthGate>
  );
}

function OrderDetailContent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const { t } = useLocale();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [paying, setPaying] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [courierLocation, setCourierLocation] = useState<CourierPoint | null>(null);

  const load = useCallback(
    (silent = false) => {
      api
        .get<OrderDetail>(`/orders/${id}`)
        .then((o) => {
          // the same answer as last time changes nothing on the screen
          setOrder((prev) => (prev && prev.status === o.status && prev.statusHistory.length === o.statusHistory.length && !!prev.delivery?.courier === !!o.delivery?.courier && prev.payment?.status === o.payment?.status ? prev : o));
          setError(null);
        })
        .catch((e) => {
          if (!silent) setError(e instanceof ApiError ? e.message : t('orderDetail.loadError'));
        });
    },
    [id, t],
  );
  useEffect(() => load(), [load]);
  usePolling(() => load(true), 8000, !!order && !FINAL_STATUSES.includes(order.status));

  const trackableStatus = !!order && ['ASSIGNED', 'COURIER_ACCEPTED', 'PICKED_UP', 'IN_DELIVERY', 'ARRIVED'].includes(order.status);
  const pollCourier = useCallback(() => {
    api
      .get<CourierPoint | null>(`/orders/${id}/courier-location`)
      .then((p) => setCourierLocation((prev) => (prev && p && prev.latitude === p.latitude && prev.longitude === p.longitude ? prev : p)))
      .catch(() => undefined);
  }, [id]);
  useEffect(() => {
    if (trackableStatus) pollCourier();
    else setCourierLocation(null);
  }, [trackableStatus, pollCourier]);
  usePolling(pollCourier, 3000, trackableStatus);

  const header = (title: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: insets.top + 16, paddingBottom: 10 }}>
      <BackButton />
      <H style={{ fontSize: 19, flex: 1 }} numberOfLines={1}>
        {title}
      </H>
    </View>
  );

  if (error && !order) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        {header(t('orderDetail.title'))}
        <Txt style={{ paddingHorizontal: 16 }}>{error}</Txt>
      </View>
    );
  }
  if (!order) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        {header(t('orderDetail.title'))}
        <Txt muted style={{ paddingHorizontal: 16, fontSize: 13 }}>{t('auth.loading')}</Txt>
      </View>
    );
  }

  const activeTracking = order.fulfillmentType === 'PICKUP' ? PICKUP_TRACKING_STATUSES : TRACKING_STATUSES;
  const reachedIndex = activeTracking.findIndex((s) => s === timelineStatusFor(order.status));
  const canCancel = ['SCHEDULED', 'NEW'].includes(order.status);
  const cancelLocked = ['CONFIRMED', 'PROCESSING', 'READY_FOR_DELIVERY', 'ASSIGNED', 'COURIER_ACCEPTED'].includes(order.status);
  const canReorder = ['DELIVERED', 'CANCELLED'].includes(order.status);
  const needsPayment = order.payment && order.payment.status === 'PENDING' && ['CARD', 'ONLINE'].includes(order.payment.method);
  const etaMinutes =
    courierLocation && order.deliveryLatitude != null && order.deliveryLongitude != null
      ? estimateEtaMinutes(courierLocation.latitude, courierLocation.longitude, order.deliveryLatitude, order.deliveryLongitude)
      : null;
  const courier = order.delivery?.courier;

  async function cancelOrder() {
    setCancelling(true);
    try {
      await api.post(`/orders/${id}/cancel`, { reason: t('orderDetail.cancelledByClient') });
      setConfirmingCancel(false);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('orderDetail.cancelError'));
    } finally {
      setCancelling(false);
    }
  }

  async function reorder() {
    setReordering(true);
    setError(null);
    try {
      const preview = await api.get<ReorderPreview>(`/orders/${id}/reorder`);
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
      if (preview.unavailableCount > 0) setError(`${preview.unavailableCount} ${t('orderDetail.reorderUnavailable')}`);
      router.navigate('/delivery/cart');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('orderDetail.reorderError'));
    } finally {
      setReordering(false);
    }
  }

  async function payNow() {
    setPaying(true);
    try {
      const checkout = await api.get<{ payUrl: string }>(`/orders/${id}/checkout`);
      await WebBrowser.openBrowserAsync(checkout.payUrl);
      load(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('orderDetail.payError'));
    } finally {
      setPaying(false);
    }
  }

  const pickup = order.fulfillmentType === 'PICKUP';
  const nowKey = pickup && order.status === 'READY_FOR_DELIVERY' ? 'READY_FOR_DELIVERY.pickup' : order.status;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 110 }}>
      {header(`${t('orderDetail.title')} #${order.orderNumber ?? order.id.slice(0, 8)}`)}
      <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
        {needsPayment && (
          <SoftCard style={{ backgroundColor: c.accentSoft }}>
            <Txt weight={800}>{t('orderDetail.paymentPending')}</Txt>
            <PrimaryButton title={paying ? t('orderDetail.paying') : t('orderDetail.pay')} disabled={paying} onPress={payNow} />
          </SoftCard>
        )}

        {order.status === 'CANCELLED' ? (
          <Txt style={{ color: c.hotInk, marginTop: 14 }}>{t('orderDetail.cancelled')}</Txt>
        ) : order.status === 'SCHEDULED' ? (
          <SoftCard style={{ alignItems: 'center' }}>
            <Txt style={{ textAlign: 'center' }}>
              🕒 {t('orderDetail.scheduledFor')} {order.scheduledAt ? new Date(order.scheduledAt).toLocaleString() : ''}
            </Txt>
          </SoftCard>
        ) : (
          <>
{order.status !== 'DELIVERED' && (
<Pressable onPress={() => router.push('/delivery/games')} style={{ marginTop: 14, backgroundColor: '#0A4F3C', borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
<Txt weight={800} style={{ color: '#fff' }}>{'\ud83c\udfae Игры · O\u2018yinlar'}</Txt>
<Txt style={{ color: '#ffd84a' }}>{'+ TARVUZ coin'}</Txt>
</Pressable>
)}
            <SoftCard style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: order.status === 'FAILED' ? c.hotBg : c.accentSoft }}>
              <Text style={{ fontSize: 34, lineHeight: 40 }}>{STATUS_EMOJI[order.status] ?? '🧾'}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt weight={800} style={{ fontSize: 16 }}>{t(`orderDetail.now.${nowKey}` as TranslationKey)}</Txt>
                <Txt weight={600} muted style={{ fontSize: 13 }}>{t(`orderDetail.now.${nowKey}.sub` as TranslationKey)}</Txt>
              </View>
            </SoftCard>

            {courierLocation && (
              <WebMap
                style={{ height: 220, borderRadius: 18, marginTop: 14 }}
                state={{
                  fit: true,
                  markers: [
                    { id: 'courier', lat: courierLocation.latitude, lng: courierLocation.longitude, kind: 'courier', label: courier?.photoUrl ? assetUrl(courier.photoUrl) : '🛵' },
                    ...(order.deliveryLatitude != null && order.deliveryLongitude != null
                      ? [{ id: 'dest', lat: order.deliveryLatitude, lng: order.deliveryLongitude, kind: 'pin' as const }]
                      : []),
                  ],
                }}
              />
            )}

            {etaMinutes != null && (
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 14 }}>
                <Text style={[heading, { fontSize: 40, lineHeight: 44, color: c.ink }]}>≈{etaMinutes}</Text>
                <Txt weight={800} muted style={{ fontSize: 15 }}>{t('orderDetail.minutesAway')}</Txt>
              </View>
            )}

            {courier && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13, marginTop: 14, padding: 13, borderRadius: 18, backgroundColor: c.crust }}>
                {courier.photoUrl ? (
                  <Image source={{ uri: assetUrl(courier.photoUrl) }} style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: '#7ee29a' }} contentFit="cover" />
                ) : (
                  <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: '#7ee29a', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 19 }}>🛵</Text>
                  </View>
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[{ fontSize: 15, color: '#fff' }, w(800)]}>{courier.fullName}</Text>
                  <Text style={[{ fontSize: 12, color: '#7ee29a' }, w(700)]}>
                    {courier.phone}
                    {typeof courier.rating === 'number' && ` · ★ ${courier.rating.toFixed(1)}`}
                  </Text>
                </View>
                {!!courier.phone && !courier.phone.startsWith('tg:') && (
                  <Press
                    onPress={() => Linking.openURL(`tel:${courier.phone}`)}
                    style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: c.coral, alignItems: 'center', justifyContent: 'center' }}
                    accessibilityLabel={t('call.title')}
                  >
                    <PhoneIcon size={17} color="#fff" />
                  </Press>
                )}
              </View>
            )}

            {trackableStatus && <OrderChat orderId={order.id} />}

            <View style={{ marginTop: 16 }}>
              {activeTracking.map((status, i) => {
                const done = i < reachedIndex || (i === reachedIndex && status === 'DELIVERED');
                const active = i === reachedIndex && status !== 'DELIVERED';
                return (
                  <View key={status} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 9 }}>
                    <View
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 13,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: done ? c.accentBright : active ? c.coral : c.soft,
                      }}
                    >
                      {done ? <Text style={[{ color: '#fff', fontSize: 13 }, w(800)]}>✓</Text> : <StatusIcon status={status as TrackedStatus} color={active ? '#fff' : c.muted} />}
                    </View>
                    <Txt weight={done || active ? 800 : 600} style={{ flex: 1, fontSize: 14, color: done || active ? c.ink : c.muted }}>
                      {status === 'DELIVERED' && pickup ? t('orderDetail.track.PICKED_UP_BY_CLIENT') : t(`orderDetail.track.${status}` as TranslationKey)}
                    </Txt>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {pickup && order.status === 'READY_FOR_DELIVERY' && (
          <SoftCard style={{ backgroundColor: c.okBg }}>
            <Txt weight={800}>🏃 {t('orderDetail.pickupReady')}</Txt>
            <Txt muted style={{ fontSize: 13 }}>{order.branch?.address || order.branch?.name}</Txt>
          </SoftCard>
        )}

        <View style={{ marginTop: 12, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: c.line, gap: 9 }}>
          {order.items.map((item) => (
            <View key={item.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Txt weight={700} muted style={{ fontSize: 13, flexShrink: 1 }}>
                {item.product.name} × {item.quantity}
              </Txt>
              <Txt weight={700} style={{ fontSize: 13 }}>
                {item.price} {unitOf(order.currency, t)}
              </Txt>
            </View>
          ))}
          {order.distanceKm != null && (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt weight={700} muted style={{ fontSize: 13 }}>{t('courier.distance')}</Txt>
              <Txt weight={700} style={{ fontSize: 13 }}>
                {order.distanceKm} {t('courier.km')}
              </Txt>
            </View>
          )}
          <View style={{ height: 1, backgroundColor: c.line }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Txt weight={800} style={{ fontSize: 14 }}>{t('orderDetail.total')}</Txt>
            <Text style={[heading, { fontSize: 20, color: c.accent }]}>
              {order.total} {unitOf(order.currency, t)}
            </Text>
          </View>
        </View>

        {error && <Txt style={{ color: c.hotInk, marginTop: 12 }}>{error}</Txt>}

        <View style={{ gap: 10, marginTop: 12 }}>
          {cancelLocked && (
            <Txt weight={700} muted style={{ fontSize: 13, textAlign: 'center', marginVertical: 4 }}>
              🔒 {t('orderDetail.cancelLocked')}
            </Txt>
          )}
          {canCancel && !confirmingCancel && <SecondaryButton title={t('orderDetail.cancel')} onPress={() => setConfirmingCancel(true)} />}
          {canCancel && confirmingCancel && (
            <SoftCard style={{ marginTop: 0 }}>
              <Txt weight={800}>{t('orderDetail.cancelConfirm')}</Txt>
              <SecondaryButton title={cancelling ? t('orderDetail.cancelling') : t('orderDetail.cancelYes')} disabled={cancelling} onPress={cancelOrder} />
              <PrimaryButton title={t('orderDetail.cancelKeep')} disabled={cancelling} onPress={() => setConfirmingCancel(false)} />
            </SoftCard>
          )}
          {canReorder && <PrimaryButton title={reordering ? t('auth.loading') : t('orderDetail.reorder')} disabled={reordering} onPress={reorder} />}
          {order.status === 'DELIVERED' && <OrderRatingBlock orderId={order.id} hasCourier={!!courier} />}
        </View>
      </View>
    </ScrollView>
  );
}

function OrderRatingBlock({ orderId, hasCourier }: { orderId: string; hasCourier: boolean }) {
  const { t } = useLocale();
  const { c } = useTheme();
  const [existing, setExisting] = useState<{ id: string } | null | undefined>(undefined);
  const [courierRating, setCourierRating] = useState(0);
  const [partnerRating, setPartnerRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ id: string } | null>(`/orders/${orderId}/rating`)
      .then(setExisting)
      .catch(() => setExisting(null));
  }, [orderId]);

  async function submit() {
    if (courierRating === 0 && partnerRating === 0) {
      setError(t('rating.selectAtLeastOne'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.post(`/orders/${orderId}/rating`, {
        courierRating: hasCourier && courierRating > 0 ? courierRating : undefined,
        partnerRating: partnerRating > 0 ? partnerRating : undefined,
        comment: comment.trim() || undefined,
      });
      setExisting({ id: 'submitted' });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('rating.error'));
    } finally {
      setSubmitting(false);
    }
  }

  if (existing === undefined) return null;
  if (existing)
    return (
      <Card>
        <Txt style={{ textAlign: 'center' }}>{t('rating.thanks')}</Txt>
      </Card>
    );

  const stars = (value: number, onChange: (n: number) => void) => (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} hitSlop={4} style={({ pressed }) => ({ padding: 2, opacity: n <= value ? 1 : 0.35, transform: [{ scale: pressed ? 1.15 : 1 }] })}>
          <Text style={{ fontSize: 28 }}>⭐</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <Card>
      <H style={{ fontSize: 16, marginBottom: 12 }}>{t('rating.title')}</H>
      {hasCourier && (
        <View style={{ marginBottom: 12 }}>
          <Txt muted style={{ fontSize: 13, marginBottom: 4 }}>{t('rating.courier')}</Txt>
          {stars(courierRating, setCourierRating)}
        </View>
      )}
      <View style={{ marginBottom: 12 }}>
        <Txt muted style={{ fontSize: 13, marginBottom: 4 }}>{t('rating.restaurant')}</Txt>
        {stars(partnerRating, setPartnerRating)}
      </View>
      <TextInput
        value={comment}
        onChangeText={setComment}
        placeholder={t('rating.commentPlaceholder')}
        placeholderTextColor={c.muted}
        multiline
        numberOfLines={2}
        style={[{ minHeight: 56, padding: 8, borderRadius: 10, borderWidth: 1, borderColor: c.border, marginBottom: 10, color: c.ink, backgroundColor: c.bg, textAlignVertical: 'top' }, w(500)]}
      />
      {error && <Txt style={{ color: '#c62828', fontSize: 13, marginBottom: 8 }}>{error}</Txt>}
      <PrimaryButton title={submitting ? t('rating.submitting') : t('rating.submit')} disabled={submitting} onPress={submit} />
    </Card>
  );
}
