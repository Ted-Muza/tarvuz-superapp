import { ReactNode } from 'react';
import { Pressable, StyleProp, Text, TextInput, View, ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/go/lib/theme-context';
import { BackIcon, SearchIcon } from '@/go/ui/icons';
import { Press } from '@/go/ui/kit';
import { heading, w } from '@/go/ui/theme';

/** Back: the stack's previous screen, or home when the screen was opened directly (a notification, a link). */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/pro/courier');
}

/**
 * To the courier's main screen with this order on it. The main screen is already open underneath (every other courier
 * screen is reached from it): the screens above it are closed and it is told which order to show — never a second copy
 * of it on top. Opened with nothing underneath (a link straight to a page), the page is replaced by it.
 */
export function openOnMain(orderId: string) {
  const target = { pathname: '/pro/courier' as const, params: { order: orderId } };
  if (router.canDismiss()) router.dismissTo(target);
  else router.replace(target);
}

/** .cart-back-btn — the 34×34 soft square "←" of the screens' own headers. */
export function BackButton({ style, dark }: { style?: StyleProp<ViewStyle>; dark?: boolean }) {
  const { c } = useTheme();
  return (
    <Press
      onPress={goBack}
      hitSlop={8}
      style={[
        { width: 34, height: 34, borderRadius: 11, backgroundColor: dark ? 'rgba(16,20,19,0.65)' : c.soft, alignItems: 'center', justifyContent: 'center' },
        style,
      ]}
    >
      <BackIcon size={17} color={dark ? '#fff' : c.ink} />
    </Press>
  );
}

/** A pushed screen's top line: back button + the Unbounded title (the website's page heading). */
export function ScreenTitle({ title, right, size = 22 }: { title: string; right?: ReactNode; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
      <BackButton />
      <Text style={[heading, { fontSize: size, color: c.ink, flex: 1, letterSpacing: -0.22 }]} numberOfLines={1}>
        {title}
      </Text>
      {right}
    </View>
  );
}

/** .home-search-bar with a real input (on the soft background, as on the list and menu pages). */
export function SearchField({
  value,
  onChange,
  placeholder,
  style,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  style?: StyleProp<ViewStyle>;
  autoFocus?: boolean;
}) {
  const { c } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 15, borderRadius: 16, backgroundColor: c.soft, height: 48 }, style]}>
      <SearchIcon color={c.muted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.muted}
        autoFocus={autoFocus}
        returnKeyType="search"
        style={[{ flex: 1, fontSize: 14, color: c.ink, paddingVertical: 0 }, w(600)]}
      />
      {!!value && (
        <Pressable onPress={() => onChange('')} hitSlop={10}>
          <Text style={{ fontSize: 18, color: c.muted }}>×</Text>
        </Pressable>
      )}
    </View>
  );
}

/** .home-category-pill — a horizontally scrolling chip. */
export function CategoryPill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Press onPress={onPress} style={{ paddingVertical: 9, paddingHorizontal: 16, borderRadius: 999, backgroundColor: active ? c.crust : c.soft }}>
      <Text style={[{ fontSize: 13, color: active ? '#fff' : c.muted }, w(active ? 800 : 700)]}>{label}</Text>
    </Press>
  );
}
