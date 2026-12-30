import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Calculator, MessageCircle } from 'lucide-react';
import { sanitizeSafeUrl } from '../lib/bannerUrlUtils';
import {
  getBrandPillarSpec,
  resolveArticleCoverDisplayUrl,
} from '../lib/brandGalleryConfig';
import { getPillarMeta } from '../lib/articlePillarMeta';

export interface BrandedArticleImageProps {
  /** Direct image URL (optional — automatically paired with R2 coverR2Key fallback) */
  imageUrl?: string;
  /** Canonical Cloudflare R2 key, e.g. public/brand-gallery/A/A-01.webp */
  coverR2Key?: string;
  /** Alt text & title */
  title: string;
  /** Article pillar 1..6 */
  pillar?: 1 | 2 | 3 | 4 | 5 | 6;
  /** Optional cover code, e.g. A-01..F-60 */
  coverCode?: string;
  /** Optional article slug for 4-photo registry lookup */
  slug?: string;
  /** Optional category / pillar tag shown at top-right */
  categoryLabel?: string;
  /** Visual variant: card cover, hero cover, or inline mid-article illustration */
  variant?: 'card' | 'hero' | 'inline';
  /** Compact typography mode (used on small cards) */
  compact?: boolean;
  /** Pedagogical italic caption shown below image (primarily for inline & hero variants) */
  caption?: string;
  /** Optional Micro-CTA label for inline conversion strip */
  microCtaLabel?: string;
  /** Callback when user taps the inline Micro-CTA (e.g. jump to 30s Estimator) */
  onMicroCtaClick?: () => void;
  /** Optional explicit fallback URL */
  fallbackUrl?: string;
  className?: string;
}

/**
 * Unified Branded Article Image component for daythemnhantri.com:
 * - Serves curated 16:9 real cover photos (Batches 1..12) or Cloudflare R2 `/api/v1/media/articles/...`
 * - Resilient 3-tier fallback: primary photo -> local static WebP -> unique editorial SVG cover
 * - Applies non-selectable translucent brand watermark (`NHÂN TRÍ · daythemnhantri.com`)
 * - Renders Top-Left `NHÂN TRÍ · SINCE 2023` lockup + Safe Bottom Bar (`#0F2942`)
 */
export const BrandedArticleImage: React.FC<BrandedArticleImageProps> = ({
  imageUrl,
  coverR2Key,
  title,
  pillar,
  coverCode,
  slug,
  categoryLabel,
  variant = 'hero',
  compact = false,
  caption,
  microCtaLabel,
  onMicroCtaClick,
  fallbackUrl,
  className = '',
}) => {
  const resolved = resolveArticleCoverDisplayUrl({
    coverImageUrl: imageUrl,
    coverR2Key,
    coverCode,
    slug,
    pillar,
  });
  const pillarMeta = getPillarMeta(pillar);
  const pillarSpec = getBrandPillarSpec(pillar);

  const primarySafe = sanitizeSafeUrl(resolved.primaryUrl, true);
  const secondarySafe = sanitizeSafeUrl(resolved.secondaryFallbackUrl || '', true);
  const uniqueSvgSafe = sanitizeSafeUrl(
    fallbackUrl || resolved.fallbackUrl || pillarSpec.localFallbackUrl,
    true,
  );
  const masterSafe = sanitizeSafeUrl(pillarSpec.publicMasterUrl, true);

  const [imgSrc, setImgSrc] = useState(primarySafe || secondarySafe || uniqueSvgSafe);
  const [fallbackStep, setFallbackStep] = useState(0);

  useEffect(() => {
    setImgSrc(primarySafe || secondarySafe || uniqueSvgSafe);
    setFallbackStep(0);
  }, [primarySafe, secondarySafe, uniqueSvgSafe]);

  const handleImgError = () => {
    if (fallbackStep === 0 && secondarySafe && imgSrc !== secondarySafe) {
      setFallbackStep(1);
      setImgSrc(secondarySafe);
      return;
    }
    if (fallbackStep <= 1 && uniqueSvgSafe && imgSrc !== uniqueSvgSafe) {
      setFallbackStep(2);
      setImgSrc(uniqueSvgSafe);
      return;
    }
    if (fallbackStep < 3 && masterSafe && imgSrc !== masterSafe) {
      setFallbackStep(3);
      setImgSrc(masterSafe);
    }
  };

  const isCard = variant === 'card';
  const isInline = variant === 'inline';
  const showSafeBottomBar = variant === 'card' || variant === 'hero';
  const frameAspect = className || (isCard ? 'aspect-[16/10]' : 'aspect-video');

  const imageBox = (
    <div
      className={`relative w-full overflow-hidden bg-[#0F2942] select-none ${
        isInline ? 'rounded-xl border border-slate-200 shadow-xs' : ''
      } ${frameAspect}`}
    >
      {imgSrc ? (
        <img
          src={imgSrc}
          alt={title}
          loading="lazy"
          decoding="async"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={handleImgError}
          className={`h-full w-full object-cover ${
            isCard ? 'transition-transform duration-500 group-hover:scale-105' : ''
          }`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0F2942] to-slate-900 text-amber-300">
          <BookOpen className="h-10 w-10" />
        </div>
      )}

      {/* Subtle top contrast gradient */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#0F2942]/70 via-[#0F2942]/20 to-transparent" />

      {/* Center / diagonal translucent anti-copy brand watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden select-none"
      >
        <div
          className={`-rotate-12 text-center drop-shadow-[0_1px_2px_rgba(15,41,66,0.65)] ${
            isCard ? 'opacity-[0.14]' : 'opacity-[0.22]'
          }`}
        >
          <p
            className={`font-extrabold uppercase tracking-[0.2em] text-white ${
              compact ? 'text-[10px]' : 'text-sm sm:text-base'
            }`}
          >
            NHÂN TRÍ · daythemnhantri.com
          </p>
        </div>
      </div>

      {/* Top-Left Brand Lockup (Top-Right Pillar Tag only on hero/inline so card metadata isn't duplicated or cramped) */}
      <div className="pointer-events-none absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942]/90 px-2 py-1 text-white shadow-xs backdrop-blur-[2px] border border-white/15">
          <span className="text-[10px] font-extrabold tracking-tight">NHÂN TRÍ</span>
          {!isCard && <span className="text-[9px] font-semibold text-sky-200">SINCE 2023</span>}
          {coverCode && (
            <>
              <span className="text-white/35">·</span>
              <span className="font-mono-num text-[10px] font-bold text-amber-300">{coverCode}</span>
            </>
          )}
        </div>
        {!isCard && (
          <span className="truncate rounded-md bg-white/94 px-2 py-0.5 text-[10px] font-bold text-[#0F2942] shadow-xs max-w-[54%]">
            {categoryLabel || pillarMeta.shortName}
          </span>
        )}
      </div>

      {/* Bottom-right subtle domain mark when Safe Bottom Bar is hidden (inline mode) */}
      {!showSafeBottomBar && (
        <div className="pointer-events-none absolute bottom-2 right-2.5 rounded bg-[#0F2942]/82 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white/95 border border-white/15">
          NHÂN TRÍ · daythemnhantri.com
        </div>
      )}

      {/* Safe Bottom Bar (#0F2942) — concise on 3-col cards so hotline is never clipped; full campuses on hero */}
      {showSafeBottomBar && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#0F2942]/92 px-2.5 py-1.5 text-white border-t border-white/15">
          {isCard ? (
            <div className="flex items-center justify-between gap-2 text-[10px] tracking-tight text-sky-100/95">
              <span className="truncate font-semibold text-white">daythemnhantri.com · Long Xuyên</span>
              <span className="shrink-0 font-mono-num font-bold text-amber-300">Zalo 0383.88.45.75</span>
            </div>
          ) : (
            <p className="truncate text-[10.5px] font-medium tracking-tight text-sky-100/95">
              <strong className="font-bold text-white">daythemnhantri.com</strong> · CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, Long Xuyên · Zalo Cô Mẫn:{' '}
              <strong className="font-mono-num text-amber-300">0383.88.45.75</strong>
            </p>
          )}
        </div>
      )}
    </div>
  );

  if (!isInline && !caption) {
    return imageBox;
  }

  return (
    <figure className={isInline ? 'my-6 rounded-2xl border border-slate-200 bg-slate-50/90 p-3 sm:p-4 space-y-3' : 'space-y-2'}>
      {imageBox}
      {(caption || isInline) && (
        <figcaption className="space-y-2.5 px-0.5">
          {caption && (
            <p className="text-xs sm:text-[13px] italic leading-relaxed text-slate-700">
              {caption}
            </p>
          )}
          {isInline && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
              <span className="text-[11px] font-bold text-[#0F2942]">
                Trung Tâm Nhân Trí · Long Xuyên (Since 2023)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {onMicroCtaClick && (
                  <button
                    type="button"
                    onClick={onMicroCtaClick}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] hover:bg-blue-900 px-3 py-1.5 text-[11px] font-bold text-white transition-colors cursor-pointer"
                  >
                    <Calculator className="h-3.5 w-3.5 shrink-0" />
                    <span>{microCtaLabel || 'Dự toán 30s'}</span>
                    <ArrowRight className="h-3 w-3 shrink-0" />
                  </button>
                )}
                <a
                  href="https://zalo.me/0383884575"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F2942]/25 bg-white hover:bg-blue-50 px-3 py-1.5 text-[11px] font-bold text-[#0F2942] transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5 shrink-0 text-blue-800" />
                  <span className="font-mono-num">Zalo Cô Mẫn: 0383.88.45.75</span>
                </a>
              </div>
            </div>
          )}
        </figcaption>
      )}
    </figure>
  );
};
