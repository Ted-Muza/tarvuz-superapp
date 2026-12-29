import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { openOnMain } from '@/kuryer/parts';
import { money } from '@/kuryer/steps';
import { Page } from '@/kuryer/pro-parts';
import { api, ApiError } from '@/kuryer/api';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { unitOf } from '@/go/lib/money';
import { useTheme } from '@/go/lib/theme-context';
import { usePolling } from '@/go/lib/use-polling';
import { Press, Row, Txt } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';
import { Empty, Icon } from '@/pro-kit';

interface OpenDelivery {
  id: string;
  prioritizedAt: string | null;
  order: {
    id: string;
    orderNumber?: number;
    status: string;
    total: string;
    currency: string;
    createdAt: string;
    partner: { name: string };
    branch: { id: string; name: string };
  };
}

/** The courier's open deliveries: the current one and the queue, with "make it first". A tap opens the order on the main screen. */
export default function DeliveriesScreen() {
  const { t, locale } = useLocale();
  const { c } = useTheme();
  const [deliveries, setDeliveries] = useState<OpenDelivery[] | null>(null);
  const [groupPickup, setGroupPickup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prioritizing, setPrioritizing] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      api
        .get<OpenDelivery[]>('/couriers/me/deliveries')
        .then((d) => {
          setDeliveries(d);
          setError(null);
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : t('courier.loadError'))),
    [t],
  );
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  usePolling(load, 20000);
  useEffect(() => {
    api
      .get<{ groupPickupByBranch: boolean }>('/couriers/me/dispatch-settings')
      .then((s) => setGroupPickup(s.groupPickupByBranch))
      .catch(() => undefined);
  }, []);

  async function makeCurrent(orderId: string) {
    setPrioritizing(orderId);
    setError(null);
    try {
      await api.patch(`/couriers/me/deliveries/${orderId}/prioritize`);
      openOnMain(orderId); // the one made first is the one on the map
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('courier.prioritizeError'));
    } finally {
      setPrioritizing(null);
    }
  }

  const dateOf = (iso: string, full: boolean) => (full ? new Date(iso).toLocaleString(locale === 'uz' ? 'uz-UZ' : 'ru-RU') : new Date(iso).toLocaleDateString(locale === 'uz' ? 'uz-UZ' : 'ru-RU'));
  // an open delivery is worked on the courier's main screen: the list leads back there, to that order
  const open = openOnMain;

  let body;
  if (error && !deliveries) body = <Txt>{error}</Txt>;
  else if (!deliveries) body = <Txt muted style={{ fontSize: 13 }}>{t('auth.loading')}</Txt>;
  else if (deliveries.length === 0)
    body = (
      <Empty icon="box" title={t('courier.noDeliveries')} text={locale === 'uz' ? 'Buyurtma olganingizda u shu yerda ko‘rinadi.' : 'Когда возьмёте заказ, он появится здесь.'} />
    );
  else {
    const [current, ...queued] = deliveries;
    const groups = groupPickup
      ? Object.values(
          deliveries.reduce((acc: Record<string, OpenDelivery[]>, d) => {
            (acc[d.order.branch.id] ??= []).push(d);
            return acc;
          }, {}),
        ).filter((g) => g.length >= 2)
      : [];
    body = (
      <>
        {groups.map((g) => (
          <View key={g[0].order.branch.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: c.warnBg, marginBottom: 12 }}>
            <Icon name="bag" size={22} color={c.warnInk} />
            <View style={{ flex: 1 }}>
              <Txt weight={800} style={{ fontSize: 13 }}>
                {t('courier.pickupGroupTitle').replace('{count}', String(g.length)).replace('{branch}', g[0].order.branch.name)}
              </Txt>
              <Txt muted style={{ fontSize: 12 }}>{t('courier.pickupGroupHint')}</Txt>
            </View>
          </View>
        ))}

        <Press
          onPress={() => open(current.order.id)}
          style={{ gap: 10, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderLeftWidth: 4, borderLeftColor: c.accentBright, padding: 14, marginBottom: 12 }}
        >
          <Text style={[{ fontSize: 12, letterSpacing: 1.2, color: c.accentBright }, w(800)]}>{t('courier.currentJob').toUpperCase()}</Text>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="bag" size={17} color={c.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Txt weight={700} style={{ fontSize: 16 }}>{current.order.partner.name}</Txt>
              <Txt muted style={{ fontSize: 13, marginTop: 2 }}>
                {current.order.orderNumber ? `№ ${current.order.orderNumber} · ` : ''}
                {dateOf(current.order.createdAt, true)}
              </Txt>
            </View>
            {current.prioritizedAt && (
              <View style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8, backgroundColor: c.okBg }}>
                <Text style={[{ fontSize: 12, color: c.accent }, w(800)]}>{t('courier.pinned')}</Text>
              </View>
            )}
          </View>
          <Row>
            <View style={{ paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: '#e3f8e9' }}>
              <Text style={[{ fontSize: 12, color: '#1a7f37' }, w(700)]}>{t(`orders.status.${current.order.status}` as TranslationKey)}</Text>
            </View>
            <Txt weight={700}>
              {money(current.order.total)} {unitOf(current.order.currency, t)}
            </Txt>
          </Row>
        </Press>

        {error && <Txt style={{ color: c.hotInk, fontSize: 13 }}>{error}</Txt>}

        {queued.length > 0 && (
          <>
            <Text style={[{ fontSize: 12, letterSpacing: 1.2, color: c.muted, marginTop: 16, marginBottom: 8 }, w(800)]}>
              {t('courier.nextInQueue').toUpperCase()} · {queued.length}
            </Text>
            {queued.map((d, i) => (
              <View key={d.order.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, borderWidth: 1, borderColor: c.line, borderRadius: 16, marginBottom: 8, backgroundColor: c.card }}>
                <Press onPress={() => open(d.order.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: font.h600, fontSize: 13, color: c.ink }}>{i + 2}</Text>
                  </View>
                  {/* the name, and under it the number and the sum: a narrow phone has no room for them side by side */}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt weight={800} style={{ fontSize: 14 }} numberOfLines={2}>{d.order.partner.name}</Txt>
                    <Txt muted style={{ fontSize: 12 }}>
                      {d.order.orderNumber ? `№ ${d.order.orderNumber} · ` : ''}
                      {money(d.order.total)} {unitOf(d.order.currency, t)}
                    </Txt>
                  </View>
                </Press>
                <Press
                  disabled={prioritizing === d.order.id}
                  onPress={() => makeCurrent(d.order.id)}
                  style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 11, backgroundColor: c.soft, opacity: prioritizing === d.order.id ? 0.6 : 1 }}
                >
                  <Text style={[{ fontSize: 12, color: c.ink }, w(800)]}>{prioritizing === d.order.id ? '…' : t('courier.makeCurrent')}</Text>
                </Press>
              </View>
            ))}
          </>
        )}
      </>
    );
  }

  return (
    <Page
      title={t('courier.myDeliveries')}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
          tintColor={c.accent}
          colors={[c.accentBright]}
        />
      }
    >
      {body}
    </Page>
  );
}
