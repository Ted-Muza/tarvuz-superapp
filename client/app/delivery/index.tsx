import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, Text, View } from 'react-native';
import { goApi, goAssetUrl, Partner, partnerPageUrl } from '@/goApi';
import { ApiError } from '@/http';
import { colors, radius } from '@/theme';
import { ErrorText, s } from '@/ui';

const filters: { type?: Partner['type']; label: string }[] = [
  { label: 'Hammasi' },
  { type: 'RESTAURANT', label: 'Restoranlar' },
  { type: 'CAFE', label: 'Kafelar' },
  { type: 'STORE', label: 'Do‘konlar' },
];

/**
 * Tarvuz Go partners from the same backend the Tarvuz Go app uses. Stage 1: the menu and checkout open the Tarvuz Go
 * website in the app; native menu, cart and checkout screens are the next step.
 */
export default function Delivery() {
  const [type, setType] = useState<Partner['type'] | undefined>();
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPartners(null);
    setError(null);
    goApi
      .partners(type)
      .then(setPartners)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Xatolik · Ошибка'));
  }, [type]);

  return (
    <View style={s.screen}>
      <View style={{ flexDirection: 'row', gap: 8, padding: 12, flexWrap: 'wrap' }}>
        {filters.map((f) => {
          const on = f.type === type;
          return (
            <Pressable
              key={f.label}
              onPress={() => setType(f.type)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 20,
                backgroundColor: on ? colors.green : colors.white,
                borderWidth: 1,
                borderColor: on ? colors.green : colors.border,
              }}
            >
              <Text style={{ color: on ? colors.white : colors.text, fontSize: 13 }}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <ErrorText>{error}</ErrorText>
      {partners === null && !error ? (
        <ActivityIndicator color={colors.green} style={{ marginTop: 24 }} />
      ) : (
        <FlatList
          data={partners ?? []}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: 12, gap: 12 }}
          renderItem={({ item }) => (
            <Pressable
              disabled={item.comingSoon}
              onPress={() => WebBrowser.openBrowserAsync(partnerPageUrl(item.id))}
              style={{
                backgroundColor: colors.white,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                overflow: 'hidden',
                opacity: item.comingSoon ? 0.6 : 1,
              }}
            >
              {item.coverUrl ? (
                <Image source={{ uri: goAssetUrl(item.coverUrl) }} style={{ width: '100%', height: 130 }} />
              ) : (
                <View style={{ height: 70, backgroundColor: colors.greenSoft }} />
              )}
              <View style={{ padding: 12, gap: 2 }}>
                <Text style={s.h2}>{item.name}</Text>
                <Text style={s.muted}>
                  {item.comingSoon
                    ? 'Tez kunda · Скоро'
                    : [
                        item.avgRating != null ? `★ ${item.avgRating}` : null,
                        item.etaMinMinutes != null ? `${item.etaMinMinutes}–${item.etaMaxMinutes} daq` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                </Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}
