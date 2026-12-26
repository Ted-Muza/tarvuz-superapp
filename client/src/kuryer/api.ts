import Constants from 'expo-constants';
import { storage } from '@/go/web/storage';
import { localizeApiMessage } from '@/go/lib/error-text';
import { noteServerTime } from './clock';

const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string; siteUrl?: string };
const API_URL = (extra.apiUrl ?? 'https://api.tarvuzgo.uz/api/v1').replace(/\/+$/, '');
export const SITE_URL = (extra.siteUrl ?? 'https://app.tarvuzgo.uz').replace(/\/+$/, '');
const API_ORIGIN = API_URL.replace(/^(https?:\/\/[^/]+).*$/, '$1');
// the courier's own session: the client side of the app (Tarvuz Go orders, the masters' section) keeps its token under another key
const TOKEN_STORAGE_KEY = 'tarvuz_pro_courier_token';

/** Uploads are stored as `/uploads/...` and served from the API's origin. */
export function assetUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (/^(https?:)?\/\//.test(url) || url.startsWith('data:')) return url;
  return `${API_ORIGIN}${url.startsWith('/') ? url : `/${url}`}`;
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

/** The part of a fetch Response the upload callers read. */
export type FormResponse = { ok: boolean; status: number; statusText: string; text: () => Promise<string>; json: () => Promise<any> };

/**
 * Sends a multipart form (photos from the camera / gallery) with XMLHttpRequest. React Native's XHR sends the
 * `{ uri, name, type }` file parts the image picker gives; the fetch of this Expo version refuses them with
 * "Unsupported FormDataPart implementation". Same shape as fetch, so callers read it the same way.
 */
export function formFetch(url: string, init: { method?: string; body: FormData; headers?: Record<string, string> }): Promise<FormResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(init.method ?? 'POST', url);
    for (const [k, v] of Object.entries(init.headers ?? {})) xhr.setRequestHeader(k, v);
    xhr.timeout = 120000;
    xhr.onload = () => {
      const body = xhr.responseText ?? '';
      resolve({
        ok: xhr.status >= 200 && xhr.status < 300,
        status: xhr.status,
        statusText: xhr.statusText ?? '',
        text: async () => body,
        json: async () => JSON.parse(body),
      });
    };
    xhr.onerror = () => reject(new Error('network'));
    xhr.ontimeout = () => reject(new Error('timeout'));
    xhr.send(init.body);
  });
}

/** How long an ordinary request may take before it is given up as "no network". */
const REQUEST_LIMIT_MS = 20_000;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: { ok: boolean; status: number; statusText: string; text: () => Promise<string>; json: () => Promise<any> };
  const sentAt = Date.now();
  try {
    if (isFormData) res = await formFetch(`${API_URL}${path}`, { method: options.method, body: options.body as FormData, headers });
    else {
      // A phone's request has no time limit of its own: on a network that neither answers nor refuses it would hang
      // for minutes, and with it the button the courier pressed. (With the screen off the phone's timers sleep; there
      // the background service bounds its requests itself — location-hub.ts: oneAtATime.)
      const limit = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = limit ? setTimeout(() => limit.abort(), REQUEST_LIMIT_MS) : null;
      try {
        const answer = await fetch(`${API_URL}${path}`, { ...options, headers, ...(limit ? { signal: limit.signal } : {}) });
        // every answer says what time it is on the server: the courier's track is timed by it (clock.ts)
        noteServerTime(answer.headers?.get?.('date'), sentAt, Date.now());
        res = answer;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  } catch {
    throw new ApiError(0, "Internet aloqasi yo'q · Нет интернета");
  }
  if (res.status === 401 && token) onUnauthorized?.();

  if (!res.ok) {
    let message = res.statusText || `HTTP ${res.status}`;
    try {
      const body = await res.json();
      message = body.message ?? message;
    } catch {
      // no JSON body — keep statusText
    }
    throw new ApiError(res.status, localizeApiMessage(Array.isArray(message) ? message.join(', ') : message));
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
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
  /** A form with several fields and photos (e.g. the request to move to a car). */
  postForm: <T>(path: string, form: FormData) => request<T>(path, { method: 'POST', body: form }),
};

// ── Domain types (mirrors apps/api DTOs — kept minimal to what the UI reads) ──

export interface Partner {
  id: string;
  name: string;
  type: 'RESTAURANT' | 'CAFE' | 'STORE' | 'OTHER';
  logoUrl?: string | null;
  coverUrl?: string | null;
  galleryUrls?: string[];
  status: string;
  sponsored?: boolean;
  freeDelivery?: boolean;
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
  items: { product: CatalogProduct; quantity: number; modifierIds: string[] }[];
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
