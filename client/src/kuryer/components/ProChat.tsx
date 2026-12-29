import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePolling } from '@/go/lib/use-polling';
import { api, ApiError } from '@/kuryer/api';
import { useL } from '@/l';
import { Icon, RoundBtn } from '@/pro-kit';
import { B5, B6, B7, BG, G, INK, LINE, MUTE, RED } from '@/pro-look';

type Message = { id: string; senderType: 'CLIENT' | 'COURIER'; text: string; createdAt: string };

/** The courier's chat with the client over the whole screen: who it is, a call, and what is written most often in one tap. */
export default function ProChat({ orderId, name, number, phone, onClose }: { orderId: string; name: string; number: string; phone: string | null; onClose: () => void }) {
  const L = useL();
  const insets = useSafeAreaInsets();
  const [list, setList] = useState<Message[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  const poll = useCallback(() => {
    api
      .get<Message[]>(`/orders/${orderId}/messages`)
      .then((x) => setList((prev) => (prev && prev.length === x.length && prev[prev.length - 1]?.id === x[x.length - 1]?.id ? prev : x)))
      .catch(() => undefined);
  }, [orderId]);
  useEffect(poll, [poll]);
  usePolling(poll, 4000);

  const send = async (words: string) => {
    const say = words.trim();
    if (!say || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.post(`/orders/${orderId}/messages`, { text: say });
      setText('');
      setList(await api.get<Message[]>(`/orders/${orderId}/messages`));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : L('Yuborilmadi', 'Не отправлено'));
    } finally {
      setBusy(false);
    }
  };
  const quick = [L('5 daqiqada yetib boraman', 'Буду через 5 минут'), L('Men kirish oldidaman', 'Я у подъезда'), L('Iltimos, telefonni oling', 'Возьмите, пожалуйста, трубку')];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: BG }} behavior="padding">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 12 }}>
        <RoundBtn icon="back" label={L('Orqaga', 'Назад')} onPress={onClose} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: INK, fontFamily: B7, fontSize: 18 }}>{name || L('Mijoz', 'Клиент')}</Text>
          <Text style={{ color: MUTE, fontFamily: B5, fontSize: 13.5 }}>{`${L('Mijoz bilan chat', 'Чат с клиентом')}${number ? ` · ${number}` : ''}`}</Text>
        </View>
        {phone ? <RoundBtn icon="phone" label={L('Qo‘ng‘iroq', 'Позвонить')} color={G} onPress={() => Linking.openURL(`tel:${phone}`).catch(() => undefined)} /> : null}
      </View>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8, gap: 8, flexGrow: 1, justifyContent: 'flex-end' }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })} keyboardShouldPersistTaps="handled">
        {!list ? <ActivityIndicator color={G} /> : null}
        {list && !list.length ? <Text style={{ color: MUTE, fontFamily: B5, fontSize: 15, textAlign: 'center' }}>{L('Hali xabar yo‘q', 'Сообщений пока нет')}</Text> : null}
        {list?.map((m) => {
          const mine = m.senderType === 'COURIER';
          return (
            <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', backgroundColor: mine ? G : '#fff', borderRadius: 20, borderBottomRightRadius: mine ? 6 : 20, borderBottomLeftRadius: mine ? 20 : 6, paddingHorizontal: 14, paddingVertical: 10 }}>
              <Text style={{ color: mine ? '#fff' : INK, fontFamily: B5, fontSize: 16 }}>{m.text}</Text>
              <Text style={{ color: mine ? '#CFE3D6' : MUTE, fontFamily: B5, fontSize: 11.5, alignSelf: 'flex-end', marginTop: 2 }}>{new Date(m.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</Text>
            </View>
          );
        })}
      </ScrollView>
      <View style={{ gap: 10, paddingTop: 10, paddingBottom: Math.max(12, insets.bottom + 6), borderTopWidth: 1, borderTopColor: LINE, backgroundColor: '#fff' }}>
        {error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 14, paddingHorizontal: 16 }}>{error}</Text> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} keyboardShouldPersistTaps="handled">
          {quick.map((q) => (
            <Pressable key={q} onPress={() => void send(q)} accessibilityRole="button" style={({ pressed }) => ({ height: 40, borderRadius: 20, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: BG, opacity: pressed ? 0.7 : 1 })}>
              <Text style={{ color: G, fontFamily: B7, fontSize: 14 }}>{q}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
          <TextInput value={text} onChangeText={setText} onSubmitEditing={() => void send(text)} placeholder={L('Xabar yozing', 'Написать сообщение')} placeholderTextColor="#7E8D85" maxLength={500} style={{ flex: 1, minWidth: 0, height: 50, borderRadius: 25, backgroundColor: BG, paddingHorizontal: 18, color: INK, fontFamily: B5, fontSize: 16 }} />
          <Pressable onPress={() => void send(text)} disabled={busy || !text.trim()} accessibilityRole="button" accessibilityLabel={L('Yuborish', 'Отправить')} style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: text.trim() ? G : '#B9C6BE', alignItems: 'center', justifyContent: 'center' }}>
            {busy ? <ActivityIndicator color="#fff" /> : <Icon name="send" size={23} color="#fff" />}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
