import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';
import { storage } from '@/go/web/storage';
import { api, clearToken, getToken, setToken, setUnauthorizedHandler } from './api';

export interface ClientProfile {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  phone: string | null;
}

type Role = 'client';

interface AuthState {
  role: Role | null;
  client: ClientProfile | null;
  loading: boolean;
  error: string | null;
  /** A saved session waits for the phone's fingerprint / Face ID check. */
  locked: boolean;
  unlock: () => Promise<boolean>;
  retry: () => void;
  refreshClient: () => Promise<void>;
  loginWithOtp: (phone: string, code: string, name?: string) => Promise<void>;
  logout: () => void;
  deleteAccount: () => Promise<void>;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
  setBiometricEnabled: (on: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}

const BIO_KEY = 'tarvuz_biometric';

/** "+998 90 123 45 67", "901234567" … → "+998901234567". */
export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 9) return `+998${digits}`;
  return `+${digits}`;
}

/**
 * The client session, the same as the website outside Telegram: browsing is open to everyone (error 'not_in_telegram'
 * there = a guest), and the SMS-code login is asked for only where it is needed — the cart, orders, the profile.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [client, setClient] = useState<ClientProfile | null>(null);
  const [loading, setLoading] = useState(() => !!getToken());
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [biometricEnabled, setBioState] = useState(() => storage.getItem(BIO_KEY) === '1');
  const [biometricAvailable, setBioAvailable] = useState(false);

  const refreshClient = useCallback(async () => {
    setClient(await api.get<ClientProfile>('/clients/me'));
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setClient(null);
    setLocked(false);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync()])
      .then(([hw, enrolled]) => setBioAvailable(hw && enrolled))
      .catch(() => setBioAvailable(false));
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!getToken()) {
      setLoading(false);
      return;
    }
    if (storage.getItem(BIO_KEY) === '1' && attempt === 0) {
      setLocked(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .get<ClientProfile>('/clients/me')
      .then((me) => !cancelled && setClient(me))
      .catch((e) => {
        if (cancelled) return;
        // no signal: keep the session, show the retry screen; a refused session: signed out
        if (e?.status === 0) setError(String(e.message));
        else clearToken();
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const unlock = useCallback(async () => {
    const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'TarvuzGo' });
    if (!res.success) return false;
    setLocked(false);
    setAttempt((n) => n + 1);
    return true;
  }, []);

  const loginWithOtp = useCallback(async (phone: string, code: string, name?: string) => {
    const result = await api.post<{ accessToken: string; client: ClientProfile }>('/auth/client/otp/verify', {
      phone: normalizePhone(phone),
      code: code.trim(),
name: (name ?? '').trim(),
    });
    setToken(result.accessToken);
    setClient(result.client);
    setError(null);
  }, []);

  const deleteAccount = useCallback(async () => {
    await api.delete('/clients/me'); // Google Play / App Store: the account can be deleted inside the app
    logout();
  }, [logout]);

  const setBiometricEnabled = useCallback(async (on: boolean) => {
    if (on) {
      const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'TarvuzGo' });
      if (!res.success) return;
      storage.setItem(BIO_KEY, '1');
    } else storage.removeItem(BIO_KEY);
    setBioState(on);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      role: client ? 'client' : null,
      client,
      loading,
      error,
      locked,
      unlock,
      retry: () => setAttempt((n) => n + 1),
      refreshClient,
      loginWithOtp,
      logout,
      deleteAccount,
      biometricAvailable,
      biometricEnabled,
      setBiometricEnabled,
    }),
    [client, loading, error, locked, unlock, refreshClient, loginWithOtp, logout, deleteAccount, biometricAvailable, biometricEnabled, setBiometricEnabled],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
