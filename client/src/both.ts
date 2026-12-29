import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api as courierApi, clearToken, getToken as courierToken } from '@/kuryer/api';
import { clockOffset } from '@/kuryer/clock';
import { dropTrack, hasLocationPermission, startLocationUpdates, stopLocationUpdates, willTake } from '@/kuryer/location';
import { forgetPush, registerPush } from '@/kuryer/push';
import { Offer, shopOf, splitOffers } from '@/kuryer/steps';
import { stopOnline } from '@/taxi-meter/online';
import { driverLogout, driverToken, DriverState, TaxiError, taxiDriver } from '@/taxiDriver';

/**
 * One person, two services: a taxi driver whom the administrator let take the orders of Tarvuz Go as well.
 *
 * He works from the taxi's screen. While he is free the courier's shift is open too and the free deliveries stand in the
 * same "Efir". Only one of the two has him at a time:
 * - he has a taxi order → the courier's shift is closed, no delivery is offered to him;
 * - he takes a delivery → the taxi server is told he is on a break ("delivery"), no passenger is offered to him, and he
 *   works on the courier's screen; when nothing is left to deliver the break ends by itself.
 */
const PAUSED = 'pro.taxiPausedForDelivery.v1';
/** The courier's shift was opened from the taxi's screen: only such a shift is closed from there. */
const SHIFT = 'pro.deliveryShiftFromTaxi.v1';

/** Before a delivery is taken: the taxi stops offering. Refuses when a passenger's order is already his. */
export async function pauseTaxi(): Promise<void> {
  if (!(await driverToken())) return;
  let me: DriverState;
  try {
    me = await taxiDriver.me();
  } catch (e) {
    // signed out of the taxi, or its server is silent: nobody can offer him a passenger through it either
    if (e instanceof TaxiError || e instanceof Error) return;
    throw e;
  }
  if (!me.online || me.onBreak) return;
  if (me.order) throw new TaxiError('TAXI_ORDER', 409);
  await taxiDriver.setBreak(me.id, true);
  await AsyncStorage.setItem(PAUSED, String(me.id));
}

/** Nothing is left to deliver: passengers may be offered again. Does nothing when the taxi was not paused from here. */
export async function resumeTaxi(): Promise<boolean> {
  const id = await AsyncStorage.getItem(PAUSED);
  if (!id || !(await driverToken())) return false;
  await taxiDriver.setBreak(Number(id), false);
  await AsyncStorage.removeItem(PAUSED);
  return true;
}

export type DeliverySide = { on: boolean; offers: Offer[]; error: string | null; held: number };

/** The delivery side of the taxi driver's screen: keeps the courier's shift in step with the taxi and brings the free deliveries. */
export function useDeliverySide(me: DriverState | null, front: boolean, texts: { title: string; body: string }, onMine: () => void): DeliverySide {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [on, setOn] = useState(false);
  const [held, setHeld] = useState(0);
  const wanted = !!me?.courierOn && !!me.online && !!courierToken();
  // on a break for a delivery the shift stays: it is that delivery's
  const open = wanted && !me?.order;
  const busy = useRef(false);
  const mine = useRef(onMine);
  mine.current = onMine;
  const text = useRef(texts);
  text.current = texts;

  const step = useCallback(async () => {
    if (!me || busy.current) return;
    busy.current = true;
    try {
      if (!open) {
        setOn(false);
        setOffers([]);
        if (courierToken() && (await AsyncStorage.getItem(SHIFT))) {
          await courierApi.post('/couriers/me/shifts/end');
          await AsyncStorage.removeItem(SHIFT);
          await stopLocationUpdates().catch(() => undefined);
        }
        return;
      }
      const who = await courierApi.get<{ status: string }>('/couriers/me');
      if (who.status !== 'ONLINE' && who.status !== 'BUSY') {
        await courierApi.post('/couriers/me/shifts/start');
        await AsyncStorage.setItem(SHIFT, '1');
        registerPush().catch(() => undefined);
      }
      if (await hasLocationPermission()) await startLocationUpdates(text.current.title, text.current.body).catch(() => undefined);
      setOn(true);
      setError(null);
    } catch (e) {
      setOn(false);
      setError(e instanceof Error ? e.message : 'x');
    } finally {
      busy.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id, open]);

  // on every change, and once in half a minute: a step that failed for want of network is tried again
  useEffect(() => {
    void step();
    const timer = setInterval(() => void step(), 30000);
    return () => clearInterval(timer);
  }, [step]);

  const paused = !!me?.onBreak && me.breakReason === 'delivery';
  useEffect(() => {
    if (!front || !on) return;
    let gone = false;
    const ask = async () => {
      try {
        const [list, deliveries] = await Promise.all([courierApi.get<Offer[]>('/couriers/me/offers'), courierApi.get<unknown[]>('/couriers/me/deliveries')]);
        if (gone) return;
        const { mine: own, open: free } = splitOffers(list, Date.now() + clockOffset());
        setOffers(free);
        setHeld(deliveries.length);
        // an order for him alone, or one the office has put on him: that is the courier's screen, with its countdown and steps
        if (own || deliveries.length) mine.current();
        else if (paused) await resumeTaxi().catch(() => undefined);
      } catch {
        /* the last list stays */
      }
    };
    void ask();
    const timer = setInterval(ask, 3000);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [front, on, paused]);

  return { on, offers: on ? offers : [], error, held };
}

/** Takes a free delivery from the taxi's screen. true: it is his, the courier's screen goes on from here. */
export async function takeDelivery(offer: Offer): Promise<boolean> {
  await pauseTaxi();
  try {
    await willTake(offer.delivery.order.id, shopOf(offer.delivery.order).name).catch(() => undefined);
    const r = await courierApi.post<{ accepted: boolean }>(`/couriers/offers/${offer.id}/respond`, { accept: true });
    if (!r.accepted) await resumeTaxi().catch(() => undefined);
    return r.accepted;
  } catch (e) {
    await resumeTaxi().catch(() => undefined);
    throw e;
  }
}

/** Signing out is of the whole person: the other role does not stay signed in on the phone behind his back. */
export async function signOutCourier(): Promise<void> {
  if (!courierToken()) return;
  await courierApi.post('/couriers/me/shifts/end').catch(() => undefined);
  await stopLocationUpdates().catch(() => undefined);
  await forgetPush().catch(() => undefined);
  await dropTrack().catch(() => undefined);
  clearToken();
  await AsyncStorage.multiRemove([SHIFT, PAUSED]).catch(() => undefined);
}
export async function signOutDriver(): Promise<void> {
  if (!(await driverToken())) return;
  const me = await taxiDriver.me().catch(() => null);
  if (me?.online && !me.order) await taxiDriver.online(me.id, false).catch(() => undefined);
  await stopOnline().catch(() => undefined);
  await driverLogout();
}
