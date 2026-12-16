import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { storage } from '@/go/web/storage';
import { palettes, Palette } from '@/go/ui/theme';

type ThemeMode = 'light' | 'dark' | 'auto';
type EffectiveTheme = 'light' | 'dark';

interface ThemeContextValue {
  mode: ThemeMode;
  effective: EffectiveTheme;
  setMode: (mode: ThemeMode) => void;
  c: Palette;
}

const ThemeContext = createContext<ThemeContextValue>({ mode: 'light', effective: 'light', setMode: () => undefined, c: palettes.light });

export function useTheme() {
  return useContext(ThemeContext);
}

const STORAGE_KEY = 'delivery_mini_app_theme';
// the same rule as the website: "auto" is dark from 19:00 to 07:00
function computeEffective(mode: ThemeMode): EffectiveTheme {
  if (mode !== 'auto') return mode;
  const hour = new Date().getHours();
  return hour >= 19 || hour < 7 ? 'dark' : 'light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => (storage.getItem(STORAGE_KEY) as ThemeMode | null) ?? 'light');
  const [effective, setEffective] = useState<EffectiveTheme>(() => computeEffective(mode));

  useEffect(() => {
    if (mode !== 'auto') return;
    const interval = setInterval(() => setEffective(computeEffective('auto')), 60000);
    return () => clearInterval(interval);
  }, [mode]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    setEffective(computeEffective(next));
    storage.setItem(STORAGE_KEY, next);
  }, []);

  const value = useMemo(() => ({ mode, effective, setMode, c: palettes[effective] }), [mode, effective, setMode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
