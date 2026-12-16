import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type TrackedStatus = 'NEW' | 'CONFIRMED' | 'PROCESSING' | 'READY_FOR_DELIVERY' | 'ASSIGNED' | 'PICKED_UP' | 'IN_DELIVERY' | 'DELIVERED';

/** components/StatusIcon.tsx — the small line icon of each step of the order timeline. */
export default function StatusIcon({ status, color }: { status: TrackedStatus; color: string }) {
  const p = { fill: 'none', stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" {...p}>
      {status === 'NEW' && (
        <>
          <Path d="M6 3h9l3 3v15H6z" />
          <Path d="M15 3v3h3" />
          <Path d="M9 11h6M9 14h6M9 17h3" />
        </>
      )}
      {(status === 'CONFIRMED' || status === 'DELIVERED') && (
        <>
          <Circle cx="12" cy="12" r="9" strokeWidth={2} fill={status === 'DELIVERED' ? color : 'none'} fillOpacity={status === 'DELIVERED' ? 0.15 : 0} />
          <Path d="M8 12l3 3 5-6" strokeWidth={2} />
        </>
      )}
      {status === 'PROCESSING' && (
        <>
          <Path d="M4 12a8 8 0 0 1 16 0" />
          <Path d="M4 12h16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2z" />
          <Path d="M12 4v2M8.5 4.5l1 1.8M15.5 4.5l-1 1.8" />
        </>
      )}
      {status === 'READY_FOR_DELIVERY' && (
        <>
          <Path d="M21 8L12 3 3 8l9 5 9-5z" />
          <Path d="M3 8v8l9 5 9-5V8" />
          <Path d="M12 13v8" />
        </>
      )}
      {status === 'ASSIGNED' && (
        <>
          <Circle cx="12" cy="8" r="3.5" />
          <Path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" />
        </>
      )}
      {status === 'PICKED_UP' && (
        <>
          <Path d="M4 8l1.2-3.2A1 1 0 0 1 6.1 4h11.8a1 1 0 0 1 .9.8L20 8" />
          <Rect x="3.5" y="8" width="17" height="12" rx="1.5" />
          <Path d="M8 11a4 4 0 0 0 8 0" />
        </>
      )}
      {status === 'IN_DELIVERY' && (
        <>
          <Circle cx="6.5" cy="18.5" r="2.2" />
          <Circle cx="17.5" cy="18.5" r="2.2" />
          <Path d="M6.5 18.5L9 11h3.5" />
          <Path d="M9 11l2.5-4h2" />
          <Path d="M13 11h3l1.5 4v3.5" />
        </>
      )}
    </Svg>
  );
}
