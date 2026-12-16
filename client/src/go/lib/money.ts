import type { TranslationKey } from './i18n';

/** The word after an amount: «сум» / «so'm» for the ISO code the server sends ("UZS"); any other code is left as it is. */
export function unitOf(currency: string | null | undefined, t: (key: TranslationKey) => string): string {
  return !currency || currency === 'UZS' ? t('common.sum') : currency;
}
