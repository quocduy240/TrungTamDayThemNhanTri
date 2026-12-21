import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Clock,
  Database,
  ExternalLink,
  FileText,
  Filter,
  GraduationCap,
  Play,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  getExams,
  getStats,
  TKS_LIBRARY_BASE_URL,
  type TksLibraryStats,
  type TksNormalizedExam,
} from '../services/tksLibraryClient';
import { fetchStudentPracticeExams, type NhanTriCuratedExam } from '../services/nhantriExamApi';
import { TksAiSolutionsModal } from './TksAiSolutionsModal';
import { TksCbtRoomModal } from './TksCbtRoomModal';

const NhanTriExamRunnerModal = lazy(() =>
  import('./NhanTriExamRunnerModal').then((m) => ({ default: m.NhanTriExamRunnerModal })),
);

export interface TksExamBankPanelProps {
  compact?: boolean;
  defaultGrade?: number | '';
}

const SUBJECT_OPTIONS = [
  { value: 'ALL', label: 'Tất cả môn học' },
  { value: 'toan', label: 'Toán học' },
  { value: 'van', label: 'Ngữ văn' },
  { value: 'anh', label: 'Tiếng Anh' },
  { value: 'khtn', label: 'Khoa học Tự nhiên' },
  { value: 'ly', label: 'Vật lí' },
  { value: 'hoa', label: 'Hóa học' },
  { value: 'sinh', label: 'Sinh học' },
  { value: 'su_dia', label: 'Lịch sử & Địa lí' },
  { value: 'tin', label: 'Tin học' },
  { value: 'dgnl', label: 'Đánh giá Năng lực' },
];

const DIFFICULTY_OPTIONS = [
  { value: 'ALL', label: 'Mọi mức độ' },
  { value: 'easy', label: 'Cơ bản' },
  { value: 'medium', label: 'Khá · Chuẩn BGD 2025' },
  { value: 'hard', label: 'Nâng cao · Luyện thi' },
];

const PAGE_SIZE = 12;

export const TksExamBankPanel: React.FC<TksExamBankPanelProps> = ({
  compact = false,
  defaultGrade = '',
}) => {
  const [stats, setStats] = useState<TksLibraryStats | null>(null);
  const [exams, setExams] = useState<TksNormalizedExam[]>([]);
  const [totalAvailable, setTotalAvailable] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [staleWarning, setStaleWarning] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [gradeFilter, setGradeFilter] = useState<number | ''>(defaultGrade);
  const [difficultyFilter, setDifficultyFilter] = useState('ALL');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [activeCbtExam, setActiveCbtExam] = useState<TksNormalizedExam | null>(null);
  const [activeNativeExam, setActiveNativeExam] = useState<NhanTriCuratedExam | null>(null);
  const [openingExamId, setOpeningExamId] = useState<string>('');
  const [activeSolutionsExam, setActiveSolutionsExam] = useState<TksNormalizedExam | null>(null);

  const loadLibrary = useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      setError('');
      setStaleWarning(false);
      try {
        const [statsRes, examsRes] = await Promise.allSettled([
          getStats({ forceRefresh }),
          getExams({
            subject: subjectFilter !== 'ALL' ? subjectFilter : undefined,
            grade: gradeFilter || undefined,
            difficulty: difficultyFilter !== 'ALL' ? difficultyFilter : undefined,
            limit: 120,
            forceRefresh,
          }),
        ]);

        if (statsRes.status === 'fulfilled') {
          setStats(statsRes.value);
        }

        if (examsRes.status === 'fulfilled') {
          setExams(examsRes.value.exams);
          setTotalAvailable(examsRes.value.total);
          setStaleWarning(Boolean(examsRes.value.staleFallback));
        } else {
          throw examsRes.reason;
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách đề thi từ máy chủ Nhân Trí lúc này.';
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [subjectFilter, gradeFilter, difficultyFilter],
  );

  useEffect(() => {
    void loadLibrary(false);
  }, [loadLibrary]);

  const handleOpenExam = async (exam: TksNormalizedExam) => {
    if (exam.isNativeInteractive && exam.nativeExamId) {
      setOpeningExamId(exam.nativeExamId);
      try {
        const res = await fetchStudentPracticeExams();
        const found = (res.exams || []).find((item) => item.id === exam.nativeExamId);
        if (found) {
          setActiveNativeExam(found);
          return;
        }
      } catch {
        // fallback to solutions/blueprint modal below
      } finally {
        setOpeningExamId('');
      }
    }
    if (exam.pdfUrl) {
      setActiveSolutionsExam(exam);
      return;
    }
    setActiveCbtExam(exam);
  };

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((ex) => {
      if (subjectFilter !== 'ALL') {
        const normSub = ex.subject.toLowerCase();
        if (!normSub.includes(subjectFilter) && !ex.subjectLabel.toLowerCase().includes(subjectFilter)) {
          return false;
        }
      }
      if (gradeFilter && ex.grade !== gradeFilter) return false;
      if (difficultyFilter !== 'ALL') {
        const d = `${ex.difficulty} ${ex.teacherNote || ''}`.toLowerCase();
        if (difficultyFilter === 'easy' && !/(easy|de|co ban|cơ bản)/i.test(d)) return false;
        if (difficultyFilter === 'medium' && !/(medium|trung binh|khá|chuẩn|gdpt|bgd)/i.test(d)) return false;
        if (difficultyFilter === 'hard' && !/(hard|kho|nang cao|nâng cao|luyen thi|chuyen)/i.test(d)) return false;
      }
      if (!q) return true;
      return `${ex.title} ${ex.subjectLabel} lớp ${ex.grade} ${ex.accessCode} ${ex.teacherNote || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [exams, searchQuery, subjectFilter, gradeFilter, difficultyFilter]);

  const displayedExams = filteredExams.slice(0, visibleCount);
  const hasFilters =
    Boolean(searchQuery.trim()) ||
    subjectFilter !== 'ALL' ||
    Boolean(gradeFilter) ||
    difficultyFilter !== 'ALL';

  const resetFilters = () => {
    setSearchQuery('');
    setSubjectFilter('ALL');
    setGradeFilter('');
    setDifficultyFilter('ALL');
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="space-y-5">
      {/* Stats & Sync Status Header */}
      <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 p-5 text-white shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
              <Database className="h-3.5 w-3.5" />
              <span>Kho Đề Thi Nội Bộ Nhân Trí · Lưu trữ trực tiếp trên daythemnhantri</span>
            </p>
            <h3 className={compact ? 'text-lg font-extrabold' : 'text-xl sm:text-2xl font-extrabold'}>
              Ngân Hàng Đề Chuẩn BGD 2025 &amp; Ma Trận CV 7991
            </h3>
            <p className="max-w-2xl text-xs sm:text-sm text-blue-100/90">
              Toàn bộ đề thi chuẩn cấu trúc 3 phần (Trắc nghiệm · Đúng/Sai · Trả lời ngắn), ma trận YCCĐ từng câu và đề PDF gốc được lưu trữ trực tiếp tại hệ thống Nhân Trí — tải nhanh, không phụ thuộc máy chủ bên ngoài.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-center min-w-[96px]">
              <p className="text-lg font-extrabold tabular-nums text-white">
                {stats?.totalExams ? stats.totalExams.toLocaleString('vi-VN') : totalAvailable || '500+'}
              </p>
              <p className="text-[11px] font-semibold text-blue-200">Đề thi chuẩn</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-center min-w-[96px]">
              <p className="text-lg font-extrabold tabular-nums text-amber-300">
                {stats?.totalQuestions ? stats.totalQuestions.toLocaleString('vi-VN') : 'CV 7991'}
              </p>
              <p className="text-[11px] font-semibold text-blue-200">Câu hỏi</p>
            </div>
            <a
              href={`${TKS_LIBRARY_BASE_URL}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-white/20"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Mở Thư viện</span>
            </a>
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadLibrary(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-blue-950 hover:bg-blue-50 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter Toolbar (Mobile-first >= 42px) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Tìm theo tên trường, môn học, khối lớp (VD: Nguyễn Khuyến, Toán 12)..."
              className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs sm:text-sm focus:border-blue-700 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              aria-label="Lọc theo môn học"
              className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 focus:border-blue-700 focus:bg-white focus:outline-none"
            >
              {SUBJECT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={gradeFilter}
              onChange={(e) => {
                const v = e.target.value;
                setGradeFilter(v ? Number(v) : '');
                setVisibleCount(PAGE_SIZE);
              }}
              aria-label="Lọc theo khối lớp"
              className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 focus:border-blue-700 focus:bg-white focus:outline-none"
            >
              <option value="">Tất cả khối lớp</option>
              {[12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((g) => (
                <option key={g} value={g}>
                  Khối Lớp {g}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={difficultyFilter}
              onChange={(e) => {
                setDifficultyFilter(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              aria-label="Lọc theo độ khó"
              className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 focus:border-blue-700 focus:bg-white focus:outline-none"
            >
              {DIFFICULTY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            Hiển thị <strong className="tabular-nums text-slate-900">{displayedExams.length}</strong> /{' '}
            <strong className="tabular-nums text-slate-900">{filteredExams.length}</strong> đề thi phù hợp
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="font-bold text-blue-800 hover:underline cursor-pointer"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      {staleWarning && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 flex items-center justify-between gap-3">
          <span>
            Đang hiển thị danh sách đề đã lưu tạm trong trình duyệt để đảm bảo tốc độ mượt mà.
          </span>
          <button
            type="button"
            onClick={() => void loadLibrary(true)}
            className="shrink-0 font-extrabold text-amber-950 underline cursor-pointer"
          >
            Đồng bộ mới nhất
          </button>
        </div>
      )}

      {/* Loading / Error / Empty / Cards */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-52 rounded-2xl border border-slate-200 bg-white p-5 space-y-3 animate-pulse"
            >
              <div className="h-4 w-1/3 rounded bg-slate-200" />
              <div className="h-5 w-11/12 rounded bg-slate-200" />
              <div className="h-4 w-2/3 rounded bg-slate-100" />
              <div className="pt-4 flex gap-2">
                <div className="h-10 flex-1 rounded-xl bg-slate-200" />
                <div className="h-10 flex-1 rounded-xl bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-6 text-center space-y-3">
          <AlertTriangle className="mx-auto h-9 w-9 text-rose-600" />
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-rose-950">
              Tạm thời chưa tải được danh sách Kho đề thi
            </p>
            <p className="mx-auto max-w-xl text-xs text-rose-800 leading-relaxed">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadLibrary(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Thử kết nối lại
          </button>
        </div>
      ) : displayedExams.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
          <BookOpen className="mx-auto h-9 w-9 text-slate-400" />
          <p className="text-sm font-bold text-slate-800">
            Không tìm thấy đề thi nào khớp với điều kiện lọc hiện tại.
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Xem tất cả đề thi
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {displayedExams.map((exam) => {
              const isInteractive = Boolean(exam.isNativeInteractive && exam.nativeExamId);
              const isOpening = Boolean(exam.nativeExamId && openingExamId === exam.nativeExamId);
              return (
                <article
                  key={exam.nativeExamId || exam.contentHash || exam.sourceExamId}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition-all hover:border-blue-300 hover:shadow-md"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-blue-900">
                        <GraduationCap className="h-3.5 w-3.5" />
                        {exam.subjectLabel} · Lớp {exam.grade}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 ${
                          isInteractive
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isInteractive ? 'CBT Chấm Tự Động' : exam.difficulty}
                      </span>
                    </div>

                    <h4 className="line-clamp-2 text-sm sm:text-base font-extrabold leading-snug text-slate-950">
                      {exam.title}
                    </h4>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {exam.durationMinutes} phút
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5 text-slate-400" />
                        {exam.totalQuestions > 0 ? `${exam.totalQuestions} câu` : 'Chuẩn BGD 2025'}
                      </span>
                    </div>

                    {exam.teacherNote && (
                      <p className="line-clamp-1 text-[11px] text-slate-500">{exam.teacherNote}</p>
                    )}
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-2 gap-2">
                    {isInteractive ? (
                      <button
                        type="button"
                        disabled={isOpening}
                        onClick={() => void handleOpenExam(exam)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>{isOpening ? 'Đang mở...' : 'Làm bài ngay'}</span>
                      </button>
                    ) : exam.pdfUrl ? (
                      <a
                        href={exam.pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-blue-900 px-3 py-2 text-xs font-extrabold text-white hover:bg-blue-800"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Mở PDF đề</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleOpenExam(exam)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-blue-900 px-3 py-2 text-xs font-extrabold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Làm bài (CBT)</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveSolutionsExam(exam)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-extrabold text-indigo-950 hover:bg-indigo-100 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-indigo-700" />
                      <span>{isInteractive ? 'Xem cấu trúc' : 'Ma trận & YCCĐ'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredExams.length > displayedExams.length && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-6 py-2 text-xs font-bold text-slate-900 hover:bg-slate-50 cursor-pointer"
              >
                Xem thêm đề thi ({displayedExams.length} / {filteredExams.length})
              </button>
            </div>
          )}
        </>
      )}

      {/* Native Phase 16 Exam Runner Modal for Interactive NhanTri Exams */}
      {activeNativeExam && (
        <Suspense fallback={null}>
          <NhanTriExamRunnerModal
            exam={activeNativeExam}
            onClose={() => setActiveNativeExam(null)}
          />
        </Suspense>
      )}

      {/* Fullscreen CBT Room Modal (for legacy external CBT URLs if any) */}
      <TksCbtRoomModal exam={activeCbtExam} onClose={() => setActiveCbtExam(null)} />

      {/* Blueprint / Matrix / Solutions Modal */}
      <TksAiSolutionsModal
        exam={activeSolutionsExam}
        onClose={() => setActiveSolutionsExam(null)}
        onStartCbt={(ex) => void handleOpenExam(ex)}
      />
    </div>
  );
};
