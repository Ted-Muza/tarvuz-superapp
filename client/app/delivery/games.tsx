import { ComponentType, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';

/** The same cast as WebMap.tsx: the WebView class typings do not fit this React's JSX checks. */
const Web = WebView as unknown as ComponentType<any>;
import AuthGate from '@/go/components/AuthGate';
import { api } from '@/go/lib/api';
import { buildGamesHtml } from '@/go/lib/games-html';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';

interface Wallet {
  coins: number;
  todayCoins: number;
  dailyCap: number;
}

interface FinishResult extends Wallet {
  awarded: number;
  limitReached: boolean;
}

function GamesScreen() {
  const { c } = useTheme();
  const loc = useLocale() as any;
  const insets = useSafeAreaInsets();
  const web = useRef<{ injectJavaScript: (js: string) => void } | null>(null);
  const [coins, setCoins] = useState<number | null>(null);
  const lang: string = loc?.locale ?? loc?.lang ?? loc?.language ?? 'ru';
  const html = useMemo(() => buildGamesHtml(lang), [lang]);

  useEffect(() => {
    api
      .get<Wallet>('/games/wallet')
      .then((w) => setCoins(w.coins))
      .catch(() => undefined);
  }, []);

  const onMessage = useCallback(async (e: WebViewMessageEvent) => {
    let msg: { t?: string; game?: string; score?: number } = {};
    try {
      msg = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (msg.t !== 'finish') return;
    let payload = 'null';
    try {
      const res = await api.post<FinishResult>('/games/finish', { game: msg.game, score: msg.score });
      setCoins(res.coins);
      payload = JSON.stringify(res);
    } catch {
      payload = JSON.stringify({ error: true });
    }
    web.current?.injectJavaScript('window.__coinResult(' + payload + ');true;');
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: '#06352a', paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 }}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={{ color: '#fff', fontSize: 22, fontWeight: '700' }}>{'‹'}</Text>
        </Pressable>
        <View style={{ backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 }}>
          <Text style={{ color: '#ffd84a', fontWeight: '800' }}>{'TARVUZ coin: ' + (coins ?? '—')}</Text>
        </View>
      </View>
      <Web
        ref={web}
        originWhitelist={['*']}
        source={{ html }}
        onMessage={onMessage}
        javaScriptEnabled
        bounces={false}
        overScrollMode="never"
        scrollEnabled={false}
        style={{ flex: 1, backgroundColor: '#06352a' }}
      />
      <View style={{ height: insets.bottom, backgroundColor: c.bg }} />
    </View>
  );
}

export default function GamesRoute() {
  return (
    <AuthGate>
      <GamesScreen />
    </AuthGate>
  );
}
