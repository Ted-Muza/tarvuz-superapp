import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { addressKind } from '@/go/lib/address-label';
import { api, OrderSummary } from '@/go/lib/api';
import { useAuth } from '@/go/lib/auth-context';
import { taxiApi, TaxiOrder } from './taxiApi';
import { withTaxi } from './taxiSession';

export type SavedAddress = { id: string; label?: string | null; street?: string | null; latitude?: number | null; longitude?: number | null };

const DONE = ['DELIVERED', 'CANCELLED', 'FAILED'];

/**
 * What the home screen shows about this client, refreshed every time the screen is opened: the orders that are running
 * right now in any service (so their status is one glance away, without opening the service), the saved home / work
 * addresses for the taxi shortcuts, and the last finished delivery order. Every part fails quietly — the home screen
 * never shows an error for something the client did not ask for.
 */
export function useHomeData() {
  const { client } = useAuth();
  const [taxi, setTaxi] = useState<TaxiOrder | null>(null);
  const [delivery, setDelivery] = useState<OrderSummary[]>([]);
  const [lastDelivery, setLastDelivery] = useState<OrderSummary | null>(null);
  const [home, setHome] = useState<SavedAddress | null>(null);
  const [work, setWork] = useState<SavedAddress | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!client) {
        setTaxi(null);
        setDelivery([]);
        setLastDelivery(null);
        setHome(null);
        setWork(null);
        return;
      }
      let alive = true;
      api
        .get<{ items: OrderSummary[] }>('/orders')
        .then((r) => {
          if (!alive) return;
          setDelivery(r.items.filter((o) => !DONE.includes(o.status)));
          setLastDelivery(r.items.find((o) => o.status === 'DELIVERED') ?? null);
        })
        .catch(() => {});
      api
        .get<SavedAddress[]>('/clients/me/addresses')
        .then((list) => {
          if (!alive) return;
          const withPoint = list.filter((a) => a.latitude != null && a.longitude != null);
          setHome(withPoint.find((a) => addressKind(a.label) === 'home') ?? null);
          setWork(withPoint.find((a) => addressKind(a.label) === 'work') ?? null);
        })
        .catch(() => {});
      withTaxi((t) => taxiApi.active(t))
        .then((r) => (r.order_id ? withTaxi((t) => taxiApi.status(t, r.order_id!)) : null))
        .then((o) => alive && setTaxi(o))
        .catch(() => alive && setTaxi(null));
      return () => {
        alive = false;
      };
    }, [client]),
  );

  return { taxi, delivery, lastDelivery, home, work };
}
