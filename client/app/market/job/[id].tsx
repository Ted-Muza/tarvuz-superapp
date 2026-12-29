import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { ApiError, assetUrl } from '@/go/lib/api';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { font, w } from '@/go/ui/theme';
import { cat, JOB_STATUS, JobDetail, kindName, marketApi, sum } from '@/market';
import { dayHourText, Stars, StatusPill } from '@/market-ui';
import { Body, Button, Card, ErrorText, Label, Screen } from '@/ui';
import WorkerJob from '@/worker-job';

/**
 * One request, for both sides. The client sees the offers and picks one, then the executor's phone; the executor it is
 * assigned to sees the client's phone and address. Refreshed every 8 seconds while it is open or in work.
 */
export default function JobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [job, setJob] = useState<JobDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');
  const load = useCallback(() => marketApi.job(id).then((j) => (setJob(j), setError(null))).catch(fail), [id]);

  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, 8000);
      return () => clearInterval(timer);
    }, [load]),
  );

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const confirm = (title: string, fn: () => Promise<unknown>) =>
    Alert.alert(title, undefined, [
      { text: L('Yo‘q', 'Нет'), style: 'cancel' },
      { text: L('Ha', 'Да'), onPress: () => act(fn) },
    ]);

  if (!job)
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        {error ? <ErrorText>{error}</ErrorText> : <ActivityIndicator color={c.accent} style={{ marginTop: 30 }} />}
      </Screen>
    );

  const isClient = job.role === 'client';
  // the one who does the work sees it in the look of his own section
  if (!isClient) return <WorkerJob job={job} error={error} busy={busy} onDone={() => confirm(L('Ish bajarildimi?', 'Работа выполнена?'), () => marketApi.finishJob(job.id))} onRelease={() => confirm(L('Buyurtmadan voz kechasizmi?', 'Отказаться от заказа?'), () => marketApi.release(job.id).then(() => router.back()))} />;
  const tone = job.status === 'OPEN' ? 'wait' : job.status === 'ASSIGNED' || job.status === 'DONE' ? 'ok' : 'off';
  const contact = isClient ? job.executor : job.client;

  return (
    <Screen>
      <Stack.Screen options={{ title: kindName(job.kind, ru) }} />
      <StatusPill text={JOB_STATUS[job.status][ru ? 1 : 0]} tone={tone} />
      <Card style={{ gap: 6 }}>
        <Label>{cat(job.category, ru)}</Label>
        <Text style={[{ color: c.ink, fontSize: 15.5, lineHeight: 22 }, w(600)]}>{job.description}</Text>
        <Label>{job.toAddress ? `${job.address} → ${job.toAddress}` : job.address}</Label>
        {job.loaders > 0 && <Label>{`${L('Yukchilar', 'Грузчики')}: ${job.loaders}`}</Label>}
        <Label>{job.scheduledAt ? dayHourText(job.scheduledAt, ru) : L('Iloji boricha tezroq', 'Как можно скорее')}</Label>
        {job.price != null && <Text style={{ color: c.accent, fontFamily: font.h800, fontSize: 18 }}>{sum(job.price)}</Text>}
      </Card>
      {job.photos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {job.photos.map((src) => (
            <Image key={src} source={{ uri: assetUrl(src) }} style={{ width: 120, height: 120, borderRadius: 16, backgroundColor: c.surface }} contentFit="cover" />
          ))}
        </ScrollView>
      )}

      {isClient && job.status === 'OPEN' && (
        <>
          <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 15 }}>{job.price != null ? (job.kind === 'YUK' ? L('Haydovchi qidirilmoqda', 'Ищем водителя') : L('Ijrochi qidirilmoqda', 'Ищем исполнителя')) : `${L('Takliflar', 'Предложения')}: ${job.offers.length}`}</Text>
          {job.price == null && job.offers.length === 0 && <Body muted>{L('Hali taklif yo‘q. Ijrochilar javob berishi bilan shu yerda ko‘rinadi.', 'Предложений пока нет. Они появятся здесь, как только исполнители ответят.')}</Body>}
          {job.offers.map((o) => (
            <Card key={o.id} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[{ color: c.ink, fontSize: 15.5 }, w(800)]}>{o.executor?.name ?? '—'}</Text>
                <Text style={{ color: c.accent, fontFamily: font.h800, fontSize: 16 }}>{sum(o.price)}</Text>
              </View>
              <Label>{o.executor?.rating != null ? `★ ${o.executor.rating} · ${o.executor.ratingCount} ${L('baho', 'оценок')}` : L('Yangi ijrochi', 'Новый исполнитель')}</Label>
              {!!o.note && <Body>{o.note}</Body>}
              <Button title={L('Tanlash', 'Выбрать')} onPress={() => act(() => marketApi.choose(job.id, o.id))} busy={busy} style={{ height: 46 }} />
            </Card>
          ))}
        </>
      )}

      {(job.status === 'ASSIGNED' || job.status === 'DONE') && contact && (
        <Card style={{ gap: 6 }}>
          <Label>{isClient ? L('Ijrochi', 'Исполнитель') : L('Mijoz', 'Клиент')}</Label>
          <Text style={[{ color: c.ink, fontSize: 16 }, w(800)]}>{contact.name ?? '—'}</Text>
          {isClient && !!job.executor?.vehicle && <Label>{job.executor.vehicle}</Label>}
          {!!contact.phone && job.status === 'ASSIGNED' && <Button title={`${L('Qo‘ng‘iroq', 'Позвонить')} · ${contact.phone}`} onPress={() => Linking.openURL(`tel:${contact.phone}`)} style={{ height: 48 }} />}
        </Card>
      )}

      {job.status === 'DONE' && isClient && job.rating == null && (
        <Card style={{ gap: 10 }}>
          <Body>{L('Ishni baholang', 'Оцените работу')}</Body>
          <Stars onRate={(n) => act(() => marketApi.rateJob(job.id, n))} />
        </Card>
      )}
      {job.status === 'DONE' && job.rating != null && <Body muted>{`${L('Bahoyingiz', 'Ваша оценка')}: ${job.rating}★`}</Body>}

      <ErrorText>{error}</ErrorText>
      {job.status === 'ASSIGNED' && <Button title={L('Ish bajarildi', 'Работа выполнена')} onPress={() => confirm(L('Ish bajarildimi?', 'Работа выполнена?'), () => marketApi.finishJob(job.id))} busy={busy} />}
      {isClient && (job.status === 'OPEN' || job.status === 'ASSIGNED') && <Button title={L('Bekor qilish', 'Отменить')} kind="danger" onPress={() => confirm(L('Buyurtma bekor qilinsinmi?', 'Отменить заявку?'), () => marketApi.cancelJob(job.id))} />}
      {!isClient && job.status === 'ASSIGNED' && <Button title={L('Rad etish (boshqalarga qaytarish)', 'Отказаться (вернуть другим)')} kind="ghost" onPress={() => confirm(L('Buyurtmadan voz kechasizmi?', 'Отказаться от заказа?'), () => marketApi.release(job.id).then(() => router.back()))} />}
    </Screen>
  );
}
