import React, { useEffect, useState } from 'react';
import { Megaphone, Phone, X } from 'lucide-react';
import type { SeasonVisualTheme } from '../lib/seasonalThemeEngine';
import { sanitizeSafeUrl } from '../lib/bannerUrlUtils';
import { InlineEditable } from './InlineEditable';

interface EnrollmentMarqueeBarProps {
  text: string;
  domain: string;
  hotlineZalo: string;
  zaloUrl: string;
  hotlineDigits: string;
  seasonTheme: SeasonVisualTheme;
  editMode: boolean;
  onSaveText: (val: string) => void;
}

const MARQUEE_DISMISS_STORAGE_KEY = 'nhantri_marquee_dismissed_v1';

/**
 * Slim (<= 36px) full-width horizontal scrolling enrollment marquee banner at the top of the Frontend.
 * - Dismissible per browser session via sessionStorage (always visible in Admin edit mode)
 * - Uses duplicated seamless GPU translate3d track (`.nt-marquee-track`)
 */
export const EnrollmentMarqueeBar: React.FC<EnrollmentMarqueeBarProps> = ({
  text,
  domain,
  hotlineZalo,
  zaloUrl,
  hotlineDigits,
  seasonTheme,
  editMode,
  onSaveText,
}) => {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(MARQUEE_DISMISS_STORAGE_KEY) === '1') {
        setDismissed(true);
      }
    } catch {
      // Ignore storage access errors in restricted frames
    }
  }, []);

  if (dismissed && !editMode) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(MARQUEE_DISMISS_STORAGE_KEY, '1');
    } catch {
      // Ignore storage access errors
    }
  };

  const safeZaloHref = sanitizeSafeUrl(zaloUrl, false) || `tel:${hotlineDigits}`;
  const marqueeChunks = [
    text,
    `${seasonTheme.greetingLine} · ${domain}`,
    text,
    `Đăng ký tư vấn & kiểm tra đầu vào miễn phí — Hotline / Zalo: ${hotlineZalo}`,
  ];

  return (
    <div
      className={`${seasonTheme.marqueeBgClass} text-white border-b border-white/15 relative overflow-hidden`}
      role="region"
      aria-label="Thông báo chiêu sinh"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-9 flex items-center gap-2.5 sm:gap-3">
        {/* Left fixed label */}
        <div className="inline-flex items-center gap-1.5 shrink-0 pr-2 border-r border-white/25">
          <Megaphone className={`w-3.5 h-3.5 ${seasonTheme.marqueeAccentClass}`} />
          <span className="text-[11px] font-extrabold uppercase tracking-wider whitespace-nowrap">
            Chiêu sinh
          </span>
        </div>

        {/* Center scrolling marquee (or direct inline edit when Admin edit mode is ON) */}
        {editMode ? (
          <div className="flex-1 min-w-0">
            <InlineEditable
              value={text}
              editMode={editMode}
              darkSurface
              onSave={onSaveText}
              className="text-xs text-white block truncate"
            />
          </div>
        ) : (
          <div className="nt-marquee-wrap flex-1 min-w-0 overflow-hidden relative">
            <div className="nt-marquee-track text-xs font-medium tracking-tight">
              {[0, 1].map((dupIdx) => (
                <div
                  key={dupIdx}
                  aria-hidden={dupIdx === 1}
                  className="inline-flex items-center shrink-0"
                >
                  {marqueeChunks.map((chunk, cIdx) => (
                    <span
                      key={`${dupIdx}-${cIdx}`}
                      className="inline-flex items-center gap-3 pr-8 whitespace-nowrap"
                    >
                      <span className="text-white/95">{chunk}</span>
                      <span
                        aria-hidden="true"
                        className={`text-xs font-bold ${seasonTheme.marqueeAccentClass}`}
                      >
                        ✦
                      </span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Right fixed Zalo CTA + Dismiss button */}
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={safeZaloHref}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 pl-3 border-l border-white/25 text-[11px] font-bold text-white hover:text-amber-200 transition-colors whitespace-nowrap"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Zalo: {hotlineZalo}</span>
          </a>

          {!editMode && (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Đóng thông báo chiêu sinh"
              title="Ẩn thông báo này"
              className="w-6 h-6 inline-flex items-center justify-center rounded-md text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
