import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { api, ApiError } from '@/go/lib/api';
import { normalizePhone, useAuth } from '@/go/lib/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Card, H, PrimaryButton, SecondaryButton, Txt } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';

/** components/OtpLogin.tsx — the phone + SMS-code sign-in. */
export default function OtpLogin() {
  const { loginWithOtp } = useAuth();
  const { t } = useLocale();
  const { c } = useTheme();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestCode() {
    setSubmitting(true);
    setError(null);
    try {
      await api.post('/auth/client/otp/request', { phone: normalizePhone(phone) });
      setStep('code');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('otp.requestError'));
    } finally {
      setSubmitting(false);
    }
  }

  async function verifyCode() {
    setSubmitting(true);
    setError(null);
    try {
      await loginWithOtp(phone, code, name.trim());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('otp.verifyError'));
    } finally {
      setSubmitting(false);
    }
  }

  const input = {
    width: '100%' as const,
    padding: 10,
    marginTop: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: c.border,
    color: c.ink,
    backgroundColor: c.bg,
    fontSize: 15,
    ...w(600),
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 24 }}>
          <Image source={require('@/go/ui/tarvuz-icon.png')} style={{ width: 48, height: 48, marginBottom: 8 }} resizeMode="contain" />
          <H style={{ fontSize: 22, letterSpacing: -0.4 }}>{t('otp.title')}</H>
          <Txt muted style={{ fontSize: 13, marginTop: 12, textAlign: 'center' }}>
            {step === 'phone' ? t('otp.phoneHint') : t('otp.codeHint')}
          </Txt>
        </View>

        {step === 'phone' ? (
          <Card>
            <View style={{ marginBottom: 12 }}>
              <Txt muted style={{ fontSize: 13 }}>Ism · Имя</Txt>
<TextInput
value={name}
onChangeText={setName}
placeholder="Ism · Имя"
placeholderTextColor={c.muted}
autoComplete="name"
maxLength={60}
style={input}
/>
</View>
<View style={{ marginBottom: 12 }}>
<Txt muted style={{ fontSize: 13 }}>{t('otp.phoneLabel')}</Txt>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="+998901234567"
                placeholderTextColor={c.muted}
                keyboardType="phone-pad"
                autoComplete="tel"
                autoFocus
                style={input}
                onSubmitEditing={() => phone && !submitting && requestCode()}
              />
            </View>
            {error && <Txt style={{ color: '#c62828', fontSize: 13, marginBottom: 12 }}>{error}</Txt>}
            <PrimaryButton title={submitting ? t('otp.sending') : t('otp.sendCode')} onPress={requestCode} disabled={submitting || !phone || name.trim().length < 2} />
          </Card>
        ) : (
          <Card>
            <View style={{ marginBottom: 12 }}>
              <Txt muted style={{ fontSize: 13 }}>{t('otp.codeLabel')}</Txt>
              <TextInput
                value={code}
                onChangeText={setCode}
                placeholder="123456"
                placeholderTextColor={c.muted}
                keyboardType="number-pad"
                autoComplete="sms-otp"
                textContentType="oneTimeCode"
                autoFocus
                maxLength={8}
                style={[input, { letterSpacing: 4, textAlign: 'center', fontSize: 20 }]}
                onSubmitEditing={() => code.length >= 4 && !submitting && verifyCode()}
              />
            </View>
            {error && <Txt style={{ color: '#c62828', fontSize: 13, marginBottom: 12 }}>{error}</Txt>}
            <PrimaryButton title={submitting ? t('otp.verifying') : t('otp.confirm')} onPress={verifyCode} disabled={submitting || code.length < 4} />
            <SecondaryButton
              title={t('otp.changeNumber')}
              style={{ width: '100%', marginTop: 8 }}
              onPress={() => {
                setStep('phone');
                setCode('');
                setError(null);
              }}
            />
          </Card>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
