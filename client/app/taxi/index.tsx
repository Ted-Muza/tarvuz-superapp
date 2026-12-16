import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useAuth, withTaxi } from '@/auth';
import { ApiError } from '@/http';
import { AddressHint, Point, taxiApi, Tariff } from '@/taxiApi';
import { colors } from '@/theme';
import { Button, Card, ErrorText, Field, s } from '@/ui';

const money = (n: number | null) => (n == null ? '—' : `${Math.round(n).toLocaleString('ru-RU')} so‘m`);

/**
 * Taxi order through the Tarvuz Taxi proxy: pickup = current location (or a searched address), destination optional
 * ("Ketdik" — the client tells the driver), then a price per tariff from Taxi Master.
 * Stage 1 has no map; the map from the Tarvuz Taxi app is added next.
 */
export default function TaxiOrder() {
  const auth = useAuth();
  const [src, setSrc] = useState<Point | null>(null);
  const [dst, setDst] = useState<Point | null>(null);
  const [editing, setEditing] = useState<'src' | 'dst' | null>(null);
  const [query, setQuery] = useState('');
  const [hints, setHints] = useState<AddressHint[]>([]);
  const [tariffs, setTariffs] = useState<Tariff[] | null>(null);
  const [tariffId, setTariffId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');

  // An order already running (also one taken by the operator by phone) opens straight away.
  useEffect(() => {
    withTaxi(auth, (t) => taxiApi.active(t))
      .then((r) => r.order_id && router.replace({ pathname: '/taxi/[id]', params: { id: String(r.order_id) } }))
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pickup from the phone's location.
  useEffect(() => {
    (async () => {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') return setEditing('src');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const p = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      let text = '';
      try {
        text = (await withTaxi(auth, (t) => taxiApi.reverse(t, p.lat, p.lon))).title;
      } catch {
        // no address nearby: the point is enough
      }
      setSrc({ ...p, text: text || 'Joriy joylashuv · Моё местоположение' });
    })().catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshQuote = useCallback(async () => {
    if (!src) return;
    setTariffs(null);
    try {
      const r = await withTaxi(auth, (t) => taxiApi.quote(t, src, dst));
      setTariffs(r.tariffs);
      setTariffId((cur) => cur ?? r.tariffs[0]?.tariff_id ?? null);
    } catch (e) {
      fail(e);
    }
  }, [auth, src, dst]);

  useEffect(() => {
    refreshQuote();
  }, [refreshQuote]);

  const onSearch = (text: string) => {
    setQuery(text);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (text.trim().length < 2) return setHints([]);
    searchTimer.current = setTimeout(() => {
      withTaxi(auth, (t) => taxiApi.addresses(t, text.trim()))
        .then((r) => setHints(r.items))
        .catch(fail);
    }, 350);
  };

  const pick = (h: AddressHint) => {
    const p = { lat: h.lat, lon: h.lon, text: h.title };
    if (editing === 'src') setSrc(p);
    else setDst(p);
    setEditing(null);
    setQuery('');
    setHints([]);
  };

  const order = async () => {
    if (!src || tariffId == null) return;
    setBusy(true);
    setError(null);
    try {
      const r = await withTaxi(auth, (t) => taxiApi.order(t, src, dst, tariffId));
      router.replace({ pathname: '/taxi/[id]', params: { id: String(r.order_id) } });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
      <Card style={{ gap: 10 }}>
        <Pressable onPress={() => setEditing('src')}>
          <Text style={s.muted}>Qayerdan · Откуда</Text>
          <Text style={s.body}>{src?.text ?? 'Joylashuv aniqlanmoqda… · Определяем адрес…'}</Text>
        </Pressable>
        <View style={{ height: 1, backgroundColor: colors.border }} />
        <Pressable onPress={() => setEditing('dst')}>
          <Text style={s.muted}>Qayerga · Куда</Text>
          <Text style={s.body}>{dst?.text ?? 'Ketdik — haydovchiga aytasiz · Скажете водителю'}</Text>
        </Pressable>
      </Card>

      {editing && (
        <View style={{ gap: 8 }}>
          <Field autoFocus placeholder="Manzilni kiriting · Введите адрес" value={query} onChangeText={onSearch} />
          {hints.map((h) => (
            <Pressable key={`${h.lat},${h.lon},${h.title}`} onPress={() => pick(h)}>
              <Card>
                <Text style={s.body}>{h.title}</Text>
                {!!h.sub && <Text style={s.muted}>{h.sub}</Text>}
              </Card>
            </Pressable>
          ))}
          {editing === 'dst' && dst && (
            <Button title="Manzilsiz (Ketdik) · Без адреса" kind="ghost" onPress={() => (setDst(null), setEditing(null))} />
          )}
        </View>
      )}

      <Text style={s.h2}>Tarif</Text>
      {!src ? null : tariffs === null ? (
        <ActivityIndicator color={colors.green} />
      ) : tariffs.length === 0 ? (
        <Text style={s.muted}>Bu yo‘nalish uchun tarif yo‘q · Нет тарифов для этого маршрута</Text>
      ) : (
        tariffs.map((t) => (
          <Pressable key={t.tariff_id} onPress={() => setTariffId(t.tariff_id)}>
            <Card style={tariffId === t.tariff_id ? { borderColor: colors.green, borderWidth: 2 } : undefined}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={s.h2}>{t.name}</Text>
                <Text style={s.h2}>
                  {t.min ? 'dan ' : ''}
                  {money(t.sum)}
                </Text>
              </View>
              {t.min && <Text style={s.muted}>Narx taksometr bo‘yicha · Цена по таксометру</Text>}
            </Card>
          </Pressable>
        ))
      )}

      <ErrorText>{error}</ErrorText>
      <Button title="Taksi chaqirish · Вызвать такси" onPress={order} busy={busy} />
    </ScrollView>
  );
}
