import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { api, ApiError } from '@/kuryer/api';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { usePolling } from '@/go/lib/use-polling';
import { PrimaryButton, Txt } from '@/go/ui/kit';
import { w } from '@/go/ui/theme';

interface ChatMessage {
  id: string;
  senderType: 'CLIENT' | 'COURIER';
  text: string;
  createdAt: string;
}

/** components/OrderChat.tsx — the chat with the courier while the order is on its way. */
export default function OrderChat({ orderId, mySide = 'CLIENT', fill }: { orderId: string; mySide?: 'CLIENT' | 'COURIER'; /** takes the whole screen it is given */ fill?: boolean }) {
  const { t } = useLocale();
  const { c } = useTheme();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<ScrollViewInstance>(null);

  const poll = useCallback(() => {
    api
      .get<ChatMessage[]>(`/orders/${orderId}/messages`)
      .then((list) => setMessages((prev) => (prev.length === list.length && prev[prev.length - 1]?.id === list[list.length - 1]?.id ? prev : list)))
      .catch(() => undefined);
  }, [orderId]);
  useEffect(poll, [poll]);
  usePolling(poll, 5000);

  async function send() {
    if (!text.trim()) return;
    setSending(true);
    setError(null);
    try {
      await api.post(`/orders/${orderId}/messages`, { text });
      setText('');
      setMessages(await api.get<ChatMessage[]>(`/orders/${orderId}/messages`));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('chat.sendError'));
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={{ borderRadius: fill ? 0 : 14, marginTop: fill ? 0 : 14, flex: fill ? 1 : undefined, backgroundColor: c.surface, overflow: 'hidden' }}>
      {!fill && <View style={{ paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: c.border }}>
        <Txt weight={700} style={{ fontSize: 14 }}>💬 {mySide === 'CLIENT' ? t('chat.titleWithCourier') : t('chat.titleWithClient')}</Txt>
      </View>}
      <ScrollView
        ref={listRef}
        style={fill ? { flex: 1 } : { maxHeight: 220 }}
        nestedScrollEnabled
        contentContainerStyle={{ paddingVertical: 10, paddingHorizontal: 14, gap: 6 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
      >
        {messages.length === 0 && <Txt muted style={{ fontSize: 13 }}>{t('chat.empty')}</Txt>}
        {messages.map((m) => {
          const mine = m.senderType === mySide;
          return (
            <View
              key={m.id}
              style={{
                alignSelf: mine ? 'flex-end' : 'flex-start',
                backgroundColor: mine ? c.crust : fill ? c.bg : c.surface,
                borderWidth: mine || fill ? 0 : 1,
                borderColor: c.border,
                borderRadius: fill ? 18 : 12,
                paddingVertical: fill ? 10 : 6,
                paddingHorizontal: fill ? 14 : 10,
                maxWidth: '80%',
              }}
            >
              <Text style={[{ fontSize: fill ? 16 : 13.5, color: mine ? '#fff' : c.ink }, w(500)]}>{m.text}</Text>
              {fill && <Text style={[{ fontSize: 11.5, color: mine ? '#CFE3D6' : c.muted, alignSelf: 'flex-end', marginTop: 2 }, w(500)]}>{new Date(m.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</Text>}
            </View>
          );
        })}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: c.border }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('chat.placeholder')}
          placeholderTextColor={c.muted}
          onSubmitEditing={send}
          style={[{ flex: 1, minHeight: fill ? 50 : undefined, fontSize: fill ? 16 : undefined, paddingHorizontal: fill ? 16 : 8, paddingVertical: 8, borderRadius: fill ? 25 : 10, borderWidth: 1, borderColor: c.border, color: c.ink, backgroundColor: c.bg }, w(500)]}
        />
        <PrimaryButton title={t('chat.send')} onPress={send} disabled={sending || !text.trim()} style={{ width: 'auto', paddingHorizontal: 18, ...(fill ? { borderRadius: 25, height: 50, justifyContent: 'center' as const } : {}) }} />
      </View>
      {error && <Txt style={{ color: '#c62828', fontSize: 12, paddingHorizontal: 14, paddingBottom: 10 }}>{error}</Txt>}
    </View>
  );
}
