import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { api, ApiError } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Card, H, PrimaryButton, Txt } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';

const TEXT = {
  uz: {
    title: 'Ismingiz',
    hint: "Ro'yxatdan o'tishni tugatish uchun ismingizni yozing. Kuryer va operator sizga shu ism bilan murojaat qiladi.",
    label: 'Ism',
    placeholder: 'Masalan: Aziz',
    save: 'Davom etish',
    saving: 'Saqlanmoqda…',
    tooShort: 'Ismni kamida 2 harf bilan yozing',
    failed: 'Saqlab bo\'lmadi, qayta urinib ko\'ring',
  },
  ru: {
    title: 'Ваше имя',
    hint: 'Чтобы завершить регистрацию, укажите имя. Курьер и оператор будут обращаться к вам по нему.',
    label: 'Имя',
    placeholder: 'Например: Азиз',
    save: 'Продолжить',
    saving: 'Сохраняем…',
    tooShort: 'Имя — не меньше 2 букв',
    failed: 'Не удалось сохранить, попробуйте ещё раз',
  },
} as const;

/** components/NameStep.tsx — after the SMS code: a client without a name gives it once (required) before going on. */
export default function NameStep() {
  const { refreshClient } = useAuth();
  const { locale } = useLocale();
  const { c } = useTheme();
  const tx = TEXT[locale === 'ru' ? 'ru' : 'uz'];
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const firstName = name.replace(/\s+/g, ' ').trim();
    if (firstName.length < 2) {
      setError(tx.tooShort);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.patch('/clients/me', { firstName: firstName.slice(0, 60) });
      await refreshClient();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : tx.failed);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 24 }}>
          <Image source={require('@/go/ui/tarvuz-icon.png')} style={{ width: 48, height: 48, marginBottom: 8 }} resizeMode="contain" />
          <H style={{ fontSize: 22, letterSpacing: -0.4 }}>{tx.title}</H>
          <Txt muted style={{ fontSize: 13, marginTop: 12, textAlign: 'center' }}>{tx.hint}</Txt>
        </View>
        <Card>
          <View style={{ marginBottom: 12 }}>
            <Txt muted style={{ fontSize: 13 }}>{tx.label}</Txt>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={tx.placeholder}
              placeholderTextColor={c.muted}
              autoComplete="given-name"
              textContentType="givenName"
              autoCapitalize="words"
              autoFocus
              maxLength={60}
              style={{ width: '100%', padding: 10, marginTop: 6, borderRadius: 10, borderWidth: 1, borderColor: c.border, color: c.ink, backgroundColor: c.bg, fontSize: 15, ...w(600) }}
              onSubmitEditing={() => !submitting && save()}
            />
          </View>
          {error && <Txt style={{ color: '#c62828', fontSize: 13, marginBottom: 12 }}>{error}</Txt>}
          <PrimaryButton title={submitting ? tx.saving : tx.save} onPress={save} disabled={submitting || name.trim().length < 2} />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
