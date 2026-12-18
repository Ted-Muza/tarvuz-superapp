import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { api, ApiError, assetUrl } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { shortDate } from '@/l';
import { Chips, StatusPill } from '@/market-ui';
import { Body, Button, Card, ErrorText, Field, Label, Screen } from '@/ui';

type Comment = { id: string; text: string; rating: number | null; createdAt: string; authorName: string | null };
type Page = { id: string; name: string; note: string | null; latitude: number; longitude: number; photos: string[]; rating: number | null; ratingCount: number; comments: Comment[] };
type Mine = { text: string; rating: number | null; status: 'PENDING' | 'PUBLISHED' | 'REJECTED' } | null;

/**
 * A place of the town: photos, what people wrote about it, a taxi there in one tap. Anyone reads; a signed-in client
 * writes one comment (with stars if he wants) — others see it after an operator has read it.
 */
export default function PlaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const { client } = useAuth();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [page, setPage] = useState<Page | null>(null);
  const [mine, setMine] = useState<Mine>(null);
  const [text, setText] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : L('Internetni tekshiring', 'Проверьте интернет'));
  const load = useCallback(() => {
    api.get<Page>(`/places/${id}/page`).then(setPage).catch(fail);
    if (client) api.get<Mine>(`/places/${id}/comment`).then((m) => setMine(m || null)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, client]);
  useEffect(load, [load]);

  if (!page)
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        {error ? <ErrorText>{error}</ErrorText> : <ActivityIndicator color={c.accent} style={{ marginTop: 30 }} />}
      </Screen>
    );

  const taxi = () => {
    if (!client) return router.push({ pathname: '/login', params: { next: `/place/${id}` } });
    router.push({ pathname: '/taxi', params: { dstLat: String(page.latitude), dstLon: String(page.longitude), dstText: page.name } });
  };
  const onMap = () => {
    const label = encodeURIComponent(page.name);
    const url = Platform.OS === 'ios' ? `maps:0,0?q=${label}@${page.latitude},${page.longitude}` : `geo:${page.latitude},${page.longitude}?q=${page.latitude},${page.longitude}(${label})`;
    Linking.openURL(url).catch(() => Linking.openURL(`https://www.openstreetmap.org/?mlat=${page.latitude}&mlon=${page.longitude}#map=17/${page.latitude}/${page.longitude}`));
  };
  const startWriting = () => {
    if (!client) return router.push({ pathname: '/login', params: { next: `/place/${id}` } });
    setText(mine?.text ?? '');
    setRating(mine?.rating ?? null);
    setWriting(true);
  };
  const send = async () => {
    if (text.trim().length < 3) return setError(L('Bir-ikki so‘z yozing', 'Напишите пару слов'));
    setBusy(true);
    setError(null);
    try {
      setMine(await api.post<Mine>(`/places/${id}/comment`, { text: text.trim(), ...(rating ? { rating } : {}) }));
      setWriting(false);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    try {
      await api.delete(`/places/${id}/comment`);
      setMine(null);
      setWriting(false);
      load();
    } catch (e) {
      fail(e);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: '' }} />
      {page.photos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {page.photos.map((src) => (
            <Image key={src} source={{ uri: assetUrl(src) }} style={{ width: page.photos.length === 1 ? 340 : 280, height: 200, borderRadius: 20, backgroundColor: c.surface }} contentFit="cover" />
          ))}
        </ScrollView>
      )}
      <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 22 }}>{page.name}</Text>
      {!!page.note && <Body muted>{page.note}</Body>}
      {page.rating != null && <Text style={[{ color: c.accent, fontSize: 15 }, w(800)]}>{`★ ${page.rating} · ${page.ratingCount} ${L('baho', 'оценок')}`}</Text>}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title={L('Taksi chaqirish', 'Вызвать такси')} onPress={taxi} style={{ flex: 1 }} />
        <Button title={L('Xaritada', 'На карте')} kind="ghost" onPress={onMap} />
      </View>

      <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 16, marginTop: 6 }}>{`${L('Fikrlar', 'Отзывы')}${page.comments.length ? ` · ${page.comments.length}` : ''}`}</Text>

      {mine && !writing && (
        <Card style={{ gap: 6, backgroundColor: c.okBg }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label>{L('Sizning fikringiz', 'Ваш отзыв')}</Label>
            <StatusPill
              text={mine.status === 'PENDING' ? L('Tekshirilmoqda', 'На проверке') : mine.status === 'PUBLISHED' ? L('Chop etilgan', 'Опубликован') : L('Rad etilgan', 'Отклонён')}
              tone={mine.status === 'PENDING' ? 'wait' : mine.status === 'PUBLISHED' ? 'ok' : 'bad'}
            />
          </View>
          <Body>{`${mine.rating ? `${'★'.repeat(mine.rating)} ` : ''}${mine.text}`}</Body>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <Press onPress={startWriting} hitSlop={8}>
              <Text style={[{ color: c.accent, fontSize: 13.5 }, w(800)]}>{L('O‘zgartirish', 'Изменить')}</Text>
            </Press>
            <Press onPress={remove} hitSlop={8}>
              <Text style={[{ color: c.hotInk, fontSize: 13.5 }, w(800)]}>{L('O‘chirish', 'Удалить')}</Text>
            </Press>
          </View>
        </Card>
      )}

      {writing ? (
        <Card style={{ gap: 10 }}>
          <Chips items={[1, 2, 3, 4, 5].map((n): [number, string] => [n, `${n}★`])} value={rating} onChange={(n) => setRating(n === rating ? null : n)} />
          <Field placeholder={L('Bu joy haqida nima deysiz?', 'Что скажете об этом месте?')} value={text} onChangeText={setText} maxLength={600} multiline style={{ height: 100, paddingTop: 14, textAlignVertical: 'top' }} />
          <Label>{L('Fikr operator tekshirgach hammaga ko‘rinadi.', 'Отзыв увидят все после проверки оператором.')}</Label>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title={L('Yuborish', 'Отправить')} onPress={send} busy={busy} style={{ flex: 1, height: 48 }} />
            <Button title={L('Bekor', 'Отмена')} kind="ghost" onPress={() => setWriting(false)} style={{ height: 48 }} />
          </View>
        </Card>
      ) : (
        !mine && <Button title={L('Fikr yozish', 'Написать отзыв')} kind="ghost" onPress={startWriting} />
      )}
      <ErrorText>{error}</ErrorText>

      {page.comments.length === 0 && !mine && !writing && <Body muted>{L('Hali fikr yo‘q. Birinchi bo‘lib yozing.', 'Отзывов пока нет. Напишите первым.')}</Body>}
      {page.comments.map((m) => (
        <Card key={m.id} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[{ color: c.ink, fontSize: 14.5 }, w(800)]}>{m.authorName || L('Mijoz', 'Клиент')}</Text>
            <Label>{shortDate(m.createdAt, ru)}</Label>
          </View>
          {m.rating != null && <Text style={{ color: c.accent, fontSize: 13 }}>{'★'.repeat(m.rating)}</Text>}
          <Body>{m.text}</Body>
        </Card>
      ))}
    </Screen>
  );
}
