import { useCallback } from 'react';
import { setStatusBarStyle } from 'expo-status-bar';
import { useFocusEffect } from 'expo-router';
import { useTheme } from '@/go/lib/theme-context';

/** Light status-bar text while a screen with a green (or dark) top is in front; the theme's own otherwise. */
export function useLightStatusBar(light = true) {
  const { effective } = useTheme();
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(light || effective === 'dark' ? 'light' : 'dark');
      return () => setStatusBarStyle(effective === 'dark' ? 'light' : 'dark');
    }, [light, effective]),
  );
}
