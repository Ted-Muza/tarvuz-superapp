import { TAXI_API_URL } from './config';
import { requestJson } from './http';

export type Point = { lat: number; lon: number; text?: string };

export type Tariff = { tariff_id: number; name: string; car: string; sum: number | null; min: boolean };

export type AddressHint = { title: string; sub: string; lat: number; lon: number };

export type TaxiOrder = {
  order_id: number;
  state_id: number | null;
  state_kind: string | null;
  car: string;
  car_number: string;
  eta_min: number | null;
  driver_name: string;
  driver_phone: string;
  from: string;
  to: string;
  sum: number | null;
};

/**
 * The Tarvuz Taxi proxy (backend of Ted-Muza/taxiapp). The super app does not talk to Taxi Master itself.
 * Sign-in: the Tarvuz Go session is exchanged for a taxi session (POST /api/login/tarvuz, see docs/taxi-bridge.md),
 * so the client enters the SMS code only once.
 */
export const taxiApi = {
  exchange: (goToken: string) =>
    requestJson<{ token: string; phone: string; name: string }>(TAXI_API_URL, '/api/login/tarvuz', {
      method: 'POST',
      body: { go_token: goToken },
    }),

  reverse: (token: string, lat: number, lon: number) =>
    requestJson<{ title: string }>(TAXI_API_URL, `/api/reverse?lat=${lat}&lon=${lon}`, { token }),

  addresses: (token: string, q: string) =>
    requestJson<{ items: AddressHint[] }>(TAXI_API_URL, `/api/addresses?q=${encodeURIComponent(q)}`, { token }),

  quote: (token: string, src: Point, dst: Point | null) =>
    requestJson<{ tariffs: Tariff[]; open: boolean }>(TAXI_API_URL, '/api/quote', {
      method: 'POST',
      body: { src, dst },
      token,
    }),

  order: (token: string, src: Point, dst: Point | null, tariffId: number, comment = '') =>
    requestJson<{ order_id: number }>(TAXI_API_URL, '/api/orders', {
      method: 'POST',
      body: { src, dst, tariff_id: tariffId, comment },
      token,
    }),

  active: (token: string) => requestJson<{ order_id: number | null }>(TAXI_API_URL, '/api/orders/active', { token }),

  status: (token: string, id: number) => requestJson<TaxiOrder>(TAXI_API_URL, `/api/orders/${id}`, { token }),

  cancel: (token: string, id: number) =>
    requestJson<{ ok: boolean }>(TAXI_API_URL, `/api/orders/${id}/cancel`, { method: 'POST', token }),
};

/** Taxi Master state kinds as words for the client. */
export function stateText(kind: string | null): string {
  switch (kind) {
    case 'new_order':
      return 'Haydovchi qidirilmoqda · Ищем водителя';
    case 'driver_assigned':
      return 'Haydovchi yo‘lda · Водитель едет';
    case 'car_at_place':
      return 'Mashina kutmoqda · Машина на месте';
    case 'client_inside':
      return 'Yo‘ldamiz · В пути';
    case 'finished':
      return 'Yetib keldik · Поездка завершена';
    case 'aborted':
      return 'Bekor qilindi · Отменён';
    default:
      return 'Buyurtma qabul qilindi · Заказ принят';
  }
}

export function isFinal(kind: string | null): boolean {
  return kind === 'finished' || kind === 'aborted';
}
