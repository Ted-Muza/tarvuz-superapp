import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { useAuth } from '@/auth';
import { goApi } from '@/goApi';
import { ApiError } from '@/http';
import { Button, ErrorText, Field, s } from '@/ui';

/** SMS login through Tarvuz Go: one account for delivery, taxi and every service. */
export default function Login() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { signIn } = useAuth();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const message = (e: unknown) => (e instanceof ApiError ? e.message : 'Xatolik · Ошибка');

  const sendCode = async () => {
    if (phone.replace(/\D/g, '').length < 9) return setError('Telefon raqamini kiriting · Введите номер');
    setBusy(true);
    setError(null);
    try {
      await goApi.requestOtp(phone);
      setStep('code');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (code.trim().length < 4) return setError('Kodni kiriting · Введите код');
    setBusy(true);
    setError(null);
    try {
      const res = await goApi.verifyOtp(phone, code, name.trim() || undefined);
      await signIn(res.accessToken, res.client);
      if (next) router.replace(next as never);
      else router.back();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.pad}>
        {step === 'phone' ? (
          <>
            <Text style={s.h1}>Telefon raqamingiz</Text>
            <Text style={s.muted}>SMS orqali kod yuboramiz · Отправим код по СМС</Text>
            <Field
              placeholder="+998 90 123 45 67"
              keyboardType="phone-pad"
              autoComplete="tel"
              value={phone}
              onChangeText={setPhone}
            />
            <Field placeholder="Ismingiz · Ваше имя" value={name} onChangeText={setName} autoComplete="name" />
            <ErrorText>{error}</ErrorText>
            <Button title="Kod olish · Получить код" onPress={sendCode} busy={busy} />
          </>
        ) : (
          <>
            <Text style={s.h1}>SMS kod</Text>
            <Text style={s.muted}>{phone} raqamiga yuborildi · Отправлен на номер</Text>
            <Field
              placeholder="000000"
              keyboardType="number-pad"
              autoComplete="sms-otp"
              textContentType="oneTimeCode"
              maxLength={6}
              value={code}
              onChangeText={setCode}
            />
            <ErrorText>{error}</ErrorText>
            <Button title="Kirish · Войти" onPress={verify} busy={busy} />
            <Button title="Raqamni o‘zgartirish · Изменить номер" kind="ghost" onPress={() => setStep('phone')} />
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
