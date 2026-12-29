import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';

/**
 * Tarvuz means watermelon, and the brand colours are its own: rind green, flesh red, white. The two main tiles of the
 * home screen carry that idea — the taxi tile is the rind (darker stripes), the delivery tile is the flesh (seeds).
 * Both are quiet background patterns under the tile's content, never information.
 */
export function RindStripes({ color = '#073d2f', opacity = 0.55 }: { color?: string; opacity?: number }) {
  const stripe = (x: number, wide: number) =>
    `M${x} -10 C${x + 14} 40, ${x - 12} 80, ${x + 6} 120 S${x - 10} 190, ${x + 4} 230 L${x + 4 + wide} 230 C${x + wide - 8} 190, ${x + wide + 10} 150, ${x + wide + 2} 120 S${x + wide + 16} 40, ${x + wide} -10 Z`;
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 200 220" preserveAspectRatio="xMidYMid slice" pointerEvents="none">
      {[
        [22, 12],
        [74, 18],
        [128, 10],
        [176, 16],
      ].map(([x, wide]) => (
        <Path key={x} d={stripe(x, wide)} fill={color} opacity={opacity} />
      ))}
    </Svg>
  );
}

export function Seeds({ color = '#8f0c2d', opacity = 0.5 }: { color?: string; opacity?: number }) {
  const seeds: [number, number, number][] = [
    [150, 34, 25],
    [176, 78, -18],
    [128, 92, 40],
    [162, 132, 8],
    [112, 150, -30],
    [182, 176, 30],
    [138, 196, -12],
    [84, 190, 22],
  ];
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 200 220" preserveAspectRatio="xMidYMid slice" pointerEvents="none">
      {seeds.map(([x, y, rot]) => (
        <Ellipse key={`${x}-${y}`} cx={x} cy={y} rx={4.2} ry={7.5} fill={color} opacity={opacity} transform={`rotate(${rot} ${x} ${y})`} />
      ))}
    </Svg>
  );
}

/** Snowflakes of the Father Frost button and form: still dots in the right corner, away from the words. */
export function Snow({ color = 'rgba(255,255,255,0.28)' }: { color?: string }) {
  const dots: [number, number, number][] = [[74, 6, 3], [82, 60, 3.5], [88, 16, 4.5], [93, 52, 3], [97, 26, 5]];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {dots.map(([x, y, r], k) => (
        <View key={k} style={{ position: 'absolute', left: `${x}%`, top: y, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: color }} />
      ))}
    </View>
  );
}
