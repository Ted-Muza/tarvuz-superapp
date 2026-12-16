import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { boardApi, dateText, kindTitle, MyBoardPost, priceText } from '@/board';
import { ApiError } from '@/go/lib/api';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { w } from '@/go/ui/theme';
import { Body, Button, Card, ErrorText, Label, Screen } from '@/ui';

/** The client's own classifieds and news with their state: waiting for staff, published, rejected (with the reason), closed. */
export default function BoardMine() {
  const { c } = useTheme();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [posts, setPosts] = useState<MyBoardPost[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка');
  const load = useCallback(() => {
    boardApi.mine().then(setPosts).catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useFocusEffect(load);

  const status: Record<MyBoardPost['status'], [string, string, string]> = {
    PENDING: [L('Tekshiruvda', 'На проверке'), c.warnBg, c.warnInk],
    PUBLISHED: [L('Chiqarilgan', 'Опубликовано'), c.okBg, c.accent],
    REJECTED: [L('Rad etilgan', 'Отклонено'), c.hotBg, c.hotInk],
    CLOSED: [L('Yopilgan', 'Закрыто'), c.surface, c.muted],
  };

  const remove = (p: MyBoardPost) =>
    Alert.alert(L('O‘chirilsinmi?', 'Удалить?'), p.title, [
      { text: L('Bekor', 'Отмена'), style: 'cancel' },
      { text: L('O‘chirish', 'Удалить'), style: 'destructive', onPress: () => boardApi.remove(p.id).then(load).catch(fail) },
    ]);

  return (
    <Screen>
      <Stack.Screen options={{ title: L('Mening yozuvlarim', 'Мои записи') }} />
      <ErrorText>{error}</ErrorText>
      {!posts && !error && <ActivityIndicator color={c.accent} style={{ marginTop: 30 }} />}
      {posts?.length === 0 && <Body muted style={{ textAlign: 'center', marginTop: 30 }}>{L('Hali yozuvlaringiz yo‘q', 'У вас пока нет записей')}</Body>}
      {posts?.map((p) => {
        const [name, bg, fg] = status[p.status];
        return (
          <Card key={p.id} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: bg, borderWidth: p.status === 'CLOSED' ? 1 : 0, borderColor: c.line }}>
                <Text style={[{ color: fg, fontSize: 12 }, w(800)]}>{name}</Text>
              </View>
              <Label>{[kindTitle(p.kind, ru), dateText(p.createdAt, ru)].join(' · ')}</Label>
            </View>
            <Text style={[{ color: c.ink, fontSize: 15.5 }, w(800)]}>{p.title}</Text>
            {p.kind === 'LISTING' && <Body>{priceText(p.price, ru)}</Body>}
            {p.status === 'REJECTED' && !!p.rejectReason && <Body style={{ color: c.hotInk }}>{`${L('Sabab', 'Причина')}: ${p.rejectReason}`}</Body>}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {p.status === 'PUBLISHED' && (
                <>
                  <Button title={L('Ko‘rish', 'Открыть')} kind="ghost" onPress={() => router.push({ pathname: '/board/post/[id]', params: { id: p.id } })} style={{ flex: 1, height: 44, borderWidth: 1, borderColor: c.line }} />
                  <Button title={L('Yopish', 'Закрыть')} kind="ghost" onPress={() => boardApi.close(p.id).then(load).catch(fail)} style={{ flex: 1, height: 44, borderWidth: 1, borderColor: c.line }} />
                </>
              )}
              <Button title={L('O‘chirish', 'Удалить')} kind="danger" onPress={() => remove(p)} style={{ flex: 1, height: 44 }} />
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}
