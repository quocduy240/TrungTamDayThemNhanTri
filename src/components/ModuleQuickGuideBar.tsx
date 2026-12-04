import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Compass } from 'lucide-react';

export interface QuickGuideStep {
  step: string;
  label: string;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface ModuleQuickGuideBarProps {
  /** Unique storage key per module so collapse state persists per device */
  guideId: string;
  title: string;
  subtitle?: string;
  steps: QuickGuideStep[];
  accent?: 'navy' | 'emerald' | 'amber' | 'slate';
  defaultCollapsed?: boolean;
  className?: string;
}

const STORAGE_PREFIX = 'nhantri_guide_collapsed_v1_';

/**
 * Clean, unobtrusive 3-step inline guidance strip embedded at the top of Frontend modules.
 * Applies step-by-step scaffolding silently with everyday Vietnamese copy — zero technical jargon.
 */
export const ModuleQuickGuideBar: React.FC<ModuleQuickGuideBarProps> = ({
  guideId,
  title,
  subtitle,
  steps,
  accent = 'navy',
  defaultCollapsed = false,
  className = '',
}) => {
  const storageKey = `${STORAGE_PREFIX}${guideId}`;
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return defaultCollapsed;
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch {
      // ignore storage errors
    }
    return defaultCollapsed;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(storageKey, collapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [collapsed, storageKey]);

  const accentText =
    accent === 'emerald'
      ? 'text-[#0F766E]'
      : accent === 'amber'
        ? 'text-amber-800'
        : accent === 'slate'
          ? 'text-slate-700'
          : 'text-[#1E3A8A]';

  const accentBorder =
    accent === 'emerald'
      ? 'border-teal-200/80 bg-teal-50/40'
      : accent === 'amber'
        ? 'border-amber-200/90 bg-amber-50/45'
        : accent === 'slate'
          ? 'border-slate-200 bg-slate-50/70'
          : 'border-blue-200/80 bg-blue-50/40';

  const accentStepNum =
    accent === 'emerald'
      ? 'text-[#0F766E]'
      : accent === 'amber'
        ? 'text-amber-800'
        : accent === 'slate'
          ? 'text-slate-800'
          : 'text-[#1E3A8A]';

  if (collapsed) {
    return (
      <div className={`flex items-center justify-between gap-3 py-1 ${className}`}>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${accentText} hover:underline min-h-[36px] py-1 px-1 cursor-pointer transition-colors`}
        >
          <Compass className="w-3.5 h-3.5 shrink-0" />
          <span>Xem hướng dẫn nhanh: {title}</span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label={`Hướng dẫn nhanh: ${title}`}
      className={`rounded-xl border ${accentBorder} px-4 py-3.5 transition-colors ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className={`w-4 h-4 shrink-0 ${accentText}`} />
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 leading-snug">{title}</div>
            {subtitle && (
              <div className="text-[11px] text-slate-600 leading-snug truncate">{subtitle}</div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 min-h-[36px] px-2.5 py-1 rounded-lg hover:bg-white/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          aria-label="Ẩn hướng dẫn nhanh"
        >
          <span>Ẩn hướng dẫn</span>
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
      </div>

      <ol className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
        {steps.map((item, idx) => (
          <li
            key={`${guideId}-${item.step}-${idx}`}
            className="flex flex-col justify-between gap-1.5 bg-white/85 rounded-lg border border-slate-200/70 px-3.5 py-2.5"
          >
            <div className="space-y-0.5">
              <div className="flex items-baseline gap-2">
                <span className={`text-xs font-extrabold tabular-nums ${accentStepNum}`}>
                  {item.step}.
                </span>
                <span className="text-xs font-bold text-slate-900 leading-snug">
                  {item.label}
                </span>
              </div>
              {item.hint && (
                <p className="text-[11px] text-slate-600 leading-relaxed pl-5">
                  {item.hint}
                </p>
              )}
            </div>

            {item.actionLabel && item.onAction && (
              <div className="pl-5 pt-1">
                <button
                  type="button"
                  onClick={item.onAction}
                  className={`inline-flex items-center gap-1 text-[11px] font-bold ${accentText} hover:underline min-h-[32px] cursor-pointer whitespace-nowrap`}
                >
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
};
