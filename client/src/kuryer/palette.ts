import { Palette, palettes } from '@/go/ui/theme';

/**
 * The courier's screens in the look of the taxi driver's section of Tarvuz Pro (src/pro-look.tsx): a light grey-green page,
 * white blocks, dark green for what is pressed, red for what must not be missed. The screens the courier only reads
 * (deliveries, earnings, history, profile) are drawn by this palette; his working screen uses the same colours directly.
 */
export const courierPalette: Palette = {
  ...palettes.light,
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
