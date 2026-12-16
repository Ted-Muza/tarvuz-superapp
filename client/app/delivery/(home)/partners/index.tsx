import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ModifierSheet from '@/go/components/ModifierSheet';
import PartnerCard from '@/go/components/PartnerCard';
import ProductCard from '@/go/components/ProductCard';
import { api, ApiError, Partner, SearchProductResult, SearchResult, searchProductToCatalog } from '@/go/lib/api';
import { useCart } from '@/go/lib/cart-context';
import { useCity } from '@/go/lib/city';
import { useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { H, PrimaryButton, SecondaryButton, Txt } from '@/go/ui/kit';
import { BackButton, SearchField } from '@/go/ui/parts';
import { Sheet } from '@/go/ui/Sheet';
import { heading, w } from '@/go/ui/theme';

interface PendingAdd {
  product: SearchProductResult;
  modifierIds: string[];
  quantity: number;
}

type Row = { kind: 'title'; text: string } | { kind: 'partner'; partner: Partner; compact?: boolean } | { kind: 'product'; product: SearchProductResult };

/** app/partners/page.tsx — every restaurant, and the search over restaurants and dishes. */
export default function PartnersScreen() {
  const { t } = useLocale();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const { cityId, canList } = useCity();
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [sheetProduct, setSheetProduct] = useState<SearchProductResult | null>(null);
  const [pendingReplace, setPendingReplace] = useState<PendingAdd | null>(null);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!canList) return;
    api
      .get<Partner[]>(cityId ? `/partners?cityId=${encodeURIComponent(cityId)}` : '/delivery/partners')
      .then(setPartners)
      .catch((e) => setError(e instanceof ApiError ? e.message : t('partners.loadError')));
  }, [t, canList, cityId]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setSearchResult(null);
      return;
    }
    setSearching(true);
    const timer = setTimeout(() => {
      api
        .get<SearchResult>(`/partners/search?q=${encodeURIComponent(query)}${cityId ? `&cityId=${encodeURIComponent(cityId)}` : ''}`)
        .then(setSearchResult)
        .catch(() => setSearchResult({ partners: [], products: [] }))
        .finally(() => setSearching(false));
    }, 350);
    return () => clearTimeout(timer);
  }, [query, cityId]);

  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(false), 2200);
    return () => clearTimeout(timer);
  }, [added]);

  const commit = useCallback(
    ({ product, modifierIds, quantity }: PendingAdd) => {
      cart.addItem(
        product.partnerId,
        product.branchId,
        searchProductToCatalog(product),
        modifierIds,
        product.branchMinOrderAmount != null ? Number(product.branchMinOrderAmount) : null,
        quantity,
      );
      setSheetProduct(null);
      setPendingReplace(null);
      setAdded(true);
    },
    [cart],
  );
  const tryAdd = useCallback(
    (request: PendingAdd) => {
      if (cart.lines.length > 0 && cart.branchId && cart.branchId !== request.product.branchId) {
        setSheetProduct(null);
        setPendingReplace(request);
        return;
      }
      commit(request);
    },
    [cart.lines.length, cart.branchId, commit],
  );
  const tryAddRef = useRef(tryAdd);
  tryAddRef.current = tryAdd;

  const isSearchMode = query.trim().length >= 2;
  const rows: Row[] = [];
  if (isSearchMode && searchResult) {
    if (searchResult.partners.length) {
      rows.push({ kind: 'title', text: t('search.restaurants') });
      searchResult.partners.forEach((p) => rows.push({ kind: 'partner', partner: p, compact: true }));
    }
    if (searchResult.products.length) {
      rows.push({ kind: 'title', text: t('search.dishes') });
      searchResult.products.forEach((p) => rows.push({ kind: 'product', product: p }));
    }
  } else if (!isSearchMode && partners) {
    partners.filter((p) => p.status === 'ACTIVE').forEach((p) => rows.push({ kind: 'partner', partner: p }));
  }

  const renderItem = ({ item }: { item: Row }) => {
    if (item.kind === 'title') return <Text style={[heading, { fontSize: 16, color: c.ink, marginTop: 6, marginBottom: 12 }]}>{item.text}</Text>;
    if (item.kind === 'partner') return <PartnerCard partner={item.partner} compact={item.compact} style={{ marginBottom: item.compact ? 10 : 14 }} />;
    const product = item.product;
    return (
      <View style={{ marginBottom: 10 }}>
        <ProductCard
          name={product.name}
          description={product.description}
          imageUrl={product.imageUrl}
          price={product.price}
          oldPrice={product.oldPrice}
          available={(product.availability ?? 'AVAILABLE') === 'AVAILABLE'}
          subtitle={
            <Text
              onPress={() => router.push({ pathname: '/delivery/branches/[id]', params: { id: product.branchId } })}
              style={[{ fontSize: 12, color: c.muted }, w(700)]}
            >
              {product.partnerName} →
            </Text>
          }
          onOpen={() => setSheetProduct(product)}
          onAdd={() => {
            if ((product.modifiers ?? []).length > 0) setSheetProduct(product);
            else tryAddRef.current({ product, modifierIds: [], quantity: 1 });
          }}
        />
      </View>
    );
  };

  let empty: string | null = null;
  if (error) empty = error;
  else if (!partners) empty = t('auth.loading');
  else if (isSearchMode && !searchResult) empty = searching ? t('auth.loading') : null;
  else if (isSearchMode && searchResult && rows.length === 0) empty = t('search.noResults');
  else if (!isSearchMode && rows.length === 0) empty = t('partners.empty');

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        data={rows}
        keyExtractor={(r, i) => (r.kind === 'title' ? `t${i}` : r.kind === 'partner' ? `p${r.partner.id}${r.compact ? 'c' : ''}` : `d${r.product.id}${r.product.branchId}`)}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: 110 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={6}
        windowSize={7}
        ListHeaderComponent={
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <BackButton />
              <H style={{ fontSize: 22 }}>{t('partners.title')}</H>
            </View>
            <SearchField value={query} onChange={setQuery} placeholder={t('search.placeholder')} style={{ marginBottom: 14 }} />
          </View>
        }
        ListEmptyComponent={empty ? <Txt muted style={{ fontSize: 13 }}>{empty}</Txt> : undefined}
      />

      <ModifierSheet
        product={sheetProduct ? searchProductToCatalog(sheetProduct) : null}
        onCancel={() => setSheetProduct(null)}
        onConfirm={(modifierIds, quantity) => sheetProduct && tryAdd({ product: sheetProduct, modifierIds, quantity })}
      />

      <Sheet open={!!pendingReplace} onClose={() => setPendingReplace(null)}>
        <H style={{ fontSize: 19 }}>{t('search.replaceTitle')}</H>
        <Txt weight={600} muted style={{ fontSize: 14 }}>{t('search.replaceText')}</Txt>
        <PrimaryButton title={t('search.replaceYes')} onPress={() => pendingReplace && commit(pendingReplace)} />
        <SecondaryButton title={t('search.replaceNo')} onPress={() => setPendingReplace(null)} />
      </Sheet>

      {added && (
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 24, alignSelf: 'center', backgroundColor: c.ink, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 999 }}>
          <Text style={[{ color: c.dark ? c.bg : '#fff', fontSize: 13 }, w(700)]}>{t('search.added')}</Text>
        </View>
      )}
    </View>
  );
}
