import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { ApiError } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { useCity } from '@/go/lib/city';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { font, w } from '@/go/ui/theme';
import { Snow } from '@/brand';
import { SantaFace } from '@/home-art';
import { serviceByKind } from '@/services';
import { cat, CATEGORIES, isSpecial, JobKind, kindName, marketApi, MASTER_CATEGORIES, SPECIAL_TEXT, sum } from '@/market';
import { AddressField, Chips, DayHour, PhotoPicker, Spot } from '@/market-ui';
import { Body, Button, Card, ErrorText, Field, Label, Screen } from '@/ui';

/**
 * A request: for a master (kind=USTA — masters answer with their price) or for freight (kind=YUK — when both addresses
 * are places on the map and the city has a tariff, the price is known at once and the first free driver takes the job;
 * otherwise drivers offer their price).
 *
 * `category` in the address opens the form for one service that is ordered like a master but is not one (Father Frost,
 * a sober driver, a jump start): its own title and words, nothing to choose among.
 */
const SANTA = '#b3122f';
/** The steps when the price of the visit is set by staff: nobody offers a price, the first free Father Frost takes the request. */
const SANTA_FIXED: [string, string][] = [
  ['Manzil, kun va soatni tanlang', 'Укажите адрес, день и час'],
  ['Arizani bo‘sh Qorbobo oladi', 'Заявку берёт свободный Дед Мороз'],
  ['U sizga qo‘ng‘iroq qilib, kelishib oladi', 'Он позвонит вам и уточнит детали'],
  ['Tashrifdan keyin naqd to‘lang', 'Оплата после визита, наличными'],
];

export default function JobNew() {
  const params = useLocalSearchParams<{ kind?: string; category?: string }>();
  const kind: JobKind = params.kind === 'YUK' ? 'YUK' : 'USTA';
  const special = kind === 'USTA' && isSpecial(params.category) ? params.category : null;
  const words = special ? SPECIAL_TEXT[special] : null;
  const santa = special === 'santa';
  const info = santa ? serviceByKind('qorbobo') : undefined;
  const { c } = useTheme();
  const { client } = useAuth();
  const { cityId } = useCity();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const i = ru ? 1 : 0;
  const [category, setCategory] = useState<string | null>(special);
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [from, setFrom] = useState<Spot>({ text: '' });
  const [to, setTo] = useState<Spot>({ text: '' });
  const [loaders, setLoaders] = useState(0);
  const [asap, setAsap] = useState(!words?.later);
  // Father Frost comes on four days of the season: 30 and 31 December, 1 and 2 January. Days already gone are not offered.
  const santaDays = useMemo(() => {
    if (!santa) return undefined;
    const now = new Date();
    const y = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return [new Date(y, 11, 30), new Date(y, 11, 31), new Date(y + 1, 0, 1), new Date(y + 1, 0, 2)].filter((d) => d.getTime() >= start);
  }, [santa]);
  const [when, setWhen] = useState<Date | null>(() => {
    if (!words?.later) return null;
    // the first day that can still be chosen; today — from the next half hour that is at least an hour away
    const now = new Date();
    const first = santaDays?.[0] ? new Date(santaDays[0]) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const sameDay = first.toDateString() === now.toDateString();
    const minutes = sameDay ? Math.ceil((now.getHours() * 60 + now.getMinutes() + 60) / 30) * 30 : 10 * 60;
    if (sameDay && minutes > 22 * 60) return null;
    first.setHours(Math.floor(Math.max(minutes, 10 * 60) / 60), Math.max(minutes, 10 * 60) % 60, 0, 0);
    return first;
  });
  // The number the executor calls: the client's own by default, another one if he is ordering for somebody else.
  const [phone, setPhone] = useState(client?.phone ?? '');
  const [price, setPrice] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');

  // Freight: the tariff price as soon as the class and both points are known.
  useEffect(() => {
    setPrice(null);
    if (kind !== 'YUK' || !category || from.lat == null || from.lng == null || to.lat == null || to.lng == null) return;
    let alive = true;
    marketApi
      .quote({ category, cityId, fromLat: from.lat, fromLng: from.lng, toLat: to.lat, toLng: to.lng, loaders })
      .then((r) => alive && setPrice(r.price))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [kind, category, cityId, from.lat, from.lng, to.lat, to.lng, loaders]);

  // A service with one price for the visit: staff set it in the admin site. Without it executors offer their own price.
  const [visitPrice, setVisitPrice] = useState<number | null>(null);
  useEffect(() => {
    if (!special) return;
    let alive = true;
    marketApi
      .fixedPrice(special, cityId)
      .then((r) => alive && setVisitPrice(r?.price ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [special, cityId]);

  const send = async () => {
    // no `next`: after signing in the client comes back to this very form, with everything he typed still in it
    if (!client) return router.push('/login');
    if (!category) return setError(kind === 'YUK' ? L('Mashina turini tanlang', 'Выберите тип машины') : L('Usta turini tanlang', 'Выберите мастера'));
    if (description.trim().length < 3) return setError(kind === 'YUK' ? L('Nima tashiladi? Yozing', 'Напишите, что везём') : words ? L('Bir-ikki og‘iz yozing', 'Напишите пару слов') : L('Ishni yozing', 'Опишите задачу'));
    if (from.text.trim().length < 3) return setError(L('Manzilni kiriting', 'Укажите адрес'));
    if (kind === 'YUK' && category !== 'loaders' && to.text.trim().length < 3) return setError(L('Qayerga? Manzilni kiriting', 'Укажите, куда везти'));
    if (!asap && !when) return setError(L('Vaqtni tanlang', 'Выберите время'));
    if (words && phone.replace(/\D/g, '').length < 9) return setError(L('Telefon raqamini kiriting', 'Укажите номер телефона'));
    setBusy(true);
    setError(null);
    try {
      const res = await marketApi.createJob({
        kind,
        category,
        description: words ? `${description.trim()}\n${L('Telefon', 'Телефон')}: ${phone.trim()}` : description.trim(),
        photos,
        address: from.text.trim(),
        ...(from.lat != null && from.lng != null ? { latitude: from.lat, longitude: from.lng } : {}),
        ...(kind === 'YUK' && to.text.trim() ? { toAddress: to.text.trim(), ...(to.lat != null && to.lng != null ? { toLatitude: to.lat, toLongitude: to.lng } : {}) } : {}),
        ...(kind === 'YUK' ? { loaders } : {}),
        ...(!asap && when ? { scheduledAt: when.toISOString() } : {}),
        ...(cityId ? { cityId } : {}),
      });
      router.replace({ pathname: '/market/job/[id]', params: { id: res.id } });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: words ? words.title[ru ? 1 : 0] : kindName(kind, ru) }} />
      {santa && info && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 24, padding: 16, backgroundColor: SANTA, overflow: 'hidden' }}>
          <Snow />
          <View style={{ width: 60, height: 60, borderRadius: 22, backgroundColor: '#ffe8ed', alignItems: 'center', justifyContent: 'center' }}>
            <SantaFace size={54} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: '#fff', fontFamily: font.h800, fontSize: 17, lineHeight: 22 }}>{info.title[i]}</Text>
            <Text style={[{ color: '#fff', fontSize: 13.5, lineHeight: 19, marginTop: 3 }, w(700)]}>{info.sub[i]}</Text>
          </View>
        </View>
      )}
      {!words && (
        <>
          <Label>{kind === 'YUK' ? L('Mashina turi', 'Тип машины') : L('Qanday usta kerak?', 'Какой мастер нужен?')}</Label>
          <Chips items={(kind === 'USTA' ? MASTER_CATEGORIES : CATEGORIES[kind]).map((k): [string, string] => [k, cat(k, ru)])} value={category} onChange={setCategory} />
        </>
      )}

      {santa && <Label>{L('Bolalar haqida', 'О детях')}</Label>}
      <Field
        placeholder={words ? words.ask[ru ? 1 : 0] : kind === 'YUK' ? L('Nima tashiladi? Masalan: divan va 6 quti', 'Что везём? Например: диван и 6 коробок') : L('Nima qilish kerak? Masalan: oshxonada kran oqyapti', 'Что нужно сделать? Например: течёт кран на кухне')}
        value={description}
        onChangeText={setDescription}
        maxLength={1500}
        multiline
        style={{ height: 110, paddingTop: 14, textAlignVertical: 'top' }}
      />
      {!words && <PhotoPicker photos={photos} onChange={setPhotos} onError={fail} />}

      <AddressField label={words ? words.where[ru ? 1 : 0] : kind === 'YUK' ? L('Qayerdan', 'Откуда') : L('Manzil', 'Адрес')} value={from} onChange={setFrom} withLocation />
      {kind === 'YUK' && category !== 'loaders' && <AddressField label={L('Qayerga', 'Куда')} value={to} onChange={setTo} />}

      {kind === 'YUK' && (
        <View style={{ gap: 6 }}>
          <Label>{L('Yukchilar', 'Грузчики')}</Label>
          <Chips items={[0, 1, 2, 3, 4].map((n): [number, string] => [n, n === 0 ? L('Kerak emas', 'Не нужны') : String(n)])} value={loaders} onChange={setLoaders} />
        </View>
      )}

      <Label>{L('Qachon', 'Когда')}</Label>
      <Chips items={[['asap', L('Iloji boricha tezroq', 'Как можно скорее')], ['later', L('Vaqtni tanlash', 'Выбрать время')]]} value={asap ? 'asap' : 'later'} onChange={(v) => setAsap(v === 'asap')} />
      {!asap && <DayHour value={when} onChange={setWhen} firstHour={santa ? 10 : 6} dates={santaDays} step={words ? 30 : 60} />}

      {words && (
        <View style={{ gap: 6 }}>
          <Label>{L('Bog‘lanish uchun telefon', 'Телефон для связи')}</Label>
          <Field value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+998 90 123 45 67" maxLength={20} />
        </View>
      )}

      {kind === 'YUK' && (
        <Card style={{ backgroundColor: c.okBg }}>
          {price != null ? (
            <>
              <Text style={{ color: c.accent, fontFamily: font.h800, fontSize: 20 }}>{sum(price)}</Text>
              <Body style={{ color: c.accent }}>{L('Tarif bo‘yicha narx. Buyurtmani birinchi bo‘sh haydovchi oladi.', 'Цена по тарифу. Заказ возьмёт первый свободный водитель.')}</Body>
            </>
          ) : (
            <Body style={{ color: c.accent }}>{L('Narxni haydovchilar taklif qiladi, siz tanlaysiz. Aniq narx uchun ikkala manzilni ro‘yxatdan tanlang.', 'Цену предложат водители, вы выберете. Для точной цены выберите оба адреса из списка.')}</Body>
          )}
        </Card>
      )}
      {words && visitPrice != null && (
        <Card style={{ backgroundColor: santa ? c.hotBg : c.okBg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Text style={[{ color: c.ink, fontSize: 14.5, flex: 1 }, w(700)]}>{L('Tashrif narxi', 'Цена визита')}</Text>
          <Text style={{ color: santa ? c.hotInk : c.accent, fontFamily: font.h800, fontSize: 20 }}>{sum(visitPrice)}</Text>
        </Card>
      )}
      {santa && info ? (
        <Card style={{ backgroundColor: c.hotBg, gap: 10, paddingVertical: 14 }}>
          {(visitPrice != null ? SANTA_FIXED : info.steps).map((step, n) => (
            <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: SANTA, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={[{ color: '#fff', fontSize: 12.5 }, w(800)]}>{n + 1}</Text>
              </View>
              <Text style={[{ color: c.ink, fontSize: 14.5, lineHeight: 20, flex: 1 }, w(700)]}>{step[i]}</Text>
            </View>
          ))}
        </Card>
      ) : (
        words && <Body muted>{visitPrice != null ? L('Arizani birinchi bo‘sh ijrochi oladi. To‘lov — ish tugagach, naqd.', 'Заявку возьмёт первый свободный исполнитель. Оплата — после работы, наличными.') : words.hint[i]}</Body>
      )}
      {kind === 'USTA' && !words && <Body muted>{L('Ustalar narx taklif qiladi, siz reyting va narx bo‘yicha tanlaysiz. To‘lov — ish tugagach ustaga.', 'Мастера предложат цену, вы выберете по рейтингу и цене. Оплата — мастеру после работы.')}</Body>}

      <ErrorText>{error}</ErrorText>
      <Button title={santa && words ? words.title[i] : L('Yuborish', 'Отправить')} onPress={send} busy={busy} style={santa ? { backgroundColor: SANTA, height: 56 } : undefined} />
    </Screen>
  );
}
