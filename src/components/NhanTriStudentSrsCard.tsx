import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Flame,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  fetchStudentSrsDue,
  submitStudentSrsReview,
  type SrsDueQuestionItem,
  type SrsDueResponse,
  type SrsReviewResponse,
} from '../services/nhantriExamApi';

interface NhanTriStudentSrsCardProps {
  studentId?: string;
  refreshKey?: number;
  highlightRemedialQr?: boolean;
}

export const NhanTriStudentSrsCard: React.FC<NhanTriStudentSrsCardProps> = ({
  studentId,
  refreshKey = 0,
  highlightRemedialQr = false,
}) => {
  const cleanStudentId = (studentId || '').trim();
  const [data, setData] = useState<SrsDueResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [includeUpcoming, setIncludeUpcoming] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(highlightRemedialQr);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answerDraft, setAnswerDraft] = useState<unknown>('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewResult, setReviewResult] = useState<SrsReviewResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const loadDue = useCallback(
    async (withUpcoming: boolean) => {
      if (!cleanStudentId || cleanStudentId === 'guest') {
        setData(null);
        return;
      }
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await fetchStudentSrsDue(cleanStudentId, {
          limit: 5,
          includeUpcoming: withUpcoming,
        });
        setData(res);
        setCurrentIdx(0);
        setAnswerDraft('');
        setReviewResult(null);
      } catch {
        setData(null);
      } finally {
        setLoading(false);
      }
    },
    [cleanStudentId],
  );

  useEffect(() => {
    void loadDue(includeUpcoming);
  }, [loadDue, includeUpcoming, refreshKey]);

  if (!cleanStudentId || cleanStudentId === 'guest') return null;
  if (!loading && (!data || (data.totalActive === 0 && data.masteredCount === 0))) return null;

  const items: SrsDueQuestionItem[] = data?.items || [];
  const activeItem = items[currentIdx] || null;
  const dueCount = data?.dueToday ?? 0;
  const upcomingCount = data?.upcomingCount ?? 0;
  const masteredCount = data?.masteredCount ?? 0;

  async function handleCheckAnswer() {
    if (!activeItem || submitting) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await submitStudentSrsReview({
        studentId: cleanStudentId,
        questionId: activeItem.questionId,
        answer: answerDraft,
      });
      setReviewResult(res);
      setData((prev) =>
        prev
          ? {
              ...prev,
              masteredCount: res.mastered ? prev.masteredCount + 1 : prev.masteredCount,
            }
          : prev,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chấm câu ôn tập lúc này.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleNextQuestion() {
    setReviewResult(null);
    setAnswerDraft('');
    if (currentIdx + 1 < items.length) {
      setCurrentIdx((prev) => prev + 1);
    } else {
      void loadDue(includeUpcoming);
    }
  }

  const qType = String(activeItem?.question.type || 'mcq').toLowerCase();
  const isTrueFalse = qType === 'true_false' || qType === 'tf';
  const isShort = qType === 'short_answer' || qType === 'numeric';
  const displayedStreak = reviewResult ? reviewResult.correctStreak : (activeItem?.correctStreak ?? 0);
  const streakPercent = Math.min(100, Math.round((displayedStreak / 3) * 100));

  return (
    <section className="rounded-2xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50/90 via-white to-sky-50/70 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-800 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-600" />
            <span>Sổ Câu Sai Thông Minh · Lặp Lại Ngắt Quãng (Leitner SRS)</span>
          </p>
          <h4 className="text-base sm:text-lg font-extrabold text-slate-950">
            Gỡ {Math.max(1, Math.min(5, dueCount || items.length || 5))} câu sai đến hạn hôm nay (5 phút)
          </h4>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-lg bg-rose-100 text-rose-900 font-bold font-mono-num">
              Đến hạn hôm nay: {dueCount}
            </span>
            {upcomingCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 font-bold font-mono-num">
                Hẹn ôn sắp tới: {upcomingCount}
              </span>
            )}
            <span className="px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-900 font-bold font-mono-num inline-flex items-center gap-1">
              <Award className="w-3.5 h-3.5" />
              Đã gỡ sạch: {masteredCount} câu
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {items.length > 0 ? (
            <button
              type="button"
              onClick={() => setSessionOpen((v) => !v)}
              className="min-h-[42px] px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{sessionOpen ? 'Thu gọn thẻ ôn' : `Bắt đầu gỡ (${items.length} câu)`}</span>
            </button>
          ) : upcomingCount > 0 ? (
            <button
              type="button"
              onClick={() => {
                setIncludeUpcoming(true);
                setSessionOpen(true);
              }}
              className="min-h-[42px] px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Ôn trước ngay ({Math.min(5, upcomingCount)} câu)</span>
            </button>
          ) : (
            <span className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              Hôm nay em đã sạch câu sai!
            </span>
          )}
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-600 py-2">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-700" />
          <span>Đang tải danh sách câu sai cần ôn...</span>
        </div>
      )}

      {errorMsg && (
        <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
          {errorMsg}
        </p>
      )}

      {sessionOpen && activeItem && (
        <div className="bg-white border border-indigo-100 rounded-2xl p-4 space-y-3.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-md bg-indigo-900 text-white font-bold font-mono-num">
                Câu {currentIdx + 1}/{items.length}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-bold">
                {activeItem.topic}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-bold font-mono-num">
                Hộp #{reviewResult ? reviewResult.boxLevel : activeItem.boxLevel} · Sai{' '}
                {reviewResult ? reviewResult.wrongCount : activeItem.wrongCount} lần
              </span>
            </div>
            <div className="flex items-center gap-2 min-w-[170px]">
              <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
                Chuỗi đúng: <strong className="font-mono-num text-emerald-700">{displayedStreak}/3</strong>
              </span>
              <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-300"
                  style={{ width: `${streakPercent}%` }}
                />
              </div>
            </div>
          </div>

          <div className="text-sm font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
            {activeItem.question.stem}
          </div>

          {activeItem.question.mediaUrls?.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {activeItem.question.mediaUrls.map((src, idx) => (
                <img
                  key={`${activeItem.questionId}_m_${idx}`}
                  src={src}
                  alt={`Minh họa câu ${currentIdx + 1}`}
                  className="max-h-48 rounded-xl border border-slate-200 object-contain"
                />
              ))}
            </div>
          )}

          {isShort ? (
            <input
              type="text"
              disabled={Boolean(reviewResult)}
              value={typeof answerDraft === 'string' ? answerDraft : ''}
              onChange={(e) => setAnswerDraft(e.target.value)}
              placeholder="Nhập đáp án ngắn của em..."
              className="w-full min-h-[44px] px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-indigo-700"
            />
          ) : isTrueFalse ? (
            <div className="space-y-2">
              {activeItem.question.options.map((opt) => {
                const map = (answerDraft && typeof answerDraft === 'object' ? answerDraft : {}) as Record<
                  string,
                  string
                >;
                const chosen = map[opt.key] || '';
                return (
                  <div
                    key={opt.key}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70"
                  >
                    <p className="text-xs text-slate-800">
                      <strong className="mr-1.5 text-indigo-900">{opt.key})</strong>
                      {opt.text}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {(['T', 'F'] as const).map((flag) => (
                        <button
                          key={flag}
                          type="button"
                          disabled={Boolean(reviewResult)}
                          onClick={() => setAnswerDraft({ ...map, [opt.key]: flag })}
                          className={`min-h-[36px] px-3 rounded-lg text-xs font-extrabold cursor-pointer ${
                            chosen === flag
                              ? flag === 'T'
                                ? 'bg-emerald-700 text-white'
                                : 'bg-rose-700 text-white'
                              : 'bg-white border border-slate-300 text-slate-700'
                          }`}
                        >
                          {flag === 'T' ? 'Đúng' : 'Sai'}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeItem.question.options.map((opt) => {
                const selected = String(answerDraft || '').toUpperCase() === opt.key.toUpperCase();
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={Boolean(reviewResult)}
                    onClick={() => setAnswerDraft(opt.key)}
                    className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold flex items-start gap-2 cursor-pointer transition-colors ${
                      selected
                        ? 'border-indigo-700 bg-indigo-50 text-indigo-950'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-md bg-white border border-slate-300 flex items-center justify-center font-extrabold text-indigo-900 shrink-0">
                      {opt.key}
                    </span>
                    <span className="pt-0.5">{opt.text}</span>
                  </button>
                );
              })}
            </div>
          )}

          {reviewResult && (
            <div
              className={`rounded-xl p-3.5 border text-xs space-y-1 ${
                reviewResult.isCorrect
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border-rose-200 text-rose-950'
              }`}
            >
              <p className="font-extrabold flex items-center gap-1.5">
                {reviewResult.isCorrect ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-700" />
                )}
                <span>
                  {reviewResult.mastered
                    ? 'Xuất sắc! Em đã đúng 3 lần liên tiếp và gỡ sạch câu này khỏi sổ câu sai.'
                    : reviewResult.isCorrect
                      ? `Chính xác! Chuyển lên Hộp #${reviewResult.boxLevel} (Chuỗi đúng ${reviewResult.correctStreak}/3).`
                      : `Chưa chính xác (Đáp án đúng: ${reviewResult.correctAnswer || '—'}). Hệ thống giữ ở Hộp #1 để nhắc lại ngày mai.`}
                </span>
              </p>
              {reviewResult.explanation && (
                <p className="text-slate-700 pt-1 whitespace-pre-line">{reviewResult.explanation}</p>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            {!reviewResult ? (
              <button
                type="button"
                disabled={submitting || !answerDraft}
                onClick={() => void handleCheckAnswer()}
                className="min-h-[42px] px-5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>Kiểm tra &amp; Cập nhật SRS</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNextQuestion}
                className="min-h-[42px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{currentIdx + 1 < items.length ? 'Câu tiếp theo' : 'Hoàn thành lượt ôn'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
