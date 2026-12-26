import { useEffect, useState } from 'react';
import { Alert, BackHandler, Image, KeyboardAvoidingView, ScrollView, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { api, ApiError } from '@/kuryer/api';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Card, H, PrimaryButton, Press, SecondaryButton, Txt } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';

type Vehicle = 'CAR' | 'MOTORCYCLE' | 'BICYCLE';
type PhotoKey = 'courier' | 'vehicle' | 'passport' | 'vehicleFront' | 'vehicleBack' | 'vehicleSide' | 'techPassport' | 'license';
type Picked = { uri: string; name: string; type: string };

/** Which photos each transport needs — mirrors REQUIRED_PHOTOS on the server. */
const FIELDS: Record<Vehicle, PhotoKey[]> = {
  BICYCLE: ['vehicle', 'courier', 'passport'],
  MOTORCYCLE: ['vehicle', 'courier', 'passport'],
  CAR: ['vehicleFront', 'vehicleBack', 'vehicleSide', 'techPassport', 'license', 'courier'],
};

const TEXT = {
  uz: {
    title: "Kuryer bo'lish",
    pick: 'Transport turini tanlang',
    CAR: '🚗 Avtomobil',
    MOTORCYCLE: '🛵 Skuter',
    BICYCLE: '🚲 Velosiped',
    firstName: 'Ism',
    lastName: 'Familiya',
    phone: 'Ishlaydigan telefon raqami',
    phoneHint: "Administrator siz bilan shu raqam orqali bog'lanadi.",
    courier: 'Sizning rasmingiz',
    vehicle: 'Transport rasmi',
    passport: 'Pasport rasmi',
    vehicleFront: 'Avtomobil — old tomoni',
    vehicleBack: 'Avtomobil — orqa tomoni',
    vehicleSide: 'Avtomobil — yon tomoni',
    techPassport: 'Tex pasport',
    license: 'Haydovchilik guvohnomasi',
    add: 'Rasm tanlash',
    change: "O'zgartirish",
    send: 'Ariza yuborish',
    sending: 'Yuborilmoqda…',
    back: 'Orqaga',
    required: 'Barcha maydonlar va rasmlar majburiy',
    phoneBad: "Telefon raqami noto'g'ri — 9 ta raqam kiriting",
    failed: "Arizani yuborib bo'lmadi",
    doneTitle: 'Ariza yuborildi ✅',
    doneText: "Administrator ma'lumotlaringizni tekshiradi va siz bilan bog'lanadi. Tasdiqlangach, login (telefon raqamingiz) va parol beriladi.",
    toLogin: 'Kirish sahifasiga',
    perm: 'Galereyaga ruxsat kerak',
  },
  ru: {
    title: 'Стать курьером',
    pick: 'Выберите вид транспорта',
    CAR: '🚗 Автомобиль',
    MOTORCYCLE: '🛵 Скутер',
    BICYCLE: '🚲 Велосипед',
    firstName: 'Имя',
    lastName: 'Фамилия',
    phone: 'Рабочий номер телефона',
    phoneHint: 'Администратор свяжется с вами по этому номеру.',
    courier: 'Ваше фото',
    vehicle: 'Фото транспорта',
    passport: 'Фото паспорта',
    vehicleFront: 'Автомобиль — спереди',
    vehicleBack: 'Автомобиль — сзади',
    vehicleSide: 'Автомобиль — сбоку',
    techPassport: 'Техпаспорт',
    license: 'Водительские права',
    add: 'Выбрать фото',
    change: 'Изменить',
    send: 'Отправить заявку',
    sending: 'Отправляем…',
    back: 'Назад',
    required: 'Все поля и фото обязательны',
    phoneBad: 'Неверный номер — введите 9 цифр',
    failed: 'Не удалось отправить заявку',
    doneTitle: 'Заявка отправлена ✅',
    doneText: 'Администратор проверит данные и свяжется с вами. После одобрения вы получите логин (номер телефона) и пароль.',
    toLogin: 'К экрану входа',
    perm: 'Нужен доступ к галерее',
  },
};

/** The 9 digits after +998, grouped the Uzbek way: 90 123 45 67. */
function formatLocal(d: string): string {
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ');
}

/** components/CourierApply.tsx — "Kuryer bo'lish": transport choice, then the form with photos; goes to the admin for approval. */
export default function CourierApply({ onBack }: { onBack: () => void }) {
  const { t } = useLocale();
  const { c } = useTheme();
  const L = TEXT[t('courierLogin.submit') === 'Kirish' ? 'uz' : 'ru'];
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  /** Only the 9 digits after the fixed +998. */
  const [phone, setPhone] = useState('');
  const [photos, setPhotos] = useState<Partial<Record<PhotoKey, Picked>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  /** One step back: the form → the transport choice → the sign-in screen. */
  function goBack() {
    if (busy) return;
    if (!done && vehicle) {
      setVehicle(null);
      setError(null);
    } else {
      onBack();
    }
  }

  // The phone's own Back button goes one step back here instead of closing the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => sub.remove();
  });

  const input = [{ width: '100%' as const, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: c.border, color: c.ink, backgroundColor: c.bg, fontSize: 15, marginBottom: 10 }, w(600)];

  function onPhone(v: string) {
    let d = v.replace(/\D/g, '');
    if (d.length > 9 && d.startsWith('998')) d = d.slice(3); // a pasted full number
    setPhone(d.slice(0, 9));
  }

  async function pick(key: PhotoKey) {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(L.perm);
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const type = a.mimeType && a.mimeType.startsWith('image/') ? a.mimeType : 'image/jpeg';
    const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg';
    setPhotos((p) => ({ ...p, [key]: { uri: a.uri, name: key + '.' + ext, type } }));
  }

  async function submit() {
    if (!vehicle) return;
    setError(null);
    if (!firstName.trim() || !lastName.trim()) return setError(L.required);
    if (phone.length !== 9) return setError(L.phoneBad);
    if (FIELDS[vehicle].some((k) => !photos[k])) return setError(L.required);
    setBusy(true);
    try {
      const form = new FormData();
      form.append('vehicle', vehicle);
      form.append('firstName', firstName.trim());
      form.append('lastName', lastName.trim());
      form.append('phone', '+998' + phone);
      for (const k of FIELDS[vehicle]) form.append(k, photos[k] as any);
      await api.postForm('/courier-applications', form);
      setDone(true);
    } catch (e: any) {
      setError(e instanceof ApiError && e.message ? e.message : L.failed);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: 20 }}>
        <Card style={{ alignItems: 'center' }}>
          <H style={{ fontSize: 20, textAlign: 'center', marginBottom: 12 }}>{L.doneTitle}</H>
          <Txt muted style={{ textAlign: 'center', marginBottom: 16 }}>{L.doneText}</Txt>
          <PrimaryButton title={L.toLogin} onPress={onBack} />
        </Card>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior="padding">
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 16, paddingTop: 44, paddingBottom: 140 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
          <Press
            onPress={goBack}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={L.back}
            style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={[{ color: c.ink, fontSize: 22, lineHeight: 26, marginTop: -2 }, w(700)]}>←</Text>
          </Press>
          <H style={{ flex: 1, fontSize: 20, textAlign: 'center', marginRight: 42 }}>{L.title}</H>
        </View>

        {!vehicle ? (
          <Card>
            <Txt weight={700} style={{ marginBottom: 12, textAlign: 'center' }}>{L.pick}</Txt>
            {(['CAR', 'MOTORCYCLE', 'BICYCLE'] as Vehicle[]).map((v) => (
              <Press key={v} onPress={() => setVehicle(v)} style={{ padding: 16, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.bg, marginBottom: 10, alignItems: 'center' }}>
                <Txt weight={700} style={{ fontSize: 17 }}>{L[v]}</Txt>
              </Press>
            ))}
            <SecondaryButton title={L.back} onPress={onBack} style={{ marginTop: 6 }} />
          </Card>
        ) : (
          <Card>
            <Txt weight={700} style={{ marginBottom: 12 }}>{L[vehicle]}</Txt>
            <TextInput value={firstName} onChangeText={setFirstName} placeholder={L.firstName} placeholderTextColor={c.muted} style={input} />
            <TextInput value={lastName} onChangeText={setLastName} placeholder={L.lastName} placeholderTextColor={c.muted} style={input} />

            <Txt muted style={{ fontSize: 12, marginBottom: 6 }}>{L.phone}</Txt>
            <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: c.bg, marginBottom: 6 }}>
              <Text style={[{ color: c.ink, fontSize: 15, paddingLeft: 12, paddingRight: 10, paddingVertical: 10, borderRightWidth: 1, borderRightColor: c.border }, w(700)]}>+998</Text>
              <TextInput
                value={formatLocal(phone)}
                onChangeText={onPhone}
                placeholder="90 123 45 67"
                placeholderTextColor={c.muted}
                keyboardType="number-pad"
                maxLength={12}
                style={[{ flex: 1, padding: 10, color: c.ink, fontSize: 15 }, w(600)]}
              />
            </View>
            <Txt muted style={{ fontSize: 12, marginBottom: 14 }}>{L.phoneHint}</Txt>

            {FIELDS[vehicle].map((k) => {
              const p = photos[k];
              return (
                <View key={k} style={{ marginBottom: 14 }}>
                  <Txt weight={600} style={{ marginBottom: 6 }}>{L[k]}</Txt>
                  {p && <Image source={{ uri: p.uri }} style={{ width: '100%', height: 140, borderRadius: 10, marginBottom: 6 }} resizeMode="cover" />}
                  <SecondaryButton title={p ? L.change : L.add} onPress={() => pick(k)} />
                </View>
              );
            })}

            {error && <Txt style={{ color: '#ff9b9b', fontSize: 13, marginBottom: 10 }}>{error}</Txt>}
            <PrimaryButton title={busy ? L.sending : L.send} disabled={busy} onPress={submit} />
            <SecondaryButton title={L.back} onPress={goBack} style={{ marginTop: 10 }} />
          </Card>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
