import { useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

/**
 * Calls `fn` every `ms` while the screen is in front and the app is open — never in the background or behind another
 * screen (that is what made the old app slow: every screen kept asking the server). Coming back calls it at once.
 */
export function usePolling(fn: () => void, ms: number, enabled = true) {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      let timer: ReturnType<typeof setInterval> | null = setInterval(() => fnRef.current(), ms);
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          fnRef.current();
          if (!timer) timer = setInterval(() => fnRef.current(), ms);
        } else if (timer) {
          clearInterval(timer);
          timer = null;
        }
      });
      return () => {
        if (timer) clearInterval(timer);
        sub.remove();
      };
    }, [ms, enabled]),
  );

}
