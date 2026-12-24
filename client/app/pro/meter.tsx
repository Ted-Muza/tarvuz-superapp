import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { useTheme } from '@/go/lib/theme-context';
import { font, w } from '@/go/ui/theme';
import { useL } from '@/l';
import { BOKA, calculate, Fix, measure, MeterResult, Receipt } from '@/taxi-meter/core';
import { isMeterRunning, MeterMeta, readFixes, readMeta, startMeter, stopMeter, stopSeconds, toggleStop } from '@/taxi-meter/task';
import { Body, Button, Card, ErrorText, Field, Label, Screen } from '@/ui';

const money = (n: number) => `${Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ')} so‘m`;
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

type View_ = { meter: MeterResult; receipt: Receipt; fixes: number; last?: Fix; seconds: number; stopS: number };

/**
 * Trial taximeter: the driver starts it together with TMDriver, drives the order, stops it and types in the sum
 * TMDriver showed. The screen shows the difference and lets him send the result. No order and no server here yet.
 */
export default function Meter() {
  const { c } = useTheme();
  const L = useL();
  const [running, setRunning] = useState(false);
  const [view, setView] = useState<View_ | null>(null);
  const [meta, setMeta] = useState<MeterMeta | null>(null);
  const [tmSum, setTmSum] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [night, setNight] = useState(false);

  const refresh = useCallback(async () => {
    const [on, fixes, m] = await Promise.all([isMeterRunning(), readFixes(), readMeta()]);
    setRunning(on);
    setMeta(m);
    if (!m) return setView(null);
    const meter = measure(fixes, { idleSpeedKmh: BOKA.idleSpeedKmh ?? 5 });
    const stopS = stopSeconds(m);
    const receipt = calculate(
      BOKA,
      { segments: meter.segments, idleMin: meter.idleS / 60, stopMin: stopS / 60 },
      night ? [{ name: 'tungi', amount: 1000 }] : [],
    );
    const end = m.stoppedAt ?? Date.now();
    setView({ meter, receipt, fixes: fixes.length, last: fixes[fixes.length - 1], seconds: Math.max(0, (end - m.startedAt) / 1000), stopS });
  }, [night]);

  useFocusEffect(
    useCallback(() => {
      refresh();
      const timer = setInterval(refresh, 2000);
      return () => clearInterval(timer);
    }, [refresh]),
  );

  const start = async () => {
    setBusy(true);
    setError(null);
    setTmSum('');
    try {
      await startMeter('Tarvuz Pro', L('Taksometr ishlayapti', 'Таксометр работает'));
    } catch (e) {
      setError(
        e instanceof Error && e.message === 'permission'
          ? L('Joylashuvga ruxsat bering: Sozlamalar → Ilovalar → Tarvuz Pro → Ruxsatlar.', 'Разрешите доступ к геолокации: Настройки → Приложения → Tarvuz Pro → Разрешения.')
          : `${L('Taksometr ishga tushmadi', 'Таксометр не запустился')}: ${e instanceof Error ? e.message : String(e)}`,
      );
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      await stopMeter();
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const tm = Number(tmSum.replace(/\D/g, ''));
  const diff = view && tm > 0 ? ((view.receipt.total - tm) / tm) * 100 : null;
  const finished = !!meta?.stoppedAt && !running;

  const share = () => {
    if (!view) return;
    const k = Platform.constants as { Brand?: string; Model?: string; Release?: string };
    const lines = [
      'Tarvuz Pro taksometr (sinov)',
      `Telefon: ${k.Brand ?? ''} ${k.Model ?? ''}, Android ${k.Release ?? Platform.Version}`,
      `Tarvuz: ${view.receipt.total} · ${view.meter.totalKm.toFixed(2)} km · ${clock(view.seconds)}`,
      `TMDriver: ${tm || '—'}${diff == null ? '' : ` · farq ${diff.toFixed(1)}%`}`,
      `GPS nuqtalar: ${view.fixes} · noaniq ${view.meter.droppedAccuracy} · sakrash ${view.meter.droppedJump} · uzilish ${view.meter.gaps} (${view.meter.gapKm.toFixed(2)} km)`,
      `Turish: ${clock(view.meter.idleS)} · to‘xtash: ${clock(view.stopS)}${night ? ' · tungi +1000' : ''}`,
    ];
    Share.share({ message: lines.join('\n') }).catch(() => undefined);
  };

  const cell = (label: string, value: string) => (
    <View style={{ flex: 1, backgroundColor: c.bg, borderRadius: 14, padding: 12, gap: 2 }}>
      <Label>{label}</Label>
      <Text style={[{ color: c.ink, fontSize: 18 }, w(800)]}>{value}</Text>
    </View>
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: L('Taksometr (sinov)', 'Таксометр (проверка)') }} />
      <Body muted>
        {L(
          'TMDriver bilan birga ishga tushiring: buyurtma boshida «Boshlash», oxirida «Tugatish». Keyin TMDriver summasini yozing.',
          'Запускайте вместе с TMDriver: «Начать» в начале заказа, «Завершить» в конце. Остановку отмечайте здесь тогда же, когда в TMDriver. Потом впишите сумму из TMDriver.',
        )}
      </Body>
      <ErrorText>{error}</ErrorText>

      <Card style={{ backgroundColor: c.crust, alignItems: 'center', gap: 4, paddingVertical: 22 }}>
        <Text style={[{ color: '#fff', fontSize: 13, opacity: 0.85 }, w(600)]}>{`${BOKA.name} · ${running ? L('yo‘lda', 'в пути') : finished ? L('tugadi', 'завершено') : L('kutmoqda', 'ожидание')}`}</Text>
        <Text style={{ color: '#fff', fontFamily: font.h800, fontSize: 44 }}>{money(view?.receipt.total ?? BOKA.city.minCost)}</Text>
      </Card>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {cell(L('Masofa', 'Расстояние'), `${(view?.meter.totalKm ?? 0).toFixed(2)} km`)}
        {cell(L('Vaqt', 'Время'), clock(view?.seconds ?? 0))}
        {cell(L('To‘xtash', 'Остановки'), clock(view?.stopS ?? 0))}
      </View>

      <Card style={{ gap: 6 }}>
        <Label>{`GPS: ${view?.last ? `±${Math.round(view.last.accuracyM ?? 0)} m` : '—'} · ${L('nuqtalar', 'точек')} ${view?.fixes ?? 0}`}</Label>
        <Label>{`${L('Tashlandi', 'Отброшено')}: ${L('noaniq', 'неточных')} ${view?.meter.droppedAccuracy ?? 0}, ${L('sakrash', 'скачков')} ${view?.meter.droppedJump ?? 0} · ${L('uzilish', 'разрывов')} ${view?.meter.gaps ?? 0}`}</Label>
        {view?.meter.mockDetected && <ErrorText>{L('Soxta GPS aniqlandi', 'Обнаружена подмена GPS')}</ErrorText>}
      </Card>

      <Button
        title={night ? L('Tungi qo‘shimcha +1000: yoqilgan', 'Ночная надбавка +1000: включена') : L('Tungi qo‘shimcha +1000: o‘chiq', 'Ночная надбавка +1000: выключена')}
        kind="ghost"
        onPress={() => setNight((v) => !v)}
      />
      {running && (
        <Button
          title={meta?.stopSince ? L('To‘xtash davom etmoqda (yursangiz o‘zi tugaydi)', 'Идёт остановка (закончится сама, когда поедете)') : L('To‘xtash (mijoz kutishni so‘radi)', 'Остановка (клиент попросил подождать)')}
          kind="ghost"
          onPress={() => toggleStop().then(refresh)}
        />
      )}
      {running ? (
        <Button title={L('Tugatish', 'Завершить')} kind="danger" busy={busy} onPress={stop} />
      ) : (
        <Button title={finished ? L('Yangi safar', 'Новая поездка') : L('Boshlash', 'Начать')} busy={busy} onPress={start} />
      )}

      {finished && view && (
        <Card style={{ gap: 10 }}>
          <Label>{L('TMDriver ko‘rsatgan summa', 'Сумма в TMDriver')}</Label>
          <Field value={tmSum} onChangeText={setTmSum} keyboardType="number-pad" placeholder="14000" />
          {diff != null && (
            <Text style={[{ color: Math.abs(diff) <= 2 ? c.accent : c.hotInk, fontSize: 16 }, w(800)]}>
              {`${L('Farq', 'Разница')}: ${diff > 0 ? '+' : ''}${diff.toFixed(1)}%`}
            </Text>
          )}
          <Button title={L('Natijani yuborish', 'Отправить результат')} kind="ghost" onPress={share} />
        </Card>
      )}
    </Screen>
  );
}
