import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useL } from '@/l';
import { phone, testOffer } from '@/offer-alert';
import { AMBER_BG, AMBER_INK, B5, B6, B7, BG, G, H, INK, LINE, MUTE, RED, SOFT } from '@/pro-look';
import { Icon, RoundBtn } from '@/pro-kit';

type State = { bell: boolean; place: boolean } & ReturnType<NonNullable<typeof phone>['status']>;

/**
 * "Orders and the phone": everything the phone must allow for an order to ring and to stand over other apps, each line with
 * what it is now; a check with a real card; and every sound, to know them by ear. Opens by itself once, then from the profile.
 */
export default function PhoneScreen() {
  const L = useL();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ ok?: string }>();
  const [now, setNow] = useState<State | null>(null);
  const [left, setLeft] = useState(0);
  const [tried, setTried] = useState(false);

  const look = useCallback(async () => {
    const bell = Platform.OS === 'web' ? null : await Notifications.getPermissionsAsync().catch(() => null);
    const place = await Location.getForegroundPermissionsAsync().catch(() => null);
    setNow({ bell: bell?.granted ?? true, place: place?.granted ?? true, ...(phone?.status() ?? {}) });
  }, []);
  useEffect(() => {
    void look();
    const sub = AppState.addEventListener('change', (s) => void (s === 'active' && look()));
    const timer = setInterval(() => void look(), 3000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [look]);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  const askBell = async () => {
    const p = await Notifications.requestPermissionsAsync().catch(() => null);
    if (!p?.granted && !phone?.openBell()) void Linking.openSettings();
    void look();
  };
  const askPlace = async () => {
    const p = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (!p?.granted) void Linking.openSettings();
    void look();
  };

  /** true: on; false: off; null: the phone does not tell */
  const line = (title: string, sub: string, on: boolean | null | undefined, fix: () => unknown, first = false) => (
    <View key={title} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8, borderTopWidth: first ? 0 : 1, borderTopColor: LINE }}>
      <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: on ? SOFT : on === false ? '#FBE6E8' : AMBER_BG, alignItems: 'center', justifyContent: 'center' }}>
        {on === null || on === undefined ? <Text style={{ color: AMBER_INK, fontFamily: B7, fontSize: 16 }}>?</Text> : <Icon name={on ? 'check' : 'close'} size={17} color={on ? G : RED} width={2.6} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: INK, fontFamily: B7, fontSize: 15.5 }}>{title}</Text>
        <Text style={{ color: MUTE, fontFamily: B5, fontSize: 13.5 }}>{sub}</Text>
      </View>
      {on ? null : (
        <Pressable onPress={() => void fix()} accessibilityRole="button" accessibilityLabel={`${L('Yoqish', 'Включить')}: ${title}`} style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 14, borderRadius: 14, backgroundColor: G, justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
          <Text style={{ color: '#fff', fontFamily: B7, fontSize: 14 }}>{on === false ? L('Yoqish', 'Включить') : L('Ochish', 'Открыть')}</Text>
        </Pressable>
      )}
    </View>
  );
  const box = (children: React.ReactNode) => <View style={{ backgroundColor: '#fff', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 4 }}>{children}</View>;
  const head = (text: string) => <Text style={{ color: MUTE, fontFamily: B7, fontSize: 12.5, letterSpacing: 0.4, marginTop: 6 }}>{text}</Text>;
  const xiaomi = !!now?.xiaomi;
  // Android 15 does not let an app installed from a file stand over others until its "restricted settings" are allowed
  const blocked = tried && now?.overlay === false && (now?.sdk ?? 0) >= 35;

  const sounds: [string, string][] = [
    ['order', L('Yangi yetkazish', 'Новая доставка')],
    ['taxi', L('Yangi yo‘lovchi', 'Новый пассажир')],
    ['free', L('Bo‘sh buyurtma', 'Свободный заказ')],
    ['given', L('Dispetcher bergan buyurtma', 'Заказ от диспетчера')],
    ['changed', L('Manzil o‘zgardi', 'Адрес изменён')],
    ['cancelled', L('Buyurtma bekor qilindi', 'Заказ отменён')],
  ];

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: insets.top + 14, paddingBottom: insets.bottom + 24, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <RoundBtn icon="back" label={L('Orqaga', 'Назад')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/pro'))} />
          <Text style={{ flex: 1, color: INK, fontFamily: H, fontSize: 21 }}>{L('Buyurtma signali', 'Сигнал о заказе')}</Text>
        </View>
        {params.ok ? (
          <View style={{ backgroundColor: SOFT, borderRadius: 16, padding: 14 }}><Text style={{ color: G, fontFamily: B7, fontSize: 15 }}>{L('Hammasi ishlayapti: buyurtma ekranda chiqdi', 'Всё работает: заказ появился на экране')}</Text></View>
        ) : null}
        {now && (
          <>
            {head(L('TELEFON RUXSATLARI', 'РАЗРЕШЕНИЯ ТЕЛЕФОНА'))}
            {box(
              <>
                {line(L('Bildirishnomalar', 'Уведомления'), L('buyurtma jiringlashi uchun', 'чтобы заказ звонил'), now.bell, askBell, true)}
                {line(L('Joylashuv', 'Местоположение'), L('yaqin buyurtmalar kelishi uchun', 'чтобы приходили ближайшие заказы'), now.place, askPlace)}
                {phone && line(L('Boshqa ilovalar ustida', 'Поверх других программ'), L('navigator ustida ham ko‘rinadi', 'заказ виден и в навигаторе'), now.overlay, () => { setTried(true); phone?.openOverlay(); })}
                {phone && line(L('Qulflangan ekranda', 'На заблокированном экране'), L('telefon cho‘ntakda bo‘lganda', 'когда телефон в кармане'), xiaomi && now.lock !== true ? (now.fullScreen === false ? false : now.lock) : now.fullScreen, () => (now.fullScreen === false ? phone?.openFullScreen() : phone?.openXiaomi()))}
                {phone && xiaomi && line(L('Fonda oynalar', 'Всплывающие окна в фоне'), L('Xiaomi buni o‘zi o‘chirib qo‘yadi', 'Xiaomi выключает их сама'), now.popup, () => phone?.openXiaomi())}
                {phone && line(L('Fonda ishlash', 'Работа в фоне'), L('telefon ilovani yopib qo‘ymaydi', 'телефон не закроет приложение'), now.battery, () => phone?.askBattery())}
              </>,
            )}
            {blocked && (
              <View style={{ backgroundColor: AMBER_BG, borderRadius: 16, padding: 14, gap: 10 }}>
                <Text style={{ color: AMBER_INK, fontFamily: B6, fontSize: 14.5 }}>{L('Telefon yoqishga ruxsat bermayaptimi? Ilova haqidagi sahifani oching, o‘ng yuqoridagi ⋮ ni bosing va «Cheklangan sozlamalarga ruxsat berish»ni tanlang. Keyin qaytib, yana yoqing.', 'Телефон не даёт включить? Откройте страницу приложения, нажмите ⋮ справа вверху и выберите «Разрешить ограниченные настройки». Потом вернитесь и включите ещё раз.')}</Text>
                <Pressable onPress={() => phone?.openDetails()} accessibilityRole="button" style={{ minHeight: 46, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: INK, fontFamily: B7, fontSize: 15 }}>{L('Ilova sahifasini ochish', 'Открыть страницу приложения')}</Text></Pressable>
              </View>
            )}
          </>
        )}
        {phone && (
          <>
            {head(L('TEKSHIRISH', 'ПРОВЕРКА'))}
            <Pressable onPress={() => { testOffer(6); setLeft(6); }} disabled={left > 0} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 60, borderRadius: 18, backgroundColor: G, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, opacity: pressed ? 0.85 : 1 })}>
              <Text style={{ color: '#fff', fontFamily: B7, fontSize: 16.5, textAlign: 'center' }}>{left > 0 ? `${L('Ilovani yig‘ing', 'Сверните приложение')} · ${left} ${L('s', 'с')}` : L('Sinov buyurtmasini yuborish', 'Прислать пробный заказ')}</Text>
            </Pressable>
            <Text style={{ color: MUTE, fontFamily: B5, fontSize: 13.5 }}>{L('Bosing va darhol boshqa ilovani oching yoki ekranni qulflang: 6 soniyadan keyin buyurtma chiqishi kerak.', 'Нажмите и сразу откройте другую программу или заблокируйте экран: через 6 секунд должен появиться заказ.')}</Text>
            {head(L('OVOZLAR · TINGLASH', 'ЗВУКИ · ПРОСЛУШАТЬ'))}
            {box(
              sounds.map(([key, title], i) => (
                <Pressable key={key} onPress={() => phone?.play(key)} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, borderTopWidth: i ? 1 : 0, borderTopColor: LINE, opacity: pressed ? 0.6 : 1 })}>
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: SOFT, alignItems: 'center', justifyContent: 'center' }}><Icon name="chev" size={18} color={G} width={2.6} /></View>
                  <Text style={{ flex: 1, color: INK, fontFamily: B6, fontSize: 15.5 }}>{title}</Text>
                </Pressable>
              )),
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
