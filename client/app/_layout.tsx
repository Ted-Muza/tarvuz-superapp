import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { Unbounded_400Regular, Unbounded_600SemiBold, Unbounded_800ExtraBold, useFonts } from '@expo-google-fonts/unbounded';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Unlock from '@/go/components/Unlock';
import { AuthProvider, useAuth } from '@/go/lib/auth-context';
import { CartProvider } from '@/go/lib/cart-context';
import { CityProvider } from '@/go/lib/city';
import { LocaleProvider } from '@/go/lib/i18n';
import { ThemeProvider, useTheme } from '@/go/lib/theme-context';
import { hydrateStorage } from '@/go/web/storage';
import { font } from '@/go/ui/theme';
import { IS_PRO } from '@/config';
import { listenCourierTaps } from '@/kuryer/push';
import { useL } from '@/l';
// Defines the taximeter's background task: it has to exist before Android delivers GPS fixes to a freshly started app.
import '@/taxi-meter/task';
import '@/taxi-meter/online';
// The courier's shift service (position and new offers while the app is in the background) is defined the same way.
import '@/kuryer/location';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Shell() {
  const { locked } = useAuth();
  const { c, effective } = useTheme();
  const L = useL();
  // a tap on a courier's notification opens the courier section of Tarvuz Pro
  useEffect(() => {
    if (IS_PRO) listenCourierTaps();
  }, []);
  if (locked) return <Unlock />;
  return (
    <>
      <StatusBar style={effective === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.ink,
          headerTitleStyle: { fontFamily: font.h800, fontSize: 16 },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="orders" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="search" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="login" options={{ title: L('Kirish', 'Вход'), presentation: 'modal' }} />
        <Stack.Screen name="taxi/index" options={{ title: L('Taksi', 'Такси') }} />
        <Stack.Screen name="taxi/[id]" options={{ title: L('Buyurtma', 'Заказ') }} />
        <Stack.Screen name="delivery" options={{ headerShown: false }} />
        <Stack.Screen name="service/[kind]" options={{ title: '' }} />
        <Stack.Screen name="board/index" options={{ title: '' }} />
        <Stack.Screen name="board/new" options={{ title: '' }} />
        <Stack.Screen name="board/mine" options={{ title: '' }} />
        <Stack.Screen name="board/post/[id]" options={{ title: '' }} />
        <Stack.Screen name="place/[id]" options={{ title: '' }} />
        <Stack.Screen name="market/index" options={{ title: '' }} />
        <Stack.Screen name="market/job-new" options={{ title: '' }} />
        <Stack.Screen name="market/job/[id]" options={{ title: '' }} />
        <Stack.Screen name="market/listing/[id]" options={{ title: '' }} />
        <Stack.Screen name="market/bookings" options={{ title: '' }} />
        <Stack.Screen name="pro/index" options={{ title: '' }} />
        <Stack.Screen name="pro/apply" options={{ title: '' }} />
        <Stack.Screen name="pro/listing-new" options={{ title: '' }} />
        <Stack.Screen name="pro/meter" options={{ title: '' }} />
        <Stack.Screen name="pro/taxi" options={{ title: '' }} />
        <Stack.Screen name="pro/enter" options={{ headerShown: false }} />
        <Stack.Screen name="pro/phone" options={{ headerShown: false }} />
        <Stack.Screen name="pro/courier" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}

/** One account for everything: the Tarvuz Go session (SMS login) is the super app's session. */
export default function RootLayout() {
  const [storageReady, setStorageReady] = useState(false);
  const [fontsReady] = useFonts({
    // the executors' screens are set in Inter in both apps (src/pro-look.tsx)
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Unbounded_400Regular,
    Unbounded_600SemiBold,
    Unbounded_800ExtraBold,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  useEffect(() => {
    hydrateStorage().finally(() => setStorageReady(true));
  }, []);

  const ready = storageReady && fontsReady;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LocaleProvider>
          <AuthProvider>
            <CityProvider>
              <CartProvider>
                <Shell />
              </CartProvider>
            </CityProvider>
          </AuthProvider>
        </LocaleProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
