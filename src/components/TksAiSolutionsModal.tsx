import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getAiSolutionsByExam,
  getExamDetail,
  type TksAiSolutionItem,
  type TksNormalizedExam,
  type TksQuestionItem,
} from '../services/tksLibraryClient';

export interface TksAiSolutionsModalProps {
  exam: TksNormalizedExam | null;
  onClose: () => void;
  onStartCbt: (exam: TksNormalizedExam) => void;
}

const SECTION_META: Array<{
  key: keyof TksNormalizedExam['sections'];
  title: string;
}> = [
  { key: 'part1_mcq', title: 'Phần I · Trắc nghiệm nhiều lựa chọn' },
  { key: 'part2_true_false', title: 'Phần II · Câu hỏi Đúng / Sai' },
  { key: 'part3_short_answer', title: 'Phần III · Trả lời ngắn / Điền số' },
  { key: 'other', title: 'Phần khác / Tự luận' },
];

export const TksAiSolutionsModal: React.FC<TksAiSolutionsModalProps> = ({
  exam,
  onClose,
  onStartCbt,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<TksNormalizedExam | null>(null);
  const [solutions, setSolutions] = useState<TksAiSolutionItem[]>([]);

  const loadData = useCallback(async (target: TksNormalizedExam) => {
    setLoading(true);
    setError('');
    try {
      const [detailRes, solRes] = await Promise.allSettled([
        getExamDetail(target.sourceExamId),
        getAiSolutionsByExam(target.sourceExamId),
      ]);
      if (detailRes.status === 'fulfilled') {
        setDetail(detailRes.value);
      } else {
        setDetail(target);
      }
      if (solRes.status === 'fulfilled') {
        setSolutions(solRes.value);
      } else if (detailRes.status === 'rejected') {
        throw solRes.reason;
      } else {
        setSolutions([]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải ma trận câu hỏi & hướng dẫn giải lúc này.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!exam) return;
    setDetail(exam);
    setSolutions([]);
    void loadData(exam);
  }, [exam, loadData]);

  useEffect(() => {
    if (!exam) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exam, onClose]);

  if (!exam) return null;

  const activeExam = detail || exam;
  const solutionByQuestionId = new Map<string, TksAiSolutionItem>();
  solutions.forEach((s) => solutionByQuestionId.set(s.questionId, s));

  const totalStructuredQuestions =
    activeExam.sections.part1_mcq.length +
    activeExam.sections.part2_true_false.length +
    activeExam.sections.part3_short_answer.length +
    activeExam.sections.other.length;

  const renderQuestionCard = (q: TksQuestionItem) => {
    const aiSol = solutionByQuestionId.get(q.id);
    const explanation = aiSol?.explanation || q.explanation || '';
    const answer = aiSol?.answer || q.correctAnswer;

    return (
      <div
        key={q.id}
        className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-extrabold text-blue-900">
            Câu {q.index}
          </span>
          {answer && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Đáp án: {answer}
            </span>
          )}
        </div>

        {q.stem && (
          <p className="whitespace-pre-line text-sm font-medium leading-relaxed text-slate-900">
            {q.stem}
          </p>
        )}

        {q.mediaUrls.length > 0 && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {q.mediaUrls.map((url, idx) => (
              <img
                key={`${q.id}-img-${idx}`}
                src={url}
                alt={`Minh họa câu ${q.index}`}
                loading="lazy"
                className="max-h-64 rounded-lg border border-slate-200 object-contain bg-slate-50"
              />
            ))}
          </div>
        )}

        {q.options.length > 0 && (
          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs">
            {q.options.map((opt) => (
              <li
                key={opt.key}
                className={`rounded-lg border px-3 py-2 ${
                  opt.isCorrect
                    ? 'border-emerald-300 bg-emerald-50/70 font-bold text-emerald-950'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <span className="font-extrabold mr-1.5">{opt.key}.</span>
                {opt.text}
              </li>
            ))}
          </ul>
        )}

        {explanation ? (
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-xs leading-relaxed text-slate-800 space-y-1.5">
            <p className="font-extrabold text-indigo-950 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              Hướng dẫn giải chi tiết
            </p>
            <p className="whitespace-pre-line">{explanation}</p>
            {aiSol?.steps && aiSol.steps.length > 0 && (
              <ol className="list-decimal pl-5 space-y-1 pt-1">
                {aiSol.steps.map((st, sIdx) => (
                  <li key={sIdx}>{st}</li>
                ))}
              </ol>
            )}
          </div>
        ) : (
          <p className="text-xs italic text-slate-500">
            Câu hỏi đang cập nhật hướng dẫn giải chi tiết trên Kho đề Nhân Trí.
          </p>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[135] flex items-center justify-center bg-slate-950/70 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tks-ai-solutions-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
              Lời giải chuẩn hóa · {activeExam.subjectLabel} · Lớp {activeExam.grade}
            </p>
            <h3
              id="tks-ai-solutions-title"
              className="truncate text-base font-extrabold text-slate-950 sm:text-lg"
            >
              {activeExam.title}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {activeExam.pdfUrl ? (
              <a
                href={activeExam.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Mở PDF đề gốc</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartCbt(activeExam);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Làm bài ngay</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ lời giải"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-blue-800" />
              <p className="text-sm font-semibold text-slate-600">
                Đang tải chi tiết ma trận câu hỏi &amp; hướng dẫn giải...
              </p>
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center space-y-3">
              <AlertCircle className="mx-auto h-8 w-8 text-rose-600" />
              <p className="text-sm font-bold text-rose-900">{error}</p>
              <button
                type="button"
                onClick={() => void loadData(exam)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Thử tải lại
              </button>
            </div>
          ) : totalStructuredQuestions > 0 ? (
            SECTION_META.map((sec) => {
              const items = activeExam.sections[sec.key];
              if (items.length === 0) return null;
              return (
                <section key={sec.key} className="space-y-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    {sec.title} ({items.length} câu)
                  </h4>
                  <div className="space-y-3">{items.map(renderQuestionCard)}</div>
                </section>
              );
            })
          ) : solutions.length > 0 ? (
            <div className="space-y-3">
              {solutions.map((sol, idx) => (
                <div
                  key={sol.questionId || idx}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-blue-900">
                      Câu {sol.questionIndex || idx + 1}
                    </span>
                    {sol.answer && (
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                        Đáp án: {sol.answer}
                      </span>
                    )}
                  </div>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-slate-800">
                    {sol.explanation}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
              <BookOpenCheck className="mx-auto h-10 w-10 text-blue-700" />
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-slate-900">
                  Đề thi gốc dạng PDF đã sẵn sàng tải về luyện tập
                </p>
                <p className="mx-auto max-w-md text-xs text-slate-600">
                  Bạn có thể mở trực tiếp bản PDF gốc bên dưới hoặc quay lại mục Thực hành &amp; Kiểm thử để làm bài chấm điểm tự động kèm máy tính quốc gia.
                </p>
              </div>
              {activeExam.pdfUrl ? (
                <a
                  href={activeExam.pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Mở bản PDF đề thi ngay
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartCbt(activeExam);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  Mở đề thi ngay
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
