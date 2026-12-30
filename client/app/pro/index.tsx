import { Redirect, router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, TextInput, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IS_PRO, PRO_BUILD } from '@/config';
import { ApiError } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { useL } from '@/l';
import { BOOKING_STATUS, cat, Job, JOB_STATUS, kindName, ListingKind, marketApi, OwnListing, Profile, sum as sumUz } from '@/market';
import { dayHourText } from '@/market-ui';
import { registerExecutorPush, ringNewJob } from '@/executor-push';
import { Empty, Icon, IconName, Row, TabBar, TabItem, useWorkBack } from '@/pro-kit';
import { AMBER_BG, AMBER_INK, B5, B6, B7, BG, Box, Btn, G, H, INK, LINE, MUTE, RED, Small, SOFT } from '@/pro-look';

type Tab = 'feed' | 'work' | 'listings' | 'profile';
const ICON: Record<string, IconName> = { YUK: 'truck', USTA: 'wrench', TEXNIKA: 'truck', TRIP: 'car' };

/**
 * Cargo, masters, special machinery, trips between towns: the side of the one who does the work.
 *
 * - cargo and masters answer requests: a request with a price is taken by the first who presses; one without a price
 *   collects offers, and the client chooses;
 * - machinery and trips are the other way round: the owner puts his own up, the client books, the owner confirms.
 * The account is the client's account of Tarvuz (an SMS code), with a form the operator checks once.
 */
export default function Executor() {
  const L = useL();
  const { client, loading, logout } = useAuth();
  const { locale, setLocale } = useLocale();
  const ru = locale === 'ru';
  const insets = useSafeAreaInsets();
  const { exec } = useLocalSearchParams<{ exec?: string }>();
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab | null>(null);
  const [feed, setFeed] = useState<Job[]>([]);
  const [work, setWork] = useState<Job[]>([]);
  const [listings, setListings] = useState<OwnListing[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const sum = (v: string | number | null | undefined) => sumUz(v).replace('so‘m', L('so‘m', 'сум'));
  const known = useRef<Set<string> | null>(null);

  const fail = (e: unknown) => setError(e instanceof ApiError ? (/enough offers/i.test(e.message) ? L('Takliflar yetarli: bu arizaga boshqa narx berib bo‘lmaydi', 'Предложений уже достаточно: новую цену по этой заявке не принимают') : /no longer open|already taken/i.test(e.message) ? L('Bu arizani boshqa ijrochi oldi', 'Эту заявку уже взял другой исполнитель') : e.message) : L('Internetni tekshiring', 'Проверьте интернет'));

  const load = useCallback(async () => {
    if (!client) return;
    try {
      const p = await marketApi.profile();
      setProfile(p);
      if (p?.status !== 'APPROVED') return setError(null);
      void registerExecutorPush(); // the server tells this phone about a new job even when the app is closed
      const [f, wk, ls] = await Promise.all([marketApi.feed(), marketApi.work(), marketApi.ownListings()]);
      // a request, or a booking, that was not there at the last look: the phone buzzes (while this screen is open)
      const ids = [...f.map((x) => x.id), ...ls.flatMap((l) => l.bookings.filter((b) => b.status === 'PENDING').map((b) => b.id))];
      if (known.current && ids.some((id) => !known.current!.has(id))) {
        Vibration.vibrate([0, 400, 200, 400]);
        const fresh = f.find((x) => !known.current!.has(x.id));
        void ringNewJob(L('Yangi buyurtma', 'Новая заявка'), fresh ? cat(fresh.category, ru) : L('Tarvuz Pro', 'Tarvuz Pro'));
      }
      known.current = new Set([...(known.current ?? []), ...ids]);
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
      const timer = setInterval(load, 8000);
      return () => clearInterval(timer);
    }, [load]),
  );

  const act = async (key: string, fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      await load(); // somebody was faster: the card he pressed leaves the list at once
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const doesJobs = !!profile?.kinds.some((k) => k === 'USTA' || k === 'YUK');
  const doesListings = !!profile?.kinds.some((k) => k === 'TEXNIKA' || k === 'TRIP');
  const first: Tab = doesJobs ? 'feed' : 'listings';
  const shown = tab ?? first;
  useWorkBack(shown === first, () => setTab(first), () => {
    // inside the super app, and before the work has begun, "back" is the ordinary one
    if (IS_PRO && client && profile?.status === 'APPROVED') return false;
    if (router.canGoBack()) router.back();
    else router.replace(IS_PRO ? '/pro/enter' : '/');
    return true;
  });

  // Tarvuz Pro opens with the one sign-in: it knows which works this person has
  if (IS_PRO && exec !== '1') return <Redirect href="/pro/enter" />;

  const head = <Stack.Screen options={{ headerShown: false }} />;
  const err = error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 14.5 }}>{error}</Text> : null;
  const back = (
    <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace(IS_PRO ? '/pro/enter' : '/'))} accessibilityRole="button" accessibilityLabel={L('Orqaga', 'Назад')} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="back" size={23} />
    </Pressable>
  );
  const page = (children: React.ReactNode, bottom?: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: BG }}>
      {head}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, gap: 12, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {bottom}
    </View>
  );
  const foot = (children: React.ReactNode) => <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(16, insets.bottom + 8), gap: 10 }}>{children}</View>;
  const title = (text: string, right?: React.ReactNode) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: INK, fontFamily: H, fontSize: 24 }}>{text}</Text>
      {right}
    </View>
  );

  if (!client && loading) return page(<ActivityIndicator color={G} style={{ marginTop: 40 }} />);
  if (!client)
    return page(
      <>
        {back}
        <Text style={{ color: INK, fontFamily: H, fontSize: 25 }}>{L('Yuk, usta va texnika', 'Грузовые, мастера и техника')}</Text>
        <Text style={{ color: MUTE, fontFamily: B5, fontSize: 15.5, marginTop: -6 }}>{L('Buyurtmani o‘zingiz tanlaysiz, mijoz pulni to‘g‘ridan-to‘g‘ri sizga beradi. Komissiya hozircha yo‘q.', 'Заказы выбираете сами, клиент платит вам напрямую. Комиссии пока нет.')}</Text>
        <Box style={{ borderRadius: 20, paddingVertical: 4 }}>
          {(
            [
              ['truck', L('Yuk tashish va evakuator', 'Грузоперевозки и эвакуатор'), L('Narxi bor buyurtmani kim birinchi olsa, o‘shaniki', 'Заказ с ценой берёт тот, кто первый нажал')],
              ['wrench', L('Usta: santexnik, elektrik, ta’mirlash', 'Мастер: сантехник, электрик, ремонт'), L('Narxingizni taklif qilasiz, mijoz tanlaydi', 'Предлагаете свою цену, клиент выбирает')],
              ['box', L('Maxsus texnika', 'Спецтехника'), L('E’lon qo‘yasiz, mijoz soatga band qiladi', 'Выставляете технику, клиент бронирует часы')],
              ['car', L('Shaharlararo reyslar', 'Рейсы между городами'), L('Reys va joylar sonini yozasiz', 'Публикуете рейс и число мест')],
            ] as const
          ).map(([icon, a, b], i) => (
            <View key={a} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: LINE }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: SOFT, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={24} color={G} /></View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: INK, fontFamily: B7, fontSize: 15.5 }}>{a}</Text>
                <Small>{b}</Small>
              </View>
            </View>
          ))}
        </Box>
      </>,
      foot(
        <>
          <Btn big title={L('Telefon raqami bilan kirish', 'Войти по номеру телефона')} onPress={() => router.push({ pathname: '/login', params: { next: '/pro?exec=1' } })} />
          <Text style={{ color: MUTE, fontFamily: B5, fontSize: 13.5, textAlign: 'center' }}>{L('SMS orqali kod keladi. Keyin anketani to‘ldirasiz, operator tekshiradi.', 'Придёт код по СМС. Потом анкета, её проверит оператор.')}</Text>
        </>,
      ),
    );

  if (profile === undefined) return page(<>{back}{err ?? <ActivityIndicator color={G} style={{ marginTop: 40 }} />}</>);

  const signOut = <Btn title={L('Akkauntdan chiqish', 'Выйти из аккаунта')} bg="transparent" fg={RED} onPress={() => { void logout(); if (IS_PRO) router.replace('/pro/enter'); }} />;
  if (!profile || profile.status !== 'APPROVED')
    return page(
      <>
        {back}
        {err}
        {!profile ? (
          <Empty icon="doc" title={L('Anketani to‘ldiring', 'Заполните анкету')} text={L('Nima ish qilasiz, qanday mashina yoki texnikangiz bor. Operator tekshirgach, buyurtmalar shu yerda ko‘rinadi.', 'Что вы делаете, какая у вас машина или техника. После проверки оператором здесь появятся заказы.')} button={L('Anketani to‘ldirish', 'Заполнить анкету')} onPress={() => router.push('/pro/apply')} />
        ) : profile.status === 'PENDING' ? (
          <Empty icon="clock" title={L('Anketa tekshirilmoqda', 'Анкета на проверке')} text={L('Operator tasdiqlashi bilan buyurtmalar shu yerda paydo bo‘ladi. Ilovani yopsangiz ham bo‘ladi.', 'Как только оператор одобрит её, здесь появятся заказы. Приложение можно закрыть.')} button={L('Anketani o‘zgartirish', 'Изменить анкету')} onPress={() => router.push('/pro/apply')} />
        ) : (
          <Empty icon="close" title={L('Anketa rad etilgan', 'Анкета отклонена')} text={profile.rejectReason || L('Sababini operatordan so‘rang.', 'Причину уточните у оператора.')} button={L('Anketani o‘zgartirish', 'Изменить анкету')} onPress={() => router.push('/pro/apply')} />
        )}
      </>,
      foot(signOut),
    );

  const pending = listings.reduce((n, l) => n + l.bookings.filter((b) => b.status === 'PENDING').length, 0);
  const tabs: TabItem<Tab>[] = [
    ...(doesJobs ? ([{ key: 'feed', icon: 'list', title: L('Arizalar', 'Заявки'), badge: feed.length }, { key: 'work', icon: 'doc', title: L('Ishlarim', 'Мои заказы') }] as TabItem<Tab>[]) : []),
    ...(doesListings ? ([{ key: 'listings', icon: 'truck', title: L('Texnikam', 'Моя техника'), badge: pending }] as TabItem<Tab>[]) : []),
    { key: 'profile', icon: 'user', title: L('Profil', 'Профиль') },
  ];
  const chip = (text: string, tone: 'wait' | 'ok' | 'off') => (
    <View style={{ backgroundColor: tone === 'wait' ? AMBER_BG : tone === 'ok' ? SOFT : BG, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 }}>
      <Text style={{ color: tone === 'wait' ? AMBER_INK : tone === 'ok' ? G : MUTE, fontFamily: B7, fontSize: 13 }}>{text}</Text>
    </View>
  );
  const tag = (kind: string, category: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: BG, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 5, flexShrink: 1 }}>
      <Icon name={ICON[kind] ?? 'box'} size={16} color={G} width={2.2} />
      <Text numberOfLines={1} style={{ color: G, fontFamily: B7, fontSize: 13 }}>{`${kindName(kind, ru)} · ${cat(category, ru)}`}</Text>
    </View>
  );
  const place = (j: Job) => <Text style={{ color: INK, fontFamily: B7, fontSize: 16.5 }}>{j.toAddress ? `${j.address} → ${j.toAddress}` : j.address}</Text>;

  const body = (
    <>
      {shown === 'feed' && (
        <>
          {title(L('Arizalar', 'Заявки'), feed.length ? <View style={{ backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 }}><Text style={{ color: INK, fontFamily: B7, fontSize: 13.5 }}>{`${L('Yangi', 'Новых')}: ${feed.length}`}</Text></View> : undefined)}
          {err}
          {!feed.length && <Empty icon="list" title={L('Yangi ariza yo‘q', 'Новых заявок нет')} text={L('Yangi ariza kelsa, telefonga bildirishnoma keladi. Bildirishnomalarga ruxsat bering.', 'О новой заявке придёт уведомление на телефон. Разрешите приложению уведомления.')} />}
          {feed.map((j) => (
            <View key={j.id} style={{ backgroundColor: '#fff', borderRadius: 20, padding: 16, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                {tag(j.kind, j.category)}
                <Small>{j.scheduledAt ? dayHourText(j.scheduledAt, ru) : L('hozir kerak', 'нужно сейчас')}</Small>
              </View>
              {j.price != null && <Text style={{ color: G, fontFamily: H, fontSize: 26 }}>{sum(j.price)}</Text>}
              {place(j)}
              {!!j.description && <Text style={{ color: MUTE, fontFamily: B5, fontSize: 15 }}>{j.description}</Text>}
              {j.loaders > 0 && <Small>{`${L('Yukchilar', 'Грузчиков')}: ${j.loaders}`}</Small>}
              {j.price != null ? (
                <Btn title={L('Buyurtmani olish', 'Взять заказ')} busy={busy === j.id} onPress={() => act(j.id, () => marketApi.accept(j.id).then(() => router.push({ pathname: '/market/job/[id]', params: { id: j.id } })))} />
              ) : (
                <>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      value={prices[j.id] ?? ''}
                      onChangeText={(v) => setPrices({ ...prices, [j.id]: v })}
                      keyboardType="number-pad"
                      maxLength={10}
                      placeholder={j.myOffer ? `${L('Taklifingiz', 'Ваша цена')}: ${sum(j.myOffer)}` : L('Narxingiz, so‘m', 'Ваша цена, сум')}
                      placeholderTextColor="#7E8D85"
                      style={{ flex: 1, minWidth: 0, height: 52, borderRadius: 16, backgroundColor: BG, paddingHorizontal: 14, color: INK, fontFamily: B7, fontSize: 16 }}
                    />
                    <Btn
                      title={j.myOffer ? L('O‘zgartirish', 'Изменить') : L('Taklif qilish', 'Предложить')}
                      busy={busy === j.id}
                      onPress={() => {
                        const price = Number((prices[j.id] ?? '').replace(/\D/g, ''));
                        if (!(price >= 1000)) return setError(L('Narxni kiriting', 'Укажите цену'));
                        act(j.id, () => marketApi.offer(j.id, price).then(() => setPrices({ ...prices, [j.id]: '' })));
                      }}
                    />
                  </View>
                  <Small>{`${L('Takliflar', 'Предложений')}: ${j.offerCount ?? 0} · ${L('mijoz o‘zi tanlaydi', 'выбирает клиент')}`}</Small>
                </>
              )}
            </View>
          ))}
        </>
      )}

      {shown === 'work' && (
        <>
          {title(L('Ishlarim', 'Мои заказы'))}
          {err}
          {!work.length && <Empty icon="doc" title={L('Hali olingan buyurtma yo‘q', 'Принятых заказов пока нет')} text={L('Olgan buyurtmangiz va mijoz telefoni shu yerda bo‘ladi.', 'Здесь будут взятые заказы и телефон клиента.')} button={L('Arizalarga', 'К заявкам')} onPress={() => setTab('feed')} />}
          {work.map((j) => (
            <Pressable key={j.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/market/job/[id]', params: { id: j.id } })} style={({ pressed }) => ({ backgroundColor: '#fff', borderRadius: 20, padding: 16, gap: 8, borderWidth: 1.5, borderColor: j.status === 'ASSIGNED' ? G : '#fff', opacity: pressed ? 0.85 : 1 })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                {tag(j.kind, j.category)}
                {chip(j.status === 'ASSIGNED' ? L('Ishda', 'В работе') : JOB_STATUS[j.status][ru ? 1 : 0], j.status === 'ASSIGNED' ? 'wait' : j.status === 'DONE' ? 'ok' : 'off')}
              </View>
              {!!j.scheduledAt && <Text style={{ color: INK, fontFamily: B7, fontSize: 16 }}>{dayHourText(j.scheduledAt, ru)}</Text>}
              {place(j)}
              {!!j.description && <Text numberOfLines={2} style={{ color: MUTE, fontFamily: B5, fontSize: 14.5 }}>{j.description}</Text>}
              {j.price != null && <Text style={{ color: G, fontFamily: B7, fontSize: 18 }}>{sum(j.price)}</Text>}
              {j.status === 'ASSIGNED' && <View style={{ height: 46, borderRadius: 14, backgroundColor: G, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontFamily: B7, fontSize: 16 }}>{L('Ochish', 'Открыть')}</Text></View>}
            </Pressable>
          ))}
        </>
      )}

      {shown === 'listings' && (
        <>
          {title(L('Texnika va reyslar', 'Техника и рейсы'))}
          {err}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(['TEXNIKA', 'TRIP'] as ListingKind[]).filter((k) => profile.kinds.includes(k)).map((k) => (
              <View key={k} style={{ flex: 1 }}><Btn title={k === 'TEXNIKA' ? L('Texnika qo‘shish', 'Добавить технику') : L('Reys qo‘shish', 'Добавить рейс')} bg="#fff" fg={G} border={G} onPress={() => router.push({ pathname: '/pro/listing-new', params: { kind: k } })} /></View>
            ))}
          </View>
          {!listings.length && <Empty icon="truck" title={L('Hali hech narsa yo‘q', 'Пока ничего нет')} text={L('Texnika yoki reys qo‘shing: mijozlar band qiladi, siz tasdiqlaysiz.', 'Добавьте технику или рейс: клиенты бронируют, вы подтверждаете.')} />}
          {listings.map((l) => {
            const trip = l.kind === 'TRIP';
            return (
              <View key={l.id} style={{ backgroundColor: '#fff', borderRadius: 20, padding: 16, gap: 10, opacity: l.status === 'CLOSED' ? 0.65 : 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text numberOfLines={2} style={{ flex: 1, color: INK, fontFamily: B7, fontSize: 17 }}>{trip ? `${l.fromPlace} → ${l.toPlace}` : l.title}</Text>
                  {l.status === 'CLOSED' ? (
                    chip(L('Yopilgan', 'Закрыто'), 'off')
                  ) : (
                    <Pressable
                      hitSlop={10}
                      accessibilityRole="button"
                      onPress={() =>
                        Alert.alert(L('Yopilsinmi?', 'Закрыть?'), L('Mijozlar uni endi ko‘rmaydi.', 'Клиенты перестанут его видеть.'), [
                          { text: L('Yo‘q', 'Нет'), style: 'cancel' },
                          { text: L('Ha', 'Да'), onPress: () => act(l.id, () => marketApi.closeListing(l.id)) },
                        ])
                      }
                    >
                      <Text style={{ color: RED, fontFamily: B7, fontSize: 14.5 }}>{L('Yopish', 'Закрыть')}</Text>
                    </Pressable>
                  )}
                </View>
                <Text style={{ color: MUTE, fontFamily: B6, fontSize: 14.5 }}>{trip ? `${dayHourText(l.departAt, ru)} · ${L('bo‘sh', 'свободно')} ${l.seatsLeft}/${l.seats} · ${sum(l.price)}` : `${cat(l.category, ru)} · ${sum(l.price)} / ${L('soat', 'час')}`}</Text>
                {l.bookings.map((b) => (
                  <View key={b.id} style={{ gap: 8, padding: 14, borderRadius: 16, backgroundColor: BG }}>
                    <View style={{ gap: 6, alignItems: 'flex-start' }}>
                      <Text style={{ color: INK, fontFamily: B7, fontSize: 15.5 }}>{trip ? `${b.seats} ${L('o‘rin', 'мест')}` : `${dayHourText(b.startAt, ru)} · ${b.hours} ${L('soat', 'ч')}`}</Text>
                      {chip(BOOKING_STATUS[b.status][ru ? 1 : 0], b.status === 'PENDING' ? 'wait' : b.status === 'CONFIRMED' || b.status === 'DONE' ? 'ok' : 'off')}
                    </View>
                    {(b.pickup || b.note) && <Small>{[b.pickup, b.note].filter(Boolean).join(' · ')}</Small>}
                    <Text style={{ color: INK, fontFamily: B6, fontSize: 14.5 }}>{[b.client?.name, sum(b.total)].filter(Boolean).join(' · ')}</Text>
                    {b.status === 'PENDING' && (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View style={{ flex: 1 }}><Btn title={L('Tasdiqlash', 'Подтвердить')} busy={busy === b.id} onPress={() => act(b.id, () => marketApi.answerBooking(b.id, 'confirm'))} /></View>
                        <View style={{ flex: 1 }}><Btn title={L('Rad etish', 'Отклонить')} bg="#fff" fg={RED} onPress={() => act(b.id, () => marketApi.answerBooking(b.id, 'reject'))} /></View>
                      </View>
                    )}
                    {b.status === 'CONFIRMED' && (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        {!!b.client?.phone && <View style={{ flex: 1 }}><Btn title={L('Qo‘ng‘iroq', 'Позвонить')} bg="#fff" fg={G} onPress={() => Linking.openURL(`tel:${b.client!.phone}`)} /></View>}
                        <View style={{ flex: 1 }}><Btn title={L('Bajarildi', 'Выполнено')} busy={busy === b.id} onPress={() => act(b.id, () => marketApi.answerBooking(b.id, 'done'))} /></View>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            );
          })}
        </>
      )}

      {shown === 'profile' && (
        <>
          {title(L('Profil', 'Профиль'))}
          <Box style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 20 }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: G, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontFamily: B7, fontSize: 20 }}>{profile.name.split(/\s+/).map((p) => p[0] ?? '').join('').slice(0, 2).toUpperCase()}</Text></View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ color: INK, fontFamily: B7, fontSize: 19 }}>{profile.name}</Text>
              <Small>{[profile.kinds.map((k) => kindName(k, ru)).join(', '), profile.vehicle].filter(Boolean).join(' · ')}</Small>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 }}><Icon name="star" size={16} color="#E0A800" width={2.2} /><Text style={{ color: INK, fontFamily: B7, fontSize: 14 }}>{profile.ratingCount ? `${(profile.ratingSum / profile.ratingCount).toFixed(1).replace('.', ',')} · ${profile.ratingCount}` : L('baho hali yo‘q', 'оценок пока нет')}</Text></View>
            </View>
          </Box>
          <Box style={{ paddingVertical: 4, borderRadius: 20 }}>
            <Row first icon="doc" title={L('Anketa', 'Анкета')} value={L('o‘zgartirish', 'изменить')} onPress={() => router.push('/pro/apply')} />
            {IS_PRO && <Row icon="swap" title={L('Ish rejimi', 'Режим работы')} value={L('Yuk, usta', 'Грузовые')} onPress={() => router.replace({ pathname: '/pro/enter', params: { choose: '1' } })} />}
            <Row icon="globe" title={L('Til', 'Язык')} value={ru ? 'Русский' : 'O‘zbekcha'} onPress={() => setLocale(ru ? 'uz' : 'ru')} />
          </Box>
          {signOut}
          <Text style={{ color: MUTE, fontFamily: B5, fontSize: 11, textAlign: 'center', marginTop: 'auto' }}>{`Tarvuz Pro ${PRO_BUILD}`}</Text>
        </>
      )}
    </>
  );
  return page(body, <TabBar tabs={tabs} value={shown} onChange={setTab} inset={insets.bottom} />);
}
