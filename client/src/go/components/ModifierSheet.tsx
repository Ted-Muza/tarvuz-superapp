import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import { assetUrl, CatalogProduct } from '@/go/lib/api';
import { foodEmoji } from '@/go/lib/food-emoji';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { Press } from '@/go/ui/kit';
import { Sheet, SheetButton } from '@/go/ui/Sheet';
import { heading, themed, w } from '@/go/ui/theme';
import PhotoViewer from './PhotoViewer';

interface Props {
  product: CatalogProduct | null;
  onCancel: () => void;
  onConfirm: (modifierIds: string[], quantity: number) => void;
}

const useStyles = themed((c) => ({
  image: { height: 130, borderRadius: 16, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  zoom: { position: 'absolute', right: 10, bottom: 10, width: 30, height: 30, borderRadius: 10, backgroundColor: 'rgba(16,20,19,0.6)', alignItems: 'center', justifyContent: 'center' },
  name: { ...heading, fontSize: 21, color: c.ink, lineHeight: 25 },
  desc: { fontSize: 13, color: c.muted, marginTop: 5, ...w(600) },
  label: { fontSize: 12, letterSpacing: 1.2, color: c.muted, ...w(800) },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: c.line },
  optionOn: { backgroundColor: c.accentSoft, borderColor: c.accent },
  box: { width: 22, height: 22, borderRadius: 8, borderWidth: 1.5, borderColor: c.line, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: c.accent, borderColor: c.accent },
  optionName: { flex: 1, fontSize: 14, color: c.ink, ...w(700) },
  delta: { fontSize: 13, color: c.muted, ...w(800) },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 14, backgroundColor: c.soft },
  stepBtn: { fontSize: 20, color: c.accent, ...w(800) },
  qty: { minWidth: 18, textAlign: 'center', fontSize: 16, color: c.ink, ...w(800) },
  cancel: { textAlign: 'center', fontSize: 13, color: c.muted, paddingTop: 4, paddingBottom: 6, ...w(700) },
}));

/** components/ModifierSheet.tsx — the dish sheet: photo, description, options, quantity and "Add · total". */
export default function ModifierSheet({ product, onCancel, onConfirm }: Props) {
  const [shown, setShown] = useState<CatalogProduct | null>(product);
  useEffect(() => {
    if (product) setShown(product);
  }, [product]);
  return (
    <Sheet open={!!product} onClose={onCancel}>
      {shown && <Body key={shown.id} product={shown} onCancel={onCancel} onConfirm={onConfirm} />}
    </Sheet>
  );
}

function Body({ product, onCancel, onConfirm }: { product: CatalogProduct; onCancel: () => void; onConfirm: Props['onConfirm'] }) {
  const s = useStyles();
  const { t } = useLocale();
  const { c } = useTheme();
  const [selected, setSelected] = useState<string[]>(product.modifiers.filter((m) => m.isDefault).map((m) => m.id));
  const [quantity, setQuantity] = useState(1);
  const [done, setDone] = useState(false);
  const [viewing, setViewing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const unitPrice = Number(product.price) + selected.reduce((sum, id) => sum + Number(product.modifiers.find((m) => m.id === id)?.priceDelta ?? 0), 0);
  const total = unitPrice * quantity;

  function toggle(id: string) {
    if (done) return;
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function add() {
    if (done) return;
    setDone(true); // the button turns into a tick, then the sheet goes
    timer.current = setTimeout(() => onConfirm(selected, quantity), 380);
  }

  return (
    <>
      <Pressable style={[s.image, product.imageUrl ? { height: 230 } : null]} disabled={!product.imageUrl} onPress={() => setViewing(true)}>
        {product.imageUrl ? (
          <>
            <Image source={{ uri: assetUrl(product.imageUrl) }} style={{ position: 'absolute', top: -20, left: -20, right: -20, bottom: -20, opacity: 0.55 }} contentFit="cover" blurRadius={22} cachePolicy="memory-disk" />
            <Image source={{ uri: assetUrl(product.imageUrl) }} style={{ width: '100%', height: '100%' }} contentFit="contain" cachePolicy="memory-disk" transition={120} />
            <View style={s.zoom}>
              <Text style={{ color: '#fff', fontSize: 16 }}>⤢</Text>
            </View>
          </>
        ) : (
          <Text style={{ fontSize: 56 }}>{foodEmoji(product.name, product.description)}</Text>
        )}
      </Pressable>
      <View>
        <Text style={s.name}>{product.name}</Text>
        {!!product.description && <Text style={s.desc}>{product.description}</Text>}
      </View>

      {product.modifiers.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={s.label}>{t('modifiers.title').toUpperCase()}</Text>
          {product.modifiers.map((m) => {
            const on = selected.includes(m.id);
            return (
              <Press key={m.id} sink={0.98} style={[s.option, on && s.optionOn]} onPress={() => toggle(m.id)}>
                <View style={[s.box, on && s.boxOn]}>
                  {on && (
                    <Svg viewBox="0 0 20 20" width={13} height={13}>
                      <Path d="M4.5 10.5l3.6 3.6 7.4-8" fill="none" stroke={c.dark ? '#073d2f' : '#fff'} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  )}
                </View>
                <Text style={s.optionName}>{m.name}</Text>
                {Number(m.priceDelta) > 0 && (
                  <Text style={[s.delta, on && { color: c.accent }]}>
                    +{m.priceDelta} {t('common.sum')}
                  </Text>
                )}
              </Press>
            );
          })}
        </View>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={s.stepper}>
          <Pressable hitSlop={10} onPress={() => !done && setQuantity((q) => Math.max(1, q - 1))}>
            <Text style={[s.stepBtn, quantity === 1 && { opacity: 0.3 }]}>−</Text>
          </Pressable>
          <Text style={s.qty}>{quantity}</Text>
          <Pressable hitSlop={10} onPress={() => !done && setQuantity((q) => q + 1)}>
            <Text style={s.stepBtn}>+</Text>
          </Pressable>
        </View>
        <SheetButton
          style={[{ flex: 1 }, done && { backgroundColor: c.accentBright }]}
          onPress={add}
          title={done ? '✓' : `${t('modifiers.add')} · ${total} ${t('common.sum')}`}
          textStyle={done ? { fontSize: 20 } : undefined}
        />
      </View>
      <Pressable onPress={onCancel} hitSlop={6}>
        <Text style={s.cancel}>{t('modifiers.cancel')}</Text>
      </Pressable>
      {viewing && product.imageUrl && <PhotoViewer images={[product.imageUrl]} onClose={() => setViewing(false)} />}
    </>
  );
}
