import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  checkPublicMiniExam,
  fetchPublicMiniExam,
  type PublicMiniExamCheckResult,
  type PublicMiniExamPayload,
} from '../services/nhantriExamApi';
import { formatTksSubjectLabel } from '../services/tksExamNormalizer';

export interface MiniExamRoadmapClaimPayload {
  examId: string;
  title: string;
  subject: string;
  subjectLabel: string;
  grade: number;
  score: number;
  total: number;
  levelLabel: string;
  weakTopics: string[];
  summaryText: string;
  recommendedAction: string;
  articleSlug?: string;
}

export interface MiniExamEmbedWidgetProps {
  examId: string;
  limit?: number;
  label?: string;
  slug?: string;
  onClaimRoadmap?: (payload: MiniExamRoadmapClaimPayload) => void;
}

export const MiniExamEmbedWidget: React.FC<MiniExamEmbedWidgetProps> = ({
  examId,
  limit = 5,
  label,
  slug,
  onClaimRoadmap,
}) => {
  const safeLimit = Math.max(1, Math.min(10, Number(limit) || 5));
  const [data, setData] = useState<PublicMiniExamPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<PublicMiniExamCheckResult | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setResult(null);
    setAnswers({});
    fetchPublicMiniExam(examId, safeLimit)
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Không tải được đề chẩn đoán nhanh.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [examId, safeLimit]);

  async function handleCheck() {
    if (!data || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const checked = await checkPublicMiniExam(data.examId, answers, safeLimit);
      setResult(checked);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể chấm bài lúc này.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleRetry() {
    setAnswers({});
    setResult(null);
    setError('');
  }

  function handleClaim() {
    if (!result || !onClaimRoadmap) return;
    const subjectLabel = formatTksSubjectLabel(result.subject);
    const weakText =
      result.weakTopics.length > 0 ? ` · Cần ôn lại: ${result.weakTopics.join(', ')}` : '';
    const summaryText = `Mini-Exam "${result.title}": ${result.score}/${result.total} (${result.levelLabel})${weakText}`;
    onClaimRoadmap({
      examId: result.examId,
      title: result.title,
      subject: result.subject,
      subjectLabel,
      grade: result.grade,
      score: result.score,
      total: result.total,
      levelLabel: result.levelLabel,
      weakTopics: result.weakTopics,
      summaryText,
      recommendedAction: result.recommendedAction,
      articleSlug: slug,
    });
  }

  if (loading) {
    return (
      <aside className="my-5 rounded-2xl border border-blue-200 bg-slate-50 p-5 text-xs text-slate-600 flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-blue-800" />
        <span>Đang tải bài chẩn đoán nhanh {safeLimit} câu...</span>
      </aside>
    );
  }

  if (!data || data.questions.length === 0) {
    return null;
  }

  const answeredCount = Object.keys(answers).length;
  const heading = label || `Chẩn đoán nhanh ${data.questions.length} câu — ${data.title}`;

  return (
    <aside className="my-6 overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm">
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 px-5 py-4 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-300">
            <Target className="h-3.5 w-3.5" />
            <span>CHẨN ĐOÁN NHANH ZERO-LLM · {formatTksSubjectLabel(data.subject)} KHỐI {data.grade}</span>
          </span>
          <span className="font-mono-num text-[11px] font-bold text-blue-200">
            {answeredCount}/{data.questions.length} câu đã chọn
          </span>
        </div>
        <h4 className="mt-1.5 text-base font-extrabold leading-snug">{heading}</h4>
        <p className="mt-0.5 text-xs text-blue-100/90">
          Thử sức nhanh trong 3–5 phút để phát hiện lỗ hổng kiến thức trọng tâm và nhận gợi ý lộ trình ôn tập.
        </p>
      </div>

      <div className="p-4 sm:p-5 space-y-4 bg-slate-50/70">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900">
            {error}
          </div>
        )}

        {result && (
          <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-blue-50 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                  Kết quả chẩn đoán tức thì
                </p>
                <p className="mt-1 text-2xl font-extrabold font-mono-num text-blue-950">
                  {result.score}/{result.total} câu đúng{' '}
                  <span className="text-sm font-bold text-emerald-700">({result.levelLabel})</span>
                </p>
              </div>
              <button
                type="button"
                onClick={handleRetry}
                className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Làm lại</span>
              </button>
            </div>

            {result.weakTopics.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-bold text-rose-900">Chuyên đề cần ôn bù ngay:</p>
                <div className="flex flex-wrap gap-1.5">
                  {result.weakTopics.map((topic) => (
                    <span
                      key={topic}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-900"
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <p className="text-xs leading-relaxed text-slate-700">{result.recommendedAction}</p>

            {onClaimRoadmap && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleClaim}
                  className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Nhận lộ trình bù lỗ hổng &amp; tư vấn lịch học</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        <div className="space-y-3">
          {data.questions.map((q, idx) => {
            const picked = answers[q.id] || '';
            return (
              <div key={q.id} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-xs sm:text-sm font-bold text-slate-950 whitespace-pre-line">
                    <span className="font-mono-num text-blue-900 mr-1.5">Câu {idx + 1}.</span>
                    {q.stem}
                  </p>
                  {q.topic && (
                    <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      {q.topic}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt) => {
                    const active = picked === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={Boolean(result)}
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.key }))}
                        className={`min-h-[40px] rounded-xl border px-3 py-2 text-left text-xs transition-colors cursor-pointer disabled:cursor-default ${
                          active
                            ? 'border-blue-900 bg-blue-50 font-bold text-blue-950'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-blue-300'
                        }`}
                      >
                        <span className="font-mono-num font-extrabold mr-1.5">{opt.key}.</span>
                        <span>{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {!result && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Chấm tự động tại Edge — không yêu cầu đăng nhập.</span>
            </p>
            <button
              type="button"
              disabled={submitting || answeredCount === 0}
              onClick={handleCheck}
              className="min-h-[42px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardCheck className="w-4 h-4" />}
              <span>Chấm điểm &amp; Xem lỗ hổng</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
