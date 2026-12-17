import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text } from 'react-native';
import { Image } from 'expo-image';
import { ApiError, assetUrl } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { font, w } from '@/go/ui/theme';
import { cat, Listing, marketApi, sum } from '@/market';
import { Chips, dayHourText, DayHour } from '@/market-ui';
import { Body, Button, Card, ErrorText, Field, Label, Screen } from '@/ui';

/** A machine (book hours from a day and time; the owner confirms) or a trip (book seats; confirmed at once). */
export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const { client } = useAuth();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [l, setL] = useState<Listing | null>(null);
  const [when, setWhen] = useState<Date | null>(null);
  const [hours, setHours] = useState(1);
  const [seats, setSeats] = useState(1);
  const [pickup, setPickup] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    marketApi
      .listing(id)
      .then((x) => (setL(x), setHours(x.minHours || 1)))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка'));
  }, [id]);

  if (!l)
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        {error ? <ErrorText>{error}</ErrorText> : <ActivityIndicator color={c.accent} style={{ marginTop: 30 }} />}
      </Screen>
    );

  const trip = l.kind === 'TRIP';
  const total = Number(l.price) * (trip ? seats : hours);

  const book = async () => {
    if (!client) return router.push({ pathname: '/login', params: { next: `/market/listing/${id}` } });
    if (!trip && !when) return setError(L('Kun va soatni tanlang', 'Выберите день и время'));
    if (pickup.trim().length < 3) return setError(trip ? L('Sizni qayerdan olib ketish kerak?', 'Откуда вас забрать?') : L('Ish manzilini kiriting', 'Укажите адрес работ'));
    setBusy(true);
    setError(null);
    try {
      await marketApi.book(id, { ...(trip ? { seats } : { startAt: when!.toISOString(), hours }), pickup: pickup.trim(), ...(note.trim() ? { note: note.trim() } : {}) });
      router.replace('/market/bookings');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: trip ? L('Safar', 'Рейс') : cat(l.category, ru) }} />
      {l.photos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {l.photos.map((src) => (
            <Image key={src} source={{ uri: assetUrl(src) }} style={{ width: 240, height: 170, borderRadius: 18, backgroundColor: c.surface }} contentFit="cover" />
          ))}
        </ScrollView>
      )}
      <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 20 }}>{trip ? `${l.fromPlace} → ${l.toPlace}` : l.title}</Text>
      {trip && <Body>{`${dayHourText(l.departAt, ru)} · ${L('bo‘sh o‘rin', 'свободных мест')}: ${l.seatsLeft}`}</Body>}
      <Text style={{ color: c.accent, fontFamily: font.h800, fontSize: 18 }}>{`${sum(l.price)} / ${trip ? L('o‘rin', 'место') : L('soat', 'час')}`}</Text>
      {!!l.description && <Body>{l.description}</Body>}
      {l.executor && (
        <Card style={{ gap: 3 }}>
          <Text style={[{ color: c.ink, fontSize: 15.5 }, w(800)]}>{l.executor.name}</Text>
          <Label>{`${l.executor.rating != null ? `★ ${l.executor.rating} · ${l.executor.ratingCount} ${L('baho', 'оценок')}` : L('Yangi ijrochi', 'Новый исполнитель')}${l.executor.vehicle ? ` · ${l.executor.vehicle}` : ''}`}</Label>
          <Label>{L('Telefon raqami bron tasdiqlangach ko‘rinadi', 'Телефон будет виден после подтверждения брони')}</Label>
        </Card>
      )}

      {trip ? (
        <>
          <Label>{L('Nechta o‘rin', 'Сколько мест')}</Label>
          <Chips items={Array.from({ length: Math.min(6, Math.max(1, l.seatsLeft)) }, (_, n): [number, string] => [n + 1, String(n + 1)])} value={seats} onChange={setSeats} />
        </>
      ) : (
        <>
          <Label>{L('Qachon', 'Когда')}</Label>
          <DayHour value={when} onChange={setWhen} />
          <Label>{L('Necha soat', 'Сколько часов')}</Label>
          <Chips items={Array.from({ length: 8 }, (_, n): [number, string] => [l.minHours + n, String(l.minHours + n)])} value={hours} onChange={setHours} />
        </>
      )}
      <Field placeholder={trip ? L('Sizni qayerdan olib ketish kerak', 'Откуда вас забрать') : L('Ish manzili', 'Адрес работ')} value={pickup} onChangeText={setPickup} maxLength={200} />
      <Field placeholder={L('Izoh (ixtiyoriy)', 'Комментарий (необязательно)')} value={note} onChangeText={setNote} maxLength={300} />
      <Body muted>{trip ? L('To‘lov — haydovchiga, naqd.', 'Оплата — водителю, наличными.') : L('Egasi bronni tasdiqlaydi. To‘lov — egasiga, ishlagan soat bo‘yicha.', 'Владелец подтвердит бронь. Оплата — владельцу, по отработанным часам.')}</Body>
      <ErrorText>{error}</ErrorText>
      <Button title={`${L('Band qilish', 'Забронировать')} · ${sum(total)}`} onPress={book} busy={busy} />
    </Screen>
  );
}
