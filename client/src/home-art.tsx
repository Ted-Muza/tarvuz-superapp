import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

/**
 * The pictures of the home screen and of the orders list, drawn by the designer in the brand's own colours — rind green,
 * flesh red, white, the taxi lamp's yellow. They are pictures, not labels, so they carry more detail than the service
 * icons (src/icons.tsx). Plain shapes only: no gradients or filters, which the phone may not draw.
 */

/** A Tarvuz taxi from the side: white body, the rind stripe with a red thread, the yellow roof lamp. */
export function TaxiArt({ size = 126, body = '#ffffff', line = '#0a4f3c', stripe = '#0a4f3c', glass = '#1d3b32', shade = 'rgba(10,79,60,0.16)' }: { size?: number; body?: string; line?: string; stripe?: string; glass?: string; shade?: string }) {
  return (
    <Svg width={size} height={(size * 90) / 240} viewBox="0 0 240 90" fill="none">
      <Ellipse cx="121" cy="84" rx="108" ry="5" fill={shade} />
      <Rect x="103" y="2" width="36" height="14" rx="4.5" fill="#ffc531" />
      <Path d="M108 5h5v4h-5zM118 5h5v4h-5zM128 5h5v4h-5zM113 9h5v4h-5zM123 9h5v4h-5z" fill="#101413" />
      <Path d="M10 58C10 50 15 46 26 44L58 39C70 24 90 15 116 15H152C172 15 188 26 200 39L224 43C231 45 233 50 233 56V62C233 66 230 68 226 68H16C12 68 10 65 10 62Z" fill={body} />
      <Path d="M10.4 60H232.6V62C232.6 65.8 230 67.6 226 67.6H16C12.4 67.6 10.4 65.2 10.4 62Z" fill="#dce6e0" />
      <Path d="M68 39C78 28 92 21 114 21H126V39Z" fill={glass} />
      <Path d="M132 21H151C167 21 180 29 190 39H132Z" fill={glass} />
      <Path d="M84 37L99 24H107L92 37Z" fill="#ffffff" fillOpacity="0.22" />
      <Path d="M141 37L153 24H159L147 37Z" fill="#ffffff" fillOpacity="0.16" />
      <Path d="M12.6 53.5C13.8 50.4 16.4 48 20.5 46.8L24 46H227C230 47.6 231.8 50.3 232.4 53.5Z" fill={stripe} />
      <Path d="M11.5 55.3H232.8V57.5H10.7Z" fill="#e8194b" />
      <Path d="M129 40V66M66 41C62.5 49 62.5 59 64 66M193 41C196.5 49 196.5 59 195 66" stroke="#101413" strokeOpacity="0.28" strokeWidth="1.6" />
      <Rect x="105" y="41.5" width="13" height="3" rx="1.5" fill="#101413" fillOpacity="0.3" />
      <Rect x="161" y="41.5" width="13" height="3" rx="1.5" fill="#101413" fillOpacity="0.3" />
      <Path d="M71.5 38L62 36.3L61 41L70.5 41.5Z" fill={body} stroke={line} strokeWidth="1.6" strokeLinejoin="round" />
      <Path d="M11 52.5L23.5 47L25.5 53.5L12 57.5Z" fill="#ffc531" />
      <Path d="M232.3 50L222 46L221 53.5L233 56.5Z" fill="#e8194b" />
      <Path d="M10 58C10 50 15 46 26 44L58 39C70 24 90 15 116 15H152C172 15 188 26 200 39L224 43C231 45 233 50 233 56V62C233 66 230 68 226 68H16C12 68 10 65 10 62Z" stroke={line} strokeWidth="2.4" strokeLinejoin="round" />
      <Circle cx="60" cy="66" r="19" fill="#101413" />
      <Circle cx="60" cy="66" r="10" fill="#eef2ef" />
      <Circle cx="60" cy="66" r="4" fill={stripe} />
      <Circle cx="182" cy="66" r="19" fill="#101413" />
      <Circle cx="182" cy="66" r="10" fill="#eef2ef" />
      <Circle cx="182" cy="66" r="4" fill={stripe} />
    </Svg>
  );
}

/** A paper bag of shopping: a loaf, greens and a tomato on top, a watermelon slice on the front. */
export function BagArt({ size = 50, paper = '#e3b27a', side = '#cc985e', fold = '#b98450', shade = 'rgba(138,90,0,0.18)' }: { size?: number; paper?: string; side?: string; fold?: string; shade?: string }) {
  return (
    <Svg width={size} height={(size * 112) / 100} viewBox="0 0 100 112" fill="none">
      <Ellipse cx="50" cy="106" rx="38" ry="4.5" fill={shade} />
      <Path d="M27 40L37.5 8.5C38.7 4.9 44.2 5.5 44.5 9.3L47 40Z" fill="#f2cd8f" />
      <Path d="M35.5 17L41.5 19.5M33.5 24.5L42.3 28" stroke="#c98f45" strokeWidth="2.6" strokeLinecap="round" />
      <Path d="M50 40C46 28 49 16 59 9C61 19 66 25 73 29C69 36 61 40 50 40Z" fill="#1fa94c" />
      <Path d="M56 40C54 31 57 23 65 18C66 25 70 30 76 33C72 38 65 40 56 40Z" fill="#0a4f3c" />
      <Circle cx="74" cy="31" r="9" fill="#e8194b" />
      <Path d="M74 22.5C74.5 20.5 76 19.3 78 19" stroke="#0a4f3c" strokeWidth="2.4" strokeLinecap="round" />
      <Path d="M18 36H82L88 100Q88 105 83 105H17Q12 105 12 100Z" fill={paper} />
      <Path d="M68 36H82L88 100Q88 105 83 105H74Z" fill={side} />
      <Path d="M18 36H82L82.8 45H17.2Z" fill={fold} />
      <Path d="M22 62A21 21 0 0 0 64 62Z" fill="#0a4f3c" />
      <Path d="M25.2 62A17.8 17.8 0 0 0 60.8 62Z" fill="#ffffff" />
      <Path d="M27.8 62A15.2 15.2 0 0 0 58.2 62Z" fill="#e8194b" />
      <Ellipse cx="36.5" cy="66.5" rx="1.3" ry="2.1" fill="#101413" />
      <Ellipse cx="43" cy="70.5" rx="1.3" ry="2.1" fill="#101413" />
      <Ellipse cx="49.5" cy="66.5" rx="1.3" ry="2.1" fill="#101413" />
    </Svg>
  );
}

/** Order badge 44×44 (the plate is part of the drawing): a taxi — the roof lamp with checkers, lit. */
export function TaxiBadge({ size = 44, plate = '#0a4f3c' }: { size?: number; plate?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 44 44" fill="none">
      <Rect width="44" height="44" rx="15" fill={plate} />
      <Path d="M22 6.5V9.5M12.3 9.3L14.2 11.7M31.7 9.3L29.8 11.7" stroke="#ffc531" strokeWidth="2.2" strokeLinecap="round" />
      <Path d="M11.2 28L14.4 17.3A3.2 3.2 0 0 1 17.5 15H26.5A3.2 3.2 0 0 1 29.6 17.3L32.8 28Z" fill="#ffc531" />
      <Path d="M15.5 18.5H19V22H15.5ZM22.5 18.5H26V22H22.5ZM19 22H22.5V25.5H19ZM26 22H29.5V25.5H26ZM12.9 22H15.5V25.5H11.85Z" fill="#101413" />
      <Rect x="7.5" y="27" width="29" height="6.5" rx="3.25" fill="#ffffff" />
    </Svg>
  );
}

/** Order badge: delivery — a white bag with a watermelon slice. */
export function DeliveryBadge({ size = 44, plate = '#e8194b' }: { size?: number; plate?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 44 44" fill="none">
      <Rect width="44" height="44" rx="15" fill={plate} />
      <Path d="M16.5 16V14.5A5.5 5.5 0 0 1 27.5 14.5V16" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
      <Path d="M11.8 15.5H32.2L33.9 32.3A3.2 3.2 0 0 1 30.7 35.8H13.3A3.2 3.2 0 0 1 10.1 32.3Z" fill="#ffffff" />
      <Path d="M14.8 22.5A7.2 7.2 0 0 0 29.2 22.5Z" fill="#0a4f3c" />
      <Path d="M17.3 22.5A4.7 4.7 0 0 0 26.7 22.5Z" fill="#e8194b" />
    </Svg>
  );
}

/** Order badge: a service request — a wrench and a spark. */
export function ServiceBadge({ size = 44, plate = '#ffc531' }: { size?: number; plate?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 44 44" fill="none">
      <Rect width="44" height="44" rx="15" fill={plate} />
      <Path d="M14.5 29.5L24 20" stroke="#0a4f3c" strokeWidth="5.4" strokeLinecap="round" />
      <Path d="M32.3 15.2A5.3 5.3 0 1 1 28.8 11.7" stroke="#0a4f3c" strokeWidth="4.6" strokeLinecap="round" />
      <Circle cx="13.3" cy="30.7" r="3.6" fill="#e8194b" />
      <Path d="M30.5 26.5L31.6 29.4L34.5 30.5L31.6 31.6L30.5 34.5L29.4 31.6L26.5 30.5L29.4 29.4Z" fill="#ffffff" />
    </Svg>
  );
}

/** Father Frost's face: the hat with fur and a pompom, the beard, rosy cheeks. On a red plate pass a lighter hat. */
export function SantaFace({ size = 50, hat = '#e8194b', fur = '#ffffff', furShade = '#dfe7ec' }: { size?: number; hat?: string; fur?: string; furShade?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Path d="M11 28C11 14 19.5 4.5 31 4.5C43 4.5 53 13 54.5 29H11Z" fill={hat} />
      <Path d="M13 30H45V43H13Z" fill="#f7cdb0" />
      <Path d="M8 36.5C8 49 13 57 20 60.3C24 62.2 34 62.2 38 60.3C45 57 50 49 50 36.5L44 41H14Z" fill={furShade} />
      <Path d="M9.5 36C9.5 47.5 14 55.3 20.6 58.5C24.5 60.3 33.5 60.3 37.4 58.5C44 55.3 48.5 47.5 48.5 36L43.5 40.5H14.5Z" fill={fur} />
      <Circle cx="19" cy="40" r="3.4" fill="#f59a9a" />
      <Circle cx="39" cy="40" r="3.4" fill="#f59a9a" />
      <Circle cx="22.5" cy="35.5" r="1.9" fill="#101413" />
      <Circle cx="35.5" cy="35.5" r="1.9" fill="#101413" />
      <Path d="M25.8 48.5A3.2 3 0 0 0 32.2 48.5Z" fill="#b3122f" />
      <Path d="M29 43.5C26.5 41.3 21 41.3 17.3 45C20.6 48.8 26.3 48.3 29 45C31.7 48.3 37.4 48.8 40.7 45C37 41.3 31.5 41.3 29 43.5Z" fill={fur} stroke={furShade} strokeWidth="1.2" strokeLinejoin="round" />
      <Circle cx="29" cy="41.3" r="3.3" fill="#ef7f72" />
      <Rect x="6.5" y="23.5" width="45" height="10.5" rx="5.25" fill={furShade} />
      <Rect x="7.5" y="23.5" width="43" height="9.3" rx="4.65" fill={fur} />
      <Circle cx="52.5" cy="31.5" r="6" fill={furShade} />
      <Circle cx="52.5" cy="31" r="5.2" fill={fur} />
    </Svg>
  );
}
