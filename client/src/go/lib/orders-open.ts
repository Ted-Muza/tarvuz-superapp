import { useEffect, useState } from 'react';
import { usePublicConfig } from './public-config';
import { useLocale } from './i18n';

/**
 * Whether customers can order yet. Before the server's opening time the whole app stays browsable and the cart can be
 * filled — only the final "order" button is switched off, with the opening time shown. At the opening time the screen is
 * redrawn once, so a customer who is already looking at the cart when 12:00 comes is let through without reloading anything.
 * (It used to redraw the whole screen every 15 seconds, all day — on the home page that redrew every restaurant card, which
 * showed as a hitch in the scrolling.)
 */
export function useOrdersOpen(): { closed: boolean; opensAtText: string } {
  const config = usePublicConfig();
  const { locale } = useLocale();
  const at = config?.ordersOpenAt ? new Date(config.ordersOpenAt) : null;
  const atMs = at && !Number.isNaN(at.getTime()) ? at.getTime() : null;
  const [opened, setOpened] = useState(() => atMs == null || Date.now() >= atMs);

  useEffect(() => {
    if (atMs == null) return setOpened(true);
    const wait = atMs - Date.now();
    if (wait <= 0) return setOpened(true);
    setOpened(false);
    // one timer up to the opening time (setTimeout cannot wait longer than ~24.8 days: then check again)
    const id = setTimeout(() => setOpened(Date.now() >= atMs), Math.min(wait + 500, 2 ** 31 - 1));
    return () => clearTimeout(id);
  }, [atMs]);

  return { closed: !opened, opensAtText: at && atMs != null ? formatOpensAt(at, locale) : '' };
}

const MONTHS_RU = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_UZ = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

/** "3 октября, 12:00" / "3-oktabr, 12:00" in Tashkent time. Month names are spelled out here because the browsers' own
 * Uzbek month names are incomplete (some show "M10"). */
function formatOpensAt(at: Date, locale: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const hour = String(get('hour') % 24).padStart(2, '0');
  const minute = String(get('minute')).padStart(2, '0');
  const day = get('day');
  const month = get('month') - 1;
  return locale === 'uz' ? `${day}-${MONTHS_UZ[month]}, ${hour}:${minute}` : `${day} ${MONTHS_RU[month]}, ${hour}:${minute}`;
}
