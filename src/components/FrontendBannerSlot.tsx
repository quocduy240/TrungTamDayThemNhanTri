import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Megaphone, X } from 'lucide-react';
import { isBannerVisibleNow, sanitizeSafeUrl } from '../lib/bannerUrlUtils';
import type { BannerPlacement, FrontendMode, PromoBanner } from '../types';

export interface FrontendBannerSlotProps {
  banners: PromoBanner[];
  placement: BannerPlacement;
  mode: FrontendMode;
  onNavigateAnchor?: (href: string) => void;
}

const POPUP_DISMISS_PREFIX = 'nhantri_popup_dismissed_v1_';

export const FrontendBannerSlot: React.FC<FrontendBannerSlotProps> = ({
  banners,
  placement,
  mode,
  onNavigateAnchor,
}) => {
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const matchingBanners = useMemo(() => {
    return (banners || [])
      .filter((b) => b.placement === placement && isBannerVisibleNow(b, mode))
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));
  }, [banners, placement, mode]);

  useEffect(() => {
    if (placement !== 'POPUP') return;
    try {
      const hidden: string[] = [];
      for (const b of matchingBanners) {
        if (window.sessionStorage.getItem(`${POPUP_DISMISS_PREFIX}${b.id}`) === '1') {
          hidden.push(b.id);
        }
      }
      setDismissedIds(hidden);
    } catch {
      // Ignore storage access errors in restricted frames
    }
  }, [matchingBanners, placement]);

  const visibleBanners = matchingBanners.filter((b) => !dismissedIds.includes(b.id));
  if (visibleBanners.length === 0) return null;

  const dismissBanner = (id: string) => {
    setDismissedIds((prev) => [...prev, id]);
    if (placement === 'POPUP') {
      try {
        window.sessionStorage.setItem(`${POPUP_DISMISS_PREFIX}${id}`, '1');
      } catch {
        // Ignore storage errors
      }
    }
  };

  const handleCtaClick = (banner: PromoBanner) => {
    const safeHref = sanitizeSafeUrl(banner.ctaHref, false);
    if (!safeHref) return;
    if (placement === 'POPUP') dismissBanner(banner.id);
    if (safeHref.startsWith('#')) {
      if (onNavigateAnchor) {
        onNavigateAnchor(safeHref);
      } else {
        const target = document.getElementById(safeHref.slice(1));
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    if (safeHref.startsWith('/')) {
      if (onNavigateAnchor) {
        onNavigateAnchor(safeHref);
        return;
      }
      window.history.pushState({}, '', safeHref);
      window.dispatchEvent(new PopStateEvent('popstate'));
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = safeHref;
    if (/^https?:\/\//i.test(safeHref)) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  if (placement === 'TOP_BAR') {
    const top = visibleBanners[0];
    return (
      <div
        className="relative w-full px-4 py-2.5 text-xs shadow-sm sm:px-6"
        style={{
          background: `linear-gradient(90deg, ${top.bgStart}, ${top.bgEnd})`,
          color: top.textColor,
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Megaphone className="h-4 w-4 shrink-0" style={{ color: top.accentColor }} />
            <span
              className="font-extrabold uppercase tracking-wider"
              style={{ color: top.accentColor }}
            >
              {top.kicker}
            </span>
            <span className="hidden opacity-40 sm:inline">|</span>
            <span className="font-semibold">{top.headline}</span>
          </div>
          <div className="flex items-center gap-2">
            {top.ctaLabel && (
              <button
                type="button"
                onClick={() => handleCtaClick(top)}
                className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-extrabold text-slate-950 transition hover:opacity-95"
                style={{ backgroundColor: top.accentColor }}
              >
                {top.ctaLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => dismissBanner(top.id)}
              aria-label="Ẩn thông báo"
              className="flex h-7 w-7 items-center justify-center rounded-md opacity-75 hover:bg-white/15 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (placement === 'POPUP') {
    const pop = visibleBanners[0];
    const safeImg = sanitizeSafeUrl(pop.imageUrl || '', true);
    return (
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label={pop.headline}
      >
        <div
          className={`relative w-full max-w-2xl overflow-hidden rounded-2xl p-6 shadow-2xl sm:p-8 ${
            pop.borderStyle === 'FESTIVE' ? 'ring-2 ring-amber-300' : 'border border-white/20'
          }`}
          style={{
            background: `linear-gradient(135deg, ${pop.bgStart}, ${pop.bgEnd})`,
            color: pop.textColor,
          }}
        >
          {safeImg && pop.layoutStyle === 'FULL_BG' && (
            <>
              <img src={safeImg} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <div
                className="absolute inset-0 bg-slate-950"
                style={{ opacity: pop.overlayOpacity }}
              />
            </>
          )}
          <button
            type="button"
            onClick={() => dismissBanner(pop.id)}
            aria-label="Đóng thông báo nổi"
            className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-xl bg-black/25 text-white transition hover:bg-black/45"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="relative z-10 grid grid-cols-1 items-center gap-6 md:grid-cols-12">
            <div className={safeImg && pop.layoutStyle === 'SPLIT_IMAGE' ? 'md:col-span-7' : 'md:col-span-12 text-center'}>
              <p
                className="text-xs font-extrabold uppercase tracking-widest"
                style={{ color: pop.accentColor }}
              >
                {pop.kicker}
              </p>
              <h3 className="mt-2 text-2xl font-extrabold leading-tight sm:text-3xl">
                {pop.headline}
              </h3>
              <p className="mt-3 text-sm leading-relaxed opacity-90">{pop.subheadline}</p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 md:justify-start">
                {pop.ctaLabel && (
                  <button
                    type="button"
                    onClick={() => handleCtaClick(pop)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold text-slate-950 shadow-md transition hover:opacity-95"
                    style={{ backgroundColor: pop.accentColor }}
                  >
                    {pop.ctaLabel}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissBanner(pop.id)}
                  className="min-h-[44px] rounded-xl border border-white/30 px-4 py-2.5 text-xs font-bold text-white/90 hover:bg-white/10"
                >
                  Để sau
                </button>
              </div>
            </div>
            {safeImg && pop.layoutStyle === 'SPLIT_IMAGE' && (
              <div className="md:col-span-5">
                <img
                  src={safeImg}
                  alt={pop.headline}
                  className="h-52 w-full rounded-xl border border-white/25 object-cover shadow-lg"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {visibleBanners.slice(0, 2).map((b) => {
        const safeImg = sanitizeSafeUrl(b.imageUrl || '', true);
        const isSplit = Boolean(safeImg && b.layoutStyle === 'SPLIT_IMAGE');
        const isCentered = b.textAlign === 'center' && !isSplit;
        return (
          <section
            key={b.id}
            className={`relative overflow-hidden rounded-2xl p-6 shadow-lg sm:p-8 ${
              b.borderStyle === 'FESTIVE'
                ? 'ring-2 ring-amber-300/80'
                : b.borderStyle === 'CLEAN'
                ? 'border border-white/20'
                : ''
            }`}
            style={{
              background: `linear-gradient(135deg, ${b.bgStart}, ${b.bgEnd})`,
              color: b.textColor,
            }}
          >
            {safeImg && b.layoutStyle === 'FULL_BG' && (
              <>
                <img src={safeImg} alt="" className="absolute inset-0 h-full w-full object-cover" />
                <div
                  className="absolute inset-0 bg-slate-950"
                  style={{ opacity: b.overlayOpacity }}
                />
              </>
            )}

            <div
              className={`relative z-10 grid grid-cols-1 items-center gap-6 ${
                isSplit ? 'md:grid-cols-12' : ''
              }`}
            >
              <div
                className={`${isSplit ? 'md:col-span-7' : ''} ${
                  isCentered ? 'mx-auto max-w-3xl text-center' : 'text-left'
                }`}
              >
                <p
                  className="text-xs font-extrabold uppercase tracking-widest"
                  style={{ color: b.accentColor }}
                >
                  {b.kicker}
                </p>
                <h3
                  className="mt-2 font-extrabold leading-tight"
                  style={{ fontSize: `${Math.round(24 * (b.fontSizeScale || 1))}px` }}
                >
                  {b.headline}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed opacity-90 sm:text-base">
                  {b.subheadline}
                </p>
                {b.ctaLabel && (
                  <div className="mt-5">
                    <button
                      type="button"
                      onClick={() => handleCtaClick(b)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold text-slate-950 shadow-sm transition hover:opacity-95"
                      style={{ backgroundColor: b.accentColor }}
                    >
                      {b.ctaLabel}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
              {isSplit && safeImg && (
                <div className="md:col-span-5">
                  <img
                    src={safeImg}
                    alt={b.headline}
                    className="h-52 w-full rounded-xl border border-white/25 object-cover shadow-md sm:h-60"
                  />
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};
