import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/go/lib/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { PaletteOverride } from '@/go/lib/theme-context';
import { api as courierApi, ApiError, clearToken as clearCourierToken, getToken as courierToken, setToken as setCourierToken } from '@/kuryer/api';
import CourierApply from '@/kuryer/components/CourierApply';
import { courierPalette } from '@/kuryer/palette';
import { useL } from '@/l';
import { Icon, IconName } from '@/pro-kit';
import { B5, B6, B7, BG, G, H, INK, LINE, MUTE, RED, SOFT } from '@/pro-look';
import { forgetTaxiPush } from '@/taxi-meter/push';
import { driverLogout, driverToken, TaxiError, taxiDriver } from '@/taxiDriver';

type Roles = { driver: boolean; courier: boolean };
type Work = 'driver' | 'courier' | 'exec';

/**
 * The one way into Tarvuz Pro for a taxi driver and a courier: the phone number and the password the administrator gave.
 * Taxi and delivery are two services with their own accounts, so the same phone and password are tried at both; the person
 * enters whichever knows him, and chooses when both do.
 */
export default function Enter() {
  const L = useL();
  const { locale, setLocale } = useLocale();
  const insets = useSafeAreaInsets();
  const low = useWindowDimensions().height < 700;
  /** opened from the profile to sign in as the second one of the two (a driver who is also a courier): the first stays signed in */
  const query = useLocalSearchParams<{ add?: string; choose?: string }>();
  const [adding, setAdding] = useState(query.add === '1');
  /** opened to choose another work: nobody is sent anywhere by himself */
  const choosing = query.choose === '1';
  /** cargo, masters, machinery: the account of Tarvuz itself, by an SMS code */
  const { client, loading: clientLoading } = useAuth();
  /** a taxi driver may take deliveries only when the administrator allows it (null: not known) */
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [roles, setRoles] = useState<Roles | null>(null);
  const [form, setForm] = useState(false);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [shown, setShown] = useState(false);

  const go = (r: Work) => router.replace(r === 'driver' ? '/pro/taxi' : r === 'courier' ? '/pro/courier' : { pathname: '/pro', params: { exec: '1' } });

  useFocusEffect(
    useCallback(() => {
      if (clientLoading) return;
      let gone = false;
      (async () => {
        const found: Roles = { driver: !!(await driverToken().catch(() => null)), courier: !!courierToken() };
        if (found.driver && found.courier) taxiDriver.me().then((m) => !gone && setAllowed(m.courierAccess ?? true)).catch(() => undefined);
        if (gone) return;
        setRoles(found);
        setForm(adding || (!found.driver && !found.courier && !client));
        // with one role there is nothing to choose: straight to the work
        const works: Work[] = [...(found.driver ? ['driver' as const] : []), ...(found.courier ? ['courier' as const] : []), ...(client ? ['exec' as const] : [])];
        if (!adding && !choosing && works.length === 1) go(works[0]);
      })();
      return () => {
        gone = true;
      };
    }, [adding, choosing, client, clientLoading]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  // "998" is the country code only when the whole number was typed with it: numbers like 99 812 34 56 begin with the same digits
  const typed = phone.replace(/\D/g, '');
  const digits = typed.length === 12 && typed.startsWith('998') ? typed.slice(3) : typed;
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
    const fresh = { driver: d.status === 'fulfilled', courier: c.status === 'fulfilled' };
    if (!fresh.driver && !fresh.courier) {
      const status = (r: PromiseSettledResult<unknown>) => (r.status === 'rejected' && (r.reason instanceof TaxiError || r.reason instanceof ApiError) ? r.reason.status : 0);
      const text = (r: PromiseSettledResult<unknown>) => (r.status === 'rejected' && r.reason instanceof Error ? r.reason.message : '');
      const ds = status(d), cs = status(c);
      const wrong = (n: number) => [400, 401, 404].includes(n);
      // the taxi server closes the sign-in for 15 minutes after five wrong passwords (403); both answer 429 to too many tries
      if (ds === 403 || ds === 429 || cs === 429) return setError(L('Juda ko‘p urinish: kirish vaqtincha yopildi. 15 daqiqadan keyin urinib ko‘ring yoki dispetcherga murojaat qiling.', 'Слишком много попыток: вход временно закрыт. Попробуйте через 15 минут или обратитесь к диспетчеру.'));
      if (cs === 403 || /block/i.test(text(c))) return setError(L('Kuryer akkaunti bloklangan. Dispetcherga murojaat qiling.', 'Аккаунт курьера заблокирован. Обратитесь к диспетчеру.'));
      if (wrong(ds) && wrong(cs)) return setError(L('Telefon yoki parol noto‘g‘ri', 'Неверный телефон или пароль'));
      if (wrong(ds)) return setError(L('Taksi: telefon yoki parol noto‘g‘ri. Yetkazib berish serveri javob bermayapti — kuryer bo‘lsangiz, keyinroq urinib ko‘ring.', 'Такси: неверный телефон или пароль. Сервер доставки не отвечает — если вы курьер, попробуйте позже.'));
      if (wrong(cs)) return setError(L('Yetkazib berish: telefon yoki parol noto‘g‘ri. Taksi serveri javob bermayapti — haydovchi bo‘lsangiz, keyinroq urinib ko‘ring.', 'Доставка: неверный телефон или пароль. Сервер такси не отвечает — если вы водитель, попробуйте позже.'));
      return setError(L('Serverga ulanib bo‘lmadi. Internetni tekshiring.', 'Не удалось связаться с сервером. Проверьте интернет.'));
    }
    // another person signed in: the previous person's other role must not stay in this phone
    if (adding && roles) {
      const both: Roles = { driver: roles.driver || fresh.driver, courier: roles.courier || fresh.courier };
      if (both.driver && both.courier) {
        setPassword('');
        // a driver goes back to his own screen: deliveries come to him there, when he turns them on
        return go('driver');
      }
      return setError(roles.driver ? L('Bu raqam bilan kuryer topilmadi', 'Курьер с таким номером и паролем не найден') : L('Bu raqam bilan haydovchi topilmadi', 'Водитель с таким номером и паролем не найден'));
    }
    // whoever drove from this phone before: his orders are not shown here any more, and what he held is forgotten
    await forgetTaxiPush(true);
    if (!fresh.driver && roles?.driver) await driverLogout().catch(() => undefined);
    if (!fresh.courier && roles?.courier) clearCourierToken();
    setPassword('');
    setPhone('');
    if (fresh.driver && fresh.courier) {
      setAllowed(null);
      taxiDriver.me().then((m) => setAllowed(m.courierAccess ?? true)).catch(() => undefined);
    }
    setRoles(fresh);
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

  const any = roles.driver || roles.courier || !!client;
  const lang = (
    <View style={{ flexDirection: 'row', backgroundColor: '#fff', borderRadius: 12, padding: 3 }}>
      {(['ru', 'uz'] as const).map((l) => (
        <Pressable key={l} onPress={() => setLocale(l)} accessibilityRole="button" style={{ paddingHorizontal: 12, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: locale === l ? G : 'transparent' }}>
          <Text style={{ color: locale === l ? '#fff' : MUTE, fontFamily: B7, fontSize: 13 }}>{l.toUpperCase()}</Text>
        </Pressable>
      ))}
    </View>
  );
  const role = (r: Work, title: string, sub: string, icon: IconName) => (
    <Pressable key={r} onPress={() => go(r)} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 20, padding: 16, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: G, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={28} color="#fff" /></View>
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
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 20, paddingTop: insets.top + (low ? 12 : 20), paddingBottom: insets.bottom + (low ? 12 : 20), gap: low ? 9 : 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: G, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontFamily: H, fontSize: 20 }}>T</Text></View>
            <Text style={{ color: G, fontFamily: H, fontSize: 20 }}>Tarvuz</Text>
            <View style={{ backgroundColor: RED, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}><Text style={{ color: '#fff', fontFamily: B7, fontSize: 13 }}>Pro</Text></View>
          </View>
          {lang}
        </View>

        {any && !form ? (
          <>
            <Text style={{ color: INK, fontFamily: H, fontSize: 24, marginTop: 18 }}>{L('Ish rejimi', 'Режим работы')}</Text>
            <Text style={{ color: MUTE, fontFamily: B5, fontSize: 15, marginTop: -8 }}>{L('Qaysi ishni boshlaysiz?', 'С чем работаете сейчас?')}</Text>
            {roles.driver && role('driver', L('Taksi haydovchisi', 'Водитель такси'), 'Tarvuz Taxi', 'car')}
            {roles.courier && (allowed || !roles.driver) && role('courier', L('Kuryer', 'Курьер'), 'Tarvuz Go', 'bag')}
            {roles.courier && allowed === false && <Text style={{ color: MUTE, fontFamily: B5, fontSize: 14 }}>{L('Yetkazib berishni haydovchiga administrator ochadi.', 'Доставку водителю открывает администратор.')}</Text>}
            {!!client && role('exec', L('Yuk, usta, texnika', 'Грузовые, мастера, техника'), L('Arizalar va o‘z e’lonlaringiz', 'Заявки и ваша техника'), 'truck')}
            {(!roles.driver || !roles.courier) && (
              <Pressable onPress={() => { setAdding(roles.driver || roles.courier); setForm(true); }} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#B4C3BA', padding: 16, opacity: pressed ? 0.8 : 1 })}>
                <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: SOFT, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={26} color={G} /></View>
                <Text style={{ flex: 1, color: G, fontFamily: B7, fontSize: 16 }}>{roles.driver ? L('Kuryer sifatida ham kirish', 'Войти и как курьер') : roles.courier ? L('Haydovchi sifatida ham kirish', 'Войти и как водитель') : L('Haydovchi yoki kuryer sifatida kirish', 'Войти как водитель или курьер')}</Text>
              </Pressable>
            )}
            <Pressable onPress={() => { setAdding(false); setForm(true); }} accessibilityRole="button" style={{ height: 52, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: G, fontFamily: B7, fontSize: 15 }}>{L('Boshqa raqam bilan kirish', 'Войти под другим номером')}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={{ color: INK, fontFamily: H, fontSize: 24, marginTop: low ? 4 : 18 }}>{L('Tarvuz Pro’ga kirish', 'Вход в Tarvuz Pro')}</Text>
            {!low && <Text style={{ color: MUTE, fontFamily: B5, fontSize: 15, marginTop: -8 }}>{L('Haydovchi va kuryerlar uchun. Telefon va parolni administrator beradi.', 'Для водителей и курьеров. Телефон и пароль вам выдал администратор.')}</Text>}
            <Text style={{ color: MUTE, fontFamily: B7, fontSize: 13, marginTop: 8, marginBottom: low ? 2 : 0 }}>{L('Telefon raqami', 'Номер телефона')}</Text>
            <View style={[field, { borderColor: G, marginTop: -8 }]}>
              <Text style={{ color: INK, fontFamily: B7, fontSize: 19 }}>+998</Text>
              <View style={{ width: 1, height: 26, backgroundColor: LINE }} />
              <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="90 123 45 67" placeholderTextColor="#9AA8A0" maxLength={16} accessibilityLabel={L('Telefon raqami', 'Номер телефона')} style={{ flex: 1, minWidth: 0, color: INK, fontFamily: B7, fontSize: 19, height: 56 }} />
            </View>
            <Text style={{ color: MUTE, fontFamily: B7, fontSize: 13 }}>{L('Parol', 'Пароль')}</Text>
            <View style={[field, { borderColor: error ? RED : LINE, marginTop: -8 }]}>
              <Icon name="lock" size={22} color={MUTE} />
              <TextInput value={password} onChangeText={setPassword} secureTextEntry={!shown} autoCapitalize="none" autoComplete="current-password" placeholder={L('Parol', 'Пароль')} placeholderTextColor="#9AA8A0" accessibilityLabel={L('Parol', 'Пароль')} onSubmitEditing={signIn} style={{ flex: 1, minWidth: 0, color: INK, fontFamily: B7, fontSize: 19, height: 56 }} />
              <Pressable onPress={() => setShown((v) => !v)} hitSlop={12} accessibilityRole="button" accessibilityLabel={shown ? L('Parolni yashirish', 'Скрыть пароль') : L('Parolni ko‘rsatish', 'Показать пароль')} style={{ width: 44, height: 48, marginRight: -6, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="eye" size={23} color={shown ? G : MUTE} />
              </Pressable>
            </View>
            {error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 14.5 }}>{error}</Text> : null}
            <Pressable onPress={signIn} disabled={!ready || busy} accessibilityRole="button" style={({ pressed }) => ({ height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginTop: 4, backgroundColor: ready ? G : '#B9C6BE', opacity: pressed ? 0.85 : 1 })}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontFamily: B7, fontSize: 18 }}>{L('Kirish', 'Войти')}</Text>}
            </Pressable>
            <Text style={{ color: MUTE, fontFamily: B5, fontSize: 13.5, textAlign: 'center' }}>{L('Parolni unutdingizmi? Dispetcherga murojaat qiling', 'Забыли пароль? Обратитесь к диспетчеру')}</Text>
            {any && (
              <Pressable onPress={() => (query.add === '1' && roles.driver !== roles.courier ? go(roles.driver ? 'driver' : 'courier') : (setAdding(false), setForm(false)))} accessibilityRole="button" style={{ height: 48, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: G, fontFamily: B7, fontSize: 15 }}>{L('Orqaga', 'Назад')}</Text>
              </Pressable>
            )}
          </>
        )}

        <View style={{ marginTop: 'auto', gap: 10 }}>
          {/* a person already signed in is not asked to apply */}
          {(!any || form) && !low && <Text style={{ color: INK, fontFamily: B6, fontSize: 14.5, textAlign: 'center' }}>{L('Hali biz bilan ishlamaysizmi?', 'Ещё не работаете с нами?')}</Text>}
          {(!any || form) && <Pressable onPress={() => setApplying(true)} accessibilityRole="button" style={({ pressed }) => ({ height: 56, borderRadius: 18, borderWidth: 2, borderColor: G, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
            <Text style={{ color: G, fontFamily: B7, fontSize: 16 }}>{L('Kuryer bo‘lish uchun ariza', 'Заявка: стать курьером')}</Text>
          </Pressable>}
          {(!any || form) && (
            <Pressable onPress={() => Linking.openURL('tel:1057').catch(() => undefined)} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: G, fontFamily: B7, fontSize: 14.5 }}>{L('Taksi haydovchisi bo‘lish: 1057', 'Стать водителем такси: 1057')}</Text>
            </Pressable>
          )}
          {!client && (
            <Pressable onPress={() => router.push({ pathname: '/pro', params: { exec: '1' } })} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 16, opacity: pressed ? 0.85 : 1 })}>
              <Icon name="truck" size={24} color={G} />
              <Text style={{ flex: 1, color: INK, fontFamily: B7, fontSize: 15 }}>{L('Yuk tashish, usta, texnika', 'Грузоперевозки, мастера, техника')}</Text>
              <Icon name="chev" size={18} color={MUTE} />
            </Pressable>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
