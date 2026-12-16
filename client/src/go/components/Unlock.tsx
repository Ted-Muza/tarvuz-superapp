import { useEffect } from 'react';
import { Image, View } from 'react-native';
import { useAuth } from '@/go/lib/auth-context';
import { useLocale } from '@/go/lib/i18n';
import { H, PrimaryButton, SecondaryButton } from '@/go/ui/kit';

/** A saved session behind the phone's fingerprint / Face ID (switched on in the profile). */
export default function Unlock() {
  const { unlock, logout } = useAuth();
  const { t } = useLocale();
  useEffect(() => {
    unlock();
  }, [unlock]);
  return (
    <View style={{ flex: 1, backgroundColor: '#0a4f3c', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 }}>
      <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
        <Image source={require('@/go/ui/tarvuz-icon.png')} style={{ width: 56, height: 56 }} resizeMode="contain" />
      </View>
      <H style={{ color: '#fff', fontSize: 22 }}>Tarvuz</H>
      <PrimaryButton title={t('unlock.open')} onPress={unlock} style={{ backgroundColor: '#fff', maxWidth: 280 }} textStyle={{ color: '#0a4f3c' }} />
      <SecondaryButton title={t('profile.logout')} onPress={logout} style={{ backgroundColor: 'transparent', borderColor: 'rgba(255,255,255,0.3)' }} textStyle={{ color: '#fff' }} />
    </View>
  );
}
