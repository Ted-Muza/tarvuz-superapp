import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, Modal, ScrollView, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError } from '@/kuryer/api';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Card, H, PrimaryButton, Press, SecondaryButton, Txt } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';

export type TransportTarget = 'CAR' | 'MOTORCYCLE' | 'BICYCLE';
type PhotoKey = 'vehicle' | 'license' | 'techPassport' | 'vehicleFront' | 'vehicleBack' | 'vehicleSide';
type Picked = { uri: string; name: string; type: string };
type RequestRow = { id: string; vehicle?: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; note: string | null; createdAt: string } | null;

/** The photos each transport needs — mirrors VEHICLE_CHANGE_PHOTOS on the server; the last two car photos are optional. */
const FIELDS: Record<TransportTarget, PhotoKey[]> = {
  CAR: ['vehicleFront', 'license', 'techPassport', 'vehicleBack', 'vehicleSide'],
  MOTORCYCLE: ['vehicle'],
  BICYCLE: ['vehicle'],
};
const OPTIONAL: PhotoKey[] = ['vehicleBack', 'vehicleSide'];

const TEXT = {
  uz: {
    CAR: "Avtomobilga o'tish",
    MOTORCYCLE: "Skuterga o'tish",
    BICYCLE: "Velosipedga o'tish",
    hint: "Yangi transportingiz rasmini yuboring. Administrator tekshirib tasdiqlaydi yoki sababini yozib rad etadi. Tasdiqlanguncha hozirgi transportingiz o'zgarmaydi.",
    hintCar: "Avtomobil rasmini va hujjatlaringizni yuboring. Administrator tekshirib tasdiqlaydi yoki sababini yozib rad etadi. Tasdiqlanguncha hozirgi transportingiz o'zgarmaydi.",
    vehicle: 'Transport rasmi',
    vehicleFront: 'Avtomobil — old tomoni (raqami ko‘rinsin)',
    license: 'Haydovchilik guvohnomasi',
    techPassport: 'Tex pasport',
    vehicleBack: 'Avtomobil — orqa tomoni',
    vehicleSide: 'Avtomobil — yon tomoni',
    optional: 'ixtiyoriy',
    add: '📷 Rasm tanlash',
    change: "O'zgartirish",
    send: 'Ariza yuborish',
    sending: 'Yuborilmoqda…',
    back: 'Orqaga',
    pending: "arizangiz ko'rib chiqilmoqda",
    pendingWait: "Oldingi arizangiz hali ko'rib chiqilmoqda. Javobni kuting — keyin yangisini yuborishingiz mumkin.",
    rejected: 'arizasi rad etildi',
    required: 'Barcha kerakli rasmlarni tanlang',
    failed: "Arizani yuborib bo'lmadi",
    sent: "Ariza yuborildi. Administrator ko'rib chiqadi.",
    perm: 'Galereyaga ruxsat kerak',
  },
  ru: {
    CAR: 'Переход на автомобиль',
    MOTORCYCLE: 'Переход на скутер',
    BICYCLE: 'Переход на велосипед',
    hint: 'Отправьте фото нового транспорта. Администратор проверит и одобрит или откажет с указанием причины. До одобрения ваш транспорт не меняется.',
    hintCar: 'Отправьте фото автомобиля и документы. Администратор проверит и одобрит или откажет с указанием причины. До одобрения ваш транспорт не меняется.',
    vehicle: 'Фото транспорта',
    vehicleFront: 'Автомобиль спереди (виден номер)',
    license: 'Водительские права',
    techPassport: 'Техпаспорт',
    vehicleBack: 'Автомобиль сзади',
    vehicleSide: 'Автомобиль сбоку',
    optional: 'необязательно',
    add: '📷 Выбрать фото',
    change: 'Изменить',
    send: 'Отправить заявку',
    sending: 'Отправляем…',
    back: 'Назад',
    pending: 'заявка рассматривается',
    pendingWait: 'Ваша прошлая заявка ещё рассматривается. Дождитесь ответа — потом можно отправить новую.',
    rejected: 'заявка отклонена',
    required: 'Выберите все нужные фото',
    failed: 'Не удалось отправить заявку',
    sent: 'Заявка отправлена. Администратор её рассмотрит.',
    perm: 'Нужен доступ к галерее',
  },
};

const isTarget = (v: unknown): v is TransportTarget => v === 'CAR' || v === 'MOTORCYCLE' || v === 'BICYCLE';

/**
 * Profile → "Transportim": a courier cannot just tap another transport (only walking is free). Tapping one opens this request in
 * its own screen: photos of the new transport (a car also the driving licence and the technical passport) — his name and number
 * are known already. Staff approve (his transport changes) or reject with a reason shown in the profile.
 */
export default function CarRequest({
  open,
  target,
  onClose,
  onApproved,
}: {
  open: boolean;
  /** The transport the courier tapped; the screen is shown while `open` and a target is set. */
  target?: TransportTarget;
  onOpen?: () => void;
  onClose: () => void;
  onApproved?: () => void;
  defaultName?: string;
  defaultPhone?: string;
}) {
  const { locale } = useLocale();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const L = TEXT[locale === 'uz' ? 'uz' : 'ru'];
  const [row, setRow] = useState<RequestRow | undefined>(undefined);
  const [photos, setPhotos] = useState<Partial<Record<PhotoKey, Picked>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentNote, setSentNote] = useState(false);

  // the parent may pass a new function on every render: kept in a ref so it never restarts the request
  const approvedRef = useRef(onApproved);
  approvedRef.current = onApproved;

  const load = useCallback(() => {
    api
      .get<RequestRow>('/courier-applications/me')
      .then((r) => {
        setRow(r ?? null);
        if (r?.status === 'APPROVED') approvedRef.current?.();
      })
      .catch(() => setRow(null));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // a new screen starts empty: every change of transport sends fresh photos
  useEffect(() => {
    if (open) {
      setPhotos({});
      setError(null);
    }
  }, [open, target]);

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
    if (!target) return;
    setError(null);
    const fields = FIELDS[target];
    if (fields.some((k) => !OPTIONAL.includes(k) && !photos[k])) return setError(L.required);
    setBusy(true);
    try {
      const form = new FormData();
      form.append('vehicle', target);
      for (const k of fields) if (photos[k]) form.append(k, photos[k] as any);
      await api.postForm('/courier-applications/vehicle-change', form);
      setPhotos({});
      setSentNote(true);
      onClose();
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : L.failed);
    } finally {
      setBusy(false);
    }
  }

  const pending = row?.status === 'PENDING';
  const rowVehicle = row?.vehicle;
  const rowTitle = isTarget(rowVehicle) ? L[rowVehicle] : L.CAR;
  const visible = open && !!target;

  return (
    <View style={{ gap: 6 }}>
      {pending && (
        <Txt weight={700} style={{ fontSize: 13, color: c.accent }}>
          ⏳ {rowTitle}: {L.pending}
        </Txt>
      )}
      {!pending && sentNote && <Txt style={{ fontSize: 13, color: c.accent }}>✅ {L.sent}</Txt>}
      {row?.status === 'REJECTED' && (
        <Txt style={{ fontSize: 13, color: c.hotInk }}>
          ✖ {rowTitle}: {L.rejected}
          {row.note ? ' — ' + row.note : ''}
        </Txt>
      )}

      <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
        <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 }}>
            <Press
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={L.back}
              style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={[{ color: c.ink, fontSize: 22, lineHeight: 26, marginTop: -2 }, w(700)]}>←</Text>
            </Press>
            <H style={{ flex: 1, fontSize: 18, textAlign: 'center', marginRight: 42 }}>{target ? L[target] : ''}</H>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 + insets.bottom }} keyboardShouldPersistTaps="handled">
            {pending ? (
              <Card>
                <Txt style={{ fontSize: 14, marginBottom: 14 }}>⏳ {L.pendingWait}</Txt>
                <SecondaryButton title={L.back} onPress={onClose} />
              </Card>
            ) : target ? (
              <Card>
                <Txt muted style={{ fontSize: 13, marginBottom: 14 }}>{target === 'CAR' ? L.hintCar : L.hint}</Txt>
                {FIELDS[target].map((k) => {
                  const p = photos[k];
                  return (
                    <View key={k} style={{ marginBottom: 14 }}>
                      <Txt weight={700} style={{ marginBottom: 6 }}>
                        {L[k]}
                        {OPTIONAL.includes(k) ? <Txt muted style={{ fontSize: 12 }}>{'  (' + L.optional + ')'}</Txt> : null}
                      </Txt>
                      <Press
                        onPress={() => pick(k)}
                        style={{ height: 150, borderRadius: 12, borderWidth: 1.5, borderStyle: p ? 'solid' : 'dashed', borderColor: p ? c.accentBright : c.border, backgroundColor: c.surface, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
                      >
                        {p ? <Image source={{ uri: p.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <Txt weight={700} style={{ color: c.accent }}>{L.add}</Txt>}
                      </Press>
                      {p && <SecondaryButton title={L.change} onPress={() => pick(k)} style={{ marginTop: 6 }} />}
                    </View>
                  );
                })}
                {error && <Txt style={{ color: c.hotInk, fontSize: 13, marginBottom: 10 }}>{error}</Txt>}
                <PrimaryButton title={busy ? L.sending : L.send} disabled={busy} onPress={submit} />
                <SecondaryButton title={L.back} onPress={onClose} disabled={busy} style={{ marginTop: 10 }} />
              </Card>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
