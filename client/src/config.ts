import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  goApiUrl?: string;
  taxiApiUrl?: string;
};

const trim = (s: string) => s.replace(/\/+$/, '');

/** Tarvuz Go backend: the shared client account (SMS login, profile, addresses). */
export const GO_API_URL = trim(extra.goApiUrl ?? 'https://api.tarvuzgo.uz/api/v1');

/** The Tarvuz Taxi proxy in front of Taxi Master. Taxi orders go only through it. */
export const TAXI_API_URL = trim(extra.taxiApiUrl ?? 'https://mmm.tarvuztaxi.uz');
