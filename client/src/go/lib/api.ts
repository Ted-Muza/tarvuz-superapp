import Constants from 'expo-constants';
import { PixelRatio } from 'react-native';
import { storage } from '@/go/web/storage';
import { localizeApiMessage } from './error-text';

const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string; siteUrl?: string };
const API_URL = (extra.apiUrl ?? 'https://api.tarvuzgo.uz/api/v1').replace(/\/+$/, '');
export const SITE_URL = (extra.siteUrl ?? 'https://app.tarvuzgo.uz').replace(/\/+$/, '');
const API_ORIGIN = API_URL.replace(/^(https?:\/\/[^/]+).*$/, '$1');
const TOKEN_STORAGE_KEY = 'delivery_mini_app_token';

/** Uploads are stored as `/uploads/...` and served from the API's origin. */
export function assetUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (/^(https?:)?\/\//.test(url) || url.startsWith('data:')) return url;
  return `${API_ORIGIN}${url.startsWith('/') ? url : `/${url}`}`;
}

/**
 * A photo at the size it is DRAWN — `widthDp` × `heightDp` on the screen — instead of the stored original (up to 1600 px,
 * 150–250 KB). The server cuts it to that box once and keeps the WebP (apps/api common/image-thumb.ts), so a menu row loads
 * ~5 KB, not 200 KB, and the phone does not decode a 1200×1600 picture for a 68 px square while scrolling.
 * Pixels are counted at most at 2× (sharp enough on every phone, a third of the 3× weight). Photos from other sites, and an
 * older server that does not know `?w=`, simply get the original.
 */
/** The point of a partner's cover the card keeps in view ("x,y" in percent), or null for the middle. */
export function coverFocusPoint(focus?: string | null): { x: number; y: number } | null {
  const m = /^(\d{1,3}),(\d{1,3})$/.exec(focus ?? '');
  return m ? { x: Math.min(100, Number(m[1])), y: Math.min(100, Number(m[2])) } : null;
}

export function thumbUrl(url: string | null | undefined, widthDp: number, heightDp?: number): string | undefined {
  const full = assetUrl(url);
  if (!full || !full.startsWith(`${API_ORIGIN}/uploads/`) || !/\.(jpe?g|png|webp)$/i.test(full)) return full;
  const scale = Math.min(PixelRatio.get(), 2);
  const w = Math.round(widthDp * scale);
  const h = heightDp ? Math.round(heightDp * scale) : 0;
  return `${full}?w=${w}${h ? `&h=${h}` : ''}`;
}

export function apiBaseUrl(): string {
  return API_URL;
}

export function getToken(): string | null {
  return storage.getItem(TOKEN_STORAGE_KEY);
}
export function setToken(token: string) {
  storage.setItem(TOKEN_STORAGE_KEY, token);
}
export function clearToken() {
  storage.removeItem(TOKEN_STORAGE_KEY);
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Called when the server says the session is over (401). */
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

/** How long each try of a reading request may take, and how long a writing one (an order, a payment: never repeated by itself). */
const GET_ATTEMPTS_MS = [6000, 8000, 12000];
const WRITE_TIMEOUT_MS = 30000;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  // A request that hangs on a bad connection is dropped and, when it only reads (GET), asked again at once: without this
  // the phone waits for the system's own limit (about a minute) and the screen stays empty all that time.
  const isGet = (options.method ?? 'GET').toUpperCase() === 'GET';
  const limits = isGet ? GET_ATTEMPTS_MS : [WRITE_TIMEOUT_MS];
  let res: Response | null = null;
  let text: string | null = null;
  for (let attempt = 0; attempt < limits.length; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limits[attempt]);
    try {
      res = await fetch(`${API_URL}${path}`, { ...options, headers, signal: controller.signal });
      text = res.status === 204 ? '' : await res.text();
      break;
    } catch {
      res = null;
      if (attempt === limits.length - 1) throw new ApiError(0, "Internet aloqasi yo'q · Нет интернета");
    } finally {
      clearTimeout(timer);
    }
  }
  if (!res) throw new ApiError(0, "Internet aloqasi yo'q · Нет интернета");
  if (res.status === 401 && token) onUnauthorized?.();

  if (!res.ok) {
    let message = res.statusText || `HTTP ${res.status}`;
    try {
      const body = JSON.parse(text ?? '');
      message = body.message ?? message;
    } catch {
      // no JSON body — keep statusText
    }
    throw new ApiError(res.status, localizeApiMessage(Array.isArray(message) ? message.join(', ') : message));
  }

  if (res.status === 204) return undefined as T;
  return (text ? JSON.parse(text) : undefined) as T;
}

const getCache = new Map<string, { at: number; data: unknown; pending?: Promise<unknown> }>();

/** GET with a short in-memory cache: a repeat visit to a screen is instant, the data is refreshed after `ttlMs`. Identical calls in flight share one request. Only for public endpoints (the key has no user in it). */
function cachedGet<T>(path: string, ttlMs: number): Promise<T> {
  const hit = getCache.get(path);
  if (hit && hit.data !== undefined && Date.now() - hit.at < ttlMs) return Promise.resolve(hit.data as T);
  if (hit?.pending) return hit.pending as Promise<T>;
  const pending = request<T>(path, { method: 'GET' })
    .then((data) => {
      getCache.set(path, { at: Date.now(), data });
      return data;
    })
    .catch((e) => {
      if (hit && hit.data !== undefined) getCache.set(path, { at: hit.at, data: hit.data });
      else getCache.delete(path);
      throw e;
    });
  getCache.set(path, { at: hit?.at ?? 0, data: hit?.data, pending });
  return pending;
}

const SAVED_PREFIX = 'saved_get:';

/** The last good answer to a GET kept on the phone: shown at once on the next start, while the fresh one is on its way. */
export function readSaved<T>(path: string): T | null {
  try {
    const raw = storage.getItem(SAVED_PREFIX + path);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeSaved(path: string, data: unknown) {
  try {
    storage.setItem(SAVED_PREFIX + path, JSON.stringify(data));
  } catch {
    // not kept: the next start just waits for the server
  }
}

export function clearApiCache() {
  getCache.clear();
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  getCached: <T>(path: string, ttlMs = 60_000) => cachedGet<T>(path, ttlMs),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'DELETE', body: body ? JSON.stringify(body) : undefined }),
  /** A photo from the phone (uri from the camera / gallery). */
  uploadFile: <T>(path: string, file: { uri: string; name: string; type: string }) => {
    const formData = new FormData();
    formData.append('file', file as any);
    return request<T>(path, { method: 'POST', body: formData });
  },
};

// ── Domain types (mirrors apps/api DTOs — kept minimal to what the UI reads) ──

export interface Partner {
  id: string;
  name: string;
  type: 'RESTAURANT' | 'CAFE' | 'STORE' | 'OTHER';
  logoUrl?: string | null;
  coverUrl?: string | null;
  /** the point of the cover the card shows, "x,y" in percent; null = the middle */
  coverFocus?: string | null;
  galleryUrls?: string[];
  status: string;
  sponsored?: boolean;
  freeDelivery?: boolean; /** the biggest discount among the partner's dishes, percent (absent when none) */ promoPercent?: number;
  avgRating?: number | null;
  ratingCount?: number;
  etaMinMinutes?: number | null;
  etaMaxMinutes?: number | null;
  brandColor?: string | null;
  /** "Tez kunda / Скоро": still being set up — the card is shown with a mark, the menu cannot be opened. */
  comingSoon?: boolean;
  /** Present on the list/detail responses; each branch carries its live availability. */
  branches?: Branch[];
}

export interface SearchProductResult {
  id: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  price: string;
  oldPrice?: string | null;
  availability?: 'AVAILABLE' | 'OUT_OF_STOCK';
  categoryId?: string | null;
  /** Options of the dish — with them a found dish can go straight into the cart. */
  modifiers?: { id: string; name: string; priceDelta: string; isDefault: boolean }[];
  partnerId: string;
  partnerName: string;
  branchId: string;
  branchName: string;
  /** The found branch's minimum order, needed by the cart. */
  branchMinOrderAmount?: string | null;
  /** Whether the found branch is taking orders right now (working hours + the manual switch). */
  branchIsOpen?: boolean;
  branchNextOpenAt?: string | null;
}

export interface SearchResult {
  partners: Partner[];
  products: SearchProductResult[];
}

export interface Branch {
  id: string;
  name: string;
  address?: string | null;
  district?: string | null;
  operationalStatus: 'OPEN' | 'CLOSED' | 'BREAK' | 'TEMPORARILY_CLOSED';
  /** The manual switch combined with the working hours — what the customer should see. */
  effectiveStatus?: 'OPEN' | 'CLOSED' | 'BREAK' | 'TEMPORARILY_CLOSED';
  isOpenNow?: boolean;
  /** When it opens next (ISO), if it is closed and will open by itself. */
  nextOpenAt?: string | null;
  preparationTimeMin: number;
  minOrderAmount?: string | null;
  partner?: { id: string; name: string; type: 'RESTAURANT' | 'CAFE' | 'STORE' | 'OTHER'; comingSoon?: boolean };
  avgRating?: number | null;
  ratingCount?: number;
}

export interface CatalogCategory {
  id: string;
  name: string;
  sortOrder: number;
  /** How many products the category has in all — `products` may hold only the first page of them. */
  productCount?: number;
  products: CatalogProduct[];
}

/** One page of a branch's products (…/catalog/products). */
export interface CatalogProductsPage {
  items: CatalogProduct[];
  total: number;
}

export interface CatalogProduct {
  id: string;
  partnerId: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  price: string;
  oldPrice?: string | null;
  availability: 'AVAILABLE' | 'OUT_OF_STOCK';
  categoryId?: string | null;
  modifiers: { id: string; name: string; priceDelta: string; isDefault: boolean }[];
}

/** A dish found by search, in the shape the cart and the option sheet work with. */
export function searchProductToCatalog(p: SearchProductResult): CatalogProduct {
  return {
    id: p.id,
    partnerId: p.partnerId,
    name: p.name,
    description: p.description ?? null,
    imageUrl: p.imageUrl ?? null,
    price: p.price,
    oldPrice: p.oldPrice ?? null,
    availability: p.availability ?? 'AVAILABLE',
    categoryId: p.categoryId ?? null,
    modifiers: p.modifiers ?? [],
  };
}

export interface OrderSummary {
  id: string;
  /** The 6+ digit check number — the same one the restaurant and the courier see. */
  orderNumber?: number;
  status: string;
  total: string;
  currency: string;
  createdAt: string;
  partner: { name: string };
}

export interface ReorderPreview {
  partnerId: string;
  branchId: string;
  items: { product: CatalogProduct; quantity: number; modifierIds: string[]; comment?: string }[];
  unavailableCount: number;
}

export interface OrderDetail extends OrderSummary {
  items: { id: string; quantity: number; price: string; product: { name: string }; modifiers?: { modifier?: { name: string } | null }[] }[];
  /** The check number the restaurant's own cash register gave the order (when it told us): the number written on the bag. */
  posNumber?: string | null;
  statusHistory: { toStatus: string; createdAt: string }[];
  delivery?: { courier?: { fullName: string; phone: string; photoUrl?: string | null; vehicle?: string; rating?: number } | null } | null;
  payment?: { method: string; status: string } | null;
  branch: { name: string; address?: string | null; latitude?: number | null; longitude?: number | null };
  client: { phone: string; firstName?: string | null };
  receiverPhone?: string | null;
  receiverName?: string | null;
  deliveryComment?: string | null;
  /** What the client / restaurant wrote for the courier ("call from the gate", "second floor"). */
  comment?: string | null;
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;
  scheduledAt?: string | null;
  fulfillmentType?: 'DELIVERY' | 'PICKUP';
  distanceKm?: string | null;
  /** For a courier: what he earns for this delivery (null while it cannot be known yet). */
  courierPay?: number | null;
  /** The delivery fee the client was spared on a first order: above 0 = a free first delivery (the client pays nothing for it). */
  deliveryFeeWaived?: string | null;
  source?: string;
}

export interface Banner {
  id: string;
  title: string;
  imageUrl: string;
  linkUrl?: string | null;
}

/** A saved delivery address (app/profile/addresses). */
export interface SavedAddress {
  id: string;
  label: string | null;
  street: string | null;
  house: string | null;
  apartment: string | null;
  comment: string | null;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
}
