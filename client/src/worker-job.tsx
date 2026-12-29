import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { Linking, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { assetUrl } from '@/go/lib/api';
import { useLocale } from '@/go/lib/i18n';
import { useL } from '@/l';
import { cat, JOB_STATUS, JobDetail, kindName, sum } from '@/market';
import { dayHourText } from '@/market-ui';
import { Place, RoundBtn } from '@/pro-kit';
import { B5, B6, B7, BG, Box, Btn, G, GD, H, INK, MUTE, RED, Small, SOFT } from '@/pro-look';

/** An order of a carrier or a master, as he sees it: where, what, how much, the client's phone, and "done" at the bottom. */
export default function WorkerJob({ job, error, busy, onDone, onRelease }: { job: JobDetail; error: string | null; busy: boolean; onDone: () => void; onRelease: () => void }) {
  const L = useL();
  const ru = useLocale().locale === 'ru';
  const insets = useSafeAreaInsets();
  const mine = job.status === 'ASSIGNED';
  const price = sum(job.price).replace('so‘m', L('so‘m', 'сум'));
  const way = job.toAddress ? `https://yandex.uz/maps/?rtext=~${encodeURIComponent(job.address)}` : null;
  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <RoundBtn icon="back" label={L('Orqaga', 'Назад')} onPress={() => (router.canGoBack() ? router.back() : router.replace({ pathname: '/pro', params: { exec: '1' } }))} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: INK, fontFamily: H, fontSize: 21 }}>{cat(job.category, ru)}</Text>
            <Small>{kindName(job.kind, ru)}</Small>
          </View>
          <View style={{ backgroundColor: mine ? G : SOFT, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 7 }}><Text style={{ color: mine ? '#fff' : G, fontFamily: B7, fontSize: 13.5 }}>{mine ? L('Ishda', 'В работе') : JOB_STATUS[job.status][ru ? 1 : 0]}</Text></View>
        </View>
        {error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 14.5 }}>{error}</Text> : null}
        <Box style={{ borderRadius: 20, gap: 14 }}>
          {job.price != null && <Text style={{ color: G, fontFamily: H, fontSize: 32 }}>{price}</Text>}
          <Place icon="pin" color={GD} label={job.toAddress ? L('QAYERDAN', 'ОТКУДА') : L('MANZIL', 'АДРЕС')} title={job.address} />
          {!!job.toAddress && <Place icon="pin" color={RED} label={L('QAYERGA', 'КУДА')} title={job.toAddress} />}
          <Text style={{ color: MUTE, fontFamily: B6, fontSize: 14.5 }}>{[job.scheduledAt ? dayHourText(job.scheduledAt, ru) : L('iloji boricha tez', 'как можно скорее'), job.loaders > 0 ? `${L('yukchilar', 'грузчиков')}: ${job.loaders}` : null].filter(Boolean).join(' · ')}</Text>
        </Box>
        {!!job.description && (
          <Box style={{ borderRadius: 20, gap: 4 }}>
            <Small>{L('Nima qilish kerak', 'Что нужно сделать')}</Small>
            <Text style={{ color: INK, fontFamily: B5, fontSize: 16.5, lineHeight: 23 }}>{job.description}</Text>
          </Box>
        )}
        {job.photos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {job.photos.map((src) => <Image key={src} source={{ uri: assetUrl(src) }} style={{ width: 130, height: 130, borderRadius: 18, backgroundColor: '#fff' }} contentFit="cover" />)}
          </ScrollView>
        )}
        {job.client && (
          <Box style={{ borderRadius: 20, gap: 12 }}>
            <View>
              <Small>{L('Mijoz', 'Клиент')}</Small>
              <Text style={{ color: INK, fontFamily: B7, fontSize: 18 }}>{job.client.name ?? '—'}</Text>
            </View>
            {mine && (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {!!job.client.phone && <View style={{ flex: 1 }}><Btn title={L('Qo‘ng‘iroq', 'Позвонить')} bg={SOFT} fg={G} onPress={() => Linking.openURL(`tel:${job.client!.phone}`).catch(() => undefined)} /></View>}
                {way && <View style={{ flex: 1 }}><Btn title={L('Xarita', 'На карте')} bg={SOFT} fg={G} onPress={() => Linking.openURL(way).catch(() => undefined)} /></View>}
              </View>
            )}
          </Box>
        )}
        {mine && <Btn title={L('Rad etish: boshqalarga qaytarish', 'Отказаться: вернуть другим')} bg="transparent" fg={RED} onPress={onRelease} />}
      </ScrollView>
      {mine && <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(16, insets.bottom + 8) }}><Btn big title={L('Ish bajarildi', 'Работа выполнена')} busy={busy} onPress={onDone} /></View>}
    </View>
  );
}
