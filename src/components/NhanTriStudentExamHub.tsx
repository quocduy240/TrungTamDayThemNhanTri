import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Play,
  Search,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import {
  fetchStudentPracticeExams,
  fetchStudentRemedialSuggestions,
  fetchStudentTestExams,
  generateRemedialExam,
  type NhanTriCuratedExam,
  type StudentRemedialSuggestionsResponse,
} from '../services/nhantriExamApi';
import {
  formatTksSubjectLabel,
  isTrustedTksEmbedUrl,
  rewriteLegacyTksUrl,
  type TksNormalizedExam,
} from '../services/tksExamNormalizer';
import { NhanTriExamRunnerModal } from './NhanTriExamRunnerModal';
import { NhanTriStudentSrsCard } from './NhanTriStudentSrsCard';
import { TksCbtRoomModal } from './TksCbtRoomModal';

interface NhanTriStudentExamHubProps {
  studentId?: string;
  studentName?: string;
  studentClass?: string;
  defaultTab?: 'practice' | 'test';
  onOpenRegistration?: (payload: { note: string; grade?: number; subject?: string }) => void;
}

const SUBJECT_OPTIONS = [
  { id: 'all', label: 'Tất cả môn' },
  { id: 'toan', label: 'Toán học' },
  { id: 'anh', label: 'Tiếng Anh' },
  { id: 'van', label: 'Ngữ văn' },
  { id: 'ly', label: 'Vật lí' },
  { id: 'hoa', label: 'Hóa học' },
  { id: 'sinh', label: 'Sinh học' },
  { id: 'khtn', label: 'KHTN' },
];

function formatShortWindowDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const NhanTriStudentExamHub: React.FC<NhanTriStudentExamHubProps> = ({
  studentId,
  studentName,
  studentClass = '',
  defaultTab = 'practice',
  onOpenRegistration,
}) => {
  const [activeTab, setActiveTab] = useState<'practice' | 'test'>(defaultTab);
  const [practiceExams, setPracticeExams] = useState<NhanTriCuratedExam[]>([]);
  const [testExams, setTestExams] = useState<NhanTriCuratedExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [subject, setSubject] = useState('all');
  const [grade, setGrade] = useState<number | ''>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [classInput, setClassInput] = useState(studentClass);

  const [runningExam, setRunningExam] = useState<NhanTriCuratedExam | null>(null);
  const [cbtExam, setCbtExam] = useState<TksNormalizedExam | null>(null);
  const [remedial, setRemedial] = useState<StudentRemedialSuggestionsResponse | null>(null);
  const [generatingRemedial, setGeneratingRemedial] = useState(false);
  const [srsRefreshKey, setSrsRefreshKey] = useState(0);
  const urlRemedialStudentId =
    typeof window !== 'undefined'
      ? (new URLSearchParams(window.location.search).get('remedial') || '').trim()
      : '';
  const effectiveStudentId = (studentId || '').trim() || urlRemedialStudentId;

  useEffect(() => {
    if (studentClass) setClassInput(studentClass);
  }, [studentClass]);

  const loadRemedialSuggestions = useCallback(async () => {
    try {
      const res = await fetchStudentRemedialSuggestions(effectiveStudentId || undefined);
      setRemedial(res);
    } catch {
      setRemedial(null);
    }
  }, [effectiveStudentId]);

  useEffect(() => {
    void loadRemedialSuggestions();
  }, [loadRemedialSuggestions]);

  async function handleLaunchRemedial15m(attemptId?: string) {
    const targetAttemptId = attemptId || remedial?.latestAttemptId;
    if (!targetAttemptId || generatingRemedial) return;
    setGeneratingRemedial(true);
    setErrorMsg('');
    try {
      const res = await generateRemedialExam({
        attemptId: targetAttemptId,
        studentId: effectiveStudentId || undefined,
        targetCount: 10,
      });
      if (res.exam) {
        setRunningExam(res.exam);
      }
      setActiveTab('practice');
      await loadCurrentTab();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Chưa thể ghép đề ôn bù 15 phút lúc này.',
      );
    } finally {
      setGeneratingRemedial(false);
    }
  }

  const loadCurrentTab = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      if (activeTab === 'practice') {
        const res = await fetchStudentPracticeExams({ subject, grade, q: searchQuery });
        setPracticeExams(res.exams || []);
      } else {
        const res = await fetchStudentTestExams(classInput, studentId);
        setTestExams(res.exams || []);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải kho đề lúc này.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, subject, grade, searchQuery, classInput, studentId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCurrentTab();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadCurrentTab]);

  function openCbtHybrid(exam: NhanTriCuratedExam) {
    setRunningExam(null);
    setCbtExam({
      source: 'thuvientks',
      sourceExamId: exam.sourceExamId || exam.id,
      accessCode: exam.accessCode,
      contentHash: exam.contentHash,
      title: exam.customTitle || exam.title,
      subject: exam.subject,
      subjectLabel: formatTksSubjectLabel(exam.subject),
      grade: exam.grade,
      difficulty: exam.usageMode === 'test' ? 'Kiểm thử Nhân Trí' : 'Thực hành Nhân Trí',
      durationMinutes: exam.durationMinutes,
      totalQuestions: exam.totalQuestions,
      embedRoomUrl: rewriteLegacyTksUrl(exam.embedRoomUrl),
      sections: exam.sections,
      syncedAt: exam.syncedAt,
    });
  }

  const displayedList = activeTab === 'practice' ? practiceExams : testExams;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5 shadow-2xs">
      {/* Header + 2 Clear Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>Kho Đề Cá Nhân Hóa Trung Tâm Nhân Trí</span>
          </p>
          <h3 className="text-lg sm:text-xl font-extrabold text-slate-950">
            Thực Hành Tự Do &amp; Bài Kiểm Thử Theo Lớp
          </h3>
        </div>

        <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('practice')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'practice' ? 'bg-emerald-700 text-white shadow-xs' : 'text-slate-700 hover:bg-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Kho Thực Hành</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('test')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'test' ? 'bg-rose-700 text-white shadow-xs' : 'text-slate-700 hover:bg-white'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Bài Kiểm Thử</span>
          </button>
        </div>
      </div>

      <NhanTriStudentSrsCard
        studentId={effectiveStudentId}
        refreshKey={srsRefreshKey}
        highlightRemedialQr={Boolean(urlRemedialStudentId)}
      />

      {/* Phase 14 Adaptive Zero-LLM Remedial Suggestion Banner */}
      {remedial && remedial.weakTopics.length > 0 && remedial.latestAttemptId && (
        <div className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-white to-emerald-50/70 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-amber-700" />
              <span>Gợi ý bù lỗ hổng kiến thức tự động (Top 3 chuyên đề yếu)</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {remedial.weakTopics.map((item) => (
                <span
                  key={item.topic}
                  className="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-xs font-bold text-slate-800"
                >
                  {item.topic}{' '}
                  <span className="font-mono-num text-rose-700">({item.wrongCount} lỗi)</span>
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            disabled={generatingRemedial}
            onClick={() => void handleLaunchRemedial15m(remedial.latestAttemptId)}
            className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
          >
            {generatingRemedial ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Zap className="w-4 h-4" />
            )}
            <span>Luyện ngay 15 phút</span>
          </button>
        </div>
      )}

      {/* Filters */}
      {activeTab === 'practice' ? (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm đề thực hành theo tên, chuyên đề, mã đề..."
              className="w-full min-h-[42px] pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-700"
            />
          </div>
          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            aria-label="Lọc môn thực hành"
            className="sm:col-span-3 min-h-[42px] px-3 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
          >
            {SUBJECT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            value={grade}
            onChange={(e) => setGrade(e.target.value ? Number(e.target.value) : '')}
            aria-label="Lọc khối thực hành"
            className="sm:col-span-3 min-h-[42px] px-3 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="">Tất cả khối</option>
            {[12, 11, 10, 9, 8, 7, 6, 5].map((g) => (
              <option key={g} value={g}>
                Khối {g}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-rose-950 space-y-0.5">
            <p className="font-extrabold">Bài Kiểm Thử được giáo viên Nhân Trí giao riêng theo lớp</p>
            <p className="text-rose-800">
              Hệ thống tự động đếm ngược thời gian, chấm điểm thang 10 và ẩn lời giải cho đến khi giáo viên mở.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="nt-test-class" className="text-xs font-bold text-rose-950 whitespace-nowrap">
              Lớp của em:
            </label>
            <input
              id="nt-test-class"
              type="text"
              value={classInput}
              onChange={(e) => setClassInput(e.target.value)}
              placeholder="VD: 9A1, 12A1..."
              className="w-36 min-h-[40px] px-3 text-xs font-bold bg-white border border-rose-300 rounded-xl focus:outline-none focus:border-rose-700"
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-900">
          {errorMsg}
        </div>
      )}

      {/* Cards Grid */}
      {loading ? (
        <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-800" />
          <span>Đang tải danh sách đề thi...</span>
        </div>
      ) : displayedList.length === 0 ? (
        <div className="py-10 text-center space-y-1.5 border border-dashed border-slate-200 rounded-2xl">
          <p className="text-sm font-bold text-slate-800">
            {activeTab === 'test'
              ? classInput.trim()
                ? `Chưa có bài kiểm thử nào đang mở cho lớp "${classInput.trim()}".`
                : 'Nhập mã lớp của em (vd: 9A1, 12A1) để xem bài kiểm thử giáo viên giao.'
              : 'Chưa có đề thực hành phù hợp với bộ lọc hiện tại.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayedList.map((exam) => {
            const hasCbt = isTrustedTksEmbedUrl(rewriteLegacyTksUrl(exam.embedRoomUrl));
            const isTest = exam.usageMode === 'test';
            const accessState = exam.accessState || 'open';
            const maxAttempts = exam.maxAttempts || 1;
            const attemptsUsed = exam.attemptsUsed || 0;
            const canStart = isTest ? exam.canStart !== false : true;
            const blockReason = !canStart
              ? accessState === 'upcoming'
                ? 'Chưa đến giờ mở đề'
                : accessState === 'closed'
                  ? 'Đã hết hạn làm bài'
                  : `Đã dùng hết ${attemptsUsed}/${maxAttempts} lượt`
              : '';

            return (
              <article
                key={exam.id}
                className="border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-blue-300 hover:shadow-sm transition-all bg-white"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md ${
                          isTest ? 'bg-rose-100 text-rose-900' : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {formatTksSubjectLabel(exam.subject)} · Khối {exam.grade}
                      </span>
                      {isTest && (
                        <span
                          className={`px-2 py-0.5 rounded-md ${
                            accessState === 'open'
                              ? 'bg-emerald-100 text-emerald-900'
                              : accessState === 'upcoming'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {accessState === 'open'
                            ? 'Đang mở'
                            : accessState === 'upcoming'
                              ? 'Sắp mở'
                              : 'Đã đóng'}
                        </span>
                      )}
                    </div>
                    <span className="font-mono-num text-slate-500 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {exam.durationMinutes} phút · {exam.totalQuestions} câu
                    </span>
                  </div>

                  <h4 className="text-sm sm:text-base font-extrabold text-slate-950 leading-snug">
                    {exam.customTitle || exam.title}
                  </h4>

                  {exam.teacherNote && (
                    <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 leading-relaxed">
                      <strong className="text-blue-950">Dặn dò GV:</strong> {exam.teacherNote}
                    </p>
                  )}

                  {isTest && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                      {(exam.openAt || exam.closeAt) && (
                        <span className="inline-flex items-center gap-1 text-indigo-800 font-semibold">
                          <CalendarClock className="w-3.5 h-3.5" />
                          {exam.openAt ? `Mở ${formatShortWindowDate(exam.openAt)}` : 'Mở ngay'}
                          {' → '}
                          {exam.closeAt ? `Đóng ${formatShortWindowDate(exam.closeAt)}` : 'Không hạn'}
                        </span>
                      )}
                      <span className="font-mono-num font-bold text-slate-700">
                        Lượt làm: {attemptsUsed}/{maxAttempts}
                      </span>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    {exam.showAiSolution ? (
                      <>
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Có lời giải chi tiết ngay sau khi nộp bài</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-rose-600" />
                        <span>Chế độ kiểm thử · Ẩn đáp án cho tới khi GV mở</span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={!canStart}
                    onClick={() => canStart && setRunningExam(exam)}
                    className={`flex-1 min-h-[42px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 ${
                      !canStart
                        ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                        : isTest
                          ? 'bg-rose-700 hover:bg-rose-800 text-white cursor-pointer'
                          : 'bg-blue-900 hover:bg-blue-800 text-white cursor-pointer'
                    }`}
                  >
                    {canStart ? <Play className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    <span>
                      {!canStart
                        ? blockReason
                        : isTest
                          ? 'Bắt đầu Kiểm thử'
                          : 'Làm bài Thực hành'}
                    </span>
                  </button>
                  {hasCbt && canStart && (
                    <button
                      type="button"
                      onClick={() => openCbtHybrid(exam)}
                      className="min-h-[42px] px-3.5 rounded-xl text-xs font-bold border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>CBT</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <NhanTriExamRunnerModal
        exam={runningExam}
        studentId={effectiveStudentId || undefined}
        studentName={studentName}
        className={classInput || studentClass}
        isGuest={!effectiveStudentId || effectiveStudentId === 'guest'}
        availableExams={practiceExams}
        generatingRemedial={generatingRemedial}
        onGenerateRemedial={(attemptId) => void handleLaunchRemedial15m(attemptId)}
        onSelectNextExam={(nextEx) => setRunningExam(nextEx)}
        onOpenRegistration={
          onOpenRegistration
            ? (prefillNote) => {
                const current = runningExam;
                setRunningExam(null);
                onOpenRegistration({ note: prefillNote, grade: current?.grade, subject: current?.subject });
              }
            : undefined
        }
        onClose={() => {
          setRunningExam(null);
          setSrsRefreshKey((k) => k + 1);
          void loadRemedialSuggestions();
          if (activeTab === 'test') {
            void loadCurrentTab();
          }
        }}
        onOpenHybridCbt={openCbtHybrid}
      />

      <TksCbtRoomModal exam={cbtExam} onClose={() => setCbtExam(null)} />
    </div>
  );
};
