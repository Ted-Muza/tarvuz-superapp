import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Linking, Text, View } from 'react-native';
import { storage } from '@/go/web/storage';
import { api } from '@/kuryer/api';
import { usePolling } from '@/go/lib/use-polling';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Card, PrimaryButton, Press, Row, SecondaryButton, Txt } from '@/go/ui/kit';
import { SoftCard } from '@/go/ui/Sheet';
import { w } from '@/go/ui/theme';

export interface CourierOrderItem {
  quantity: number;
  product: { name: string };
  comment?: string | null;
  modifiers?: { modifier?: { name: string } | null }[];
}

/** components/CourierOrderItems.tsx — "2× Plov + big portion". */
export function CourierOrderItems({ items, limit }: { items: CourierOrderItem[]; limit?: number }) {
  const { t } = useLocale();
  const shown = limit && items.length > limit ? items.slice(0, limit) : items;
  const hidden = items.length - shown.length;
  return (
    <View style={{ gap: 4 }}>
      {shown.map((item, index) => {
        const options = (item.modifiers ?? []).map((m) => m.modifier?.name).filter(Boolean);
        return (
          <View key={index}>
            <Txt weight={700} style={{ fontSize: 15 }}>
              <Text style={w(800)}>{item.quantity}×</Text> {item.product.name}
            </Txt>
            {options.length > 0 && <Txt weight={600} muted style={{ fontSize: 13 }}>+ {options.join(', ')}</Txt>}
            {item.comment ? <Txt weight={800} style={{ fontSize: 13, color: '#e8194b' }}>{'💬 ' + item.comment}</Txt> : null}
          </View>
        );
      })}
      {hidden > 0 && (
        <Txt weight={700} muted style={{ fontSize: 13 }}>
          {t('courier.andMore')} {hidden}
        </Txt>
      )}
    </View>
  );
}

interface BalanceEntry {
  id: string;
  amount: string;
  kind: 'TOPUP' | 'DELIVERY_CUT' | 'SERVICE_FEE' | 'ADJUSTMENT' | 'CASHOUT';
  note: string | null;
  createdAt: string;
}
interface Overview {
  balance: number;
  blockBelow: number;
  blocked: boolean;
  entries: BalanceEntry[];
}

/** components/CourierBalanceCard.tsx — the courier's balance with the company, and its history on the earnings tab. */
export function CourierBalanceCard({ withHistory = false, refreshKey }: { withHistory?: boolean; refreshKey?: number }) {
  const { t, locale } = useLocale();
  const { c } = useTheme();
  const [data, setData] = useState<Overview | null>(null);
  const load = useCallback(() => {
    api.get<Overview>('/couriers/me/balance').then(setData).catch(() => undefined);
  }, []);
  // the home tab stays mounted: ask again whenever the screen comes to the front, the app is reopened, and every 30 s
  useFocusEffect(load);
  usePolling(load, 30000);
  useEffect(() => {
    api.get<Overview>('/couriers/me/balance').then(setData).catch(() => setData(null));
  }, [refreshKey]);
  if (!data) return null;
  return (
    <Card style={data.blocked ? { borderWidth: 1, borderColor: '#e8194b' } : undefined}>
      <Row style={{ alignItems: 'baseline' }}>
        <Txt weight={700} muted style={{ fontSize: 13 }}>{t('balance.title')}</Txt>
        <Txt weight={800} style={{ fontSize: 20, color: data.balance < 0 ? '#e8194b' : c.ink }}>
          {data.balance.toLocaleString('ru-RU')} {t('common.sum')}
        </Txt>
      </Row>
      {data.blocked ? (
        <Txt weight={700} style={{ marginTop: 8, fontSize: 13, color: '#e8194b' }}>
          {t('balance.blocked').replace('{limit}', data.blockBelow.toLocaleString('ru-RU'))}
        </Txt>
      ) : (
        <Txt muted style={{ marginTop: 8, fontSize: 12 }}>{t('balance.hint')}</Txt>
      )}
      {withHistory && data.entries.length > 0 && (
        <View style={{ marginTop: 10 }}>
          {data.entries.map((e) => (
            <Row key={e.id} style={{ paddingVertical: 4 }}>
              <Txt style={{ fontSize: 13, flexShrink: 1 }}>
                {t(`balance.kind.${e.kind}` as TranslationKey)}
                <Text style={{ color: c.muted }}>
                  {' '}
                  · {new Date(e.createdAt).toLocaleString(locale === 'uz' ? 'uz-UZ' : 'ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </Text>
              </Txt>
              <Txt weight={800} style={{ fontSize: 13, color: Number(e.amount) < 0 ? '#e8194b' : '#1fa94c' }}>
                {Number(e.amount) > 0 ? '+' : ''}
                {Number(e.amount).toLocaleString('ru-RU')}
              </Txt>
            </Row>
          ))}
        </View>
      )}
    </Card>
  );
}

const POWER_KEY = 'courier_power_tips_ok';

/** components/CourierPowerTips.tsx — once: let the app run in the background (battery saving kills the location service). */
export function CourierPowerTips() {
  const { t } = useLocale();
  const { c } = useTheme();
  const [show, setShow] = useState(() => storage.getItem(POWER_KEY) !== '1');
  if (!show) return null;
  return (
    <SoftCard style={{ backgroundColor: c.warnBg, marginTop: 0, marginBottom: 12, gap: 8 }}>
      <Txt weight={800} style={{ color: c.warnInk }}>🔋 {t('courierPower.title')}</Txt>
      <Txt style={{ fontSize: 13, color: c.warnInk }}>{t('courierPower.body')}</Txt>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <PrimaryButton title={t('courierPower.open')} onPress={() => Linking.openSettings()} style={{ width: 'auto', flex: 1 }} />
        <SecondaryButton
          title={t('courierPower.done')}
          onPress={() => {
            storage.setItem(POWER_KEY, '1');
            setShow(false);
          }}
          style={{ justifyContent: 'center' }}
        />
      </View>
    </SoftCard>
  );
}

export interface MapPoint {
  lat: number;
  lng: number;
  label: string;
}

const links = {
  yandexNavi: (p: MapPoint) => `yandexnavi://build_route_on_map?lat_to=${p.lat}&lon_to=${p.lng}`,
  yandexMaps: (p: MapPoint) => `https://yandex.com/maps/?rtext=~${p.lat},${p.lng}&rtt=auto`,
  google: (p: MapPoint) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`,
  twoGis: (p: MapPoint) => `https://2gis.ru/routeSearch/rsType/car/to/${p.lng},${p.lat}`,
};

function open(url: string) {
  Linking.openURL(url).catch(() => {
    // Yandex Navigator not installed: the same route in Yandex Maps on the web
    if (url.startsWith('yandexnavi://')) {
      const m = url.match(/lat_to=([\d.]+)&lon_to=([\d.]+)/);
      if (m) Linking.openURL(`https://yandex.com/maps/?rtext=~${m[1]},${m[2]}&rtt=auto`).catch(() => {});
    }
  });
}

/** components/NavigateButtons.tsx — open the route in Yandex Navigator / Maps, Google Maps or 2GIS. */
export function NavigateButtons({ pickup, dropoff }: { pickup?: MapPoint | null; dropoff?: MapPoint | null }) {
  const { t } = useLocale();
  const { c } = useTheme();
  if (!pickup && !dropoff) return null;
  const btn = (title: string, url: string) => (
    <Press key={title} onPress={() => open(url)} style={{ flexBasis: '46%', flexGrow: 1, paddingVertical: 9, paddingHorizontal: 6, borderRadius: 14, backgroundColor: c.accentBright, alignItems: 'center' }}>
      <Text style={[{ color: '#fff', fontSize: 12.5 }, w(800)]}>{title}</Text>
    </Press>
  );
  const row = (title: string, p: MapPoint) => (
    <View style={{ marginTop: 10 }}>
      <Txt weight={800} muted style={{ fontSize: 12, marginBottom: 6 }}>{title}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {btn(t('courierNav.yandexNavi'), links.yandexNavi(p))}
        {btn(t('courierNav.yandexMaps'), links.yandexMaps(p))}
        {btn(t('courierNav.google'), links.google(p))}
        {btn(t('courierNav.twoGis'), links.twoGis(p))}
      </View>
    </View>
  );
  return (
    <SoftCard>
      <Text style={[{ fontSize: 12, letterSpacing: 1.2, color: c.muted }, w(800)]}>🧭 {t('courierNav.title').toUpperCase()}</Text>
      {pickup && row(`🏪 ${t('courierNav.toRestaurant')} — ${pickup.label}`, pickup)}
      {dropoff && row(`📍 ${t('courierNav.toClient')}`, dropoff)}
      {pickup && dropoff && (
        <View style={{ marginTop: 10, flexDirection: 'row', gap: 6 }}>
          <PrimaryButton
            title={t('courierNav.fullYandex')}
            textStyle={{ fontSize: 12.5 }}
            style={{ width: 'auto', flex: 1, paddingVertical: 9 }}
            onPress={() => open(`https://yandex.com/maps/?rtext=~${pickup.lat},${pickup.lng}~${dropoff.lat},${dropoff.lng}&rtt=auto`)}
          />
          <SecondaryButton
            title={t('courierNav.fullGoogle')}
            textStyle={{ fontSize: 12.5 }}
            style={{ flex: 1, justifyContent: 'center' }}
            onPress={() => open(`https://www.google.com/maps/dir/?api=1&destination=${dropoff.lat},${dropoff.lng}&waypoints=${pickup.lat},${pickup.lng}&travelmode=driving`)}
          />
        </View>
      )}
    </SoftCard>
  );
}
