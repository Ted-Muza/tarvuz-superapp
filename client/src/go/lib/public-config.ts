
import { useEffect, useState } from 'react';
import { api } from './api';

export interface PublicConfig {
  supportTelegram: string | null;
  supportPhone: string | null;
  vapidPublicKey: string | null;
  /** Yandex Maps JS API key — the courier map falls back to OpenStreetMap without it. */
  yandexMapsKey?: string | null;
  /** ISO time before which customers cannot place orders; null/absent once ordering is open. */
  ordersOpenAt?: string | null;
  /** The first-order free-delivery perk is switched on. */
  firstOrderFreeDelivery?: boolean;
  /** Paying online works (the payment provider's keys are set). Until then only cash is offered. */
  onlinePayments?: boolean;
}

let cached: PublicConfig | null = null;
let inflight: Promise<PublicConfig> | null = null;

/** Public, non-secret settings served by the API at runtime (GET /config/public) —
 * support contacts and the VAPID public key used to live in NEXT_PUBLIC_* build
 * vars, which CI never set, so those features silently didn't exist in prod. */
export function usePublicConfig(): PublicConfig | null {
  const [config, setConfig] = useState<PublicConfig | null>(cached);

  useEffect(() => {
    if (cached) return;
    inflight ??= api.get<PublicConfig>('/config/public');
    inflight
      .then((c) => {
        cached = c;
        setConfig(c);
      })
      .catch(() => {
        inflight = null;
      });
  }, []);

  return config;
}
