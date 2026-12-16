import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComingSoonNotice } from '@/go/components/ComingSoon';
import LoyaltyProgressBanner from '@/go/components/LoyaltyProgressBanner';
import PhotoViewer from '@/go/components/PhotoViewer';
import { api, ApiError, assetUrl, Branch, Partner } from '@/go/lib/api';
import { branchState, opensText } from '@/go/lib/branch-hours';
import { useCity } from '@/go/lib/city';
import { branchStatusKey, useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Card, H, Press, Txt } from '@/go/ui/kit';
import { BackButton } from '@/go/ui/parts';
import { w } from '@/go/ui/theme';

/** app/partners/[id]/page.tsx — the branches of one restaurant (one branch: straight to its menu). */
export default function PartnerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useLocale();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { cityId, canList } = useCity();
  const [branches, setBranches] = useState<Branch[] | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [soon, setSoon] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewerAt, setViewerAt] = useState<number | null>(null);

  useEffect(() => {
    if (!canList) return;
    api
      .get<Branch[]>(`/partners/${id}/branches${cityId ? `?cityId=${encodeURIComponent(cityId)}` : ''}`)
      .then(setBranches)
      .catch((e) => setError(e instanceof ApiError ? e.message : t('branches.loadError')));
    api
      .get<Partner>(`/partners/${id}`)
      .then((p) => {
        setSoon(!!p.comingSoon);
        setPhotos([p.coverUrl, ...(p.galleryUrls ?? [])].filter((u): u is string => !!u));
      })
      .catch(() => {
        setSoon(false);
        setPhotos([]);
      });
  }, [id, t, canList, cityId]);

  const singleBranchId = branches?.length === 1 && soon === false ? branches[0].id : null;
  useEffect(() => {
    if (singleBranchId) router.replace({ pathname: '/delivery/branches/[id]', params: { id: singleBranchId } });
  }, [singleBranchId]);

  const gallery =
    photos.length > 0 ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 12 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {photos.map((src, i) => (
          <Pressable key={src} onPress={() => setViewerAt(i)}>
            <Image source={{ uri: assetUrl(src) }} style={{ width: 280, height: 130, borderRadius: 14 }} contentFit="cover" cachePolicy="memory-disk" />
          </Pressable>
        ))}
      </ScrollView>
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: 110 }}>
        <BackButton style={{ marginBottom: 14 }} />
        {error ? (
          <Txt>{error}</Txt>
        ) : !branches || singleBranchId || soon === null ? (
          <Txt muted style={{ fontSize: 13 }}>{t('auth.loading')}</Txt>
        ) : soon ? (
          <>
            {gallery}
            <ComingSoonNotice />
          </>
        ) : (
          <>
            {gallery}
            <H style={{ fontSize: 22, letterSpacing: -0.44, marginTop: 4, marginBottom: 16 }}>{t('branches.title')}</H>
            <LoyaltyProgressBanner partnerId={id} />
            {branches.map((b) => {
              const st = branchState(b);
              const opens = !st.open ? opensText(b.nextOpenAt, locale) : '';
              return (
                <Press key={b.id} onPress={() => router.push({ pathname: '/delivery/branches/[id]', params: { id: b.id } })}>
                  <Card>
                    <Txt weight={700} style={{ fontSize: 16 }}>{b.name}</Txt>
                    {!!b.address && <Txt style={{ fontSize: 13, color: c.muted, marginTop: 2 }}>{b.address}</Txt>}
                    <View style={{ alignSelf: 'flex-start', marginTop: 6, paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: st.open ? '#e3f8e9' : '#fbe9e9' }}>
                      <Text style={[{ fontSize: 12, color: st.open ? '#1a7f37' : '#c62828' }, w(700)]}>
                        {t(branchStatusKey(st.status))}
                        {opens ? ` · ${opens}` : ''}
                      </Text>
                    </View>
                  </Card>
                </Press>
              );
            })}
          </>
        )}
      </ScrollView>
      {viewerAt !== null && <PhotoViewer images={photos} startIndex={viewerAt} onClose={() => setViewerAt(null)} />}
    </View>
  );
}
