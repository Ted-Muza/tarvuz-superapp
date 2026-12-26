import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useLocale } from '@/go/lib/i18n';
import { PaletteOverride, useTheme } from '@/go/lib/theme-context';
import { SecondaryButton, Txt } from '@/go/ui/kit';
import { AuthProvider, useAuth } from '@/kuryer/auth-context';
import CourierLogin from '@/kuryer/components/CourierLogin';
import { courierPalette } from '@/kuryer/palette';
import { registerPush } from '@/kuryer/push';

function Shell() {
  const { c } = useTheme();
  const { t } = useLocale();
  const { courier, loading, error, retry } = useAuth();

  useEffect(() => {
    if (courier) registerPush().catch(() => {});
  }, [courier]);

  let body;
  if (loading)
    body = (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={c.accent} size="large" />
      </View>
    );
  else if (error)
    body = (
      <View style={{ flex: 1, padding: 16, justifyContent: 'center' }}>
        <Txt style={{ marginBottom: 12 }}>
          {t('auth.failed')}: {error}
        </Txt>
        <SecondaryButton title={t('auth.retry')} onPress={retry} style={{ alignSelf: 'flex-start' }} />
      </View>
    );
  else if (!courier) body = <CourierLogin />;
  else body = <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }} />;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style="light" />
      {body}
    </View>
  );
}

/**
 * The Tarvuz Go courier's section of Tarvuz Pro: the same screens as the separate Tarvuz Kuryer app (shift, offers, deliveries,
 * earnings, profile), with the courier's own sign-in (the login and password the dispatcher gave) and its own dark-green look.
 */
export default function CourierLayout() {
  return (
    <PaletteOverride palette={courierPalette}>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </PaletteOverride>
  );
}
