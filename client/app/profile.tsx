import { router, useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useState } from 'react';
import { Alert, Linking, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { BoxIcon, ChevronRightIcon, GiftIcon, PersonIcon, PhoneIcon, PinIcon } from '@/go/ui/icons';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { WrenchIcon } from '@/icons';
import MainNav from '@/MainNav';
import { sum } from '@/market';
import { deleteTaxiData } from '@/taxiSession';
import { Button } from '@/ui';

/** The short number of the dispatch: clients call it for the taxi, the delivery and every service. */
const SUPPORT = '1057';
/** "+998 90 123 45 67" */
const phoneText = (p: string | null | undefined) => (p ?? '').replace(/^\+998(\d\d)(\d{3})(\d\d)(\d\d)$/, '+998 $1 $2 $3 $4');

/**
 * The super app's own profile (the agreed screen "R1"): who the client is, the cashback, then the rows — orders of every
 * service, saved addresses, support, working with Tarvuz — and the settings: language, look, sign out. One account for
 * the taxi, the delivery and the services, so this is the only profile the client has.
 */
export default function Profile() {
  const insets = useSafeAreaInsets();
  const { c, mode, setMode } = useTheme();
  const { client, logout, refreshClient, deleteAccount } = useAuth();
  const { locale, setLocale, t } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [cashback, setCashback] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!client) return;
      let alive = true;
      api
        .get<{ balance: number }>('/loyalty-cashback/balance')
        .then((r) => alive && setCashback(Number(r?.balance ?? 0)))
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, [client]),
  );

  async function saveName() {
    if (name.trim().length < 2) return setError(L('Ismingizni kiriting', 'Напишите имя'));
    setBusy(true);
    setError(null);
    try {
      await api.patch('/clients/me', { firstName: name.trim() });
      await refreshClient();
      setEditing(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : L('Saqlanmadi', 'Не сохранилось'));
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    Alert.alert(L('Chiqish', 'Выйти'), L('Akkauntdan chiqasizmi?', 'Выйти из аккаунта?'), [
      { text: L('Yo‘q', 'Нет'), style: 'cancel' },
      { text: L('Chiqish', 'Выйти'), style: 'destructive', onPress: logout },
    ]);
  }

  function remove() {
    Alert.alert(t('profile.deleteAccount'), t('profile.deleteAccountConfirm'), [
      { text: t('profile.cancel'), style: 'cancel' },
      {
        text: t('profile.deleteAccount'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          setError(null);
          try {
            await deleteTaxiData(); // one account: the taxi side is erased with it
            await deleteAccount();
            router.replace('/');
          } catch (e) {
            setError(e instanceof ApiError ? e.message : t('profile.deleteAccountError'));
            setBusy(false);
          }
        },
      },
    ]);
  }

  const tones = { primary: c.accent, accent: c.coral, detail: c.okBg };
  const themes: [typeof mode, string][] = [
    ['light', L('Yorug‘', 'Светлая')],
    ['dark', L('Qorong‘i', 'Тёмная')],
    ['auto', L('Avto', 'Авто')],
  ];
  const seg = (on: boolean) => ({ flex: 1, height: 44, borderRadius: 14, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: on ? c.crust : c.surface });

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 28, gap: 14 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!client ? (
          <View style={{ borderRadius: 24, backgroundColor: c.card, padding: 20, gap: 12, alignItems: 'center' }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center' }}>
              <PersonIcon color={c.accent} active={false} />
            </View>
            <Text style={{ fontFamily: font.h800, fontSize: 19, color: c.ink }}>{L('Profilga kiring', 'Войдите в профиль')}</Text>
            <Text style={[{ color: c.muted, fontSize: 14.5, lineHeight: 20, textAlign: 'center' }, w(600)]}>{L('Buyurtmalar, manzillar va keshbek shu yerda bo‘ladi', 'Здесь будут ваши заказы, адреса и кешбэк')}</Text>
            <Button title={L('Kirish', 'Войти')} onPress={() => router.push('/login')} style={{ alignSelf: 'stretch', height: 54 }} />
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: c.crust, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontFamily: font.h800, fontSize: 26 }}>{(client.firstName || 'T').trim().charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontFamily: font.h800, fontSize: 21, color: c.ink }} numberOfLines={1}>
                  {client.firstName || L('Ismingiz', 'Ваше имя')}
                </Text>
                <Text style={[{ color: c.muted, fontSize: 14.5, marginTop: 2 }, w(600)]}>{phoneText(client.phone)}</Text>
              </View>
              <Press
                onPress={() => {
                  setName(client.firstName ?? '');
                  setError(null);
                  setEditing(!editing);
                }}
                hitSlop={10}
                style={{ height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={[{ color: c.accent, fontSize: 13.5 }, w(800)]}>{editing ? L('Yopish', 'Закрыть') : L('O‘zgartirish', 'Изменить')}</Text>
              </Press>
            </View>

            {editing && (
              <View style={{ borderRadius: 22, backgroundColor: c.card, padding: 14, gap: 10 }}>
                <Text style={[{ color: c.muted, fontSize: 12.5 }, w(600)]}>{L('Ism', 'Имя')}</Text>
                <TextInput value={name} onChangeText={setName} maxLength={40} autoFocus style={[{ height: 50, borderRadius: 14, backgroundColor: c.surface, paddingHorizontal: 14, fontSize: 16, color: c.ink }, w(700)]} />
                <Button title={L('Saqlash', 'Сохранить')} onPress={saveName} busy={busy} />
              </View>
            )}

            <View style={{ borderRadius: 24, backgroundColor: c.crust, padding: 18 }}>
              <Text style={[{ color: 'rgba(255,255,255,0.85)', fontSize: 13.5 }, w(700)]}>{L('Keshbek', 'Кешбэк')}</Text>
              <Text style={{ color: '#fff', fontFamily: font.h800, fontSize: 26, marginTop: 4 }}>{cashback == null ? '—' : sum(cashback)}</Text>
              <Text style={[{ color: 'rgba(255,255,255,0.85)', fontSize: 12.5, marginTop: 4 }, w(600)]}>{L('Yetkazib berish buyurtmalaridan yig‘iladi', 'Копится с заказов доставки')}</Text>
            </View>
          </>
        )}

        {!!error && <Text style={[{ color: c.hotInk, fontSize: 14 }, w(700)]}>{error}</Text>}

        <View style={{ borderRadius: 24, backgroundColor: c.card, paddingVertical: 4 }}>
          {!!client && (
            <>
              <Row icon={<BoxIcon color={c.accent} active={false} />} title={L('Buyurtmalarim', 'Мои заказы')} sub={L('Taksi, yetkazish, xizmatlar', 'Такси, доставка, услуги')} onPress={() => router.navigate('/orders')} />
              <Row icon={<PinIcon color={c.accent} size={20} />} title={L('Manzillarim', 'Мои адреса')} sub={L('Uy, ish, sevimli joylar', 'Дом, работа, избранное')} onPress={() => router.push('/delivery/profile/addresses')} line />
              <Row icon={<GiftIcon color={c.accent} />} title={L('Bonus va o‘yinlar', 'Бонусы и игры')} sub={L('Promokodlar, sovg‘alar', 'Промокоды, подарки')} onPress={() => router.push('/delivery/games')} line />
            </>
          )}
          <Row icon={<PhoneIcon color={c.accent} size={20} />} title={L('Qo‘llab-quvvatlash', 'Поддержка')} sub={`${L('Qisqa raqam', 'Короткий номер')} ${SUPPORT}`} onPress={() => Linking.openURL(`tel:${SUPPORT}`).catch(() => {})} line={!!client} />
          <Row icon={<WrenchIcon size={24} {...tones} />} title={L('Tarvuz bilan ishlang', 'Работайте с Tarvuz')} sub={L('Usta, haydovchi, texnika egasi', 'Мастер, водитель, владелец техники')} onPress={() => router.push('/pro')} line />
        </View>

        <View style={{ borderRadius: 24, backgroundColor: c.card, padding: 16, gap: 14 }}>
          <Text style={{ fontFamily: font.h800, fontSize: 16, color: c.ink }}>{L('Sozlamalar', 'Настройки')}</Text>
          <View style={{ gap: 8 }}>
            <Text style={[{ color: c.muted, fontSize: 12.5 }, w(600)]}>{L('Til', 'Язык')}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['uz', 'ru'] as const).map((l) => (
                <Press key={l} onPress={() => setLocale(l)} style={seg(locale === l)} accessibilityRole="button" accessibilityState={{ selected: locale === l }}>
                  <Text style={[{ color: locale === l ? '#fff' : c.ink, fontSize: 14.5 }, w(800)]}>{l === 'uz' ? 'O‘zbekcha' : 'Русский'}</Text>
                </Press>
              ))}
            </View>
          </View>
          <View style={{ gap: 8 }}>
            <Text style={[{ color: c.muted, fontSize: 12.5 }, w(600)]}>{L('Ko‘rinish', 'Оформление')}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {themes.map(([m, label]) => (
                <Press key={m} onPress={() => setMode(m)} style={seg(mode === m)} accessibilityRole="button" accessibilityState={{ selected: mode === m }}>
                  <Text style={[{ color: mode === m ? '#fff' : c.ink, fontSize: 14.5 }, w(800)]}>{label}</Text>
                </Press>
              ))}
            </View>
          </View>
        </View>

        {!!client && (
          <View style={{ gap: 4 }}>
            <Press onPress={signOut} style={{ height: 54, borderRadius: 20, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button">
              <Text style={[{ color: c.ink, fontSize: 15.5 }, w(800)]}>{L('Chiqish', 'Выйти')}</Text>
            </Press>
            <Press onPress={busy ? undefined : remove} hitSlop={6} style={{ height: 48, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button">
              <Text style={[{ color: c.hotInk, fontSize: 14 }, w(700)]}>{t('profile.deleteAccount')}</Text>
            </Press>
          </View>
        )}
      </ScrollView>
      <MainNav active="profile" />
    </View>
  );
}

/** One row of the profile: an icon on a soft plate, a name, one line, an arrow. `line` draws the hair line above it. */
function Row({ icon, title, sub, onPress, line }: { icon: ReactNode; title: string; sub: string; onPress: () => void; line?: boolean }) {
  const { c } = useTheme();
  return (
    <Press sink={0.985} onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingHorizontal: 14, borderTopWidth: line ? 1 : 0, borderTopColor: c.line }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[{ color: c.ink, fontSize: 16 }, w(800)]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[{ color: c.muted, fontSize: 13 }, w(600)]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <ChevronRightIcon color={c.muted} />
    </Press>
  );
}
