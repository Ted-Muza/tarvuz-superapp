import { deleteTaxiData } from '@/taxiSession';
import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AuthGate from '@/go/components/AuthGate';
import { addressIcon } from '@/go/lib/address-label';
import { api, ApiError, OrderSummary } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { Locale, useLocale } from '@/go/lib/i18n';
import { usePublicConfig } from '@/go/lib/public-config';
import { useTheme } from '@/go/lib/theme-context';
import { Press, PrimaryButton, SecondaryButton, Txt } from '@/go/ui/kit';
import { SoftCard } from '@/go/ui/Sheet';
import { useLightStatusBar } from '@/go/ui/statusbar';
import { font, heading, themed, w } from '@/go/ui/theme';

const PHONE_RE = /^\+?\d{9,15}$/;

interface AddressPreview {
  id: string;
  label: string | null;
  street: string | null;
  house: string | null;
  apartment: string | null;
  isDefault: boolean;
}

const useStyles = themed((c) => ({
  header: { backgroundColor: c.crust, paddingHorizontal: 20, paddingBottom: 24, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 58, height: 58, borderRadius: 18, backgroundColor: '#7ee29a', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: font.h800, fontSize: 22, color: '#073d2f' },
  stat: { flex: 1, paddingVertical: 13, paddingHorizontal: 8, borderRadius: 14, backgroundColor: c.soft, alignItems: 'center' },
  label: { fontSize: 12, letterSpacing: 1.2, color: c.muted, ...w(800) },
  link: { fontSize: 12, color: c.accent, ...w(800) },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingVertical: 9 },
  rowLabel: { fontSize: 12, color: c.muted, ...w(700) },
  rowValue: { fontSize: 15, color: c.ink, textAlign: 'right', flexShrink: 1, ...w(800) },
  input: { width: '100%', paddingVertical: 13, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.card, color: c.ink, fontSize: 14, ...w(600) },
  addr: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 14, backgroundColor: c.card },
  chip: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.card },
  chipText: { fontSize: 13, color: c.ink, ...w(800) },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 14, paddingHorizontal: 15, borderRadius: 14 },
  themePill: { flex: 1, paddingVertical: 9, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center' },
}));

/** app/profile/page.tsx — the client's profile. */
export default function ProfileScreen() {
  return (
    <AuthGate>
      <ProfileContent />
    </AuthGate>
  );
}

function ProfileContent() {
  const s = useStyles();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { client, logout, biometricAvailable, biometricEnabled, setBiometricEnabled } = useAuth();
  const { t, locale, setLocale } = useLocale();
  const { mode, setMode } = useTheme();
  const config = usePublicConfig();
  const [showSupport, setShowSupport] = useState(false);
  const [orderCount, setOrderCount] = useState<number | null>(null);
  const [addresses, setAddresses] = useState<AddressPreview[] | null>(null);
  const [loyaltyBalance, setLoyaltyBalance] = useState<number | null>(null);
  useLightStatusBar();

  useFocusEffect(
    useCallback(() => {
      api.get<{ items: OrderSummary[] }>('/delivery/orders').then((r) => setOrderCount(r.items.length)).catch(() => undefined);
      api.get<AddressPreview[]>('/clients/me/addresses').then(setAddresses).catch(() => undefined);
      api.get<{ balance: number }>('/loyalty-cashback/balance').then((r) => setLoyaltyBalance(r.balance)).catch(() => undefined);
    }, []),
  );

  function changeLanguage(next: Locale) {
    setLocale(next);
    api.patch('/clients/me', { languageCode: next }).catch(() => undefined);
  }

  const displayName = [client?.firstName, client?.lastName].filter(Boolean).join(' ');
  const initial = (displayName || '?').charAt(0).toUpperCase();
  const themeLabel = (m: 'light' | 'dark' | 'auto') => (m === 'light' ? t('profile.themeLight') : m === 'dark' ? t('profile.themeDark') : t('profile.themeAuto'));

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 110 }} keyboardShouldPersistTaps="handled">
      <View style={[s.header, { paddingTop: 22 + insets.top }]}>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{initial}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[heading, { fontSize: 19, color: '#fff' }]} numberOfLines={1}>
            {displayName || t('profile.guestName')}
          </Text>
          <Text style={[{ fontSize: 13, color: '#7ee29a', marginTop: 3 }, w(700)]}>{client?.phone || t('profile.noPhone')}</Text>
        </View>
      </View>

      <View style={{ padding: 16 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={s.stat}>
            <Text style={[heading, { fontSize: 19, color: c.ink }]}>{orderCount ?? '—'}</Text>
            <Txt weight={700} muted style={{ fontSize: 12, marginTop: 3 }}>{t('profile.statOrders')}</Txt>
          </View>
          <View style={[s.stat, { backgroundColor: c.hotBg }]}>
            <Text style={[heading, { fontSize: 19, color: c.coral }]}>{loyaltyBalance ?? '—'}</Text>
            <Txt weight={700} style={{ fontSize: 12, marginTop: 3, color: c.hotInk }}>{t('profile.statTarvuzlar')}</Txt>
          </View>
          <View style={s.stat}>
            <Text style={[heading, { fontSize: 19, color: c.ink }]}>{addresses?.length ?? '—'}</Text>
            <Txt weight={700} muted style={{ fontSize: 12, marginTop: 3 }}>{t('profile.statAddresses')}</Txt>
          </View>
        </View>

        <MyDataCard />
        <AddressesCard addresses={addresses} />

        <View style={{ gap: 2, marginTop: 18 }}>
          <View style={[s.menuRow, { backgroundColor: c.soft, flexDirection: 'column', alignItems: 'stretch', gap: 10 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
              <Text style={{ fontSize: 17 }}>🌗</Text>
              <Txt weight={800} style={{ flex: 1, fontSize: 14 }}>{t('profile.appearance')}</Txt>
              <Txt weight={800} style={{ fontSize: 12, color: c.accent }}>{themeLabel(mode)}</Txt>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(['light', 'dark', 'auto'] as const).map((m) => (
                <Press key={m} style={[s.themePill, { backgroundColor: mode === m ? c.crust : c.card }]} onPress={() => setMode(m)}>
                  <Text style={[{ fontSize: 12, color: mode === m ? '#fff' : c.ink }, w(800)]}>{themeLabel(m)}</Text>
                </Press>
              ))}
            </View>
            <Txt muted style={{ fontSize: 12, lineHeight: 17 }}>{t('profile.themeAutoHint')}</Txt>
          </View>

          <View style={s.menuRow}>
            <Text style={{ fontSize: 17 }}>🌐</Text>
            <Txt weight={700} style={{ flex: 1, fontSize: 14 }}>{t('profile.language')}</Txt>
            <Pressable onPress={() => changeLanguage(locale === 'ru' ? 'uz' : 'ru')} hitSlop={8}>
              <Txt weight={800} style={{ fontSize: 13, color: c.accent }}>{locale === 'ru' ? 'Русский' : "O'zbekcha"}</Txt>
            </Pressable>
          </View>

          {biometricAvailable && (
            <View style={s.menuRow}>
              <Text style={{ fontSize: 17 }}>🔐</Text>
              <Txt weight={700} style={{ flex: 1, fontSize: 14 }}>{t('profile.biometric')}</Txt>
              <Switch
                value={biometricEnabled}
                onValueChange={(on) => setBiometricEnabled(on)}
                trackColor={{ true: c.accentBright, false: c.line }}
                thumbColor="#fff"
              />
            </View>
          )}

          <Press style={s.menuRow} onPress={() => setShowSupport((v) => !v)}>
            <Text style={{ fontSize: 17, color: c.ink }}>☎</Text>
            <Txt weight={700} style={{ flex: 1, fontSize: 14 }}>{t('profile.support')}</Txt>
            <Txt muted style={{ fontSize: 13 }}>{showSupport ? '↑' : '→'}</Txt>
          </Press>
        </View>

        {showSupport && (
          <SoftCard>
            {config?.supportTelegram && <SecondaryButton title={`💬 ${t('profile.supportTelegram')}`} onPress={() => Linking.openURL(config.supportTelegram!)} />}
            {config?.supportPhone && <SecondaryButton title={`📞 ${t('profile.supportCall')}`} onPress={() => Linking.openURL(`tel:${config.supportPhone}`)} />}
            {config && !config.supportTelegram && !config.supportPhone && <Txt muted style={{ fontSize: 13 }}>{t('profile.supportNotConfigured')}</Txt>}
          </SoftCard>
        )}

        <PushTestRow />
        <SoftCard>
          <SecondaryButton title={`↩ ${t('profile.logout')}`} onPress={logout} />
        </SoftCard>
        <DeleteAccountRow />
      </View>
    </ScrollView>
  );
}

function PushTestRow() {
  const { t } = useLocale();
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  async function send() {
    setState('sending');
    try {
      await api.post('/push/test', { delaySeconds: 8 });
      setState('sent');
    } catch {
      setState('failed');
    }
  }
  return (
    <SoftCard>
      <SecondaryButton title={`🔔 ${t('profile.pushTest')}`} disabled={state === 'sending'} onPress={send} />
      <Txt muted style={{ fontSize: 12 }}>
        {state === 'sent' ? t('profile.pushTestSent') : state === 'failed' ? t('profile.pushTestError') : t('profile.pushTestHint')}
      </Txt>
    </SoftCard>
  );
}

function DeleteAccountRow() {
  const { t } = useLocale();
  const { c } = useTheme();
  const { deleteAccount } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
            await deleteTaxiData(); // super app: one account, so the taxi side is erased with it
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

  return (
    <SoftCard>
      <SecondaryButton title={`🗑 ${t('profile.deleteAccount')}`} textStyle={{ color: c.hotInk }} disabled={busy} onPress={remove} />
      <Txt muted style={{ fontSize: 12 }}>{t('profile.deleteAccountHint')}</Txt>
      {error && <Txt style={{ color: c.hotInk }}>{error}</Txt>}
    </SoftCard>
  );
}

function MyDataCard() {
  const s = useStyles();
  const { c } = useTheme();
  const { client, refreshClient } = useAuth();
  const { t } = useLocale();
  const [editing, setEditing] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEdit() {
    setFirstName(client?.firstName ?? '');
    setLastName(client?.lastName ?? '');
    setPhone(client?.phone ?? '');
    setError(null);
    setSaved(false);
    setEditing(true);
  }

  async function save() {
    const first = firstName.trim();
    const digits = phone.replace(/[\s()-]/g, '');
    if (!first) return setError(t('profile.firstNameRequired'));
    if (!PHONE_RE.test(digits)) return setError(t('profile.phoneInvalid'));
    setSaving(true);
    setError(null);
    try {
      await api.patch('/clients/me', { firstName: first, lastName: lastName.trim(), phone: digits });
      await refreshClient();
      setEditing(false);
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? t('profile.phoneTaken') : err instanceof ApiError ? err.message : t('profile.saveError'));
    } finally {
      setSaving(false);
    }
  }

  const fullName = [client?.firstName, client?.lastName].filter(Boolean).join(' ');
  const field = (label: string, value: string, onChange: (v: string) => void, extra?: object) => (
    <View style={{ gap: 5 }}>
      <Txt weight={700} muted style={{ fontSize: 12 }}>{label}</Txt>
      <TextInput value={value} onChangeText={onChange} style={s.input} placeholderTextColor={c.muted} maxLength={60} {...extra} />
    </View>
  );

  return (
    <SoftCard style={{ marginTop: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={s.label}>👤 {t('profile.myData').toUpperCase()}</Text>
        {!editing && (
          <Pressable onPress={startEdit} hitSlop={8}>
            <Text style={s.link}>✏️ {t('profile.edit')}</Text>
          </Pressable>
        )}
      </View>
      {editing ? (
        <View style={{ gap: 10 }}>
          {field(t('profile.firstNameLabel'), firstName, setFirstName, { autoComplete: 'given-name' })}
          {field(t('profile.lastNameLabel'), lastName, setLastName, { autoComplete: 'family-name' })}
          {field(t('profile.phoneLabel'), phone, setPhone, { keyboardType: 'phone-pad', autoComplete: 'tel', placeholder: t('profile.phonePlaceholder'), maxLength: 20 })}
          <Txt muted style={{ fontSize: 12 }}>{t('profile.phoneWebHint')}</Txt>
          {error && <Txt style={{ color: c.hotInk, fontSize: 13 }}>{error}</Txt>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <PrimaryButton title={saving ? t('profile.saving') : t('profile.save')} disabled={saving} onPress={save} style={{ flex: 1, width: 'auto' }} />
            <SecondaryButton title={t('profile.cancel')} disabled={saving} onPress={() => setEditing(false)} style={{ justifyContent: 'center' }} />
          </View>
        </View>
      ) : (
        <View style={{ gap: 2 }}>
          <View style={[s.row, { borderBottomWidth: 1, borderBottomColor: c.line }]}>
            <Text style={s.rowLabel}>{t('profile.firstNameLabel')}</Text>
            <Text style={s.rowValue}>{fullName || '—'}</Text>
          </View>
          <View style={s.row}>
            <Text style={s.rowLabel}>{t('profile.phoneLabel')}</Text>
            <Text style={s.rowValue}>{client?.phone || t('profile.noPhone')}</Text>
          </View>
          {saved && <Txt weight={800} style={{ marginTop: 4, fontSize: 12, color: c.accent }}>{t('profile.saved')}</Txt>}
        </View>
      )}
    </SoftCard>
  );
}

function AddressesCard({ addresses }: { addresses: AddressPreview[] | null }) {
  const s = useStyles();
  const { c } = useTheme();
  const { t } = useLocale();
  const shown = (addresses ?? []).slice(0, 3);
  const open = (kind?: 'home' | 'work' | 'other') => router.push(kind ? { pathname: '/delivery/profile/addresses', params: { new: kind } } : '/delivery/profile/addresses');

  return (
    <SoftCard style={{ marginTop: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={s.label}>📍 {t('addresses.title').toUpperCase()}</Text>
        <Pressable onPress={() => open()} hitSlop={8}>
          <Text style={s.link}>{t('profile.allAddresses')} →</Text>
        </Pressable>
      </View>
      {addresses !== null && addresses.length === 0 && <Txt muted style={{ fontSize: 13 }}>{t('profile.noAddressesYet')}</Txt>}
      {shown.map((a) => (
        <Press key={a.id} sink={0.98} style={s.addr} onPress={() => open()}>
          <Text style={{ fontSize: 20 }}>{addressIcon(a.label)}</Text>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt weight={800} style={{ fontSize: 14 }}>{a.label || a.street || t('addresses.title')}</Txt>
            <Txt muted style={{ fontSize: 12 }} numberOfLines={1}>
              {[a.street, a.house, a.apartment ? `${t('addresses.aptShort')} ${a.apartment}` : null].filter(Boolean).join(', ')}
            </Txt>
          </View>
          {a.isDefault && (
            <View style={{ paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: c.okBg }}>
              <Text style={[{ fontSize: 12, color: c.accent }, w(700)]}>{t('addresses.default')}</Text>
            </View>
          )}
        </Press>
      ))}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Press sink={0.96} style={s.chip} onPress={() => open('home')}>
          <Text style={s.chipText}>🏠 {t('addresses.home')}</Text>
        </Press>
        <Press sink={0.96} style={s.chip} onPress={() => open('work')}>
          <Text style={s.chipText}>💼 {t('addresses.work')}</Text>
        </Press>
        <Press sink={0.96} style={s.chip} onPress={() => open('other')}>
          <Text style={s.chipText}>📍 {t('addresses.other')}</Text>
        </Press>
      </View>
    </SoftCard>
  );
}
