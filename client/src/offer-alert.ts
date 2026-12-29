import { requireOptionalNativeModule } from 'expo';
import { AppState } from 'react-native';
import { storage } from '@/go/web/storage';

/**
 * A new order over whatever is on the screen (modules/offer-alert, Android): the signal repeats until the driver answers,
 * the card with "take" and "skip" stands over any other app and over the lock screen. One for taxi orders and deliveries.
 * On an iPhone, in a browser and in a build without the module `offerCard` is false, and an ordinary notification rings.
 */
type Native = {
  show(offer: string): boolean;
  stop(id: string | null): void;
  showCard(offer: string): void;
  hideCard(): void;
  session(api: string, token: string, ru: boolean, offset: number): void;
  status(): { overlay?: boolean; fullScreen?: boolean; battery?: boolean; xiaomi?: boolean };
  askBattery(): boolean;
  openOverlay(): boolean;
  openFullScreen(): boolean;
  openXiaomi(): boolean;
};
export const phone = requireOptionalNativeModule<Native>('TarvuzOffer');
export const offerCard = !!phone;

/** The language chosen in the app, also for the background service (it has no screens). Call after hydrateStorage. */
export const inRussian = () => storage.getItem('delivery_mini_app_locale') === 'ru';

export type OfferShown = {
  /** 'go:<offer id>' or 'taxi:<order id>' */
  id: string;
  title: string;
  sum?: string;
  place?: string;
  /** by this phone's clock, ms */
  expiresAt: number;
  /** false: rings once (an order free for everybody) */
  insist: boolean;
  /** false: the app itself is in front and shows the order, only the signal is needed */
  card: boolean;
  acceptUrl: string;
  openUrl: string;
  declineUrl?: string;
  declineBody?: string;
  token?: string | null;
};

/** What was shown last: when he leaves the app while it rings, its card goes over what he has opened. */
let last: { id: string; until: number; json: string } | null = null;
if (phone)
  AppState.addEventListener('change', (state) => {
    try {
      if (state === 'active') phone?.hideCard();
      else if (state === 'background' && last && last.until > Date.now()) phone?.showCard(last.json);
    } catch {
      /* the signal goes on without the card */
    }
  });

/** Shown and rung once for an id, whoever calls first (the screen, the service, a push). */
export function showOffer(o: OfferShown): void {
  const ru = inRussian();
  const json = JSON.stringify({ ...o, token: o.token ?? '', accept: ru ? 'Принять' : 'Qabul qilish', decline: ru ? 'Пропустить' : 'O‘tkazib yuborish', seconds: ru ? 'с' : 's' });
  try {
    if (phone?.show(json)) last = { id: o.id, until: o.expiresAt, json };
  } catch {
    /* the screen still shows the order */
  }
}

/** Answered, run out or gone to another: silence at once. Without an id: whatever is ringing. */
export function stopOffer(id: string | null = null): void {
  if (!id || last?.id === id) last = null;
  try {
    phone?.stop(id);
  } catch {
    /* nothing rings */
  }
}

/** For a push that finds the app closed. An empty token: signed out. */
export function offerSession(api: string, token: string, ru: boolean, clockOffset: number): void {
  try {
    phone?.session(api, token, ru, clockOffset);
  } catch {
    /* no module */
  }
}
