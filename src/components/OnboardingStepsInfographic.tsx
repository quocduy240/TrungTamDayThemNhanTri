import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  MessageCircleHeart,
  Phone,
} from 'lucide-react';
import type { SeasonVisualTheme } from '../lib/seasonalThemeEngine';
import { sanitizeSafeUrl } from '../lib/bannerUrlUtils';

interface OnboardingStepsInfographicProps {
  seasonTheme: SeasonVisualTheme;
  hotlineLabel: string;
  zaloUrl: string;
  onJumpCourses: () => void;
  onJumpProcess: () => void;
  onJumpConsult: () => void;
}

/**
 * Compact 3-step horizontal onboarding strip — keeps vertical rhythm crisp
 * without duplicating the taller 4-step SoanTraBaiShowcase below.
 */
export const OnboardingStepsInfographic: React.FC<OnboardingStepsInfographicProps> = ({
  seasonTheme,
  hotlineLabel,
  zaloUrl,
  onJumpCourses,
  onJumpProcess,
  onJumpConsult,
}) => {
  const steps = [
    {
      step: '01',
      title: 'Chọn khối lớp & khóa học',
      desc: 'Đối chiếu chương trình GDPT 2018 & học phí công khai theo cấp lớp.',
      actionLabel: 'Xem khóa học',
      icon: BookOpen,
      onClick: onJumpCourses,
    },
    {
      step: '02',
      title: 'Dự toán 30s & ghép lịch',
      desc: 'Tính nhanh ưu đãi 12 tháng, nhiều con và xếp ca bù trùng Thể dục.',
      actionLabel: 'Xem quy trình',
      icon: CalendarClock,
      onClick: onJumpProcess,
    },
    {
      step: '03',
      title: 'Đăng ký học thử / Zalo',
      desc: `Giữ chỗ trong 15 giây hoặc nhắn Cô Mẫn (${hotlineLabel}) để xếp lớp.`,
      actionLabel: 'Đăng ký ngay',
      icon: MessageCircleHeart,
      onClick: onJumpConsult,
    },
  ];

  return (
    <div
      className={`rounded-2xl border ${seasonTheme.cardBorderClass} bg-white shadow-xs overflow-hidden`}
    >
      <div
        className={`${seasonTheme.surfaceTintClass} px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2.5 border-b ${seasonTheme.cardBorderClass}`}
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
          <span
            className="text-[11px] font-extrabold uppercase tracking-wider"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            Lộ trình đăng ký 3 bước
          </span>
          <span className="hidden sm:inline text-slate-300">·</span>
          <h3 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-950">
            Nhập học nhanh gọn tại Trung Tâm Nhân Trí
          </h3>
        </div>

        <a
          href={sanitizeSafeUrl(zaloUrl, false) || '#tu-van'}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${seasonTheme.buttonPrimaryClass}`}
        >
          <Phone className="w-3.5 h-3.5" />
          <span>Zalo Cô Mẫn</span>
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200/80">
        {steps.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.step}
              className="p-4 sm:p-5 flex items-start gap-3.5 hover:bg-slate-50/80 transition-colors"
            >
              <div
                className="w-9 h-9 rounded-xl text-white flex items-center justify-center font-mono-num text-xs font-extrabold shrink-0 shadow-xs"
                style={{ backgroundColor: seasonTheme.accentPrimaryHex }}
              >
                {item.step}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5">
                  <Icon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <h4 className="text-sm font-extrabold text-slate-950 leading-snug">
                    {item.title}
                  </h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                <button
                  type="button"
                  onClick={item.onClick}
                  className="pt-1 inline-flex items-center gap-1 text-xs font-extrabold cursor-pointer hover:underline"
                  style={{ color: seasonTheme.accentPrimaryHex }}
                >
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
