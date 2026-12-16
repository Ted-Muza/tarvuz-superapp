import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AuthGate from '@/go/components/AuthGate';
import LocationPicker, { PickedPlace } from '@/go/components/LocationPicker';
import { AddressKind, addressIcon, addressKind } from '@/go/lib/address-label';
import { api, ApiError, SavedAddress } from '@/go/lib/api';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Card, H, Press, PrimaryButton, Row, SecondaryButton, Txt } from '@/go/ui/kit';
import { BackButton } from '@/go/ui/parts';
import { heading, w } from '@/go/ui/theme';

/** app/profile/addresses/page.tsx — saved delivery addresses: add, edit, make default, delete. */
export default function AddressesScreen() {
  return (
    <AuthGate>
      <AddressesManager />
    </AuthGate>
  );
}

function AddressesManager() {
  const { t } = useLocale();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ new?: string }>();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [addresses, setAddresses] = useState<SavedAddress[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<AddressKind>('home');
  const [customName, setCustomName] = useState('');
  const [street, setStreet] = useState('');
  const [house, setHouse] = useState('');
  const [apartment, setApartment] = useState('');
  const [comment, setComment] = useState('');
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const autoFilled = useRef({ street: '', house: '' });
  const formY = useRef(0);

  const field = { minWidth: 0, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: c.border, color: c.ink, backgroundColor: c.bg, fontSize: 14, ...w(600) };

  const labelFor = (k: AddressKind) => (k === 'home' ? t('addresses.home') : k === 'work' ? t('addresses.work') : customName.trim());

  function onPointPicked(lat: number, lng: number, place?: PickedPlace) {
    setPoint({ lat, lng });
    if (place) {
      if (place.street && (place.chosen || !street || street === autoFilled.current.street)) setStreet(place.street);
      if ((place.chosen || place.house) && (place.chosen || !house || house === autoFilled.current.house)) setHouse(place.house ?? '');
      autoFilled.current = { street: place.street ?? '', house: place.house ?? '' };
    }
  }

  const load = useCallback(() => {
    api
      .get<SavedAddress[]>('/clients/me/addresses')
      .then(setAddresses)
      .catch((e) => setError(e instanceof ApiError ? e.message : t('addresses.loadError')));
  }, [t]);
  useEffect(load, [load]);

  function resetForm() {
    setEditingId(null);
    setCustomName('');
    setStreet('');
    setHouse('');
    setApartment('');
    setComment('');
    setPoint(null);
    autoFilled.current = { street: '', house: '' };
  }

  function openNew(k: AddressKind) {
    resetForm();
    setKind(k);
    setError(null);
    setShowForm(true);
  }

  function openEdit(addr: SavedAddress) {
    const k = addressKind(addr.label);
    resetForm();
    setEditingId(addr.id);
    setKind(k);
    setCustomName(k === 'other' ? (addr.label ?? '') : '');
    setStreet(addr.street ?? '');
    setHouse(addr.house ?? '');
    setApartment(addr.apartment ?? '');
    setComment(addr.comment ?? '');
    setPoint(addr.latitude != null && addr.longitude != null ? { lat: addr.latitude, lng: addr.longitude } : null);
    setError(null);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    resetForm();
  }

  useEffect(() => {
    const requested = params.new;
    if (requested === 'home' || requested === 'work' || requested === 'other') openNew(requested);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.new]);

  useEffect(() => {
    if (showForm) setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, formY.current - 12), animated: true }), 120);
  }, [showForm, editingId]);

  async function saveAddress() {
    if (!point) return setError(t('addresses.needPoint'));
    setSaving(true);
    setError(null);
    try {
      const body = {
        label: labelFor(kind),
        street: street.trim() || t('addresses.pointOnMap'),
        house: house.trim(),
        apartment: apartment.trim(),
        comment: comment.trim(),
        latitude: point.lat,
        longitude: point.lng,
      };
      if (editingId) await api.patch(`/clients/me/addresses/${editingId}`, body);
      else await api.post('/clients/me/addresses', body);
      closeForm();
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('addresses.addError'));
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    setError(null);
    try {
      await api.delete(`/clients/me/addresses/${id}`);
      if (editingId === id) closeForm();
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('addresses.deleteError'));
    }
  }

  async function setDefault(id: string) {
    setError(null);
    try {
      await api.patch(`/clients/me/addresses/${id}`, { isDefault: true });
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('addresses.addError'));
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: 110 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <BackButton />
          <H style={{ fontSize: 22, letterSpacing: -0.44 }}>{t('addresses.title')}</H>
        </View>
        {error && <Txt style={{ color: '#c62828', fontSize: 13, marginBottom: 12 }}>{error}</Txt>}
        {!addresses ? (
          <Txt muted style={{ fontSize: 13 }}>{t('auth.loading')}</Txt>
        ) : (
          <>
            {addresses.length === 0 && !showForm && <Txt muted style={{ fontSize: 13, marginBottom: 12 }}>{t('addresses.empty')}</Txt>}
            {addresses.map((addr) => (
              <Card key={addr.id}>
                <Row>
                  <Txt weight={600} style={{ flexShrink: 1 }}>
                    {addressIcon(addr.label)} {addr.label || addr.street || t('addresses.title')}
                  </Txt>
                  {addr.isDefault && (
                    <View style={{ paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: c.okBg }}>
                      <Text style={[{ fontSize: 12, color: c.accent }, w(700)]}>{t('addresses.default')}</Text>
                    </View>
                  )}
                </Row>
                <Txt muted style={{ fontSize: 13, marginVertical: 4 }}>
                  {[addr.street, addr.house, addr.apartment ? `${t('addresses.aptShort')} ${addr.apartment}` : null, addr.comment].filter(Boolean).join(', ')}
                </Txt>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  <SecondaryButton title={t('addresses.edit')} onPress={() => openEdit(addr)} />
                  {!addr.isDefault && <SecondaryButton title={t('addresses.setDefault')} onPress={() => setDefault(addr.id)} />}
                  <SecondaryButton title={t('addresses.delete')} onPress={() => remove(addr.id)} />
                </View>
              </Card>
            ))}

            {showForm ? (
              <View onLayout={(e) => (formY.current = e.nativeEvent.layout.y)}>
                <Card>
                  <Text style={[heading, { fontSize: 16, color: c.ink, marginBottom: 10 }]}>{editingId ? t('addresses.editTitle') : t('addresses.newTitle')}</Text>
                  <Text style={[{ fontSize: 12, letterSpacing: 1.2, color: c.muted, marginBottom: 6 }, w(800)]}>{t('addresses.kindTitle').toUpperCase()}</Text>
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    {(['home', 'work', 'other'] as const).map((k) => (
                      <Press
                        key={k}
                        sink={0.96}
                        onPress={() => setKind(k)}
                        style={{ paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: kind === k ? c.accent : c.line, backgroundColor: kind === k ? c.accentSoft : c.card }}
                      >
                        <Text style={[{ fontSize: 13, color: kind === k ? c.accent : c.ink }, w(800)]}>
                          {k === 'home' ? '🏠' : k === 'work' ? '💼' : '📍'} {t(k === 'home' ? 'addresses.home' : k === 'work' ? 'addresses.work' : 'addresses.other')}
                        </Text>
                      </Press>
                    ))}
                  </View>
                  {kind === 'other' && (
                    <TextInput
                      value={customName}
                      onChangeText={setCustomName}
                      placeholder={t('addresses.customName')}
                      placeholderTextColor={c.muted}
                      maxLength={60}
                      style={[field, { marginTop: 8 }]}
                    />
                  )}
                  <View style={{ marginTop: 12 }}>
                    <LocationPicker value={point} onChange={onPointPicked} />
                  </View>
                  {point && (
                    <>
                      <Text style={[{ fontSize: 12, letterSpacing: 1.2, color: c.muted, marginTop: 12, marginBottom: 6 }, w(800)]}>{t('addresses.foundAddress').toUpperCase()}</Text>
                      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                        <TextInput value={street} onChangeText={setStreet} placeholder={t('addresses.street')} placeholderTextColor={c.muted} style={[field, { flex: 3 }]} />
                        <TextInput value={house} onChangeText={setHouse} placeholder={t('addresses.house')} placeholderTextColor={c.muted} style={[field, { flex: 1 }]} />
                        <TextInput value={apartment} onChangeText={setApartment} placeholder={t('addresses.apartment')} placeholderTextColor={c.muted} style={[field, { flex: 1 }]} />
                      </View>
                      <TextInput value={comment} onChangeText={setComment} placeholder={t('addresses.commentLabel')} placeholderTextColor={c.muted} style={[field, { marginBottom: 10 }]} />
                    </>
                  )}
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: point ? 0 : 12 }}>
                    <PrimaryButton title={editingId ? t('addresses.save') : t('addresses.add')} disabled={saving || !point} onPress={saveAddress} style={{ flex: 1, width: 'auto' }} />
                    <SecondaryButton title={t('addresses.cancel')} onPress={closeForm} style={{ justifyContent: 'center' }} />
                  </View>
                </Card>
              </View>
            ) : (
              <SecondaryButton title={`+ ${t('addresses.add')}`} style={{ width: '100%' }} onPress={() => openNew('home')} />
            )}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
