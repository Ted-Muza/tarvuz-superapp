import { Href, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth';
import { openTarvuzGo } from '@/openTarvuzGo';
import { services } from '@/services';
import { colors, radius } from '@/theme';

export default function Home() {
  const insets = useSafeAreaInsets();
  const { client, goToken, signOut } = useAuth();

  /** Taxi needs an account; the service screens do not. Delivery opens the Tarvuz Go app. */
  const open = (href: Href, needsLogin = false) => {
    if (needsLogin && !goToken) router.push({ pathname: '/login', params: { next: String(href) } });
    else router.push(href);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
      <View style={[st.header, { paddingTop: insets.top + 14 }]}>
        <View style={st.row}>
          <Text style={st.brand}>Tarvuz</Text>
          {goToken ? (
            <Pressable onPress={signOut} hitSlop={10}>
              <Text style={st.headerLink}>{client?.name || client?.phone || 'Profil'} · Chiqish</Text>
            </Pressable>
          ) : (
            <Pressable onPress={() => router.push('/login')} hitSlop={10}>
              <Text style={st.headerLink}>Kirish · Войти</Text>
            </Pressable>
          )}
        </View>
        <Text style={st.headerSub}>Taksi, yetkazib berish va xizmatlar bitta ilovada</Text>
      </View>

      <View style={st.body}>
        <View style={st.bigRow}>
          <Pressable style={[st.big, { backgroundColor: colors.green }]} onPress={() => open('/taxi', true)}>
            <Text style={st.bigGlyph}>🚕</Text>
            <Text style={st.bigTitle}>Taksi</Text>
            <Text style={st.bigSub}>Tarvuz Taxi</Text>
          </Pressable>
          <Pressable style={[st.big, { backgroundColor: colors.red }]} onPress={openTarvuzGo}>
            <Text style={st.bigGlyph}>🛵</Text>
            <Text style={st.bigTitle}>Yetkazib berish</Text>
            <Text style={st.bigSub}>Tarvuz Go ilovasida</Text>
          </Pressable>
        </View>

        <View style={st.grid}>
          {services.map((sv) => (
            <Pressable
              key={sv.kind}
              style={st.tile}
              onPress={() => open({ pathname: '/service/[kind]', params: { kind: sv.kind } })}
            >
              <Text style={st.tileGlyph}>{sv.glyph}</Text>
              <Text style={st.tileTitle} numberOfLines={2}>
                {sv.title}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={st.promo}>
          <Text style={st.promoTitle}>Bitta hisob — barcha xizmatlar</Text>
          <Text style={st.promoSub}>Tarvuz Go va Tarvuz Taxi bilan bir xil raqam · Тот же аккаунт, что в Tarvuz Go</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  header: { backgroundColor: colors.green, paddingHorizontal: 16, paddingBottom: 20 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: colors.white, fontSize: 26, fontWeight: '700' },
  headerLink: { color: colors.white, fontSize: 14, opacity: 0.9 },
  headerSub: { color: colors.white, opacity: 0.85, marginTop: 6, fontSize: 13 },
  body: { padding: 16, gap: 12 },
  bigRow: { flexDirection: 'row', gap: 12 },
  big: { flex: 1, borderRadius: radius.lg, padding: 16, minHeight: 130, justifyContent: 'flex-end' },
  bigGlyph: { fontSize: 30, marginBottom: 'auto' },
  bigTitle: { color: colors.white, fontSize: 18, fontWeight: '700' },
  bigSub: { color: colors.white, opacity: 0.85, fontSize: 12, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 6,
  },
  tileGlyph: { fontSize: 26 },
  tileTitle: { fontSize: 13, color: colors.text, textAlign: 'center' },
  promo: { backgroundColor: colors.redSoft, borderRadius: radius.md, padding: 14 },
  promoTitle: { color: '#a11f1f', fontWeight: '600', fontSize: 15 },
  promoSub: { color: '#a11f1f', fontSize: 12, marginTop: 4 },
});
