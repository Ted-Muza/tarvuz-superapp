import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Linking, Text, View } from 'react-native';
import { storage } from '@/go/web/storage';
import { api } from '@/kuryer/api';
import { usePolling } from '@/go/lib/use-polling';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Card, PrimaryButton, Row, SecondaryButton, Txt } from '@/go/ui/kit';
import { SoftCard } from '@/go/ui/Sheet';

interface BalanceEntry {
  id: string;
  amount: string;
  kind: 'TOPUP' | 'DELIVERY_CUT' | 'SERVICE_FEE' | 'ADJUSTMENT' | 'CASHOUT';
  note: string | null;
  createdAt: string;
}
interface Overview {
  balance: number;
  blockBelow: number;
  blocked: boolean;
  entries: BalanceEntry[];
}

/** components/CourierBalanceCard.tsx — the courier's balance with the company, and its history on the earnings tab. */
export function CourierBalanceCard({ withHistory = false, refreshKey }: { withHistory?: boolean; refreshKey?: number }) {
  const { t, locale } = useLocale();
  const { c } = useTheme();
  const [data, setData] = useState<Overview | null>(null);
  const load = useCallback(() => {
    api.get<Overview>('/couriers/me/balance').then(setData).catch(() => undefined);
  }, []);
  // the home tab stays mounted: ask again whenever the screen comes to the front, the app is reopened, and every 30 s
  useFocusEffect(load);
  usePolling(load, 30000);
  useEffect(() => {
    api.get<Overview>('/couriers/me/balance').then(setData).catch(() => setData(null));
  }, [refreshKey]);
  if (!data) return null;
  return (
    <Card style={data.blocked ? { borderWidth: 1, borderColor: '#e8194b' } : undefined}>
      <Row style={{ alignItems: 'baseline' }}>
        <Txt weight={700} muted style={{ fontSize: 13 }}>{t('balance.title')}</Txt>
        <Txt weight={800} style={{ fontSize: 20, color: data.balance < 0 ? '#e8194b' : c.ink }}>
          {data.balance.toLocaleString('ru-RU')} {t('common.sum')}
        </Txt>
      </Row>
      {data.blocked ? (
        <Txt weight={700} style={{ marginTop: 8, fontSize: 13, color: '#e8194b' }}>
          {t('balance.blocked').replace('{limit}', data.blockBelow.toLocaleString('ru-RU'))}
        </Txt>
      ) : (
        <Txt muted style={{ marginTop: 8, fontSize: 12 }}>{t('balance.hint')}</Txt>
      )}
      {withHistory && data.entries.length > 0 && (
        <View style={{ marginTop: 10 }}>
          {data.entries.map((e) => (
            <Row key={e.id} style={{ paddingVertical: 4 }}>
              <Txt style={{ fontSize: 13, flexShrink: 1 }}>
                {t(`balance.kind.${e.kind}` as TranslationKey)}
                <Text style={{ color: c.muted }}>
                  {' '}
                  · {new Date(e.createdAt).toLocaleString(locale === 'uz' ? 'uz-UZ' : 'ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </Text>
              </Txt>
              <Txt weight={800} style={{ fontSize: 13, color: Number(e.amount) < 0 ? '#e8194b' : '#1fa94c' }}>
                {Number(e.amount) > 0 ? '+' : ''}
                {Number(e.amount).toLocaleString('ru-RU')}
              </Txt>
            </Row>
          ))}
        </View>
      )}
    </Card>
  );
}

const POWER_KEY = 'courier_power_tips_ok';

/** components/CourierPowerTips.tsx — once: let the app run in the background (battery saving kills the location service). */
export function CourierPowerTips() {
  const { t } = useLocale();
  const { c } = useTheme();
  const [show, setShow] = useState(() => storage.getItem(POWER_KEY) !== '1');
  if (!show) return null;
  return (
    <SoftCard style={{ backgroundColor: c.warnBg, marginTop: 0, marginBottom: 12, gap: 8 }}>
      <Txt weight={800} style={{ color: c.warnInk }}>🔋 {t('courierPower.title')}</Txt>
      <Txt style={{ fontSize: 13, color: c.warnInk }}>{t('courierPower.body')}</Txt>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <PrimaryButton title={t('courierPower.open')} onPress={() => Linking.openSettings()} style={{ width: 'auto', flex: 1 }} />
        <SecondaryButton
          title={t('courierPower.done')}
          onPress={() => {
            storage.setItem(POWER_KEY, '1');
            setShow(false);
          }}
          style={{ justifyContent: 'center' }}
        />
      </View>
    </SoftCard>
  );
}
