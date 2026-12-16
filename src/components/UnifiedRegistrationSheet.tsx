import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  EducationLevel,
  EducationLevelVisibilityConfig,
  SchoolInfo,
  SiteConfig,
  UnifiedLeadRecord,
} from '../types';
import { formatVnd, registerUnifiedLead, updateUnifiedLeadStep2 } from '../lib/api';
import { getPublishedGradesForLevel, getPublishedLevels } from '../lib/gradeLevelConfig';
import { resolveContactLinks } from '../lib/brandWatermark';
import { sanitizeSafeUrl } from '../lib/bannerUrlUtils';
import { readCapturedAttribution } from '../lib/referralAttribution';
import { SchoolSelectField } from './SchoolSelectField';

export interface UnifiedSheetContext {
  source: string;
  courseId?: string;
  courseTitle?: string;
  level?: EducationLevel;
  grade?: number;
  campus?: 'CS1' | 'CS2';
  school?: string;
  peConflictNote?: string;
  selectedSubjects?: string[];
  hasBoarding?: boolean;
  hasShuttle?: boolean;
  annualPrepaid?: boolean;
  siblingCount?: number;
  estimatedMonthlyFee?: number;
  estimatedTotalFee?: number;
  note?: string;
  diagnosticSummary?: string;
}

interface UnifiedRegistrationSheetProps {
  open: boolean;
  onClose: () => void;
  context: UnifiedSheetContext;
  activeLevelVis: EducationLevelVisibilityConfig;
  schools?: SchoolInfo[];
  siteConfig: SiteConfig;
}

const TEST_SLOT_OPTIONS = [
  'Sáng T7',
  'Chiều T7',
  'Sáng CN',
  'Chiều trong tuần',
] as const;

function normalizePhone10(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('84') && digits.length === 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

function inferLevelForGrade(grade: number): EducationLevel {
  if (grade <= 5) return 'CAP_1';
  if (grade <= 9) return 'CAP_2';
  return 'CAP_3';
}

export const UnifiedRegistrationSheet: React.FC<UnifiedRegistrationSheetProps> = ({
  open,
  onClose,
  context,
  activeLevelVis,
  schools,
  siteConfig,
}) => {
  const publishedGrades = useMemo(() => {
    const levels = getPublishedLevels(activeLevelVis);
    const all: number[] = [];
    for (const lv of levels) {
      all.push(...getPublishedGradesForLevel(lv, activeLevelVis));
    }
    const unique = Array.from(new Set(all)).sort((a, b) => a - b);
    return unique.length > 0 ? unique : [6, 7, 8, 9, 10, 11, 12];
  }, [activeLevelVis]);

  const defaultGrade = useMemo(() => {
    if (context.grade && publishedGrades.includes(context.grade)) return context.grade;
    if (context.level) {
      const lvGrades = getPublishedGradesForLevel(context.level, activeLevelVis);
      if (lvGrades.length > 0) return lvGrades[0];
    }
    return publishedGrades.includes(8) ? 8 : publishedGrades[0] || 6;
  }, [context.grade, context.level, publishedGrades, activeLevelVis]);

  // Step 1 state (3 required fields)
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [grade, setGrade] = useState<number>(defaultGrade);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Step 2 state (confirmation + optional enrichment)
  const [savedLead, setSavedLead] = useState<UnifiedLeadRecord | null>(null);
  const [wasDeduplicated, setWasDeduplicated] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedZalo, setCopiedZalo] = useState(false);
  const [school, setSchool] = useState('');
  const [preferredTestSlot, setPreferredTestSlot] = useState<string>('');
  const [peConflictNote, setPeConflictNote] = useState('');
  const [enrichBusy, setEnrichBusy] = useState(false);
  const [enrichSaved, setEnrichSaved] = useState(false);
  const [enrichError, setEnrichError] = useState('');

  useEffect(() => {
    if (!open) return;
    setGrade(defaultGrade);
    setErrorMsg('');
    setSavedLead(null);
    setWasDeduplicated(false);
    setCopiedCode(false);
    setCopiedZalo(false);
    setSchool(context.school || '');
    setPreferredTestSlot('');
    setPeConflictNote(context.peConflictNote || '');
    setEnrichSaved(false);
    setEnrichError('');
  }, [open, defaultGrade, context.source, context.courseId, context.school, context.peConflictNote]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const contactLinks = resolveContactLinks(siteConfig);
  const zaloHref =
    sanitizeSafeUrl(siteConfig.zaloUrl, false) ||
    contactLinks.zaloUrl ||
    `https://zalo.me/${contactLinks.hotlineDigits}`;

  const summaryLine = useMemo(() => {
    const parts: string[] = [];
    if (context.courseTitle) {
      parts.push(context.courseTitle);
    } else if (context.level === 'CAP_1') {
      parts.push('Gói Tiểu học (Thông tư 29)');
    } else if (context.level === 'CAP_3') {
      parts.push('Gói THPT / Luyện thi ĐH');
    } else {
      parts.push('Gói THCS Trọn gói');
    }
    if (context.hasBoarding) parts.push('Bán trú');
    if (context.hasShuttle) parts.push('Đưa rước');
    if (context.annualPrepaid) parts.push('Đóng 12 tháng');
    if (context.estimatedMonthlyFee && context.estimatedMonthlyFee > 0) {
      parts.push(`~${formatVnd(context.estimatedMonthlyFee)}/tháng`);
    }
    return parts.join(' · ');
  }, [context]);

  const zaloMessageText = useMemo(() => {
    if (!savedLead) return '';
    const pkgParts: string[] = [];
    if (context.courseTitle) {
      pkgParts.push(context.courseTitle);
    } else {
      pkgParts.push(
        savedLead.level === 'CAP_1'
          ? 'Gói Tiểu học'
          : savedLead.level === 'CAP_3'
            ? 'Gói THPT'
            : 'Gói THCS',
      );
    }
    if (savedLead.hasBoarding) pkgParts.push('Bán trú');
    if (savedLead.hasShuttle) pkgParts.push('Đưa rước');
    if (savedLead.annualPrepaid) pkgParts.push('Đóng 12 tháng');

    const feeLabel =
      savedLead.estimatedMonthlyFee && savedLead.estimatedMonthlyFee > 0
        ? `Dự toán ${formatVnd(savedLead.estimatedMonthlyFee)}/tháng`
        : 'Cần tư vấn học phí';

    const extras: string[] = [];
    if (school.trim()) extras.push(`Trường ${school.trim()}`);
    if (preferredTestSlot) extras.push(`Hẹn test ${preferredTestSlot}`);
    if (peConflictNote.trim()) extras.push(`Lịch TD: ${peConflictNote.trim()}`);

    return [
      `Mã ${savedLead.trackingCode}`,
      `PH/HS: ${savedLead.parentName || savedLead.studentName}`,
      `Lớp ${savedLead.grade}`,
      pkgParts.join(' + '),
      feeLabel,
      ...extras,
    ].join(' | ');
  }, [savedLead, context.courseTitle, school, preferredTestSlot, peConflictNote]);

  if (!open) return null;

  async function handleStep1Submit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    const trimmedName = name.trim();
    const digits = normalizePhone10(phone);

    if (trimmedName.length < 2) {
      setErrorMsg('Vui lòng nhập họ tên Phụ huynh hoặc Học sinh (tối thiểu 2 ký tự).');
      return;
    }
    if (!/^0\d{9}$/.test(digits)) {
      setErrorMsg('Vui lòng nhập đúng số điện thoại / Zalo Việt Nam gồm 10 chữ số (bắt đầu bằng 0).');
      return;
    }

    setSubmitting(true);
    try {
      const attr = readCapturedAttribution();
      const res = await registerUnifiedLead({
        source: context.source || 'UNIFIED_SHEET',
        applicantRole: 'PARENT',
        parentName: trimmedName,
        parentOrStudentName: trimmedName,
        phone: digits,
        grade,
        level: context.level || inferLevelForGrade(grade),
        school: context.school || school.trim() || undefined,
        campus: context.campus || 'CS1',
        courseId: context.courseId,
        selectedSubjects: context.selectedSubjects,
        hasBoarding: Boolean(context.hasBoarding),
        hasShuttle: Boolean(context.hasShuttle),
        annualPrepaid: Boolean(context.annualPrepaid),
        siblingCount: context.siblingCount || 1,
        estimatedMonthlyFee: context.estimatedMonthlyFee || 0,
        estimatedTotalFee: context.estimatedTotalFee || context.estimatedMonthlyFee || 0,
        peConflictNote: context.peConflictNote || peConflictNote.trim() || undefined,
        note: context.note || undefined,
        referralCode: attr.referralCode,
        utmSource: attr.utmSource,
        utmCampaign: attr.utmCampaign,
        diagnosticSummary: context.diagnosticSummary || undefined,
      });
      setSavedLead(res.lead);
      setWasDeduplicated(Boolean(res.deduplicated));
      setSchool(res.lead.school || context.school || '');
      setPreferredTestSlot(res.lead.preferredTestSlot || '');
      setPeConflictNote(res.lead.peConflictNote || context.peConflictNote || '');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không thể gửi đăng ký ngay lúc này. Quý phụ huynh vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStep2Enrich(e: React.FormEvent) {
    e.preventDefault();
    if (!savedLead) return;
    setEnrichError('');
    setEnrichSaved(false);
    const last4 = normalizePhone10(savedLead.phone || phone).slice(-4);
    if (last4.length !== 4) {
      setEnrichError('Không xác thực được 4 số cuối điện thoại.');
      return;
    }
    setEnrichBusy(true);
    try {
      const res = await updateUnifiedLeadStep2(savedLead.trackingCode, {
        phoneLast4: last4,
        school: school.trim() || undefined,
        preferredTestSlot: preferredTestSlot || undefined,
        peConflictNote: peConflictNote.trim() || undefined,
      });
      setSavedLead(res.lead);
      setEnrichSaved(true);
    } catch (err: unknown) {
      setEnrichError(
        err instanceof Error ? err.message : 'Chưa lưu được thông tin bổ sung. Vui lòng thử lại.',
      );
    } finally {
      setEnrichBusy(false);
    }
  }

  function handleCopyCode() {
    if (!savedLead) return;
    navigator.clipboard?.writeText(savedLead.trackingCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2200);
  }

  function handleCopyZaloBeforeOpen() {
    if (!zaloMessageText) return;
    navigator.clipboard?.writeText(zaloMessageText);
    setCopiedZalo(true);
    setTimeout(() => setCopiedZalo(false), 3000);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unified-reg-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Mobile Drag Indicator + Header */}
        <div className="px-5 pt-3 pb-4 border-b border-slate-200 bg-slate-50/80 shrink-0">
          <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-3 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-blue-900">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>
                  {savedLead ? 'Bước 2 / 2 · Đã giữ chỗ học thử' : 'Bước 1 / 2 · Giữ chỗ 15 giây'}
                </span>
              </div>
              <h2
                id="unified-reg-sheet-title"
                className="text-lg font-extrabold text-slate-950 leading-snug mt-0.5"
              >
                {savedLead
                  ? `Hồ sơ ${savedLead.trackingCode} đã sẵn sàng`
                  : 'Đăng ký học thử & Nhận TKB cá nhân'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ đăng ký"
              className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-950 hover:bg-slate-100 inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 1-Line Context Summary */}
          <div className="mt-2.5 px-3 py-2 rounded-xl bg-blue-50 border border-blue-200/80 text-xs font-semibold text-blue-950 truncate">
            {summaryLine}
          </div>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {!savedLead ? (
            <form onSubmit={handleStep1Submit} className="space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                  {errorMsg}
                </div>
              )}

              <div>
                <label
                  htmlFor="unified-reg-name"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Họ tên Phụ huynh hoặc Học sinh <span className="text-rose-600">*</span>
                </label>
                <input
                  id="unified-reg-name"
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Chị Lan (PH em Minh Khôi)"
                  className="w-full min-h-[44px] px-3.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-blue-900"
                />
              </div>

              <div>
                <label
                  htmlFor="unified-reg-phone"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Số điện thoại / Zalo nhận TKB (10 số) <span className="text-rose-600">*</span>
                </label>
                <input
                  id="unified-reg-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="VD: 0912 345 678"
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono-num bg-white border border-slate-300 rounded-xl text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-blue-900"
                />
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-800 mb-1.5">
                  Chọn Khối lớp của em <span className="text-rose-600">*</span>
                </span>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {publishedGrades.map((g) => {
                    const active = grade === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGrade(g)}
                        className={`min-h-[42px] rounded-xl text-xs font-bold font-mono-num transition-colors cursor-pointer ${
                          active
                            ? 'bg-blue-900 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        Lớp {g}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang giữ chỗ học thử...</span>
                  </>
                ) : (
                  <span>Giữ chỗ học thử &amp; Nhận TKB</span>
                )}
              </button>

              <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                Miễn phí kiểm tra đánh giá đầu vào · Không bắt buộc đóng học phí trước · Bảo mật SĐT tuyệt đối.
              </p>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Step 2A: Tracking Code & 1-Touch Zalo CTA */}
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-emerald-950">
                      {wasDeduplicated
                        ? 'Đã cập nhật vào hồ sơ vừa đăng ký của Quý phụ huynh!'
                        : 'Đã giữ chỗ học thử thành công!'}
                    </p>
                    <p className="text-xs text-emerald-900 mt-0.5 leading-relaxed">
                      Cô Mẫn sẽ nhắn TKB lớp nhỏ 6–7 em qua Zalo{' '}
                      <strong className="font-mono-num">{savedLead.phone}</strong> trong giờ làm việc.
                    </p>
                  </div>
                </div>

                <div className="bg-white border border-emerald-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Mã hồ sơ theo dõi</p>
                    <p className="text-lg font-extrabold font-mono-num tracking-wider text-slate-950">
                      {savedLead.trackingCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="min-h-[40px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Đã chép mã</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Chép mã</span>
                      </>
                    )}
                  </button>
                </div>

                <a
                  href={zaloHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleCopyZaloBeforeOpen}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Nhắn Zalo Cô Mẫn (đã điền sẵn thông tin)</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>

                {copiedZalo && (
                  <p className="text-[11px] font-semibold text-emerald-800 text-center">
                    Đã sao chép sẵn nội dung ({savedLead.trackingCode} · Lớp {savedLead.grade}) — chỉ cần Dán (Paste) vào khung chat Zalo!
                  </p>
                )}
              </div>

              {/* Step 2B: Optional 10-Second Schedule Enrichment */}
              <form
                onSubmit={handleStep2Enrich}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5"
              >
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-blue-900 shrink-0" />
                  <div>
                    <p className="text-xs font-extrabold text-slate-950">
                      Giúp thầy cô xếp lịch nhanh hơn (tùy chọn · 10 giây)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Không bắt buộc — điền để thầy cô chọn đúng ca tránh trùng tiết Thể dục.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Trường đang học
                  </label>
                  <SchoolSelectField
                    value={school}
                    grade={savedLead.grade}
                    schools={schools}
                    onChange={setSchool}
                    className="w-full min-h-[42px] px-3 text-xs border border-slate-300 rounded-xl bg-white text-slate-900"
                  />
                </div>

                <div>
                  <span className="block text-xs font-bold text-slate-700 mb-1.5">
                    Khung giờ kiểm tra đầu vào phù hợp
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {TEST_SLOT_OPTIONS.map((slot) => {
                      const active = preferredTestSlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setPreferredTestSlot(active ? '' : slot)}
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-blue-900 border-blue-900 text-white'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="unified-reg-pe-note"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Ghi chú lịch trùng tiết Thể dục (nếu có)
                  </label>
                  <input
                    id="unified-reg-pe-note"
                    type="text"
                    value={peConflictNote}
                    onChange={(e) => setPeConflictNote(e.target.value)}
                    placeholder="VD: Trùng tiết Thể dục sáng thứ 4 hoặc chiều thứ 6"
                    className="w-full min-h-[42px] px-3 text-xs bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-900"
                  />
                </div>

                {enrichError && (
                  <p className="text-xs font-semibold text-rose-700">{enrichError}</p>
                )}
                {enrichSaved && (
                  <p className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Đã cập nhật bổ sung vào hồ sơ {savedLead.trackingCode}!</span>
                  </p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={enrichBusy}
                    className="flex-1 min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {enrichBusy ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang cập nhật...</span>
                      </>
                    ) : (
                      <span>Cập nhật bổ sung</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[42px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Hoàn tất
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
