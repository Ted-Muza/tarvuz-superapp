import type { Branch } from './api';

type Status = Branch['operationalStatus'];

/** Is this branch taking orders now, and which status word to show. Older responses carry only the manual switch. */
export function branchState(branch?: Pick<Branch, 'operationalStatus' | 'effectiveStatus' | 'isOpenNow'> | null): { open: boolean; status: Status } {
  if (!branch) return { open: true, status: 'OPEN' };
  const status = branch.effectiveStatus ?? branch.operationalStatus;
  return { open: branch.isOpenNow ?? status === 'OPEN', status };
}

/** A restaurant counts as closed only when it has branches and none of them is open. */
export function partnerIsOpen(branches?: Branch[] | null): boolean {
  if (!branches || branches.length === 0) return true;
  return branches.some((b) => branchState(b).open);
}

const WEEKDAY_RU = ['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу'];
const WEEKDAY_UZ = ['yakshanba kuni', 'dushanba kuni', 'seshanba kuni', 'chorshanba kuni', 'payshanba kuni', 'juma kuni', 'shanba kuni'];

function tashkent(at: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tashkent',
    weekday: 'short',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    day: Date.UTC(Number(get('year')), Number(get('month')) - 1, Number(get('day'))) / 86400000,
    dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday')),
    clock: `${String(Number(get('hour')) % 24).padStart(2, '0')}:${get('minute')}`,
  };
}

/** "сегодня в 10:00", "завтра в 10:00", "в понедельник в 10:00" (Tashkent time); empty when it opens only by hand. */
export function opensText(nextOpenAt: string | null | undefined, locale: string, now: Date = new Date()): string {
  if (!nextOpenAt) return '';
  const at = new Date(nextOpenAt);
  if (Number.isNaN(at.getTime())) return '';
  const when = tashkent(at);
  const diff = when.day - tashkent(now).day;
  if (locale === 'uz') {
    const day = diff <= 0 ? 'bugun' : diff === 1 ? 'ertaga' : WEEKDAY_UZ[when.dow];
    return `${day} soat ${when.clock}`;
  }
  const day = diff <= 0 ? 'сегодня' : diff === 1 ? 'завтра' : WEEKDAY_RU[when.dow];
  return `${day} в ${when.clock}`;
}
