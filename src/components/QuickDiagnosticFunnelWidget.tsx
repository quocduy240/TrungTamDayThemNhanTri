import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  GraduationCap,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { CampusInfo, CoursePackage, PricingRulesConfig, SchoolInfo } from '../types';
import { apiRequest, formatVnd } from '../lib/api';
import { readCapturedAttribution } from '../lib/referralAttribution';
import {
  DIAGNOSTIC_GOALS,
  getFallbackMiniExamByGrade,
  matchDiagnosticPlan,
  type DiagnosticGoal,
  type MiniExamQuestion,
} from '../lib/smartDiagnosticMatcher';

interface QuickDiagnosticFunnelWidgetProps {
  courses: CoursePackage[];
  campuses: CampusInfo[];
  schools: SchoolInfo[];
  pricingRules?: PricingRulesConfig | null;
}

const DEFAULT_LX_SCHOOLS: Array<{ id: string; name: string; level: SchoolInfo['level'] }> = [
  { id: 'lx-th-le-loi', name: 'Tiểu học Lê Lợi (Long Xuyên)', level: 'TIEU_HOC' },
  { id: 'lx-th-nguyen-du', name: 'Tiểu học Nguyễn Du (Long Xuyên)', level: 'TIEU_HOC' },
  { id: 'lx-thcs-nguyen-trai', name: 'THCS Nguyễn Trãi (Long Xuyên)', level: 'THCS' },
  { id: 'lx-thcs-ly-thuong-kiet', name: 'THCS Lý Thường Kiệt (Long Xuyên)', level: 'THCS' },
  { id: 'lx-thcs-mac-dinh-chi', name: 'THCS Mạc Đĩnh Chi (Long Xuyên)', level: 'THCS' },
  { id: 'lx-thpt-thoai-ngoc-hau', name: 'THPT Chuyên Thoại Ngọc Hầu', level: 'THPT' },
  { id: 'lx-thpt-long-xuyen', name: 'THPT Long Xuyên', level: 'THPT' },
];

export const QuickDiagnosticFunnelWidget: React.FC<QuickDiagnosticFunnelWidgetProps> = ({
  courses,
  campuses,
  schools,
  pricingRules,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [grade, setGrade] = useState<number>(8);
  const [schoolId, setSchoolId] = useState<string>('');
  const [goal, setGoal] = useState<DiagnosticGoal>('HONORS_8PLUS');
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');

  const [miniExamQuestions, setMiniExamQuestions] = useState<MiniExamQuestion[]>(() =>
    getFallbackMiniExamByGrade(8).questions,
  );
  const [miniExamTitle, setMiniExamTitle] = useState<string>(() =>
    getFallbackMiniExamByGrade(8).title,
  );
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const [parentName, setParentName] = useState('');
  const [phone, setPhone] = useState('');
  const [submittingLead, setSubmittingLead] = useState(false);
  const [trackingCode, setTrackingCode] = useState('');
  const [leadError, setLeadError] = useState('');
  const [copiedZalo, setCopiedZalo] = useState(false);

  const mergedSchools = useMemo(() => {
    const active = (schools || []).filter((s) => s.active !== false);
    if (active.length > 0) return active;
    return DEFAULT_LX_SCHOOLS.map((s) => ({ ...s, active: true }));
  }, [schools]);

  const gradeLevelFilter: SchoolInfo['level'] =
    grade <= 5 ? 'TIEU_HOC' : grade <= 9 ? 'THCS' : 'THPT';

  const filteredSchools = useMemo(() => {
    const byLevel = mergedSchools.filter((s) => s.level === gradeLevelFilter);
    return byLevel.length > 0 ? byLevel : mergedSchools;
  }, [mergedSchools, gradeLevelFilter]);

  useEffect(() => {
    if (!filteredSchools.some((s) => s.id === schoolId)) {
      setSchoolId(filteredSchools[0]?.id || '');
    }
  }, [filteredSchools, schoolId]);

  useEffect(() => {
    let alive = true;
    const fallback = getFallbackMiniExamByGrade(grade);
    setMiniExamQuestions(fallback.questions);
    setMiniExamTitle(fallback.title);
    setAnswers({});
    setQuizSubmitted(false);
    apiRequest<{ ok?: boolean; title?: string; questions?: MiniExamQuestion[] }>(
      `/api/v1/public/mini-exam?grade=${grade}`,
    )
      .then((res) => {
        if (!alive) return;
        if (res.ok && Array.isArray(res.questions) && res.questions.length > 0) {
          setMiniExamQuestions(res.questions.slice(0, 5));
          if (res.title) setMiniExamTitle(res.title);
        }
      })
      .catch(() => {
        // Fallback bank already loaded
      });
    return () => {
      alive = false;
    };
  }, [grade]);

  const miniScore = useMemo(() => {
    if (!quizSubmitted) return undefined;
    let correct = 0;
    for (const q of miniExamQuestions) {
      if (answers[q.id] === q.correctKey) correct += 1;
    }
    return correct;
  }, [quizSubmitted, miniExamQuestions, answers]);

  const plan = useMemo(
    () =>
      matchDiagnosticPlan(
        {
          grade,
          schoolId,
          goal,
          miniTestScore: miniScore,
          miniTestTotal: quizSubmitted ? miniExamQuestions.length : undefined,
        },
        { courses, campuses, schools: mergedSchools, pricingRules },
      ),
    [grade, schoolId, goal, miniScore, quizSubmitted, miniExamQuestions.length, courses, campuses, mergedSchools, pricingRules],
  );

  const chosenSlot =
    plan.recommendedSlots.find((s) => s.id === selectedSlotId) || plan.recommendedSlots[0];

  async function handleCopyZaloMessage() {
    try {
      await navigator.clipboard?.writeText(plan.zaloMessage);
      setCopiedZalo(true);
      window.setTimeout(() => setCopiedZalo(false), 2600);
    } catch {
      // ignore clipboard fallback
    }
  }

  async function handleSubmitLead(e: React.FormEvent) {
    e.preventDefault();
    setLeadError('');
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length < 9) {
      setLeadError('Vui lòng nhập số điện thoại Zalo hợp lệ (9–11 chữ số).');
      return;
    }
    setSubmittingLead(true);
    try {
      const attr = readCapturedAttribution();
      const res = await apiRequest<{ ok: boolean; trackingCode?: string }>(
        '/api/v1/unified-leads',
        {
          method: 'POST',
          body: JSON.stringify({
            source: 'DIAGNOSTIC_60S_FUNNEL',
            applicantRole: 'PARENT',
            parentName: parentName.trim() || `Phụ huynh lớp ${grade}`,
            phone: cleanPhone,
            grade,
            level: plan.level,
            school: plan.schoolName,
            campus: chosenSlot?.campusCode || 'CS1',
            courseId: plan.matchedCourse?.id,
            estimatedMonthlyFee: plan.tuition.monthlyTuition,
            preferredTestSlot: chosenSlot?.label,
            note: plan.zaloMessage,
            diagnosticSummary: plan.diagnosticSummary,
            referralCode: attr.referralCode,
            utmSource: attr.utmSource || 'homepage_diagnostic_60s',
            utmCampaign: attr.utmCampaign || 'phase3_cro_funnel',
          }),
        },
      );
      setTrackingCode(res.trackingCode || `NT-${grade}LX`);
      await handleCopyZaloMessage();
    } catch (err) {
      setLeadError(
        err instanceof Error
          ? err.message
          : 'Không thể gửi đăng ký lúc này. Phụ huynh có thể nhấn mở Zalo Cô Mẫn trực tiếp.',
      );
    } finally {
      setSubmittingLead(false);
    }
  }

  return (
    <section
      id="chan-doan-60s"
      className="scroll-mt-20 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-4"
    >
      <div className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="bg-[#0F2942] px-5 sm:px-8 py-5 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Phễu Chẩn đoán &amp; Xếp lịch 60 giây · Thông tư 29 minh bạch</span>
            </p>
            <h2 className="text-lg sm:text-2xl font-extrabold mt-1">
              Tìm khung giờ khớp lịch trường Long Xuyên &amp; Nhận lộ trình học thử ngay
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {[
              { n: 1 as const, label: '1. Lớp & Trường' },
              { n: 2 as const, label: '2. Lịch & Mini-Test' },
              { n: 3 as const, label: '3. Giữ chỗ Zalo' },
            ].map((item) => (
              <button
                key={item.n}
                type="button"
                onClick={() => setStep(item.n)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                  step === item.n
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/10 text-blue-100 hover:bg-white/20'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 sm:p-8">
          {step === 1 && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-2.5">
                  <label className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <GraduationCap className="w-4 h-4 text-[#0F2942]" />
                    <span>Chọn khối lớp hiện tại của con (Lớp 1 – 12)</span>
                  </label>
                  <div className="grid grid-cols-6 gap-2">
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGrade(g)}
                        className={`min-h-[42px] rounded-xl text-sm font-extrabold border transition-colors cursor-pointer ${
                          grade === g
                            ? 'bg-[#0F2942] border-[#0F2942] text-white shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-blue-50'
                        }`}
                      >
                        Lớp {g}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <label
                    htmlFor="diagnostic-school-select"
                    className="text-xs font-extrabold uppercase tracking-wider text-slate-700"
                  >
                    Trường đang học tại Long Xuyên (để tránh trùng lịch chính khóa)
                  </label>
                  <select
                    id="diagnostic-school-select"
                    value={schoolId}
                    onChange={(e) => setSchoolId(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-bold text-slate-900"
                  >
                    {filteredSchools.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-slate-500">
                    Hệ thống tự động đối chiếu buổi học chính khóa để đề xuất ca trống tại CS1 Mỹ
                    Bình &amp; CS2 Mỹ Xuyên (sĩ số tối đa {plan.tuition.maxGroupSize} em/nhóm).
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Mục tiêu ưu tiên trong học kỳ này
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {DIAGNOSTIC_GOALS.map((g) => {
                    const active = goal === g.code;
                    return (
                      <button
                        key={g.code}
                        type="button"
                        onClick={() => setGoal(g.code)}
                        className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                          active
                            ? 'border-[#0F2942] bg-blue-50/70 ring-2 ring-[#0F2942]/15'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-sm font-extrabold text-slate-950">{g.label}</p>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{g.shortDesc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[46px] px-6 rounded-xl bg-[#0F2942] hover:bg-blue-950 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Xem khung giờ trống &amp; Học phí TT29</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Slot recommendations */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-3">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F2942] flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4 text-amber-600" />
                    <span>Khung giờ trống khớp lịch {plan.schoolName}</span>
                  </p>
                  <div className="space-y-2.5">
                    {plan.recommendedSlots.map((slot) => {
                      const active = chosenSlot?.id === slot.id;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => setSelectedSlotId(slot.id)}
                          className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                            active
                              ? 'bg-white border-[#0F2942] ring-2 ring-[#0F2942]/15'
                              : 'bg-white/80 border-slate-200 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-extrabold text-slate-950">
                              {slot.label}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800">
                              Còn {slot.seatsLeft} chỗ
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-blue-900 mt-1">
                            {slot.campusLabel} · {slot.daysLabel}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">{slot.conflictFreeNote}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Transparent TT29 Tuition */}
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/45 p-4 sm:p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      <span>Học phí công khai theo Thông tư 29</span>
                    </p>
                    <p className="text-xs text-slate-600">{plan.tuition.billingModelLabel}</p>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl sm:text-3xl font-extrabold font-mono-num text-[#0F2942]">
                        {formatVnd(plan.tuition.monthlyTuition)}
                      </span>
                      <span className="text-xs font-bold text-slate-500">/ tháng</span>
                    </div>
                    <p className="text-xs font-semibold text-emerald-800">
                      Ưu đãi đóng năm (-{plan.tuition.annualDiscountPct}%): chỉ còn{' '}
                      <span className="font-mono-num font-extrabold">
                        {formatVnd(plan.tuition.annualMonthlyEffective)}/tháng
                      </span>
                    </p>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed bg-white/85 rounded-xl p-3 border border-emerald-200/80">
                    {plan.tuition.tt29CommitmentText}
                  </p>
                </div>
              </div>

              {/* Optional 5-question Mini-Test */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F2942] flex items-center gap-1.5">
                      <ClipboardCheck className="w-4 h-4 text-amber-600" />
                      <span>{miniExamTitle}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Làm nhanh 5 câu (tùy chọn) để Cô Mẫn xếp đúng nhóm trình độ ngay buổi đầu.
                    </p>
                  </div>
                  {quizSubmitted && typeof miniScore === 'number' && (
                    <span className="px-3 py-1 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-extrabold shrink-0">
                      Kết quả: {miniScore}/{miniExamQuestions.length} câu đúng
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {miniExamQuestions.map((q, idx) => {
                    const picked = answers[q.id];
                    return (
                      <div
                        key={q.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2"
                      >
                        <p className="text-xs font-extrabold text-slate-900">
                          Câu {idx + 1}. {q.stem}
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          {q.options.map((opt) => {
                            const selected = picked === opt.key;
                            const isRight = quizSubmitted && opt.key === q.correctKey;
                            const isWrong = quizSubmitted && selected && opt.key !== q.correctKey;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                disabled={quizSubmitted}
                                onClick={() =>
                                  setAnswers((prev) => ({ ...prev, [q.id]: opt.key }))
                                }
                                className={`px-2.5 py-1.5 rounded-lg border text-left text-xs font-semibold cursor-pointer transition-colors ${
                                  isRight
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : isWrong
                                      ? 'bg-rose-600 border-rose-600 text-white'
                                      : selected
                                        ? 'bg-[#0F2942] border-[#0F2942] text-white'
                                        : 'bg-white border-slate-200 text-slate-700 hover:bg-blue-50'
                                }`}
                              >
                                <span className="font-extrabold mr-1">{opt.key}.</span>
                                {opt.text}
                              </button>
                            );
                          })}
                        </div>
                        {quizSubmitted && (
                          <p className="text-[11px] text-slate-600">{q.explanation}</p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="min-h-[42px] px-4 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    ← Chọn lại lớp/trường
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    {!quizSubmitted && Object.keys(answers).length > 0 && (
                      <button
                        type="button"
                        onClick={() => setQuizSubmitted(true)}
                        className="min-h-[42px] px-4 rounded-xl border border-[#0F2942] text-[#0F2942] hover:bg-blue-50 text-xs font-extrabold cursor-pointer"
                      >
                        Chấm nhanh Mini-Test
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="min-h-[42px] px-5 rounded-xl bg-[#0F2942] hover:bg-blue-950 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Tiếp tục giữ chỗ &amp; Nhắn Zalo Cô Mẫn</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleSubmitLead} className="space-y-4">
                <div>
                  <h3 className="text-base font-extrabold text-slate-950">
                    Lưu hồ sơ giữ chỗ ưu tiên (Sĩ số vàng 6–7 HS)
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Cô Mẫn sẽ xác nhận ca trống trong vòng 15 phút qua Zalo.
                  </p>
                </div>

                {leadError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                    {leadError}
                  </div>
                )}

                {trackingCode ? (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                    <p className="text-sm font-extrabold text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      <span>Đã ghi nhận hồ sơ tư vấn · Mã: {trackingCode}</span>
                    </p>
                    <p className="text-xs text-emerald-800">
                      Nội dung chẩn đoán đã được chép sẵn — Phụ huynh bấm nút Zalo bên cạnh và dán gửi Cô Mẫn ({plan.zaloDisplayPhone}).
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input type="text" value={parentName} onChange={(e) => setParentName(e.target.value)} placeholder="Tên phụ huynh hoặc học sinh" className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900" />
                      <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Số điện thoại Zalo (VD: 09xx...)" className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono-num text-slate-900" />
                    </div>
                    <button type="submit" disabled={submittingLead} className="w-full min-h-[46px] px-5 rounded-xl bg-[#0F2942] hover:bg-blue-950 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60">
                      {submittingLead ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-amber-300" />}
                      <span>Xác nhận giữ chỗ &amp; Chép ngữ cảnh Zalo</span>
                    </button>
                  </>
                )}

                <button type="button" onClick={() => setStep(2)} className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer">
                  ← Quay lại xem khung giờ &amp; Mini-Test
                </button>
              </form>

              <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 sm:p-5 space-y-3">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F2942]">
                  Tin nhắn ngữ cảnh sẵn sàng gửi Cô Mẫn ({plan.zaloDisplayPhone})
                </p>
                <pre className="whitespace-pre-wrap text-xs leading-relaxed text-slate-800 bg-white border border-blue-200 rounded-xl p-3 font-sans">
                  {plan.zaloMessage}
                </pre>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => void handleCopyZaloMessage()} className="min-h-[44px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                    {copiedZalo ? <><Check className="w-4 h-4 text-emerald-600" /><span>Đã chép ngữ cảnh!</span></> : <><Copy className="w-4 h-4" /><span>Chép tin nhắn 1 chạm</span></>}
                  </button>
                  <a href={plan.zaloUrl} target="_blank" rel="noopener noreferrer" onClick={() => void handleCopyZaloMessage()} className="flex-1 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5">
                    <MessageCircle className="w-4 h-4" />
                    <span>Mở Zalo Cô Mẫn ({plan.zaloDisplayPhone})</span>
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
