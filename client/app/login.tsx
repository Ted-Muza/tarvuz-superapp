import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import OtpLogin from '@/go/components/OtpLogin';
import { useAuth } from '@/go/lib/auth-context';

/** The Tarvuz Go SMS sign-in: one account for taxi, delivery and every service. */
export default function Login() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { client } = useAuth();

  useEffect(() => {
    if (!client) return;
    if (next) router.replace(next as never);
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [client, next]);

  return <OtpLogin />;
}
