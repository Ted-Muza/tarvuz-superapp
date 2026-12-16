
import { useEffect, useState } from 'react';

/** Whether the welcome animation has finished (or was never going to show) — other pop-ups wait for it, so two
 * things never fight for the same screen. Module-level so it does not matter which component mounts first. */
let finished = false;
/** True once the intro has either started playing or decided it never will (the courier app): the opening cover can go. */
let decided = false;
const subscribers = new Set<() => void>();

export function markIntroFinished() {
  finished = true;
  decided = true;
  subscribers.forEach((fn) => fn());
}

export function markIntroPlaying() {
  finished = false;
  decided = true;
  subscribers.forEach((fn) => fn());
}

function useIntroFlag(read: () => boolean): boolean {
  const [value, setValue] = useState(read());
  useEffect(() => {
    const sync = () => setValue(read());
    subscribers.add(sync);
    sync();
    return () => {
      subscribers.delete(sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return value;
}

export function useIntroFinished(): boolean {
  return useIntroFlag(() => finished);
}

export function useIntroDecided(): boolean {
  return useIntroFlag(() => decided);
}
