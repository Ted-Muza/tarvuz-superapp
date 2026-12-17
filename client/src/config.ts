import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as { taxiApiUrl?: string; variant?: string };

/** The Tarvuz Taxi proxy in front of Taxi Master. Taxi orders go only through it. The Tarvuz Go addresses are in src/go/lib/api.ts. */
export const TAXI_API_URL = (extra.taxiApiUrl ?? 'https://mmm.tarvuztaxi.uz').replace(/\/+$/, '');

/** The same code builds two apps: Tarvuz (for clients) and Tarvuz Pro (for executors: masters, drivers, machinery owners). */
export const IS_PRO = extra.variant === 'pro';
