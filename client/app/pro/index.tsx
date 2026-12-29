import { Redirect, router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Text, View } from 'react-native';
import { ApiError } from '@/go/lib/api';
import { IS_PRO } from '@/config';
import { useAuth } from '@/go/lib/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { BOOKING_STATUS, cat, Job, JOB_STATUS, kindName, marketApi, OwnListing, Profile, sum } from '@/market';
import { Chips, dayHourText, StatusPill } from '@/market-ui';
import { Body, Button, Card, ErrorText, Field, Label, Screen } from '@/ui';


type Tab = 'feed' | 'work' | 'listings';

/**
 * The executor's side: new requests he may answer, the ones he took, and his own machinery and trips with their bookings.
 * The same screen is the home of the separate Tarvuz Pro app and a section of the super app.
 */
export default function Pro() {
  const { c } = useTheme();
  const { client, logout } = useAuth();
  const { locale, setLocale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('feed');
  const [feed, setFeed] = useState<Job[]>([]);
  const [work, setWork] = useState<Job[]>([]);
  const [listings, setListings] = useState<OwnListing[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { exec } = useLocalSearchParams<{ exec?: string }>();

  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : L('Internetni tekshiring', 'Проверьте интернет'));

  const load = useCallback(async () => {
    if (!client) return;
    try {
      const p = await marketApi.profile();
      setProfile(p);
      if (p?.status !== 'APPROVED') return;
      const [f, wk, ls] = await Promise.all([marketApi.feed(), marketApi.work(), marketApi.ownListings()]);
      setFeed(f);
      setWork(wk);
      setListings(ls);
      setError(null);
    } catch (e) {
      fail(e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, 10000);
      return () => clearInterval(timer);
    }, [load]),
  );

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  // The options are kept between renders: a new `headerRight` function on every render would make the navigator
  // update its header, which renders this screen again — without end.
  const accent = c.accent;
  const options = useMemo(
    () => ({
      title: IS_PRO ? 'Tarvuz Pro' : ru ? 'Исполнитель' : 'Ijrochi',
      headerBackVisible: !IS_PRO,
      headerRight: () => (
        <Press onPress={() => setLocale(ru ? 'uz' : 'ru')} hitSlop={10}>
          <Text style={[{ color: accent, fontSize: 14 }, w(800)]}>{ru ? 'UZ' : 'RU'}</Text>
        </Press>
      ),
    }),
    [ru, accent, setLocale],
  );
  const header = <Stack.Screen options={options} />;

  // Tarvuz Pro opens with the drivers' and couriers' sign-in (phone and password); the masters' side is reached from it
  if (IS_PRO && !client && exec !== '1') return <Redirect href="/pro/enter" />;

  if (!client)
    return (
      <Screen>
        {header}
        <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 22 }}>{L('Tarvuz bilan ishlang', 'Работайте с Tarvuz')}</Text>
        <Body muted>{L('Usta, yuk tashuvchi, maxsus texnika egasi yoki shaharlararo haydovchi sifatida buyurtma oling. Komissiya hozircha yo‘q — mijoz to‘lovni to‘g‘ridan-to‘g‘ri sizga beradi.', 'Получайте заказы как мастер, грузоперевозчик, владелец спецтехники или водитель на межгороде. Комиссии пока нет — клиент платит напрямую вам.')}</Body>
        <Button title={L('Telefon raqami bilan kirish', 'Войти по номеру телефона')} onPress={() => router.push({ pathname: '/login', params: { next: '/pro' } })} />
        {IS_PRO && <Button title={L('Taksi haydovchisi', 'Такси: я водитель')} onPress={() => router.push('/pro/taxi')} />}
        {IS_PRO && <Button title={L('Tarvuz Go kuryeri', 'Tarvuz Go: я курьер')} onPress={() => router.push('/pro/courier')} />}
        {IS_PRO && <Button title={L('Taksometr (sinov)', 'Таксометр (проверка)')} kind="ghost" onPress={() => router.push('/pro/meter')} />}
      </Screen>
    );

  if (profile === undefined)
    return (
      <Screen>
        {header}
        {error ? <ErrorText>{error}</ErrorText> : <ActivityIndicator color={c.accent} style={{ marginTop: 30 }} />}
      </Screen>
    );

  const footer = (
    <View style={{ gap: 8, marginTop: 8 }}>
      {profile && <Button title={L('Anketani o‘zgartirish', 'Изменить анкету')} kind="ghost" onPress={() => router.push('/pro/apply')} />}
      {IS_PRO && <Button title={L('Taksi haydovchisi', 'Такси: я водитель')} onPress={() => router.push('/pro/taxi')} />}
      {IS_PRO && <Button title={L('Tarvuz Go kuryeri', 'Tarvuz Go: я курьер')} onPress={() => router.push('/pro/courier')} />}
      {IS_PRO && <Button title={L('Taksometr (sinov)', 'Таксометр (проверка)')} kind="ghost" onPress={() => router.push('/pro/meter')} />}
      {IS_PRO && <Button title={L('Chiqish', 'Выйти')} kind="ghost" onPress={() => logout()} />}
    </View>
  );

  if (!profile || profile.status !== 'APPROVED')
    return (
      <Screen>
        {header}
        {!profile ? (
          <>
            <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 22 }}>{L('Ijrochi bo‘ling', 'Станьте исполнителем')}</Text>
            <Body muted>{L('Anketani to‘ldiring: nima ish qilasiz, qanday mashina yoki texnikangiz bor. Operator tekshirgach buyurtmalar shu yerda ko‘rinadi.', 'Заполните анкету: что вы делаете, какая у вас машина или техника. После проверки оператором заказы появятся здесь.')}</Body>
            <Button title={L('Anketani to‘ldirish', 'Заполнить анкету')} onPress={() => router.push('/pro/apply')} />
          </>
        ) : profile.status === 'PENDING' ? (
          <Card style={{ backgroundColor: c.warnBg, gap: 6 }}>
            <Text style={[{ color: c.warnInk, fontSize: 16 }, w(800)]}>{L('Anketa tekshirilmoqda', 'Анкета на проверке')}</Text>
            <Body style={{ color: c.warnInk }}>{L('Operator tasdiqlashi bilan buyurtmalar shu yerda paydo bo‘ladi.', 'Как только оператор одобрит её, здесь появятся заказы.')}</Body>
          </Card>
        ) : (
          <Card style={{ backgroundColor: c.hotBg, gap: 6 }}>
            <Text style={[{ color: c.hotInk, fontSize: 16 }, w(800)]}>{L('Anketa rad etilgan', 'Анкета отклонена')}</Text>
            {!!profile.rejectReason && <Body style={{ color: c.hotInk }}>{profile.rejectReason}</Body>}
          </Card>
        )}
        <ErrorText>{error}</ErrorText>
        {footer}
      </Screen>
    );

  const doesJobs = profile.kinds.some((k) => k === 'USTA' || k === 'YUK');
  const doesListings = profile.kinds.some((k) => k === 'TEXNIKA' || k === 'TRIP');
  const tabs: [Tab, string][] = [
    ...(doesJobs ? ([['feed', `${L('Yangi', 'Новые')}${feed.length ? ` · ${feed.length}` : ''}`], ['work', L('Ishlarim', 'Мои заказы')]] as [Tab, string][]) : []),
    ...(doesListings ? ([['listings', L('Texnika va safarlar', 'Техника и рейсы')]] as [Tab, string][]) : []),
  ];
  const shown: Tab = tabs.some(([t]) => t === tab) ? tab : tabs[0][0];
  const pending = listings.reduce((n, l) => n + l.bookings.filter((b) => b.status === 'PENDING').length, 0);

  return (
    <Screen>
      {header}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 19 }}>{profile.name}</Text>
        <Label>{profile.ratingCount ? `★ ${(profile.ratingSum / profile.ratingCount).toFixed(1)} · ${profile.ratingCount}` : L('Baho hali yo‘q', 'Оценок пока нет')}</Label>
      </View>
      <Chips items={tabs} value={shown} onChange={setTab} />
      {pending > 0 && shown !== 'listings' && (
        <Press onPress={() => setTab('listings')}>
          <Card style={{ backgroundColor: c.warnBg }}>
            <Text style={[{ color: c.warnInk, fontSize: 14.5 }, w(800)]}>{`${L('Tasdiq kutayotgan bronlar', 'Брони ждут подтверждения')}: ${pending}`}</Text>
          </Card>
        </Press>
      )}
      <ErrorText>{error}</ErrorText>

      {shown === 'feed' && (
        <>
          {feed.length === 0 && <Body muted>{L('Hozircha yangi buyurtma yo‘q. Sahifa o‘zi yangilanadi.', 'Новых заказов пока нет. Страница обновляется сама.')}</Body>}
          {feed.map((j) => (
            <Card key={j.id} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[{ color: c.ink, fontSize: 15.5 }, w(800)]}>{`${kindName(j.kind, ru)} · ${cat(j.category, ru)}`}</Text>
                {j.price != null && <Text style={{ color: c.accent, fontFamily: font.h800, fontSize: 15 }}>{sum(j.price)}</Text>}
              </View>
              <Body>{j.description}</Body>
              <Label>{j.toAddress ? `${j.address} → ${j.toAddress}` : j.address}</Label>
              {j.loaders > 0 && <Label>{`${L('Yukchilar', 'Грузчики')}: ${j.loaders}`}</Label>}
              <Label>{j.scheduledAt ? dayHourText(j.scheduledAt, ru) : L('Iloji boricha tezroq', 'Как можно скорее')}</Label>
              {j.price != null ? (
                <Button title={L('Qabul qilish', 'Принять заказ')} busy={busy === j.id} onPress={() => act(j.id, () => marketApi.accept(j.id).then(() => router.push({ pathname: '/market/job/[id]', params: { id: j.id } })))} style={{ height: 48 }} />
              ) : (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Field placeholder={j.myOffer ? `${L('Taklifingiz', 'Ваша цена')}: ${sum(j.myOffer)}` : L('Narxingiz, so‘m', 'Ваша цена, сум')} keyboardType="number-pad" value={prices[j.id] ?? ''} onChangeText={(v) => setPrices({ ...prices, [j.id]: v })} maxLength={10} style={{ flex: 1, height: 48 }} />
                  <Button
                    title={j.myOffer ? L('O‘zgartirish', 'Изменить') : L('Taklif', 'Предложить')}
                    busy={busy === j.id}
                    style={{ height: 48 }}
                    onPress={() => {
                      const price = Number((prices[j.id] ?? '').replace(/\D/g, ''));
                      if (!(price >= 1000)) return setError(L('Narxni kiriting', 'Укажите цену'));
                      act(j.id, () => marketApi.offer(j.id, price).then(() => setPrices({ ...prices, [j.id]: '' })));
                    }}
                  />
                </View>
              )}
              {j.price == null && <Label>{`${L('Takliflar', 'Предложений')}: ${j.offerCount ?? 0}`}</Label>}
            </Card>
          ))}
        </>
      )}

      {shown === 'work' && (
        <>
          {work.length === 0 && <Body muted>{L('Hali olingan buyurtma yo‘q.', 'Принятых заказов пока нет.')}</Body>}
          {work.map((j) => (
            <Press key={j.id} sink={0.99} onPress={() => router.push({ pathname: '/market/job/[id]', params: { id: j.id } })}>
              <Card style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[{ color: c.ink, fontSize: 15.5 }, w(800)]}>{cat(j.category, ru)}</Text>
                  <StatusPill text={j.status === 'ASSIGNED' ? L('Ishda', 'В работе') : JOB_STATUS[j.status][ru ? 1 : 0]} tone={j.status === 'ASSIGNED' ? 'wait' : 'ok'} />
                </View>
                <Text numberOfLines={2} style={[{ color: c.muted, fontSize: 14 }, w(600)]}>{j.description}</Text>
                <Label>{j.address}</Label>
                {j.price != null && <Text style={[{ color: c.accent, fontSize: 14.5 }, w(800)]}>{sum(j.price)}</Text>}
              </Card>
            </Press>
          ))}
        </>
      )}

      {shown === 'listings' && (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {profile.kinds.includes('TEXNIKA') && <Button title={L('+ Texnika', '+ Техника')} onPress={() => router.push({ pathname: '/pro/listing-new', params: { kind: 'TEXNIKA' } })} style={{ flex: 1, height: 48 }} />}
            {profile.kinds.includes('TRIP') && <Button title={L('+ Safar', '+ Рейс')} onPress={() => router.push({ pathname: '/pro/listing-new', params: { kind: 'TRIP' } })} style={{ flex: 1, height: 48 }} />}
          </View>
          {listings.length === 0 && <Body muted>{L('Hali hech narsa qo‘shilmagan.', 'Пока ничего не добавлено.')}</Body>}
          {listings.map((l) => {
            const trip = l.kind === 'TRIP';
            return (
              <Card key={l.id} style={{ gap: 8, opacity: l.status === 'CLOSED' ? 0.6 : 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text numberOfLines={1} style={[{ color: c.ink, fontSize: 15.5, flex: 1 }, w(800)]}>{trip ? `${l.fromPlace} → ${l.toPlace}` : l.title}</Text>
                  {l.status === 'CLOSED' ? (
                    <StatusPill text={L('Yopilgan', 'Закрыто')} tone="off" />
                  ) : (
                    <Press
                      hitSlop={8}
                      onPress={() =>
                        Alert.alert(L('Yopilsinmi?', 'Закрыть?'), L('Mijozlar uni endi ko‘rmaydi.', 'Клиенты перестанут его видеть.'), [
                          { text: L('Yo‘q', 'Нет'), style: 'cancel' },
                          { text: L('Ha', 'Да'), onPress: () => act(l.id, () => marketApi.closeListing(l.id)) },
                        ])
                      }
                    >
                      <Text style={[{ color: c.hotInk, fontSize: 13 }, w(800)]}>{L('Yopish', 'Закрыть')}</Text>
                    </Press>
                  )}
                </View>
                <Label>{trip ? `${dayHourText(l.departAt, ru)} · ${L('bo‘sh', 'свободно')} ${l.seatsLeft}/${l.seats} · ${sum(l.price)}` : `${cat(l.category, ru)} · ${sum(l.price)} / ${L('soat', 'час')}`}</Label>
                {l.bookings.map((b) => (
                  <View key={b.id} style={{ gap: 6, padding: 12, borderRadius: 14, backgroundColor: c.bg }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={[{ color: c.ink, fontSize: 14.5 }, w(800)]}>{trip ? `${b.seats} ${L('o‘rin', 'мест')}` : `${dayHourText(b.startAt, ru)} · ${b.hours} ${L('soat', 'ч')}`}</Text>
                      <StatusPill text={BOOKING_STATUS[b.status][ru ? 1 : 0]} tone={b.status === 'PENDING' ? 'wait' : b.status === 'CONFIRMED' || b.status === 'DONE' ? 'ok' : 'off'} />
                    </View>
                    {!!b.pickup && <Label>{b.pickup}</Label>}
                    {!!b.note && <Label>{b.note}</Label>}
                    <Label>{`${b.client?.name ?? ''} · ${sum(b.total)}`}</Label>
                    {b.status === 'PENDING' && (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Button title={L('Tasdiqlash', 'Подтвердить')} busy={busy === b.id} onPress={() => act(b.id, () => marketApi.answerBooking(b.id, 'confirm'))} style={{ flex: 1, height: 44 }} />
                        <Button title={L('Rad etish', 'Отклонить')} kind="danger" onPress={() => act(b.id, () => marketApi.answerBooking(b.id, 'reject'))} style={{ flex: 1, height: 44 }} />
                      </View>
                    )}
                    {b.status === 'CONFIRMED' && (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        {!!b.client?.phone && <Button title={L('Qo‘ng‘iroq', 'Позвонить')} kind="ghost" onPress={() => Linking.openURL(`tel:${b.client!.phone}`)} style={{ flex: 1, height: 44 }} />}
                        <Button title={L('Bajarildi', 'Выполнено')} busy={busy === b.id} onPress={() => act(b.id, () => marketApi.answerBooking(b.id, 'done'))} style={{ flex: 1, height: 44 }} />
                      </View>
                    )}
                  </View>
                ))}
              </Card>
            );
          })}
        </>
      )}
      {footer}
    </Screen>
  );
}
