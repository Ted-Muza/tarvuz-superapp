import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useAuth } from '@/go/lib/auth-context';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { ApiError } from '@/http';
import { useL } from '@/l';
import { AddressHint, Point, taxiApi, Tariff } from '@/taxiApi';
import { withTaxi } from '@/taxiSession';
import { Body, Button, Card, ErrorText, Field, Label, Screen, Title } from '@/ui';

const money = (n: number | null) => (n == null ? '—' : `${Math.round(n).toLocaleString('ru-RU')} so‘m`);

/**
 * Taxi order through the Tarvuz Taxi proxy: pickup = current location (or a searched address), destination optional
 * ("Ketdik" — the client tells the driver), then a price per tariff from Taxi Master.
 * No map yet; the map of the Tarvuz Taxi app is the next step.
 */
export default function TaxiOrder() {
  const { c } = useTheme();
  const L = useL();
  // a guest is taken to the sign-in screen and comes back here signed in
  const { client } = useAuth();
  useEffect(() => {
    if (!client) router.replace({ pathname: '/login', params: { next: '/taxi' } });
  }, [client]);
  const [src, setSrc] = useState<Point | null>(null);
  // A destination handed over by the home screen (a saved address, a search result).
  const preset = useLocalSearchParams<{ dstLat?: string; dstLon?: string; dstText?: string }>();
  const [dst, setDst] = useState<Point | null>(() =>
    preset.dstLat && preset.dstLon ? { lat: Number(preset.dstLat), lon: Number(preset.dstLon), text: preset.dstText || '' } : null,
  );
  const [editing, setEditing] = useState<'src' | 'dst' | null>(null);
  const [query, setQuery] = useState('');
  const [hints, setHints] = useState<AddressHint[]>([]);
  const [tariffs, setTariffs] = useState<Tariff[] | null>(null);
  const [tariffId, setTariffId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fail = useCallback((e: unknown) => setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка'), []);

  // An order already running (also one taken by the operator by phone) opens straight away.
  useEffect(() => {
    withTaxi((t) => taxiApi.active(t))
      .then((r) => r.order_id && router.replace({ pathname: '/taxi/[id]', params: { id: String(r.order_id) } }))
      .catch(fail);
  }, [fail]);

  // Pickup from the phone's location.
  useEffect(() => {
    (async () => {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') return setEditing('src');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const p = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      let text = '';
      try {
        text = (await withTaxi((t) => taxiApi.reverse(t, p.lat, p.lon))).title;
      } catch {
        // no address nearby: the point is enough
      }
      setSrc({ ...p, text });
    })().catch(fail);
  }, [fail]);

  useEffect(() => {
    if (!src) return;
    let alive = true;
    setTariffs(null);
    withTaxi((t) => taxiApi.quote(t, src, dst))
      .then((r) => {
        if (!alive) return;
        setTariffs(r.tariffs);
        setTariffId((cur) => (r.tariffs.some((x) => x.tariff_id === cur) ? cur : (r.tariffs[0]?.tariff_id ?? null)));
      })
      .catch((e) => alive && (setTariffs([]), fail(e)));
    return () => {
      alive = false;
    };
  }, [src, dst, fail]);

  const onSearch = (text: string) => {
    setQuery(text);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (text.trim().length < 2) return setHints([]);
    searchTimer.current = setTimeout(() => {
      withTaxi((t) => taxiApi.addresses(t, text.trim()))
        .then((r) => setHints(r.items))
        .catch(fail);
    }, 350);
  };

  const closeSearch = () => {
    setEditing(null);
    setQuery('');
    setHints([]);
  };

  const pick = (h: AddressHint) => {
    const p = { lat: h.lat, lon: h.lon, text: h.title };
    if (editing === 'src') setSrc(p);
    else setDst(p);
    closeSearch();
  };

  const order = async () => {
    if (!src || tariffId == null) return;
    setBusy(true);
    setError(null);
    try {
      const r = await withTaxi((t) => taxiApi.order(t, src, dst, tariffId));
      router.replace({ pathname: '/taxi/[id]', params: { id: String(r.order_id) } });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const dot = (color: string) => <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color, marginTop: 5 }} />;

  return (
    <Screen>
      <Card style={{ gap: 14 }}>
        <Press sink={0.99} onPress={() => setEditing('src')} style={{ flexDirection: 'row', gap: 12 }}>
          {dot(c.accentBright)}
          <View style={{ flex: 1 }}>
            <Label>{L('Qayerdan', 'Откуда')}</Label>
            <Body>{src ? src.text || L('Joriy joylashuv', 'Моё местоположение') : L('Joylashuv aniqlanmoqda…', 'Определяем адрес…')}</Body>
          </View>
        </Press>
        <View style={{ height: 1, backgroundColor: c.line, marginLeft: 22 }} />
        <Press sink={0.99} onPress={() => setEditing('dst')} style={{ flexDirection: 'row', gap: 12 }}>
          {dot(c.coral)}
          <View style={{ flex: 1 }}>
            <Label>{L('Qayerga', 'Куда')}</Label>
            <Body muted={!dst}>{dst ? dst.text || L('Tanlangan nuqta', 'Выбранная точка') : L('Haydovchiga aytaman (Ketdik)', 'Скажу водителю (Ketdik)')}</Body>
          </View>
        </Press>
      </Card>

      {editing && (
        <View style={{ gap: 8 }}>
          <Field autoFocus placeholder={L('Manzilni kiriting', 'Введите адрес')} value={query} onChangeText={onSearch} />
          {hints.map((h) => (
            <Press key={`${h.lat},${h.lon},${h.title}`} sink={0.99} onPress={() => pick(h)}>
              <Card style={{ paddingVertical: 12 }}>
                <Body>{h.title}</Body>
                {!!h.sub && <Label>{h.sub}</Label>}
              </Card>
            </Press>
          ))}
          {editing === 'dst' && dst && <Button title={L('Manzilsiz (Ketdik)', 'Без адреса (Ketdik)')} kind="ghost" onPress={() => (setDst(null), closeSearch())} />}
          {src && <Button title={L('Yopish', 'Закрыть')} kind="ghost" onPress={closeSearch} />}
        </View>
      )}

      {!!src && <Title size={15}>{L('Tarif', 'Тариф')}</Title>}
      {!src ? null : tariffs === null ? (
        <ActivityIndicator color={c.accent} />
      ) : tariffs.length === 0 ? (
        <Body muted>{L('Bu yo‘nalish uchun tarif yo‘q', 'Нет тарифов для этого маршрута')}</Body>
      ) : (
        tariffs.map((t) => {
          const on = tariffId === t.tariff_id;
          return (
            <Press key={t.tariff_id} sink={0.985} onPress={() => setTariffId(t.tariff_id)}>
              <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 2, borderColor: on ? c.accent : 'transparent', backgroundColor: on ? c.okBg : c.surface }}>
                <View>
                  <Text style={[{ color: c.ink, fontSize: 16 }, w(800)]}>{t.name}</Text>
                  {t.min && <Label>{L('Taksometr bo‘yicha', 'По таксометру')}</Label>}
                </View>
                <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 15 }}>
                  {t.min ? L('dan ', 'от ') : ''}
                  {money(t.sum)}
                </Text>
              </Card>
            </Press>
          );
        })
      )}

      <ErrorText>{error}</ErrorText>
      {!!src && tariffId != null && <Button title={L('Taksi chaqirish', 'Вызвать такси')} onPress={order} busy={busy} />}
    </Screen>
  );
}
