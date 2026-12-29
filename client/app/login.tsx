import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ReactNode, useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError } from '@/go/lib/api';
import { normalizePhone, useAuth } from '@/go/lib/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { PersonIcon, PhoneIcon } from '@/go/ui/icons';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { Button } from '@/ui';

/** "90 123 45 67" from whatever digits were typed after +998. */
const pretty = (d: string) => [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ');
/** How long before the code can be asked for again (the server allows one a minute). */
const AGAIN_S = 60;

/**
 * The super app's own sign-in (the agreed screen "A1"): the mark, what the app is, the phone and the name, one button.
 * Then the code from the SMS. The account is the one of the Tarvuz server — the same for taxi, delivery and every
 * service — so the client signs in once.
 */
export default function Login() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { client, loginWithOtp } = useAuth();
  const { locale, setLocale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [digits, setDigits] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const phone = `+998${digits}`;

  // signed in: on to where the client was going, or back to the screen that asked him to sign in
  useEffect(() => {
    if (!client) return;
    if (next) router.replace(next as never);
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [client, next]);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const fail = (e: unknown, fallback: string) => setError(e instanceof ApiError ? e.message : fallback);

  async function askCode() {
    if (digits.length !== 9) return setError(L('Telefon raqamini to‘liq kiriting', 'Введите номер телефона полностью'));
    if (name.trim().length < 2) return setError(L('Ismingizni kiriting', 'Напишите, как к вам обращаться'));
    setBusy(true);
    setError(null);
    try {
      await api.post('/auth/client/otp/request', { phone: normalizePhone(phone) });
      setStep('code');
      setCode('');
      setWait(AGAIN_S);
    } catch (e) {
      fail(e, L('Kod yuborilmadi. Qayta urinib ko‘ring', 'Код не отправлен. Попробуйте ещё раз'));
    } finally {
      setBusy(false);
    }
  }

  async function check(value = code) {
    if (value.trim().length < 4) return setError(L('SMS dagi kodni kiriting', 'Введите код из SMS'));
    setBusy(true);
    setError(null);
    try {
      await loginWithOtp(phone, value, name.trim());
    } catch (e) {
      fail(e, L('Kod noto‘g‘ri', 'Неверный код'));
    } finally {
      setBusy(false);
    }
  }

  const box = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 14, minHeight: 72, borderRadius: 22, backgroundColor: c.card, paddingHorizontal: 18 };
  const caption = [{ color: c.muted, fontSize: 12.5 }, w(600)];
  const typed = [{ color: c.ink, fontSize: 17, padding: 0, flex: 1 }, w(800)];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: insets.top + 16, paddingBottom: Math.max(insets.bottom, 48) + 24 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 }}>
          {router.canGoBack() ? (
            <Press onPress={() => (step === 'code' ? setStep('phone') : router.back())} hitSlop={10} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={L('Orqaga', 'Назад')}>
              <Text style={{ color: c.ink, fontSize: 26, lineHeight: 30, marginTop: -2 }}>‹</Text>
            </Press>
          ) : (
            <View />
          )}
          <Press onPress={() => setLocale(ru ? 'uz' : 'ru')} style={{ height: 44, minWidth: 44, paddingHorizontal: 12, borderRadius: 22, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={L('Til', 'Язык')}>
            <Text style={[{ color: c.ink, fontSize: 13 }, w(800)]}>{locale.toUpperCase()}</Text>
          </Press>
        </View>

        <View style={{ flex: 1, justifyContent: 'center', paddingVertical: 24 }}>
          <View style={{ width: 84, height: 84, borderRadius: 24, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
            <Image source={require('@/go/ui/tarvuz-icon.png')} style={{ width: 60, height: 60 }} resizeMode="contain" />
          </View>
          <Text style={{ fontFamily: font.h800, fontSize: 30, color: c.ink, marginTop: 22 }}>Tarvuz</Text>
          <Text style={[{ color: c.muted, fontSize: 16, lineHeight: 23, marginTop: 8 }, w(600)]}>
            {step === 'phone' ? L('Taksi, yetkazib berish va shahar xizmatlari bitta ilovada', 'Такси, доставка и услуги города в одном приложении') : `${L('Kod shu raqamga yuborildi', 'Код отправлен на номер')}\n+998 ${pretty(digits)}`}
          </Text>

          <View style={{ gap: 12, marginTop: 32 }}>
            {step === 'phone' ? (
              <>
                <View style={box}>
                  <PhoneIcon color={c.accent} size={22} />
                  <View style={{ flex: 1 }}>
                    <Text style={caption}>{L('Telefon raqami', 'Номер телефона')}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[{ color: c.ink, fontSize: 17 }, w(800)]}>+998</Text>
                      <TextInput
                        value={pretty(digits)}
                        onChangeText={(v) => setDigits(v.replace(/\D/g, '').replace(/^998(?=\d{9})/, '').slice(0, 9))}
                        keyboardType="phone-pad"
                        placeholder="90 123 45 67"
                        placeholderTextColor={c.dark ? '#7d8783' : '#9aa3a0'}
                        maxLength={13}
                        autoFocus
                        style={typed}
                        accessibilityLabel={L('Telefon raqami', 'Номер телефона')}
                      />
                    </View>
                  </View>
                </View>
                <View style={box}>
                  <PersonIcon color={c.accent} active={false} />
                  <View style={{ flex: 1 }}>
                    <Text style={caption}>{L('Ism', 'Имя')}</Text>
                    <TextInput value={name} onChangeText={setName} placeholder={L('Sizga qanday murojaat qilaylik', 'Как к вам обращаться')} placeholderTextColor={c.dark ? '#7d8783' : '#9aa3a0'} maxLength={40} style={typed} returnKeyType="done" onSubmitEditing={askCode} accessibilityLabel={L('Ism', 'Имя')} />
                  </View>
                </View>
              </>
            ) : (
              <View style={box}>
                <View style={{ flex: 1 }}>
                  <Text style={caption}>{L('SMS dagi kod', 'Код из SMS')}</Text>
                  <TextInput
                    autoFocus
                    value={code}
                    onChangeText={(v) => {
                      const next = v.replace(/\D/g, '').slice(0, 6);
                      setCode(next);
                      if (next.length === 6 && !busy) check(next);
                    }}
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    autoComplete="sms-otp"
                    placeholder="••••••"
                    placeholderTextColor={c.dark ? '#7d8783' : '#9aa3a0'}
                    maxLength={6}
                    style={[typed, { fontSize: 26, letterSpacing: 8 }]}
                    accessibilityLabel={L('SMS dagi kod', 'Код из SMS')}
                  />
                </View>
              </View>
            )}

            {!!error && <Text style={[{ color: c.hotInk, fontSize: 14 }, w(700)]}>{error}</Text>}
            <Button title={step === 'phone' ? L('SMS orqali kod olish', 'Получить код по SMS') : L('Kirish', 'Войти')} onPress={step === 'phone' ? askCode : () => check()} busy={busy} style={{ height: 56, borderRadius: 20 }} />

            {step === 'code' ? (
              <Press onPress={wait > 0 || busy ? undefined : askCode} hitSlop={10} style={{ alignSelf: 'center', paddingVertical: 8 }}>
                <Text style={[{ color: wait > 0 ? c.muted : c.accent, fontSize: 14 }, w(700)]}>{wait > 0 ? `${L('Kodni qayta yuborish', 'Отправить код ещё раз')}: ${wait} ${L('s', 'с')}` : L('Kodni qayta yuborish', 'Отправить код ещё раз')}</Text>
              </Press>
            ) : (
              <Note>{L('Tugmani bosish orqali foydalanish shartlarini qabul qilasiz', 'Нажимая кнопку, вы принимаете условия использования')}</Note>
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Note({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <Text style={[{ color: c.muted, fontSize: 13, lineHeight: 18, textAlign: 'center', paddingHorizontal: 20 }, w(600)]}>{children}</Text>;
}
