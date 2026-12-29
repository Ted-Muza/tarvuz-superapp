import { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * The website's line icons (components/NavIcons.tsx, UiIcons.tsx) drawn natively — the same paths, the same strokes.
 * Tab icons: active ones are a touch bolder (2.3 vs 1.8) with a light fill under the strokes.
 */
interface NavProps {
  active?: boolean;
  color: string;
  size?: number;
  strokeWidth?: number;
}

function Nav({ active, color, size = 24, strokeWidth, children }: NavProps & { children: ReactNode }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth ?? (active ? 2.3 : 1.8)}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </Svg>
  );
}

export function HomeIcon(p: NavProps) {
  return (
    <Nav {...p}>
      <Path d="M3 11.5L12 4l9 7.5" />
      <Path
        d="M5.5 10v9a1 1 0 0 0 1 1H9a1 1 0 0 0 1-1v-4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v4a1 1 0 0 0 1 1h2.5a1 1 0 0 0 1-1v-9"
        fill={p.active ? p.color : 'none'}
        fillOpacity={p.active ? 0.18 : 0}
      />
    </Nav>
  );
}

export function StorefrontIcon(p: NavProps) {
  return (
    <Nav {...p}>
      <Path d="M4 10l1-5h14l1 5" />
      <Path d="M4 10a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0" />
      <Path d="M5 10v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9" fill={p.active ? p.color : 'none'} fillOpacity={p.active ? 0.12 : 0} />
      <Path d="M10 20v-5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5" />
    </Nav>
  );
}

export function BagIcon(p: NavProps) {
  return (
    <Nav {...p}>
      <Path d="M4 8l1.2-3.2A1 1 0 0 1 6.1 4h11.8a1 1 0 0 1 .9.8L20 8" />
      <Rect x="3.5" y="8" width="17" height="12" rx="1.5" fill={p.active ? p.color : 'none'} fillOpacity={p.active ? 0.12 : 0} />
      <Path d="M8 11a4 4 0 0 0 8 0" />
    </Nav>
  );
}

export function PersonIcon(p: NavProps) {
  return (
    <Nav {...p}>
      <Circle cx="12" cy="8" r="3.5" fill={p.active ? p.color : 'none'} fillOpacity={p.active ? 0.18 : 0} />
      <Path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" />
    </Nav>
  );
}

export function BoxIcon(p: NavProps) {
  return (
    <Nav {...p}>
      <Path d="M21 8L12 3 3 8l9 5 9-5z" fill={p.active ? p.color : 'none'} fillOpacity={p.active ? 0.12 : 0} />
      <Path d="M3 8v8l9 5 9-5V8" />
      <Path d="M12 13v8" />
    </Nav>
  );
}

/** Small icons inside a line of text, in the colour of that text (stroke 2). */
interface UiProps {
  size?: number;
  color: string;
  strokeWidth?: number;
}

function Ui({ size = 15, color, strokeWidth = 2, children }: UiProps & { children: ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </Svg>
  );
}

export function PinIcon(p: UiProps) {
  return (
    <Ui {...p}>
      <Path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
      <Circle cx="12" cy="9.5" r="2.5" />
    </Ui>
  );
}

export function GiftIcon(p: UiProps) {
  return (
    <Ui {...p}>
      <Rect x="3.5" y="8.5" width="17" height="4" rx="1" />
      <Path d="M5 12.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7.5" />
      <Path d="M12 8.5V21" />
      <Path d="M12 8.5C12 6 10.5 4 8.5 4a2 2 0 0 0 0 4.5H12zm0 0c0-2.5 1.5-4.5 3.5-4.5a2 2 0 0 1 0 4.5H12z" />
    </Ui>
  );
}

export function BagSmallIcon(p: UiProps) {
  return (
    <Ui {...p}>
      <Path d="M6 8h12l1 12H5L6 8z" />
      <Path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
    </Ui>
  );
}

export function ClockIcon(p: UiProps) {
  return (
    <Ui {...p}>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 7v5l3 2" />
    </Ui>
  );
}

/** The magnifier of the home search bar. */
export function SearchIcon({ size = 17, color }: UiProps) {
  return (
    <Ui size={size} color={color}>
      <Circle cx="11" cy="11" r="6.5" />
      <Path d="M16 16l4.5 4.5" />
    </Ui>
  );
}

export function BackIcon({ size = 18, color, strokeWidth = 2.2 }: UiProps) {
  return (
    <Ui size={size} color={color} strokeWidth={strokeWidth}>
      <Path d="M15 5l-7 7 7 7" />
    </Ui>
  );
}

export function ChevronRightIcon({ size = 16, color, strokeWidth = 2.2 }: UiProps) {
  return (
    <Ui size={size} color={color} strokeWidth={strokeWidth}>
      <Path d="M9 5l7 7-7 7" />
    </Ui>
  );
}

export function CloseIcon({ size = 18, color, strokeWidth = 2.2 }: UiProps) {
  return (
    <Ui size={size} color={color} strokeWidth={strokeWidth}>
      <Path d="M6 6l12 12M18 6L6 18" />
    </Ui>
  );
}

export function PhoneIcon(p: UiProps) {
  return (
    <Ui {...p}>
      <Path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
    </Ui>
  );
}

/** The news tab of the super app's bottom bar: outlined like its neighbours, lightly filled when it is the current one. */
export function NewsTabIcon(p: NavProps) {
  return (
    <Nav {...p}>
      <Path d="M4 5.5A1 1 0 0 1 5 4.5H15.5A1 1 0 0 1 16.5 5.5V18A2 2 0 0 0 18.5 20H6.5A2.5 2.5 0 0 1 4 17.5Z" fill={p.active ? p.color : 'none'} fillOpacity={p.active ? 0.18 : 0} />
      <Path d="M16.5 9.5H19A1 1 0 0 1 20 10.5V18.5A1.5 1.5 0 0 1 18.5 20" />
      <Path d="M7.5 8.5H13M7.5 12H13M7.5 15.5H10.5" />
    </Nav>
  );
}
