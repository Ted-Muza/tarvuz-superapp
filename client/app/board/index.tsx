import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { boardApi, boardMissing, BoardPost, CATEGORIES, categoryName, dateText, kindFromParam, kindTitle, priceText } from '@/board';
import { ApiError, thumbUrl } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { useCity } from '@/go/lib/city';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { MegaphoneIcon, NewsIcon } from '@/icons';
import MainNav from '@/MainNav';
import { Body, Button } from '@/ui';

/** The feed of the town board: classifieds (kind=LISTING) or town news (kind=NEWS). Everything here was published by staff. */
export default function BoardFeed() {
  const kind = kindFromParam(useLocalSearchParams<{ kind?: string }>().kind);
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { client } = useAuth();
  const { cityId } = useCity();
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const L = (uz: string, r: string) => (ru ? r : uz);
  const [category, setCategory] = useState<string | undefined>();
  const [posts, setPosts] = useState<BoardPost[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [state, setState] = useState<'ok' | 'soon' | string>('ok');

  const load = useCallback(
    async (more = false) => {
      try {
        const before = more && posts?.length ? (posts[posts.length - 1].publishedAt ?? undefined) : undefined;
        const res = await boardApi.feed(kind, { category, cityId, before });
        setPosts((old) => (more && old ? [...old, ...res.items] : res.items));
        setHasMore(res.hasMore);
        setState('ok');
      } catch (e) {
        setState(boardMissing(e) ? 'soon' : e instanceof ApiError ? e.message : 'Xatolik · Ошибка');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kind, category, cityId, posts],
  );

  useFocusEffect(
    useCallback(() => {
      setPosts(null);
      boardApi
        .feed(kind, { category, cityId })
        .then((res) => {
          setPosts(res.items);
          setHasMore(res.hasMore);
          setState('ok');
        })
        .catch((e) => setState(boardMissing(e) ? 'soon' : e instanceof ApiError ? e.message : 'Xatolik · Ошибка'));
      if (client) boardApi.blocks().then((b) => setBlocked(b.authorKeys)).catch(() => {});
      else setBlocked([]);
    }, [kind, category, cityId, client]),
  );

  const write = () => {
    const next = `/board/new?kind=${kind}`;
    if (!client) router.push({ pathname: '/login', params: { next } });
    else router.push({ pathname: '/board/new', params: { kind } });
  };

  const visible = (posts ?? []).filter((p) => !p.authorKey || !blocked.includes(p.authorKey));

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      {/* the news of the district is a tab of the bottom bar: it keeps the bar and has no way "back" */}
      <Stack.Screen options={{ title: kindTitle(kind, ru), headerBackVisible: kind !== 'NEWS', animation: kind === 'NEWS' ? 'none' : undefined }} />
      <View style={{ flex: 1 }}>
      {state === 'soon' ? (
        <View style={{ padding: 24, gap: 8, alignItems: 'center', marginTop: 40 }}>
          <Text style={{ fontFamily: font.h800, fontSize: 20, color: c.ink }}>{L('Tez kunda', 'Скоро')}</Text>
          <Body muted style={{ textAlign: 'center' }}>
            {L('Bu bo‘lim server yangilanganidan keyin ochiladi.', 'Раздел откроется после обновления сервера.')}
          </Body>
        </View>
      ) : (
        <>
          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
              {[[undefined, L('Hammasi', 'Все')] as const, ...CATEGORIES[kind].map((x) => [x[0], x[ru ? 2 : 1]] as const)].map(([key, name]) => {
                const on = key === category;
                return (
                  <Press key={key ?? 'all'} onPress={() => setCategory(key)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, backgroundColor: on ? c.crust : c.card }}>
                    <Text style={[{ color: on ? '#fff' : c.ink, fontSize: 13.5 }, w(700)]}>{name}</Text>
                  </Press>
                );
              })}
            </ScrollView>
          </View>
          {state !== 'ok' ? (
            <Body muted style={{ padding: 24, textAlign: 'center' }}>{state}</Body>
          ) : posts === null ? (
            <ActivityIndicator color={c.accent} style={{ marginTop: 30 }} />
          ) : (
            <FlatList
              data={visible}
              keyExtractor={(p) => p.id}
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: (kind === 'NEWS' ? 0 : Math.max(insets.bottom, 48)) + 96, gap: 10 }}
              onEndReached={() => hasMore && load(true)}
              ListEmptyComponent={
                <View style={{ alignItems: 'center', gap: 10, marginTop: 70, paddingHorizontal: 24 }}>
                  <View style={{ width: 96, height: 96, borderRadius: 32, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center' }}>
                    {kind === 'NEWS' ? <NewsIcon size={56} primary={c.accent} accent={c.coral} detail={c.okBg} /> : <MegaphoneIcon size={56} primary={c.accent} accent={c.coral} detail={c.okBg} />}
                  </View>
                  <Text style={{ fontFamily: font.h800, fontSize: 19, color: c.ink, textAlign: 'center' }}>{kind === 'NEWS' ? L('Hali yangilik yo‘q', 'Новостей пока нет') : L('Hali e’lon yo‘q', 'Объявлений пока нет')}</Text>
                  <Text style={[{ color: c.muted, fontSize: 14.5, lineHeight: 20, textAlign: 'center' }, w(600)]}>
                    {kind === 'NEWS' ? L('Shaharda nima bo‘lganini birinchi bo‘lib yozing: yo‘l, svet, tadbir', 'Напишите первым, что случилось в городе: дороги, свет, события') : L('Birinchi bo‘lib e’lon bering — bepul', 'Подайте объявление первым — это бесплатно')}
                  </Text>
                </View>
              }
              renderItem={({ item }) => (
                <Press sink={0.985} onPress={() => router.push({ pathname: '/board/post/[id]', params: { id: item.id } })} style={{ flexDirection: 'row', gap: 12, padding: 12, borderRadius: 20, backgroundColor: c.card }}>
                  {item.photos[0] ? (
                    <Image source={{ uri: thumbUrl(item.photos[0], 92, 92) }} style={{ width: 92, height: 92, borderRadius: 14, backgroundColor: c.line }} contentFit="cover" />
                  ) : null}
                  <View style={{ flex: 1, minWidth: 0, justifyContent: 'space-between', paddingVertical: 2, gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                      <Text style={[{ color: c.ink, fontSize: 15, lineHeight: 20, flex: 1 }, w(800)]} numberOfLines={2}>
                        {item.title}
                      </Text>
                      {kind === 'LISTING' && <Text style={{ color: c.accent, fontFamily: font.h800, fontSize: 14, lineHeight: 20 }}>{priceText(item.price, ru)}</Text>}
                    </View>
                    {/* what the author wrote: for a car this is where its year and mileage are */}
                    {!!item.body && (
                      <Text style={[{ color: c.muted, fontSize: 13.5, lineHeight: 18 }, w(600)]} numberOfLines={2}>
                        {item.body}
                      </Text>
                    )}
                    <Text style={[{ color: c.muted, fontSize: 12 }, w(600)]} numberOfLines={1}>
                      {[categoryName(kind, item.category, ru), dateText(item.publishedAt, ru)].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </Press>
              )}
            />
          )}
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: (kind === 'NEWS' ? 0 : Math.max(insets.bottom, 48)) + 14, flexDirection: 'row', gap: 10 }}>
            <Button title={kind === 'NEWS' ? L('Yangilik yuborish', 'Отправить новость') : L('E’lon berish', 'Подать объявление')} onPress={write} style={{ flex: 1 }} />
            {!!client && <Button title={L('Meniki', 'Мои')} kind="ghost" onPress={() => router.push('/board/mine')} style={{ borderWidth: 1, borderColor: c.line }} />}
          </View>
        </>
      )}
      </View>
      {kind === 'NEWS' && <MainNav active="news" />}
    </View>
  );
}
