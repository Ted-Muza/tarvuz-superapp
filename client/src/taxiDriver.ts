import AsyncStorage from '@react-native-async-storage/async-storage';
import { TAXI_CORE_URL } from '@/config';

/** The driver's side of Tarvuz Taxi's own dispatch server. The driver signs in with the phone and password the administrator gave. */
const TOKEN = 'taxiDriver.token.v1';

export type DriverOrder = {
  id: number;
  groupId?: number;
  state: 'offered' | 'assigned' | 'arrived' | 'in_trip' | 'payment' | 'done' | 'cancelled' | 'no_show' | 'searching';
  source: string;
  client: { phone: string; name: string | null };
  contactPhone: string | null;
  pickup: { text: string; lat: number | null; lon: number | null };
  destination: { text: string; lat: number | null; lon: number | null } | null;
  comment: string | null;
  surcharges: { name: string; amount?: number; percent?: number }[];
  estimate: number | null;
  total: number | null;
  payMethod: string;
  createdAt: string;
  pickupAt?: string | null;
  arrivedAt?: string | null;
  startedAt?: string | null;
  continuesOrderId?: number | null;
  receipt?: { boarding: number; distance: number; waiting: number; stops: number; idle: number; surcharges: { name: string; amount: number }[] } | null;
  meter?: { totalKm?: number; cityKm?: number; countryKm?: number; idleKm?: number; movingS?: number; idleS?: number } | null;
  finishedAt?: string | null;
  needsReview?: boolean;
};
export type AirOrder = { id: number; groupId?: number; pickup: string; destination: string | null; estimate: number | null; distanceM: number | null; requiredAttrs?: string[]; payMethod?: string | null; pickupAt?: string | null; tripM?: number | null; lat?: number | null; lon?: number | null };
/** A class of orders: `main` is the driver's own, the rest he turns on and off; every class has its own commission. */
export type TakeGroup = { id: number; name: string; level: number; percent: number; fixed: number; main: boolean; on: boolean };
export type PastOrder = { id: number; state: string; at: string; pickup: string; destination: string | null; groupId: number; payMethod: string | null; reason: string | null; total: number | null; net: number | null; km: number | null };
export type WeekDay = { date: string; orders: number; total: number; net: number };
export type DriverState = {
  id: number; name: string; callsign: string | null; car: string | null; online: boolean; balance: number; group: string | null;
  commissionPercent: number; commissionFixed: number; minBalance?: number; order: DriverOrder | null; offerLeftS: number | null; refuseLeftS?: number | null; air: AirOrder[];
  /** the tariff of the order (or of the driver's group) exactly as the server keeps it: the phone counts with the same numbers */
  tariff?: unknown;
  canContinue?: { id: number; total: number; finishedAt: string } | null;
  continuesSegments?: { zone: 'city' | 'country'; km: number }[] | null;
  today?: { orders: number; total: number };
  rating?: number; onlineSince?: string | null;
  groups?: TakeGroup[];
  /** delivery: the administrator's permission, and the driver's own switch */
  courierAccess?: boolean; courierOn?: boolean;
  onBreak?: boolean; breakReason?: string | null;
  /** the order taken (or offered) while the current passenger is still in the car */
  next?: DriverOrder | null; nextLeftS?: number | null; nextRadiusM?: number | null;
};

export class TaxiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

let token: string | null | undefined;
export async function driverToken(): Promise<string | null> {
  if (token === undefined) token = await AsyncStorage.getItem(TOKEN);
  return token;
}
export async function driverLogout() {
  token = null;
  await AsyncStorage.removeItem(TOKEN);
}

async function call<T>(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown, auth = true): Promise<T> {
  const t = auth ? await driverToken() : null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(`${TAXI_CORE_URL}/api/v1/${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctl.signal,
    });
    const text = await r.text();
    let j: any = null;
    try {
      j = text ? JSON.parse(text) : null;
    } catch {
      /* not JSON */
    }
    if (!r.ok) throw new TaxiError(String((Array.isArray(j?.message) ? j.message.join(', ') : j?.message) ?? `xato ${r.status}`), r.status);
    return j as T;
  } finally {
    clearTimeout(timer);
  }
}

/** A manoeuvre on the way: `at` metres from the start of the route, `m` metres from the previous manoeuvre. */
export type NavStep = { text: string; m: number; lat: number; lon: number; at?: number; turn?: string; exit?: number; name?: string };
export type NavRoute = { km: number; minutes: number; meters?: number; seconds?: number; line: [number, number][]; steps: NavStep[]; approx: boolean };

export const taxiDriver = {
  async login(phone: string, password: string) {
    const r = await call<{ token: string }>('auth/driver/login', 'POST', { phone, password }, false);
    token = r.token;
    await AsyncStorage.setItem(TOKEN, r.token);
  },
  /** `next=1`: this app can show the next order during a trip, so the server may offer it. */
  me: () => call<DriverState>('drivers/me?next=1'),
  /** The way by road from one point to another: length, minutes, the line and the turns. */
  route: (from: { lat: number; lon: number }, to: { lat: number; lon: number }, lang: 'ru' | 'uz') => call<NavRoute>(`route?from=${from.lat},${from.lon}&to=${to.lat},${to.lon}&steps=1&lang=${lang}`),
  online: (id: number, online: boolean) => call(`drivers/${id}/online`, 'POST', { online }),
  position: (id: number, lat: number, lon: number) => call(`drivers/${id}/position`, 'POST', { lat, lon, t: Math.round(Date.now() / 1000) }),
  takes: (id: number, body: { groupIds?: number[]; courier?: boolean }) => call<{ groups: TakeGroup[] }>(`drivers/${id}/takes`, 'POST', body),
  setBreak: (id: number, on: boolean) => call(`drivers/${id}/break`, 'POST', { on, reason: 'delivery' }),
  past: (before?: number) => call<PastOrder[]>(`drivers/me/orders${before ? `?before=${before}` : ''}`),
  week: () => call<WeekDay[]>('drivers/me/week'),
  /** where a push for this driver goes: this phone */
  device: (pushToken: string) => call('drivers/me/device', 'POST', { token: pushToken }),
  forgetDevice: (pushToken: string) => call('drivers/me/device/forget', 'POST', { token: pushToken }),
  accept: (orderId: number) => call(`orders/${orderId}/accept`, 'POST', {}),
  refuse: (orderId: number, reason = 'Отказ водителя') => call(`orders/${orderId}/refuse`, 'POST', { reason }),
  /** A client picked up on the street, or the continuation of an order closed by mistake. */
  street: (body: { lat?: number; lon?: number; continueOf?: number }) => call<DriverOrder>('orders/street', 'POST', body),
  reasons: () => call<{ driver: string[] }>('cancel-reasons'),
  ledger: (id: number) => call<{ at: string; amount: number; kind: string; orderId: number | null; note: string | null }[]>(`drivers/${id}/ledger`),
  arrived: (orderId: number) => call(`orders/${orderId}/arrived`, 'POST', {}),
  start: (orderId: number) => call(`orders/${orderId}/start`, 'POST', {}),
  noShow: (orderId: number) => call(`orders/${orderId}/no-show`, 'POST', {}),
  finish: (orderId: number, body: { fixes: unknown[]; stopMin: number; payMethod: 'cash' | 'card'; appTotal: number }) => call<DriverOrder>(`orders/${orderId}/finish`, 'POST', body),
};
