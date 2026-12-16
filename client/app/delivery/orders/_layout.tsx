import { Stack } from 'expo-router';
import { useTheme } from '@/go/lib/theme-context';

export default function SectionStack() {
  const { c } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }} />;
}
