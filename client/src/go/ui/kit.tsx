import { ReactNode } from 'react';
import { Pressable, PressableProps, StyleProp, Text, TextProps, TextStyle, View, ViewStyle } from 'react-native';
import { useTheme } from '@/go/lib/theme-context';
import { IS_PRO } from '@/config';
import { font, heading, w } from './theme';

/** Body text: Manrope in the page's ink colour (body { font-family: Manrope; color: var(--ink) }). */
export function Txt({ style, weight = 400, muted, ...rest }: TextProps & { weight?: 400 | 500 | 600 | 700 | 800; muted?: boolean }) {
  const { c } = useTheme();
  return <Text {...rest} style={[{ color: muted ? c.muted : c.ink, fontSize: 15 }, w(weight), style]} />;
}

/** Unbounded 800 — h1/h2/h3 and .brand-heading. */
export function H({ style, ...rest }: TextProps) {
  const { c } = useTheme();
  return <Text {...rest} style={[{ color: c.ink }, heading, style]} />;
}

/**
 * A tappable thing that sinks a little while pressed — the website's `button:active { transform: scale(0.97) }`
 * (0.95 for the big add / cart buttons: pass `sink={0.95}`).
 */
export function Press({ style, sink = 0.97, disabled, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; sink?: number; children?: ReactNode }) {
  return (
    <Pressable
      disabled={disabled}
      {...rest}
      style={({ pressed }) => [style as ViewStyle, pressed && !disabled ? { transform: [{ scale: sink }] } : null]}
    />
  );
}

/** .muted */
export function useMuted(): TextStyle {
  const { c } = useTheme();
  return { color: c.muted };
}

export const fonts = font;

/** button.primary — full width, crust green, white 15/700. */
export function PrimaryButton({
  title,
  onPress,
  disabled,
  style,
  textStyle,
}: {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const { c } = useTheme();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      style={[{ width: '100%', padding: 14, borderRadius: IS_PRO ? 16 : 10, backgroundColor: c.crust, alignItems: 'center', opacity: disabled ? 0.5 : 1 }, style]}
    >
      <Text style={[{ color: '#fff', fontSize: 15 }, w(700), textStyle]}>{title}</Text>
    </Press>
  );
}

/** button.secondary — outlined, page background. */
export function SecondaryButton({
  title,
  onPress,
  disabled,
  style,
  textStyle,
}: {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const { c } = useTheme();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      style={[{ paddingVertical: 8, paddingHorizontal: 14, minHeight: IS_PRO ? 48 : undefined, justifyContent: 'center', borderWidth: 1, borderColor: c.border, borderRadius: IS_PRO ? 14 : 10, backgroundColor: c.bg, alignItems: 'center', opacity: disabled ? 0.5 : 1 }, style]}
    >
      <Text style={[{ color: c.ink, fontSize: 14 }, w(600), textStyle]}>{title}</Text>
    </Press>
  );
}

/** .card — surface, radius 14, padding 14, 12 below. */
export function Card({ style, children }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const { c } = useTheme();
  return <View style={[{ borderRadius: 14, padding: 14, marginBottom: 12, backgroundColor: c.surface }, style]}>{children}</View>;
}

/** .row — space-between, centred, gap 8. */
export function Row({ style, children }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, style]}>{children}</View>;
}
