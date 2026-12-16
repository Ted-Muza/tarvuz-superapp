import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { H, Press, Txt } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';

/** .coming-soon-card — what a "Tez kunda" partner shows instead of its menu. */
export function ComingSoonNotice() {
  const { t } = useLocale();
  const { c } = useTheme();
  return (
    <View style={{ marginTop: 18, paddingVertical: 26, paddingHorizontal: 20, borderRadius: 22, backgroundColor: c.okBg, alignItems: 'center', gap: 10 }}>
      <Text style={{ fontSize: 40, lineHeight: 46 }}>🍉</Text>
      <H style={{ fontSize: 20, textAlign: 'center' }}>{t('comingSoon.title')}</H>
      <Txt weight={600} muted style={{ fontSize: 14, textAlign: 'center' }}>{t('comingSoon.text')}</Txt>
      <Press onPress={() => router.navigate('/delivery')} style={{ marginTop: 6, paddingVertical: 11, paddingHorizontal: 20, borderRadius: 14, backgroundColor: c.ink }}>
        <Text style={[{ color: c.card, fontSize: 14 }, w(800)]}>{t('comingSoon.back')}</Text>
      </Press>
    </View>
  );
}
