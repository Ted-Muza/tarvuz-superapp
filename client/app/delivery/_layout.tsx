import { Tabs } from 'expo-router';
import { View } from 'react-native';
import BottomNav from '@/go/components/BottomNav';
import CityPicker from '@/go/components/CityPicker';
import { useTheme } from '@/go/lib/theme-context';
import MainNav from '@/MainNav';

/** Delivery: the Tarvuz Go client screens (home, orders, cart, profile) inside the super app. */
export default function DeliveryLayout() {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Tabs
        // "back" returns to where the client came from (the super app's home, an order), not to the delivery's first tab
        backBehavior="history"
        // The profile is one for the whole super app: under it stands the super app's own bar, not the delivery's.
        tabBar={(props) => (props.state.routes[props.state.index]?.name === 'profile' ? <MainNav active="profile" /> : <BottomNav {...props} />)}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg }, lazy: true, freezeOnBlur: true }}
      >
        <Tabs.Screen name="(home)" />
        <Tabs.Screen name="orders" />
        <Tabs.Screen name="cart" />
        <Tabs.Screen name="profile" />
        <Tabs.Screen name="games" options={{ href: null }} />
      </Tabs>
      <CityPicker />
    </View>
  );
}
