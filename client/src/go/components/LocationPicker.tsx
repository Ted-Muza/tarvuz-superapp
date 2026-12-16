import { useEffect, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { api } from '@/go/lib/api';
import { mapStart, useCity } from '@/go/lib/city';
import { useLocale } from '@/go/lib/i18n';
import { getUserPosition, PositionError } from '@/go/lib/position';
import { useTheme } from '@/go/lib/theme-context';
import { PinIcon } from '@/go/ui/icons';
import { Press, Txt } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';
import WebMap from './WebMap';

const BUKA_CENTER: [number, number] = [40.8112, 69.2062];
const BUKA_ZOOM = 14;

export interface PickedPlace {
  street?: string;
  house?: string;
  text?: string;
  chosen?: boolean;
}

interface PlaceHit {
  id: string;
  name: string;
  note?: string | null;
  latitude: number;
  longitude: number;
}

/** Reverse geocoding through OpenStreetMap's Nominatim — best effort, the client can always type the street. */
async function reverseGeocode(lat: number, lng: number, lang: string): Promise<PickedPlace | undefined> {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}&accept-language=${lang}`, {
      headers: { 'User-Agent': 'TarvuzGo-app/2.0 (+https://tarvuzgo.uz)' },
    });
    if (!res.ok) return undefined;
    const data = await res.json();
    const a = data.address ?? {};
    const street = a.road || a.pedestrian || a.footway || a.neighbourhood || a.suburb || undefined;
    const house = a.house_number || undefined;
    const text = [street, house].filter(Boolean).join(', ') || (data.display_name ? String(data.display_name).split(',').slice(0, 2).join(',') : undefined);
    return { street, house, text };
  } catch {
    return undefined;
  }
}

/** components/LocationPicker.tsx — search a saved place, "my location", or tap the map / drag the pin. */
export default function LocationPicker({
  value,
  onChange,
  height = 260,
}: {
  value: { lat: number; lng: number } | null;
  onChange: (lat: number, lng: number, place?: PickedPlace) => void;
  height?: number;
}) {
  const { t, locale } = useLocale();
  const { c } = useTheme();
  const { city, cityId, lastPosition } = useCity();
  const start = mapStart(city, lastPosition) ?? { center: BUKA_CENTER, zoom: BUKA_ZOOM };
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const [focus, setFocus] = useState(0);
  const searchSeq = useRef(0);
  const justChose = useRef(false);

  useEffect(() => {
    if (justChose.current) {
      justChose.current = false;
      return;
    }
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      return;
    }
    const mine = ++searchSeq.current;
    const timer = setTimeout(() => {
      api
        .get<PlaceHit[]>(`/places/search?q=${encodeURIComponent(q)}${cityId ? `&cityId=${encodeURIComponent(cityId)}` : ''}`)
        .then((list) => mine === searchSeq.current && setHits(list))
        .catch(() => mine === searchSeq.current && setHits([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [query, cityId]);

  function choosePlace(place: PlaceHit) {
    justChose.current = true;
    setQuery(place.name);
    setHits([]);
    setMessage(null);
    setFocus((f) => f + 1);
    onChangeRef.current(place.latitude, place.longitude, { street: place.name, house: '', text: place.note ? `${place.name}, ${place.note}` : place.name, chosen: true });
  }

  async function pick(lat: number, lng: number) {
    onChangeRef.current(lat, lng);
    const place = await reverseGeocode(lat, lng, locale === 'uz' ? 'uz' : 'ru');
    if (place) onChangeRef.current(lat, lng, place);
  }

  async function locate() {
    setLocating(true);
    setMessage(null);
    try {
      const { lat, lng } = await getUserPosition();
      setFocus((f) => f + 1);
      pick(lat, lng);
    } catch (e) {
      const kind = e instanceof PositionError ? e.kind : 'failed';
      setMessage(kind === 'unsupported' ? t('map.unsupported') : kind === 'denied' ? t('map.denied') : t('map.failed'));
    } finally {
      setLocating(false);
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <View>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('map.searchPlace')}
          placeholderTextColor={c.muted}
          returnKeyType="search"
          style={[{ padding: 12, borderRadius: 12, borderWidth: 1, borderColor: c.border, fontSize: 15, color: c.ink, backgroundColor: c.card }, w(600)]}
        />
        {hits.length > 0 && (
          <View style={{ marginTop: 4, backgroundColor: c.bg, borderWidth: 1, borderColor: c.line, borderRadius: 12, overflow: 'hidden', elevation: 6, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 12 }}>
            {hits.map((h) => (
              <Press key={h.id} onPress={() => choosePlace(h)} style={{ paddingVertical: 10, paddingHorizontal: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <PinIcon size={14} color={c.ink} />
                  <Txt weight={800} style={{ fontSize: 14 }}>{h.name}</Txt>
                </View>
                {!!h.note && <Txt muted style={{ fontSize: 12 }}>{h.note}</Txt>}
              </Press>
            ))}
          </View>
        )}
      </View>
      {!value && <Txt muted style={{ fontSize: 12, marginTop: -4 }}>{t('map.searchPlaceHint')}</Txt>}
      <Press onPress={locate} disabled={locating} style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: c.accentBright }}>
        <Text style={[{ color: '#fff', fontSize: 13 }, w(800)]}>📍 {locating ? t('map.locating') : t('map.useMyLocation')}</Text>
      </Press>
      {message && <Txt style={{ color: c.hotInk, fontSize: 13 }}>{message}</Txt>}
      <WebMap
        style={{ height }}
        onPick={pick}
        state={{
          center: value ? [value.lat, value.lng] : start.center,
          zoom: value ? 17 : start.zoom,
          markers: value ? [{ id: 'pin', lat: value.lat, lng: value.lng, kind: 'pin', draggable: true }] : [],
          focus,
        }}
      />
      <Txt muted style={{ fontSize: 12 }}>{value ? t('map.adjustHint') : t('map.tapHint')}</Txt>
    </View>
  );
}
