import { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * The Tarvuz service icons — one family (docs/design.md):
 * - filled, not outlined: a service icon is a label that must read at a glance, so it gets weight;
 * - two tones of the brand: `primary` (rind green) carries the object, `accent` (flesh red) marks its one telling part,
 *   `detail` is the small light part (a window, a wheel hub) — on a light tile the tile's own colour;
 * - heavy and round like the Unbounded headings they stand next to: 32-unit grid, 2–3 unit corners, no thin strokes;
 * - on a coloured tile the same drawing in white: `onColor(tileColor)`.
 */
export type IconProps = { size?: number; primary: string; accent: string; detail: string };

/** The tones for an icon that sits on a brand-coloured tile. */
export const onColor = (tile: string) => ({ primary: '#ffffff', accent: 'rgba(255,255,255,0.6)', detail: tile });

function Box({ size = 28, children }: { size?: number; children: ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {children}
    </Svg>
  );
}

function Wheel({ x, y, r = 3.4, primary, detail }: { x: number; y: number; r?: number; primary: string; detail: string }) {
  return (
    <>
      <Circle cx={x} cy={y} r={r + 1.1} fill={detail} />
      <Circle cx={x} cy={y} r={r} fill={primary} />
      <Circle cx={x} cy={y} r={r * 0.38} fill={detail} />
    </>
  );
}

/** Taksi */
export function CarIcon({ size, primary, accent, detail }: IconProps) {
  return (
    <Box size={size}>
      <Path d="M3 19.2c0-1.7 1.2-3.1 2.9-3.4l2.3-.4 2.4-4.2a3.6 3.6 0 0 1 3.1-1.8h5.7c1.2 0 2.4.6 3 1.7l2.5 4.1 1.6.4a3.2 3.2 0 0 1 2.5 3.1v2.5c0 .8-.7 1.5-1.5 1.5h-23A1.5 1.5 0 0 1 3 21.2z" fill={primary} />
      <Path d="M12.3 12.3c.3-.500.8-.8 1.3-.8h1.9v3.7h-4.9z" fill={detail} />
      <Path d="M17.3 11.5h2c.6 0 1.100.3 1.400.8l1.7 2.9h-5.1z" fill={detail} />
      <Rect x="25.6" y="17" width="3.4" height="2.2" rx="1.1" fill={accent} />
      <Wheel x={9.5} y={22.6} primary={primary} detail={detail} />
      <Wheel x={22.8} y={22.6} primary={primary} detail={detail} />
    </Box>
  );
}

/** Yetkazish — a courier scooter with its box */
export function ScooterIcon({ size, primary, accent, detail }: IconProps) {
  return (
    <Box size={size}>
      <Rect x="3" y="7" width="10" height="9" rx="2.4" fill={accent} />
      <Path d="M21 8.5h3.5" stroke={primary} strokeWidth="2.8" strokeLinecap="round" />
      <Path d="M7.5 22.5h11.2l3.6-13" stroke={primary} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <Rect x="6" y="17" width="10.5" height="3.4" rx="1.7" fill={primary} />
      <Wheel x={7.5} y={23} primary={primary} detail={detail} />
      <Wheel x={25} y={23} primary={primary} detail={detail} />
    </Box>
  );
}

/** Usta */
export function WrenchIcon({ size, primary, accent }: IconProps) {
  return (
    <Box size={size}>
      <Path d="M9.5 22.5L19 13" stroke={primary} strokeWidth="5" strokeLinecap="round" />
      <Path d="M26.8 8.7A5 5 0 1 1 23.3 5.2" stroke={primary} strokeWidth="4.2" strokeLinecap="round" />
      <Circle cx="8.3" cy="23.7" r="3.3" fill={accent} />
    </Box>
  );
}

/** Yuk tashish */
export function TruckIcon({ size, primary, accent, detail }: IconProps) {
  return (
    <Box size={size}>
      <Rect x="2" y="8" width="15.5" height="12.5" rx="2.6" fill={accent} />
      <Path d="M18.5 11.5h4.7c.8 0 1.500.4 1.9 1l3.3 4.8c.300.400.400.900.4 1.4V21c0 .8-.7 1.5-1.5 1.5h-8.8z" fill={primary} />
      <Path d="M20.8 13.8h2.2l2.3 3.4h-4.5z" fill={detail} />
      <Rect x="2" y="19.5" width="17" height="3" rx="1.5" fill={primary} />
      <Wheel x={8} y={23} primary={primary} detail={detail} />
      <Wheel x={23.2} y={23} primary={primary} detail={detail} />
    </Box>
  );
}

/** Maxsus texnika — an excavator */
export function CraneIcon({ size, primary, accent, detail }: IconProps) {
  return (
    <Box size={size}>
      <Path d="M14.5 13.5L21.5 6l5 6.5" stroke={primary} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M23.5 12.5h5.5v2.8a3.2 3.2 0 0 1-3.2 3.2h-2.3z" fill={primary} />
      <Rect x="6" y="11.5" width="10.5" height="9.5" rx="2.4" fill={accent} />
      <Rect x="10.2" y="13.8" width="4.2" height="3.6" rx="1" fill={detail} />
      <Rect x="3" y="21" width="17.5" height="6" rx="3" fill={primary} />
      <Circle cx="7" cy="24" r="1.3" fill={detail} />
      <Circle cx="11.75" cy="24" r="1.3" fill={detail} />
      <Circle cx="16.5" cy="24" r="1.3" fill={detail} />
    </Box>
  );
}

/** Shaharlararo — a road going away, with the place it leads to */
export function RoadIcon({ size, primary, accent, detail }: IconProps) {
  return (
    <Box size={size}>
      <Path d="M12.4 6.8c.2-1 1.1-1.8 2.2-1.8h2.8c1.1 0 2 .8 2.2 1.8l3.8 18.5A2.2 2.2 0 0 1 21.2 28H10.8a2.2 2.2 0 0 1-2.2-2.7z" fill={primary} />
      <Rect x="15" y="8" width="2" height="3.6" rx="1" fill={detail} />
      <Rect x="15" y="14.2" width="2" height="4" rx="1" fill={detail} />
      <Rect x="15" y="20.8" width="2" height="4.4" rx="1" fill={detail} />
      <Circle cx="26" cy="8" r="3.6" fill={accent} />
    </Box>
  );
}

/** E’lonlar */
export function MegaphoneIcon({ size, primary, accent }: IconProps) {
  return (
    <Box size={size}>
      <Path d="M9 19.5h4.2l1.2 5.7a1.7 1.7 0 0 1-1.7 2.1h-1a1.7 1.7 0 0 1-1.7-1.4z" fill={accent} />
      <Path d="M4 13.2c0-1.2 1-2.2 2.2-2.2h4.3l9.8-5.6c.8-.4 1.700.1 1.7 1v19.2c0 .9-.9 1.4-1.7 1L10.5 21H6.2A2.2 2.2 0 0 1 4 18.8z" fill={primary} />
      <Path d="M25.5 12.3a5.2 5.2 0 0 1 0 7.4" stroke={accent} strokeWidth="2.6" strokeLinecap="round" />
    </Box>
  );
}

/** Yangiliklar */
export function NewsIcon({ size, primary, accent, detail }: IconProps) {
  return (
    <Box size={size}>
      <Path d="M21 11h4.5a2.5 2.5 0 0 1 2.5 2.5v10.3a3.2 3.2 0 0 1-3.2 3.2H21z" fill={accent} />
      <Rect x="4" y="5" width="19.5" height="22" rx="3.2" fill={primary} />
      <Rect x="7.5" y="9" width="12.5" height="5" rx="1.4" fill={detail} />
      <Rect x="7.5" y="16.8" width="12.5" height="2.2" rx="1.1" fill={detail} />
      <Rect x="7.5" y="21" width="8" height="2.2" rx="1.1" fill={detail} />
    </Box>
  );
}

/** Joylar */
export function PlacesIcon({ size, primary, accent, detail }: IconProps) {
  return (
    <Box size={size}>
      <Path d="M16 29.5s-9.5-8.5-9.5-15.8a9.5 9.5 0 0 1 19 0C25.5 21 16 29.5 16 29.5z" fill={primary} />
      <Circle cx="16" cy="13.7" r="4.6" fill={detail} />
      <Circle cx="16" cy="13.7" r="2.7" fill={accent} />
    </Box>
  );
}

/** Qorbobo — Father Frost's hat: the cap droops to the right and ends in a pompom */
export function SantaIcon({ size, primary, accent, detail }: IconProps) {
  return (
    <Box size={size}>
      <Path d="M5 21.5C5 12 9.5 4.5 16 4.5c6.6 0 12 3.5 13.6 9.7L25 15.2c-.8-2.8-2.4-4.6-4.8-5.4 1.5 3.4 2.3 7.2 2.3 11.7z" fill={accent} />
      <Rect x="1.2" y="18.3" width="24.6" height="10" rx="5" fill={detail} />
      <Rect x="2.4" y="19.5" width="22.2" height="7.6" rx="3.8" fill={primary} />
      <Circle cx="27.6" cy="16.9" r="4.6" fill={detail} />
      <Circle cx="27.6" cy="16.9" r="3.4" fill={primary} />
    </Box>
  );
}

/** Hushyor haydovchi — a steering wheel */
export function WheelIcon({ size, primary, accent, detail }: IconProps) {
  return (
    <Box size={size}>
      <Circle cx="16" cy="16" r="13" fill={primary} />
      <Circle cx="16" cy="16" r="8.7" fill={detail} />
      <Path d="M5.5 13.6h21v4.6h-5c-1.1 0-2 .8-2.2 1.9l-.8 7.4h-5l-.8-7.4c-.2-1.1-1.1-1.9-2.2-1.9h-5z" fill={primary} />
      <Circle cx="16" cy="16.6" r="4.2" fill={detail} />
      <Circle cx="16" cy="16.6" r="3" fill={accent} />
    </Box>
  );
}

/** Mashinani o‘t oldirish — a battery with a spark */
export function BatteryIcon({ size, primary, accent, detail }: IconProps) {
  const bolt = 'M17.8 11.4l-5 6.8H16l-1.4 6 5.2-7h-3.3z';
  return (
    <Box size={size}>
      <Rect x="6.5" y="5" width="6" height="6" rx="1.8" fill={primary} />
      <Rect x="19.5" y="5" width="6" height="6" rx="1.8" fill={primary} />
      <Rect x="2.5" y="8.5" width="27" height="18.5" rx="4.2" fill={primary} />
      <Path d={bolt} fill={detail} stroke={detail} strokeWidth="2.4" strokeLinejoin="round" />
      <Path d={bolt} fill={accent} />
      <Rect x="5.2" y="13.4" width="4.4" height="2.2" rx="1.1" fill={detail} />
      <Path d="M22.4 14.5h4.4M24.6 12.3v4.4" stroke={detail} strokeWidth="2.2" strokeLinecap="round" />
    </Box>
  );
}
