import { useLocale } from '@/go/lib/i18n';

/** The super app's own screens in the language chosen in Tarvuz Go's settings: L('uz text', 'ru text'). */
export function useL() {
  const { locale } = useLocale();
  return (uz: string, ru: string) => (locale === 'ru' ? ru : uz);
}

const MONTHS_UZ = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const MONTHS_RU = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

/** "16 dek" / "16 дек". Month names are spelled out here: phones' own Uzbek month names are incomplete (some show "M12"). */
export function shortDate(value: string | number | null | undefined, ru: boolean): string {
  if (value == null || value === '') return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${(ru ? MONTHS_RU : MONTHS_UZ)[d.getMonth()]}`;
}
