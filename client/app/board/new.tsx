import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Switch, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { boardApi, CATEGORIES, kindFromParam } from '@/board';
import { ApiError, assetUrl } from '@/go/lib/api';
import { useCity } from '@/go/lib/city';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';
import { Body, Button, ErrorText, Field, Label, Screen } from '@/ui';

const MAX_PHOTOS = 6;

/** Writing a classified or a piece of news. It is sent to staff and shown to other people only after they publish it. */
export default function BoardNew() {
  const kind = kindFromParam(useLocalSearchParams<{ kind?: string }>().kind);
  const { c } = useTheme();
  const { cityId } = useCity();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [category, setCategory] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [price, setPrice] = useState('');
  const [showPhone, setShowPhone] = useState(true);
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');

  const addPhotos = async () => {
    setError(null);
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsMultipleSelection: true, selectionLimit: MAX_PHOTOS - photos.length });
    if (picked.canceled) return;
    setUploading(true);
    try {
      for (const a of picked.assets.slice(0, MAX_PHOTOS - photos.length)) {
        const { imageUrl } = await boardApi.upload(a.uri, a.mimeType === 'image/png' ? 'image/png' : 'image/jpeg');
        setPhotos((p) => [...p, imageUrl]);
      }
    } catch (e) {
      fail(e);
    } finally {
      setUploading(false);
    }
  };

  const send = async () => {
    if (!category) return setError(L('Ruknni tanlang', 'Выберите рубрику'));
    if (title.trim().length < 3) return setError(L('Sarlavha yozing', 'Напишите заголовок'));
    if (body.trim().length < 5) return setError(L('Tavsif yozing', 'Напишите описание'));
    const amount = Number(price.replace(/\D/g, ''));
    setBusy(true);
    setError(null);
    try {
      await boardApi.create({
        kind,
        category,
        title: title.trim(),
        body: body.trim(),
        ...(kind === 'LISTING' && price.trim() ? { price: amount } : {}),
        photos,
        showPhone: kind === 'LISTING' && showPhone,
        ...(cityId ? { cityId } : {}),
      });
      setSent(true);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const heading = kind === 'NEWS' ? L('Yangilik', 'Новость') : L('E’lon', 'Объявление');

  if (sent)
    return (
      <Screen>
        <Stack.Screen options={{ title: heading }} />
        <View style={{ padding: 20, borderRadius: 24, backgroundColor: c.okBg, gap: 6, marginTop: 20 }}>
          <Text style={[{ color: c.accent, fontSize: 17 }, w(800)]}>{L('Yuborildi', 'Отправлено')}</Text>
          <Body style={{ color: c.accent }}>{L('Operator tekshirgach, hammaga ko‘rinadi. Holatini «Meniki» bo‘limida ko‘rasiz.', 'После проверки оператором запись увидят все. Статус виден в разделе «Мои».')}</Body>
        </View>
        <Button title={L('Mening yozuvlarim', 'Мои записи')} onPress={() => router.replace('/board/mine')} />
        <Button title={L('Orqaga', 'Назад')} kind="ghost" onPress={() => router.back()} />
      </Screen>
    );

  return (
    <Screen>
      <Stack.Screen options={{ title: heading }} />
      <Label>{L('Rukn', 'Рубрика')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {CATEGORIES[kind].map(([key, uz, r]) => {
          const on = key === category;
          return (
            <Press key={key} onPress={() => setCategory(key)} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14, backgroundColor: on ? c.crust : c.surface }}>
              <Text style={[{ color: on ? '#fff' : c.ink, fontSize: 14 }, w(700)]}>{ru ? r : uz}</Text>
            </Press>
          );
        })}
      </View>

      <Field placeholder={L('Sarlavha', 'Заголовок')} value={title} onChangeText={setTitle} maxLength={100} />
      <Field placeholder={kind === 'NEWS' ? L('Nima bo‘ldi?', 'Что произошло?') : L('Tavsif', 'Описание')} value={body} onChangeText={setBody} maxLength={3000} multiline style={{ height: 130, paddingTop: 14, textAlignVertical: 'top' }} />
      {kind === 'LISTING' && <Field placeholder={L('Narx, so‘m (bo‘sh — kelishilgan)', 'Цена, сум (пусто — договорная)')} value={price} onChangeText={setPrice} keyboardType="number-pad" maxLength={14} />}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {photos.map((src) => (
          <Press key={src} onPress={() => setPhotos((p) => p.filter((x) => x !== src))} accessibilityLabel={L('Rasmni olib tashlash', 'Убрать фото')}>
            <Image source={{ uri: assetUrl(src) }} style={{ width: 76, height: 76, borderRadius: 14, backgroundColor: c.surface }} contentFit="cover" />
            <View style={{ position: 'absolute', right: 4, top: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 13, lineHeight: 15 }}>×</Text>
            </View>
          </Press>
        ))}
        {photos.length < MAX_PHOTOS && (
          <Press onPress={uploading ? undefined : addPhotos} style={{ width: 76, height: 76, borderRadius: 14, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={L('Rasm qo‘shish', 'Добавить фото')}>
            {uploading ? <ActivityIndicator color={c.accent} /> : <Text style={{ color: c.accent, fontSize: 28 }}>+</Text>}
          </Press>
        )}
      </View>

      {kind === 'LISTING' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Body style={{ flex: 1 }}>{L('Telefonimni xaridorlarga ko‘rsatish', 'Показывать мой телефон покупателям')}</Body>
          <Switch value={showPhone} onValueChange={setShowPhone} trackColor={{ true: c.accentBright }} />
        </View>
      )}

      <Body muted>{L('Yozuv operator tekshiruvidan keyin chiqadi.', 'Запись выходит после проверки оператором.')}</Body>
      <ErrorText>{error}</ErrorText>
      <Button title={L('Yuborish', 'Отправить')} onPress={send} busy={busy} />
    </Screen>
  );
}
