import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@/go/lib/i18n';
import { PaletteOverride } from '@/go/lib/theme-context';
import { api as courierApi, ApiError, getToken as courierToken, setToken as setCourierToken } from '@/kuryer/api';
import CourierApply from '@/kuryer/components/CourierApply';
import { courierPalette } from '@/kuryer/palette';
import { useL } from '@/l';
import { Icon } from '@/pro-kit';
import { B5, B6, B7, BG, G, H, INK, LINE, MUTE, RED, SOFT } from '@/pro-look';
import { driverToken, TaxiError, taxiDriver } from '@/taxiDriver';

/** On the first look after the app is opened a person with one role goes straight to his work; later he comes here to choose. */
let openedOnce = false;

type Roles = { driver: boolean; courier: boolean };

/**
 * The one way into Tarvuz Pro for a taxi driver and a courier: the phone number and the password the administrator gave.
 * Taxi and delivery are two services with their own accounts, so the same phone and password are tried at both; the person
 * enters whichever knows him, and chooses when both do.
 */
export default function Enter() {
  const L = useL();
  const { locale, setLocale } = useLocale();
  const insets = useSafeAreaInsets();
  const [roles, setRoles] = useState<Roles | null>(null);
  const [form, setForm] = useState(false);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  const go = (r: 'driver' | 'courier') => router.push(r === 'driver' ? '/pro/taxi' : '/pro/courier');

  useFocusEffect(
    useCallback(() => {
      let gone = false;
      (async () => {
        const found: Roles = { driver: !!(await driverToken().catch(() => null)), courier: !!courierToken() };
        if (gone) return;
        setRoles(found);
        setForm(!found.driver && !found.courier);
        const first = !openedOnce;
        openedOnce = true;
        if (first && found.driver !== found.courier) go(found.driver ? 'driver' : 'courier');
      })();
      return () => {
        gone = true;
      };
    }, []),
  );

  const digits = phone.replace(/\D/g, '').replace(/^998/, '');
  const ready = digits.length === 9 && password.length > 0;

  const signIn = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const full = `+998${digits}`;
    const [d, c] = await Promise.allSettled([
      taxiDriver.login(full, password),
      courierApi.post<{ accessToken: string }>('/auth/courier/login', { login: full, password }).then((r) => setCourierToken(r.accessToken)),
    ]);
    setBusy(false);
    const found: Roles = { driver: d.status === 'fulfilled' || !!roles?.driver, courier: c.status === 'fulfilled' || !!roles?.courier };
    const fresh = { driver: d.status === 'fulfilled', courier: c.status === 'fulfilled' };
    if (!fresh.driver && !fresh.courier) {
      // "no such account" from both is a wrong phone or password; anything else is the network or a server that is down
      const refused = (e: unknown) => (e instanceof TaxiError || e instanceof ApiError) && [400, 401, 403, 404].includes(e.status);
      const both = d.status === 'rejected' && c.status === 'rejected' && refused(d.reason) && refused(c.reason);
      return setError(both ? L('Telefon yoki parol noto‘g‘ri', 'Неверный телефон или пароль') : L('Serverga ulanib bo‘lmadi. Internetni tekshiring.', 'Не удалось связаться с сервером. Проверьте интернет.'));
    }
    setPassword('');
    setRoles(found);
    setForm(false);
    if (fresh.driver !== fresh.courier) go(fresh.driver ? 'driver' : 'courier');
  };

  const head = <Stack.Screen options={{ headerShown: false }} />;
  if (applying)
    return (
      <PaletteOverride palette={courierPalette}>
        {head}
        <CourierApply onBack={() => setApplying(false)} />
      </PaletteOverride>
    );
  if (!roles) return <View style={{ flex: 1, backgroundColor: BG, justifyContent: 'center' }}>{head}<ActivityIndicator color={G} /></View>;

  const any = roles.driver || roles.courier;
  const lang = (
    <View style={{ flexDirection: 'row', backgroundColor: '#fff', borderRadius: 12, padding: 3 }}>
      {(['ru', 'uz'] as const).map((l) => (
        <Pressable key={l} onPress={() => setLocale(l)} accessibilityRole="button" style={{ paddingHorizontal: 12, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: locale === l ? G : 'transparent' }}>
          <Text style={{ color: locale === l ? '#fff' : MUTE, fontFamily: B7, fontSize: 13 }}>{l.toUpperCase()}</Text>
        </Pressable>
      ))}
    </View>
  );
  const role = (r: 'driver' | 'courier', title: string, sub: string, letter: string) => (
    <Pressable key={r} onPress={() => go(r)} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 20, padding: 16, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: SOFT, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 26 }}>{letter}</Text></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: INK, fontFamily: B7, fontSize: 18 }}>{title}</Text>
        <Text style={{ color: MUTE, fontFamily: B5, fontSize: 14 }}>{sub}</Text>
      </View>
      <Icon name="chev" size={20} color={MUTE} />
    </Pressable>
  );
  const field = { height: 60, borderRadius: 18, backgroundColor: '#fff', borderWidth: 2, flexDirection: 'row' as const, alignItems: 'center' as const, paddingHorizontal: 16, gap: 10 };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: BG }} behavior="padding">
      {head}
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 20, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: G, fontFamily: H, fontSize: 20 }}>Tarvuz</Text>
            <View style={{ backgroundColor: RED, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}><Text style={{ color: '#fff', fontFamily: B7, fontSize: 13 }}>Pro</Text></View>
          </View>
          {lang}
        </View>

        {any && !form ? (
          <>
            <Text style={{ color: INK, fontFamily: H, fontSize: 24, marginTop: 18 }}>{L('Ish rejimi', 'Режим работы')}</Text>
            <Text style={{ color: MUTE, fontFamily: B5, fontSize: 15, marginTop: -8 }}>{L('Qaysi ishni boshlaysiz?', 'С чем работаете сейчас?')}</Text>
            {roles.driver && role('driver', L('Taksi haydovchisi', 'Водитель такси'), 'Tarvuz Taxi', '🚕')}
            {roles.courier && role('courier', L('Kuryer', 'Курьер'), 'Tarvuz Go', '🛵')}
            <Pressable onPress={() => setForm(true)} accessibilityRole="button" style={{ height: 52, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: G, fontFamily: B7, fontSize: 15 }}>{L('Boshqa raqam bilan kirish', 'Войти под другим номером')}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={{ color: INK, fontFamily: H, fontSize: 24, marginTop: 18 }}>{L('Tarvuz Pro’ga kirish', 'Вход в Tarvuz Pro')}</Text>
            <Text style={{ color: MUTE, fontFamily: B5, fontSize: 15, marginTop: -8 }}>{L('Haydovchi va kuryerlar uchun. Telefon va parolni administrator beradi.', 'Для водителей и курьеров. Телефон и пароль вам выдал администратор.')}</Text>
            <Text style={{ color: MUTE, fontFamily: B7, fontSize: 13, marginTop: 8 }}>{L('Telefon raqami', 'Номер телефона')}</Text>
            <View style={[field, { borderColor: G, marginTop: -8 }]}>
              <Text style={{ color: INK, fontFamily: B7, fontSize: 19 }}>+998</Text>
              <View style={{ width: 1, height: 26, backgroundColor: LINE }} />
              <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="90 123 45 67" placeholderTextColor="#9AA8A0" maxLength={16} accessibilityLabel={L('Telefon raqami', 'Номер телефона')} style={{ flex: 1, color: INK, fontFamily: B7, fontSize: 19, height: 56 }} />
            </View>
            <Text style={{ color: MUTE, fontFamily: B7, fontSize: 13 }}>{L('Parol', 'Пароль')}</Text>
            <View style={[field, { borderColor: LINE, marginTop: -8 }]}>
              <TextInput value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" placeholder={L('Parol', 'Пароль')} placeholderTextColor="#9AA8A0" accessibilityLabel={L('Parol', 'Пароль')} onSubmitEditing={signIn} style={{ flex: 1, color: INK, fontFamily: B7, fontSize: 19, height: 56 }} />
            </View>
            {error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 14.5 }}>{error}</Text> : null}
            <Pressable onPress={signIn} disabled={!ready || busy} accessibilityRole="button" style={({ pressed }) => ({ height: 60, borderRadius: 18, backgroundColor: G, alignItems: 'center', justifyContent: 'center', marginTop: 4, opacity: !ready ? 0.5 : pressed ? 0.85 : 1 })}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontFamily: B7, fontSize: 18 }}>{L('Kirish', 'Войти')}</Text>}
            </Pressable>
            <Text style={{ color: MUTE, fontFamily: B5, fontSize: 13.5, textAlign: 'center' }}>{L('Parolni unutdingizmi? Dispetcherga murojaat qiling', 'Забыли пароль? Обратитесь к диспетчеру')}</Text>
            {any && (
              <Pressable onPress={() => setForm(false)} accessibilityRole="button" style={{ height: 48, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: G, fontFamily: B7, fontSize: 15 }}>{L('Orqaga', 'Назад')}</Text>
              </Pressable>
            )}
          </>
        )}

        <View style={{ marginTop: 'auto', gap: 10 }}>
          {/* a person already signed in is not asked to apply */}
          {(!any || form) && <Text style={{ color: INK, fontFamily: B6, fontSize: 14.5, textAlign: 'center' }}>{L('Hali biz bilan ishlamaysizmi?', 'Ещё не работаете с нами?')}</Text>}
          {(!any || form) && <Pressable onPress={() => setApplying(true)} accessibilityRole="button" style={({ pressed }) => ({ height: 56, borderRadius: 18, borderWidth: 2, borderColor: G, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
            <Text style={{ color: G, fontFamily: B7, fontSize: 16 }}>{L('Kuryer bo‘lish uchun ariza', 'Заявка: стать курьером')}</Text>
          </Pressable>}
          <Pressable onPress={() => router.push({ pathname: '/pro', params: { exec: '1' } })} accessibilityRole="button" style={{ height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: MUTE, fontFamily: B6, fontSize: 14, textDecorationLine: 'underline' }}>{L('Usta, yuk tashish, texnika', 'Мастера, грузоперевозки, техника')}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
