import { memo, ReactNode } from 'react';
import { Dimensions, StyleProp, Text, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { coverFocusPoint, Partner, thumbUrl } from '@/go/lib/api';
import { partnerIsOpen } from '@/go/lib/branch-hours';
import { partnerTypeKey, useLocale } from '@/go/lib/i18n';
import { useTheme } from '@/go/lib/theme-context';
import { ClockIcon } from '@/go/ui/icons';
import { Press, Row, Txt } from '@/go/ui/kit';
import { themed, w } from '@/go/ui/theme'; import { PromoCardStripe, PromoLabel, PromoTag, TruckIcon } from './PromoBanners';

const COVER_HEIGHT = 118;

const useStyles = themed((c) => ({
  card: { borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: c.line, backgroundColor: c.card },
  image: { height: COVER_HEIGHT, alignItems: 'center', justifyContent: 'center', backgroundColor: c.soft, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  placeholder: { fontSize: 12, color: c.muted, letterSpacing: 1.2, ...w(800) },
  badge: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: c.ink,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  badgeText: { color: c.dark ? c.bg : '#fff', fontSize: 12, ...w(800) },
  body: { paddingVertical: 13, paddingHorizontal: 14, gap: 7 },
  pillSoft: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8, backgroundColor: c.soft },
  pillSoftText: { fontSize: 12, color: c.ink, ...w(800) },
  pillOk: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8, backgroundColor: c.okBg },
  pillOkText: { fontSize: 12, color: c.accent, ...w(800) },
  soon: {
    position: 'absolute',
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: '#fffdf8',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  soonText: { color: '#0a4f3c', fontFamily: 'Unbounded_800ExtraBold', fontSize: 13, letterSpacing: 0.13 },
}));

/** .pill-soft / .pill-ok */
export function PillSoft({ children }: { children: ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.pillSoft}>
      <Text style={s.pillSoftText}>{children}</Text>
    </View>
  );
}
export function PillOk({ children }: { children: ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.pillOk}>
      <Text style={s.pillOkText}>{children}</Text>
    </View>
  );
}

/** A restaurant with one branch opens straight on its menu (the website gets there through a redirect). */
export function openPartner(p: Partner) {
  if (p.branches?.length === 1) router.push({ pathname: '/delivery/branches/[id]', params: { id: p.branches[0].id } });
  else router.push({ pathname: '/delivery/partners/[id]', params: { id: p.id } });
}

/**
 * A card's picture: the cover photo, or the restaurant's colour with "ФОТО ЗАВЕДЕНИЯ" (PartnerCover). The photo is asked for
 * at the card's own size (the screen width less the page margins × the cover height), not the stored 1600 px original.
 */
export function PartnerCover({ partner, children, height }: { partner: Partner; children?: ReactNode; height?: number }) {
  const s = useStyles();
  const { t, locale } = useLocale();
  const coverHeight = height ?? COVER_HEIGHT;
  // With a point chosen by staff the whole photo is asked for (only its width) and the card keeps that point in view; otherwise
  // the server cuts the middle band at the card's size.
  const focus = coverFocusPoint(partner.coverFocus);
  return (
    <View style={[s.image, partner.brandColor ? { backgroundColor: partner.brandColor } : null, height ? { height } : null]}>
      {partner.coverUrl ? (
        <Image
          source={{ uri: focus ? thumbUrl(partner.coverUrl, Dimensions.get('window').width - 32) : thumbUrl(partner.coverUrl, Dimensions.get('window').width - 32, coverHeight) }}
          style={s.fill}
          contentFit="cover"
          contentPosition={focus ? { left: `${focus.x}%`, top: `${focus.y}%` } : 'center'}
          cachePolicy="memory-disk"
          transition={150}
          recyclingKey={partner.id}
        />
      ) : (
        <Text style={s.placeholder}>{t('home.photoPlaceholder')}</Text>
      )}
      {partner.comingSoon && <LinearGradient colors={['rgba(10,79,60,0.12)', 'rgba(10,79,60,0.6)']} style={s.fill} />}
      {children}
    </View>
  );
}

/**
 * .partner-card-v2 — the restaurant card of the home page and the list. A "coming soon" partner is shown but cannot be
 * opened; a closed one is dimmed and marked.
 */
function PartnerCard({ partner: p, compact, style }: { partner: Partner; compact?: boolean; style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  const { t, locale } = useLocale();
  const { c } = useTheme();
  const open = partnerIsOpen(p.branches);
  // a promo restaurant's card: festive stripe, and the red tag hangs above it, outside the card (as in the design)
  const promo = !!p.promoPercent && !p.comingSoon;
  return (
    <View style={[promo ? { paddingTop: 12 } : null, style]}>
    <Press disabled={p.comingSoon} onPress={() => openPartner(p)} style={[s.card, !open && !p.comingSoon && !compact ? { opacity: 0.72 } : null, promo ? { borderWidth: 3, borderColor: '#e0182d' } : null]}>
      {promo && <PromoCardStripe />}
      <PartnerCover partner={p}>
        {p.sponsored && (
          <View style={s.badge}>
            <Text style={s.badgeText}>{t('home.sponsored')}</Text>
          </View>
        )}
        {p.comingSoon && (
          <View style={s.soon}>
            <Text style={s.soonText}>🍉 {t('comingSoon.badge')}</Text>
          </View>
        )}
        {!compact && !p.comingSoon && !open && (
          <View style={[s.badge, { backgroundColor: '#101413' }]}>
            <ClockIcon size={13} color="#fff" />
            <Text style={[s.badgeText, { color: '#fff' }]}>{t('home.closedBadge')}</Text>
          </View>
        )}
      </PartnerCover>
      <View style={[s.body, promo ? { backgroundColor: '#fff7f7' } : null]}>{!!p.promoPercent && !p.comingSoon && !compact && <PromoLabel locale={locale} />}
        {compact ? (
          <Txt weight={800} style={{ fontSize: 16 }}>{p.name}</Txt>
        ) : (
          <>
            <Row>
              <Txt weight={800} style={{ fontSize: 16, flexShrink: 1 }} numberOfLines={1}>
                {p.name}
              </Txt>
              {p.avgRating != null && <Txt weight={800} style={{ fontSize: 13 }}>★ {p.avgRating}</Txt>}
            </Row>
            <Txt weight={600} style={{ fontSize: 12, color: c.muted }}>{t(partnerTypeKey(p.type))}</Txt>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
              {p.comingSoon ? (
                <PillSoft>{t('comingSoon.title')}</PillSoft>
              ) : (
                <>
                  {p.etaMinMinutes != null && (
                    <PillSoft>
                      {p.etaMinMinutes}–{p.etaMaxMinutes} {t('home.minutes')}
                    </PillSoft>
                  )}
                  {p.freeDelivery ? (<View style={[s.pillOk, { backgroundColor: '#e0182d', flexDirection: 'row', alignItems: 'center', gap: 5 }]}><TruckIcon /><Text style={[s.pillOkText, { color: '#fff' }]}>{t('home.freeDelivery')}</Text></View>) : (<PillOk>{t('home.hasDelivery')}</PillOk>)}
                </>
              )}
            </View>
          </>
        )}
      </View>
    </Press>
    {promo && <PromoTag percent={p.promoPercent ?? 0} locale={locale} outside />}
    </View>
  );
}

export default memo(PartnerCard);
