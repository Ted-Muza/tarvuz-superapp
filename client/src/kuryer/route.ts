import { TAXI_CORE_URL } from '@/config';
import type { NavRoute } from '@/taxiDriver';
import { getToken } from './api';

/**
 * The way by road for a courier of Tarvuz Go: the length, the minutes, the line and the turns, from the same route server
 * the taxi driver's navigator uses (the taxi server, GET /api/v1/go/route). The courier's own Tarvuz Go session is the
 * pass: the taxi server asks the Tarvuz Go server whether it is a courier's, and answers nobody else.
 */
export async function courierRoute(from: { lat: number; lon: number }, to: { lat: number; lon: number }, lang: 'ru' | 'uz'): Promise<NavRoute> {
  const token = getToken();
  if (!token) throw new Error('signed out');
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), 15000);
  try {
    const answer = await fetch(`${TAXI_CORE_URL}/api/v1/go/route?from=${from.lat},${from.lon}&to=${to.lat},${to.lon}&steps=1&lang=${lang}`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      signal: limit.signal,
    });
    if (!answer.ok) throw new Error(`route ${answer.status}`);
    return (await answer.json()) as NavRoute;
  } finally {
    clearTimeout(timer);
  }
}
