import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  MessageCircleHeart,
  Phone,
} from 'lucide-react';
import type { SeasonVisualTheme } from '../lib/seasonalThemeEngine';
import { sanitizeSafeUrl } from '../lib/contentStudioEngine';

interface OnboardingStepsInfographicProps {
  seasonTheme: SeasonVisualTheme;
  hotlineLabel: string;
  zaloUrl: string;
  onJumpCourses: () => void;
  onJumpProcess: () => void;
  onJumpConsult: () => void;
}

interface OnboardingStepVisual {
  step: string;
  title: string;
  description: string;
  keyPoint: string;
  imageUrl: string;
  imageAlt: string;
  actionLabel: string;
  icon: React.FC<{ className?: string }>;
  svgType: 'CATALOG' | 'ROADMAP' | 'CONNECT';
}

/**
 * Pure-code deterministic vector infographic badge illustrations for each onboarding step.
 */
const StepVectorGraphic: React.FC<{
  type: OnboardingStepVisual['svgType'];
  primaryHex: string;
  secondaryHex: string;
}> = ({ type, primaryHex, secondaryHex }) => {
  if (type === 'CATALOG') {
    return (
      <svg viewBox="0 0 120 76" fill="none" className="w-24 h-16 shrink-0" aria-hidden="true">
        <rect x="6" y="10" width="66" height="54" rx="10" fill={primaryHex} fillOpacity="0.12" stroke={primaryHex} strokeWidth="2" />
        <rect x="16" y="21" width="32" height="6" rx="3" fill={primaryHex} />
        <rect x="16" y="33" width="44" height="5" rx="2.5" fill={primaryHex} fillOpacity="0.45" />
        <rect x="16" y="44" width="36" height="5" rx="2.5" fill={primaryHex} fillOpacity="0.3" />
        <circle cx="92" cy="36" r="21" fill={secondaryHex} fillOpacity="0.18" stroke={secondaryHex} strokeWidth="2" />
        <path d="M84 36.5L89.5 42L101 30.5" stroke={secondaryHex} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'ROADMAP') {
    return (
      <svg viewBox="0 0 120 76" fill="none" className="w-24 h-16 shrink-0" aria-hidden="true">
        <path d="M16 56C34 56 38 22 60 22C82 22 86 50 104 30" stroke={primaryHex} strokeWidth="3" strokeDasharray="5 5" strokeLinecap="round" />
        <circle cx="16" cy="56" r="7" fill={primaryHex} />
        <circle cx="60" cy="22" r="8" fill={secondaryHex} />
        <circle cx="104" cy="30" r="8" fill={primaryHex} />
        <rect x="44" y="42" width="38" height="22" rx="6" fill={secondaryHex} fillOpacity="0.16" stroke={secondaryHex} strokeWidth="1.8" />
        <rect x="51" y="49" width="24" height="4" rx="2" fill={secondaryHex} />
        <rect x="51" y="56" width="16" height="3.5" rx="1.75" fill={primaryHex} fillOpacity="0.6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 76" fill="none" className="w-24 h-16 shrink-0" aria-hidden="true">
      <rect x="10" y="12" width="66" height="44" rx="12" fill={primaryHex} fillOpacity="0.14" stroke={primaryHex} strokeWidth="2" />
      <path d="M26 56L20 66L36 56" fill={primaryHex} fillOpacity="0.14" stroke={primaryHex} strokeWidth="2" strokeLinejoin="round" />
      <rect x="22" y="24" width="42" height="5" rx="2.5" fill={primaryHex} />
      <rect x="22" y="35" width="30" height="5" rx="2.5" fill={primaryHex} fillOpacity="0.45" />
      <circle cx="94" cy="40" r="19" fill={secondaryHex} fillOpacity="0.2" stroke={secondaryHex} strokeWidth="2" />
      <path d="M87 38C87 34.5 90 32 94 32C98 32 101 34.5 101 38C101 43 94 48 94 48C94 48 87 43 87 38Z" fill={secondaryHex} />
    </svg>
  );
};

export const OnboardingStepsInfographic: React.FC<OnboardingStepsInfographicProps> = ({
  seasonTheme,
  hotlineLabel,
  zaloUrl,
  onJumpCourses,
  onJumpProcess,
  onJumpConsult,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const steps: OnboardingStepVisual[] = [
    {
      step: '01',
      title: 'Chọn khối lớp & chương trình học',
      description:
        'Xem lộ trình bám sát sách giáo khoa mới (Tiểu học · THCS · THPT) và thời lượng học mỗi tuần ngay bên dưới.',
      keyPoint: 'Đánh giá đầu vào miễn phí · Xếp lớp đúng năng lực',
      imageUrl: '/assets/activities/classroom_review.jpg',
      imageAlt: 'Học sinh Nhân Trí học theo nhóm đúng khối lớp',
      actionLabel: 'Xem gói khóa học',
      icon: BookOpen,
      svgType: 'CATALOG',
    },
    {
      step: '02',
      title: 'Xem quy trình học & ưu đãi học phí',
      description:
        'Tìm hiểu mô hình kèm sát tại lớp (giảng bài mới + ca trả bài hằng ngày), bảng học phí công khai và ưu đãi đóng nguyên năm.',
      keyPoint: 'Minh bạch học phí · Tự động xếp ca bù khi trùng lịch',
      imageUrl: '/assets/activities/math_geometry.jpg',
      imageAlt: 'Quy trình giảng dạy và soạn trả bài trực quan tại Nhân Trí',
      actionLabel: 'Xem quy trình học',
      icon: CalendarClock,
      svgType: 'ROADMAP',
    },
    {
      step: '03',
      title: 'Đăng ký học thử hoặc nhắn Zalo Cô Mẫn',
      description: `Gửi thông tin trực tuyến hoặc liên hệ trực tiếp Cô Mẫn (${hotlineLabel}) để xếp lớp, nhận TKB và tài khoản Học bạ Online.`,
      keyPoint: 'Phản hồi nhanh · Đồng hành sát sao cùng phụ huynh',
      imageUrl: '/assets/activities/parent_connection.jpg',
      imageAlt: 'Phụ huynh trao đổi lộ trình học tập cùng giáo viên Nhân Trí',
      actionLabel: 'Đăng ký tư vấn ngay',
      icon: MessageCircleHeart,
      svgType: 'CONNECT',
    },
  ];

  const handleStepAction = (idx: number) => {
    if (idx === 0) onJumpCourses();
    else if (idx === 1) onJumpProcess();
    else onJumpConsult();
  };

  return (
    <div
      className={`rounded-2xl border ${seasonTheme.cardBorderClass} bg-white shadow-sm overflow-hidden transition-all`}
    >
      {/* Top Bar */}
      <div
        className={`${seasonTheme.surfaceTintClass} px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b ${seasonTheme.cardBorderClass}`}
      >
        <div>
          <p
            className="text-xs font-extrabold tracking-wide"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            Hướng dẫn nhanh dành cho Phụ huynh &amp; Học sinh mới
          </p>
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950 mt-0.5">
            Đăng ký học tại Nhân Trí trong 3 bước đơn giản
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={sanitizeSafeUrl(zaloUrl, false) || '#tu-van'}
            target="_blank"
            rel="noopener noreferrer"
            className={`hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${seasonTheme.buttonPrimaryClass}`}
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Nhắn Zalo Cô Mẫn</span>
          </a>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            <span>{collapsed ? 'Mở hướng dẫn' : 'Thu gọn'}</span>
          </button>
        </div>
      </div>

      {/* Infographic 3-Step Visual Journey */}
      {!collapsed && (
        <div className="p-5 sm:p-6">
          <div className="relative grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
            {steps.map((item, idx) => {
              const StepIcon = item.icon;
              return (
                <article
                  key={item.step}
                  className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:border-slate-300"
                >
                  {/* Visual Photo + Contrast Scrim Header */}
                  <div className="relative aspect-[16/9] bg-slate-100 overflow-hidden">
                    <img
                      src={sanitizeSafeUrl(item.imageUrl, true) || '/assets/activities/classroom_review.jpg'}
                      alt={item.imageAlt}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />

                    {/* Step Numeral + Icon */}
                    <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                      <span
                        className="font-mono-num text-sm font-extrabold text-white px-3 py-1 rounded-lg shadow-sm"
                        style={{ backgroundColor: seasonTheme.accentPrimaryHex }}
                      >
                        Bước {item.step}
                      </span>
                    </div>

                    <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2 text-white">
                      <p className="text-xs font-semibold text-white/95 line-clamp-1">
                        {item.keyPoint}
                      </p>
                      <StepIcon className="w-4 h-4 text-amber-300 shrink-0" />
                    </div>
                  </div>

                  {/* Body + Inline Vector Infographic */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <h3 className="text-base font-extrabold text-slate-950 leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                      <div className="hidden sm:block pt-0.5">
                        <StepVectorGraphic
                          type={item.svgType}
                          primaryHex={seasonTheme.accentPrimaryHex}
                          secondaryHex={seasonTheme.accentSecondaryHex}
                        />
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="font-mono-num text-[11px] font-bold text-slate-400">
                        {item.step} / 03
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStepAction(idx)}
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold transition-transform duration-200 group-hover:translate-x-0.5 cursor-pointer whitespace-nowrap"
                        style={{ color: seasonTheme.accentPrimaryHex }}
                      >
                        <span>{item.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
