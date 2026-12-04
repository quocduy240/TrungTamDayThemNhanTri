import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Heart,
  Pause,
  Play,
  Sparkles,
  Sun,
  Flower2,
  Leaf,
  Snowflake,
} from 'lucide-react';
import {
  SEASON_ORDER,
  SEASON_THEMES,
  type HeroSlideActionTarget,
  type HeroSlideItem,
  type SeasonKey,
  type SeasonVisualTheme,
} from '../lib/seasonalThemeEngine';
import { sanitizeSafeUrl } from '../lib/contentStudioEngine';
import { ShareMenu } from './ShareMenu';

interface HeroIntroCarouselProps {
  slides: HeroSlideItem[];
  seasonTheme: SeasonVisualTheme;
  activeSeason: SeasonKey;
  allowVisitorPreview: boolean;
  onPreviewSeason: (season: SeasonKey) => void;
  centerName: string;
  philosophy: string;
  zaloUrl: string;
  stats: {
    levelsCount: number;
    levelsHeadline: string;
    teachersCount: number;
    studentsCount: number;
    examsCount: number;
  };
  onAction: (target: HeroSlideActionTarget) => void;
  onQuickLookup: () => void;
}

const SEASON_ICONS: Record<SeasonKey, React.FC<{ className?: string }>> = {
  SPRING: Flower2,
  SUMMER: Sun,
  AUTUMN: Leaf,
  WINTER: Snowflake,
};

/**
 * Stylized subtle SVG seasonal watermark motif (pure decorative vector, low opacity).
 */
const SeasonalBackdropMotif: React.FC<{ theme: SeasonVisualTheme }> = ({ theme }) => {
  const [c1, c2] = theme.swatchColors;
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none select-none absolute -top-12 -right-12 w-72 h-72 sm:w-96 sm:h-96 opacity-[0.12]"
      viewBox="0 0 240 240"
      fill="none"
    >
      {theme.motifType === 'BLOSSOM' && (
        <g>
          <circle cx="120" cy="60" r="34" fill={c1} />
          <circle cx="176" cy="102" r="34" fill={c2} />
          <circle cx="154" cy="168" r="34" fill={c1} />
          <circle cx="86" cy="168" r="34" fill={c2} />
          <circle cx="64" cy="102" r="34" fill={c1} />
          <circle cx="120" cy="120" r="22" fill="#FDE047" />
        </g>
      )}
      {theme.motifType === 'SUNRAY' && (
        <g>
          <circle cx="120" cy="120" r="54" fill={c2} />
          <circle cx="120" cy="120" r="88" stroke={c1} strokeWidth="10" strokeDasharray="16 14" />
          <circle cx="120" cy="120" r="112" stroke={c2} strokeWidth="4" strokeDasharray="8 16" />
        </g>
      )}
      {theme.motifType === 'MAPLE' && (
        <g>
          <path
            d="M120 26L142 84L198 76L158 122L186 176L128 158L120 214L112 158L54 176L82 122L42 76L98 84L120 26Z"
            fill={c2}
          />
          <circle cx="120" cy="120" r="96" stroke={c1} strokeWidth="4" strokeDasharray="10 12" />
        </g>
      )}
      {theme.motifType === 'SNOWSTAR' && (
        <g stroke={c1} strokeWidth="8" strokeLinecap="round">
          <line x1="120" y1="24" x2="120" y2="216" />
          <line x1="24" y1="120" x2="216" y2="120" />
          <line x1="52" y1="52" x2="188" y2="188" />
          <line x1="188" y1="52" x2="52" y2="188" />
          <circle cx="120" cy="120" r="36" fill={c2} stroke="none" opacity="0.6" />
        </g>
      )}
    </svg>
  );
};

export const HeroIntroCarousel: React.FC<HeroIntroCarouselProps> = ({
  slides,
  seasonTheme,
  activeSeason,
  allowVisitorPreview,
  onPreviewSeason,
  centerName,
  philosophy,
  zaloUrl,
  stats,
  onAction,
  onQuickLookup,
}) => {
  const safeSlides = slides.length > 0 ? slides : [];
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const clampedIndex = safeSlides.length > 0 ? activeIndex % safeSlides.length : 0;
  const current = safeSlides[clampedIndex];

  useEffect(() => {
    if (safeSlides.length <= 1 || isPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % safeSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [safeSlides.length, isPaused]);

  if (!current) return null;

  const SeasonIcon = SEASON_ICONS[activeSeason];

  const goPrev = () =>
    setActiveIndex((prev) => (prev - 1 + safeSlides.length) % safeSlides.length);
  const goNext = () =>
    setActiveIndex((prev) => (prev + 1) % safeSlides.length);

  return (
    <section
      className={`${seasonTheme.surfaceTintClass} border-b ${seasonTheme.cardBorderClass} relative overflow-hidden`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <SeasonalBackdropMotif theme={seasonTheme} />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-10 sm:pt-7 sm:pb-12 relative z-10">
        {/* Top seasonal greeting + optional 4-season preview switcher + Share */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2 min-w-0">
            <SeasonIcon className={`w-4 h-4 shrink-0 ${seasonTheme.accentTextClass}`} />
            <p className={`text-xs sm:text-[13px] font-bold ${seasonTheme.accentTextClass} truncate`}>
              {seasonTheme.nameVi} · <span className="font-medium text-slate-700">{seasonTheme.motto}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {allowVisitorPreview && (
              <div
                role="group"
                aria-label="Xem trước giao diện 4 mùa"
                className="inline-flex items-center bg-white/90 border border-slate-200/90 rounded-lg p-0.5 shadow-xs"
              >
                {SEASON_ORDER.map((sKey) => {
                  const SIcon = SEASON_ICONS[sKey];
                  const t = SEASON_THEMES[sKey];
                  const isActive = sKey === activeSeason;
                  return (
                    <button
                      key={sKey}
                      type="button"
                      onClick={() => onPreviewSeason(sKey)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                      }`}
                      style={isActive ? { backgroundColor: t.accentPrimaryHex } : undefined}
                      title={`${t.nameVi} (${t.monthsHint})`}
                    >
                      <SIcon className="w-3 h-3" />
                      <span>{t.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <ShareMenu
              title={centerName}
              text={current.subtitle}
              zaloUrl={zaloUrl}
              label="Chia sẻ"
              size="sm"
              align="right"
            />
          </div>
        </div>

        {/* Main Animated Hero Stage */}
        <div
          className={`relative rounded-2xl overflow-hidden border ${seasonTheme.heroFrameBorderClass} bg-slate-900 shadow-xl shadow-slate-900/10`}
        >
          <div className="grid lg:grid-cols-12 min-h-[430px] sm:min-h-[470px]">
            {/* Left Copy Column with rich high-contrast academic framing */}
            <div className="lg:col-span-6 relative z-10 p-6 sm:p-9 lg:p-10 flex flex-col justify-between bg-white">
              <div key={current.id} className="nt-hero-slide-enter space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold tracking-wide uppercase" style={{ color: seasonTheme.accentPrimaryHex }}>
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{current.eyebrow}</span>
                </div>

                <h1 className="text-2xl sm:text-3xl lg:text-[38px] font-extrabold tracking-tight text-slate-950 leading-[1.16]">
                  {current.title}
                </h1>

                <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed max-w-xl">
                  {current.subtitle}
                </p>

                {current.highlightNote && (
                  <p className={`text-xs sm:text-[13px] font-semibold ${seasonTheme.accentTextClass} flex items-center gap-2 pt-0.5`}>
                    <Heart className="w-3.5 h-3.5 shrink-0" />
                    <span>{current.highlightNote}</span>
                  </p>
                )}

                {/* Action CTAs */}
                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => onAction(current.ctaPrimaryTarget)}
                    className={`inline-flex items-center gap-2 px-5 py-3 text-sm font-bold rounded-xl shadow-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${seasonTheme.buttonPrimaryClass}`}
                  >
                    <span>{current.ctaPrimaryLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onAction(current.ctaSecondaryTarget)}
                    className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${seasonTheme.buttonSecondaryClass}`}
                  >
                    <span>{current.ctaSecondaryLabel}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onQuickLookup}
                    className="inline-flex items-center gap-1.5 px-3.5 py-3 text-xs sm:text-sm font-bold text-amber-950 bg-amber-100/90 hover:bg-amber-200/80 border border-amber-300 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <DoorOpen className="w-4 h-4 text-amber-700" />
                    <span>Vào lớp nhanh</span>
                  </button>
                </div>
              </div>

              {/* Slide Progress & Controls Bar */}
              <div className="mt-7 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  {safeSlides.map((s, idx) => {
                    const isCurrent = idx === clampedIndex;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        aria-label={`Chuyển đến slide ${idx + 1}: ${s.title}`}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          isCurrent ? 'w-8' : 'w-2 bg-slate-300 hover:bg-slate-400'
                        }`}
                        style={isCurrent ? { backgroundColor: seasonTheme.accentPrimaryHex } : undefined}
                      />
                    );
                  })}
                  <span className="ml-2 font-mono-num text-[11px] font-bold text-slate-500">
                    0{clampedIndex + 1} / 0{safeSlides.length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsPaused((p) => !p)}
                    aria-label={isPaused ? 'Tiếp tục chạy slide' : 'Tạm dừng slide'}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Slide trước"
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Slide tiếp theo"
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right Editorial Visual Stage */}
            <div className="lg:col-span-6 relative min-h-[260px] sm:min-h-[340px] lg:min-h-full bg-slate-900 overflow-hidden">
              <img
                key={current.imageUrl}
                src={sanitizeSafeUrl(current.imageUrl, true) || '/assets/activities/classroom_review.jpg'}
                alt={current.title}
                fetchPriority="high"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const target = e.currentTarget;
                  if (target.dataset.fallbackApplied === '1') return;
                  target.dataset.fallbackApplied = '1';
                  target.src = '/assets/activities/classroom_review.jpg';
                }}
                className="nt-hero-slide-enter w-full h-full object-cover"
              />
              {/* Measured contrast bottom scrim */}
              <div
                className={`absolute inset-x-0 bottom-0 bg-gradient-to-t ${seasonTheme.heroScrimClass} pt-16 pb-5 px-5 sm:px-6 text-white`}
              >
                <p className="text-xs font-bold uppercase tracking-wider text-white/85">
                  {centerName}
                </p>
                <p className="text-xs sm:text-[13px] text-white/95 mt-1 leading-snug line-clamp-2">
                  {philosophy}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Clean 4-Metric Trust Strip below Hero */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-7 pt-6 border-t border-slate-200/80">
          <div>
            <p className="font-mono-num text-xl sm:text-2xl font-extrabold" style={{ color: seasonTheme.accentPrimaryHex }}>
              {stats.levelsCount} Cấp học
            </p>
            <p className="text-xs text-slate-600 mt-0.5">{stats.levelsHeadline}</p>
          </div>
          <div>
            <p className="font-mono-num text-xl sm:text-2xl font-extrabold" style={{ color: seasonTheme.accentPrimaryHex }}>
              {stats.teachersCount} Giáo viên
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Chuyên môn giỏi &amp; quản nhiệm trả bài sát sao
            </p>
          </div>
          <div>
            <p className="font-mono-num text-xl sm:text-2xl font-extrabold" style={{ color: seasonTheme.accentPrimaryHex }}>
              {stats.studentsCount}+ Học sinh
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Đang theo học tại Cơ sở 1 &amp; Cơ sở 2 Long Xuyên
            </p>
          </div>
          <div>
            <p className="font-mono-num text-xl sm:text-2xl font-extrabold" style={{ color: seasonTheme.accentPrimaryHex }}>
              {stats.examsCount}+ Bộ đề
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Ngân hàng đề GDPT 2018 &amp; Học bạ Online minh bạch
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
