import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AuthGate from '@/go/components/AuthGate';
import LocationPicker, { PickedPlace } from '@/go/components/LocationPicker';
import { Image } from 'expo-image';
import { api, ApiError, Branch, SavedAddress, thumbUrl } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { branchState, opensText } from '@/go/lib/branch-hours';
import { useCart } from '@/go/lib/cart-context';
import { useLocale } from '@/go/lib/i18n';
import { useOrdersOpen } from '@/go/lib/orders-open';
import { usePublicConfig } from '@/go/lib/public-config';
import { useTheme } from '@/go/lib/theme-context';
import { H, Press, Row, SecondaryButton, Txt } from '@/go/ui/kit';
import { BackButton } from '@/go/ui/parts';
import { Sheet, SoftCard } from '@/go/ui/Sheet';
import { heading, themed, w } from '@/go/ui/theme';

const PHONE_RE = /^\+?\d{9,15}$/;
const cleanPhone = (raw: string) => raw.replace(/[\s()-]/g, '');
const DELIVERY_FEE_ESTIMATE = 8000;

interface DeliveryQuote {
  fee: number;
  distanceKm: number | null;
  basis: 'zone' | 'per-km' | 'default' | 'free' | 'first-order' | 'city' | 'beyond-city';
  regularFee?: number;
}

const useStyles = themed((c) => ({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, borderWidth: 1, borderColor: c.line, borderRadius: 16 },
  lineImage: { width: 56, height: 56, borderRadius: 12, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' },
  lineImageText: { fontSize: 12, color: c.muted, ...w(800) },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 6, paddingHorizontal: 11, borderRadius: 12, backgroundColor: c.soft },
  stepBtn: { fontSize: 18, color: c.accent, ...w(800) },
  stepQty: { fontSize: 14, color: c.ink, ...w(800) },
  grid: { flexDirection: 'row', gap: 8, marginVertical: 14 },
  fPill: { flex: 1, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: c.line, alignItems: 'center' },
  fPillOn: { backgroundColor: c.crust, borderColor: c.crust },
  fPillText: { fontSize: 13, color: c.muted, ...w(800) },
  label: { fontSize: 12, letterSpacing: 1.2, color: c.muted, ...w(800) },
  addressPill: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 14, borderRadius: 14, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.accent },
  input: { width: '100%', paddingVertical: 13, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.card, color: c.ink, fontSize: 14, ...w(600) },
  locBtn: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: c.accentBright },
  locBtnText: { color: '#fff', fontSize: 13, ...w(800) },
  payOption: { paddingVertical: 13, paddingHorizontal: 14, borderRadius: 14, backgroundColor: c.card },
  payOptionOn: { backgroundColor: c.crust },
  payText: { fontSize: 14, color: c.ink, ...w(800) },
  totals: { marginTop: 12, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: c.line, gap: 9 },
  tRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  tLabel: { fontSize: 13, color: c.muted, ...w(700), flexShrink: 1 },
  tValue: { fontSize: 13, color: c.ink, ...w(700) },
  tHot: { fontSize: 13, color: c.coral, ...w(800) },
  submit: {
    position: 'absolute',
    left: 16,
    right: 16,
    padding: 17,
    borderRadius: 18,
    backgroundColor: c.crust,
    alignItems: 'center',
    shadowColor: '#0a4f3c',
    shadowOpacity: 0.5,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  submitText: { color: '#fff', fontSize: 15, textAlign: 'center', ...w(800) },
  check: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: c.muted, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: c.accent, borderColor: c.accent },
}));

function Check({ on }: { on: boolean }) {
  const s = useStyles();
  return <View style={[s.check, on && s.checkOn]}>{on && <Text style={{ color: '#fff', fontSize: 12, lineHeight: 14 }}>✓</Text>}</View>;
}

/** app/cart/page.tsx — the cart and checkout. */
export default function CartScreen() {
  return (
    <AuthGate>
      <CartContent />
    </AuthGate>
  );
}

function CartContent() {
  const s = useStyles();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const { t, locale } = useLocale();
  const ordersOpen = useOrdersOpen();
  const [address, setAddress] = useState('');
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[] | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [addressSheet, setAddressSheet] = useState(false);
  const [serviceFee, setServiceFee] = useState(0);
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryQuote | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discountAmount: number } | null>(null);
  const [applyingPromo, setApplyingPromo] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [showMap, setShowMap] = useState(false);
  const autoAddress = useRef('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CARD' | 'ONLINE'>('CASH');
  const checkoutKey = useRef<string | null>(null);
  const publicConfig = usePublicConfig();
  const onlinePayments = !!publicConfig?.onlinePayments;
  useEffect(() => {
    if (!onlinePayments && paymentMethod !== 'CASH') setPaymentMethod('CASH');
  }, [onlinePayments, paymentMethod]);
  const [deliverLater, setDeliverLater] = useState(false);
  const [scheduledAt, setScheduledAt] = useState<Date | null>(null);
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const [fulfillmentType, setFulfillmentType] = useState<'DELIVERY' | 'PICKUP'>('DELIVERY');
  useEffect(() => {
    checkoutKey.current = null;
  }, [cart.lines, paymentMethod, fulfillmentType]);
  const [allowsPickup, setAllowsPickup] = useState(true);
  const [tipAmount, setTipAmount] = useState(0);
  const [loyaltyBalance, setLoyaltyBalance] = useState(0);
  const [usePoints, setUsePoints] = useState(false);
  const [redeemableAmount, setRedeemableAmount] = useState(0);
  const [branchAddress, setBranchAddress] = useState<string | null>(null);
  const [branchInfo, setBranchInfo] = useState<Branch | null>(null);
  const [autoDiscount, setAutoDiscount] = useState<{ discountAmount: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { client, refreshClient } = useAuth();
  const hasRealPhone = !!client?.phone && !client.phone.startsWith('tg:');
  const [phoneInput, setPhoneInput] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [forFriend, setForFriend] = useState(false);
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');

  async function savePhone() {
    const cleaned = cleanPhone(phoneInput);
    if (!PHONE_RE.test(cleaned)) {
      setPhoneError(t('cart.phoneInvalid'));
      return;
    }
    setSavingPhone(true);
    setPhoneError(null);
    try {
      await api.patch('/clients/me', { phone: cleaned });
      await refreshClient();
    } catch (e) {
      setPhoneError(e instanceof ApiError ? e.message : t('cart.submitError'));
    } finally {
      setSavingPhone(false);
    }
  }

  function onMapPick(lat: number, lng: number, place?: PickedPlace) {
    setCoords({ lat, lng });
    setSelectedAddressId('');
    if (place?.text && (place.chosen || !address || address === autoAddress.current)) {
      setAddress(place.text);
      autoAddress.current = place.text;
    }
  }

  useEffect(() => {
    if (cart.productsTotal === 0) {
      setServiceFee(0);
      return;
    }
    api
      .get<{ feeAmount: number }>(`/service-fee-tiers/preview?productsTotal=${cart.productsTotal}`)
      .then((res) => setServiceFee(res.feeAmount))
      .catch(() => setServiceFee(0));
  }, [cart.productsTotal]);

  useEffect(() => {
    if (fulfillmentType !== 'DELIVERY' || !cart.branchId) {
      setDeliveryQuote(null);
      return;
    }
    let cancelled = false;
    const point = coords ? `&lat=${coords.lat}&lng=${coords.lng}` : '';
    api
      .get<DeliveryQuote>(`/orders/delivery-quote?branchId=${encodeURIComponent(cart.branchId)}${point}`)
      .then((q) => !cancelled && setDeliveryQuote(q))
      .catch(() => !cancelled && setDeliveryQuote(null));
    return () => {
      cancelled = true;
    };
  }, [fulfillmentType, cart.branchId, coords]);

  // Bahor's disposable containers: the server works them out by the same rule it applies to the order (container-fee.ts).
  const [containers, setContainers] = useState<{ lines: { productId: string; name: string; price: number; quantity: number }[]; total: number }>({ lines: [], total: 0 });
  const containerKey = cart.lines.map((l) => `${l.product.id}:${l.quantity}`).join(',');
  useEffect(() => {
    if (!cart.partnerId || cart.lines.length === 0) {
      setContainers({ lines: [], total: 0 });
      return;
    }
    let cancelled = false;
    api
      .post<{ lines: { productId: string; name: string; price: number; quantity: number }[]; total: number }>('/orders/container-quote', {
        partnerId: cart.partnerId,
        items: cart.lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
      })
      .then((r) => {
        if (!cancelled) setContainers(r ?? { lines: [], total: 0 });
      })
      .catch(() => {
        if (!cancelled) setContainers({ lines: [], total: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, [cart.partnerId, containerKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // one request for the partner: whether it offers pickup, and the branch's address for it
  useEffect(() => {
    if (!cart.partnerId) return;
    api
      .get<{ allowsPickup?: boolean; branches?: { id: string; address?: string | null }[] }>(`/partners/${cart.partnerId}`)
      .then((p) => {
        const allowed = p.allowsPickup ?? true;
        setAllowsPickup(allowed);
        if (!allowed) setFulfillmentType('DELIVERY');
        setBranchAddress(p.branches?.find((b) => b.id === cart.branchId)?.address ?? null);
      })
      .catch(() => setAllowsPickup(true));
  }, [cart.partnerId, cart.branchId]);

  useEffect(() => {
    if (cart.productsTotal === 0 || !cart.partnerId || appliedPromo) {
      setAutoDiscount(null);
      return;
    }
    api
      .get<{ discountAmount: number } | null>(`/promo-codes/auto-preview?partnerId=${cart.partnerId}&productsTotal=${cart.productsTotal}`)
      .then(setAutoDiscount)
      .catch(() => setAutoDiscount(null));
  }, [cart.productsTotal, cart.partnerId, appliedPromo]);

  useEffect(() => {
    api
      .get<{ balance: number }>('/loyalty-cashback/balance')
      .then((r) => setLoyaltyBalance(r.balance))
      .catch(() => setLoyaltyBalance(0));
  }, []);

  useEffect(() => {
    if (!usePoints || cart.productsTotal === 0) {
      setRedeemableAmount(0);
      return;
    }
    api
      .get<{ redeemable: number }>(`/loyalty-cashback/preview?pointsToRedeem=${loyaltyBalance}&productsTotal=${cart.productsTotal}`)
      .then((r) => setRedeemableAmount(r.redeemable))
      .catch(() => setRedeemableAmount(0));
  }, [usePoints, cart.productsTotal, loyaltyBalance]);

  useEffect(() => {
    if (!cart.branchId) return;
    const load = () => {
      api.get<Branch>(`/partners/branches/${cart.branchId}/info`).then(setBranchInfo).catch(() => undefined);
    };
    load();
    const id = setInterval(load, 60000);
    return () => clearInterval(id);
  }, [cart.branchId]);

  useEffect(() => {
    api
      .get<SavedAddress[]>('/clients/me/addresses')
      .then((list) => {
        setSavedAddresses(list);
        const def = list.find((a) => a.isDefault);
        if (def) applySavedAddress(def);
      })
      .catch(() => setSavedAddresses([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mapAutoOpened = useRef(false);
  useEffect(() => {
    if (fulfillmentType !== 'DELIVERY' || savedAddresses === null || coords || mapAutoOpened.current || cart.lines.length === 0) return;
    mapAutoOpened.current = true;
    setShowMap(true);
  }, [fulfillmentType, savedAddresses, coords, cart.lines.length]);

  function applySavedAddress(addr: SavedAddress) {
    setSelectedAddressId(addr.id);
    setAddress([addr.street, addr.house, addr.apartment ? `${t('addresses.aptShort')} ${addr.apartment}` : null, addr.comment].filter(Boolean).join(', '));
    if (addr.latitude != null && addr.longitude != null) setCoords({ lat: addr.latitude, lng: addr.longitude });
  }

  if (cart.lines.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 16, paddingTop: insets.top + 16 }}>
        <H style={{ fontSize: 22, letterSpacing: -0.44, marginTop: 4, marginBottom: 16 }}>{t('cart.title')}</H>
        <Txt muted style={{ fontSize: 13 }}>{t('cart.empty')}</Txt>
      </View>
    );
  }

  async function applyPromo() {
    if (!promoCode.trim()) return;
    setApplyingPromo(true);
    setPromoError(null);
    try {
      const result = await api.get<{ discountAmount: number }>(
        `/promo-codes/preview?code=${encodeURIComponent(promoCode.trim().toUpperCase())}&partnerId=${cart.partnerId}&productsTotal=${cart.productsTotal}`,
      );
      setAppliedPromo({ code: promoCode.trim().toUpperCase(), discountAmount: result.discountAmount });
    } catch (e) {
      setAppliedPromo(null);
      setPromoError(e instanceof ApiError ? e.message : t('cart.promoError'));
    } finally {
      setApplyingPromo(false);
    }
  }

  const effectiveDeliveryFee = fulfillmentType === 'PICKUP' ? 0 : (deliveryQuote?.fee ?? DELIVERY_FEE_ESTIMATE);
  const effectiveDiscount = appliedPromo?.discountAmount ?? autoDiscount?.discountAmount ?? 0;
  const effectiveTip = fulfillmentType === 'PICKUP' ? 0 : tipAmount;
  const total = cart.productsTotal + containers.total + effectiveDeliveryFee + serviceFee - effectiveDiscount + effectiveTip - redeemableAmount;
  const belowMinimum = cart.minOrderAmount != null && cart.productsTotal < cart.minOrderAmount;
  const restaurantClosed = !!branchInfo && !branchState(branchInfo).open && !(deliverLater && !!scheduledAt);
  const needsPoint = fulfillmentType === 'DELIVERY' && !coords;
  const blocked = submitting || belowMinimum || ordersOpen.closed || restaurantClosed;

  async function submitOrder() {
    if (!hasRealPhone) return setError(t('cart.phoneRequired'));
    if (fulfillmentType === 'DELIVERY' && !coords) {
      setError(t('cart.pointRequired'));
      setShowMap(true);
      return;
    }
    if (fulfillmentType === 'DELIVERY' && !address.trim()) return setError(t('cart.addressRequired'));
    const friendPhone = forFriend ? cleanPhone(receiverPhone) : '';
    if (forFriend && !friendPhone) return setError(t('cart.receiverPhoneRequired'));
    if (forFriend && !PHONE_RE.test(friendPhone)) return setError(t('cart.phoneInvalid'));
    if (deliverLater && !scheduledAt) return setError(t('cart.scheduledAtRequired'));
    setSubmitting(true);
    setError(null);
    try {
      checkoutKey.current ??= `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
      const order = await api.post<{ id: string }>('/delivery/orders', {
        idempotencyKey: checkoutKey.current,
        partnerId: cart.partnerId,
        branchId: cart.branchId,
        source: 'MINI_APP',
        fulfillmentType,
        tipAmount: effectiveTip,
        pointsToRedeem: redeemableAmount,
        items: cart.lines.map((l) => ({ productId: l.product.id, quantity: l.quantity, modifiers: l.modifierIds.map((modifierId) => ({ modifierId })), ...(l.comment?.trim() ? { comment: l.comment.trim() } : {}) })),
        ...(fulfillmentType === 'DELIVERY'
          ? { delivery: { comment: address, ...(coords ? { latitude: coords.lat, longitude: coords.lng } : {}), ...(selectedAddressId ? { addressId: selectedAddressId } : {}) } }
          : {}),
        paymentMethod,
        promoCode: appliedPromo?.code,
        ...(forFriend && friendPhone ? { receiverPhone: friendPhone, ...(receiverName.trim() ? { receiverName: receiverName.trim() } : {}) } : {}),
        ...(deliverLater && scheduledAt ? { scheduledAt: scheduledAt.toISOString() } : {}),
      });
      cart.clear();
      if (paymentMethod === 'CARD' || paymentMethod === 'ONLINE') {
        try {
          const checkout = await api.get<{ payUrl: string }>(`/orders/${order.id}/checkout`);
          WebBrowser.openBrowserAsync(checkout.payUrl).catch(() => {});
        } catch {
          // the order exists (payment pending): the client can pay from the order page
        }
      }
      router.navigate('/delivery/orders');
      setTimeout(() => router.push({ pathname: '/delivery/orders/[id]', params: { id: order.id } }), 50);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('cart.submitError'));
    } finally {
      setSubmitting(false);
    }
  }

  const selectedAddress = savedAddresses?.find((a) => a.id === selectedAddressId);
  const scheduledText = scheduledAt
    ? `${scheduledAt.toLocaleDateString(locale === 'uz' ? 'uz-UZ' : 'ru-RU', { day: 'numeric', month: 'long' })}, ${String(scheduledAt.getHours()).padStart(2, '0')}:${String(scheduledAt.getMinutes()).padStart(2, '0')}`
    : '—';
  const opensClosed = opensText(branchInfo?.nextOpenAt, locale);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: 110 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: insets.top + 16, paddingBottom: 10 }}>
          <BackButton />
          <H style={{ fontSize: 21 }}>{t('cart.title')}</H>
        </View>

        <View style={{ paddingHorizontal: 16 }}>
          <View style={{ gap: 10 }}>
            {cart.lines.map((line, index) => {
              const modifierNames = line.modifierIds.map((id) => line.product.modifiers.find((m) => m.id === id)?.name).filter(Boolean);
              const unitPrice = Number(line.product.price) + line.modifierIds.reduce((sum, id) => sum + Number(line.product.modifiers.find((m) => m.id === id)?.priceDelta ?? 0), 0);
              return (
                <View key={`${line.product.id}-${index}`} style={s.line}>
                  <View style={[s.lineImage, line.product.imageUrl ? { overflow: 'hidden' } : null]}>
                    {line.product.imageUrl ? (
                      <Image
                        source={{ uri: thumbUrl(line.product.imageUrl, 120, 120) }}
                        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                      />
                    ) : (
                      <Text style={s.lineImageText}>{t('catalog.photoShort')}</Text>
                    )}
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <Txt weight={800} style={{ fontSize: 14 }}>{line.product.name}</Txt>
                    {modifierNames.length > 0 && <Txt weight={600} muted style={{ fontSize: 12 }}>{modifierNames.join(', ')}</Txt>}
                    <Txt weight={800} style={{ fontSize: 13, color: c.accent }}>
                      {unitPrice} {t('common.sum')}
                    </Txt>
                    <TextInput
                      value={line.comment ?? ''}
                      onChangeText={(text) => cart.setComment(index, text)}
                      maxLength={300}
                      placeholder={locale === 'uz' ? 'Taom uchun izoh (masalan: piyozsiz)' : 'Комментарий к блюду (например: без лука)'}
                      placeholderTextColor={c.muted}
                      style={{ fontSize: 12, color: c.ink, borderWidth: 1, borderColor: 'rgba(128,128,128,0.35)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginTop: 4 }}
                    />
                  </View>
                  <View style={s.stepper}>
                    <Pressable hitSlop={8} onPress={() => (line.quantity === 1 ? cart.removeLine(index) : cart.setQuantity(index, line.quantity - 1))}>
                      <Text style={s.stepBtn}>−</Text>
                    </Pressable>
                    <Text style={s.stepQty}>{line.quantity}</Text>
                    <Pressable hitSlop={8} onPress={() => cart.setQuantity(index, line.quantity + 1)}>
                      <Text style={s.stepBtn}>+</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>

          {allowsPickup && (
            <View style={s.grid}>
              {(['DELIVERY', 'PICKUP'] as const).map((f) => (
                <Press key={f} style={[s.fPill, fulfillmentType === f && s.fPillOn]} onPress={() => setFulfillmentType(f)}>
                  <Text style={[s.fPillText, fulfillmentType === f && { color: '#fff' }]}>
                    {f === 'DELIVERY' ? `🛵 ${t('cart.fulfillmentDelivery')}` : `🏃 ${t('cart.fulfillmentPickup')}`}
                  </Text>
                </Press>
              ))}
            </View>
          )}

          {fulfillmentType === 'PICKUP' ? (
            <SoftCard>
              <Text style={s.label}>{t('cart.pickupAddressLabel').toUpperCase()}</Text>
              <View style={s.addressPill}>
                <Text style={{ fontSize: 16 }}>📍</Text>
                <Txt weight={800} style={{ fontSize: 14, flex: 1 }}>{branchAddress || t('cart.pickupAddressLoading')}</Txt>
              </View>
              <Txt muted style={{ fontSize: 12 }}>{t('cart.pickupHint')}</Txt>
            </SoftCard>
          ) : (
            <SoftCard>
              <Text style={s.label}>{t('cart.addressLabel').toUpperCase()}</Text>
              {savedAddresses && savedAddresses.length > 0 && (
                <Press style={[s.input, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]} onPress={() => setAddressSheet(true)}>
                  <Text style={[{ fontSize: 14, color: c.ink, flex: 1 }, w(600)]} numberOfLines={1}>
                    {selectedAddress
                      ? `${selectedAddress.label || selectedAddress.street || selectedAddress.comment}${selectedAddress.isDefault ? ` (${t('addresses.default')})` : ''}`
                      : t('addresses.selectNew')}
                  </Text>
                  <Text style={{ color: c.muted, fontSize: 12 }}>▾</Text>
                </Press>
              )}
              <TextInput
                value={address}
                onChangeText={(v) => {
                  setAddress(v);
                  setSelectedAddressId('');
                }}
                placeholder={t('cart.addressPlaceholder')}
                placeholderTextColor={c.muted}
                style={s.input}
              />
              <Press style={[s.locBtn, needsPoint && { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: c.hotInk }]} onPress={() => setShowMap((v) => !v)}>
                <Text style={[s.locBtnText, needsPoint && { color: c.hotInk }]}>
                  {showMap ? t('map.hideMap') : coords ? t('cart.locationDone') : `📍 ${t('cart.pointRequiredButton')}`}
                </Text>
              </Press>
              {showMap && <LocationPicker value={coords} onChange={onMapPick} height={240} />}
            </SoftCard>
          )}

          <SoftCard>
            <Text style={s.label}>{t('cart.phoneLabel').toUpperCase()}</Text>
            {hasRealPhone ? (
              <Txt weight={800} style={{ fontSize: 15 }}>📞 {client?.phone}</Txt>
            ) : (
              <>
                <Txt muted style={{ fontSize: 12 }}>{t('cart.phoneWhy')}</Txt>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    keyboardType="phone-pad"
                    value={phoneInput}
                    onChangeText={setPhoneInput}
                    placeholder={t('cart.phonePlaceholder')}
                    placeholderTextColor={c.muted}
                    style={[s.input, { flex: 1, width: 'auto' }]}
                  />
                  <SecondaryButton title={t('cart.phoneSave')} disabled={savingPhone || !phoneInput.trim()} onPress={savePhone} style={{ justifyContent: 'center' }} />
                </View>
                {phoneError && <Txt style={{ color: c.hotInk, fontSize: 13 }}>{phoneError}</Txt>}
              </>
            )}
            <Pressable onPress={() => setForFriend((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
              <Check on={forFriend} />
              <Txt weight={700} style={{ fontSize: 14 }}>{t('cart.forFriend')}</Txt>
            </Pressable>
            {forFriend && (
              <>
                <TextInput value={receiverName} onChangeText={setReceiverName} placeholder={t('cart.receiverName')} placeholderTextColor={c.muted} style={s.input} />
                <TextInput
                  keyboardType="phone-pad"
                  value={receiverPhone}
                  onChangeText={setReceiverPhone}
                  placeholder={t('cart.receiverPhone')}
                  placeholderTextColor={c.muted}
                  style={s.input}
                />
                <Txt muted style={{ fontSize: 12 }}>{t('cart.receiverHint')}</Txt>
              </>
            )}
          </SoftCard>

          <SoftCard>
            <Text style={s.label}>{t('cart.paymentLabel').toUpperCase()}</Text>
            <View style={{ gap: 8 }}>
              {((onlinePayments ? ['CASH', 'ONLINE'] : ['CASH']) as ('CASH' | 'ONLINE')[]).map((method) => (
                <Press key={method} style={[s.payOption, paymentMethod === method && s.payOptionOn]} onPress={() => setPaymentMethod(method)}>
                  <Text style={[s.payText, paymentMethod === method && { color: '#fff' }]}>{method === 'CASH' ? t('cart.payment.cash') : t('cart.payment.online')}</Text>
                </Press>
              ))}
            </View>
          </SoftCard>

          {fulfillmentType === 'DELIVERY' && (
            <SoftCard>
              <Text style={s.label}>{t('cart.tipLabel').toUpperCase()}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[0, 3000, 5000, 10000].map((amount) => (
                  <Press
                    key={amount}
                    style={[s.payOption, tipAmount === amount && s.payOptionOn, { flex: amount === 0 ? 1.7 : 1, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' }]}
                    onPress={() => setTipAmount(amount)}
                  >
                    <Text numberOfLines={1} style={[s.payText, tipAmount === amount && { color: '#fff' }]}>{amount === 0 ? t('cart.tipNone') : `${amount / 1000}k`}</Text>
                  </Press>
                ))}
              </View>
            </SoftCard>
          )}

          {loyaltyBalance > 0 && (
            <Pressable onPress={() => setUsePoints((v) => !v)} style={{ marginTop: 12, borderRadius: 14, padding: 14, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Check on={usePoints} />
              <Text style={{ fontSize: 22, lineHeight: 26 }}>🍉</Text>
              <Txt weight={600} style={{ flex: 1 }}>{t('cart.usePoints').replace('{balance}', String(loyaltyBalance))}</Txt>
            </Pressable>
          )}

          <SoftCard>
            <Text style={s.label}>{t('cart.promoLabel').toUpperCase()}</Text>
            {appliedPromo ? (
              <Row>
                <Txt weight={800}>{appliedPromo.code}</Txt>
                <SecondaryButton
                  title={t('cart.promoRemove')}
                  onPress={() => {
                    setAppliedPromo(null);
                    setPromoCode('');
                  }}
                />
              </Row>
            ) : (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={promoCode}
                  onChangeText={setPromoCode}
                  autoCapitalize="characters"
                  placeholder={t('cart.promoPlaceholder')}
                  placeholderTextColor={c.muted}
                  style={[s.input, { flex: 1, width: 'auto' }]}
                />
                <SecondaryButton
                  title={applyingPromo ? t('cart.promoApplying') : t('cart.promoApply')}
                  disabled={applyingPromo || !promoCode.trim()}
                  onPress={applyPromo}
                  style={{ justifyContent: 'center' }}
                />
              </View>
            )}
            {promoError && <Txt style={{ color: c.hotInk, fontSize: 13 }}>{promoError}</Txt>}
          </SoftCard>

          <SoftCard>
            <View style={[s.grid, { marginVertical: 0 }]}>
              <Press style={[s.fPill, !deliverLater && s.fPillOn]} onPress={() => setDeliverLater(false)}>
                <Text style={[s.fPillText, !deliverLater && { color: '#fff' }]}>{t('cart.deliverNow')}</Text>
              </Press>
              <Press
                style={[s.fPill, deliverLater && s.fPillOn]}
                onPress={() => {
                  setDeliverLater(true);
                  if (!scheduledAt) setScheduledAt(new Date(Date.now() + 60 * 60000));
                }}
              >
                <Text style={[s.fPillText, deliverLater && { color: '#fff' }]}>{t('cart.deliverLater')}</Text>
              </Press>
            </View>
            {deliverLater && (
              <View>
                <Text style={[s.label, { marginBottom: 8 }]}>{t('cart.scheduledAtLabel').toUpperCase()}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Press style={[s.input, { flex: 3, width: 'auto' }]} onPress={() => setPicker('date')}>
                    <Text style={[{ fontSize: 14, color: c.ink }, w(600)]}>📅 {scheduledText.split(',')[0]}</Text>
                  </Press>
                  <Press style={[s.input, { flex: 2, width: 'auto' }]} onPress={() => setPicker('time')}>
                    <Text style={[{ fontSize: 14, color: c.ink }, w(600)]}>🕒 {scheduledText.split(', ')[1] ?? '—'}</Text>
                  </Press>
                </View>
                <Txt muted style={{ fontSize: 12, marginTop: 6 }}>{t('cart.scheduledAtHint')}</Txt>
                {picker && (
                  <DateTimePicker
                    value={scheduledAt ?? new Date(Date.now() + 60 * 60000)}
                    mode={picker}
                    is24Hour
                    minimumDate={picker === 'date' ? new Date() : undefined}
                    maximumDate={picker === 'date' ? new Date(Date.now() + 7 * 86400000) : undefined}
                    onChange={(event, date) => {
                      setPicker(Platform.OS === 'ios' ? picker : null);
                      if (event.type === 'set' && date) setScheduledAt(date);
                    }}
                  />
                )}
              </View>
            )}
          </SoftCard>

          <View style={s.totals}>
            <View style={s.tRow}>
              <Text style={s.tLabel}>{t('cart.products')}</Text>
              <Text style={s.tValue}>
                {cart.productsTotal} {t('common.sum')}
              </Text>
            </View>
            {containers.lines.map((c) => (
              <View key={c.productId} style={s.tRow}>
                <Text style={s.tLabel}>🥡 {locale === 'uz' ? 'Bir martalik idish' : 'Одноразовая посуда'} · {c.quantity} × {c.price}</Text>
                <Text style={s.tValue}>
                  {c.price * c.quantity} {t('common.sum')}
                </Text>
              </View>
            ))}
            {fulfillmentType === 'DELIVERY' ? (
              <View style={s.tRow}>
                <Text style={s.tLabel}>
                  {deliveryQuote ? t('cart.delivery') : t('cart.deliveryEstimate')}
                  {deliveryQuote?.distanceKm != null && deliveryQuote.basis !== 'free' && deliveryQuote.basis !== 'first-order' && (
                    <Text style={w(600)}>
                      {' '}
                      · {deliveryQuote.distanceKm} {t('cart.deliveryKm')}
                    </Text>
                  )}
                </Text>
                <Text style={s.tValue}>
                  {deliveryQuote?.basis === 'free' ? (
                    t('cart.deliveryFree')
                  ) : deliveryQuote?.basis === 'first-order' ? (
                    <>
                      <Text style={[{ color: c.muted, textDecorationLine: 'line-through' }, w(600)]}>
                        {deliveryQuote.regularFee} {t('common.sum')}
                      </Text>
                      {'  '}🎁 {t('cart.deliveryFirstOrder')}
                    </>
                  ) : (
                    <>
                      {deliveryQuote?.regularFee != null && (
                        <Text style={[{ color: c.muted, textDecorationLine: 'line-through' }, w(600)]}>
                          {deliveryQuote.regularFee} {t('common.sum')}
                          {'  '}
                        </Text>
                      )}
                      {`${effectiveDeliveryFee} ${t('common.sum')}`}
                    </>
                  )}
                </Text>
              </View>
            ) : (
              <View style={s.tRow}>
                <Text style={s.tLabel}>{t('cart.fulfillmentPickup')}</Text>
                <Text style={s.tValue}>0 {t('common.sum')}</Text>
              </View>
            )}
            {serviceFee > 0 && (
              <View style={s.tRow}>
                <Text style={s.tLabel}>{t('cart.serviceFee')}</Text>
                <Text style={s.tValue}>
                  {serviceFee} {t('common.sum')}
                </Text>
              </View>
            )}
            {appliedPromo && (
              <View style={s.tRow}>
                <Text style={s.tHot}>
                  {t('cart.discount')} ({appliedPromo.code})
                </Text>
                <Text style={s.tHot}>
                  −{appliedPromo.discountAmount} {t('common.sum')}
                </Text>
              </View>
            )}
            {!appliedPromo && autoDiscount && (
              <View style={s.tRow}>
                <Text style={s.tHot}>🎉 {t('cart.autoDiscount')}</Text>
                <Text style={s.tHot}>
                  −{autoDiscount.discountAmount} {t('common.sum')}
                </Text>
              </View>
            )}
            {effectiveTip > 0 && (
              <View style={s.tRow}>
                <Text style={s.tLabel}>{t('cart.tipLabel')}</Text>
                <Text style={s.tValue}>
                  {effectiveTip} {t('common.sum')}
                </Text>
              </View>
            )}
            {redeemableAmount > 0 && (
              <View style={s.tRow}>
                <Text style={s.tHot}>{t('cart.pointsUsed')}</Text>
                <Text style={s.tHot}>
                  −{redeemableAmount} {t('common.sum')}
                </Text>
              </View>
            )}
            <View style={{ height: 1, backgroundColor: c.line }} />
            <View style={[s.tRow, { alignItems: 'baseline' }]}>
              <Txt weight={800} style={{ fontSize: 14 }}>{t('cart.total')}</Txt>
              <Text style={[heading, { fontSize: 20, color: c.accent }]}>
                {total} {t('common.sum')}
              </Text>
            </View>
            {fulfillmentType === 'DELIVERY' && (
              <Txt muted style={{ fontSize: 12 }}>
                {!deliveryQuote
                  ? t('cart.feeNote')
                  : deliveryQuote.basis === 'free' || deliveryQuote.basis === 'first-order'
                    ? ''
                    : coords
                      ? t('cart.deliveryExact')
                      : t('cart.deliveryPickPoint')}
              </Txt>
            )}
          </View>

          {error && <Txt style={{ color: c.hotInk, marginTop: 14 }}>{error}</Txt>}

          {restaurantClosed && (
            <SoftCard style={{ backgroundColor: c.warnBg, alignItems: 'center', gap: 4 }}>
              <Txt weight={800} style={{ color: c.warnInk, textAlign: 'center' }}>
                🕒 {t('cart.restaurantClosed')}
                {opensClosed ? ` — ${t('catalog.opensWhen').replace('{when}', opensClosed)}` : ''}
              </Txt>
              <Txt weight={600} style={{ color: c.warnInk, fontSize: 12, textAlign: 'center' }}>{t('cart.restaurantClosedLater')}</Txt>
            </SoftCard>
          )}
          {ordersOpen.closed && (
            <SoftCard style={{ backgroundColor: c.warnBg, alignItems: 'center' }}>
              <Txt weight={800} style={{ color: c.warnInk, textAlign: 'center' }}>
                🕛 {t('orders.closedUntil')} {ordersOpen.opensAtText}
              </Txt>
            </SoftCard>
          )}
          {belowMinimum && (
            <SoftCard style={{ backgroundColor: c.hotBg, alignItems: 'center' }}>
              <Txt style={{ color: c.hotInk, textAlign: 'center' }}>
                {t('cart.belowMinimum')}: {cart.minOrderAmount} {t('common.sum')}
              </Txt>
            </SoftCard>
          )}
        </View>
      </ScrollView>

      <Press sink={0.95} style={[s.submit, { bottom: 16, opacity: blocked ? 0.5 : 1 }]} disabled={blocked} onPress={submitOrder}>
        <Text style={s.submitText}>
          {submitting
            ? t('cart.submitting')
            : ordersOpen.closed
              ? `🕛 ${ordersOpen.opensAtText}`
              : restaurantClosed
                ? `🕒 ${t('cart.restaurantClosed')}`
                : needsPoint
                  ? t('cart.submitPickPoint')
                  : `${t('cart.submit')} · ${total} ${t('common.sum')}`}
        </Text>
      </Press>

      <Sheet open={addressSheet} onClose={() => setAddressSheet(false)} gap={8}>
        <H style={{ fontSize: 16, marginVertical: 6 }}>{t('cart.addressLabel')}</H>
        {[null, ...(savedAddresses ?? [])].map((addr) => {
          const on = addr ? addr.id === selectedAddressId : !selectedAddressId;
          return (
            <Press
              key={addr?.id ?? 'new'}
              onPress={() => {
                if (addr) applySavedAddress(addr);
                else {
                  setSelectedAddressId('');
                  setAddress('');
                  setCoords(null);
                  setShowMap(true);
                }
                setAddressSheet(false);
              }}
              style={{ padding: 14, borderRadius: 14, borderWidth: 1.5, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accentSoft : 'transparent' }}
            >
              <Txt weight={800} style={{ fontSize: 14 }}>
                {addr ? `${addr.label || addr.street || addr.comment}${addr.isDefault ? ` (${t('addresses.default')})` : ''}` : t('addresses.selectNew')}
              </Txt>
              {addr && (
                <Txt muted style={{ fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                  {[addr.street, addr.house, addr.apartment ? `${t('addresses.aptShort')} ${addr.apartment}` : null].filter(Boolean).join(', ')}
                </Txt>
              )}
            </Press>
          );
        })}
      </Sheet>
    </KeyboardAvoidingView>
  );
}
