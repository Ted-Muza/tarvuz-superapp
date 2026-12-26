import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useLocale } from '@/go/lib/i18n';
import { api, ApiError } from './api';
import { useAuth } from './auth-context';
import { hasLocationPermission, requestLocationPermissions, startLocationUpdates, stopLocationUpdates } from './location';
import { registerPush } from './push';

/**
 * The courier's shift ("on the line"): starting it, ending it, and keeping the location service in step with it.
 *
 * Starting: the courier first reads why location is needed (Google Play asks for it before the system's own question),
 * then the phone asks for the permission, the server opens the shift, the phone gives its push address and the service
 * that keeps the road starts. Ending: the server closes the shift and the service stops (what is left of the road is sent).
 */
export function useShift() {
  const { courier, refreshCourier } = useAuth();
  const { t } = useLocale();
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOnline = courier?.status === 'ONLINE' || courier?.status === 'BUSY';

  // on shift after the phone or the app restarted: the location service comes back too; off shift it never runs
  // (the shift may have been ended by the dispatcher while the app was closed)
  useEffect(() => {
    if (!courier) return;
    if (!isOnline) {
      stopLocationUpdates().catch(() => {});
      return;
    }
    hasLocationPermission().then((ok) => {
      if (ok) startLocationUpdates(t('courierTrack.title'), t('courierTrack.message')).catch(() => {});
    });
  }, [isOnline, t, courier?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = useCallback(async () => {
    setError(null);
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
      setError(e instanceof ApiError ? e.message : t('courier.statusError'));
    } finally {
      setToggling(false);
    }
  }, [isOnline, refreshCourier, t]);

  return { isOnline, toggling, error, toggle };
}
