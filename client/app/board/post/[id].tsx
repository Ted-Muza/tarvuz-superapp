import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Dimensions, Linking, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { boardApi, BoardPost, categoryName, dateText, kindTitle, priceText } from '@/board';
import { ApiError, assetUrl } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { font, w } from '@/go/ui/theme';
import { Body, Button, Card, ErrorText, Label, Screen } from '@/ui';

/** One post of the town board: photos, text, the author's phone if he showed it; a reader can report it or block its author. */
export default function BoardPostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const { client } = useAuth();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [post, setPost] = useState<BoardPost | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const width = Dimensions.get('window').width - 32;

  useEffect(() => {
    boardApi
      .one(id)
      .then(setPost)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка'));
  }, [id]);

  const needLogin = () => router.push({ pathname: '/login', params: { next: `/board/post/${id}` } });
  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');

  const report = () => {
    if (!client) return needLogin();
    const send = (reason: string) =>
      boardApi
        .report(id, reason)
        .then(() => setNote(L('Shikoyat yuborildi, operator tekshiradi', 'Жалоба отправлена, оператор проверит')))
        .catch(fail);
    Alert.alert(L('Shikoyat sababi', 'Причина жалобы'), undefined, [
      { text: L('Yolg‘on yoki firibgarlik', 'Обман или мошенничество'), onPress: () => send('fraud') },
      { text: L('Haqorat yoki nomaqbul', 'Оскорбление или неприемлемое'), onPress: () => send('offensive') },
      { text: L('Spam', 'Спам'), onPress: () => send('spam') },
      { text: L('Bekor', 'Отмена'), style: 'cancel' },
    ]);
  };

  const block = () => {
    if (!client) return needLogin();
    Alert.alert(L('Muallifni bloklash', 'Заблокировать автора'), L('Uning yozuvlari sizga boshqa ko‘rinmaydi.', 'Его записи больше не будут вам показываться.'), [
      { text: L('Bekor', 'Отмена'), style: 'cancel' },
      { text: L('Bloklash', 'Заблокировать'), style: 'destructive', onPress: () => boardApi.blockAuthor(id).then(() => router.back()).catch(fail) },
    ]);
  };

  if (!post)
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        {error ? <ErrorText>{error}</ErrorText> : <ActivityIndicator color={c.accent} style={{ marginTop: 30 }} />}
      </Screen>
    );

  return (
    <Screen>
      <Stack.Screen options={{ title: kindTitle(post.kind, ru) }} />
      {post.photos.length > 0 && (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ borderRadius: 22 }}>
          {post.photos.map((src) => (
            <Image key={src} source={{ uri: assetUrl(src) }} style={{ width, height: width * 0.75, backgroundColor: c.surface }} contentFit="cover" />
          ))}
        </ScrollView>
      )}
      <View style={{ gap: 6 }}>
        <Text style={{ color: c.ink, fontFamily: font.h800, fontSize: 20, lineHeight: 27 }}>{post.title}</Text>
        {post.kind === 'LISTING' && <Text style={{ color: c.accent, fontFamily: font.h800, fontSize: 18 }}>{priceText(post.price, ru)}</Text>}
        <Label>{[categoryName(post.kind, post.category, ru), dateText(post.publishedAt, ru), post.authorName].filter(Boolean).join(' · ')}</Label>
      </View>
      <Card>
        <Text style={[{ color: c.ink, fontSize: 15.5, lineHeight: 23 }, w(500)]}>{post.body}</Text>
      </Card>
      {!!post.phone && <Button title={`${L('Qo‘ng‘iroq qilish', 'Позвонить')} · ${post.phone}`} onPress={() => Linking.openURL(`tel:${post.phone}`)} />}
      {post.kind === 'LISTING' && !post.phone && <Body muted>{L('Muallif telefonini ko‘rsatmagan.', 'Автор не показал телефон.')}</Body>}
      <ErrorText>{error}</ErrorText>
      {!!note && <Body muted>{note}</Body>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title={L('Shikoyat', 'Пожаловаться')} kind="ghost" onPress={report} style={{ flex: 1 }} />
        {!!post.authorKey && <Button title={L('Bloklash', 'Заблокировать')} kind="ghost" onPress={block} style={{ flex: 1 }} />}
      </View>
    </Screen>
  );
}
