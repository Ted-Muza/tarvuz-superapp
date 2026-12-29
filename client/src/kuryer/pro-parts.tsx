import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '@/go/lib/i18n';
import { usePolling } from '@/go/lib/use-polling';
import { RoundBtn } from '@/pro-kit';
import { AMBER, AMBER_BG, AMBER_INK, AMBER_LINE, B5, B6, B7, BG, Box, Btn, G, H, INK, LINE, MUTE, RED, Small, SOFT } from '@/pro-look';
import { getNavApp, getNavAuto, installedNavApps, NAV_APPS, NavApp, setNavApp, setNavAuto } from '@/taxi-meter/extnav';
import { api, ApiError } from './api';
import { goBack } from './parts';
import { CourierOrder, money, Pay } from './steps';

/** The words of a screen in the courier's language: L('uz', 'ru'). */
export type Say = (uz: string, ru: string) => string;

/** The top line of a courier screen: back, the title, and whatever sits on the right (the "on the line" pill). */
export function Top({ title, onBack, right, green }: { title: string; onBack?: () => void; right?: ReactNode; green?: boolean }) {
  const insets = useSafeAreaInsets();
  const ink = green ? '#fff' : INK;
  const ru = useLocale().locale === 'ru';
  return (
    <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: green ? G : BG }}>
      <RoundBtn icon="back" label={ru ? 'Назад' : 'Orqaga'} onPress={onBack ?? goBack} />
      <Text numberOfLines={1} style={{ flex: 1, color: ink, fontFamily: H, fontSize: 21 }}>{title}</Text>
      {right}
    </View>
  );
}

/** A courier screen that is read rather than worked on (deliveries, earnings, history, profile): the top line and a scrolling page. */
export function Page({ title, right, children, refreshControl }: { title: string; right?: ReactNode; children: ReactNode; refreshControl?: React.ReactElement<any> }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <Top title={title} right={right} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 40 + insets.bottom }} refreshControl={refreshControl} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}

/** What is in the bag: "2 × Plov", its options, and what the client asked for in red. */
export function Items({ items, limit }: { items: NonNullable<CourierOrder['items']>; limit?: number }) {
  const shown = limit && items.length > limit ? items.slice(0, limit) : items;
  const hidden = items.length - shown.length;
  return (
    <View style={{ gap: 6 }}>
      {shown.map((item, i) => {
        const options = (item.modifiers ?? []).map((m) => m.modifier?.name).filter(Boolean);
        return (
          <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
            <Text style={{ color: G, fontFamily: B7, fontSize: 16, minWidth: 30 }}>{item.quantity} ×</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: INK, fontFamily: B6, fontSize: 16 }}>{item.product.name}</Text>
              {options.length > 0 && <Small>{`+ ${options.join(', ')}`}</Small>}
              {item.comment ? <Text style={{ color: RED, fontFamily: B6, fontSize: 13 }}>{item.comment}</Text> : null}
            </View>
          </View>
        );
      })}
      {hidden > 0 && <Small>{`+ ${hidden}`}</Small>}
    </View>
  );
}

/**
 * What the courier takes from the client at the door, said so that it cannot be misread: cash is amber with the sum in
 * large figures (and the change to give back), a paid order is green and says to take nothing.
 */
export function PayBox({ pay, unit, L, short }: { pay: Pay; unit: string; L: Say; /** on the way: the sum alone, the note and the change are for the door */ short?: boolean }) {
  if (pay.kind === 'meter') return null; // a courier call: its own meter is on the screen
  if (pay.kind === 'cash')
    return (
      <View style={{ backgroundColor: AMBER_BG, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, gap: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Text style={{ flex: 1, color: AMBER_INK, fontFamily: B6, fontSize: 14 }}>{L('Mijozdan naqd oling', 'Получить наличными')}</Text>
          <Text style={{ color: AMBER_INK, fontFamily: B7, fontSize: 22 }}>{`${money(pay.amount)} ${unit}`}</Text>
        </View>
        {!short && pay.given != null && (
          <Text style={{ color: AMBER_INK, fontFamily: B7, fontSize: 15 }}>
            {pay.change != null ? `${L('Mijoz beradi', 'Клиент даст')} ${money(pay.given)} · ${L('qaytim', 'сдача')} ${money(pay.change)}` : `${L('Mijoz beradi', 'Клиент даст')} ${money(pay.given)}`}
          </Text>
        )}
      </View>
    );
  if (pay.kind === 'paid')
    return (
      <View style={{ backgroundColor: SOFT, borderRadius: 16, padding: 16, borderWidth: 2, borderColor: G, gap: 2 }}>
        <Text style={{ color: G, fontFamily: H, fontSize: 20 }}>{L('To‘langan', 'Оплачено')}</Text>
        <Small color={INK}>{L('Mijozdan pul olinmaydi', 'С клиента ничего не берите')}</Small>
      </View>
    );
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 16, borderWidth: 2, borderColor: G, gap: 2 }}>
      <Text style={{ color: G, fontFamily: H, fontSize: 18 }}>
        {pay.method === 'card' ? L('Karta orqali to‘lov', 'Оплата картой') : pay.method === 'online' ? L('Onlayn to‘lov', 'Оплата онлайн') : L('Naqd pulsiz to‘lov', 'Безналичная оплата')}
      </Text>
      <Small color={INK}>{L('Mijozdan naqd pul olinmaydi. To‘lov bo‘yicha savol bo‘lsa — dispetcherga.', 'Наличные с клиента не берите. Вопросы по оплате — диспетчеру.')}</Small>
    </View>
  );
}

interface MeterReading {
  live: boolean;
  staffCall?: boolean;
  distanceKm?: number | null;
  fee: number;
  kmOutside: number | null;
  courierPay: number | null;
}

/**
 * A restaurant's call for a courier is priced by the road, like a taxi: the meter runs from the restaurant, and the sum on
 * it is what the receiver pays at the door. The server counts it from the courier's track; the phone asks every 3 seconds.
 */
export function Meter({ orderId, unit, L, details }: { orderId: string; unit: string; L: Say; /** what the sum is made of, for the opened sheet */ details?: boolean }) {
  const [meter, setMeter] = useState<MeterReading | null>(null);
  const ask = useCallback(() => {
    api.get<MeterReading>(`/orders/${orderId}/meter`).then(setMeter).catch(() => undefined);
  }, [orderId]);
  useEffect(ask, [ask]);
  usePolling(ask, 3000);
  if (!meter) return null;
  const km = (n: number) => String(n).replace('.', ',');
  const road =
    meter.staffCall || meter.distanceKm != null
      ? `${L('Yo‘l', 'Дорога')} ${km(meter.distanceKm ?? 0)} ${L('km', 'км')}${meter.kmOutside != null && meter.kmOutside > 0 ? ` · ${L('shahar tashqarisida', 'за городом')} ${km(meter.kmOutside)} ${L('km', 'км')}` : ''}`
      : meter.kmOutside != null && meter.kmOutside > 0
        ? `${L('Shahar tashqarisida', 'За городом')} ${km(meter.kmOutside)} ${L('km', 'км')}`
        : L('Siz hozircha shahardasiz — narx qat’iy', 'Вы пока в городе — цена фиксированная');
  if (details)
    return (
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}><Small>{L('Qabul qiluvchidan oling', 'Получить с получателя')}</Small><Text style={{ color: INK, fontFamily: B7, fontSize: 15 }}>{`${money(meter.fee)} ${unit}`}</Text></View>
        {meter.courierPay != null && <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}><Small>{L('Sizga', 'Вам')}</Small><Text style={{ color: G, fontFamily: B7, fontSize: 15 }}>{`${money(meter.courierPay)} ${unit}`}</Text></View>}
        <Small>{road}</Small>
      </View>
    );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: AMBER_BG, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 }}>
      <Text style={{ flex: 1, color: AMBER_INK, fontFamily: B6, fontSize: 14 }}>{L('Qabul qiluvchidan oling', 'Получить с получателя')}</Text>
      <Text style={{ color: AMBER_INK, fontFamily: B7, fontSize: 22 }}>{`${money(meter.fee)} ${unit}`}</Text>
    </View>
  );
}

const REASONS: [string, string][] = [
  ['Transportda muammo', 'Проблема с транспортом'],
  ['Sog‘liq', 'Здоровье'],
  ['Boshqa', 'Другое'],
];

/**
 * "I cannot deliver it": the courier tells the dispatcher why. Before the order is picked up the server gives it to
 * another courier (when the office allows it); with the bag in hand the dispatcher is alerted and the order stays with the
 * courier until someone comes for it.
 */
export function Cant({ orderId, carrying, onReleased, onClose, L }: { orderId: string; carrying: boolean; onReleased: () => void; onClose: () => void; L: Say }) {
  const [reason, setReason] = useState(0);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reported, setReported] = useState(false);

  async function send() {
    const why = `${L(...REASONS[reason])}${note.trim() ? `: ${note.trim()}` : ''}`;
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{ released: boolean }>(`/couriers/me/deliveries/${orderId}/release`, { reason: why });
      if (res.released) onReleased();
      else setReported(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : L('Yuborib bo‘lmadi', 'Не удалось отправить'));
    } finally {
      setBusy(false);
    }
  }

  if (reported)
    return (
      <Box style={{ gap: 8, borderWidth: 2, borderColor: G }}>
        <Text style={{ color: INK, fontFamily: B7, fontSize: 15 }}>{L('Dispetcher xabarni oldi. Aloqada bo‘ling.', 'Диспетчер получил сообщение. Оставайтесь на связи.')}</Text>
        <Btn title={L('Tushunarli', 'Понятно')} bg="transparent" fg={G} onPress={onClose} />
      </Box>
    );
  return (
    <Box style={{ gap: 10, borderWidth: 2, borderColor: RED }}>
      <Text style={{ color: INK, fontFamily: B7, fontSize: 16 }}>{L('Yetkaza olmayman', 'Не могу доставить')}</Text>
      <Small>
        {carrying
          ? L('Buyurtma sizda: dispetcher uni olib ketish uchun boshqa kuryer yuboradi. Aloqada bo‘ling.', 'Заказ у вас: диспетчер пришлёт другого курьера, чтобы забрать его. Оставайтесь на связи.')
          : L('Dispetcher xabar oladi va buyurtmani boshqa kuryerga beradi. U almashtirmaguncha buyurtma sizda qoladi.', 'Диспетчер получит сообщение и передаст заказ другому курьеру. Пока он не сменит курьера, заказ остаётся у вас.')}
      </Small>
      {REASONS.map((r, i) => (
        <Pressable key={i} onPress={() => setReason(i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
          <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: reason === i ? G : '#C9D3CD', alignItems: 'center', justifyContent: 'center' }}>
            {reason === i ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: G }} /> : null}
          </View>
          <Text style={{ color: INK, fontFamily: B6, fontSize: 15 }}>{L(...r)}</Text>
        </Pressable>
      ))}
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder={L('Qisqacha nima bo‘ldi (ixtiyoriy)', 'Коротко, что случилось (необязательно)')}
        placeholderTextColor={MUTE}
        maxLength={150}
        style={{ minHeight: 48, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: '#C9D3CD', color: INK, fontFamily: B5, fontSize: 15, backgroundColor: '#fff' }}
      />
      {error ? <Text style={{ color: RED, fontFamily: B6, fontSize: 14 }}>{error}</Text> : null}
      <Btn title={L('Dispetcherga yuborish', 'Отправить диспетчеру')} bg="#fff" fg={RED} border={RED} busy={busy} onPress={send} />
      <Btn title={L('Orqaga', 'Назад')} bg="transparent" fg={MUTE} onPress={onClose} />
    </Box>
  );
}

/** The navigator the executor chose (the same choice the taxi section keeps: one phone, one navigator). */
export function useNavChoice() {
  const [app, setApp] = useState<NavApp>('tarvuz');
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    getNavApp().then(setApp).catch(() => undefined);
    getNavAuto().then(setAuto).catch(() => undefined);
  }, []);
  return {
    app,
    auto,
    choose: (a: NavApp) => {
      setApp(a);
      setNavApp(a).catch(() => undefined);
    },
    setAuto: (on: boolean) => {
      setAuto(on);
      setNavAuto(on).catch(() => undefined);
    },
  };
}

/** Which navigator the "Navigator" button opens, and whether it opens by itself at every leg of the order. */
export function NavChoice({ nav, ru, L, autoText }: { nav: ReturnType<typeof useNavChoice>; ru: boolean; L: Say; autoText: string }) {
  const [open, setOpen] = useState(false);
  const [have, setHave] = useState<NavApp[] | null>(null);
  const current = NAV_APPS.find((x) => x.id === nav.app)!;
  return (
    <Box style={{ gap: 10 }}>
      <Pressable
        onPress={() => {
          if (!open) installedNavApps().then(setHave).catch(() => undefined);
          setOpen((v) => !v);
        }}
        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
      >
        <View style={{ flex: 1 }}>
          <Small>{L('Navigator', 'Навигатор')}</Small>
          <Text style={{ color: INK, fontFamily: B7, fontSize: 16 }}>{ru ? current.ru : current.uz}</Text>
        </View>
        <Text style={{ color: G, fontFamily: B7, fontSize: 14 }}>{open ? L('Tayyor', 'Готово') : L('O‘zgartirish', 'Изменить')}</Text>
      </Pressable>
      {open &&
        NAV_APPS.map((a) => {
          const missing = have != null && a.id !== 'tarvuz' && a.id !== 'ask' && !have.includes(a.id);
          return (
            <Pressable key={a.id} onPress={() => nav.choose(a.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: LINE, paddingTop: 10 }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: nav.app === a.id ? G : '#C9D3CD', alignItems: 'center', justifyContent: 'center' }}>
                {nav.app === a.id ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: G }} /> : null}
              </View>
              <Text style={{ flex: 1, color: missing ? MUTE : INK, fontFamily: B6, fontSize: 15 }}>{ru ? a.ru : a.uz}</Text>
              {missing ? <Small>{L('o‘rnatilmagan', 'не установлен')}</Small> : null}
            </Pressable>
          );
        })}
      {open && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: LINE, paddingTop: 10 }}>
          <Text style={{ flex: 1, color: INK, fontFamily: B6, fontSize: 14 }}>{autoText}</Text>
          <Switch value={nav.auto} onValueChange={nav.setAuto} trackColor={{ true: G, false: '#C9D3CD' }} thumbColor="#fff" />
        </View>
      )}
      {(nav.app === 'yandexnavi' || nav.app === 'yandexmaps') && (
        <Small>
          {L(
            'Yandex boshqa ilovalardan kuniga 5 martagacha ochiladi (xizmatning Yandex kaliti bo‘lmaguncha), keyin yo‘nalish brauzerda ochiladi.',
            'Яндекс открывается из других программ до 5 раз в сутки, пока у службы нет своего ключа Яндекса; потом маршрут откроется в браузере.',
          )}
        </Small>
      )}
    </Box>
  );
}

/** A row of the same amber the taxi section uses for a stop: something the courier must not miss (the client's note). */
export function Notice({ title, text }: { title: string; text: string }) {
  return (
    <View style={{ backgroundColor: AMBER_BG, borderRadius: 14, padding: 12, borderLeftWidth: 5, borderLeftColor: AMBER }}>
      <Small color={AMBER_INK}>{title}</Small>
      <Text style={{ color: AMBER_INK, fontFamily: B7, fontSize: 16 }}>{text}</Text>
    </View>
  );
}
