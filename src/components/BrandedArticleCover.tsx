import React from 'react';
import { BookOpen } from 'lucide-react';
import { sanitizeSafeUrl } from '../lib/contentStudioEngine';
import { getPillarMeta } from '../lib/masterArticlesCatalog';

interface BrandedArticleCoverProps {
  imageUrl?: string;
  title: string;
  pillar?: 1 | 2 | 3 | 4 | 5 | 6;
  coverCode?: string;
  categoryLabel?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Phase 6.1 Brand Identity Cover Frame (Sets A..F · 60 Branded Covers):
 * - Top-left: Logo Trung Tâm Nhân Trí (Since 2023) + Pillar label + Code (A-01..F-60)
 * - Safe bottom navy bar (#0F2942): daythemnhantri.com · CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, Long Xuyên · Zalo Cô Mẫn: 0383.88.45.75
 */
export const BrandedArticleCover: React.FC<BrandedArticleCoverProps> = ({
  imageUrl,
  title,
  pillar,
  coverCode,
  categoryLabel,
  compact = false,
  className = '',
}) => {
  const safeUrl = sanitizeSafeUrl(imageUrl || '', true);
  const pillarMeta = getPillarMeta(pillar);

  return (
    <div className={`relative w-full overflow-hidden bg-slate-900 select-none ${className}`}>
      {safeUrl ? (
        <img
          src={safeUrl}
          alt={title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={(e) => {
            const target = e.currentTarget;
            if (target.dataset.fallbackApplied === '1') return;
            target.dataset.fallbackApplied = '1';
            target.src = '/assets/activities/classroom_review.jpg';
          }}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0F2942] to-slate-900 text-amber-300">
          <BookOpen className="h-10 w-10" />
        </div>
      )}

      {/* Subtle top-left & bottom contrast scrims for crisp brand legibility */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-slate-950/75 via-slate-950/30 to-transparent" />

      {/* Top-Left Brand Lockup: Nhân Trí (Since 2023) + Pillar Tag */}
      <div className="pointer-events-none absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942]/92 px-2 py-1 text-white shadow-xs backdrop-blur-[2px]">
          <span className="text-[10px] font-extrabold tracking-tight">NHÂN TRÍ</span>
          <span className="text-[9px] font-medium text-sky-200">Since 2023</span>
          {coverCode && (
            <>
              <span className="text-white/35">·</span>
              <span className="font-mono-num text-[10px] font-bold text-amber-300">{coverCode}</span>
            </>
          )}
        </div>
        <span className="truncate rounded-md bg-white/92 px-2 py-0.5 text-[10px] font-bold text-[#0F2942] shadow-xs max-w-[55%]">
          {categoryLabel || pillarMeta.shortName}
        </span>
      </div>

      {/* Safe Bottom Brand Bar (#0F2942) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#0F2942]/95 px-2.5 py-1.5 text-white border-t border-white/15">
        <p
          className={`truncate font-medium tracking-tight text-sky-100/95 ${
            compact ? 'text-[9.5px]' : 'text-[10.5px]'
          }`}
        >
          <strong className="font-bold text-white">daythemnhantri.com</strong> · CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, Long Xuyên · Zalo Cô Mẫn:{' '}
          <strong className="font-mono-num text-amber-300">0383.88.45.75</strong>
        </p>
      </div>
    </div>
  );
};
