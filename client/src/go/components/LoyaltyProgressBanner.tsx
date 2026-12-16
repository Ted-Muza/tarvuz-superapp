import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api } from '@/go/lib/api';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Card, Txt } from '@/go/ui/kit';

interface LoyaltyProgress {
  completedOrders: number;
  interval: number;
  ordersUntilReward: number;
}

/** components/LoyaltyProgressBanner.tsx — "N of M orders to the reward". */
export default function LoyaltyProgressBanner({ partnerId }: { partnerId: string }) {
  const { t } = useLocale();
  const { c } = useTheme();
  const [progress, setProgress] = useState<LoyaltyProgress | null>(null);
  useEffect(() => {
    api
      .get<LoyaltyProgress | null>(`/promo-codes/loyalty-progress?partnerId=${partnerId}`)
      .then(setProgress)
      .catch(() => setProgress(null));
  }, [partnerId]);
  if (!progress) return null;
  const doneInCycle = progress.interval - progress.ordersUntilReward;
  return (
    <Card style={{ backgroundColor: c.accentSoft, marginTop: 14 }}>
      <Txt weight={700} style={{ marginBottom: 6 }}>
        {progress.ordersUntilReward === 0
          ? t('loyalty.readyNow')
          : t('loyalty.progress').replace('{done}', String(doneInCycle)).replace('{total}', String(progress.interval))}
      </Txt>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {Array.from({ length: progress.interval }).map((_, i) => (
          <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < doneInCycle ? c.accent : c.border }} />
        ))}
      </View>
    </Card>
  );
}
