import { IS_PRO } from '@/config';
import { ImageStyle, StyleSheet, TextStyle, ViewStyle } from 'react-native';
import { useTheme } from '@/go/lib/theme-context';

/**
 * The website's design tokens (apps/mini-app/src/app/globals.css, from "Tarvuz Design.dc.html") — the same names and the
 * same values, light and dark, so every screen here looks exactly like the website.
 */
const light = {
  accent: '#0a4f3c',
  accentDark: '#073d2f',
  accentSoft: '#e7f6ec',
  accentBright: '#1fa94c',
  crust: '#0a4f3c',
  coral: '#e8194b',
  coralDark: '#c1113d',
  coralSoft: '#ffe8ed',
  ink: '#101413',
  muted: '#6b7671',
  border: '#e6eae6',
  line: '#e6eae6',
  bg: '#ffffff',
  surface: '#f5f7f4',
  soft: '#f5f7f4',
  card: '#ffffff',
  shell: '#fbfaf6',
  bezel: '#101413',
  deep: '#101413',
  okBg: '#e7f6ec',
  hotBg: '#ffe8ed',
  hotInk: '#c1113d',
  warnBg: '#fff5e0',
  warnInk: '#8a5a00',
  dark: false,
};
export type Palette = typeof light;

const dark: Palette = {
  accent: '#7ee29a',
  accentDark: '#5fc27c',
  accentSoft: '#15301f',
  accentBright: '#1fa94c',
  crust: '#0a4f3c',
  coral: '#ff8ca6',
  coralDark: '#ff8ca6',
  coralSoft: '#3a1020',
  ink: '#eef3f0',
  muted: '#9fb2aa',
  border: '#2b3733',
  line: '#2b3733',
  bg: '#111614',
  surface: '#1d2724',
  soft: '#1d2724',
  card: '#171f1c',
  shell: '#0b100e',
  bezel: '#242c2a',
  deep: '#080c0b',
  okBg: '#15301f',
  hotBg: '#3a1020',
  hotInk: '#ff8ca6',
  warnBg: '#32260c',
  warnInk: '#ffd166',
  dark: true,
};

/** Tarvuz Pro: the light grey-green page of its mockups, in every screen, by day and by night (its screens have one look). */
const pro: Palette = {
  ...light,
  accent: '#0F4D2E',
  accentDark: '#0A3520',
  accentSoft: '#E7F1EB',
  accentBright: '#0F4D2E',
  crust: '#0F4D2E',
  coral: '#D62839',
  coralDark: '#B01F2E',
  coralSoft: '#FBE5E7',
  ink: '#14211A',
  muted: '#4D5E55',
  border: '#D5DDD8',
  line: '#E1E7E3',
  bg: '#EEF2EF',
  surface: '#FFFFFF',
  // a tint that shows both on the page and on a white block (the chips of the history, a place for a number)
  soft: '#E0ECE4',
  card: '#FFFFFF',
  shell: '#EEF2EF',
  bezel: '#14211A',
  deep: '#0A3520',
  okBg: '#E7F1EB',
  hotBg: '#FBE5E7',
  hotInk: '#B01F2E',
  warnBg: '#FFF3C4',
  warnInk: '#4A3800',
  dark: false,
};

export const palettes = IS_PRO ? { light: pro, dark: pro } : { light, dark };

export const radius = { lg: 20, md: 14, sm: 10 };

/** Unbounded for headings, prices and buttons; Manrope for text — the website's two fonts, in the weights it loads. */
/**
 * Tarvuz Pro is set in Inter, as its mockups are: one plain face for words and numbers, and the only one of the three that has
 * the letters of Uzbek Cyrillic (қ, ғ, ҳ, ў) — addresses are written with them.
 */
const PRO_FONT = {
  h400: 'Inter_500Medium', h600: 'Inter_700Bold', h800: 'Inter_800ExtraBold',
  t400: 'Inter_400Regular', t500: 'Inter_500Medium', t600: 'Inter_600SemiBold', t700: 'Inter_700Bold', t800: 'Inter_800ExtraBold',
};
export const font = IS_PRO ? PRO_FONT : {
  h400: 'Unbounded_400Regular',
  h600: 'Unbounded_600SemiBold',
  h800: 'Unbounded_800ExtraBold',
  t400: 'Manrope_400Regular',
  t500: 'Manrope_500Medium',
  t600: 'Manrope_600SemiBold',
  t700: 'Manrope_700Bold',
  t800: 'Manrope_800ExtraBold',
};

/** Manrope at the CSS font-weight a rule asks for (the website asks for 600/700/800 everywhere). */
export function w(weight: 400 | 500 | 600 | 700 | 800 | 900) {
  return { fontFamily: weight >= 800 ? font.t800 : weight >= 700 ? font.t700 : weight >= 600 ? font.t600 : weight >= 500 ? font.t500 : font.t400 };
}
/** Unbounded 800 — h1/h2/h3 and .brand-heading. */
export const heading = { fontFamily: font.h800 };

/**
 * A screen's styles, built once per theme and kept — switching the theme never rebuilds a stylesheet on every render.
 *   const useStyles = themed((c) => ({ box: { backgroundColor: c.card } }));
 *   const s = useStyles();
 */
export function themed<T extends { [key: string]: ViewStyle | TextStyle | ImageStyle }>(build: (c: Palette) => T) {
  // one sheet per palette: light, dark, and a section's own palette (PaletteOverride)
  const cache = new Map<Palette, T>();
  return function useThemed(): T {
    const { c } = useTheme();
    let sheet = cache.get(c);
    if (!sheet) cache.set(c, (sheet = StyleSheet.create(build(c) as any) as T));
    return sheet;
  };
}
