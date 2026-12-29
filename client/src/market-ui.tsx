import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { boardApi } from '@/board';
import { api, ApiError, assetUrl } from '@/go/lib/api';
import { useCity } from '@/go/lib/city';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';
import { useL } from './l';
import { Field, Label } from './ui';

/** A row of choices; one is on. */
export function Chips<T extends string | number>({ items, value, onChange }: { items: [T, string][]; value: T | null; onChange: (v: T) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {items.map(([key, name]) => {
        const on = key === value;
        return (
          <Press key={String(key)} onPress={() => onChange(key)} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14, backgroundColor: on ? c.crust : c.surface }}>
            <Text style={[{ color: on ? '#fff' : c.ink, fontSize: 14 }, w(700)]}>{name}</Text>
          </Press>
        );
      })}
    </View>
  );
}

export type Spot = { text: string; lat?: number; lng?: number };

/**
 * An address: typed by hand, or picked from the town's places as the client types (then it has a point on the map, which
 * the freight price needs), or the phone's own location. Typing after a pick drops the point — it no longer describes the text.
 */
export function AddressField({ label, value, onChange, withLocation }: { label: string; value: Spot; onChange: (s: Spot) => void; withLocation?: boolean }) {
  const { c } = useTheme();
  const L = useL();
  const { cityId } = useCity();
  const [hints, setHints] = useState<{ id: string; name: string; note?: string | null; latitude: number; longitude: number }[]>([]);
  const [locating, setLocating] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const type = (text: string) => {
    onChange({ text });
    if (timer.current) clearTimeout(timer.current);
    if (text.trim().length < 2) return setHints([]);
    timer.current = setTimeout(() => {
      api
        .get<typeof hints>(`/places/search?q=${encodeURIComponent(text.trim())}${cityId ? `&cityId=${encodeURIComponent(cityId)}` : ''}&limit=4`)
        .then((list) => setHints(Array.isArray(list) ? list : []))
        .catch(() => setHints([]));
    }, 350);
  };

  const here = async () => {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') return;
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      onChange({ text: value.text.trim() || L('Mening joylashuvim', 'Моё местоположение'), lat: pos.coords.latitude, lng: pos.coords.longitude });
      setHints([]);
    } catch {
      // no location: the typed address is enough
    } finally {
      setLocating(false);
    }
  };

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Label>{label}</Label>
        {withLocation && (
          <Press onPress={locating ? undefined : here} hitSlop={8}>
            {locating ? <ActivityIndicator color={c.accent} size="small" /> : <Text style={[{ color: c.accent, fontSize: 13 }, w(800)]}>{value.lat != null ? L('✓ Nuqta belgilandi', '✓ Точка отмечена') : L('Joylashuvim', 'Моё местоположение')}</Text>}
          </Press>
        )}
      </View>
      <Field placeholder={L('Ko‘cha, uy yoki joy nomi', 'Улица, дом или название места')} value={value.text} onChangeText={type} maxLength={200} />
      {hints.map((h) => (
        <Press key={h.id} sink={0.99} onPress={() => (onChange({ text: h.name, lat: h.latitude, lng: h.longitude }), setHints([]))} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: c.surface }}>
          <Text style={[{ color: c.ink, fontSize: 14 }, w(700)]}>{h.name}</Text>
          {!!h.note && <Text style={[{ color: c.muted, fontSize: 12.5 }, w(600)]}>{h.note}</Text>}
        </Press>
      ))}
    </View>
  );
}

const DAYS_UZ = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'];
const DAYS_RU = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

/** A day (today and the next six) and an hour — enough for "when should the master come" and "when does the trip leave". */
export function DayHour({ value, onChange, firstHour = 6, dates, step = 60 }: { value: Date | null; onChange: (d: Date) => void; firstHour?: number; /** only these days can be chosen (a season: Father Frost comes on four days) */ dates?: Date[]; /** minutes between the times offered */ step?: 30 | 60 }) {
  const { c } = useTheme();
  const L = useL();
  const ru = L('uz', 'ru') === 'ru';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = dates?.length ? dates : Array.from({ length: 7 }, (_, n) => new Date(today.getTime() + n * 86_400_000));
  const day = value ? new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime() : null;
  /** minutes from midnight */
  const time = value ? value.getHours() * 60 + value.getMinutes() : null;
  const times = Array.from({ length: Math.floor(((23 - firstHour) * 60) / step) + 1 }, (_, n) => firstHour * 60 + n * step);
  const set = (d: number, minutes: number) => {
    const next = new Date(d);
    next.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    onChange(next);
  };
  const dayName = (d: Date) => {
    const diff = Math.round((d.getTime() - today.getTime()) / 86_400_000);
    return diff === 0 ? L('Bugun', 'Сегодня') : diff === 1 ? L('Ertaga', 'Завтра') : (ru ? DAYS_RU : DAYS_UZ)[d.getDay()];
  };
  const pill = (on: boolean) => ({ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, backgroundColor: on ? c.crust : c.surface, alignItems: 'center' as const, minWidth: 52 });
  const label = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {days.map((d, n) => {
          const on = d.getTime() === day;
          return (
            <Press key={n} onPress={() => set(d.getTime(), time ?? Math.min(22, Math.max(firstHour, new Date().getHours() + 2)) * 60)} style={pill(on)}>
              <Text style={[{ color: on ? '#fff' : c.muted, fontSize: 11.5 }, w(700)]}>{dayName(d)}</Text>
              <Text style={[{ color: on ? '#fff' : c.ink, fontSize: 15 }, w(800)]}>{d.getDate()}</Text>
            </Press>
          );
        })}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} contentOffset={{ x: time != null ? Math.max(0, (times.indexOf(time) - 1) * 68) : 0, y: 0 }}>
        {times.map((minutes) => {
          const on = minutes === time && day != null;
          return (
            <Press key={minutes} onPress={() => set(day ?? days[0].getTime(), minutes)} style={pill(on)}>
              <Text style={[{ color: on ? '#fff' : c.ink, fontSize: 14 }, w(800)]}>{label(minutes)}</Text>
            </Press>
          );
        })}
      </ScrollView>
    </View>
  );
}

/**
 * Up to `max` photos, from the gallery or straight from the camera, uploaded as they are picked. A tap on a photo
 * removes it. Whatever goes wrong — no permission, the picker failing, the upload refused — is reported through
 * `onError`, never swallowed: a photo that silently does not attach looks like a feature that is not there.
 */
export function PhotoPicker({ photos, onChange, max = 6, onError }: { photos: string[]; onChange: (p: string[]) => void; max?: number; onError: (e: unknown) => void }) {
  const { c } = useTheme();
  const L = useL();
  const [busy, setBusy] = useState(false);
  const latest = useRef(photos);
  useEffect(() => {
    latest.current = photos;
  }, [photos]);

  const add = async (camera: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (camera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) throw new ApiError(0, L('Kameraga ruxsat berilmagan', 'Нет доступа к камере'));
      }
      const picked = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsMultipleSelection: true, selectionLimit: max - latest.current.length });
      if (picked.canceled) return;
      for (const a of picked.assets.slice(0, max - latest.current.length)) {
        const { imageUrl } = await boardApi.upload(a.uri, a.mimeType === 'image/png' ? 'image/png' : 'image/jpeg');
        latest.current = [...latest.current, imageUrl];
        onChange(latest.current);
      }
    } catch (e) {
      onError(e instanceof ApiError ? new ApiError(e.status, `${L('Rasm yuklanmadi', 'Фото не загрузилось')}: ${e.message}${e.status ? ` (${e.status})` : ''}`) : new ApiError(0, `${L('Rasm yuklanmadi', 'Фото не загрузилось')}: ${String((e as Error)?.message ?? e)}`));
    } finally {
      setBusy(false);
    }
  };

  const button = (title: string, camera: boolean) => (
    <Press onPress={() => add(camera)} style={{ flex: 1, height: 48, borderRadius: 14, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={[{ color: c.accent, fontSize: 14 }, w(800)]}>{title}</Text>
    </Press>
  );

  return (
    <View style={{ gap: 8 }}>
      <Label>{`${L('Rasmlar', 'Фото')} · ${photos.length}/${max}`}</Label>
      {photos.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {photos.map((src) => (
            <Press key={src} onPress={() => onChange(photos.filter((x) => x !== src))}>
              <Image source={{ uri: assetUrl(src) }} style={{ width: 76, height: 76, borderRadius: 14, backgroundColor: c.surface }} contentFit="cover" />
              <View style={{ position: 'absolute', right: 4, top: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontSize: 13, lineHeight: 15 }}>×</Text>
              </View>
            </Press>
          ))}
        </View>
      )}
      {busy ? (
        <View style={{ height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={c.accent} />
        </View>
      ) : (
        photos.length < max && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {button(L('+ Galereyadan', '+ Из галереи'), false)}
            {button(L('+ Suratga olish', '+ Сфотографировать'), true)}
          </View>
        )
      )}
    </View>
  );
}

/** A coloured word for a state. */
export function StatusPill({ text, tone }: { text: string; tone: 'wait' | 'ok' | 'bad' | 'off' }) {
  const { c } = useTheme();
  const [bg, fg] = tone === 'ok' ? [c.okBg, c.accent] : tone === 'wait' ? [c.warnBg, c.warnInk] : tone === 'bad' ? [c.hotBg, c.hotInk] : [c.surface, c.muted];
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: bg }}>
      <Text style={[{ color: fg, fontSize: 12 }, w(800)]}>{text}</Text>
    </View>
  );
}

/** Five stars to tap. */
export function Stars({ onRate }: { onRate: (n: number) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Press key={n} onPress={() => onRate(n)} style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={[{ color: c.accent, fontSize: 16 }, w(800)]}>{n}★</Text>
        </Press>
      ))}
    </View>
  );
}

export function dayHourText(iso: string | null, ru: boolean): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const months = ru ? ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'] : ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
  return `${d.getDate()} ${months[d.getMonth()]}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
