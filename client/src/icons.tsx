import { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type P = { color: string; size?: number };

function Line({ color, size = 26, children }: P & { children: ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </Svg>
  );
}

export function CarIcon(p: P) {
  return (
    <Line {...p}>
      <Path d="M5 11l1.6-4.2A2 2 0 0 1 8.5 5.5h7a2 2 0 0 1 1.9 1.3L19 11" />
      <Rect x="3" y="11" width="18" height="6" rx="2" />
      <Circle cx="7.5" cy="17.5" r="1.6" />
      <Circle cx="16.5" cy="17.5" r="1.6" />
    </Line>
  );
}

export function ScooterIcon(p: P) {
  return (
    <Line {...p}>
      <Circle cx="6" cy="17" r="2.5" />
      <Circle cx="18" cy="17" r="2.5" />
      <Path d="M8.5 17h7" />
      <Path d="M15.5 17l-2-9h-2.5" />
      <Path d="M3 12h6v3" />
      <Path d="M14.5 11.5h3.5l2 3" />
    </Line>
  );
}

export function WrenchIcon(p: P) {
  return (
    <Line {...p}>
      <Path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.6 2.6-2.5-.6-.6-2.5 2.7-2.5z" />
    </Line>
  );
}

export function TruckIcon(p: P) {
  return (
    <Line {...p}>
      <Rect x="2" y="7" width="11" height="9" rx="1" />
      <Path d="M13 10h4l3.5 3.5V16H13" />
      <Circle cx="6.5" cy="17.5" r="1.7" />
      <Circle cx="16.5" cy="17.5" r="1.7" />
    </Line>
  );
}

export function CraneIcon(p: P) {
  return (
    <Line {...p}>
      <Rect x="3" y="14" width="13" height="4" rx="1" />
      <Path d="M7 14v-4h5v4" />
      <Path d="M10 10L20 4" />
      <Path d="M20 4v6" />
      <Path d="M18.5 12.5a1.5 1.5 0 1 0 3 0" />
      <Circle cx="6" cy="19.5" r="1.3" />
      <Circle cx="13" cy="19.5" r="1.3" />
    </Line>
  );
}

export function RoadIcon(p: P) {
  return (
    <Line {...p}>
      <Path d="M8 3L4 21" />
      <Path d="M16 3l4 18" />
      <Path d="M12 5v3" />
      <Path d="M12 11v3" />
      <Path d="M12 17v3" />
    </Line>
  );
}

export function MegaphoneIcon(p: P) {
  return (
    <Line {...p}>
      <Path d="M4 10v4a1 1 0 0 0 1 1h3l8 4V5L8 9H5a1 1 0 0 0-1 1z" />
      <Path d="M19 9.5a3.5 3.5 0 0 1 0 5" />
      <Path d="M8 15v4" />
    </Line>
  );
}
