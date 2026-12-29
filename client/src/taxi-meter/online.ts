import AsyncStorage from '@react-native-async-storage/async-storage';
import { TAXI_CORE_URL } from '@/config';
import { hubStart, hubStop, oneAtATime, onFixes } from '@/location-hub';
import { AppState } from 'react-native';
import { stopOffer } from '@/offer-alert';
import { keepTaxiPush, registerTaxiPush } from './push';
import { showGiven } from '@/kuryer/notify';
import { goneWords, notifyLost, notifyOrder, watchHeld } from './notify';

/**
 * While the taxi driver is on the line, his position goes to the dispatch server even with the screen off or the app in the
 * background: Android keeps a foreground service with a visible notification. Without it the server would lose the driver
 * the moment he opens another app, and orders would stop coming to him.
 */
const WHO = 'taxiDriver.online.v1';
/** The order the service has rung for, while it is still offered. */
let ringing: number | null = null;

/** The position goes to the dispatch server, and the server is asked whether an order has been offered (the app may be in the background). */
async function exchange(lat: number, lon: number, t: number): Promise<void> {
  const raw = await AsyncStorage.getItem(WHO);
  const token = await AsyncStorage.getItem('taxiDriver.token.v1');
  if (!raw || !token) return;
  const { id, ru } = JSON.parse(raw) as { id: number; ru?: boolean };
  await fetch(`${TAXI_CORE_URL}/api/v1/drivers/${id}/position`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ lat, lon, t }),
  });
  const r = await fetch(`${TAXI_CORE_URL}/api/v1/drivers/me?next=1`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return;
  keepTaxiPush();
  const me = (await r.json()) as { offerLeftS?: number | null; nextLeftS?: number | null; next?: { id: number; state: string; pickup?: { text?: string }; destination?: { text?: string } | null; estimate?: number | null } | null; order?: { id: number; state: string; pickup?: { text?: string }; destination?: { text?: string } | null; estimate?: number | null } | null };
  // an order for him now, or the next one while he is still driving
  const o = me.order?.state === 'offered' ? me.order : me.next;
  if (o && o.state === 'offered') {
    const sum = o.estimate ? `≈ ${Math.round(o.estimate).toLocaleString('ru-RU')} ${ru ? 'сум' : 'so‘m'}` : '';
    if (ringing && ringing !== o.id) stopOffer(`taxi:${ringing}`); // that one is gone: the new one must not wait for it
    ringing = o.id;
    await notifyOrder({
      id: o.id, title: ru ? 'Новый заказ' : 'Yangi buyurtma', sum, place: `${o.pickup?.text ?? ''}${o.destination?.text ? ` → ${o.destination.text}` : ''}`,
      leftS: o === me.order ? me.offerLeftS : me.nextLeftS, token, card: AppState.currentState !== 'active',
    });
  } else if (ringing) {
    stopOffer(`taxi:${ringing}`);
    ringing = null;
  }
  // with the app open the screen says it itself
  if (AppState.currentState === 'active') return;
  const { gone, given } = await watchHeld(me);
  const mine = [me.order, me.next].find((x) => x?.id === given);
  if (mine) showGiven(`taxi-${mine.id}`, ru ? 'Диспетчер дал вам заказ' : 'Dispetcher sizga buyurtma berdi', `${mine.pickup?.text ?? ''}${mine.destination?.text ? ` → ${mine.destination.text}` : ''}`, 'tarvuzpro://pro/taxi', true);
  for (const id of gone) {
    const p = await fetch(`${TAXI_CORE_URL}/api/v1/drivers/me/orders`, { headers: { Authorization: `Bearer ${token}` } });
    const words = goneWords(id, p.ok ? ((await p.json()) as { id: number; state: string }[]) : null, !!ru);
    if (words) await notifyLost(...words);
  }
}

const withServer = oneAtATime();

// Every 3 seconds (an order waits 15 for its answer), from the app's one location service (location-hub.ts): it goes on through a trip and after it.
// The fix does not wait for the server's answer (no network right now: the next fix will go).
onFixes('online', async (locations) => {
  const l = locations[locations.length - 1];
  if (!l) return;
  withServer(Date.now(), () => exchange(l.coords.latitude, l.coords.longitude, Math.round(l.timestamp / 1000)));
});

export async function startOnline(driverId: number, title: string, body: string, ru = false): Promise<void> {
  await AsyncStorage.setItem(WHO, JSON.stringify({ id: driverId, ru }));
  void registerTaxiPush();
  await hubStart('online', { title, body, everyMs: 3000, best: false });
}

export async function stopOnline(): Promise<void> {
  await AsyncStorage.removeItem(WHO);
  await hubStop('online');
}
