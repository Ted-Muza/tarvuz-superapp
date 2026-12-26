import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, usePathname, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError, assetUrl } from '@/kuryer/api';
import { useAuth } from '@/kuryer/auth-context';
import { TranslationKey, useLocale } from '@/go/lib/i18n';
import { hasLocationPermission, requestLocationPermissions, startLocationUpdates, stopLocationUpdates } from '@/kuryer/location';
import { registerPush } from '@/kuryer/push';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from '@/go/ui/kit';
import BackToPro from './BackToPro';
import { font, heading, w } from '@/go/ui/theme';

interface EarningsStats {
  today: number;
  deliveriesToday: number;
  hoursOnlineToday: number;
}

const TABS = [
  { href: '/pro/courier', key: 'courierShell.tabShift' },
  { href: '/pro/courier/deliveries', key: 'courierShell.tabDeliveries' },
  { href: '/pro/courier/earnings', key: 'courierShell.tabEarnings' },
] as const;

/** Hours on the line as h:mm (2:05) — the same in Uzbek and Russian, no Cyrillic letters on an Uzbek screen. */
function formatHours(hours: number): string {
  const total = Math.max(0, Math.round(hours * 60));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Today's earnings in full (8 747), not rounded to thousands: "9к" made couriers think they were paid wrongly. */
function formatSum(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/**
 * components/CourierShell.tsx — the dark header with the courier, the shift switch and today's three numbers, and the
 * Shift / Deliveries / Earnings pills, above every courier tab.
 */
export default function CourierShell({ children, onRefreshKey }: { children: ReactNode; onRefreshKey?: number }) {
  const { courier, refreshCourier } = useAuth();
  const { t } = useLocale();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [stats, setStats] = useState<EarningsStats | null>(null);
  const [toggling, setToggling] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const isOnline = courier?.status === 'ONLINE' || courier?.status === 'BUSY';

  useFocusEffect(
    useCallback(() => {
      api.get<EarningsStats>('/couriers/me/earnings').then(setStats).catch(() => undefined);
    }, [onRefreshKey]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  // on shift after the phone or the app restarted: the location service comes back too; off shift it never runs
  // (the shift may have been ended by the dispatcher while the app was closed)
  useEffect(() => {
    if (!isOnline) {
      stopLocationUpdates().catch(() => {});
      return;
    }
    hasLocationPermission().then((ok) => {
      if (ok) startLocationUpdates(t('courierTrack.title'), t('courierTrack.message')).catch(() => {});
    });
  }, [isOnline, t]);

  async function toggleShift() {
    setToggleError(null);
    if (!isOnline) {
      // Google Play: say plainly why location is needed BEFORE the system asks for it
      const agreed = await new Promise<boolean>((resolve) =>
        Alert.alert(t('courierTrack.title'), t('courierTrack.disclosure'), [
          { text: '✕', style: 'cancel', onPress: () => resolve(false) },
          { text: 'OK', onPress: () => resolve(true) },
        ]),
      );
      if (!agreed) return;
    }
    setToggling(true);
    try {
      if (!isOnline) {
        const allowed = await requestLocationPermissions();
        await api.post('/couriers/me/shifts/start');
        registerPush().catch(() => {});
        if (allowed) await startLocationUpdates(t('courierTrack.title'), t('courierTrack.message')).catch(() => {});
      } else {
        await api.post('/couriers/me/shifts/end');
        await stopLocationUpdates().catch(() => {});
      }
      await refreshCourier();
    } catch (e) {
      setToggleError(e instanceof ApiError ? `${e.status}: ${e.message}` : t('courierShell.offerError'));
    } finally {
      setToggling(false);
    }
  }

  if (!courier) return null;
  const initial = courier.fullName.charAt(0).toUpperCase();
  const vehicleKnown = (['WALK', 'BICYCLE', 'MOTORCYCLE', 'CAR'] as const).includes(courier.vehicle as never);
  const active = (href: string) => (href === '/pro/courier' ? pathname === '/pro/courier' || pathname === '/pro/courier/index' : pathname === href);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ backgroundColor: c.deep, paddingTop: 16 + insets.top, paddingHorizontal: 18, paddingBottom: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <BackToPro style={{ marginLeft: -8, marginRight: -6 }} />
          <Pressable onPress={() => router.navigate('/pro/courier/profile')}>
            {courier.photoUrl ? (
              <Image source={{ uri: assetUrl(courier.photoUrl) }} style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: '#7ee29a' }} contentFit="cover" />
            ) : (
              <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: '#7ee29a', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: font.h800, fontSize: 18, color: c.accentDark }}>{initial}</Text>
              </View>
            )}
            {!courier.photoUrl && (
              <View style={{ position: 'absolute', right: -4, bottom: -4, width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 11 }}>📷</Text>
              </View>
            )}
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[heading, { fontSize: 16, color: '#fff' }]} numberOfLines={1}>
              {courier.fullName}
            </Text>
            <Text style={[{ fontSize: 12, color: '#9fb2aa', marginTop: 2 }, w(700)]}>
              {vehicleKnown ? t(`courier.vehicle.${courier.vehicle}` as TranslationKey) : courier.vehicle}
              {typeof courier.rating === 'number' && ` · ★ ${courier.rating.toFixed(1)}`}
            </Text>
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: isOnline }}
            disabled={toggling}
            onPress={toggleShift}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
          >
            <Text style={[{ fontSize: 12, color: isOnline ? '#7ee29a' : '#9fb2aa' }, w(800)]}>{isOnline ? t('courierShell.online') : t('courierShell.offline')}</Text>
            <View style={{ width: 52, height: 30, borderRadius: 15, backgroundColor: isOnline ? '#1fa94c' : '#4a5550', opacity: toggling ? 0.6 : 1 }}>
              <View
                style={{
                  position: 'absolute',
                  top: 3,
                  left: isOnline ? 25 : 3,
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  backgroundColor: '#fff',
                  elevation: 2,
                  shadowColor: '#000',
                  shadowOpacity: 0.4,
                  shadowRadius: 2,
                  shadowOffset: { width: 0, height: 1 },
                }}
              />
            </View>
          </Pressable>
        </View>

        {toggleError && <Text style={[{ color: '#ff9b9b', fontSize: 12, marginTop: 10 }, w(600)]}>{toggleError}</Text>}

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
          <View style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)' }}>
            <Text style={[heading, { fontSize: 18, color: '#fff' }]}>{stats?.deliveriesToday ?? '—'}</Text>
            <Text style={[{ fontSize: 12, color: '#9fb2aa', marginTop: 3 }, w(700)]}>{t('courierShell.statDeliveries')}</Text>
          </View>
          <View style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 14, backgroundColor: 'rgba(126,226,154,0.14)' }}>
            <Text style={[heading, { fontSize: 18, color: '#7ee29a' }]}>{stats ? formatSum(stats.today) : '—'}</Text>
            <Text style={[{ fontSize: 12, color: '#7ee29a', marginTop: 3 }, w(700)]}>{t('courierShell.statEarnings')}</Text>
          </View>
          <View style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)' }}>
            <Text style={[heading, { fontSize: 18, color: '#fff' }]}>{stats ? formatHours(stats.hoursOnlineToday) : '—'}</Text>
            <Text style={[{ fontSize: 12, color: '#9fb2aa', marginTop: 3 }, w(700)]}>{t('courierShell.statHours')}</Text>
          </View>
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 4, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: c.deep }}>
        {TABS.map((tab) => {
          const on = active(tab.href);
          return (
            <Press key={tab.href} onPress={() => !on && router.navigate(tab.href)} style={{ flex: 1, paddingVertical: 11, paddingHorizontal: 6, borderRadius: 12, backgroundColor: on ? c.card : 'transparent', alignItems: 'center' }}>
              <Text style={[{ fontSize: 13, color: on ? c.ink : '#9fb2aa' }, w(800)]}>{t(tab.key)}</Text>
            </Press>
          );
        })}
      </View>

      {children}
    </View>
  );
}

/** The scrolling body under the shell (.page). */
export function ShellPage({ children, refreshControl }: { children: ReactNode; refreshControl?: React.ReactElement<any> }) {
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} refreshControl={refreshControl}>
      {children}
    </ScrollView>
  );
}
