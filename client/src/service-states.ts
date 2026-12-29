import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/go/lib/api';
import { useCity } from '@/go/lib/city';

export type ServiceState = 'LIVE' | 'SOON' | 'HIDDEN';

/** What the home screen does when the server says nothing (an older server, no connection): the same defaults the server has. */
const DEFAULTS: Record<string, ServiceState> = {
  taxi: 'LIVE',
  delivery: 'LIVE',
  places: 'LIVE',
  elonlar: 'LIVE',
  yangiliklar: 'LIVE',
  usta: 'LIVE',
  yuk: 'LIVE',
  texnika: 'LIVE',
  shaharlararo: 'LIVE',
  // Services a newer server brought (Father Frost, sober driver, jump start): hidden until the server names them, so a
  // tile never leads to a request the server would refuse.
  qorbobo: 'HIDDEN',
  hushyor: 'HIDDEN',
  quvvat: 'HIDDEN',
};

let last: Record<string, ServiceState> | null = null;
/** The last answer is kept on the phone: the home screen opens with the same tiles as last time instead of growing new ones a second later. */
const KEPT = 'tarvuz_service_states';

/**
 * Which services the home screen shows in the client's city. Staff set it in the super app's admin site (per city);
 * the answer is asked again each time the home screen opens, and the last answer is shown meanwhile.
 */
export function useServiceStates(): (kind: string) => ServiceState {
  const { cityId } = useCity();
  const [states, setStates] = useState<Record<string, ServiceState>>(last ?? DEFAULTS);

  useEffect(() => {
    if (last) return;
    AsyncStorage.getItem(KEPT)
      .then((raw) => {
        const kept = raw ? JSON.parse(raw) : null;
        if (!kept || typeof kept !== 'object' || last) return;
        const next: Record<string, ServiceState> = { ...DEFAULTS, ...kept };
        last = next;
        setStates(next);
      })
      .catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      api
        .getCached<Record<string, ServiceState>>(`/superapp/services${cityId ? `?cityId=${encodeURIComponent(cityId)}` : ''}`, 60_000)
        .then((s) => {
          if (!alive || !s || typeof s !== 'object') return;
          last = { ...DEFAULTS, ...s };
          setStates(last);
          AsyncStorage.setItem(KEPT, JSON.stringify(s)).catch(() => {});
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, [cityId]),
  );

  return (kind) => states[kind] ?? DEFAULTS[kind] ?? 'HIDDEN';
}
