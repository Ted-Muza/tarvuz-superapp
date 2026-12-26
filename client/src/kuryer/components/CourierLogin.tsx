import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Image, KeyboardAvoidingView, Linking, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError } from '@/kuryer/api';
import { CourierProfile, useAuth } from '@/kuryer/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Card, H, PrimaryButton, Press, Txt } from '@/go/ui/kit';
import BackToPro from './BackToPro';
import CourierApply from './CourierApply';
import { w } from '@/go/ui/theme';

/** components/CourierLogin.tsx — "Log in with Telegram" or the login + password the admin gave. */
export default function CourierLogin() {
  const { completeCourierLogin } = useAuth();
  const { t } = useLocale();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tgToken, setTgToken] = useState<string | null>(null);
  const [tgBusy, setTgBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = () => {
    if (pollTimer.current) clearInterval(pollTimer.current);
    pollTimer.current = null;
  };
  useEffect(() => stopPolling, []);

  const check = useCallback(
    async (token: string) => {
      try {
        const res = await api.get<{ status: 'pending' | 'expired' | 'ok'; accessToken?: string; courier?: CourierProfile }>(`/auth/courier/telegram-login/${token}`);
        if (res.status === 'ok' && res.accessToken && res.courier) {
          stopPolling();
          completeCourierLogin({ accessToken: res.accessToken, courier: res.courier });
        } else if (res.status === 'expired') {
          stopPolling();
          setTgToken(null);
          setError(t('courierLogin.expired'));
        }
      } catch {
        // keep waiting
      }
    },
    [completeCourierLogin, t],
  );

  // back from Telegram: check at once
  useEffect(() => {
    if (!tgToken) return;
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check(tgToken));
    return () => sub.remove();
  }, [tgToken, check]);

  async function loginWithTelegram() {
    setTgBusy(true);
    setError(null);
    try {
      const { token, botUrl } = await api.post<{ token: string; botUrl: string }>('/auth/courier/telegram-login');
      setTgToken(token);
      stopPolling();
      pollTimer.current = setInterval(() => check(token), 2000);
      Linking.openURL(botUrl).catch(() => {});
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('courierLogin.telegramError'));
    } finally {
      setTgBusy(false);
    }
  }

  async function loginWithPassword() {
    setSubmitting(true);
    setError(null);
    try {
      const value = login.trim();
      const digits = value.replace(/\D/g, '');
      const normalized = value.includes('@') ? value.toLowerCase() : digits.length === 9 ? `+998${digits}` : value;
      const result = await api.post<{ accessToken: string; courier: CourierProfile }>('/auth/courier/login', { login: normalized, password });
      completeCourierLogin(result);
    } catch (e) {
      setError(e instanceof ApiError && e.status !== 401 ? e.message : t('courierLogin.failed'));
    } finally {
      setSubmitting(false);
    }
  }

  const input = [{ width: '100%' as const, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: c.border, color: c.ink, backgroundColor: c.bg, fontSize: 15, marginBottom: 10 }, w(600)];

  if (applying) return <CourierApply onBack={() => setApplying(false)} />;

  const isUz = t('courierLogin.submit') === 'Kirish';

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior="padding">
      <BackToPro style={{ position: 'absolute', top: insets.top + 6, left: 10, zIndex: 1 }} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 16, paddingBottom: 140 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={{ alignItems: 'center', marginBottom: 20 }}>
          <Image source={require('@/go/ui/tarvuz-icon.png')} style={{ width: 48, height: 48, marginBottom: 8 }} resizeMode="contain" />
          <H style={{ fontSize: 22, textAlign: 'center' }}>{t('courierLogin.title')}</H>
        </View>

        <Card>
          <TextInput value={login} onChangeText={setLogin} placeholder={isUz ? 'Login' : 'Логин'} placeholderTextColor={c.muted} autoCapitalize="none" keyboardType="default" autoComplete="username" style={input} />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={t('courierLogin.password')}
            placeholderTextColor={c.muted}
            secureTextEntry
            autoComplete="current-password"
            style={input}
            onSubmitEditing={() => login.trim() && password && loginWithPassword()}
          />
          {error && <Txt style={{ color: '#ff9b9b', fontSize: 13, marginBottom: 10 }}>{error}</Txt>}
          <PrimaryButton title={submitting ? t('courierLogin.submitting') : t('courierLogin.submit')} disabled={submitting || !login.trim() || !password} onPress={loginWithPassword} />
        </Card>

        {/* Not a courier yet: a clear way to apply, under the sign-in card. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 14 }}>
          <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
          <Txt muted style={{ fontSize: 12.5 }}>{isUz ? 'Hali kuryer emasmisiz?' : 'Ещё не курьер?'}</Txt>
          <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
        </View>
        <Press
          onPress={() => setApplying(true)}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1.5, borderColor: c.accentBright, backgroundColor: c.accentSoft, marginBottom: 20 }}
        >
          <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.crust, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 22 }}>🛵</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Txt weight={800} style={{ fontSize: 16 }}>{isUz ? "Kuryer bo'lish" : 'Стать курьером'}</Txt>
            <Txt muted style={{ fontSize: 12.5, marginTop: 2 }}>
              {isUz ? "Ariza qoldiring — administrator ko'rib chiqib, login va parol beradi" : 'Оставьте заявку — администратор рассмотрит и выдаст логин и пароль'}
            </Txt>
          </View>
          <Text style={[{ color: c.accent, fontSize: 26, lineHeight: 28 }, w(800)]}>›</Text>
        </Press>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
