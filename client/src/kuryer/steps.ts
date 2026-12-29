/**
 * The courier's order as the steps of one screen, the way the taxi section shows a trip (app/pro/courier/index.tsx):
 * a new order, the way to the restaurant, "picked up", the way to the client, "I am here", "delivered".
 *
 * Everything here is plain arithmetic over what the server of Tarvuz Go says: no phone, no network, no React, so the rules
 * are checked by tests/courier-steps.test.cjs.
 */

/**
 * What the courier's screen shows for an order. `assigned`: the order is his but not yet on its way to him (it waits for
 * his "accept", or the server is still writing it over to him); `off`: it is no longer his job (cancelled, stopped).
 */
export type Stage = 'assigned' | 'toShop' | 'toClient' | 'atClient' | 'done' | 'off';
/** The server's own steps (POST /orders/:id/<action>). */
export type Action = 'accept' | 'pickup' | 'start' | 'arrived' | 'delivered';
/** What the courier confirms on the screen. "Picked up" also starts the delivery: the server keeps these as two steps, a courier does not. */
export type Goal = 'accept' | 'pickup' | 'arrived' | 'delivered';

const CHAIN = ['ASSIGNED', 'COURIER_ACCEPTED', 'PICKED_UP', 'IN_DELIVERY', 'ARRIVED', 'DELIVERED'];
/** STEP[i] takes the order from CHAIN[i] to CHAIN[i + 1]. */
const STEP: Action[] = ['accept', 'pickup', 'start', 'arrived', 'delivered'];
/** Where in the chain the order is once the courier's confirmation has gone through. */
const GOAL_AT: Record<Goal, number> = { accept: 1, pickup: 3, arrived: 4, delivered: 5 };

export function stageOf(status: string | null | undefined): Stage {
  switch (status) {
    case 'COURIER_ACCEPTED':
      return 'toShop';
    case 'PICKED_UP':
    case 'IN_DELIVERY':
      return 'toClient';
    case 'ARRIVED':
      return 'atClient';
    case 'DELIVERED':
      return 'done';
    case 'CANCELLED':
    case 'FAILED':
      return 'off';
    default:
      // ASSIGNED waits for his "accept". Anything else the server shows him as his own is an order on its way to him: for
      // a moment after he takes an offer it is still "ready for delivery", until the server has written both steps. An
      // order is called ended only when the server says so: a state this build does not know is never read as "cancelled".
      return 'assigned';
  }
}

/** Still the courier's job: he has to do something with it. */
export const isOpen = (status: string | null | undefined) => !['done', 'off'].includes(stageOf(status));

/**
 * The server steps that take the order from where it is to what the courier confirmed, in order. Empty when the order is
 * already there (the step was done from another phone or by the dispatcher) or is not on the courier's way at all.
 * A step that failed half-way is finished by the next confirmation: "picked up" went through but "start" did not — then
 * "I am here" sends start and arrived.
 */
export function actionsFor(status: string | null | undefined, goal: Goal): Action[] {
  const at = CHAIN.indexOf(String(status));
  if (at < 0) return [];
  return STEP.slice(at, GOAL_AT[goal]);
}

/** The confirmation the screen asks for at this stage (null: nothing to confirm). */
export function goalOf(stage: Stage): Goal | null {
  return stage === 'assigned' ? 'accept' : stage === 'toShop' ? 'pickup' : stage === 'toClient' ? 'arrived' : stage === 'atClient' ? 'delivered' : null;
}

// ── where the courier is against the restaurant ─────────────────────────────────────────────────────────────────────

export type Point = { lat: number; lon: number };

/** Straight-line metres between two points. */
export function metres(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h))));
}

/** The server takes "picked up" only this close to the restaurant (its PICKUP_MAX_DISTANCE_M)… */
export const PICKUP_MAX_M = 300;
/** …counts the phone's stated GPS error in the courier's favour, at most this much… */
export const ACCURACY_ALLOWANCE_M = 150;
/** …and calls the courier "at the restaurant" within this many metres. */
export const AT_SHOP_M = 120;

export type ShopState = {
  /** metres to the restaurant; null when the phone has no position or the restaurant has no point on the map */
  metres: number | null;
  /** at the door: the screen shows the order number and the contents to check */
  near: boolean;
  /** the server will take "picked up" from here (true when it cannot be measured: the step then goes, and the server says what it lacks) */
  canPick: boolean;
};

export function shopState(pos: (Point & { accuracy?: number | null }) | null | undefined, shop: Point | null | undefined): ShopState {
  if (!shop) return { metres: null, near: false, canPick: true };
  if (!pos) return { metres: null, near: false, canPick: true };
  const m = metres(pos, shop);
  const allowance = Math.min(Math.max(Number(pos.accuracy ?? 0) || 0, 0), ACCURACY_ALLOWANCE_M);
  return { metres: m, near: m - allowance <= AT_SHOP_M, canPick: m - allowance <= PICKUP_MAX_M };
}

// ── what the order says ─────────────────────────────────────────────────────────────────────────────────────────────

/** GET /orders/:id as a courier sees it (only what the screen reads). */
export type CourierOrder = {
  id: string;
  orderNumber?: number | null;
  posNumber?: string | null;
  status: string;
  source?: string | null;
  staffCall?: boolean | null;
  total: string | number;
  currency?: string | null;
  paymentMethod?: string | null;
  comment?: string | null;
  deliveryComment?: string | null;
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;
  receiverPhone?: string | null;
  receiverName?: string | null;
  distanceKm?: string | number | null;
  tipAmount?: string | number | null;
  deliveryFeeWaived?: string | number | null;
  courierPay?: number | null;
  createdAt?: string;
  partner?: { name?: string | null; phone?: string | null } | null;
  /** an offer carries the restaurant inside the branch (`branch.partner`), an order beside it (`partner`) */
  branch?: {
    id?: string;
    name?: string | null;
    address?: string | null;
    phone?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    partner?: { name?: string | null; phone?: string | null } | null;
  } | null;
  client?: { firstName?: string | null; lastName?: string | null; phone?: string | null } | null;
  deliveryAddress?: {
    label?: string | null;
    district?: string | null;
    street?: string | null;
    house?: string | null;
    apartment?: string | null;
    entrance?: string | null;
    floor?: string | null;
    comment?: string | null;
  } | null;
  delivery?: { acceptedAt?: string | null; pickedUpAt?: string | null; startedAt?: string | null; arrivedAt?: string | null; deliveredAt?: string | null } | null;
  payment?: { method?: string | null; status?: string | null; cashGiven?: string | number | null; cashChange?: string | number | null } | null;
  items?: { quantity: number; comment?: string | null; product: { name: string }; modifiers?: { modifier?: { name: string } | null }[] }[];
};

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/**
 * Names and addresses written in both languages at once ("Oqtepa Lavash, Фастфуд / Fastfud", "Адрес сообщит диспетчер /
 * Manzilni dispetcher aytadi"): only the half of the chosen language. Anything else ("Навоий, 12 / 3") stays as it is.
 */
export function oneTongue(v: string, ru: boolean): string {
  const at = v.indexOf(' / ');
  if (at < 0) return v;
  const a = v.slice(0, at).trim(), b = v.slice(at + 3).trim();
  if (!/[а-яё]{3}/i.test(a) || /[а-яё]/i.test(b) || !/[a-z]{4}/i.test(b)) return v;
  if (ru) return a;
  // "Name, Фастфуд / Fastfud": the name stands before both
  const comma = a.lastIndexOf(', ');
  return comma > 0 && !/[а-яё]/i.test(a.slice(0, comma)) ? `${a.slice(0, comma)}, ${b}` : b;
}

/** The office has not been told where to: the address is a request to phone the dispatcher. */
export const noAddress = (main: string) => /сообщит диспетчер|dispetcher ayt/i.test(main);

/**
 * A restaurant called a courier for its own order (in its cabinet, or by phone through the office — `staffCall`): there are
 * no dishes of ours in it, only the delivery, and its price is the meter's (GET /orders/:id/meter answers only for these).
 */
export const isCourierCall = (o: Pick<CourierOrder, 'source'>) => o.source === 'PARTNER_COURIER';

export type Pay =
  /** take this much in cash; `given`: the note the client said he will pay with, `change`: what to give back */
  | { kind: 'cash'; amount: number; given: number | null; change: number | null }
  /** already paid: nothing to take */
  | { kind: 'paid' }
  /** card or online, not confirmed as paid: no cash is taken; the office knows how it is paid */
  | { kind: 'cashless'; method: 'card' | 'online' | 'other' }
  /** a courier call: the price is the meter's, taken from the receiver at the door */
  | { kind: 'meter' };

/** What the courier takes from the client at the door. */
export function payOf(o: CourierOrder): Pay {
  if (isCourierCall(o)) return { kind: 'meter' };
  if (o.payment?.status === 'PAID') return { kind: 'paid' };
  const method = String(o.payment?.method ?? o.paymentMethod ?? '').toUpperCase();
  if (method === 'CASH' || method === '') {
    const amount = num(o.total) ?? 0;
    const given = num(o.payment?.cashGiven);
    const said = num(o.payment?.cashChange);
    // the change is what the server counted; when it only knows the note, it is the note minus the sum
    const change = given != null && given > amount ? (said != null && said >= 0 ? said : given - amount) : null;
    return { kind: 'cash', amount, given: given != null && given > 0 ? given : null, change };
  }
  return { kind: 'cashless', method: method === 'CARD' ? 'card' : method === 'ONLINE' ? 'online' : 'other' };
}

/** The restaurant: what to call it, where it is, how to phone it. */
export function shopOf(o: CourierOrder, ru = true): { name: string; address: string; phone: string | null; point: Point | null } {
  // a call from the map stands under a service name of the office ("Tarvuz Kuryer — вызовы с карты"): the place itself is the branch
  const branch = oneTongue(text(o.branch?.name), ru);
  const written = text(o.partner?.name) || text(o.branch?.partner?.name);
  const partner = branch && /^tarvuz kuryer/i.test(written) ? '' : oneTongue(written, ru);
  const lat = num(o.branch?.latitude);
  const lon = num(o.branch?.longitude);
  return {
    // "Oshxona" alone, or "Oshxona · Chilonzor" when the branch has a name of its own
    name: partner && branch && !branch.toLowerCase().includes(partner.toLowerCase()) && !partner.toLowerCase().includes(branch.toLowerCase()) ? `${partner} · ${branch}` : partner || branch,
    address: oneTongue(text(o.branch?.address), ru),
    phone: text(o.branch?.phone) || text(o.partner?.phone) || text(o.branch?.partner?.phone) || null,
    point: lat != null && lon != null ? { lat, lon } : null,
  };
}

/** The person at the door: the receiver when the order is for someone else, otherwise the client. A Telegram-only client has no phone to call. */
export function clientOf(o: CourierOrder, ru = true): { name: string; phone: string | null; forSomeoneElse: boolean } {
  const receiverPhone = text(o.receiverPhone);
  const clientPhone = text(o.client?.phone);
  const own = [text(o.client?.firstName), text(o.client?.lastName)].filter(Boolean).join(' ');
  return {
    name: oneTongue(receiverPhone ? text(o.receiverName) || own : own, ru),
    phone: receiverPhone || (clientPhone && !clientPhone.startsWith('tg:') ? clientPhone : null),
    forSomeoneElse: !!receiverPhone,
  };
}

/**
 * Where to take the order, as the lines of the screen: the street and the house in large letters, the flat, the entrance and
 * the floor under them, and what the client wrote for the courier. `ru`: the words for flat / entrance / floor.
 */
export function dropOf(o: CourierOrder, ru: boolean): { main: string; details: string; note: string; point: Point | null } {
  const a = o.deliveryAddress;
  const street = [text(a?.street), text(a?.house)].filter(Boolean).join(', ');
  const written = oneTongue(text(o.deliveryComment), ru);
  const main = oneTongue(street, ru) || written || text(a?.label) || [text(a?.district)].filter(Boolean).join(', ');
  const details = [
    text(a?.apartment) && `${ru ? 'кв.' : 'xon.'} ${text(a?.apartment)}`,
    text(a?.entrance) && `${ru ? 'подъезд' : 'kirish'} ${text(a?.entrance)}`,
    text(a?.floor) && `${ru ? 'этаж' : 'qavat'} ${text(a?.floor)}`,
  ]
    .filter(Boolean)
    .join(' · ');
  // For a saved address the server writes the address line itself: "street, house, кв. N, comment" (order.service.ts).
  // That line says nothing new beside the pieces above; a line the client typed for this order does.
  const composed = [text(a?.street), text(a?.house), text(a?.apartment) && `кв. ${text(a?.apartment)}`, text(a?.comment)].filter(Boolean).join(', ');
  // what was written by hand is said once: not again when it already is the main line
  const notes = [text(a?.comment), written === composed ? '' : written].filter((s, i, all) => s && s !== main && all.indexOf(s) === i);
  const lat = num(o.deliveryLatitude);
  const lon = num(o.deliveryLongitude);
  return { main, details, note: notes.join(' · '), point: lat != null && lon != null ? { lat, lon } : null };
}

/** How many things are in the bag (0: a courier call or an order with no lines). */
export const itemCount = (o: Pick<CourierOrder, 'items'>) => (o.items ?? []).reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);

/** Seconds the courier has been at the client's door (0 before "I am here"). */
export function waitedS(o: CourierOrder, now: number): number {
  const at = o.delivery?.arrivedAt ? new Date(o.delivery.arrivedAt).getTime() : NaN;
  return Number.isFinite(at) ? Math.max(0, Math.round((now - at) / 1000)) : 0;
}
/** After this long at the door with no client the courier is told to report it instead of standing on. */
export const WAIT_HINT_S = 10 * 60;

// ── offers ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export type Offer = {
  id: string;
  /** an open order any free courier may take; otherwise the offer is for this courier alone */
  pool?: boolean;
  expiresAt: string;
  courierPay?: number | null;
  delivery: { order: CourierOrder };
};

/** The offer the whole screen is given to (for this courier alone, the one that runs out first), and the open orders listed under "free orders". */
export function splitOffers(offers: Offer[], now: number): { mine: Offer | null; open: Offer[] } {
  const live = offers.filter((o) => new Date(o.expiresAt).getTime() > now);
  const byEnd = (a: Offer, b: Offer) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
  return { mine: live.filter((o) => !o.pool).sort(byEnd)[0] ?? null, open: live.filter((o) => !!o.pool).sort(byEnd) };
}

/** Seconds left to answer (never below zero). */
export const secondsLeft = (expiresAt: string, now: number) => Math.max(0, Math.round((new Date(expiresAt).getTime() - now) / 1000));

// ── words and numbers ───────────────────────────────────────────────────────────────────────────────────────────────

/** 85000 → "85 000" (a plain space: the same on every phone). */
export function money(n: number | string | null | undefined): string {
  const v = num(n);
  return v == null ? '—' : String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** 1 240 m → "1,2 km"; 80 m → "80 m". */
export function distanceText(m: number | null | undefined, ru: boolean): string {
  if (m == null) return '';
  return m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} ${ru ? 'км' : 'km'}` : `${Math.round(m / 10) * 10} ${ru ? 'м' : 'm'}`;
}

/** 75 → "01:15". */
export const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
