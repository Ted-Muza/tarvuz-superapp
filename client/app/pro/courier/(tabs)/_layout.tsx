import { Tabs } from 'expo-router';
import BottomNav from '@/kuryer/components/BottomNav';
import { useTheme } from '@/go/lib/theme-context';

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <Tabs tabBar={(props) => <BottomNav {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg }, lazy: true, freezeOnBlur: true }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="deliveries" />
      <Tabs.Screen name="earnings" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
