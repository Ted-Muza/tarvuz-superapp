import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReactNode } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from '@/go/ui/kit';
import { font, w } from '@/go/ui/theme';

/** The super app's own screens use the Tarvuz Go design tokens (colours, Unbounded + Manrope), light and dark. */
export function Button({
  title,
  onPress,
  kind = 'primary',
  busy,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'danger' | 'ghost';
  busy?: boolean;
  style?: ViewStyle;
}) {
  const { c } = useTheme();
  const bg = kind === 'primary' ? c.crust : kind === 'danger' ? c.hotBg : c.surface;
  const fg = kind === 'primary' ? '#fff' : kind === 'danger' ? c.hotInk : c.ink;
  return (
    <Press
      accessibilityRole="button"
      onPress={busy ? undefined : onPress}
      style={[{ height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, backgroundColor: bg }, style]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[{ color: fg, fontSize: 15.5 }, w(800)]}>{title}</Text>}
    </Press>
  );
}

export function Field(props: TextInputProps) {
  const { c } = useTheme();
  return (
    <TextInput
      placeholderTextColor={c.dark ? '#7d8783' : '#9aa3a0'}
      {...props}
      style={[{ height: 52, borderRadius: 14, backgroundColor: c.surface, paddingHorizontal: 14, fontSize: 16, color: c.ink }, w(600), props.style]}
    />
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  if (!children) return null;
  return <Text style={[{ color: c.hotInk, fontSize: 14 }, w(600)]}>{children}</Text>;
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c.surface, borderRadius: 18, padding: 16 }, style]}>{children}</View>;
}

export function Screen({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: Math.max(insets.bottom, 48) + 24 }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

/** Small caption above a value ("Qayerdan"). */
export function Label({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <Text style={[{ color: c.muted, fontSize: 12.5 }, w(600)]}>{children}</Text>;
}

export function Title({ children, size = 18 }: { children: ReactNode; size?: number }) {
  const { c } = useTheme();
  return <Text style={{ color: c.ink, fontSize: size, fontFamily: font.h800 }}>{children}</Text>;
}

export function Body({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: object }) {
  const { c } = useTheme();
  return <Text style={[{ color: muted ? c.muted : c.ink, fontSize: 15, lineHeight: 21 }, w(600), style]}>{children}</Text>;
}
