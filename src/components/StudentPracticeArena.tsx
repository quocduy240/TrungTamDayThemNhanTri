import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Play,
  RotateCcw,
  Target,
  XCircle,
} from 'lucide-react';
import type { AuthUser, NationalExam, Student } from '../types';
import { apiRequest } from '../lib/api';
import {
  DIAGNOSTIC_AXIS_LABELS,
  DIAGNOSTIC_SUBJECTS,
  type DiagnosticSubjectKey,
} from '../lib/diagnosticQuizBank';
import {
  buildPracticeTopicPacks,
  formatPracticeTimer,
  PRACTICE_GRADES,
  type PracticeTopicPack,
} from '../lib/practiceTopicCatalog';

interface PracticeAttemptItem {
  id: string;
  grade: number;
  subject: string;
  topicSlug: string;
  totalQuestions: number;
  correctCount: number;
  score10: number;
  weakTags: string[];
  durationSeconds: number;
  createdAt: string;
}

interface WeeklyPracticeSummary {
  daysWindow: number;
  attemptCount: number;
  avgScore10: number;
  totalQuestions: number;
  totalCorrect: number;
  weakTags: string[];
}

interface StudentPracticeArenaProps {
  currentUser: AuthUser | null;
  student?: Student | null;
  liveExams?: NationalExam[];
  onRequireLogin?: () => void;
}

export const StudentPracticeArena: React.FC<StudentPracticeArenaProps> = ({
  currentUser,
  student,
  liveExams = [],
  onRequireLogin,
}) => {
  const initialGrade = student?.grade && student.grade >= 6 && student.grade <= 12 ? student.grade : 9;
  const [selectedGrade, setSelectedGrade] = useState<number>(initialGrade);
  const [selectedSubject, setSelectedSubject] = useState<DiagnosticSubjectKey>('TOAN');
  const [activePack, setActivePack] = useState<PracticeTopicPack | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [retryMode, setRetryMode] = useState(false);
  const [timeLeftSec, setTimeLeftSec] = useState(600);
  const [startedAtMs, setStartedAtMs] = useState<number>(0);

  const [history, setHistory] = useState<PracticeAttemptItem[]>([]);
  const [weeklySummary, setWeeklySummary] = useState<WeeklyPracticeSummary | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState('');

  useEffect(() => {
    if (student?.grade && student.grade >= 6 && student.grade <= 12) {
      setSelectedGrade(student.grade);
    }
  }, [student?.grade]);

  const canPersist = Boolean(currentUser && (student?.id || currentUser.linkedStudentId));
  const resolvedStudentId = student?.id || currentUser?.linkedStudentId || '';

  useEffect(() => {
    if (!canPersist || !resolvedStudentId) {
      setHistory([]);
      setWeeklySummary(null);
      return;
    }
    let active = true;
    apiRequest<{
      attempts: PracticeAttemptItem[];
      weeklySummary: WeeklyPracticeSummary;
    }>(`/api/v1/practice/attempts?studentId=${encodeURIComponent(resolvedStudentId)}&days=7`)
      .then((res) => {
        if (!active) return;
        setHistory(Array.isArray(res.attempts) ? res.attempts : []);
        setWeeklySummary(res.weeklySummary || null);
      })
      .catch(() => {
        // non-blocking load
      });
    return () => {
      active = false;
    };
  }, [canPersist, resolvedStudentId]);

  const availablePacks = useMemo<PracticeTopicPack[]>(
    () => buildPracticeTopicPacks(selectedGrade, liveExams),
    [selectedGrade, liveExams],
  );

  const filteredPacks = useMemo(() => {
    return availablePacks.filter((p) => p.subjectKey === selectedSubject);
  }, [availablePacks, selectedSubject]);

  useEffect(() => {
    if (!activePack || submitted) return;
    const timer = window.setInterval(() => {
      setTimeLeftSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activePack, submitted]);

  const missedQuestions = useMemo(() => {
    if (!activePack || !submitted) return [];
    return activePack.questions.filter((q) => answers[q.id] !== q.correctIndex);
  }, [activePack, submitted, answers]);

  const correctCount = useMemo(() => {
    if (!activePack) return 0;
    return activePack.questions.filter((q) => answers[q.id] === q.correctIndex).length;
  }, [activePack, answers]);

  function startPack(pack: PracticeTopicPack, isRetry = false) {
    setActivePack(pack);
    setAnswers({});
    setSubmitted(false);
    setRetryMode(isRetry);
    setTimeLeftSec(pack.durationSeconds);
    setStartedAtMs(Date.now());
    setSaveNote('');
  }

  async function handleFinishPack() {
    if (!activePack || submitted) return;
    setSubmitted(true);

    const total = activePack.questions.length;
    const correct = activePack.questions.filter((q) => answers[q.id] === q.correctIndex).length;
    const elapsedSec = Math.max(
      5,
      Math.min(activePack.durationSeconds, Math.round((Date.now() - startedAtMs) / 1000)),
    );

    const weakTagSet = new Set<string>();
    for (const q of activePack.questions) {
      if (answers[q.id] !== q.correctIndex) {
        weakTagSet.add(`${activePack.subjectLabel}: ${DIAGNOSTIC_AXIS_LABELS[q.axis]}`);
      }
    }
    const weakTags = Array.from(weakTagSet).slice(0, 6);

    if (!canPersist || !resolvedStudentId) {
      setSaveNote('Đăng nhập bằng Mã học sinh / Gmail để tự động lưu vào Sổ liên lạc tuần.');
      return;
    }

    setSaving(true);
    setSaveNote('');
    try {
      const res = await apiRequest<{
        attempt: PracticeAttemptItem;
        weeklySummary: WeeklyPracticeSummary;
      }>('/api/v1/practice/attempts', {
        method: 'POST',
        body: JSON.stringify({
          studentId: resolvedStudentId,
          grade: activePack.grade,
          subject: activePack.subjectLabel,
          topicSlug: activePack.title,
          totalQuestions: total,
          correctCount: correct,
          weakTags,
          durationSeconds: elapsedSec,
        }),
      });
      if (res.attempt) {
        setHistory((prev) => [res.attempt, ...prev].slice(0, 20));
      }
      if (res.weeklySummary) {
        setWeeklySummary(res.weeklySummary);
      }
      setSaveNote(
        retryMode
          ? 'Đã cập nhật lượt luyện lại câu sai vào Sổ liên lạc tuần của phụ huynh.'
          : 'Đã lưu kết quả tự luyện vào hồ sơ D1 và đồng bộ lên Sổ liên lạc tuần.',
      );
    } catch (err) {
      setSaveNote(
        err instanceof Error ? err.message : 'Chưa thể đồng bộ kết quả lên máy chủ.',
      );
    } finally {
      setSaving(false);
    }
  }

  function handleRetryMissed() {
    if (!activePack || missedQuestions.length === 0) return;
    startPack(
      {
        ...activePack,
        slug: `${activePack.slug}-retry`,
        title: `Ôn lại câu sai — ${activePack.title}`,
        durationSeconds: Math.max(180, missedQuestions.length * 90),
        questions: missedQuestions,
      },
      true,
    );
  }

  return (
    <section
      id="dau-truong-tu-luyen"
      className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-blue-900">
            Đấu trường Tự Luyện 10 phút · Chuyên đề Long Xuyên (Chấm tức thì 100%)
          </p>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
            Tự luyện theo chương &amp; Ôn tập câu hay sai
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
            Chọn khối và môn trước kiểm tra 15 phút hoặc Giữa kỳ. Kết quả tự động tổng hợp sang Sổ
            liên lạc tuần để phụ huynh thấy rõ nỗ lực tự học của con.
          </p>
        </div>

        {weeklySummary && weeklySummary.attemptCount > 0 && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3 shrink-0">
            <Flame className="w-5 h-5 text-amber-600 shrink-0" />
            <div className="text-xs tabular-nums">
              <p className="font-bold text-slate-950">
                7 ngày qua: {weeklySummary.attemptCount} chuyên đề
              </p>
              <p className="text-slate-600">
                Điểm TB: <strong className="font-mono text-blue-950">{weeklySummary.avgScore10}/10</strong>{' '}
                · Đúng {weeklySummary.totalCorrect}/{weeklySummary.totalQuestions} câu
              </p>
            </div>
          </div>
        )}
      </div>

      {!activePack ? (
        <div className="space-y-5">
          {/* Grade + Subject Filter Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500 mr-1">Khối:</span>
              {PRACTICE_GRADES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setSelectedGrade(g)}
                  className={`min-h-[38px] px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer tabular-nums ${
                    selectedGrade === g
                      ? 'bg-blue-950 text-white border-blue-950'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Lớp {g}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
              {DIAGNOSTIC_SUBJECTS.map((sub) => (
                <button
                  key={sub.key}
                  type="button"
                  onClick={() => setSelectedSubject(sub.key)}
                  className={`min-h-[36px] px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    selectedSubject === sub.key
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sub.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Topic Cards */}
          <div className="grid sm:grid-cols-2 gap-3.5">
            {filteredPacks.map((pack) => (
              <div
                key={pack.slug}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 flex flex-col justify-between gap-3 hover:border-blue-300 transition-colors"
              >
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 tabular-nums">{pack.subtitle}</p>
                  <h3 className="text-sm font-bold text-slate-950 leading-snug">{pack.title}</h3>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-xs text-slate-500 inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    <span>10 phút</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => startPack(pack)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 text-xs font-semibold text-white bg-blue-950 hover:bg-blue-900 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Luyện ngay</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {!canPersist && onRequireLogin && (
            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
              <span>
                Đăng nhập tài khoản học sinh để lưu lịch sử tự luyện và cộng điểm chuyên cần vào Sổ
                liên lạc tuần.
              </span>
              <button
                type="button"
                onClick={onRequireLogin}
                className="min-h-[38px] px-3.5 rounded-lg bg-amber-900 text-white font-semibold hover:bg-amber-800 cursor-pointer whitespace-nowrap"
              >
                Đăng nhập học sinh
              </button>
            </div>
          )}

          {/* Recent Practice History */}
          {history.length > 0 && (
            <div className="pt-2 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-blue-900" />
                  <span>Lịch sử tự luyện gần đây</span>
                </h3>
                {weeklySummary && weeklySummary.weakTags.length > 0 && (
                  <span className="text-xs text-amber-800">
                    Cần ôn thêm: {weeklySummary.weakTags.slice(0, 2).join(' · ')}
                  </span>
                )}
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
                {history.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{item.topicSlug}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {item.subject} · Lớp {item.grade} · {item.correctCount}/{item.totalQuestions}{' '}
                        câu · {item.createdAt.slice(0, 10)}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        item.score10 >= 8
                          ? 'text-emerald-700'
                          : item.score10 >= 6
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {item.score10}/10
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Active Session Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="min-w-0">
              <p className="text-xs text-blue-900 font-semibold">
                {retryMode ? 'Chế độ ôn lại câu hay sai' : `Khối ${activePack.grade} · ${activePack.subjectLabel}`}
              </p>
              <h3 className="text-sm sm:text-base font-bold text-slate-950 truncate">
                {activePack.title}
              </h3>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div
                className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-bold tabular-nums inline-flex items-center gap-1.5 ${
                  timeLeftSec <= 60 && !submitted
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{formatPracticeTimer(timeLeftSec)}</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePack(null)}
                className="min-h-[38px] px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Đổi chuyên đề
              </button>
            </div>
          </div>

          {/* Questions List */}
          <div className="space-y-4">
            {activePack.questions.map((q, idx) => {
              const chosen = answers[q.id];
              const isCorrect = submitted && chosen === q.correctIndex;
              const isWrong = submitted && chosen !== q.correctIndex;
              return (
                <div
                  key={q.id}
                  className={`p-4 rounded-xl border space-y-3 ${
                    isCorrect
                      ? 'border-emerald-200 bg-emerald-50/30'
                      : isWrong
                        ? 'border-red-200 bg-red-50/30'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-950 leading-relaxed">
                      <span className="font-mono text-blue-900 mr-1.5">Câu {idx + 1}.</span>
                      {q.prompt}
                    </p>
                    <span className="text-[11px] text-slate-500 shrink-0">
                      {DIAGNOSTIC_AXIS_LABELS[q.axis]}
                    </span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const selected = chosen === optIdx;
                      const showRight = submitted && optIdx === q.correctIndex;
                      const showWrongPick = submitted && selected && optIdx !== q.correctIndex;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={submitted}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className={`min-h-[42px] px-3.5 py-2 text-left text-xs rounded-lg border transition-colors flex items-center gap-2 ${
                            showRight
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold'
                              : showWrongPick
                                ? 'border-red-400 bg-red-50 text-red-900 font-semibold'
                                : selected
                                  ? 'border-blue-900 bg-blue-50 text-blue-950 font-semibold'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          } ${submitted ? 'cursor-default' : 'cursor-pointer'}`}
                        >
                          <span className="font-mono font-bold text-slate-500 shrink-0">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  {submitted && (
                    <div className="pt-2 border-t border-slate-100 text-xs flex items-start gap-2 text-slate-700">
                      {isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      )}
                      <span>
                        <strong>Giải thích:</strong> {q.explanation}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Submit / Result Bar */}
          {!submitted ? (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-slate-600 tabular-nums">
                Đã chọn {Object.keys(answers).length}/{activePack.questions.length} câu
              </span>
              <button
                type="button"
                onClick={() => void handleFinishPack()}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 text-sm font-bold text-white bg-blue-950 hover:bg-blue-900 rounded-xl cursor-pointer"
              >
                <Target className="w-4 h-4" />
                <span>Nộp bài &amp; Chấm điểm tức thì</span>
              </button>
            </div>
          ) : (
            <div className="p-4 sm:p-5 rounded-xl border border-blue-200 bg-blue-50/50 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-blue-900">Kết quả lượt tự luyện</p>
                  <p className="text-xl font-extrabold text-slate-950 tabular-nums">
                    {Math.round((correctCount / Math.max(1, activePack.questions.length)) * 100) / 10}
                    /10 điểm{' '}
                    <span className="text-sm font-semibold text-slate-600">
                      ({correctCount}/{activePack.questions.length} câu đúng)
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {missedQuestions.length > 0 && (
                    <button
                      type="button"
                      onClick={handleRetryMissed}
                      className="min-h-[42px] inline-flex items-center gap-1.5 px-4 text-xs font-bold text-white bg-amber-700 hover:bg-amber-800 rounded-lg cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Làm lại {missedQuestions.length} câu hay sai</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActivePack(null)}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-4 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Chọn chuyên đề khác</span>
                  </button>
                </div>
              </div>
              {(saving || saveNote) && (
                <p className="text-xs text-slate-700">
                  {saving ? 'Đang lưu kết quả tự luyện vào hệ thống...' : saveNote}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
