import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import CourierShell, { ShellPage } from '@/kuryer/components/CourierShell';
import { api, ApiError, apiBaseUrl, formFetch, getToken } from '@/kuryer/api';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Card, H, Press, PrimaryButton, SecondaryButton, Txt } from '@/go/ui/kit';

type Section = 'report' | 'rating' | 'tests' | 'photos';

interface Report {
  from: string;
  to: string;
  totals: Record<string, number | null>;
  days: { date: string; orders: number; earned: number }[];
  deliveries: {
    orderId: string;
    orderNumber: number | null;
    deliveredAt: string;
    from: { name: string; address: string | null };
    to: { address: string | null };
    distanceKm: number | null;
    payment: 'CASH' | 'ONLINE';
    minutesTotal: number | null;
    minutesToPickup: number | null;
    minutesDelivering: number | null;
    earned: number;
  }[];
}
interface Rating {
  score: number;
  stars: number;
  penalty: number;
  complaints: number;
  deliveries: number;
  components: { key: string; weight: number; value: number | null; detail: string }[];
}
interface TestRow { id: string; title: string; description: string | null; passPercent: number; questionCount: number; status: 'NOT_TAKEN' | 'PASSED' | 'FAILED'; bestScore: number | null }
interface TestFull { id: string; title: string; passPercent: number; questions: { text: string; options: string[] }[] }
interface VehicleStatus { weekKey: string; vehicle: string; required: string[]; done: boolean; check: { status: string; note: string | null } | null }

function ymd(d: Date) {
  return new Date(d.getTime() + 5 * 3600000).toISOString().slice(0, 10);
}
const money = (n: number) => Math.round(n).toLocaleString('ru-RU');

/** app/work.tsx — "My work": report (orders, money, minutes), rating, tests, the weekly photos of the transport. */
export default function WorkScreen() {
  const { locale } = useLocale();
  const { c } = useTheme();
  const L = (ru: string, uz: string) => (locale === 'uz' ? uz : ru);
  const [section, setSection] = useState<Section>('report');

  const tabs: [Section, string][] = [
    ['report', L('Отчёт', 'Hisobot')],
    ['rating', L('Рейтинг', 'Reyting')],
    ['tests', L('Тесты', 'Testlar')],
    ['photos', L('Фото', 'Rasm')],
  ];

  return (
    <CourierShell>
      <ShellPage>
        <Press onPress={() => router.back()} style={{ marginBottom: 8 }}>
          <Txt muted>{'← ' + L('Назад', 'Orqaga')}</Txt>
        </Press>
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 14 }}>
          {tabs.map(([k, label]) => (
            <Press key={k} onPress={() => setSection(k)} style={{ flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center', backgroundColor: section === k ? c.crust : c.surface }}>
              <Txt weight={800} style={{ fontSize: 13, color: section === k ? '#fff' : c.ink }}>{label}</Txt>
            </Press>
          ))}
        </View>
        {section === 'report' && <ReportSection L={L} />}
        {section === 'rating' && <RatingSection L={L} />}
        {section === 'tests' && <TestsSection L={L} />}
        {section === 'photos' && <PhotosSection L={L} />}
      </ShellPage>
    </CourierShell>
  );
}

type LFn = (ru: string, uz: string) => string;

function ReportSection({ L }: { L: LFn }) {
  const { c } = useTheme();
  const [days, setDays] = useState(1);
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const end = new Date();
    const start = new Date(end.getTime() - (days - 1) * 86400000);
    setData(null);
    setError(null);
    api
      .get<Report>('/courier-reports/me?from=' + ymd(start) + '&to=' + ymd(end))
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Error'));
  }, [days]);

  const t = data?.totals ?? {};
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
        {[[1, L('Сегодня', 'Bugun')], [7, L('Неделя', 'Hafta')], [30, L('Месяц', 'Oy')]].map(([d, label]) => (
          <Press key={String(d)} onPress={() => setDays(d as number)} style={{ flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: days === d ? c.crust : c.border }}>
            <Txt weight={700} style={{ fontSize: 13 }}>{label as string}</Txt>
          </Press>
        ))}
      </View>
      {error && <Txt style={{ color: '#ff9b9b' }}>{error}</Txt>}
      {!data && !error && <Txt muted>...</Txt>}
      {data && (
        <>
          <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View style={{ alignItems: 'center' }}>
              <Txt muted style={{ fontSize: 12 }}>{L('Заказов', 'Buyurtma')}</Txt>
              <Txt weight={800} style={{ fontSize: 20 }}>{String(t.orders ?? 0)}</Txt>
            </View>
            <View style={{ alignItems: 'center' }}>
              <Txt muted style={{ fontSize: 12 }}>{L('Заработано', 'Ishlangan')}</Txt>
              <Txt weight={800} style={{ fontSize: 20 }}>{money(Number(t.earned ?? 0))}</Txt>
            </View>
            <View style={{ alignItems: 'center' }}>
              <Txt muted style={{ fontSize: 12 }}>{L('Нал / онлайн', 'Naqd / onlayn')}</Txt>
              <Txt weight={800} style={{ fontSize: 20 }}>{(t.cashOrders ?? 0) + ' / ' + (t.onlineOrders ?? 0)}</Txt>
            </View>
          </Card>
          {days > 1 &&
            data.days.map((d) => (
              <View key={d.date} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
                <Txt muted>{d.date}</Txt>
                <Txt>{d.orders + ' · ' + money(d.earned)}</Txt>
              </View>
            ))}
          <H style={{ fontSize: 16, marginTop: 12, marginBottom: 10 }}>{L('Заказы', 'Buyurtmalar')}</H>
          {data.deliveries.length === 0 && <Txt muted>{L('Нет заказов за период', "Bu davrda buyurtma yo'q")}</Txt>}
          {data.deliveries.map((d) => (
            <Card key={d.orderId}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Txt weight={800}>{'#' + (d.orderNumber ?? '—')}</Txt>
                <Txt weight={800}>{money(d.earned)}</Txt>
              </View>
              <Txt style={{ fontSize: 13, marginTop: 4 }}>
                {d.from.name}
                {d.from.address ? ' (' + d.from.address + ')' : ''} → {d.to.address ?? '—'}
              </Txt>
              <Txt muted style={{ fontSize: 12, marginTop: 4 }}>
                {(d.payment === 'CASH' ? L('Наличные', 'Naqd') : L('Онлайн', 'Onlayn')) +
                  (d.minutesTotal != null ? ' · ' + d.minutesTotal + ' ' + L('мин', 'daq') : '') +
                  (d.distanceKm != null ? ' · ' + d.distanceKm + ' km' : '') +
                  ' · ' + new Date(d.deliveredAt).toLocaleString()}
              </Txt>
            </Card>
          ))}
        </>
      )}
    </>
  );
}

function RatingSection({ L }: { L: LFn }) {
  const [r, setR] = useState<Rating | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.get<Rating>('/courier-program/me/rating').then(setR).catch((e) => setError(e instanceof ApiError ? e.message : 'Error'));
  }, []);
  const labels: Record<string, string> = {
    acceptance: L('Скорость принятия заказа', 'Buyurtmani qabul qilish tezligi'),
    tests: L('Тесты', 'Testlar'),
    onTime: L('Вовремя', 'Vaqtida yetkazish'),
    deliveries: L('Количество доставок', 'Yetkazishlar soni'),
    clientRating: L('Оценка клиентов', 'Mijoz bahosi'),
  };
  if (error) return <Txt style={{ color: '#ff9b9b' }}>{error}</Txt>;
  if (!r) return <Txt muted>...</Txt>;
  return (
    <>
      <Card style={{ alignItems: 'center' }}>
        <Txt muted style={{ fontSize: 12 }}>{L('Ваш рейтинг (30 дней)', 'Reytingingiz (30 kun)')}</Txt>
        <H style={{ fontSize: 40 }}>{String(r.score)}</H>
        <Txt weight={700}>{'★ ' + r.stars + ' / 5'}</Txt>
        {r.penalty > 0 && <Txt style={{ color: '#ff9b9b', fontSize: 13, marginTop: 6 }}>{L('Штраф за жалобы и низкие оценки', 'Shikoyat va past baholar jarimasi') + ': −' + r.penalty}</Txt>}
      </Card>
      {r.components.map((x) => (
        <Card key={x.key}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt weight={700} style={{ flexShrink: 1 }}>{(labels[x.key] ?? x.key) + ' · ' + x.weight + '%'}</Txt>
            <Txt weight={800}>{x.value == null ? '—' : String(x.value)}</Txt>
          </View>
          <Txt muted style={{ fontSize: 12, marginTop: 4 }}>{x.detail}</Txt>
        </Card>
      ))}
    </>
  );
}

function TestsSection({ L }: { L: LFn }) {
  const [tests, setTests] = useState<TestRow[] | null>(null);
  const [active, setActive] = useState<TestFull | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<{ score: number; passed: boolean; correct: number; total: number; passPercent: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get<TestRow[]>('/courier-program/me/tests').then(setTests).catch((e) => setError(e instanceof ApiError ? e.message : 'Error'));
  }, []);
  useEffect(load, [load]);

  async function open(id: string) {
    setError(null);
    setResult(null);
    try {
      const t = await api.get<TestFull>('/courier-program/me/tests/' + id);
      setActive(t);
      setAnswers(t.questions.map(() => -1));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error');
    }
  }

  async function submit() {
    if (!active) return;
    if (answers.some((a) => a < 0)) return setError(L('Ответьте на все вопросы', 'Barcha savollarga javob bering'));
    setBusy(true);
    setError(null);
    try {
      setResult(await api.post('/courier-program/me/tests/' + active.id + '/submit', { answers }));
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  if (active && result) {
    return (
      <Card style={{ alignItems: 'center' }}>
        <H style={{ fontSize: 22 }}>{result.passed ? L('Тест сдан ✅', "Test topshirildi ✅") : L('Тест не сдан', "Test o'tilmadi")}</H>
        <Txt style={{ marginTop: 8 }}>{result.score + '% (' + result.correct + '/' + result.total + ') · ' + L('проходной', "o'tish") + ' ' + result.passPercent + '%'}</Txt>
        <PrimaryButton title={L('К списку тестов', "Testlar ro'yxatiga")} onPress={() => { setActive(null); setResult(null); }} style={{ marginTop: 14 }} />
      </Card>
    );
  }

  if (active) {
    return (
      <>
        <H style={{ fontSize: 18, marginBottom: 10 }}>{active.title}</H>
        {active.questions.map((q, i) => (
          <Card key={i}>
            <Txt weight={700} style={{ marginBottom: 8 }}>{i + 1 + '. ' + q.text}</Txt>
            {q.options.map((o, k) => (
              <Press key={k} onPress={() => setAnswers((a) => a.map((x, j) => (j === i ? k : x)))} style={{ padding: 10, borderRadius: 10, borderWidth: 1, borderColor: answers[i] === k ? '#1fa94c' : 'rgba(128,128,128,.3)', marginBottom: 6 }}>
                <Txt weight={answers[i] === k ? 800 : 500}>{o}</Txt>
              </Press>
            ))}
          </Card>
        ))}
        {error && <Txt style={{ color: '#ff9b9b', marginBottom: 8 }}>{error}</Txt>}
        <PrimaryButton title={busy ? '...' : L('Отправить ответы', 'Javoblarni yuborish')} disabled={busy} onPress={submit} />
        <SecondaryButton title={L('Назад', 'Orqaga')} onPress={() => setActive(null)} style={{ marginTop: 10 }} />
      </>
    );
  }

  if (error) return <Txt style={{ color: '#ff9b9b' }}>{error}</Txt>;
  if (!tests) return <Txt muted>...</Txt>;
  if (tests.length === 0) return <Txt muted>{L('Тестов пока нет', "Hozircha testlar yo'q")}</Txt>;
  return (
    <>
      {tests.map((t) => (
        <Card key={t.id}>
          <Txt weight={800}>{t.title}</Txt>
          {t.description ? <Txt muted style={{ fontSize: 13, marginTop: 2 }}>{t.description}</Txt> : null}
          <Txt muted style={{ fontSize: 12, marginTop: 4 }}>
            {t.questionCount + ' ' + L('вопросов', 'savol') + ' · ' + L('проходной', "o'tish") + ' ' + t.passPercent + '%'}
            {t.status !== 'NOT_TAKEN' ? ' · ' + (t.status === 'PASSED' ? L('сдан', "o'tildi") : L('не сдан', "o'tilmadi")) + ' (' + t.bestScore + '%)' : ''}
          </Txt>
          <SecondaryButton title={t.status === 'NOT_TAKEN' ? L('Пройти', 'Boshlash') : L('Пройти снова', 'Qayta topshirish')} onPress={() => open(t.id)} style={{ marginTop: 10 }} />
        </Card>
      ))}
    </>
  );
}

function PhotosSection({ L }: { L: LFn }) {
  const [st, setSt] = useState<VehicleStatus | null>(null);
  const [picked, setPicked] = useState<Record<string, { uri: string; name: string; type: string }>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.get<VehicleStatus>('/courier-program/me/vehicle-check').then(setSt).catch((e) => setError(e instanceof ApiError ? e.message : 'Error'));
  }, []);
  useEffect(load, [load]);

  const label: Record<string, string> = { vehicle: L('Транспорт', 'Transport'), bag: L('Сумка', 'Sumka'), helmet: L('Шлем', 'Kaska') };

  async function pick(key: string) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    let res: ImagePicker.ImagePickerResult;
    if (perm.granted) res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
    else {
      const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!lib.granted) return Alert.alert(L('Нужен доступ к камере или галерее', 'Kamera yoki galereyaga ruxsat kerak'));
      res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    }
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const type = a.mimeType && a.mimeType.startsWith('image/') ? a.mimeType : 'image/jpeg';
    setPicked((p) => ({ ...p, [key]: { uri: a.uri, name: key + (type.includes('png') ? '.png' : '.jpg'), type } }));
  }

  async function send() {
    if (!st) return;
    if (st.required.some((k) => !picked[k])) return setError(L('Сделайте все фото', 'Barcha rasmlarni oling'));
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      for (const k of st.required) form.append(k, picked[k] as any);
      const token = getToken();
      const res = await formFetch(apiBaseUrl() + '/courier-program/me/vehicle-check', {
        method: 'POST',
        body: form,
        headers: { Accept: 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      });
      if (!res.ok) {
        let msg = L('Не удалось отправить', "Yuborib bo'lmadi");
        try {
          const b = await res.json();
          if (b?.message) msg = Array.isArray(b.message) ? b.message.join(', ') : String(b.message);
        } catch {
          // keep default
        }
        throw new Error(msg);
      }
      setPicked({});
      load();
    } catch (e: any) {
      setError(e?.message ?? 'Error');
    } finally {
      setBusy(false);
    }
  }

  if (error && !st) return <Txt style={{ color: '#ff9b9b' }}>{error}</Txt>;
  if (!st) return <Txt muted>...</Txt>;
  if (st.required.length === 0) return <Txt muted>{L('Для вашего транспорта фото не нужны', 'Transportingiz uchun rasm talab qilinmaydi')}</Txt>;

  const status = st.check?.status;
  return (
    <>
      <Card>
        <Txt weight={800}>{L('Фото транспорта на этой неделе', 'Shu haftaning transport rasmlari') + ' (' + st.weekKey + ')'}</Txt>
        <Txt muted style={{ fontSize: 13, marginTop: 4 }}>
          {status === 'APPROVED' ? L('Принято ✅', 'Qabul qilindi ✅') : status === 'PENDING' ? L('Отправлено, ждёт проверки', 'Yuborildi, tekshirilmoqda') : status === 'REJECTED' ? L('Отклонено: ', 'Rad etildi: ') + (st.check?.note ?? '') : L('Ещё не отправлено', 'Hali yuborilmagan')}
        </Txt>
      </Card>
      {status !== 'APPROVED' && status !== 'PENDING' && (
        <>
          {st.required.map((k) => (
            <Card key={k}>
              <Txt weight={700} style={{ marginBottom: 6 }}>{label[k] ?? k}</Txt>
              {picked[k] && <Image source={{ uri: picked[k].uri }} style={{ width: '100%', height: 150, borderRadius: 10, marginBottom: 6 }} resizeMode="cover" />}
              <SecondaryButton title={picked[k] ? L('Переснять', 'Qayta olish') : L('Сфотографировать', 'Suratga olish')} onPress={() => pick(k)} />
            </Card>
          ))}
          {error && <Txt style={{ color: '#ff9b9b', marginBottom: 8 }}>{error}</Txt>}
          <PrimaryButton title={busy ? '...' : L('Отправить', 'Yuborish')} disabled={busy} onPress={send} />
        </>
      )}
    </>
  );
}
