import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import {
  DIAGNOSTIC_SUBJECTS,
  evaluateDiagnosticQuiz,
  getDiagnosticQuestions,
  type DiagnosticEvaluationResult,
  type DiagnosticSubjectKey,
} from '../lib/diagnosticQuizBank';

interface DiagnosticQuizSheetProps {
  open: boolean;
  onClose: () => void;
  defaultGrade?: number;
  onClaimRoadmap: (result: DiagnosticEvaluationResult) => void;
}

const QUIZ_GRADES = [6, 7, 8, 9, 10, 11, 12];

export const DiagnosticQuizSheet: React.FC<DiagnosticQuizSheetProps> = ({
  open,
  onClose,
  defaultGrade = 8,
  onClaimRoadmap,
}) => {
  const [step, setStep] = useState<'PICK' | 'QUIZ' | 'RESULT'>('PICK');
  const [grade, setGrade] = useState<number>(
    defaultGrade >= 6 && defaultGrade <= 12 ? defaultGrade : 8,
  );
  const [subject, setSubject] = useState<DiagnosticSubjectKey>('TOAN');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!open) return;
    setStep('PICK');
    setGrade(defaultGrade >= 6 && defaultGrade <= 12 ? defaultGrade : 8);
    setCurrentIdx(0);
    setAnswers({});
  }, [open, defaultGrade]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const questions = useMemo(() => getDiagnosticQuestions(grade, subject), [grade, subject]);
  const evaluation = useMemo(
    () => (step === 'RESULT' ? evaluateDiagnosticQuiz(grade, subject, answers) : null),
    [step, grade, subject, answers],
  );

  if (!open) return null;

  const activeQuestion = questions[currentIdx];

  function handleSelectAnswer(questionId: string, optIndex: number) {
    const nextAnswers = { ...answers, [questionId]: optIndex };
    setAnswers(nextAnswers);
    if (currentIdx < questions.length - 1) {
      window.setTimeout(() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1)), 180);
    } else {
      window.setTimeout(() => setStep('RESULT'), 220);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="diagnostic-quiz-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 pt-4 pb-3.5 border-b border-slate-200 bg-slate-50/90 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
              <ClipboardCheck className="w-3.5 h-3.5 text-amber-600" />
              <span>Khám lỗ hổng kiến thức 5 phút · Chuẩn GDPT 2018</span>
            </p>
            <h2
              id="diagnostic-quiz-title"
              className="text-base sm:text-lg font-extrabold text-slate-950 mt-0.5"
            >
              {step === 'PICK'
                ? 'Chọn Khối & Môn để tự kiểm tra năng lực ngay'
                : step === 'QUIZ'
                  ? `Câu ${currentIdx + 1} / ${questions.length} · Lớp ${grade}`
                  : `Kết quả chẩn đoán · Lớp ${grade}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng công cụ khám lỗ hổng kiến thức"
            className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-950 inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {step === 'PICK' && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-extrabold text-slate-800 mb-2">1. Chọn Khối lớp (6–12)</p>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {QUIZ_GRADES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGrade(g)}
                      className={`min-h-[42px] rounded-xl text-xs font-bold font-mono-num cursor-pointer transition-colors ${
                        grade === g
                          ? 'bg-blue-900 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Lớp {g}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-extrabold text-slate-800 mb-2">2. Chọn Môn cần kiểm tra</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {DIAGNOSTIC_SUBJECTS.map((sub) => (
                    <button
                      key={sub.key}
                      type="button"
                      onClick={() => setSubject(sub.key)}
                      className={`min-h-[52px] px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        subject === sub.key
                          ? 'bg-blue-50 border-blue-900 text-blue-950'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-sm font-extrabold">{sub.shortLabel}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{sub.label}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 leading-relaxed">
                Chỉ mất <strong>3–5 phút</strong> với 5 câu trọng tâm đo đủ 3 trụ cột:{' '}
                <strong>Nền tảng</strong>, <strong>Vận dụng</strong> và <strong>Trình bày</strong>. Chấm điểm tức thì — không cần đăng nhập.
              </div>

              <button
                type="button"
                onClick={() => {
                  setAnswers({});
                  setCurrentIdx(0);
                  setStep('QUIZ');
                }}
                className="w-full min-h-[48px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Bắt đầu làm 5 câu ngay</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {step === 'QUIZ' && activeQuestion && (
            <div className="space-y-4">
              {/* Progress bar */}
              <div className="flex items-center gap-1.5">
                {questions.map((q, idx) => {
                  const answered = answers[q.id] !== undefined;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      aria-label={`Chuyển đến câu ${idx + 1}`}
                      className={`h-2 flex-1 rounded-full transition-colors cursor-pointer ${
                        idx === currentIdx
                          ? 'bg-blue-900'
                          : answered
                            ? 'bg-emerald-500'
                            : 'bg-slate-200'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-blue-800">
                  Mảng đánh giá:{' '}
                  {activeQuestion.axis === 'FOUNDATION'
                    ? 'Nền tảng kiến thức'
                    : activeQuestion.axis === 'APPLICATION'
                      ? 'Vận dụng thực tế'
                      : 'Trình bày & Tránh bẫy đề'}
                </span>
                <p className="text-sm sm:text-base font-bold text-slate-950 leading-relaxed">
                  Câu {currentIdx + 1}: {activeQuestion.prompt}
                </p>
              </div>

              <div className="space-y-2.5">
                {activeQuestion.options.map((opt, optIdx) => {
                  const picked = answers[activeQuestion.id] === optIdx;
                  const letter = ['A', 'B', 'C', 'D'][optIdx];
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => handleSelectAnswer(activeQuestion.id, optIdx)}
                      className={`w-full min-h-[48px] px-4 py-3 rounded-xl border text-left text-xs sm:text-sm font-semibold flex items-start gap-3 transition-colors cursor-pointer ${
                        picked
                          ? 'bg-blue-900 border-blue-900 text-white'
                          : 'bg-white border-slate-200 text-slate-800 hover:border-blue-400 hover:bg-blue-50/40'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg text-xs font-extrabold inline-flex items-center justify-center shrink-0 ${
                          picked ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="leading-snug pt-0.5">{opt}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => (currentIdx > 0 ? setCurrentIdx(currentIdx - 1) : setStep('PICK'))}
                  className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  ← Quay lại
                </button>
                {Object.keys(answers).length === questions.length && (
                  <button
                    type="button"
                    onClick={() => setStep('RESULT')}
                    className="min-h-[40px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Xem kết quả chẩn đoán →
                  </button>
                )}
              </div>
            </div>
          )}

          {step === 'RESULT' && evaluation && (
            <div className="space-y-5">
              {/* Top Score & Diagnosis Card */}
              <div className="p-4 sm:p-5 rounded-2xl bg-slate-950 text-white space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                    {evaluation.subjectLabel} · Lớp {evaluation.grade}
                  </span>
                  <span className="text-sm font-extrabold font-mono-num px-3 py-1 rounded-lg bg-white/10">
                    Đúng {evaluation.correctCount}/{evaluation.totalCount} câu ({evaluation.score10}/10)
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold leading-snug">
                  {evaluation.diagnosisTitle}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {evaluation.diagnosisDetail}
                </p>
              </div>

              {/* 3-Axis Bar Breakdown */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                  Phân tích 3 mảng năng lực GDPT 2018
                </p>
                {evaluation.axes.map((ax) => {
                  const barColor =
                    ax.percent >= 80
                      ? 'bg-emerald-600'
                      : ax.percent >= 50
                        ? 'bg-amber-500'
                        : 'bg-rose-600';
                  return (
                    <div key={ax.axis} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800">{ax.label}</span>
                        <span className="font-mono-num font-bold text-slate-700">
                          {ax.correct}/{ax.total} ({ax.percent}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${barColor}`}
                          style={{ width: `${Math.max(8, ax.percent)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="pt-2 border-t border-slate-200 text-xs text-blue-950">
                  <strong>Gói đề xuất tại Nhân Trí:</strong> {evaluation.recommendedPackage}
                </div>
              </div>

              {/* Quick Answer Explanations */}
              <details className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                <summary className="font-bold text-slate-800 cursor-pointer">
                  Xem giải thích đáp án từng câu ({evaluation.correctCount}/{evaluation.totalCount} đúng)
                </summary>
                <div className="mt-3 space-y-2.5">
                  {questions.map((q, idx) => {
                    const userPick = answers[q.id];
                    const isRight = userPick === q.correctIndex;
                    return (
                      <div
                        key={q.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1"
                      >
                        <div className="flex items-start gap-2">
                          {isRight ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          )}
                          <p className="font-bold text-slate-900">
                            Câu {idx + 1}: {q.prompt}
                          </p>
                        </div>
                        <p className="text-slate-600 pl-6">
                          Đáp án đúng: <strong>{q.options[q.correctIndex]}</strong> — {q.explanation}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </details>

              {/* Conversion CTA */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onClaimRoadmap(evaluation);
                  }}
                  className="flex-1 min-h-[48px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Nhận lộ trình bù lỗ hổng &amp; Học thử miễn phí</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAnswers({});
                    setCurrentIdx(0);
                    setStep('PICK');
                  }}
                  className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Thử môn khác</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
