import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * What time it is on the Tarvuz Go server, by this phone.
 *
 * The courier's positions are stamped with the phone's clock, and the server lines them up with its own events ("picked up"
 * starts the taximeter of a courier call). A phone whose clock is minutes off would put its road in the wrong place in time.
 * Every answer of the server carries its time (the Date header, to the second); from the answers that came quickly the
 * difference to the phone's clock is known to within a second or two. A difference of a few seconds is left alone — the
 * phone's clock is right; a bigger one is added to every time the track records.
 */
export const CLOCK_OK_MS = 5000;
/** An answer slower than this says too little about the time. */
const SLOW_MS = 4000;
/** A correction in use is replaced only when the phone's clock has really been changed. */
const CHANGED_MS = 5000;
const KEY = 'kuryer.clock.v1';

let best: { offset: number; doubt: number } | null = null;
let inUse = 0;

/** `sentAt`, `receivedAt`: the phone's clock when the request left and when its answer came. */
export function noteServerTime(dateHeader: string | null | undefined, sentAt: number, receivedAt: number): void {
  if (!dateHeader) return;
  const server = Date.parse(dateHeader);
  const took = receivedAt - sentAt;
  if (!Number.isFinite(server) || took < 0 || took > SLOW_MS) return;
  // the header is cut to the second: the middle of that second, against the middle of the request
  const offset = server + 500 - (sentAt + receivedAt) / 2;
  const doubt = took / 2 + 500;
  if (!best || doubt <= best.doubt || Math.abs(offset - best.offset) > CHANGED_MS + doubt + best.doubt) best = { offset, doubt };

  const measured = Math.round(best.offset);
  const before = inUse;
  if (inUse === 0) {
    if (Math.abs(measured) > CLOCK_OK_MS) inUse = measured;
  } else if (Math.abs(measured) < CLOCK_OK_MS / 2) inUse = 0;
  else if (Math.abs(measured - inUse) > CHANGED_MS) inUse = measured;
  if (inUse !== before) AsyncStorage.setItem(KEY, String(inUse)).catch(() => undefined);
}

/** Milliseconds to add to the phone's time to get the server's; 0 when the phone's clock is right. */
export function clockOffset(): number {
  return inUse;
}

let restored: Promise<void> | null = null;
/** The correction found earlier, for a service the phone started by itself before any answer of the server has come. */
export function restoreClock(): Promise<void> {
  return (restored ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      const saved = Number(raw);
      if (raw && Number.isFinite(saved) && !best) inUse = saved;
    })
    .catch(() => undefined));
}
