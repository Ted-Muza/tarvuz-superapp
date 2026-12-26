import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState, useRef } from 'react';
import { storage } from '@/go/web/storage';
import { api, clearToken, getToken, setToken, setUnauthorizedHandler } from './api';
import { dropTrack, flushTrack, stopLocationUpdates } from './location';
import { forgetPush } from './push';

export interface CourierProfile {
  id: string;
  fullName: string;
  vehicle: string;
  status: 'ONLINE' | 'OFFLINE' | 'BUSY' | 'BLOCKED';
  photoUrl?: string | null;
  rating?: number;
}

interface AuthState {
  role: 'courier' | null;
  courier: CourierProfile | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
  refreshCourier: () => Promise<void>;
  completeCourierLogin: (result: { accessToken: string; courier: CourierProfile }) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}

/** The courier session of Tarvuz Go: the login and password the dispatcher gave, the token in the phone's keystore. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [courier, setCourier] = useState<CourierProfile | null>(null);
  const [loading, setLoading] = useState(() => !!getToken());
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const refreshCourier = useCallback(async () => {
    setCourier(await api.get<CourierProfile>('/couriers/me'));
  }, []);

  // Signing out talks to the server once more (the road still on the phone, this phone's push address). When the session
  // has run out, those requests are refused too, and each refusal asks to sign out again: one sign-out at a time.
  const leaving = useRef(false);
  const logout = useCallback(async () => {
    if (leaving.current) return;
    leaving.current = true;
    try {
      await stopLocationUpdates().catch(() => {}); // sends what is left of the road while the session still stands
      await forgetPush().catch(() => {});
    } finally {
      await dropTrack();
      clearToken();
      storage.removeItem('courier_shift');
      setCourier(null);
      leaving.current = false;
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .get<CourierProfile>('/couriers/me')
      .then((me) => !cancelled && setCourier(me))
      .catch((e) => {
        if (cancelled) return;
        // No network, or the server is restarting (a 5xx for a few seconds at every update of Tarvuz Go): the session
        // stands, the courier presses "retry". Only a refused session signs him out.
        const status = Number(e?.status ?? 0);
        if (status === 0 || status === 408 || status === 429 || status >= 500) setError(String(e?.message || status));
        else {
          void dropTrack();
          clearToken();
        }
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // The courier is known (signed in, or the app was opened again): what was left of his road when the last shift ended
  // with no network goes to the server now.
  const courierId = courier?.id;
  useEffect(() => {
    if (courierId) void flushTrack(8000, true);
  }, [courierId]);

  const completeCourierLogin = useCallback((result: { accessToken: string; courier: CourierProfile }) => {
    setToken(result.accessToken);
    setCourier(result.courier);
    setError(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      role: courier ? 'courier' : null,
      courier,
      loading,
      error,
      retry: () => setAttempt((n) => n + 1),
      refreshCourier,
      completeCourierLogin,
      logout,
    }),
    [courier, loading, error, refreshCourier, completeCourierLogin, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
