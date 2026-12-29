import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PRO_BUILD } from '@/config';
import { testRing } from '@/kuryer/alert';
import { trackStatus } from '@/kuryer/track';
import { api, ApiError, assetUrl, SITE_URL } from '@/kuryer/api';
import { useAuth } from '@/kuryer/auth-context';
import { signOutDriver } from '@/both';
import { pushStatus, registerPush } from '@/kuryer/push';
import { Icon } from '@/pro-kit';
import { Top } from '@/kuryer/pro-parts';
import { usePolling } from '@/go/lib/use-polling';
import { useFocusEffect } from 'expo-router';
import { Locale, TranslationKey, useLocale } from '@/go/lib/i18n';
import { usePublicConfig } from '@/go/lib/public-config';
import { useTheme } from '@/go/lib/theme-context';
import { Press, SecondaryButton, Txt } from '@/go/ui/kit';
import { SoftCard } from '@/go/ui/Sheet';
import CarRequest, { TransportTarget } from '@/kuryer/components/CarRequest';
import { font, heading, w } from '@/go/ui/theme';

const VEHICLE_OPTIONS = [
  { value: 'WALK', icon: 'user', ru: 'Пешком', uz: 'Piyoda' },
  { value: 'BICYCLE', icon: 'bag', ru: 'Велосипед', uz: 'Velosiped' },
  { value: 'MOTORCYCLE', icon: 'bag', ru: 'Скутер / мото', uz: 'Skuter / moto' },
  { value: 'CAR', icon: 'car', ru: 'Авто', uz: 'Avtomobil' },
] as const;

/** The courier's profile: photo, vehicle, language, support, the ring check, sign out, and how this phone works right now. */
export default function CourierProfileScreen() {
  const { courier, refreshCourier, logout } = useAuth();
  const { t, locale, setLocale } = useLocale();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const config = usePublicConfig();
  const [showSupport, setShowSupport] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [vehicleError, setVehicleError] = useState<string | null>(null);
  const [tech, setTech] = useState(false);
  const [pushState, setPushState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  /** The transport whose request screen is open (scooter, bicycle and car go through a request; walking is free). */
  const [requestFor, setRequestFor] = useState<TransportTarget | null>(null);
  /** How this phone works right now, in two lines under the version: what the office asks a courier to read out. */
  const [state, setState] = useState<{ waiting: number; batches: boolean | null; push: 'off' | 'none' | 'on' } | null>(null);

  const look = useCallback(() => {
    Promise.all([trackStatus(), pushStatus()])
      .then(([road, push]) => setState({ ...road, push }))
      .catch(() => undefined);
  }, []);
  useFocusEffect(look);
  usePolling(look, 5000);

  if (!courier) return null;
  const uz = locale === 'uz';

  async function uploadPhoto() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    setUploadingPhoto(true);
    setError(null);
    try {
      await api.uploadFile('/couriers/me/photo', { uri: a.uri, name: a.fileName || 'photo.jpg', type: a.mimeType || 'image/jpeg' });
      await refreshCourier();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('profile.photoUploadError'));
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function changeVehicle(vehicle: string) {
    setSavingVehicle(true);
    setVehicleError(null);
    try {
      await api.patch('/couriers/me/vehicle', { vehicle });
      await refreshCourier();
    } catch (e) {
      setVehicleError(e instanceof ApiError ? e.message : t('profile.saveError'));
    } finally {
      setSavingVehicle(false);
    }
  }

  function pickVehicle(value: (typeof VEHICLE_OPTIONS)[number]['value']) {
    if (!courier || courier.vehicle === value) return;
    if (value === 'WALK') {
      // walking is free to pick, but going back to a scooter, bicycle or car needs a request — so ask first
      Alert.alert(
        locale === 'uz' ? "Piyodaga o'tish" : 'Переход на «пешком»',
        locale === 'uz'
          ? "Siz piyodaga o'tmoqchisiz. Keyin skuter, velosiped yoki avtomobilga qaytish uchun yangi rasmlar bilan ariza topshirishingiz va administrator tasdiqlashini kutishingiz kerak bo'ladi. Tasdiqlaysizmi?"
          : 'Вы хотите перейти на «пешком». Чтобы потом вернуться на скутер, велосипед или авто, нужно подать заявку с новыми фото и дождаться одобрения администратора. Подтверждаете?',
        [
          { text: locale === 'uz' ? 'Bekor qilish' : 'Отмена', style: 'cancel' },
          { text: locale === 'uz' ? 'Tasdiqlayman' : 'Подтверждаю', onPress: () => changeVehicle('WALK') },
        ],
      );
    } else setRequestFor(value);
  }

  function changeLanguage(next: Locale) {
    setLocale(next);
    api.patch('/couriers/me/language', { languageCode: next }).catch(() => undefined);
  }

  // In 8 seconds: a real push from the server where this phone has a push address (the whole way is checked), else the
  // phone's own ring, the same as for an offer.
  async function pushTest() {
    setPushState('sending');
    try {
      await registerPush();
      await testRing(t('courierShell.offerTitle'), t('profile.pushTest'));
      setPushState('sent');
    } catch {
      setPushState('failed');
    }
  }

  const vehicleKnown = VEHICLE_OPTIONS.some((v) => v.value === courier.vehicle);
  const label = { fontSize: 12, letterSpacing: 1.2, color: c.muted, ...w(800) };
  const row = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 13, minHeight: 56, paddingHorizontal: 15, borderRadius: 16, backgroundColor: c.card };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <Top title={uz ? 'Transport va ma’lumotlar' : 'Транспорт и данные'} />
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}>
      <View style={{ backgroundColor: c.card, marginHorizontal: 16, marginTop: 4, padding: 20, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        {courier.photoUrl ? (
          <Image source={{ uri: assetUrl(courier.photoUrl) }} style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: c.accent }} contentFit="cover" />
        ) : (
          <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.h800, fontSize: 22, color: '#fff' }}>{courier.fullName.split(/\s+/).map((p) => p[0] ?? '').join('').slice(0, 2).toUpperCase()}</Text>
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[heading, { fontSize: 19, color: c.ink }]} numberOfLines={1}>
            {courier.fullName}
          </Text>
          <Text style={[{ fontSize: 14, color: c.muted, marginTop: 3 }, w(600)]}>
            {vehicleKnown ? t(`courier.vehicle.${courier.vehicle}` as TranslationKey) : courier.vehicle}
          </Text>
          <Pressable onPress={uploadPhoto} disabled={uploadingPhoto} hitSlop={6}>
            <Text style={[{ marginTop: 8, fontSize: 14, color: c.accent }, w(700)]}>
              {uploadingPhoto ? t('profile.uploading') : `${courier.photoUrl ? t('profile.changePhoto') : t('profile.addPhoto')}`}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={{ padding: 16 }}>
        <SoftCard style={{ marginTop: 4, backgroundColor: c.card }}>
          <Text style={label}>{(locale === 'uz' ? 'Transportim' : 'Мой транспорт').toUpperCase()}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {VEHICLE_OPTIONS.map((v) => {
              const on = courier.vehicle === v.value;
              return (
                <Press key={v.value} disabled={savingVehicle} onPress={() => pickVehicle(v.value)} style={{ flexBasis: '48%', flexGrow: 1, minHeight: 46, justifyContent: 'center', paddingHorizontal: 4, borderRadius: 14, backgroundColor: on ? c.crust : c.bg, alignItems: 'center' }}>
                  <Text style={[{ fontSize: 14.5, color: on ? '#fff' : c.ink }, w(700)]}>
                    {locale === 'uz' ? v.uz : v.ru}
                  </Text>
                </Press>
              );
            })}
          </View>
          <Txt muted style={{ fontSize: 12 }}>
            {locale === 'uz'
              ? 'Piyodaga istalgan payt o‘tasiz. Skuter, velosiped yoki avtomobil uchun rasmini yuborasiz, administrator tasdiqlaydi.'
              : 'Перейти на «пешком» можно сразу. Для скутера, велосипеда или авто пришлите фото: администратор проверит и включит.'}
          </Txt>
          {vehicleError && <Txt style={{ color: c.hotInk, fontSize: 12 }}>{vehicleError}</Txt>}
          {/* scooter, bicycle and car: a request with photos in its own screen, approved by staff */}
          <CarRequest open={requestFor !== null} target={requestFor ?? undefined} onClose={() => setRequestFor(null)} onApproved={refreshCourier} />
        </SoftCard>
        {error && <Txt style={{ color: c.hotInk, fontSize: 13, marginTop: 10 }}>{error}</Txt>}

        <View style={{ gap: 8, marginTop: 18 }}>
          <View style={row}>
            <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="globe" size={20} color={c.accent} /></View>
            <Txt weight={600} style={{ flex: 1, fontSize: 16 }}>{t('profile.language')}</Txt>
            <Pressable onPress={() => changeLanguage(locale === 'ru' ? 'uz' : 'ru')} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Txt muted style={{ fontSize: 15 }}>{locale === 'ru' ? 'Русский' : 'O‘zbekcha'}</Txt>
              <Icon name="chev" size={18} color={c.muted} />
            </Pressable>
          </View>
          <Press style={row} onPress={() => setShowSupport((v) => !v)}>
            <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="help" size={20} color={c.accent} /></View>
            <Txt weight={600} style={{ flex: 1, fontSize: 16 }}>{t('profile.support')}</Txt>
            <Icon name="chev" size={18} color={c.muted} />
          </Press>
        </View>

        {showSupport && (
          <SoftCard style={{ backgroundColor: c.card }}>
            {config?.supportTelegram && <SecondaryButton title={`${t('profile.supportTelegram')}`} onPress={() => Linking.openURL(config.supportTelegram!)} />}
            {config?.supportPhone && <SecondaryButton title={`${t('profile.supportCall')}`} onPress={() => Linking.openURL(`tel:${config.supportPhone}`)} />}
            {config && !config.supportTelegram && !config.supportPhone && <Txt muted style={{ fontSize: 13 }}>{t('profile.supportNotConfigured')}</Txt>}
          </SoftCard>
        )}

        <SoftCard style={{ backgroundColor: c.card }}>
          <SecondaryButton title={`${t('profile.pushTest')}`} disabled={pushState === 'sending'} onPress={pushTest} />
          <Txt muted style={{ fontSize: 12 }}>
            {pushState === 'sent' ? t('profile.pushTestSent') : pushState === 'failed' ? t('profile.pushTestError') : t('profile.pushTestHint')}
          </Txt>
        </SoftCard>
        <Pressable onPress={() => void signOutDriver().then(logout, () => Alert.alert(uz ? 'Sizda taksi buyurtmasi bor' : 'У вас заказ такси', uz ? 'Avval uni yakunlang.' : 'Сначала закончите его.'))} accessibilityRole="button" style={({ pressed }) => ({ height: 54, marginTop: 14, borderRadius: 18, borderWidth: 1.5, borderColor: '#E8B7BC', backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
          <Text style={[{ color: c.coral, fontSize: 16 }, w(700)]}>{t('profile.logout')}</Text>
        </Pressable>
        <View style={{ marginTop: 14, gap: 12, alignItems: 'center' }}>
          <Pressable onPress={() => Linking.openURL(`${SITE_URL}/privacy`)} hitSlop={8}>
            <Txt muted style={{ fontSize: 13, textDecorationLine: 'underline' }}>{t('footer.privacy')}</Txt>
          </Pressable>
          <Pressable onPress={() => Linking.openURL(`${SITE_URL}/account-deletion`)} hitSlop={8}>
            <Txt muted style={{ fontSize: 13, textDecorationLine: 'underline' }}>{locale === 'uz' ? "Akkauntni o'chirish" : 'Удалить аккаунт'}</Txt>
          </Pressable>
          <Pressable onLongPress={() => setTech((v) => !v)}>
          <Txt muted style={{ fontSize: 11, textAlign: 'center' }}>
            {`Tarvuz Pro ${PRO_BUILD}`}
            {state && tech
              ? `\n${uz ? "Yo'l" : 'Путь'}: ${state.batches === null ? (uz ? 'hali yuborilmagan' : 'ещё не отправлялся') : state.batches ? (uz ? 'toʻliq, paketlar bilan' : 'целиком, пакетами') : uz ? 'eski usulda, oxirgi nuqta' : 'по-старому, последняя точка'}${state.waiting ? ` · ${uz ? 'navbatda' : 'ждёт связи'}: ${state.waiting}` : ''}` +
                `\nPush: ${state.push === 'on' ? (uz ? 'yoqilgan' : 'включён') : state.push === 'none' ? (uz ? 'manzil olinmagan' : 'телефон не дал адрес') : uz ? 'bu yigʻmada yoʻq' : 'в этой сборке нет'}`
              : ''}
          </Txt>
          </Pressable>
        </View>
      </View>
    </ScrollView>
    </View>
  );
}
