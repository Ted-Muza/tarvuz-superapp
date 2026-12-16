import * as SecureStore from 'expo-secure-store';
import { getToken } from '@/go/lib/api';
import { ApiError } from './http';
import { taxiApi } from './taxiApi';

/**
 * The taxi session is made from the Tarvuz Go session (the one SMS login of the super app):
 * POST /api/login/tarvuz at the taxi proxy, see docs/taxi-bridge.md. It is kept in the keystore together with the
 * Tarvuz Go token it was made from, so signing in with another number never reuses the old taxi session.
 */
const KEY = 'tarvuz.taxiSession';
let cached: { goToken: string; taxiToken: string } | null = null;

async function read() {
  if (cached) return cached;
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    cached = raw ? JSON.parse(raw) : null;
  } catch {
    cached = null;
  }
  return cached;
}

async function write(value: typeof cached) {
  cached = value;
  try {
    if (value) await SecureStore.setItemAsync(KEY, JSON.stringify(value));
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // no keystore: the session lives until the app is closed
  }
}

export async function taxiToken(): Promise<string> {
  const goToken = getToken();
  if (!goToken) throw new ApiError(401, 'Avval kiring · Сначала войдите');
  const saved = await read();
  if (saved && saved.goToken === goToken) return saved.taxiToken;
  const res = await taxiApi.exchange(goToken);
  await write({ goToken, taxiToken: res.token });
  return res.token;
}

/** A taxi request; an expired taxi session is made again once from the Tarvuz Go session. */
export async function withTaxi<T>(fn: (token: string) => Promise<T>): Promise<T> {
  try {
    return await fn(await taxiToken());
  } catch (e) {
    if (e instanceof ApiError && e.status === 401 && getToken()) {
      await write(null);
      return fn(await taxiToken());
    }
    throw e;
  }
}

/**
 * Account deletion: the taxi proxy's copy of the client goes too (called before the Tarvuz Go account is deleted, while
 * its session can still be exchanged). Best effort — an unreachable taxi server must not block deleting the account.
 */
export async function deleteTaxiData(): Promise<void> {
  try {
    await withTaxi((t) => taxiApi.deleteMe(t));
  } catch {
    // the taxi side stays; the client can also delete it at mmm.tarvuztaxi.uz/delete-account
  }
  await write(null);
}
