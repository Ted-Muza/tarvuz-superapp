import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, Pressable, ScrollView, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LoyaltyProgressBanner from '@/go/components/LoyaltyProgressBanner';
import ModifierSheet from '@/go/components/ModifierSheet';
import { ComingSoonNotice } from '@/go/components/ComingSoon';
import PhotoViewer from '@/go/components/PhotoViewer';
import ProductCard from '@/go/components/ProductCard';
import { GiftIcon, isNewYearSeason, TruckIcon } from '@/go/components/PromoBanners';
import { api, ApiError, Branch, CatalogCategory, CatalogProduct, CatalogProductsPage, Partner, thumbUrl } from '@/go/lib/api';
import { branchState, opensText } from '@/go/lib/branch-hours';
import { useCartActions } from '@/go/lib/cart-context';
import { partnerTypeKey, useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { ClockIcon } from '@/go/ui/icons';
import { H, SecondaryButton, Txt } from '@/go/ui/kit';
import { BackButton, CategoryPill, SearchField } from '@/go/ui/parts';
import { SoftCard } from '@/go/ui/Sheet';
import { useLightStatusBar } from '@/go/ui/statusbar';
import { heading, themed, w } from '@/go/ui/theme';

/**
 * Dishes per category on the first load (the rest: "show more"). It was 40: a big store (SQB market, 21 categories) came as
 * 735 dishes in one 218 KB answer, all drawn at once — the menu froze while opening.
 */
const PAGE_SIZE = 12;
const MORE_SIZE = 80;
const SEARCH_LIMIT = 100;
const COVER_H = 186;
const GALLERY_W = 280;
const GALLERY_H = 130;

const useStyles = themed((c) => ({
  cover: { height: COVER_H, backgroundColor: c.okBg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  coverText: { fontSize: 12, color: c.muted, letterSpacing: 1.2, ...w(800) },
  pill: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 10, backgroundColor: c.soft },
  pillText: { fontSize: 12, color: c.ink, ...w(800) },
  pillOk: { backgroundColor: c.okBg },
  h3: { ...heading, fontSize: 16, color: c.ink, marginTop: 18, marginBottom: 16 },
  gallery: { width: GALLERY_W, height: GALLERY_H, borderRadius: 14 },
}));

type Section = { key: string; title: string; data: CatalogProduct[]; category?: CatalogCategory; remaining: number };
/** The menu as one flat list for FlashList: a category title, its dishes, its "show more" button. */
type Row =
  | { kind: 'head'; key: string; title: string }
  | { kind: 'dish'; key: string; product: CatalogProduct }
  | { kind: 'more'; key: string; section: Section };
const rowKey = (r: Row) => r.key;
const rowType = (r: Row) => r.kind;

/** app/branches/[id] + components/BranchCatalog.tsx — a restaurant's menu. */
export default function BranchScreen() {
  const { id: branchId } = useLocalSearchParams<{ id: string }>();
  const s = useStyles();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  // only the cart's buttons: adding a dish must not redraw the whole menu (useCart() would, on every change of the cart)
  const { addItem } = useCartActions();
  const { t, locale } = useLocale();
  const [categories, setCategories] = useState<CatalogCategory[] | null>(null);
  const [branch, setBranch] = useState<Branch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [freeDelivery, setFreeDelivery] = useState(false); // the restaurant's free-delivery promo
  const [viewerAt, setViewerAt] = useState<number | null>(null);
  const [modifierProduct, setModifierProduct] = useState<CatalogProduct | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [menuQuery, setMenuQuery] = useState('');
  const [searchResult, setSearchResult] = useState<CatalogProductsPage | null>(null);
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState<string | null>(null);
  const comingSoon = !!branch?.partner?.comingSoon;
  useLightStatusBar();

  useEffect(() => {
    api
      .get<CatalogCategory[]>(`/partners/branches/${branchId}/catalog?limit=${PAGE_SIZE}`)
      .then(setCategories)
      .catch((e) => setError(e instanceof ApiError ? e.message : t('catalog.loadError')));
    api.get<Branch>(`/partners/branches/${branchId}/info`).then(setBranch).catch(() => undefined);
  }, [branchId, t]);

  const partnerId = branch?.partner?.id;
  useEffect(() => {
    if (!partnerId) return;
    api
      .get<Partner>(`/partners/${partnerId}`)
      .then((p) => {
        setPhotos([p.coverUrl, ...(p.galleryUrls ?? [])].filter((u): u is string => !!u));
        setFreeDelivery(!!p.freeDelivery);
      })
      .catch(() => setPhotos([]));
  }, [partnerId]);

  const needle = menuQuery.trim();
  useEffect(() => {
    if (!needle) {
      setSearchResult(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    let cancelled = false;
    const timer = setTimeout(() => {
      api
        .get<CatalogProductsPage>(`/partners/branches/${branchId}/catalog/products?q=${encodeURIComponent(needle)}&limit=${SEARCH_LIMIT}`)
        .then((r) => !cancelled && setSearchResult(r))
        .catch(() => !cancelled && setSearchResult({ items: [], total: 0 }))
        .finally(() => !cancelled && setSearching(false));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [needle, branchId]);

  // the add / open handlers never change identity, so a product row re-renders only when its own product changes
  const branchRef = useRef(branch);
  branchRef.current = branch;
  const addToCart = useCallback(
    (product: CatalogProduct, modifierIds: string[], quantity = 1) => {
      const b = branchRef.current;
      addItem(product.partnerId, branchId, product, modifierIds, b?.minOrderAmount != null ? Number(b.minOrderAmount) : null, quantity);
      setModifierProduct(null);
    },
    [addItem, branchId],
  );
  const addRef = useRef(addToCart);
  addRef.current = addToCart;

  const loadMore = useCallback(
    async (category: CatalogCategory) => {
      setLoadingMore(category.id);
      try {
        const page = await api.get<CatalogProductsPage>(
          `/partners/branches/${branchId}/catalog/products?categoryId=${encodeURIComponent(category.id)}&offset=${category.products.length}&limit=${MORE_SIZE}`,
        );
        setCategories((prev) =>
          (prev ?? []).map((cat) => {
            if (cat.id !== category.id) return cat;
            const known = new Set(cat.products.map((p) => p.id));
            return { ...cat, products: [...cat.products, ...page.items.filter((p) => !known.has(p.id))] };
          }),
        );
      } catch (e) {
        setError(e instanceof ApiError ? e.message : t('catalog.loadError'));
      } finally {
        setLoadingMore(null);
      }
    },
    [branchId, t],
  );

  const categoryName = useCallback((cat: CatalogCategory) => (cat.id === '__other' ? t('catalog.other') : cat.name), [t]);

  const sections: Section[] = useMemo(() => {
    if (!categories || comingSoon) return [];
    if (needle) {
      if (!searchResult || searchResult.items.length === 0) return [];
      return [{ key: '__search', title: `${t('catalog.searchFound')}: ${searchResult.total}`, data: searchResult.items, remaining: 0 }];
    }
    const visible = activeCategory ? categories.filter((cat) => cat.id === activeCategory) : categories;
    return visible.map((cat) => ({
      key: cat.id,
      title: categoryName(cat),
      data: cat.products,
      category: cat,
      remaining: (cat.productCount ?? cat.products.length) - cat.products.length,
    }));
  }, [categories, comingSoon, needle, searchResult, activeCategory, categoryName, t]);

  const rows: Row[] = useMemo(() => {
    const out: Row[] = [];
    for (const section of sections) {
      out.push({ kind: 'head', key: `h:${section.key}`, title: section.title });
      for (const product of section.data) out.push({ kind: 'dish', key: `${section.key}:${product.id}`, product });
      if (section.category && section.remaining > 0) out.push({ kind: 'more', key: `m:${section.key}`, section });
    }
    return out;
  }, [sections]);

  const renderDish = useCallback(
    (item: CatalogProduct) => (
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <ProductCard
          name={item.name}
          description={item.description}
          imageUrl={item.imageUrl}
          price={item.price}
          oldPrice={item.oldPrice}
          available={item.availability === 'AVAILABLE'}
          onOpen={() => setModifierProduct(item)}
          onAdd={() => {
            if (item.modifiers.length > 0) setModifierProduct(item);
            else addRef.current(item, []);
          }}
        />
      </View>
    ),
    [],
  );

  const renderRow = useCallback(
    ({ item }: { item: Row }) => {
      if (item.kind === 'dish') return renderDish(item.product);
      if (item.kind === 'head') return <Text style={[s.h3, { paddingHorizontal: 16 }]}>{item.title}</Text>;
      const { section } = item;
      return (
        <View style={{ paddingHorizontal: 16, paddingBottom: 4 }}>
          <SecondaryButton
            style={{ width: '100%' }}
            disabled={loadingMore === section.key}
            onPress={() => loadMore(section.category!)}
            title={loadingMore === section.key ? t('auth.loading') : `${t('catalog.showMore')} (${section.remaining})`}
          />
        </View>
      );
    },
    [renderDish, s, loadingMore, loadMore, t],
  );

  if (error) {
    return (
      <View style={{ flex: 1, padding: 16, paddingTop: insets.top + 16, backgroundColor: c.bg }}>
        <BackButton style={{ marginBottom: 16 }} />
        <Txt>{error}</Txt>
      </View>
    );
  }

  const open = branch ? branchState(branch).open : true;
  const opens = branch ? opensText(branch.nextOpenAt, locale) : '';

  // the biggest discount on the menu (a dish with an old price above its price), for the tag and the promo strip
  const promoPercent = (categories ?? []).reduce(
    (best, cat) =>
      Math.max(
        best,
        ...(cat.products ?? []).map((p) =>
          p.oldPrice != null && Number(p.oldPrice) > Number(p.price) ? Math.round((1 - Number(p.price) / Number(p.oldPrice)) * 100) : 0,
        ),
      ),
    0,
  );

  const header = (
    <View>
      <Pressable style={s.cover} disabled={!photos[0]} onPress={() => setViewerAt(0)}>
        {photos[0] ? (
          <Image
            source={{ uri: thumbUrl(photos[0], Dimensions.get('window').width, COVER_H) }}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
          />
        ) : (
          <Text style={s.coverText}>{t('catalog.photoPlaceholder')}</Text>
        )}
        <BackButton dark style={{ position: 'absolute', top: insets.top + 14, left: 16, width: 36, height: 36, borderRadius: 12 }} />
      </Pressable>
      {!!promoPercent && !comingSoon && (
        // the red discount tag on the cover's bottom edge (as in the design)
        <View pointerEvents="none" style={{ height: 0, zIndex: 3 }}>
          <View
            style={{ position: 'absolute', right: 14, top: -34, backgroundColor: '#e0182d', borderWidth: 3, borderColor: '#fff', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center', transform: [{ rotate: '4deg' }], elevation: 6 }}
          >
            <Text style={{ color: '#fff', fontFamily: 'Unbounded_800ExtraBold', fontSize: 20, lineHeight: 24 }}>−{promoPercent}%</Text>
            <Text style={{ color: '#fff', fontSize: 9, letterSpacing: 0.5, fontWeight: '800' }}>{locale === 'ru' ? 'СКИДКА ДО' : 'GACHA'}</Text>
          </View>
        </View>
      )}

      <View style={{ paddingHorizontal: 16, paddingTop: 18 }}>
        {photos.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 12 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
            {photos.slice(1).map((src, i) => (
              <Pressable key={src} onPress={() => setViewerAt(i + 1)}>
                <Image source={{ uri: thumbUrl(src, GALLERY_W, GALLERY_H) }} style={s.gallery} contentFit="cover" cachePolicy="memory-disk" />
              </Pressable>
            ))}
          </ScrollView>
        )}
        <H style={{ fontSize: 24, letterSpacing: -0.24 }}>{branch?.partner?.name ?? t('catalog.title')}</H>
        <Txt weight={600} muted style={{ fontSize: 13, marginTop: 5 }}>
          {branch?.partner ? t(partnerTypeKey(branch.partner.type)) : ''}
          {branch?.district ? ` · ${branch.district}` : ''}
        </Txt>

        {!comingSoon && (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            {branch?.avgRating != null && (
              <View style={s.pill}>
                <Text style={s.pillText}>
                  ★ {branch.avgRating} · {branch.ratingCount}
                </Text>
              </View>
            )}
            {branch && (
              <View style={s.pill}>
                <Text style={s.pillText}>
                  {branch.preparationTimeMin}–{(branch.preparationTimeMin ?? 0) + 15} {t('home.minutes')}
                </Text>
              </View>
            )}
            {branch && (
              <View style={[s.pill, open && s.pillOk]}>
                <Text style={[s.pillText, open && { color: c.accent }]}>{open ? t('catalog.openNow') : t('catalog.closedNow')}</Text>
              </View>
            )}
            {freeDelivery && (
              <View style={[s.pill, { backgroundColor: '#e0182d', flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
                <TruckIcon />
                <Text style={[s.pillText, { color: '#fff' }]}>{t('home.freeDelivery')}</Text>
              </View>
            )}
          </View>
        )}

        {!!promoPercent && !comingSoon && (
          <View style={{ marginTop: 12, borderRadius: 14, backgroundColor: '#fff1f2', borderWidth: 1, borderColor: '#fbc9cf', paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#c8102e', alignItems: 'center', justifyContent: 'center' }}>
              <GiftIcon size={16} color="#f5c443" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 13, color: '#a50f1f', fontWeight: '800' }}>
                {locale === 'ru'
                  ? `${isNewYearSeason() ? 'Новогодняя акция' : 'Акция'}: блюда дешевле до ${promoPercent}%`
                  : `${isNewYearSeason() ? 'Yangi yil aksiyasi' : 'Aksiya'}: taomlar ${promoPercent}% gacha arzon`}
              </Text>
              <Text style={{ fontSize: 12, color: '#6b4a4e', fontWeight: '600' }}>
                {locale === 'ru' ? 'Дешевле, чем в кафе — только в приложении Tarvuz' : 'Kafedagidan arzonroq — faqat Tarvuz ilovasida'}
              </Text>
            </View>
          </View>
        )}

        {branch && !comingSoon && !open && (
          <SoftCard style={{ backgroundColor: c.warnBg, marginTop: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <ClockIcon size={16} color={c.warnInk} />
              <Txt weight={800} style={{ color: c.warnInk, flexShrink: 1 }}>
                {opens ? t('catalog.closedOpens').replace('{when}', opens) : t('catalog.closedNoTime')}
              </Txt>
            </View>
            {!!branch.nextOpenAt && <Txt weight={600} style={{ fontSize: 12, color: c.warnInk }}>{t('catalog.closedLaterHint')}</Txt>}
          </SoftCard>
        )}

        {partnerId && !comingSoon && <LoyaltyProgressBanner partnerId={partnerId} />}

        {branch?.minOrderAmount != null && !comingSoon && (
          <Txt muted style={{ fontSize: 13, marginTop: 14 }}>
            {t('catalog.minOrder')}: {branch.minOrderAmount} {t('common.sum')}
          </Txt>
        )}

        {comingSoon && <ComingSoonNotice />}

        {!comingSoon && (
          <>
            <SearchField value={menuQuery} onChange={setMenuQuery} placeholder={t('catalog.searchPlaceholder')} style={{ marginTop: 18 }} />
            {!needle && categories && categories.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: 18 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 4 }}>
                <CategoryPill label={t('home.catAll')} active={!activeCategory} onPress={() => setActiveCategory(null)} />
                {categories.map((cat) => (
                  <CategoryPill key={cat.id} label={categoryName(cat)} active={activeCategory === cat.id} onPress={() => setActiveCategory(cat.id)} />
                ))}
              </ScrollView>
            )}
            {!categories && <Txt muted style={{ fontSize: 13, marginTop: 18 }}>{t('auth.loading')}</Txt>}
            {!!needle && (!searchResult || searchResult.items.length === 0) && (
              <Txt muted style={{ fontSize: 13, marginTop: 18 }}>
                {!searchResult || searching ? t('auth.loading') : t('catalog.searchNothing')}
              </Txt>
            )}
          </>
        )}
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlashList
        data={rows}
        keyExtractor={rowKey}
        getItemType={rowType}
        renderItem={renderRow}
        extraData={loadingMore}
        ListHeaderComponent={header}
        ListFooterComponent={
          needle && searchResult && searchResult.total > searchResult.items.length ? (
            <Txt muted style={{ fontSize: 13, paddingHorizontal: 16, marginTop: 10 }}>
              {t('catalog.searchMore').replace('{n}', String(searchResult.items.length))}
            </Txt>
          ) : undefined
        }
        contentContainerStyle={{ paddingBottom: 110 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={{ opacity: needle && searching ? 0.85 : 1 }}
      />

      {viewerAt !== null && photos.length > 0 && <PhotoViewer images={photos} startIndex={viewerAt} onClose={() => setViewerAt(null)} />}

      <ModifierSheet
        product={modifierProduct}
        onCancel={() => setModifierProduct(null)}
        onConfirm={(modifierIds, quantity) => modifierProduct && addToCart(modifierProduct, modifierIds, quantity)}
      />
    </View>
  );
}
