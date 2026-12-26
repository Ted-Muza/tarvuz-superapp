import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { CourierBalanceCard } from '@/kuryer/components/CourierBits';
import CourierShell, { ShellPage } from '@/kuryer/components/CourierShell';
import { api, ApiError } from '@/kuryer/api';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Card, H, Press, Row, Txt } from '@/go/ui/kit';

interface EarningEntry {
  id: string;
  baseRate: string;
  bonus: string;
  penalty: string;
  total: string;
  createdAt: string;
  delivery: { order: { branch: { name: string } } } | null;
}
interface EarningsSummary {
  today: number;
  thisWeek: number;
  thisMonth: number;
  deliveriesCount: number;
  last7Days: { date: string; total: number }[];
  recent: EarningEntry[];
}

/** app/courier/earnings/page.tsx — balance, today / week / month, the week's bars and the latest payouts. */
export default function EarningsScreen() {
  const { t, locale } = useLocale();
  const { c } = useTheme();
  const [summary, setSummary] = useState<EarningsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setKey((k) => k + 1);
      api
        .get<EarningsSummary>('/couriers/me/earnings')
        .then(setSummary)
        .catch((e) => setError(e instanceof ApiError ? e.message : t('earnings.loadError')));
    }, [t]),
  );

  const max = summary ? Math.max(...summary.last7Days.map((d) => d.total), 1) : 1;

  return (
    <CourierShell>
      <ShellPage>
        {error && !summary ? (
          <Txt>{error}</Txt>
        ) : !summary ? (
          <Txt muted style={{ fontSize: 13 }}>{t('auth.loading')}</Txt>
        ) : (
          <>
            <H style={{ fontSize: 22, letterSpacing: -0.44, marginTop: 4, marginBottom: 16 }}>{t('earnings.title')}</H>
            <CourierBalanceCard withHistory refreshKey={key} />
<Press onPress={() => router.push('/pro/courier/history')} style={{ padding: 14, borderRadius: 14, marginBottom: 12, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, alignItems: 'center' }}>
  <Txt weight={800}>📜 {locale === 'uz' ? 'Buyurtmalar tarixi' : 'История заказов'}</Txt>
</Press>
<Press onPress={() => router.push('/pro/courier/work')} style={{ padding: 14, borderRadius: 14, marginBottom: 12, backgroundColor: c.crust, alignItems: 'center' }}>
<Txt weight={800} style={{ color: '#fff' }}>{locale === 'uz' ? 'Mening ishim: hisobot, reyting, testlar, rasmlar' : 'Моя работа: отчёт, рейтинг, тесты, фото'}</Txt>
</Press>
            <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {[
                [t('earnings.today'), summary.today],
                [t('earnings.thisWeek'), summary.thisWeek],
                [t('earnings.thisMonth'), summary.thisMonth],
              ].map(([label, value]) => (
                <View key={String(label)} style={{ alignItems: 'center' }}>
                  <Txt muted style={{ fontSize: 12 }}>{label}</Txt>
                  <Txt weight={700} style={{ fontSize: 18 }}>{value}</Txt>
                </View>
              ))}
            </Card>
            <Txt muted style={{ textAlign: 'center', marginTop: -4, marginBottom: 12, fontSize: 13 }}>
              {summary.deliveriesCount} {t('earnings.deliveries')}
            </Txt>

            <Card>
              <H style={{ fontSize: 16, marginBottom: 12 }}>{t('earnings.weekChart')}</H>
              {summary.last7Days.every((d) => d.total === 0) ? (
                <Txt muted style={{ textAlign: 'center', fontSize: 13 }}>{t('earnings.weekChartEmpty')}</Txt>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 120 }}>
                  {summary.last7Days.map((d) => (
                    <View key={d.date} style={{ flex: 1, alignItems: 'center' }}>
                      <View style={{ width: '100%', maxWidth: 30, height: Math.max((d.total / max) * 90, d.total > 0 ? 3 : 0), backgroundColor: c.crust, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                      <Txt muted style={{ fontSize: 12, marginTop: 4 }}>{d.date.slice(5)}</Txt>
                    </View>
                  ))}
                </View>
              )}
            </Card>

            <H style={{ fontSize: 16, marginTop: 6, marginBottom: 12 }}>{t('earnings.recent')}</H>
            {summary.recent.length === 0 && <Txt muted style={{ fontSize: 13 }}>{t('earnings.empty')}</Txt>}
            {summary.recent.map((entry) => (
              <Card key={entry.id}>
                <Row>
                  <Txt style={{ flexShrink: 1 }}>{entry.delivery?.order.branch.name ?? '—'}</Txt>
                  <Txt weight={700}>
                    {entry.total} {t('common.sum')}
                  </Txt>
                </Row>
                <Txt muted style={{ fontSize: 12, marginTop: 4 }}>{new Date(entry.createdAt).toLocaleString(locale === 'uz' ? 'uz-UZ' : 'ru-RU')}</Txt>
                {(Number(entry.bonus) > 0 || Number(entry.penalty) > 0) && (
                  <Txt muted style={{ fontSize: 12, marginTop: 4 }}>
                    {t('earnings.base')}: {entry.baseRate}
                    {Number(entry.bonus) > 0 && ` · ${t('earnings.bonus')}: +${entry.bonus}`}
                    {Number(entry.penalty) > 0 && ` · ${t('earnings.penalty')}: -${entry.penalty}`}
                  </Txt>
                )}
              </Card>
            ))}
          </>
        )}
      </ShellPage>
    </CourierShell>
  );
}
