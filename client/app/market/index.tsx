import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { assetUrl } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { useCity } from '@/go/lib/city';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { cat, CATEGORIES, ExecKind, Job, JOB_STATUS, kindName, Listing, marketApi, sum } from '@/market';
import { Chips, dayHourText, StatusPill } from '@/market-ui';
import { Body, Button, Card, Label, Screen } from '@/ui';

const KINDS: ExecKind[] = ['USTA', 'YUK', 'TEXNIKA', 'TRIP'];

/**
 * The front door of a service. Masters and freight: a "new request" button and the client's own requests.
 * Machinery and intercity trips: what the executors offer, to book.
 */
export default function Market() {
  const raw = useLocalSearchParams<{ kind?: string }>().kind;
  const kind: ExecKind = KINDS.includes(raw as ExecKind) ? (raw as ExecKind) : 'USTA';
  const { c } = useTheme();
  const { client } = useAuth();
  const { cityId } = useCity();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const jobs = kind === 'USTA' || kind === 'YUK';
  const [mine, setMine] = useState<Job[] | null>(null);
  const [list, setList] = useState<Listing[] | null>(null);
  const [category, setCategory] = useState<string>('all');
  const [failed, setFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      setFailed(false);
      if (jobs) {
        if (!client) return setMine([]);
        marketApi.myJobs().then((j) => alive && setMine(j.filter((x) => x.kind === kind))).catch(() => alive && (setMine([]), setFailed(true)));
      } else {
        marketApi
          .listings(kind as 'TEXNIKA' | 'TRIP', cityId, category === 'all' ? undefined : category)
          .then((l) => alive && setList(l))
          .catch(() => alive && (setList([]), setFailed(true)));
      }
      return () => {
        alive = false;
      };
    }, [jobs, kind, client, cityId, category]),
  );

  const loading = jobs ? mine == null : list == null;

  return (
    <Screen>
      <Stack.Screen options={{ title: kindName(kind, ru) }} />
      {jobs ? (
        <>
          <Card style={{ backgroundColor: c.crust, gap: 10 }}>
            <Text style={{ color: '#fff', fontFamily: font.h800, fontSize: 19 }}>{kind === 'USTA' ? L('Usta chaqirish', 'Вызвать мастера') : L('Yuk mashinasi chaqirish', 'Заказать грузовую')}</Text>
            <Text style={[{ color: 'rgba(255,255,255,0.85)', fontSize: 14, lineHeight: 20 }, w(600)]}>
              {kind === 'USTA'
                ? L('Ishni yozing — ustalar narx taklif qiladi, siz tanlaysiz.', 'Опишите задачу — мастера предложат цену, вы выберете.')
                : L('Mashina va manzillarni tanlang — narx oldindan ko‘rinadi.', 'Выберите машину и адреса — цена видна заранее.')}
            </Text>
            <Press onPress={() => router.push({ pathname: '/market/job-new', params: { kind } })} style={{ height: 50, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[{ color: c.crust, fontSize: 15.5 }, w(800)]}>{L('Yangi buyurtma', 'Новая заявка')}</Text>
            </Press>
          </Card>
          {!!mine?.length && <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 15 }}>{L('Mening buyurtmalarim', 'Мои заявки')}</Text>}
          {mine?.map((j) => (
            <Press key={j.id} sink={0.99} onPress={() => router.push({ pathname: '/market/job/[id]', params: { id: j.id } })}>
              <Card style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[{ color: c.ink, fontSize: 15.5 }, w(800)]}>{cat(j.category, ru)}</Text>
                  <StatusPill text={JOB_STATUS[j.status][ru ? 1 : 0]} tone={j.status === 'OPEN' ? 'wait' : j.status === 'ASSIGNED' || j.status === 'DONE' ? 'ok' : 'off'} />
                </View>
                <Text numberOfLines={2} style={[{ color: c.muted, fontSize: 14 }, w(600)]}>{j.description}</Text>
                {j.status === 'OPEN' && j.price == null && <Label>{`${L('Takliflar', 'Предложения')}: ${j.offerCount ?? 0}`}</Label>}
                {j.price != null && <Text style={[{ color: c.accent, fontSize: 14.5 }, w(800)]}>{sum(j.price)}</Text>}
              </Card>
            </Press>
          ))}
        </>
      ) : (
        <>
          {kind === 'TEXNIKA' && <Chips items={[['all', L('Hammasi', 'Все')], ...CATEGORIES.TEXNIKA.map((k): [string, string] => [k, cat(k, ru)])]} value={category} onChange={setCategory} />}
          {list?.length === 0 && !failed && (
            <Card>
              <Body muted>
                {kind === 'TEXNIKA'
                  ? L('Hozircha texnika qo‘shilmagan. Texnikangiz bormi? Pastdagi tugma orqali ijrochi bo‘ling.', 'Техники пока нет. У вас есть техника? Станьте исполнителем — кнопка ниже.')
                  : L('Hozircha safarlar yo‘q. Haydovchimisiz? Pastdagi tugma orqali safar qo‘shing.', 'Рейсов пока нет. Вы водитель? Добавьте рейс — кнопка ниже.')}
              </Body>
            </Card>
          )}
          {list?.map((l) => (
            <Press key={l.id} sink={0.99} onPress={() => router.push({ pathname: '/market/listing/[id]', params: { id: l.id } })}>
              <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                {l.photos[0] ? <Image source={{ uri: assetUrl(l.photos[0]) }} style={{ width: 72, height: 72, borderRadius: 14, backgroundColor: c.bg }} contentFit="cover" /> : null}
                <View style={{ flex: 1, gap: 3 }}>
                  <Text numberOfLines={1} style={[{ color: c.ink, fontSize: 15.5 }, w(800)]}>{kind === 'TRIP' ? `${l.fromPlace} → ${l.toPlace}` : l.title}</Text>
                  <Label>{kind === 'TRIP' ? `${dayHourText(l.departAt, ru)} · ${L('bo‘sh o‘rin', 'мест')}: ${l.seatsLeft}` : `${cat(l.category, ru)} · ${L('kamida', 'от')} ${l.minHours} ${L('soat', 'ч')}`}</Label>
                  <Label>{l.executor ? `${l.executor.name}${l.executor.rating != null ? ` · ★ ${l.executor.rating}` : ''}${l.executor.vehicle ? ` · ${l.executor.vehicle}` : ''}` : ''}</Label>
                  <Text style={[{ color: c.accent, fontSize: 14.5 }, w(800)]}>{`${sum(l.price)} / ${kind === 'TRIP' ? L('o‘rin', 'место') : L('soat', 'час')}`}</Text>
                </View>
              </Card>
            </Press>
          ))}
          <Button title={L('Mening bronlarim', 'Мои брони')} kind="ghost" onPress={() => router.push(client ? '/market/bookings' : { pathname: '/login', params: { next: '/market/bookings' } })} />
        </>
      )}
      {loading && <ActivityIndicator color={c.accent} style={{ marginTop: 20 }} />}
      {failed && <Body muted>{L('Yuklab bo‘lmadi. Internetni tekshiring.', 'Не удалось загрузить. Проверьте интернет.')}</Body>}
      <Press onPress={() => router.push('/pro')} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 10 }}>
        <Text style={[{ color: c.accent, fontSize: 14 }, w(800)]}>{L('Ijrochimisiz? Buyurtma oling →', 'Вы исполнитель? Получайте заказы →')}</Text>
      </Press>
    </Screen>
  );
}
