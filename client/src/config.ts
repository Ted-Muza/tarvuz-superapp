import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as { taxiApiUrl?: string; taxiCoreUrl?: string; variant?: string };

/** The Tarvuz Taxi proxy in front of Taxi Master. Taxi orders go only through it. The Tarvuz Go addresses are in src/go/lib/api.ts. */
export const TAXI_API_URL = (extra.taxiApiUrl ?? 'https://mmm.tarvuztaxi.uz').replace(/\/+$/, '');

/** The same code builds two apps: Tarvuz (for clients) and Tarvuz Pro (for executors: masters, drivers, machinery owners). */
export const IS_PRO = extra.variant === 'pro';

/** Tarvuz Taxi's own dispatch server (replaces Taxi Master): the driver's taxi section of Tarvuz Pro works with it. */
export const TAXI_CORE_URL = (extra.taxiCoreUrl ?? 'https://test.tarvuztaxi.uz').replace(/\/+$/, '');

/** The build of Tarvuz Pro, shown at the bottom of the taxi and courier screens: it tells which test build is on the phone. */
export const PRO_BUILD = '29.12 · N10';
