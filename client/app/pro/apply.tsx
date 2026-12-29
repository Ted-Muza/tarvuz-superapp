import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { ApiError } from '@/go/lib/api';
import { useCity } from '@/go/lib/city';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';
import { cat, CATEGORIES, ExecKind, isSpecial, kindName, marketApi } from '@/market';
import { Body, Button, ErrorText, Field, Label, Screen } from '@/ui';
import { Text } from 'react-native';

const KINDS: ExecKind[] = ['USTA', 'YUK', 'TEXNIKA', 'TRIP'];

/** The executor's form: who he is and what he does. A new form, or a change of services, waits for the operator's check. */
export default function Apply() {
  const { c } = useTheme();
  const { cityId } = useCity();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [name, setName] = useState('');
  const [about, setAbout] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [kinds, setKinds] = useState<ExecKind[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The specialities the server knows. A newer speciality (Father Frost, a sober driver, a jump start) is offered only when
  // the server lists it: an older server would drop it without a word and the profile would be saved without it.
  const [known, setKnown] = useState<Record<string, string[]> | null>(null);
  const offered = (k: ExecKind) => CATEGORIES[k].filter((key) => (known ? (known[k] ?? []).includes(key) : !isSpecial(key)));

  useEffect(() => {
    marketApi.categories().then((list) => list && typeof list === 'object' && setKnown(list)).catch(() => {});
    marketApi
      .profile()
      .then((p) => {
        if (!p) return;
        setName(p.name);
        setAbout(p.about ?? '');
        setVehicle(p.vehicle ?? '');
        setKinds(p.kinds);
        setCategories(p.categories);
      })
      .catch(() => {});
  }, []);

  const toggleKind = (k: ExecKind) => {
    const on = kinds.includes(k);
    setKinds(on ? kinds.filter((x) => x !== k) : [...kinds, k]);
    // Intercity has one speciality; the others are picked below.
    if (k === 'TRIP') setCategories(on ? categories.filter((x) => x !== 'trip') : [...new Set([...categories, 'trip'])]);
    else if (on) setCategories(categories.filter((x) => !CATEGORIES[k].includes(x) || KINDS.some((o) => o !== k && kinds.includes(o) && CATEGORIES[o].includes(x))));
  };
  const toggleCat = (key: string) => setCategories(categories.includes(key) ? categories.filter((x) => x !== key) : [...categories, key]);

  const save = async () => {
    if (name.trim().length < 2) return setError(L('Ismingizni kiriting', 'Укажите имя'));
    if (!kinds.length) return setError(L('Kamida bitta xizmatni tanlang', 'Выберите хотя бы одну услугу'));
    const wanted = [...new Set(kinds.flatMap((k) => offered(k)))];
    const picked = categories.filter((x) => wanted.includes(x));
    for (const k of kinds) if (!offered(k).some((x) => picked.includes(x))) return setError(`${kindName(k, ru)}: ${L('yo‘nalishni tanlang', 'выберите специализацию')}`);
    if ((kinds.includes('YUK') || kinds.includes('TEXNIKA') || kinds.includes('TRIP')) && vehicle.trim().length < 3) return setError(L('Mashina yoki texnikani yozing', 'Укажите машину или технику'));
    setBusy(true);
    setError(null);
    try {
      await marketApi.saveProfile({ name: name.trim(), kinds, categories: picked, ...(about.trim() ? { about: about.trim() } : {}), ...(vehicle.trim() ? { vehicle: vehicle.trim() } : {}), ...(cityId ? { cityId } : {}) });
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');
    } finally {
      setBusy(false);
    }
  };

  const chip = (on: boolean) => ({ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14, backgroundColor: on ? c.crust : c.surface });

  return (
    <Screen>
      <Stack.Screen options={{ title: L('Ijrochi anketasi', 'Анкета исполнителя') }} />
      <Field placeholder={L('Ism (mijozlarga ko‘rinadi)', 'Имя (его видят клиенты)')} value={name} onChangeText={setName} maxLength={60} />
      <Label>{L('Qaysi xizmatlar', 'Какие услуги')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {KINDS.map((k) => (
          <Press key={k} onPress={() => toggleKind(k)} style={chip(kinds.includes(k))}>
            <Text style={[{ color: kinds.includes(k) ? '#fff' : c.ink, fontSize: 14 }, w(700)]}>{kindName(k, ru)}</Text>
          </Press>
        ))}
      </View>
      {kinds.filter((k) => k !== 'TRIP').map((k) => (
        <View key={k} style={{ gap: 6 }}>
          <Label>{kindName(k, ru)}</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {offered(k).map((key) => (
              <Press key={key} onPress={() => toggleCat(key)} style={chip(categories.includes(key))}>
                <Text style={[{ color: categories.includes(key) ? '#fff' : c.ink, fontSize: 14 }, w(700)]}>{cat(key, ru)}</Text>
              </Press>
            ))}
          </View>
        </View>
      ))}
      <Field placeholder={L('Mashina / texnika va raqami (masalan: Labo 01 A 123 BC)', 'Машина / техника и номер (например: Labo 01 A 123 BC)')} value={vehicle} onChangeText={setVehicle} maxLength={80} />
      <Field placeholder={L('O‘zingiz haqingizda: tajriba, nima qilasiz', 'О себе: опыт, что делаете')} value={about} onChangeText={setAbout} maxLength={500} multiline style={{ height: 100, paddingTop: 14, textAlignVertical: 'top' }} />
      <Body muted>{L('Anketani operator tekshiradi. Tasdiqlangach buyurtmalar ko‘rinadi.', 'Анкету проверит оператор. После одобрения вы увидите заказы.')}</Body>
      <ErrorText>{error}</ErrorText>
      <Button title={L('Yuborish', 'Отправить')} onPress={save} busy={busy} />
    </Screen>
  );
}
