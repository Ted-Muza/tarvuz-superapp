import { useLocale } from '@/go/lib/i18n';

/** The super app's own screens in the language chosen in Tarvuz Go's settings: L('uz text', 'ru text'). */
export function useL() {
  const { locale } = useLocale();
  return (uz: string, ru: string) => (locale === 'ru' ? ru : uz);
}
