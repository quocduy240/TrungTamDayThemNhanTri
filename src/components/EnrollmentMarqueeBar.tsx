import React from 'react';
import { Megaphone, Phone } from 'lucide-react';
import type { SeasonVisualTheme } from '../lib/seasonalThemeEngine';
import { sanitizeSafeUrl } from '../lib/contentStudioEngine';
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

/**
 * Full-width horizontal scrolling enrollment marquee banner at the top of the Frontend.
 * - Uses duplicated seamless GPU translate3d track (`.nt-marquee-track`)
 * - Automatically pauses on hover / keyboard focus
 * - Falls back to inline editor when Admin inline-edit mode is active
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
      <div className="max-w-[1600px] mx-auto px-3 sm:px-5 py-2 flex items-center gap-3">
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
            <div className="nt-marquee-track text-xs sm:text-[13px] font-medium tracking-tight">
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

        {/* Right fixed Zalo CTA */}
        <a
          href={safeZaloHref}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden sm:inline-flex items-center gap-1.5 pl-3 border-l border-white/25 text-[11px] font-bold text-white hover:text-amber-200 transition-colors shrink-0 whitespace-nowrap"
        >
          <Phone className="w-3.5 h-3.5" />
          <span>Zalo: {hotlineZalo}</span>
        </a>
      </div>
    </div>
  );
};
