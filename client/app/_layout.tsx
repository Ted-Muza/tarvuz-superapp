import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/auth';
import { colors } from '@/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.green },
            headerTintColor: colors.white,
            headerTitleStyle: { fontWeight: '600' },
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ title: 'Kirish · Вход', presentation: 'modal' }} />
          <Stack.Screen name="taxi/index" options={{ title: 'Taksi' }} />
          <Stack.Screen name="taxi/[id]" options={{ title: 'Buyurtma · Заказ' }} />
          <Stack.Screen name="delivery/index" options={{ title: 'Yetkazib berish' }} />
          <Stack.Screen name="service/[kind]" options={{ title: '' }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
