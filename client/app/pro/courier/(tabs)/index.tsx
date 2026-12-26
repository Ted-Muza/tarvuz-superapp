import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { CourierBalanceCard, CourierOrderItems, CourierPowerTips } from '@/kuryer/components/CourierBits';
import CourierShell, { ShellPage } from '@/kuryer/components/CourierShell';
import { notifyOffer, playAlert } from '@/kuryer/alert';
import { api, ApiError } from '@/kuryer/api';
import { useAuth } from '@/kuryer/auth-context';
import { setShiftScreen } from '@/kuryer/location';
import { useLocale } from '@/go/lib/i18n';
import { unitOf } from '@/go/lib/money';
import { useTheme } from '@/go/lib/theme-context';
import { usePolling } from '@/go/lib/use-polling';
import { H, Press, Txt } from '@/go/ui/kit';
import { SoftCard } from '@/go/ui/Sheet';
import { heading, w } from '@/go/ui/theme';

interface OfferOrder {
  id: string;
  source?: string;
  total: string;
  currency: string;
  distanceKm?: string | null;
  deliveryComment?: string | null;
  comment?: string | null;
  paymentMethod: 'CASH' | 'CARD' | 'ONLINE';
  deliveryFeeWaived?: string | null;
  branch: { name: string; address?: string | null; partner: { name: string } };
  items: { quantity: number; product: { name: string }; modifiers?: { modifier?: { name: string } | null }[] }[];
  deliveryAddress?: { street?: string | null; house?: string | null; district?: string | null; label?: string | null } | null;
}

interface Offer {
  id: string;
  pool?: boolean;
  expiresAt: string;
  courierPay?: number | null;
  delivery: { order: OfferOrder };
}

function KeepAwake() {
  useKeepAwake();
  return null;
}

/** app/courier/page.tsx — the shift tab: the offer card with its countdown, other free orders, "waiting for an order". */
export default function ShiftScreen() {
  const { courier } = useAuth();
  const { t } = useLocale();
  const { c } = useTheme();
  const [offers, setOffers] = useState<Offer[]>([]);
  const offer = offers[0] ?? null;
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [responding, setResponding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationMsg, setLocationMsg] = useState<string | null>(null);
  const isOnline = courier?.status === 'ONLINE' || courier?.status === 'BUSY';
  const pulse = useRef(new Animated.Value(0)).current;

  const poll = useCallback(async () => {
    try {
      const fetched = await api.get<Offer[]>('/couriers/me/offers');
      const sorted = [...fetched].sort((a, b) => Number(!!a.pool) - Number(!!b.pool));
      setOffers((prev) => (prev.length === sorted.length && prev.every((o, i) => o.id === sorted[i].id) ? prev : sorted));
    } catch {
      // the last list stays
    }
  }, []);
  useEffect(() => {
    if (isOnline) poll();
    else setOffers([]);
  }, [isOnline, poll]);
  // a 20 s answer window: the card must appear within a couple of seconds
  usePolling(poll, 2000, isOnline);
  // while this screen is in front it finds the offers itself; anywhere else the shift's background service does (and rings)
  useFocusEffect(
    useCallback(() => {
      setShiftScreen(true);
      return () => setShiftScreen(false);
    }, []),
  );

  // a new offer rings: once for an open order, every 3 s for a personal one
  const offerId = offer?.id;
  const offerIsOpen = !!offer?.pool;
  useEffect(() => {
    if (!offerId || !offer) return;
    playAlert();
    notifyOffer(t('courierShell.offerTitle'), `${offer.delivery.order.branch.partner.name} · ${offer.delivery.order.total} ${unitOf(offer.delivery.order.currency, t)}`, offerId);
    if (offerIsOpen) return;
    const interval = setInterval(playAlert, 3000);
    return () => clearInterval(interval);
  }, [offerId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!offer) return;
    function tick() {
      const remaining = Math.max(0, Math.round((new Date(offer!.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0) setOffers((prev) => prev.filter((o) => o.id !== offer!.id));
    }
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [offer]);

  const urgent = !!offer && secondsLeft <= 10;
  useEffect(() => {
    if (!urgent) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [urgent, pulse]);

  async function respond(accept: boolean, target: Offer | null = offer) {
    if (!target) return;
    setResponding(true);
    setError(null);
    try {
      const result = await api.post<{ accepted: boolean }>(`/couriers/offers/${target.id}/respond`, { accept });
      if (result.accepted) router.push({ pathname: '/pro/courier/delivery/[id]', params: { id: target.delivery.order.id } });
      setOffers((prev) => prev.filter((o) => o.id !== target.id));
    } catch (e) {
      setError(e instanceof ApiError ? (/already been responded to|^Offer not found|has expired/i.test(e.message) ? 'Bu zakaz endi mavjud emas: uni boshqa kuryer olgan yoki vaqti tugagan · Этот заказ уже недоступен: его взял другой курьер или время вышло' : e.message) : t('courierShell.offerError')); setTimeout(() => setError(null), 6000);
      setOffers((prev) => prev.filter((o) => o.id !== target.id));
    } finally {
      setResponding(false);
    }
  }

  async function updateLocation() {
    setLocating(true);
    setLocationMsg(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new Error('denied');
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await api.post('/couriers/me/location', { latitude: p.coords.latitude, longitude: p.coords.longitude, ...(p.coords.accuracy != null ? { accuracy: p.coords.accuracy } : {}) });
      setLocationMsg(t('courier.locationUpdated'));
    } catch (e) {
      setLocationMsg(e instanceof ApiError ? e.message : t('courier.locationError'));
    } finally {
      setLocating(false);
    }
  }

  const o = offer?.delivery.order;
  const dropoff = o ? [o.deliveryAddress?.district, o.deliveryAddress?.street, o.deliveryAddress?.house].filter(Boolean).join(', ') || o.deliveryComment || '—' : '';

  return (
    <CourierShell>
      {isOnline && <KeepAwake />}
      <ShellPage>
        {error && <Txt style={{ color: c.hotInk, marginBottom: 12 }}>{error}</Txt>}
        <CourierPowerTips />
        <CourierBalanceCard />

        {!isOnline && <Txt muted style={{ textAlign: 'center', paddingVertical: 20, fontSize: 13 }}>{t('courier.goOnlineHint')}</Txt>}

        {isOnline && offer && o && (
          <Animated.View
            style={{
              borderRadius: 20,
              overflow: 'hidden',
              borderWidth: 2,
              borderColor: c.coral,
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.015] }) }],
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 11, paddingHorizontal: 15, backgroundColor: c.coral }}>
              <Text style={[{ fontSize: 12, color: '#fff', letterSpacing: 0.7 }, w(800)]}>{offer.pool ? t('courier.freeOrder') : t('courierShell.offerTitle')}</Text>
              <Animated.Text style={[heading, { fontSize: 14, color: '#fff', transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }] }]}>
                {Math.floor(secondsLeft / 60)}:{(secondsLeft % 60).toString().padStart(2, '0')}
              </Animated.Text>
            </View>
            <View style={{ padding: 15, backgroundColor: c.card, gap: 13 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                <H style={{ fontSize: 26 }}>{o.total}</H>
                <Txt weight={800} muted style={{ fontSize: 12 }}>
                  {unitOf(o.currency, t)}
                  {o.distanceKm != null && ` · ${o.distanceKm} ${t('courier.km')}`}
                </Txt>
              </View>
              {offer.courierPay != null && Number(o.deliveryFeeWaived ?? 0) > 0 ? (
                <View>
                  <Txt weight={800} style={{ fontSize: 15, color: c.accent }}>🎁 {t('courier.freeDelivery')}</Txt>
                  <Txt weight={600} muted style={{ fontSize: 12, marginTop: 2 }}>
                    {t('courier.freeDeliveryHint').replace('{sum}', `${offer.courierPay} ${unitOf(o.currency, t)}`)}
                  </Txt>
                </View>
              ) : offer.courierPay != null ? (
                <Txt weight={800} style={{ fontSize: 15, color: c.accent }}>
                  💰 {t('courier.youEarn')}: {offer.courierPay} {unitOf(o.currency, t)}
                </Txt>
              ) : o.source === 'PARTNER_COURIER' ? (
                <Txt weight={700} muted style={{ fontSize: 13 }}>💰 {t('courier.payAtDelivery')}</Txt>
              ) : null}

              <View style={{ gap: 11 }}>
                <View style={{ flexDirection: 'row', gap: 11 }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.crust, marginTop: 5 }} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt weight={800} muted style={{ fontSize: 12, letterSpacing: 0.7 }}>{t('courierShell.offerPickup')}</Txt>
                    <Txt weight={800} style={{ fontSize: 14, marginTop: 2 }}>
                      {o.branch.partner.name}, {o.branch.address || o.branch.name}
                    </Txt>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 11 }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.coral, marginTop: 5 }} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt weight={800} muted style={{ fontSize: 12, letterSpacing: 0.7 }}>{t('courierShell.offerDropoff')}</Txt>
                    <Txt weight={800} style={{ fontSize: 14, marginTop: 2 }}>{dropoff}</Txt>
                  </View>
                </View>
              </View>

              {!!o.comment && (
                <View style={{ backgroundColor: c.warnBg, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10 }}>
                  <Txt weight={700} style={{ fontSize: 13, color: c.warnInk }}>💬 {o.comment}</Txt>
                </View>
              )}

              {o.items.length > 0 && (
                <SoftCard style={{ marginTop: 0, paddingVertical: 8, paddingHorizontal: 10 }}>
                  <CourierOrderItems items={o.items} limit={5} />
                </SoftCard>
              )}

              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {o.paymentMethod === 'CASH' && (
                  <View style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8, backgroundColor: c.warnBg }}>
                    <Text style={[{ fontSize: 12, color: c.warnInk }, w(800)]}>
                      {t('courier.cash')} {o.total}
                    </Text>
                  </View>
                )}
                <View style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8, backgroundColor: c.soft }}>
                  <Text style={[{ fontSize: 12, color: c.ink }, w(800)]}>
                    {o.items.length === 0 ? t('courier.partnerOrder') : `${o.items.reduce((s, i) => s + i.quantity, 0)} ${t('courier.items')}`}
                  </Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Press disabled={responding} onPress={() => respond(false)} style={{ flex: 1, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: c.line, alignItems: 'center' }}>
                  <Text style={[{ fontSize: 13, color: c.muted }, w(800)]}>{t('courierShell.offerDecline')}</Text>
                </Press>
                <Press sink={0.95} disabled={responding} onPress={() => respond(true)} style={{ flex: 1.6, padding: 14, borderRadius: 14, backgroundColor: c.accentBright, alignItems: 'center' }}>
                  <Text style={[{ fontSize: 13, color: '#fff' }, w(800)]}>{t('courierShell.offerAccept')}</Text>
                </Press>
              </View>
            </View>
          </Animated.View>
        )}

        {isOnline && offers.length > 1 && (
          <SoftCard>
            <Txt weight={800} style={{ marginBottom: 8 }}>{t('courier.otherFreeOrders')}</Txt>
            {offers.slice(1).map((x) => (
              <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.border }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt weight={800} style={{ fontSize: 14 }}>{x.delivery.order.branch.partner.name}</Txt>
                  <Txt muted style={{ fontSize: 12 }}>
                    {x.delivery.order.total} {unitOf(x.delivery.order.currency, t)}
                    {x.delivery.order.distanceKm != null && ` · ${x.delivery.order.distanceKm} ${t('courier.km')}`}
                  </Txt>
                </View>
                <Press disabled={responding} onPress={() => respond(true, x)} style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: c.accentBright }}>
                  <Text style={[{ fontSize: 13, color: '#fff' }, w(800)]}>{t('courierShell.offerAccept')}</Text>
                </Press>
              </View>
            ))}
          </SoftCard>
        )}

        {isOnline && !offer && (
          <View style={{ paddingVertical: 26, paddingHorizontal: 20, borderRadius: 20, backgroundColor: c.soft, alignItems: 'center' }}>
            <Text style={{ fontSize: 26 }}>🛵</Text>
            <H style={{ fontSize: 16, marginTop: 10, textAlign: 'center' }}>{t('courierShell.waitingTitle')}</H>
            <Txt muted style={{ fontSize: 13, marginTop: 6, lineHeight: 19, textAlign: 'center' }}>{t('courierShell.waitingHint')}</Txt>
          </View>
        )}

        {isOnline && (
          <SoftCard>
            <Press disabled={locating} onPress={updateLocation} style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: c.accentBright, alignItems: 'center' }}>
              <Text style={[{ color: '#fff', fontSize: 13 }, w(800)]}>{locating ? t('auth.loading') : t('courier.updateLocation')}</Text>
            </Press>
            {locationMsg && <Txt muted style={{ fontSize: 13 }}>{locationMsg}</Txt>}
          </SoftCard>
        )}
      </ShellPage>
    </CourierShell>
  );
}
