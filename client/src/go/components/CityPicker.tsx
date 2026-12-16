import { useState } from 'react';
import { View } from 'react-native';
import { cityName, useCity } from '@/go/lib/city';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { H, Press, Txt } from '@/go/ui/kit';
import { Sheet, SheetButton } from '@/go/ui/Sheet';

/** components/CityPicker.tsx — "choose your city", by itself while several cities exist and none is chosen. */
export default function CityPicker() {
  const { t, locale } = useLocale();
  const { c } = useTheme();
  const { cities, city, mustChoose, pickerOpen, closePicker, chooseCity, locate } = useCity();
  const [detecting, setDetecting] = useState(false);
  const [failed, setFailed] = useState(false);
  const open = (mustChoose || pickerOpen) && cities.length >= 2;

  async function detect() {
    setDetecting(true);
    setFailed(false);
    const result = await locate();
    setDetecting(false);
    if (result !== 'found') setFailed(true);
  }

  return (
    <Sheet open={open} onClose={closePicker} dismissable={!mustChoose}>
      <View>
        <H style={{ fontSize: 16, marginTop: 4, marginBottom: 6 }}>{t('city.title')}</H>
        <Txt muted style={{ fontSize: 13 }}>{t('city.hint')}</Txt>
      </View>
      <SheetButton title={detecting ? t('city.detecting') : t('city.detect')} onPress={detect} disabled={detecting} />
      {failed && <Txt style={{ color: c.warnInk, fontSize: 13 }}>{t('city.detectFailed')}</Txt>}
      <View style={{ gap: 8 }}>
        {cities.map((item) => (
          <Press
            key={item.id}
            onPress={() => chooseCity(item.id)}
            style={{ padding: 16, borderRadius: 18, backgroundColor: c.soft, borderWidth: 2, borderColor: city?.id === item.id ? c.accent : 'transparent' }}
          >
            <Txt weight={800} style={{ fontSize: 16 }}>
              {cityName(item, locale)}
              {city?.id === item.id ? ' ✓' : ''}
            </Txt>
          </Press>
        ))}
      </View>
    </Sheet>
  );
}
