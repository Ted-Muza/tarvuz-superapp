import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { api, ApiError } from '@/kuryer/api';
import { Page } from '@/kuryer/pro-parts';
import { money } from '@/kuryer/steps';
import { useL } from '@/l';
import { Row, WeekBars } from '@/pro-kit';
import { B5, B6, B7, BG, Box, G, H, INK, LINE, MUTE, RED, Small } from '@/pro-look';

type Summary = {
  today: number;
  thisWeek: number;
  thisMonth: number;
  deliveriesCount: number;
  last7Days: { date: string; total: number }[];
  recent: { id: string; bonus: string; penalty: string; total: string; createdAt: string; delivery: { order: { branch: { name: string } } } | null }[];
};
type Balance = { balance: number; blockBelow: number; blocked: boolean; entries: { id: string; amount: string; kind: string; createdAt: string }[] };

/** The courier's money: what he has made today, by days, this month; his balance with the service, and what changed it. */
export default function Earnings() {
  const L = useL();
  const { locale, t } = useLocale();
  const ru = locale === 'ru';
  const SUM = t('common.sum');
  const [sum, setSum] = useState<Summary | null>(null);
  const [balance, setBalance] = useState<Balance | null>(null);
  const [period, setPeriod] = useState<'today' | 'thisWeek' | 'thisMonth'>('today');
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      api
        .get<Summary>('/couriers/me/earnings')
        .then((x) => {
          setSum(x);
          setError(null);
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : L('Internetni tekshiring', 'Проверьте интернет')));
      api.get<Balance>('/couriers/me/balance').then(setBalance).catch(() => undefined);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [locale]),
  );

  const when = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const head = (text: string) => <Text style={{ color: MUTE, fontFamily: B7, fontSize: 12, letterSpacing: 0.4, marginTop: 4 }}>{text}</Text>;
  const line = (key: string, i: number, title: string, sub: string, amount: number) => (
    <View key={key} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: LINE }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: INK, fontFamily: B6, fontSize: 15 }}>{title}</Text>
        <Small>{sub}</Small>
      </View>
      <Text style={{ color: amount < 0 ? RED : G, fontFamily: B7, fontSize: 16 }}>{`${amount > 0 ? '+' : ''}${money(amount)}`}</Text>
    </View>
  );

  return (
    <Page title={L('Daromadim', 'Мой заработок')}>
      <View style={{ gap: 12 }}>
        {error && !sum ? <Text style={{ color: RED, fontFamily: B6, fontSize: 15 }}>{error}</Text> : null}
        {!sum && !error ? <ActivityIndicator color={G} style={{ marginTop: 40 }} /> : null}
        {sum && (
          <Box style={{ gap: 12, borderRadius: 20 }}>
            <View>
              <View style={{ flexDirection: 'row', backgroundColor: BG, borderRadius: 14, padding: 4, marginBottom: 10 }}>
                {([['today', L('Bugun', 'Сегодня')], ['thisWeek', L('Hafta', 'Неделя')], ['thisMonth', L('Oy', 'Месяц')]] as const).map(([k, name]) => (
                  <Pressable key={k} onPress={() => setPeriod(k)} accessibilityRole="tab" accessibilityState={{ selected: period === k }} style={{ flex: 1, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: period === k ? G : 'transparent' }}>
                    <Text style={{ color: period === k ? '#fff' : INK, fontFamily: B7, fontSize: 14.5 }}>{name}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text style={{ color: G, fontFamily: H, fontSize: 36 }}>{money(sum[period])}</Text>
                <Text style={{ color: G, fontFamily: B7, fontSize: 17 }}>{SUM}</Text>
              </View>
            </View>
            <WeekBars days={sum.last7Days} ru={ru} unit={SUM} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: LINE, paddingTop: 12 }}>
              <Text style={{ color: MUTE, fontFamily: B6, fontSize: 15 }}>{L('Hammasi bo‘lib yetkazildi', 'Доставок за всё время')}</Text>
              <Text style={{ color: INK, fontFamily: B7, fontSize: 17 }}>{sum.deliveriesCount}</Text>
            </View>
          </Box>
        )}
        {balance && (
          <Box style={{ gap: 4, borderRadius: 20, borderWidth: balance.blocked ? 2 : 0, borderColor: RED }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <Text style={{ color: INK, fontFamily: B7, fontSize: 16 }}>{L('Balans', 'Баланс')}</Text>
              <Text style={{ color: balance.balance < 0 ? RED : INK, fontFamily: B7, fontSize: 20 }}>{`${money(balance.balance)} ${SUM}`}</Text>
            </View>
            <Text style={{ color: balance.blocked ? RED : MUTE, fontFamily: balance.blocked ? B7 : B5, fontSize: 13.5 }}>{balance.blocked ? t('balance.blocked').replace('{limit}', money(balance.blockBelow)) : t('balance.hint')}</Text>
          </Box>
        )}
        <Box style={{ paddingVertical: 4, borderRadius: 20 }}>
          <Row first icon="clock" title={L('Buyurtmalar tarixi', 'История заказов')} onPress={() => router.push('/pro/courier/history')} />
          <Row icon="star" title={L('Hisobot, reyting, testlar', 'Отчёт, рейтинг, тесты')} onPress={() => router.push('/pro/courier/work')} />
        </Box>
        {!!sum?.recent.length && head(L('OXIRGI HISOBLASHLAR', 'ПОСЛЕДНИЕ НАЧИСЛЕНИЯ'))}
        {!!sum?.recent.length && (
          <Box style={{ paddingVertical: 4, borderRadius: 20 }}>
            {sum.recent.map((e, i) =>
              line(
                e.id,
                i,
                e.delivery?.order.branch.name ?? L('Hisoblash', 'Начисление'),
                [when(e.createdAt), Number(e.bonus) > 0 ? `${t('earnings.bonus')} +${money(e.bonus)}` : null, Number(e.penalty) > 0 ? `${t('earnings.penalty')} −${money(e.penalty)}` : null].filter(Boolean).join(' · '),
                Number(e.total),
              ),
            )}
          </Box>
        )}
        {!!balance?.entries.length && head(L('BALANS AMALLARI', 'ОПЕРАЦИИ ПО БАЛАНСУ'))}
        {!!balance?.entries.length && <Box style={{ paddingVertical: 4, borderRadius: 20 }}>{balance.entries.map((e, i) => line(e.id, i, t(`balance.kind.${e.kind}` as TranslationKey), when(e.createdAt), Number(e.amount)))}</Box>}
      </View>
    </Page>
  );
}
