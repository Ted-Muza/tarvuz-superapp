import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

/**
 * The two pictures of the home screen's main cards (the agreed layout "A: tiles"): a taxi car seen from the side and a
 * shopping bag. Drawn in the brand's own colours — rind green, flesh red, white — so they belong to the same family as
 * the service icons, only with more detail, because here they are pictures and not labels.
 */
export function TaxiArt({ width = 108, glass = '#0a4f3c', body = '#ffffff', stripe = '#0a4f3c', shade = 'rgba(10,79,60,0.14)' }: { width?: number; glass?: string; body?: string; stripe?: string; shade?: string }) {
  return (
    <Svg width={width} height={(width * 58) / 120} viewBox="0 0 120 58" fill="none">
      <Ellipse cx="60" cy="52" rx="52" ry="4" fill={shade} />
      {/* the roof sign */}
      <Rect x="50" y="3" width="20" height="8" rx="2.5" fill="#ffc531" />
      <Path d="M54 5h4v4h-4zM62 5h4v4h-4z" fill="#101413" opacity="0.85" />
      {/* the body */}
      <Path d="M8 38c0-5 3.5-9 8.5-9.800l10-1.7 9.5-11.500A12 12 0 0 1 45.3 10.600H73c4 0 7.7 2 9.9 5.300l7.6 11.3 13 2.300c5 .9 8.5 5.2 8.5 10.200v4.800a3.5 3.5 0 0 1-3.5 3.500h-97A3.5 3.5 0 0 1 8 44.500z" fill={body} stroke={stripe} strokeWidth="1.6" />
      {/* the windows */}
      <Path d="M39 17.600c1.1-1.4 2.8-2.2 4.6-2.200h11.900v11.800H31z" fill={glass} />
      <Path d="M59 15.400h13.300c2 0 3.9 1 5 2.700l6.2 9.100H59z" fill={glass} />
      {/* the rind stripe along the doors, as on the Tarvuz cars */}
      <Rect x="9" y="33.5" width="102" height="5.5" rx="2.75" fill={stripe} />
      <Rect x="104" y="29.5" width="7" height="3.6" rx="1.8" fill="#e8194b" />
      <Rect x="9" y="30" width="6" height="3.4" rx="1.7" fill="#ffc531" />
      {/* the wheels */}
      <Circle cx="31" cy="46" r="8.6" fill="#101413" />
      <Circle cx="31" cy="46" r="3.6" fill="#dfe5e1" />
      <Circle cx="88" cy="46" r="8.6" fill="#101413" />
      <Circle cx="88" cy="46" r="3.6" fill="#dfe5e1" />
    </Svg>
  );
}

export function BagArt({ width = 74, paper = '#e7b46a', fold = '#c98f45' }: { width?: number; paper?: string; fold?: string }) {
  return (
    <Svg width={width} height={(width * 78) / 76} viewBox="0 0 76 78" fill="none">
      <Ellipse cx="38" cy="73" rx="27" ry="3.5" fill="rgba(138,90,0,0.16)" />
      {/* what sticks out of the bag: a loaf, greens, a slice of watermelon */}
      <Path d="M22 32L27 8c.5-2.4 3.8-2.7 4.7-.400L40 30z" fill="#f0c98a" />
      <Path d="M26.5 15l4.5 1.800M25 22l6.5 2.4" stroke="#c98f45" strokeWidth="1.8" strokeLinecap="round" />
      <Path d="M44 31c-3-9-1-17 6-22 1 8 5 12 10 15-3 5-9 8-16 7z" fill="#1fa94c" />
      <Path d="M36 30a14 14 0 0 1 26-2z" fill="#e8194b" />
      <Path d="M35 31a15.5 15.5 0 0 1 28.5-3.2" stroke="#0a4f3c" strokeWidth="3" strokeLinecap="round" />
      <Circle cx="47" cy="25.5" r="1.2" fill="#101413" />
      <Circle cx="53" cy="24" r="1.2" fill="#101413" />
      {/* the bag */}
      <Path d="M12 30h52l-3.5 38a4 4 0 0 1-4 3.600H19.500a4 4 0 0 1-4-3.600z" fill={paper} />
      <Path d="M12 30h52l-1 10H13z" fill={fold} />
      <Path d="M27 50c0-6 4.5-9.5 11-9.500S49 44 49 50" stroke="#8a5a00" strokeWidth="2.6" strokeLinecap="round" />
    </Svg>
  );
}
