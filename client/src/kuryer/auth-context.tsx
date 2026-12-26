import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { storage } from '@/go/web/storage';
import { api, clearToken, getToken, setToken, setUnauthorizedHandler } from './api';
import { stopLocationUpdates } from './location';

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

  const logout = useCallback(async () => {
    await stopLocationUpdates().catch(() => {});
    clearToken();
    storage.removeItem('courier_shift');
    setCourier(null);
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
        if (e?.status === 0) setError(String(e.message));
        else clearToken();
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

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
