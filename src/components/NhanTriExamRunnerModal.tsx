import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Loader2,
  NotebookPen,
  Send,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import {
  submitNhanTriExam,
  type NhanTriCuratedExam,
  type NhanTriGradeBreakdownItem,
  type NhanTriSubmitExamResponse,
} from '../services/nhantriExamApi';
import {
  formatTksSubjectLabel,
  isTrustedTksEmbedUrl,
  rewriteLegacyTksUrl,
} from '../services/tksExamNormalizer';
import { ExamDraftBanner } from './exam/ExamDraftBanner';
import { ExamResultInsightPanel } from './exam/ExamResultInsightPanel';
import { useExamDraftAutoSave, type ExamDraftPayload } from './exam/useExamDraftAutoSave';

const SmartScratchpadDrawer = lazy(() =>
  import('./exam/SmartScratchpadDrawer').then((m) => ({ default: m.SmartScratchpadDrawer })),
);
const NationalCalculatorModal = lazy(() =>
  import('./exam/NationalCalculatorModal').then((m) => ({ default: m.NationalCalculatorModal })),
);

interface NhanTriExamRunnerModalProps {
  exam: NhanTriCuratedExam | null;
  studentId?: string;
  studentName?: string;
  className?: string;
  isGuest?: boolean;
  availableExams?: NhanTriCuratedExam[];
  generatingRemedial?: boolean;
  onGenerateRemedial?: (attemptId: string) => void;
  onSelectNextExam?: (nextExam: NhanTriCuratedExam) => void;
  onOpenRegistration?: (prefillNote: string) => void;
  onClose: () => void;
  onOpenHybridCbt?: (exam: NhanTriCuratedExam) => void;
}

export const NhanTriExamRunnerModal: React.FC<NhanTriExamRunnerModalProps> = ({
  exam,
  studentId,
  studentName,
  className,
  isGuest,
  availableExams = [],
  generatingRemedial = false,
  onGenerateRemedial,
  onSelectNextExam,
  onOpenRegistration,
  onClose,
  onOpenHybridCbt,
}) => {
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [flaggedQuestionIds, setFlaggedQuestionIds] = useState<string[]>([]);
  const [scratchpadNotes, setScratchpadNotes] = useState<Record<string, string>>({});
  const [scratchpadImageDataUrl, setScratchpadImageDataUrl] = useState<string | null>(null);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<NhanTriSubmitExamResponse | null>(null);
  const autoSubmittedRef = useRef(false);
  const effectiveIsGuest = isGuest !== undefined ? isGuest : !studentId || studentId === 'guest';

  useEffect(() => {
    if (!exam) return;
    setAnswers({});
    setFlaggedQuestionIds([]);
    setScratchpadNotes({});
    setScratchpadImageDataUrl(null);
    setScratchpadOpen(false);
    setCalcOpen(false);
    setSecondsLeft(Math.max(5, exam.durationMinutes) * 60);
    setTabSwitchCount(0);
    setSubmitting(false);
    setErrorMsg('');
    setResult(null);
    autoSubmittedRef.current = false;
  }, [exam]);

  const handleRestoreDraft = useCallback((draft: ExamDraftPayload) => {
    setAnswers(draft.answers || {});
    setFlaggedQuestionIds(draft.flaggedQuestionIds || []);
    setScratchpadNotes(draft.scratchpadNotes || {});
    setScratchpadImageDataUrl(draft.scratchpadImageDataUrl || null);
    if (draft.remainingSeconds > 0) setSecondsLeft(draft.remainingSeconds);
  }, []);

  const { pendingDraft, lastSavedAt, acceptDraft, discardDraft, clearDraft } = useExamDraftAutoSave({
    examId: exam?.id || null,
    studentId,
    submitted: Boolean(result),
    answers,
    flaggedQuestionIds,
    scratchpadNotes,
    scratchpadImageDataUrl,
    remainingSeconds: secondsLeft,
    onRestore: handleRestoreDraft,
  });

  useEffect(() => {
    if (!exam || result) return;
    if (secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [exam, result, secondsLeft]);

  useEffect(() => {
    if (!exam || exam.usageMode !== 'test' || result) return;
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        setTabSwitchCount((prev) => prev + 1);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [exam, result]);

  const breakdownMap = useMemo(() => {
    const map = new Map<string, NhanTriGradeBreakdownItem>();
    for (const item of result?.breakdown || []) {
      map.set(item.questionId, item);
    }
    return map;
  }, [result]);

  async function handleSubmit() {
    if (!exam || submitting || result) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await submitNhanTriExam(exam.id, {
        answers,
        studentId,
        studentName,
        className,
        tabSwitchCount,
      });
      setResult(res);
      clearDraft();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể nộp bài lúc này.');
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (exam && exam.usageMode === 'test' && secondsLeft === 0 && !result && !submitting && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      void handleSubmit();
    }
  }, [exam, secondsLeft, result, submitting]);

  if (!exam) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const resolvedEmbedUrl = rewriteLegacyTksUrl(exam.embedRoomUrl);
  const hasCbtEmbed = isTrustedTksEmbedUrl(resolvedEmbedUrl);
  const totalInteractive =
    exam.sections.part1_mcq.length +
    exam.sections.part2_true_false.length +
    exam.sections.part3_short_answer.length +
    exam.sections.other.length;

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white w-full max-w-4xl max-h-[94dvh] rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
        {/* Top Bar */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span
                className={`px-2 py-0.5 rounded-md ${
                  exam.usageMode === 'test' ? 'bg-rose-500 text-white' : 'bg-emerald-500 text-slate-950'
                }`}
              >
                {exam.usageMode === 'test' ? 'BÀI KIỂM THỬ' : 'KHO THỰC HÀNH'}
              </span>
              <span className="text-slate-300">
                {formatTksSubjectLabel(exam.subject)} · Khối {exam.grade}
              </span>
            </div>
            <h2 className="text-sm sm:text-base font-extrabold truncate mt-0.5">
              {exam.customTitle || exam.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`px-3 py-1.5 rounded-xl font-mono-num text-xs font-extrabold inline-flex items-center gap-1.5 ${
                secondsLeft <= 180 && !result ? 'bg-rose-600 text-white' : 'bg-white/10 text-amber-300'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {formattedTime}
            </span>
            {hasCbtEmbed && onOpenHybridCbt && (
              <button
                type="button"
                onClick={() => onOpenHybridCbt(exam)}
                className="min-h-[38px] px-3 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Phòng thi CBT</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng đề thi"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-white/10 hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Floating Workbench Bar (Scratchpad + 3 National Calculators + Auto-Save) */}
        <div className="px-4 sm:px-6 py-2 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScratchpadOpen((v) => !v)}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer border ${
                scratchpadOpen
                  ? 'bg-blue-900 border-blue-900 text-white'
                  : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
              }`}
            >
              <NotebookPen className="w-3.5 h-3.5" />
              <span>Giấy nháp</span>
            </button>
            <button
              type="button"
              onClick={() => setCalcOpen((v) => !v)}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer border ${
                calcOpen
                  ? 'bg-amber-400 border-amber-500 text-slate-950'
                  : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Máy tính (580 / 880 / 680)</span>
            </button>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
            {flaggedQuestionIds.length > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold inline-flex items-center gap-1">
                <Flag className="w-3 h-3" />
                Đánh dấu: {flaggedQuestionIds.length}
              </span>
            )}
            {lastSavedAt && !result && (
              <span className="font-mono-num">
                Đã lưu tạm {new Date(lastSavedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 bg-slate-50">
          {!result && (
            <ExamDraftBanner
              draft={pendingDraft}
              totalQuestions={totalInteractive}
              onContinue={acceptDraft}
              onRestart={discardDraft}
            />
          )}

          {exam.teacherNote && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-950">
              <strong className="font-extrabold">Dặn dò của giáo viên Nhân Trí:</strong> {exam.teacherNote}
            </div>
          )}

          {exam.usageMode === 'test' && tabSwitchCount > 0 && !result && (
            <div
              className={`rounded-xl p-3.5 text-xs font-semibold border flex items-start gap-2.5 ${
                exam.tabSwitchLimit && exam.tabSwitchLimit > 0 && tabSwitchCount >= exam.tabSwitchLimit
                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold">
                  Hệ thống ghi nhận bạn vừa rời màn hình làm bài ({tabSwitchCount}
                  {exam.tabSwitchLimit && exam.tabSwitchLimit > 0 ? `/${exam.tabSwitchLimit}` : ''} lần).
                </p>
                <p className="mt-0.5 font-normal">
                  Số lần chuyển tab sẽ được lưu kèm bài nộp để giáo viên đối chiếu tính trung thực khi chấm điểm.
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs font-semibold text-rose-900">
              {errorMsg}
            </div>
          )}

          {result && (
            <ExamResultInsightPanel
              exam={exam}
              result={result}
              isGuest={effectiveIsGuest}
              availableExams={availableExams}
              generatingRemedial={generatingRemedial}
              onGenerateRemedial={onGenerateRemedial}
              onSelectNextExam={onSelectNextExam}
              onOpenRegistration={onOpenRegistration}
            />
          )}

          {totalInteractive === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
              <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
              <p className="text-sm font-bold text-slate-900">
                Đề thi này thuộc Kho Đề PDF chuẩn cấu trúc BGD 2025 của Trung Tâm Nhân Trí.
              </p>
              {resolvedEmbedUrl && /^https?:\/\//i.test(resolvedEmbedUrl) ? (
                <a href={resolvedEmbedUrl} target="_blank" rel="noopener noreferrer" className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-2">
                  <ExternalLink className="w-4 h-4" /><span>Mở bản PDF đề thi ngay</span>
                </a>
              ) : hasCbtEmbed && onOpenHybridCbt ? (
                <button type="button" onClick={() => onOpenHybridCbt(exam)} className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
                  <ExternalLink className="w-4 h-4" /><span>Mở đề thi trực tuyến</span>
                </button>
              ) : null}
            </div>
          ) : (
            <>
              {/* Part I: MCQ */}
              {exam.sections.part1_mcq.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-blue-900">
                    Phần I. Câu trắc nghiệm nhiều phương án lựa chọn ({exam.sections.part1_mcq.length} câu)
                  </h3>
                  {exam.sections.part1_mcq.map((q, idx) => {
                    const fb = breakdownMap.get(q.id);
                    const picked = String(answers[q.id] ?? '');
                    return (
                      <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                        <p className="text-sm font-bold text-slate-950 whitespace-pre-line">
                          <span className="font-mono-num text-blue-900 mr-1.5">Câu {idx + 1}.</span>
                          {q.stem}
                        </p>
                        {q.mediaUrls.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {q.mediaUrls.map((url, mIdx) => (
                              <img
                                key={mIdx}
                                src={url}
                                alt={`Hình minh họa câu ${idx + 1}`}
                                loading="lazy"
                                className="max-h-56 rounded-lg border border-slate-200 object-contain"
                              />
                            ))}
                          </div>
                        )}
                        <div className="grid sm:grid-cols-2 gap-2">
                          {q.options.map((opt) => {
                            const isPicked = picked === opt.key;
                            const isRightKey = fb && fb.correctAnswer === opt.key.toUpperCase();
                            let cls = 'border-slate-200 bg-white text-slate-800 hover:border-blue-400';
                            if (fb) {
                              if (isRightKey) cls = 'border-emerald-500 bg-emerald-50 text-emerald-950 font-bold';
                              else if (isPicked && !fb.isCorrect) cls = 'border-rose-400 bg-rose-50 text-rose-900';
                            } else if (isPicked) {
                              cls = 'border-blue-900 bg-blue-50 text-blue-950 font-bold';
                            }
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                disabled={Boolean(result)}
                                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.key }))}
                                className={`min-h-[42px] text-left px-3.5 py-2 rounded-xl border text-xs transition-colors cursor-pointer disabled:cursor-default ${cls}`}
                              >
                                <span className="font-mono-num font-extrabold mr-2">{opt.key}.</span>
                                <span>{opt.text}</span>
                              </button>
                            );
                          })}
                        </div>
                        {fb && (
                          <div className="pt-2 border-t border-slate-100 text-xs flex items-start gap-2">
                            {fb.isCorrect ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            )}
                            <div className="space-y-1 text-slate-700">
                              <p className="font-bold">
                                Đáp án đúng: <span className="text-emerald-800">{fb.correctAnswer || '—'}</span>
                              </p>
                              {fb.explanation && <p className="whitespace-pre-line">{fb.explanation}</p>}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Part II: True / False */}
              {exam.sections.part2_true_false.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                    Phần II. Câu trắc nghiệm Đúng / Sai — Chấm lũy tiến BGD 2025 ({exam.sections.part2_true_false.length} câu)
                  </h3>
                  {exam.sections.part2_true_false.map((q, idx) => {
                    const fb = breakdownMap.get(q.id);
                    const subMap = ((answers[q.id] && typeof answers[q.id] === 'object' ? answers[q.id] : {}) as Record<
                      string,
                      string
                    >);
                    return (
                      <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                        <p className="text-sm font-bold text-slate-950 whitespace-pre-line">
                          <span className="font-mono-num text-indigo-900 mr-1.5">Câu {idx + 1}.</span>
                          {q.stem}
                        </p>
                        <div className="space-y-2">
                          {q.options.map((opt) => {
                            const val = subMap[opt.key] || '';
                            return (
                              <div
                                key={opt.key}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/60"
                              >
                                <p className="text-xs text-slate-800">
                                  <strong className="font-mono-num mr-1.5">{opt.key})</strong>
                                  {opt.text}
                                </p>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {(['T', 'F'] as const).map((choice) => (
                                    <button
                                      key={choice}
                                      type="button"
                                      disabled={Boolean(result)}
                                      onClick={() =>
                                        setAnswers((prev) => ({
                                          ...prev,
                                          [q.id]: { ...subMap, [opt.key]: choice },
                                        }))
                                      }
                                      className={`min-h-[36px] px-3 rounded-lg text-xs font-bold border cursor-pointer disabled:cursor-default ${
                                        val === choice
                                          ? choice === 'T'
                                            ? 'bg-emerald-700 border-emerald-700 text-white'
                                            : 'bg-rose-700 border-rose-700 text-white'
                                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                      }`}
                                    >
                                      {choice === 'T' ? 'Đúng' : 'Sai'}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        {fb && (
                          <div className="pt-2 border-t border-slate-100 text-xs text-slate-700 space-y-1">
                            <p className="font-bold">
                              Điểm phần này: <span className="font-mono-num text-blue-900">{fb.earnedPoints}/{fb.maxPoints}</span> · Đáp án: <span className="text-emerald-800">{fb.correctAnswer}</span>
                            </p>
                            {fb.explanation && <p className="whitespace-pre-line">{fb.explanation}</p>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Part III: Short Answer */}
              {exam.sections.part3_short_answer.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                    Phần III. Câu trắc nghiệm trả lời ngắn ({exam.sections.part3_short_answer.length} câu)
                  </h3>
                  {exam.sections.part3_short_answer.map((q, idx) => {
                    const fb = breakdownMap.get(q.id);
                    return (
                      <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                        <p className="text-sm font-bold text-slate-950 whitespace-pre-line">
                          <span className="font-mono-num text-amber-900 mr-1.5">Câu {idx + 1}.</span>
                          {q.stem}
                        </p>
                        <input
                          type="text"
                          disabled={Boolean(result)}
                          value={String(answers[q.id] ?? '')}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          placeholder="Nhập đáp số ngắn (vd: 4 hoặc 12.5)..."
                          className="w-full max-w-xs min-h-[42px] px-3 text-sm font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-blue-700 disabled:opacity-75"
                        />
                        {fb && (
                          <div className="pt-2 border-t border-slate-100 text-xs text-slate-700 space-y-1">
                            <p className="font-bold">
                              {fb.isCorrect ? 'Chính xác' : 'Chưa khớp'} · Đáp án chuẩn:{' '}
                              <span className="font-mono-num text-emerald-800">{fb.correctAnswer}</span>
                            </p>
                            {fb.explanation && <p className="whitespace-pre-line">{fb.explanation}</p>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom Action Bar */}
        <div className="px-4 sm:px-6 py-3.5 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-600">
            {result
              ? `Điểm tự động: ${result.autoScore.toFixed(2)}/10`
              : `Đã trả lời ${Object.keys(answers).length}/${totalInteractive} câu hỏi`}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
            >
              {result ? 'Đóng' : 'Thoát'}
            </button>
            {!result && totalInteractive > 0 && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="min-h-[42px] px-5 rounded-xl text-xs font-extrabold bg-blue-900 hover:bg-blue-800 text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>Nộp bài &amp; Chấm điểm</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {scratchpadOpen && (
        <Suspense fallback={null}>
          <SmartScratchpadDrawer
            open={scratchpadOpen}
            onClose={() => setScratchpadOpen(false)}
            questions={[
              ...exam.sections.part1_mcq.map((q, i) => ({ id: q.id, label: `Phần I · Câu ${i + 1}` })),
              ...exam.sections.part2_true_false.map((q, i) => ({ id: q.id, label: `Phần II · Câu ${i + 1}` })),
              ...exam.sections.part3_short_answer.map((q, i) => ({ id: q.id, label: `Phần III · Câu ${i + 1}` })),
            ]}
            notesByQuestionId={scratchpadNotes}
            onChangeNote={(qId, text) => setScratchpadNotes((prev) => ({ ...prev, [qId]: text }))}
            initialImageDataUrl={scratchpadImageDataUrl}
            onImageChange={setScratchpadImageDataUrl}
          />
        </Suspense>
      )}

      {calcOpen && (
        <Suspense fallback={null}>
          <NationalCalculatorModal open={calcOpen} onClose={() => setCalcOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};
