import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ClientProfile, goApi } from './goApi';
import { ApiError } from './http';
import { keys, load, save } from './storage';
import { taxiApi } from './taxiApi';

type Auth = {
  ready: boolean;
  client: ClientProfile | null;
  goToken: string | null;
  /** Taxi session, created from the Tarvuz Go session on first use. */
  taxiToken: () => Promise<string>;
  signIn: (token: string, client: ClientProfile) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [goToken, setGoToken] = useState<string | null>(null);
  const [client, setClient] = useState<ClientProfile | null>(null);
  const [taxi, setTaxi] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const token = await load(keys.goToken);
      if (token) {
        try {
          setClient(await goApi.me(token));
          setGoToken(token);
          setTaxi(await load(keys.taxiToken));
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) {
            await save(keys.goToken, null);
            await save(keys.taxiToken, null);
          } else {
            setGoToken(token); // offline: keep the session
          }
        }
      }
      setReady(true);
    })();
  }, []);

  const signIn = useCallback(async (token: string, profile: ClientProfile) => {
    await save(keys.goToken, token);
    await save(keys.taxiToken, null);
    setGoToken(token);
    setClient(profile);
    setTaxi(null);
  }, []);

  const signOut = useCallback(async () => {
    await save(keys.goToken, null);
    await save(keys.taxiToken, null);
    setGoToken(null);
    setClient(null);
    setTaxi(null);
  }, []);

  const taxiToken = useCallback(async () => {
    if (taxi) return taxi;
    if (!goToken) throw new ApiError(401, 'Avval kiring · Сначала войдите');
    const res = await taxiApi.exchange(goToken);
    await save(keys.taxiToken, res.token);
    setTaxi(res.token);
    return res.token;
  }, [taxi, goToken]);

  const value = useMemo(
    () => ({ ready, client, goToken, taxiToken, signIn, signOut }),
    [ready, client, goToken, taxiToken, signIn, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}

/** A taxi request that gets a fresh taxi session once if the old one has expired. */
export async function withTaxi<T>(auth: Auth, fn: (token: string) => Promise<T>): Promise<T> {
  const token = await auth.taxiToken();
  try {
    return await fn(token);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      await save(keys.taxiToken, null);
      throw new ApiError(401, 'Taksi sessiyasi tugadi, qayta urinib ko‘ring · Сессия такси истекла, попробуйте ещё раз');
    }
    throw e;
  }
}
