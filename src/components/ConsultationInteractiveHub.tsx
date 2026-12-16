import React, { Suspense, lazy, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  CalendarClock,
  Check,
  Copy,
  MessageCircleQuestion,
  Send,
  Sparkles,
} from 'lucide-react';
import type {
  CoursePackage,
  EducationLevel,
  EducationLevelVisibilityConfig,
  PricingRulesConfig,
} from '../types';
import { formatVnd } from '../lib/api';
import {
  EDUCATION_LEVELS,
  formatGradesShortRange,
  getPublishedGradesForLevel,
} from '../lib/gradeLevelConfig';

const ScheduleMatcherWidget = lazy(() =>
  import('./ScheduleMatcherWidget').then((m) => ({ default: m.ScheduleMatcherWidget })),
);

export type ConsultationHubTab = 'ESTIMATOR' | 'SCHEDULE' | 'ADVISOR';

export interface TuitionEstimateView {
  monthsCount: number;
  baseAmount: number;
  boardingAmount: number;
  shuttleAmount: number;
  siblingDiscountPercent: number;
  siblingDiscountAmount: number;
  annualDiscountPercent: number;
  annualDiscountAmount: number;
  discountAmount: number;
  monthlyEquivalent: number;
  totalAmount: number;
}

export interface ConsultationInteractiveHubProps {
  activeTab?: ConsultationHubTab;
  onChangeTab?: (tab: ConsultationHubTab) => void;
  publishedLevels: EducationLevel[];
  activeLevelVis: EducationLevelVisibilityConfig;
  stemCoursesList: CoursePackage[];
  livePricingRules: PricingRulesConfig;
  isPrimaryLevelPublished: boolean;
  enableAiAdvisor: boolean;
  calcLevel: EducationLevel;
  calcMode: 'CAP_1' | 'CAP_2' | 'CAP_3' | 'STEM';
  calcStemIds: string[];
  calcSubjectsCount: number;
  calcBoarding: boolean;
  calcShuttle: boolean;
  calcAnnual: boolean;
  calcSiblingPct: number;
  estimatedFee: TuitionEstimateView;
  estimateCopied: boolean;
  onSelectLevelMode: (level: EducationLevel) => void;
  onSelectStemMode: () => void;
  onToggleStemCourse: (courseId: string, checked: boolean) => void;
  onChangeSubjectsCount: (count: number) => void;
  onChangeBoarding: (checked: boolean) => void;
  onChangeShuttle: (checked: boolean) => void;
  onChangeAnnual: (checked: boolean) => void;
  onChangeSiblingPct: (pct: number) => void;
  onRegisterFromEstimator: () => void;
  onCopyEstimateForZalo: () => void;
  aiQuestion: string;
  aiAnswer: string;
  aiLoading: boolean;
  aiError: string;
  onChangeAiQuestion: (val: string) => void;
  onAskAdvisor: (preset?: string) => void;
  onOpenDiagnosticQuiz: () => void;
  onReserveSchedule: (plan: {
    campus: 'CS1' | 'CS2';
    schoolName: string;
    peConflictNote: string;
    summaryText: string;
  }) => void;
}

export const ConsultationInteractiveHub: React.FC<ConsultationInteractiveHubProps> = ({
  activeTab,
  onChangeTab,
  publishedLevels,
  activeLevelVis,
  stemCoursesList,
  livePricingRules,
  isPrimaryLevelPublished,
  enableAiAdvisor,
  calcMode,
  calcStemIds,
  calcSubjectsCount,
  calcBoarding,
  calcShuttle,
  calcAnnual,
  calcSiblingPct,
  estimatedFee,
  estimateCopied,
  onSelectLevelMode,
  onSelectStemMode,
  onToggleStemCourse,
  onChangeSubjectsCount,
  onChangeBoarding,
  onChangeShuttle,
  onChangeAnnual,
  onChangeSiblingPct,
  onRegisterFromEstimator,
  onCopyEstimateForZalo,
  aiQuestion,
  aiAnswer,
  aiLoading,
  aiError,
  onChangeAiQuestion,
  onAskAdvisor,
  onOpenDiagnosticQuiz,
  onReserveSchedule,
}) => {
  const [internalTab, setInternalTab] = useState<ConsultationHubTab>('ESTIMATOR');
  const currentTab: ConsultationHubTab = activeTab ?? internalTab;

  const selectTab = (next: ConsultationHubTab) => {
    setInternalTab(next);
    onChangeTab?.(next);
  };

  const tabs: Array<{
    id: ConsultationHubTab;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'ESTIMATOR',
      label: 'Dự toán học phí 30s',
      shortLabel: 'Dự toán 30s',
      icon: <Calculator className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'SCHEDULE',
      label: 'Ghép lịch bù Thể dục',
      shortLabel: 'Ghép lịch bù',
      icon: <CalendarClock className="w-4 h-4 shrink-0" />,
    },
    ...(enableAiAdvisor
      ? [
          {
            id: 'ADVISOR' as const,
            label: 'Hỏi nhanh 24/7',
            shortLabel: 'Hỏi nhanh 24/7',
            icon: <MessageCircleQuestion className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
  ];

  return (
    <section id="tu-van" className="scroll-mt-20 bg-slate-950 text-white py-12 sm:py-16">
      <div id="du-toan-30s" className="scroll-mt-20" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header + 3-Tab Interactive Hub Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-blue-300">
              Minh bạch học phí · Xếp lịch thông minh · Tư vấn tự động 24/7
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Dự toán học phí 30s &amp; Xếp lịch học thử
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Công cụ tư vấn nhanh Nhân Trí"
            className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1.5 p-1.5 bg-slate-900 border border-slate-800 rounded-xl self-start lg:self-auto w-full sm:w-auto"
          >
            {tabs.map((tab) => {
              const isActive = currentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => selectTab(tab.id)}
                  className={`flex-1 sm:flex-initial min-h-[42px] px-3.5 py-2 rounded-lg text-xs sm:text-[13px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {tab.icon}
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Tab Panel */}
        {currentTab === 'ESTIMATOR' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 grid lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Controls */}
            <div className="lg:col-span-7 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Chọn chương trình học (Văn hóa chuẩn GDPT 2018 · Công nghệ STEM Độc bản)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {EDUCATION_LEVELS.filter((lv) => publishedLevels.includes(lv.code)).map((lv) => {
                    const activeGrades = getPublishedGradesForLevel(lv.code, activeLevelVis);
                    return (
                      <button
                        key={lv.code}
                        type="button"
                        onClick={() => onSelectLevelMode(lv.code as EducationLevel)}
                        className={`min-h-[42px] py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          calcMode === lv.code
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {lv.shortLabel} ({formatGradesShortRange(activeGrades)})
                      </button>
                    );
                  })}
                  {stemCoursesList.length > 0 && (
                    <button
                      type="button"
                      onClick={onSelectStemMode}
                      className={`min-h-[42px] py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        calcMode === 'STEM'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-amber-300 hover:bg-slate-700 border border-amber-400/30'
                      }`}
                    >
                      Công nghệ Độc bản ({stemCoursesList.length})
                    </button>
                  )}
                </div>
              </div>

              {calcMode === 'STEM' && (
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-medium text-amber-300">
                    Chọn 1 hoặc nhiều khóa Công nghệ STEM Độc bản (nhóm nhỏ 6–7 HS):
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {stemCoursesList.map((sc) => {
                      const checked = calcStemIds.includes(sc.id);
                      return (
                        <label
                          key={sc.id}
                          className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-blue-900/40 border-blue-500 text-white'
                              : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => onToggleStemCourse(sc.id, e.target.checked)}
                            className="mt-0.5 rounded accent-amber-400"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="font-bold block leading-snug">{sc.title}</span>
                            <span className="font-mono-num text-amber-300">
                              {formatVnd(sc.monthlyPrice)} {sc.unitLabel || '/ tháng'}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {calcMode === 'CAP_3' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-2">
                    Số môn đăng ký: <span className="font-mono-num text-white">{calcSubjectsCount} môn</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={calcSubjectsCount}
                    onChange={(e) => onChangeSubjectsCount(Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                </div>
              )}

              {calcMode !== 'CAP_3' && calcMode !== 'STEM' && (
                <div className="grid sm:grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={calcBoarding}
                      onChange={(e) => onChangeBoarding(e.target.checked)}
                      className="rounded accent-blue-500"
                    />
                    <span>Bán trú cơm nước (+{formatVnd(livePricingRules.boardingFee)})</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={calcShuttle}
                      onChange={(e) => onChangeShuttle(e.target.checked)}
                      className="rounded accent-blue-500"
                    />
                    <span>Đưa rước học sinh (+{formatVnd(livePricingRules.shuttleFee)})</span>
                  </label>
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 text-sm text-amber-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={calcAnnual}
                    onChange={(e) => onChangeAnnual(e.target.checked)}
                    className="rounded accent-amber-400"
                  />
                  <span>
                    Đóng trước nguyên năm 12 tháng (Ưu đãi -{livePricingRules.annualDiscountPct}% trên học phí chính)
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                  <span>Gia đình gửi nhiều con (cộng dồn % trên học phí chính):</span>
                  <div className="inline-flex items-center gap-1">
                    {[
                      0,
                      livePricingRules.sibling2Pct,
                      livePricingRules.sibling3Pct,
                      livePricingRules.sibling4Pct,
                    ].map((pct, idx) => (
                      <button
                        key={`${pct}-${idx}`}
                        type="button"
                        onClick={() => onChangeSiblingPct(pct)}
                        className={`min-h-[34px] px-2.5 py-1 rounded font-mono-num font-semibold cursor-pointer ${
                          calcSiblingPct === pct
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {idx === 0 ? '1 con' : `-${pct}%`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Summary & Conversion CTAs */}
            <div className="lg:col-span-5 bg-slate-950/70 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-300">
                  <span>Học phí chính khóa ({estimatedFee.monthsCount} tháng)</span>
                  <span className="font-mono-num">{formatVnd(estimatedFee.baseAmount)}</span>
                </div>
                {estimatedFee.boardingAmount > 0 && (
                  <div className="flex justify-between text-slate-300">
                    <span>Bán trú cơm nước (không giảm %)</span>
                    <span className="font-mono-num">{formatVnd(estimatedFee.boardingAmount)}</span>
                  </div>
                )}
                {estimatedFee.shuttleAmount > 0 && (
                  <div className="flex justify-between text-slate-300">
                    <span>Đưa rước tận nơi (không giảm %)</span>
                    <span className="font-mono-num">{formatVnd(estimatedFee.shuttleAmount)}</span>
                  </div>
                )}
                {estimatedFee.siblingDiscountAmount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Ưu đãi nhiều con (-{estimatedFee.siblingDiscountPercent}%)</span>
                    <span className="font-mono-num">-{formatVnd(estimatedFee.siblingDiscountAmount)}</span>
                  </div>
                )}
                {estimatedFee.annualDiscountAmount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Ưu đãi đóng 12 tháng (-{estimatedFee.annualDiscountPercent}%)</span>
                    <span className="font-mono-num">-{formatVnd(estimatedFee.annualDiscountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-2.5 border-t border-slate-800">
                  <span className="font-semibold text-white">
                    {calcAnnual ? 'Quy đổi / tháng' : 'Thực đóng / tháng'}
                  </span>
                  <span className="font-mono-num text-xl font-extrabold text-white">
                    {formatVnd(estimatedFee.monthlyEquivalent)}
                  </span>
                </div>
                {calcAnnual && (
                  <div className="flex justify-between items-baseline text-xs text-amber-300">
                    <span>Tổng 12 tháng (tiết kiệm {formatVnd(estimatedFee.discountAmount)})</span>
                    <span className="font-mono-num font-bold text-sm">
                      {formatVnd(estimatedFee.totalAmount)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onRegisterFromEstimator}
                  className="w-full min-h-[46px] py-2.5 px-4 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm rounded-xl cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Đăng ký giữ chỗ &amp; Học thử ngay</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={onCopyEstimateForZalo}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2 px-4 bg-blue-700 hover:bg-blue-600 text-white text-xs sm:text-sm font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  {estimateCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{estimateCopied ? 'Đã chép dự toán' : 'Chép dự toán gửi Zalo tư vấn'}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Chỉ 3 thông tin trong 15 giây — tự động đính kèm cấu hình học phí trên và cấp mã giữ chỗ{' '}
                <strong className="text-slate-200 font-mono-num">DK-XXXXXX</strong>.
              </p>
            </div>
          </div>
        )}

        {currentTab === 'SCHEDULE' && (
          <Suspense
            fallback={
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-300">
                Đang tải công cụ Ghép lịch chống trùng tiết Thể dục...
              </div>
            }
          >
            <ScheduleMatcherWidget onReserveSchedule={onReserveSchedule} />
          </Suspense>
        )}

        {currentTab === 'ADVISOR' && enableAiAdvisor && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-blue-300 text-xs font-semibold">
                  <Sparkles className="w-4 h-4" />
                  <span>Tra cứu Tự động 24/7 theo dữ liệu thật của Trung tâm</span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold mt-0.5">
                  Hỏi nhanh lịch học, bán trú, học phí hoặc bù Thể dục
                </h3>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                'Học phí các khóa Công nghệ STEM Lập trình & Robotics bao nhiêu?',
                isPrimaryLevelPublished
                  ? 'Tiểu học theo Thông tư 29 Nhân Trí dạy những kỹ năng gì?'
                  : 'Lộ trình luyện thi vào Lớp 10 chuyên & công lập tại Nhân Trí thế nào?',
                'Gói lớp 7 trọn gói có bán trú cơm nước bao nhiêu?',
                'Con bị trùng tiết Thể dục sáng thứ 4 thì học bù thế nào?',
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onAskAdvisor(q)}
                  className="min-h-[38px] text-left text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="min-h-[140px] bg-slate-950/75 border border-slate-800 rounded-xl p-4 text-sm text-slate-200 whitespace-pre-line overflow-y-auto max-h-64">
              {aiLoading ? (
                <p className="text-slate-400">Đang tổng hợp câu trả lời từ dữ liệu Trung Tâm Nhân Trí...</p>
              ) : aiError ? (
                <p className="text-red-400">{aiError}</p>
              ) : aiAnswer ? (
                aiAnswer
              ) : (
                <p className="text-slate-400">
                  Chọn câu hỏi mẫu phía trên hoặc nhập thắc mắc của Quý Phụ huynh / Học sinh bên dưới.
                </p>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onAskAdvisor();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={aiQuestion}
                onChange={(e) => onChangeAiQuestion(e.target.value)}
                placeholder="Nhập câu hỏi tư vấn lịch học, học phí..."
                className="flex-1 min-h-[44px] px-3.5 py-2.5 text-sm bg-slate-950 border border-slate-700 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={aiLoading}
                className="min-h-[44px] px-5 py-2.5 bg-blue-700 hover:bg-blue-600 disabled:opacity-50 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>Gửi câu hỏi</span>
              </button>
            </form>
          </div>
        )}

        {/* High-Visibility Standalone CTA Card: 5-Minute Diagnostic Quiz */}
        <div className="rounded-2xl bg-gradient-to-r from-blue-950 via-slate-900 to-blue-950 border border-amber-400/35 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-lg">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
              Chẩn đoán học lực GDPT 2018 · Miễn phí 100% · Chấm tức thì
            </p>
            <h3 className="text-base sm:text-xl font-extrabold tracking-tight text-white leading-snug">
              Khám lỗ hổng kiến thức 5 phút (Toán · Văn · Anh · KHTN Lớp 6–12)
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Làm nhanh 5 câu trọng tâm để biết ngay con đang hổng mảng{' '}
              <strong className="text-white">Nền tảng</strong>,{' '}
              <strong className="text-white">Vận dụng</strong> hay{' '}
              <strong className="text-white">Trình bày</strong> và nhận lộ trình kèm sát riêng.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenDiagnosticQuiz}
            className="w-full md:w-auto min-h-[46px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors shadow-sm"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Khám lỗ hổng ngay (5 phút)</span>
          </button>
        </div>
      </div>
    </section>
  );
};
