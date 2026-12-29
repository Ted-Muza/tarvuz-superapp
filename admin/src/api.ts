/**
 * The admin site talks to the Tarvuz Go backend (the super app's server). Staff sign in with a workplace that has the
 * right `superapp.manage` (the whole site) or `market.jobs` (a phone operator: only the requests for services). The tokens
 * live in localStorage: a call card of the taxi operator's desk opens this site in a new tab on every call, and the
 * operator must not sign in again each time. «Выйти» signs out.
 */
export const API_URL = (import.meta.env.VITE_API_URL || 'https://api.tarvuzgo.uz/api/v1').replace(/\/+$/, '');
export const API_ORIGIN = API_URL.replace(/^(https?:\/\/[^/]+).*$/, '$1');

export type Staff = { id: string; fullName: string; roles: string[]; permissions: string[] };
type Session = { accessToken: string; refreshToken: string; user: Staff };

const KEY = 'tarvuz.admin.session';
let session: Session | null = read();
let onSignedOut: () => void = () => {};

function read(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function write(next: Session | null) {
  session = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // private mode: the session lives until the page is reloaded
  }
}

export const currentUser = () => session?.user ?? null;
export const setSignedOutHandler = (fn: () => void) => (onSignedOut = fn);
export function signOut() {
  write(null);
  onSignedOut();
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function parse(res: Response) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}

async function raw(path: string, init: RequestInit, token?: string): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(`${API_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, 'Нет связи с сервером · Server bilan aloqa yo‘q');
  }
}

/** A request as the signed-in staff member; an expired access token is renewed once with the refresh token. */
export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!session) throw new ApiError(401, 'Войдите заново');
  let res = await raw(path, init, session.accessToken);
  if (res.status === 401 && session) {
    const renewed = await raw('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: session.refreshToken }) });
    const body = renewed.ok ? await parse(renewed) : null;
    if (!body?.accessToken) {
      signOut();
      throw new ApiError(401, 'Сессия закончилась, войдите заново · Qayta kiring');
    }
    write({ ...session, accessToken: body.accessToken });
    res = await raw(path, init, body.accessToken);
  }
  const body = await parse(res);
  if (!res.ok) {
    const message = body?.message ?? res.statusText;
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : String(message));
  }
  return body as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body: JSON.stringify(body ?? {}) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

/** Uploads one picture (multipart) as the signed-in staff member and returns its URL on the server. */
export async function uploadImage(path: string, file: File): Promise<string> {
  if (!session) throw new ApiError(401, 'Войдите заново');
  // make sure the access token is fresh first: a cheap signed request renews it when needed
  await request('/auth/me').catch(() => undefined);
  const form = new FormData();
  form.append('file', file);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method: 'POST', headers: { Accept: 'application/json', Authorization: `Bearer ${session.accessToken}` }, body: form });
  } catch {
    throw new ApiError(0, 'Нет связи с сервером · Server bilan aloqa yo‘q');
  }
  const body = await parse(res);
  if (!res.ok || !body?.imageUrl) throw new ApiError(res.status, String(body?.message ?? res.statusText));
  return body.imageUrl as string;
}

/** Any of these lets a workplace into this site; each page then asks for its own right. */
const ENTRY_RIGHTS = ['superapp.manage', 'market.jobs', 'board.manage'];

/** Sign in. Only a workplace with one of the site's rights gets in — a Tarvuz Go workplace without them does not. */
export async function signIn(login: string, password: string): Promise<Staff> {
  const res = await raw('/auth/login', { method: 'POST', body: JSON.stringify({ login, password }) });
  const body = await parse(res);
  if (!res.ok || !body?.accessToken) {
    throw new ApiError(res.status, res.status === 429 ? 'Слишком много попыток, подождите минуту' : 'Неверный логин или пароль · Login yoki parol noto‘g‘ri');
  }
  const user = body.user as Staff;
  if (!ENTRY_RIGHTS.some((p) => user?.permissions?.includes(p))) {
    throw new ApiError(403, 'У этого логина нет доступа к админке Tarvuz · Bu login uchun ruxsat yo‘q');
  }
  write({ accessToken: body.accessToken, refreshToken: body.refreshToken, user });
  return user;
}

export const can = (permission: string) => !!session?.user.permissions.includes(permission);

export function assetUrl(url: string): string {
  return /^(https?:)?\/\//.test(url) ? url : `${API_ORIGIN}${url.startsWith('/') ? url : `/${url}`}`;
}

export type City = { id: string; name: string; nameUz?: string | null; centerLat?: number | null; centerLng?: number | null; zoom?: number | null };
/** The cities are public data: no session needed. */
export async function cities(): Promise<City[]> {
  const res = await raw('/cities', {});
  return res.ok ? ((await parse(res)) as City[]) : [];
}
