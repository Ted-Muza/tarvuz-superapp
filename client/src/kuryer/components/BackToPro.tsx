import { Pressable, StyleProp, Text, ViewStyle } from 'react-native';
import { router } from 'expo-router';

/** Out of the courier's section, back to the home of Tarvuz Pro (the taxi and the other sections are there). The shift goes on. */
export function leaveCourier() {
  if (router.canDismiss()) router.dismissTo('/pro');
  else router.replace('/pro');
}

export default function BackToPro({ style, color = '#14211A' }: { style?: StyleProp<ViewStyle>; color?: string }) {
  return (
    <Pressable onPress={leaveCourier} hitSlop={10} accessibilityRole="button" accessibilityLabel="Tarvuz Pro" style={[{ width: 30, height: 46, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Text style={{ color, fontSize: 30, lineHeight: 34, fontWeight: '700' }}>‹</Text>
    </Pressable>
  );
}
