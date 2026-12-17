import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ApiError } from '@/go/lib/api';
import { useCity } from '@/go/lib/city';
import { useLocale } from '@/go/lib/i18n';
import { cat, CATEGORIES, marketApi } from '@/market';
import { Chips, DayHour, PhotoPicker } from '@/market-ui';
import { Body, Button, ErrorText, Field, Label, Screen } from '@/ui';

/** The executor adds a machine for hire (price per hour) or an intercity trip (price per seat, a day and an hour). */
export default function ListingNew() {
  const trip = useLocalSearchParams<{ kind?: string }>().kind === 'TRIP';
  const { cityId } = useCity();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [category, setCategory] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [price, setPrice] = useState('');
  const [minHours, setMinHours] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [when, setWhen] = useState<Date | null>(null);
  const [seats, setSeats] = useState(4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');

  const save = async () => {
    const amount = Number(price.replace(/\D/g, ''));
    if (trip) {
      if (from.trim().length < 2 || to.trim().length < 2) return setError(L('Qayerdan va qayerga — yozing', 'Укажите откуда и куда'));
      if (!when) return setError(L('Jo‘nash kuni va soatini tanlang', 'Выберите день и время выезда'));
      if (when.getTime() < Date.now()) return setError(L('Bu vaqt o‘tib ketgan', 'Это время уже прошло'));
    } else {
      if (!category) return setError(L('Texnika turini tanlang', 'Выберите тип техники'));
      if (title.trim().length < 3) return setError(L('Nomini yozing', 'Укажите название'));
    }
    if (!(amount >= 1000)) return setError(L('Narxni kiriting', 'Укажите цену'));
    setBusy(true);
    setError(null);
    try {
      await marketApi.createListing(
        trip
          ? { kind: 'TRIP', fromPlace: from.trim(), toPlace: to.trim(), departAt: when!.toISOString(), seats, price: amount, ...(description.trim() ? { description: description.trim() } : {}), ...(cityId ? { cityId } : {}) }
          : { kind: 'TEXNIKA', category, title: title.trim(), price: amount, minHours, photos, ...(description.trim() ? { description: description.trim() } : {}), ...(cityId ? { cityId } : {}) },
      );
      router.back();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: trip ? L('Yangi safar', 'Новый рейс') : L('Texnika qo‘shish', 'Добавить технику') }} />
      {trip ? (
        <>
          <Field placeholder={L('Qayerdan (masalan: Bo‘ka)', 'Откуда (например: Бука)')} value={from} onChangeText={setFrom} maxLength={80} />
          <Field placeholder={L('Qayerga (masalan: Toshkent)', 'Куда (например: Ташкент)')} value={to} onChangeText={setTo} maxLength={80} />
          <Label>{L('Jo‘nash vaqti', 'Время выезда')}</Label>
          <DayHour value={when} onChange={setWhen} />
          <Label>{L('O‘rinlar soni', 'Количество мест')}</Label>
          <Chips items={[1, 2, 3, 4, 5, 6, 7].map((n): [number, string] => [n, String(n)])} value={seats} onChange={setSeats} />
          <Field placeholder={L('Bir o‘rin narxi, so‘m', 'Цена за место, сум')} value={price} onChangeText={setPrice} keyboardType="number-pad" maxLength={10} />
        </>
      ) : (
        <>
          <Chips items={CATEGORIES.TEXNIKA.map((k): [string, string] => [k, cat(k, ru)])} value={category} onChange={setCategory} />
          <Field placeholder={L('Nomi (masalan: JCB 3CX ekskavator)', 'Название (например: экскаватор JCB 3CX)')} value={title} onChangeText={setTitle} maxLength={100} />
          <PhotoPicker photos={photos} onChange={setPhotos} onError={fail} />
          <Field placeholder={L('Bir soat narxi, so‘m', 'Цена за час, сум')} value={price} onChangeText={setPrice} keyboardType="number-pad" maxLength={10} />
          <Label>{L('Eng kam buyurtma, soat', 'Минимальный заказ, часов')}</Label>
          <Chips items={[1, 2, 3, 4, 8].map((n): [number, string] => [n, String(n)])} value={minHours} onChange={setMinHours} />
        </>
      )}
      <Field placeholder={L('Izoh (ixtiyoriy)', 'Описание (необязательно)')} value={description} onChangeText={setDescription} maxLength={1000} multiline style={{ height: 90, paddingTop: 14, textAlignVertical: 'top' }} />
      {trip && <Body muted>{L('O‘rin band qilinganda mijozning raqami sizga ko‘rinadi.', 'Когда место забронируют, вы увидите телефон клиента.')}</Body>}
      <ErrorText>{error}</ErrorText>
      <Button title={L('Qo‘shish', 'Добавить')} onPress={save} busy={busy} />
    </Screen>
  );
}
