import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, SearchResult } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { useCity } from '@/go/lib/city';
import { useTheme } from '@/go/lib/theme-context';
import { BackIcon, PinIcon } from '@/go/ui/icons';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { PlacesIcon, ScooterIcon } from '@/icons';
import { useL } from '@/l';
import { AddressHint, taxiApi } from '@/taxiApi';
import { withTaxi } from '@/taxiSession';

/** A named place of the town from the Tarvuz Go places list (markets, schools, pharmacies…): open to everybody, no sign-in. */
type Place = { id: string; name: string; note?: string | null; latitude: number; longitude: number };

/** Kinds of places people look for; a tap searches by that word. */
const PLACES: [uz: string, ru: string][] = [
  ['Dorixona', 'Аптека'],
  ['Bozor', 'Базар'],
  ['Bank', 'Банк'],
  ['Shifoxona', 'Больница'],
  ['Maktab', 'Школа'],
  ['Masjid', 'Мечеть'],
  ['Yoqilg‘i', 'Заправка'],
  ['To‘yxona', 'Тойхона'],
];

/**
 * One search over the whole app: an address becomes a taxi ride there, a dish or a shop opens in delivery.
 * For people who start from what they need, not from choosing a service.
 */
export default function Search() {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const L = useL();
  const { client } = useAuth();
  const { cityId } = useCity();
  const preset = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(preset.q ?? '');
  const [places, setPlaces] = useState<AddressHint[]>([]);
  const [named, setNamed] = useState<Place[]>([]);
  const [found, setFound] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useRef(0);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) {
      setPlaces([]);
      setNamed([]);
      setFound(null);
      setBusy(false);
      return;
    }
    const id = ++run.current;
    setBusy(true);
    const timer = setTimeout(async () => {
      const city = cityId ? `&cityId=${encodeURIComponent(cityId)}` : '';
      const [food, taxi, town] = await Promise.allSettled([
        api.get<SearchResult>(`/partners/search?q=${encodeURIComponent(text)}${city}`),
        client ? withTaxi((t) => taxiApi.addresses(t, text)) : Promise.resolve({ items: [] as AddressHint[] }),
        api.get<Place[]>(`/places/search?q=${encodeURIComponent(text)}${city}&limit=8`),
      ]);
      if (id !== run.current) return;
      setFound(food.status === 'fulfilled' ? food.value : null);
      setPlaces(taxi.status === 'fulfilled' ? taxi.value.items.slice(0, 5) : []);
      setNamed(town.status === 'fulfilled' && Array.isArray(town.value) ? town.value : []);
      setBusy(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [q, cityId, client]);

  /** A place or an address → a taxi ride there (after signing in, if needed). */
  const toTaxi = (lat: number, lon: number, text: string) => {
    if (!client) return router.push({ pathname: '/login', params: { next: '/search' } });
    router.replace({ pathname: '/taxi', params: { dstLat: String(lat), dstLon: String(lon), dstText: text } });
  };

  const partners = found?.partners.slice(0, 5) ?? [];
  const products = found?.products.slice(0, 8) ?? [];
  const typed = q.trim().length >= 2;
  const nothing = typed && !busy && !places.length && !named.length && !partners.length && !products.length;

  const title = (text: string) => <Text style={[{ color: c.muted, fontSize: 12.5, marginTop: 18, marginBottom: 6 }, w(800)]}>{text.toUpperCase()}</Text>;
  const row = (key: string, icon: React.ReactNode, main: string, sub: string, onPress: () => void) => (
    <Press key={key} sink={0.99} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[{ color: c.ink, fontSize: 15 }, w(700)]} numberOfLines={1}>
          {main}
        </Text>
        {!!sub && (
          <Text style={[{ color: c.muted, fontSize: 13 }, w(600)]} numberOfLines={1}>
            {sub}
          </Text>
        )}
      </View>
    </Press>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 }}>
        <Press onPress={() => router.back()} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={L('Orqaga', 'Назад')}>
          <BackIcon color={c.ink} />
        </Press>
        <TextInput
          autoFocus
          value={q}
          onChangeText={setQ}
          placeholder={L('Manzil, taom yoki do‘kon', 'Адрес, блюдо или магазин')}
          placeholderTextColor={c.muted}
          returnKeyType="search"
          style={[{ flex: 1, height: 50, borderRadius: 16, backgroundColor: c.surface, paddingHorizontal: 14, fontSize: 16, color: c.ink }, w(600)]}
        />
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}>
        {!typed && (
          <View style={{ marginTop: 24, gap: 12 }}>
            <Text style={{ fontFamily: font.h800, fontSize: 17, color: c.ink }}>{L('Qayerga boramiz?', 'Куда едем?')}</Text>
            <Text style={[{ color: c.muted, fontSize: 14, lineHeight: 20 }, w(600)]}>
              {L('Manzil yoki joy nomini yozing — taksi chaqiramiz. Taom yoki do‘kon yozsangiz — yetkazamiz.', 'Введите адрес или название места — вызовем такси. Блюдо или магазин — привезём.')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              {PLACES.map((p) => (
                <Press key={p[0]} onPress={() => setQ(L(p[0], p[1]))} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14, backgroundColor: c.surface }}>
                  <Text style={[{ color: c.ink, fontSize: 14 }, w(700)]}>{L(p[0], p[1])}</Text>
                </Press>
              ))}
            </View>
          </View>
        )}
        {busy && <ActivityIndicator color={c.accent} style={{ marginTop: 24 }} />}

        {named.length > 0 && title(L('Joylar', 'Места'))}
        {named.map((p) =>
          row(`n${p.id}`, <PlacesIcon size={24} primary={c.accent} accent={c.coral} detail={c.surface} />, p.name, p.note || L('fotosurat, fikrlar, taksi', 'фото, отзывы, такси'), () => router.push({ pathname: '/place/[id]', params: { id: p.id } })),
        )}

        {places.length > 0 && title(L('Manzillar', 'Адреса'))}
        {places.map((p) =>
          row(`a${p.lat},${p.lon},${p.title}`, <PinIcon color={c.accent} size={18} />, p.title, p.sub, () =>
            toTaxi(p.lat, p.lon, p.title),
          ),
        )}
        {typed && !client && !busy && (
          <Press onPress={() => router.push({ pathname: '/login', params: { next: '/search' } })} style={{ marginTop: 14, padding: 14, borderRadius: 16, backgroundColor: c.okBg }}>
            <Text style={[{ color: c.accent, fontSize: 14 }, w(700)]}>{L('Manzillarni qidirish va taksi uchun kiring', 'Войдите, чтобы искать адреса и вызывать такси')}</Text>
          </Press>
        )}

        {partners.length > 0 && title(L('Joylar', 'Заведения'))}
        {partners.map((p) =>
          row(`p${p.id}`, <ScooterIcon size={24} primary={c.accent} accent={c.coral} detail={c.surface} />, p.name, p.comingSoon ? L('Tez kunda', 'Скоро') : '', () => router.push({ pathname: '/delivery/partners/[id]', params: { id: p.id } })),
        )}

        {products.length > 0 && title(L('Taomlar va mahsulotlar', 'Блюда и товары'))}
        {products.map((p) =>
          row(`d${p.id}${p.branchId}`, <ScooterIcon size={24} primary={c.accent} accent={c.coral} detail={c.surface} />, p.name, `${p.partnerName} · ${Math.round(Number(p.price)).toLocaleString('ru-RU')} so‘m`, () =>
            router.push({ pathname: '/delivery/branches/[id]', params: { id: p.branchId } }),
          ),
        )}

        {nothing && <Text style={[{ color: c.muted, fontSize: 15, marginTop: 28, textAlign: 'center' }, w(600)]}>{L('Hech narsa topilmadi', 'Ничего не найдено')}</Text>}
      </ScrollView>
    </View>
  );
}
