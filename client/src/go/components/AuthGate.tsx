import { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/go/lib/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { SecondaryButton, Txt } from '@/go/ui/kit';
import OtpLogin from './OtpLogin';
import NameStep from './NameStep';

/** components/AuthGate.tsx — browsing is open to guests; the cart, orders and profile ask for the SMS sign-in. */
export default function AuthGate({ children, allowGuest = false }: { children: ReactNode; allowGuest?: boolean }) {
  const { client, loading, error, retry } = useAuth();
  const { t } = useLocale();
  const { c } = useTheme();

  if (allowGuest) return <>{children}</>;
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
        <ActivityIndicator color={c.accent} />
      </View>
    );
  }
  if (error) {
    return (
      <View style={{ flex: 1, padding: 16, justifyContent: 'center', backgroundColor: c.bg }}>
        <Txt style={{ marginBottom: 12 }}>
          {t('auth.failed')}: {error}
        </Txt>
        <SecondaryButton title={t('auth.retry')} onPress={retry} style={{ alignSelf: 'flex-start' }} />
      </View>
    );
  }
  if (!client) return <OtpLogin />;
  // sign-up is finished only with a name: a client without one gives it once (the app and the website, not Telegram)
  if (!client.firstName?.trim()) return <NameStep />;
  return <>{children}</>;
}
