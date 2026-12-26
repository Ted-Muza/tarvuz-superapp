import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, TextInput, Vibration, View } from 'react-native';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CourierOrderItems, MapPoint, NavigateButtons } from '@/kuryer/components/CourierBits';
import OrderChat from '@/kuryer/components/OrderChat';
import WebMap from '@/go/components/WebMap';
import { notifyOrderChange } from '@/kuryer/alert';
import { flushTrack, isTracking } from '@/kuryer/location';
import { api, ApiError, OrderDetail } from '@/kuryer/api';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { unitOf } from '@/go/lib/money';
import { useTheme } from '@/go/lib/theme-context';
import { usePolling } from '@/go/lib/use-polling';
import { Card, H, PrimaryButton, Press, Row, SecondaryButton, Txt } from '@/go/ui/kit';
import { BackButton } from '@/kuryer/parts';
import { w } from '@/go/ui/theme';

const NEXT_ACTION: Record<string, { labelKey: TranslationKey; action: string } | undefined> = {
  ASSIGNED: { labelKey: 'courier.accept', action: 'accept' },
  COURIER_ACCEPTED: { labelKey: 'courier.pickedUp', action: 'pickup' },
  PICKED_UP: { labelKey: 'courier.startDelivery', action: 'start' },
  IN_DELIVERY: { labelKey: 'courier.arrived', action: 'arrived' },
  ARRIVED: { labelKey: 'courier.delivered', action: 'delivered' },
};

type CourierOrder = OrderDetail & { partner: { name: string } };

/** app/courier/deliveries/[id]/page.tsx — one delivery: route, contents, map + navigators, chat, the next step. */
export default function DeliveryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useLocale();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [order, setOrder] = useState<CourierOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
// after "delivered" is pressed the meter stays on screen (with its last sum) until the final pay arrives
const [closing, setClosing] = useState(false);
  const [addressChanged, setAddressChanged] = useState(false);
  const lastAddress = useRef<string | null>(null);

  const load = useCallback(() => {
    api
      .get<CourierOrder>(`/orders/${id}`)
      .then((o) => {
        setOrder(o);
        setError(null);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : t('courier.loadError')));
  }, [id, t]);
  useEffect(load, [load]);
  const finished = order?.status === 'CANCELLED' || order?.status === 'DELIVERED';
  usePolling(load, 15000, !!order && !finished);

  // the client moved the point or changed the address on the way: say it loudly
  const addressKey = order ? `${order.deliveryLatitude ?? ''}|${order.deliveryLongitude ?? ''}|${order.deliveryComment ?? ''}|${order.receiverPhone ?? ''}` : null;
  useEffect(() => {
    if (addressKey === null) return;
    if (lastAddress.current !== null && lastAddress.current !== addressKey) {
      setAddressChanged(true);
      notifyOrderChange(t('courier.addressUpdated'), order?.deliveryComment || '', String(id));
      Vibration.vibrate([0, 250, 120, 250]);
    }
    lastAddress.current = addressKey;
  }, [addressKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Where the phone is right now: the last known fix is instant; a fresh one only when there is none, and not for long. */
  async function freshPosition() {
    try {
      const p =
        (await Location.getLastKnownPositionAsync({ maxAge: 10000, requiredAccuracy: 100 }).catch(() => null)) ??
        (await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), new Promise<null>((r) => setTimeout(() => r(null), 4000))]));
      if (!p) return null;
      const { latitude, longitude, accuracy } = p.coords;
      return { latitude, longitude, ...(accuracy != null ? { accuracy } : {}) };
    } catch {
      return null; // no position: the step still goes
    }
  }

  /**
   * Before a step the server measures by the courier's place or road. On shift the track has the road (kuryer/track.ts):
   * everything still waiting on the phone is sent first, so "delivered" prices a courier call by the whole road. Off shift
   * there is no track, and the position read right now is reported the old way.
   */
  async function reportPosition(action: string) {
    const onShift = await isTracking();
    // "delivered" fixes the price of a courier call by the road: a long stretch kept without a network gets the time to go
    if (onShift) await flushTrack(action === 'delivered' ? 30000 : 8000);
    if (action !== 'pickup' && onShift) return null;
    const fix = await freshPosition();
    if (fix && !onShift) await api.post('/couriers/me/location', fix).catch(() => undefined);
    return fix;
  }

  async function runAction(action: string) {
    setBusy(true);
    setError(null);
    if (action === 'delivered') setClosing(true);
    try {
      // «picked up» is measured against the restaurant: the position read right now goes with the tap
      const fix = action === 'pickup' || action === 'arrived' || action === 'delivered' ? await reportPosition(action) : null;
      await api.post(`/orders/${id}/${action}`, action === 'pickup' && fix ? fix : undefined);
      load();
      // the courier's pay is written a moment after the order closes: ask again quickly instead of waiting for the slow poll
      if (action === 'delivered') [600, 1400, 2800, 5000].forEach((ms) => setTimeout(load, ms));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('courier.actionError'));
setClosing(false);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
if (!closing) return;
if (order?.status === 'DELIVERED' && order.courierPay != null) setClosing(false);
const timer = setTimeout(() => setClosing(false), 8000);
return () => clearTimeout(timer);
}, [closing, order?.status, order?.courierPay]);

const top = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
      <BackButton />
      <H style={{ fontSize: 22, flex: 1, letterSpacing: -0.44 }} numberOfLines={2}>
        {order?.partner.name ?? ''}
      </H>
    </View>
  );

  if (!order) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 16, paddingTop: insets.top + 16 }}>
        {top}
        <Txt muted={!error} style={{ fontSize: 13 }}>{error ?? t('auth.loading')}</Txt>
      </View>
    );
  }

  const next = NEXT_ACTION[order.status];
  // every courier call: the taximeter runs from the restaurant, whether or not "picked up" was pressed and whether or not there is a point B
  const meterOn = order.source === 'PARTNER_COURIER' && (['COURIER_ACCEPTED', 'PICKED_UP', 'IN_DELIVERY', 'ARRIVED'].includes(order.status) || (closing && order.status === 'DELIVERED'));
  const pickup: MapPoint | null = order.branch.latitude != null && order.branch.longitude != null ? { lat: order.branch.latitude, lng: order.branch.longitude, label: order.branch.name } : null;
  const dropoff: MapPoint | null =
    order.deliveryLatitude != null && order.deliveryLongitude != null ? { lat: order.deliveryLatitude, lng: order.deliveryLongitude, label: order.deliveryComment || t('courier.deliverTo') } : null;
  const callPhone = order.receiverPhone || (order.client.phone && !order.client.phone.startsWith('tg:') ? order.client.phone : null);
  const payLabel =
    order.payment?.method === 'CASH' ? t('courier.cash') : order.payment?.method === 'CARD' ? t('cart.payment.card') : order.payment?.method === 'ONLINE' ? t('cart.payment.online') : t('courier.payment.OTHER');

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, paddingBottom: 40 + insets.bottom }} keyboardShouldPersistTaps="handled">
      {top}
      {!!order.orderNumber && (
        <Card style={{ alignItems: 'center' }}>
          <Txt weight={800} style={{ fontSize: 18 }}>🧾 №{order.orderNumber}</Txt>
          {!!order.posNumber && (
            <Txt weight={800} style={{ fontSize: 15, marginTop: 4 }}>
              {t('courier.posCheck')}: №{order.posNumber}
            </Txt>
          )}
        </Card>
      )}
      {addressChanged && order.status !== 'CANCELLED' && (
        <Card style={{ borderWidth: 1, borderColor: '#f0c36d' }}>
          <Txt weight={800}>📍 {t('courier.addressUpdated')}</Txt>
        </Card>
      )}
      {order.status === 'CANCELLED' && (
        <Card style={{ borderWidth: 1, borderColor: '#f3c6c2' }}>
          <Txt weight={800}>{t('courier.orderCancelled')}</Txt>
        </Card>
      )}

      <Card>
        <View style={{ flexDirection: 'row', gap: 12, paddingBottom: 18 }}>
          <View style={{ position: 'absolute', left: 14, top: 30, bottom: 0, width: 2, backgroundColor: c.border }} />
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 14 }}>🏪</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Txt muted style={{ fontSize: 12 }}>{t('courier.pickupFrom')}</Txt>
            <Txt weight={700} style={{ fontSize: 16 }}>{order.branch.address || order.branch.name}</Txt>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#e3f8e9', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 14 }}>📍</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Txt muted style={{ fontSize: 12 }}>{t('courier.deliverTo')}</Txt>
            <Txt weight={700} style={{ fontSize: 16 }}>{order.deliveryComment || '—'}</Txt>
            {!!order.receiverPhone && (
              <Txt weight={700} style={{ fontSize: 13, marginTop: 6 }}>
                🎁 {order.receiverName || ''} {order.receiverPhone}
              </Txt>
            )}
            {callPhone && (
              <Press onPress={() => Linking.openURL(`tel:${callPhone}`)} style={{ alignSelf: 'flex-start', marginTop: 8, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: c.accentBright }}>
                <Text style={[{ color: '#fff', fontSize: 13 }, w(800)]}>📞 {t('courier.call')}</Text>
              </Press>
            )}
          </View>
        </View>
      </Card>

      {order.items.length > 0 && (
        <Card>
          <Txt muted style={{ fontSize: 12, marginBottom: 6 }}>🍽 {t('courier.orderContents')}</Txt>
          <CourierOrderItems items={order.items} />
        </Card>
      )}

      {!!order.comment && (
        <Card style={{ borderWidth: 1, borderColor: '#f0c36d' }}>
          <Txt muted style={{ fontSize: 12 }}>💬 {t('courier.comment')}</Txt>
          <Txt weight={700} style={{ marginTop: 2 }}>{order.comment}</Txt>
        </Card>
      )}

      {(pickup || dropoff) && (
        <WebMap
          style={{ height: 220, marginBottom: 0 }}
          state={{
            fit: true,
            markers: [
              ...(pickup ? [{ id: 'shop', lat: pickup.lat, lng: pickup.lng, kind: 'shop' as const, label: '🏪' }] : []),
              ...(dropoff ? [{ id: 'dest', lat: dropoff.lat, lng: dropoff.lng, kind: 'pin' as const }] : []),
            ],
          }}
        />
      )}
      <NavigateButtons pickup={pickup} dropoff={dropoff} />

      {!String(order.client.phone ?? '').startsWith('tg:') && <OrderChat orderId={order.id} mySide="COURIER" />}

      {meterOn && <LiveMeter orderId={order.id} />}

      <Card style={{ marginTop: 14 }}>
        {!meterOn && (
          <Row>
            <Txt>{t('courier.sum')}</Txt>
            <Txt weight={700} style={{ fontSize: 17 }}>
              {order.total} {unitOf(order.currency, t)}
            </Txt>
          </Row>
        )}
        {meterOn ? null : order.courierPay != null && Number(order.deliveryFeeWaived ?? 0) > 0 ? (
          <View style={{ marginTop: 4 }}>
            <Txt weight={800} style={{ color: c.accent }}>🎁 {t('courier.freeDelivery')}</Txt>
            <Txt muted style={{ fontSize: 13, marginTop: 2 }}>{t('courier.freeDeliveryHint').replace('{sum}', `${order.courierPay} ${unitOf(order.currency, t)}`)}</Txt>
          </View>
        ) : order.courierPay != null ? (
          <Row style={{ marginTop: 4 }}>
            <Txt weight={800}>💰 {t('courier.youEarn')}</Txt>
            <Txt weight={800}>
              {order.courierPay} {unitOf(order.currency, t)}
            </Txt>
          </Row>
        ) : order.source === 'PARTNER_COURIER' ? (
          <Txt muted style={{ marginTop: 4, fontSize: 14 }}>💰 {t('courier.payAtDelivery')}</Txt>
        ) : null}
        {order.distanceKm != null && (
          <Row style={{ marginTop: 4 }}>
            <Txt muted style={{ fontSize: 14 }}>{t('courier.distance')}</Txt>
            <Txt muted style={{ fontSize: 14 }}>
              {order.distanceKm} {t('courier.km')}
            </Txt>
          </Row>
        )}
        {order.payment && (
          <Row style={{ marginTop: 4 }}>
            <Txt muted style={{ fontSize: 14 }}>{t('courier.payment')}</Txt>
            <Txt muted style={{ fontSize: 14 }}>{payLabel}</Txt>
          </Row>
        )}
      </Card>

      {error && <Txt style={{ color: c.hotInk, marginBottom: 10 }}>{error}</Txt>}
      {next && <PrimaryButton title={busy ? t('auth.loading') : t(next.labelKey)} disabled={busy} onPress={() => runAction(next.action)} />}
      <CantDeliver orderId={order.id} status={order.status} onReported={load} />
    </ScrollView>
  );
}

const BEFORE_PICKUP = ['ASSIGNED', 'COURIER_ACCEPTED'];
const CARRYING = ['PICKED_UP', 'IN_DELIVERY', 'ARRIVED'];
const REASONS: TranslationKey[] = ['courier.cantDeliver.transport', 'courier.cantDeliver.health', 'courier.cantDeliver.other'];

function CantDeliver({ orderId, status, onReported }: { orderId: string; status: string; onReported: () => void }) {
  const { t } = useLocale();
  const { c } = useTheme();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<TranslationKey>(REASONS[0]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reported, setReported] = useState(false);
  const before = BEFORE_PICKUP.includes(status);
  const carrying = CARRYING.includes(status);

  useEffect(() => {
    if (!before && !carrying) return;
    api
      .get<{ courierSelfReleaseEnabled?: boolean }>('/couriers/me/dispatch-settings')
      .then((s) => setAllowed(s.courierSelfReleaseEnabled === true))
      .catch(() => setAllowed(false));
  }, [before, carrying]);

  if (!before && !carrying) return null;
  if (allowed !== true) return null;
  if (reported) return <Txt muted style={{ textAlign: 'center', marginTop: 10, fontSize: 13 }}>{t('courier.cantDeliver.reported')}</Txt>;

  async function send() {
    const why = `${t(reason)}${note.trim() ? `: ${note.trim()}` : ''}`;
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ released: boolean }>(`/couriers/me/deliveries/${orderId}/release`, { reason: why });
      if (res.released) router.replace('/pro/courier');
      else {
        setReported(true);
        onReported();
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('courier.actionError'));
    } finally {
      setBusy(false);
    }
  }

  if (!open) return <SecondaryButton title={`⚠️ ${t('courier.cantDeliver.report')}`} style={{ marginTop: 10, width: '100%' }} onPress={() => setOpen(true)} />;

  return (
    <Card style={{ marginTop: 10 }}>
      <Txt weight={800} style={{ marginBottom: 6 }}>{t('courier.cantDeliver.report')}</Txt>
      <Txt muted style={{ fontSize: 13, marginBottom: 8 }}>{t(before ? 'courier.cantDeliver.reportHintBefore' : 'courier.cantDeliver.reportHint')}</Txt>
      <View style={{ gap: 6, marginBottom: 8 }}>
        {REASONS.map((r) => (
          <Pressable key={r} onPress={() => setReason(r)} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 4 }}>
            <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: reason === r ? c.accent : c.muted, alignItems: 'center', justifyContent: 'center' }}>
              {reason === r && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent }} />}
            </View>
            <Txt style={{ fontSize: 14 }}>{t(r)}</Txt>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder={t('courier.cantDeliver.note')}
        placeholderTextColor={c.muted}
        maxLength={150}
        style={[{ padding: 10, borderRadius: 10, borderWidth: 1, borderColor: c.border, color: c.ink, marginBottom: 8 }, w(500)]}
      />
      {error && <Txt style={{ color: c.hotInk, marginBottom: 8 }}>{error}</Txt>}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <SecondaryButton title={t('courier.cantDeliver.cancel')} disabled={busy} onPress={() => setOpen(false)} style={{ flex: 1, justifyContent: 'center' }} />
        <PrimaryButton title={busy ? t('auth.loading') : t('courier.cantDeliver.send')} disabled={busy} onPress={send} style={{ flex: 1, width: 'auto' }} />
      </View>
    </Card>
  );
}

interface Meter {
  live: boolean;
  staffCall?: boolean;
  distanceKm?: number | null;
  fee: number;
  kmOutside: number | null;
  courierPay: number | null;
  updatedAt: string | null;
}

function LiveMeter({ orderId }: { orderId: string }) {
  const { t } = useLocale();
  const { c } = useTheme();
  const [meter, setMeter] = useState<Meter | null>(null);
  const tick = useCallback(() => {
    api.get<Meter>(`/orders/${orderId}/meter`).then(setMeter).catch(() => undefined);
  }, [orderId]);
  useEffect(tick, [tick]);
  usePolling(tick, 3000);
  if (!meter) return null;
  const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU');
  const unit = t('common.sum');
  return (
    <Card style={{ borderWidth: 1, borderColor: c.accent, alignItems: 'center', marginTop: 14 }}>
      <Txt weight={800} muted style={{ fontSize: 12 }}>🧮 {t('courier.meterTitle')}</Txt>
      <Txt weight={800} style={{ fontSize: 38, lineHeight: 44, marginVertical: 6 }}>
        {fmt(meter.fee)} {unit}
      </Txt>
      <Txt muted style={{ fontSize: 13, textAlign: 'center' }}>
        {meter.staffCall || meter.distanceKm != null
          ? `${t('courier.meterRoad')}: ${meter.distanceKm ?? 0} ${t('courier.km')}${meter.kmOutside != null && meter.kmOutside > 0 ? ` · ${t('courier.meterOutside')}: ${meter.kmOutside} ${t('courier.km')}` : ''}`
          : meter.kmOutside != null && meter.kmOutside > 0
            ? `${t('courier.meterOutside')}: ${meter.kmOutside} ${t('courier.km')}`
            : t('courier.meterInCity')}
      </Txt>
      {meter.courierPay != null && (
        <Txt weight={800} style={{ marginTop: 6 }}>
          💰 {t('courier.youEarn')}: {fmt(meter.courierPay)} {unit}
        </Txt>
      )}
      <Txt muted style={{ fontSize: 12, marginTop: 6, textAlign: 'center' }}>{t(meter.staffCall ? 'courier.meterHintCall' : 'courier.meterHint')}</Txt>
    </Card>
  );
}
