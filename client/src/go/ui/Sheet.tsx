import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, Modal, Pressable, ScrollView, StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from './kit';
import { w } from './theme';

/**
 * .sheet-overlay-v2 + .sheet-v2: the bottom sheet of the website — a dimmed backdrop, a card rising from the bottom with
 * rounded top corners and a handle. `dismissable={false}` keeps it open until a choice is made (the city picker).
 */
export function Sheet({
  open,
  onClose,
  dismissable = true,
  children,
  gap = 16,
}: {
  open: boolean;
  onClose?: () => void;
  dismissable?: boolean;
  children: ReactNode;
  gap?: number;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(open);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (open) {
      setVisible(true);
      Animated.timing(progress, { toValue: 1, duration: 380, easing: Easing.bezier(0.2, 0.9, 0.25, 1.08), useNativeDriver: true }).start();
    } else if (visible) {
      Animated.timing(progress, { toValue: 0, duration: 220, easing: Easing.bezier(0.4, 0, 1, 1), useNativeDriver: true }).start(() => setVisible(false));
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const height = Dimensions.get('window').height;
  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => {
      if (dismissable) onClose?.();
    }}>
      <Animated.View style={{ flex: 1, backgroundColor: 'rgba(16, 20, 19, 0.5)', opacity: progress, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={() => dismissable && onClose?.()} />
        <Animated.View
          style={{
            backgroundColor: c.card,
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            maxHeight: height * 0.85,
            shadowColor: '#000',
            shadowOpacity: 0.18,
            shadowRadius: 20,
            shadowOffset: { width: 0, height: -12 },
            elevation: 24,
            transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height * 0.6, 0] }) }],
          }}
        >
          <ScrollView
            bounces={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 20, paddingBottom: Math.max(20, insets.bottom + 12), gap }}
          >
            <View style={{ width: 44, height: 4, borderRadius: 2, backgroundColor: c.line, alignSelf: 'center' }} />
            {children}
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

/** .sheet-v2-add — the big crust-green button of a sheet (and of the checkout). */
export function SheetButton({
  title,
  onPress,
  disabled,
  style,
  textStyle,
  right,
}: {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  right?: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <Press
      sink={0.95}
      onPress={onPress}
      disabled={disabled}
      style={[
        { padding: 16, borderRadius: 16, backgroundColor: c.crust, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, opacity: disabled ? 0.55 : 1 },
        style,
      ]}
    >
      <Text style={[{ color: '#fff', fontSize: 15, textAlign: 'center' }, w(800), textStyle]}>{title}</Text>
      {right}
    </Press>
  );
}

/** .cart-soft-card — the soft grey rounded block (radius 18, padding 16, gap 10). */
export function SoftCard({ style, children }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const { c } = useTheme();
  return <View style={[{ marginTop: 12, padding: 16, borderRadius: 18, backgroundColor: c.soft, gap: 10 }, style]}>{children}</View>;
}
