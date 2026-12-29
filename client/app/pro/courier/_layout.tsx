import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, router, Stack } from 'expo-router';
import { IS_PRO } from '@/config';
import { StatusBar } from 'expo-status-bar';
import { useLocale } from '@/go/lib/i18n';
import { PaletteOverride, useTheme } from '@/go/lib/theme-context';
import { SecondaryButton, Txt } from '@/go/ui/kit';
import { AuthProvider, useAuth } from '@/kuryer/auth-context';
import CourierLogin from '@/kuryer/components/CourierLogin';
import { courierPalette } from '@/kuryer/palette';
import { mayDeliver } from '@/both';
import { Empty } from '@/pro-kit';
import { driverToken } from '@/taxiDriver';
import { registerPush } from '@/kuryer/push';

function Shell() {
  const { c } = useTheme();
  const { t, locale } = useLocale();
  const { courier, loading, error, retry } = useAuth();

  useEffect(() => {
    if (courier) registerPush().catch(() => {});
  }, [courier]);

  // a taxi driver works here only with the administrator's permission: asked at the door, whichever way he came
  const [may, setMay] = useState<'yes' | 'no' | 'unknown' | null>(null);
  const [tries, setTries] = useState(0);
  const signedIn = !!courier;
  useEffect(() => {
    if (!signedIn) return setMay(null);
    let gone = false;
    setMay(null);
    mayDeliver().then((x) => !gone && setMay(x));
    return () => {
      gone = true;
    };
  }, [signedIn, tries]);
  // the delivery server is silent: a person who also drives a taxi is not locked in here
  const [driver, setDriver] = useState(false);
  useEffect(() => {
    driverToken().then((x) => setDriver(!!x)).catch(() => undefined);
  }, []);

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
        {driver && <SecondaryButton title={locale === 'uz' ? 'Taksiga o‘tish' : 'Перейти в такси'} onPress={() => router.replace('/pro/taxi')} style={{ alignSelf: 'flex-start', marginTop: 10 }} />}
      </View>
    );
  // in Tarvuz Pro a driver and a courier sign in on one screen (app/pro/enter.tsx)
  else if (!courier) body = IS_PRO ? <Redirect href="/pro/enter" /> : <CourierLogin />;
  else if (may === null)
    body = (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={c.accent} size="large" />
      </View>
    );
  else if (may !== 'yes')
    body = (
      <Empty
        icon="lock"
        title={may === 'no' ? (locale === 'uz' ? 'Yetkazib berish yopiq' : 'Доставка вам не открыта') : locale === 'uz' ? 'Taksi serveri javob bermadi' : 'Сервер такси не ответил'}
        text={may === 'no' ? (locale === 'uz' ? 'Ruxsatni administrator beradi. Dispetcherga murojaat qiling: 1057.' : 'Доступ даёт администратор. Обратитесь к диспетчеру: 1057.') : locale === 'uz' ? 'Yetkazib berishga ruxsatingizni tekshirib bo‘lmadi.' : 'Не удалось проверить ваш доступ к доставке.'}
        button={may === 'no' ? (locale === 'uz' ? 'Taksiga o‘tish' : 'Перейти в такси') : t('auth.retry')}
        onPress={() => (may === 'no' ? router.replace('/pro/taxi') : setTries((n) => n + 1))}
      />
    );
  else body = <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }} />;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style="dark" />
      {body}
    </View>
  );
}

/**
 * The Tarvuz Go courier's section of Tarvuz Pro, made like the taxi driver's: one working screen (index.tsx) that leads the
 * courier through the order step by step, and beside it the screens he only reads (deliveries, earnings, history, his work,
 * profile). The courier signs in separately, with the login and password the dispatcher gave.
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
