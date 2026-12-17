import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  Download,
  FileText,
  Globe,
  GraduationCap,
  Lock,
  Play,
  Search,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type { AuthUser, LessonPrepRecord, NationalExam } from '../types';
import type { SeasonVisualTheme } from '../lib/seasonalThemeEngine';
import { downloadProtectedLibraryItem } from '../lib/api';
import { LibraryLeadGateModal, type LibraryGateItem } from './LibraryLeadGateModal';

const TksExamBankPanel = lazy(() =>
  import('./TksExamBankPanel').then((m) => ({ default: m.TksExamBankPanel })),
);
const NhanTriStudentExamHub = lazy(() =>
  import('./NhanTriStudentExamHub').then((m) => ({ default: m.NhanTriStudentExamHub })),
);

const SOFT_UNLOCK_SESSION_KEY = 'nhantri_lib_soft_unlock_v1';

interface PublicLibraryPreviewSectionProps {
  exams: NationalExam[];
  lessonPreps: LessonPrepRecord[];
  currentUser: AuthUser | null;
  seasonTheme: SeasonVisualTheme;
  initialTab?: 'EXAMS' | 'NHANTRI_HUB' | 'TKS_BANK' | 'PREPS';
  onRequireLogin: () => void;
  onStartExam: (exam: NationalExam) => void;
  onOpenTrialForItem?: (item: LibraryGateItem) => void;
  onOpenExamRegistration?: (payload: { note: string; grade?: number; subject?: string }) => void;
}

const SCHOOL_TAGS = [
  'Tất cả trường',
  'THCS Lý Thường Kiệt',
  'THCS Nguyễn Trãi',
  'THCS Bình Khánh',
  'THPT Chuyên Thoại Ngọc Hầu',
  'THSP',
  'Chung',
];

export const PublicLibraryPreviewSection: React.FC<PublicLibraryPreviewSectionProps> = ({
  exams,
  lessonPreps,
  currentUser,
  seasonTheme,
  initialTab = 'EXAMS',
  onRequireLogin,
  onStartExam,
  onOpenTrialForItem,
  onOpenExamRegistration,
}) => {
  const isRemedialDeepLink =
    typeof window !== 'undefined' &&
    (window.location.pathname.replace(/\/+$/, '') === '/exam-hub' ||
      Boolean(new URLSearchParams(window.location.search).get('remedial')));
  const [activeTab, setActiveTab] = useState<'EXAMS' | 'NHANTRI_HUB' | 'TKS_BANK' | 'PREPS'>(
    isRemedialDeepLink ? 'NHANTRI_HUB' : initialTab,
  );
  useEffect(() => {
    if (isRemedialDeepLink) {
      setActiveTab('NHANTRI_HUB');
      window.setTimeout(() => document.getElementById('thu-vien-de')?.scrollIntoView({ behavior: 'smooth' }), 150);
    } else {
      setActiveTab(initialTab);
    }
  }, [initialTab, isRemedialDeepLink]);
  const [schoolFilter, setSchoolFilter] = useState<string>('Tất cả trường');
  const [levelFilter, setLevelFilter] = useState<'ALL' | 'CAP_1' | 'CAP_2' | 'CAP_3'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>('');
  const [softUnlocked, setSoftUnlocked] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.sessionStorage.getItem(SOFT_UNLOCK_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [gateItem, setGateItem] = useState<LibraryGateItem | null>(null);

  const isMemberUnlocked = Boolean(currentUser);
  const isUnlocked = isMemberUnlocked || softUnlocked;

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (exams || []).filter((ex) => {
      if (levelFilter !== 'ALL' && ex.level !== levelFilter) return false;
      if (schoolFilter !== 'Tất cả trường' && schoolFilter !== 'Chung') {
        const hay = `${ex.title} ${ex.curriculumStandard || ''}`.toLowerCase();
        if (!hay.includes(schoolFilter.toLowerCase()) && !hay.includes('long xuyên')) {
          return true; // keep GDPT standard exams visible with school badge fallback
        }
      }
      if (!q) return true;
      return `${ex.title} ${ex.subject} lớp ${ex.grade}`.toLowerCase().includes(q);
    });
  }, [exams, levelFilter, schoolFilter, searchQuery]);

  const filteredPreps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (lessonPreps || []).filter((p) => {
      if (levelFilter !== 'ALL' && p.level !== levelFilter) return false;
      if (schoolFilter !== 'Tất cả trường') {
        const tag = (p.schoolTag || 'Chung').toLowerCase();
        const target = schoolFilter.toLowerCase();
        if (!tag.includes(target) && tag !== 'chung') return false;
      }
      if (!q) return true;
      return `${p.title} ${p.subject} ${p.schoolTag} ${p.summary} lớp ${p.grade}`
        .toLowerCase()
        .includes(q);
    });
  }, [lessonPreps, levelFilter, schoolFilter, searchQuery]);

  function triggerGuestSummaryExport(item: LibraryGateItem) {
    const lines = [
      'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ — LONG XUYÊN, AN GIANG',
      `TÀI LIỆU: ${item.title}`,
      `Môn: ${item.subject} · Khối ${item.grade}${item.schoolTag ? ` · ${item.schoolTag}` : ''}`,
      '',
      ...(item.summary ? ['TÓM TẮT:', item.summary, ''] : []),
      ...(item.keyTakeaways && item.keyTakeaways.length > 0
        ? ['TRỌNG TÂM:', ...item.keyTakeaways.map((k, idx) => `  ${idx + 1}. ${k}`), '']
        : []),
      ...(item.questionPreview && item.questionPreview.length > 0
        ? ['CÂU HỎI TIÊU BIỂU:', ...item.questionPreview.map((q, idx) => `  Câu ${idx + 1}: ${q}`), '']
        : []),
      'Hotline/Zalo Cô Mẫn: 0383.884.575 · https://daythemnhantri.com',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NhanTri_${item.subject}_Lop${item.grade}_${item.id}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleDownload(item: LibraryGateItem) {
    if (!isMemberUnlocked && !softUnlocked) {
      setGateItem(item);
      return;
    }
    if (!isMemberUnlocked && softUnlocked) {
      triggerGuestSummaryExport(item);
      setNotice(`Đã tải tài liệu "${item.title}" bằng quyền mở khóa nhanh trong phiên.`);
      return;
    }
    setDownloadingId(item.id);
    setNotice('');
    try {
      await downloadProtectedLibraryItem(item.kind, item.id, `${item.id}.txt`);
      setNotice(`Đã tải thành công tài liệu "${item.title}".`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Không thể tải tài liệu lúc này.');
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <section
      id="thu-vien-de"
      className="scroll-mt-20 bg-slate-50 border-t border-slate-200 py-14 sm:py-16"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p
              className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5"
              style={{ color: seasonTheme.accentPrimaryHex }}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Thư viện học liệu chuẩn GDPT 2018 · Đồng bộ theo từng trường Long Xuyên</span>
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
              Thư viện Đề thi chuẩn &amp; Kho Bài soạn riêng Nhân Trí
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Công khai danh mục <strong className="font-mono-num text-slate-900">{exams.length}+ bộ đề thi</strong> và{' '}
              <strong className="font-mono-num text-slate-900">{lessonPreps.length}+ tài liệu bài soạn riêng</strong>{' '}
              theo phân phối chương trình. Học viên đăng nhập được mở khóa tải toàn văn &amp; làm đề chấm điểm tự động.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('EXAMS')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-2 ${
                activeTab === 'EXAMS'
                  ? 'bg-slate-950 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Đề thi chuẩn ({exams.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('NHANTRI_HUB')}
              className={`min-h-[42px] px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-2 ${
                activeTab === 'NHANTRI_HUB'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-950 hover:bg-emerald-100'
              }`}
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Thực hành &amp; Kiểm thử</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('TKS_BANK')}
              className={`min-h-[42px] px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-2 ${
                activeTab === 'TKS_BANK'
                  ? 'bg-blue-900 text-white shadow-sm'
                  : 'bg-white border border-blue-200 text-blue-900 hover:bg-blue-50'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>Kho Đề Thi Nhân Trí (500+ đề)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('PREPS')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-2 ${
                activeTab === 'PREPS'
                  ? 'bg-slate-950 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Kho Bài soạn riêng ({lessonPreps.length})</span>
            </button>
          </div>
        </div>

        {/* Curated Practice & Test Hub OR TKS CBT Exam Bank Tab (Lazy-loaded) */}
        {activeTab === 'NHANTRI_HUB' ? (
          <Suspense
            fallback={
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                Đang tải Kho Thực hành &amp; Bài Kiểm thử Nhân Trí...
              </div>
            }
          >
            <NhanTriStudentExamHub
              studentId={currentUser?.linkedStudentId || currentUser?.id}
              studentName={currentUser?.name}
              onOpenRegistration={onOpenExamRegistration}
            />
          </Suspense>
        ) : activeTab === 'TKS_BANK' ? (
          <Suspense
            fallback={
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                Đang tải Kho Đề Thi CBT &amp; Lời giải AI...
              </div>
            }
          >
            <TksExamBankPanel />
          </Suspense>
        ) : (
          <>
        {/* Filter Bar + Access Banner */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'EXAMS'
                    ? 'Tìm đề thi theo môn, khối lớp (vd: Toán 9, Tiếng Anh 7)...'
                    : 'Tìm bài soạn theo môn, tuần học, trường...'
                }
                className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="md:col-span-4">
              <select
                value={schoolFilter}
                onChange={(e) => setSchoolFilter(e.target.value)}
                aria-label="Lọc theo trường tại Long Xuyên"
                className="w-full px-3 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:border-blue-600"
              >
                {SCHOOL_TAGS.map((sc) => (
                  <option key={sc} value={sc}>
                    {sc === 'Tất cả trường' ? 'Tất cả trường Long Xuyên' : sc}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 flex items-center gap-1.5 justify-start md:justify-end">
              {(['ALL', 'CAP_1', 'CAP_2', 'CAP_3'] as const).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setLevelFilter(lv)}
                  className={`px-2.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    levelFilter === lv
                      ? 'bg-blue-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {lv === 'ALL' ? 'Tất cả' : lv === 'CAP_1' ? 'Cấp 1' : lv === 'CAP_2' ? 'Cấp 2' : 'Cấp 3'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
            <div className="flex items-center gap-2 text-slate-600">
              {isMemberUnlocked ? (
                <>
                  <Unlock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Tài khoản <strong className="text-slate-900">{currentUser?.name}</strong> đã mở khóa quyền tải toàn văn đề thi &amp; bài soạn riêng.
                  </span>
                </>
              ) : softUnlocked ? (
                <>
                  <Unlock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Đã mở khóa nhanh kho đề &amp; bài soạn trong phiên hiện tại. Bạn có thể bấm <strong>Tải đề</strong> trực tiếp.
                  </span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Chế độ xem trước · Bấm <strong>Tải miễn phí (10s)</strong> chỉ cần Tên + Zalo để nhận đề trường Long Xuyên ngay, không cần mật khẩu.
                  </span>
                </>
              )}
            </div>
            {!isMemberUnlocked && (
              <button
                type="button"
                onClick={onRequireLogin}
                className="font-bold text-blue-800 hover:underline cursor-pointer whitespace-nowrap"
              >
                Đã là học viên? Đăng nhập →
              </button>
            )}
          </div>
          {notice && (
            <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              {notice}
            </p>
          )}
        </div>

        {/* Content Grid */}
        {activeTab === 'EXAMS' ? (
          filteredExams.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              Không tìm thấy bộ đề phù hợp với bộ lọc hiện tại. Vui lòng thử từ khóa khác.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredExams.slice(0, 9).map((exam) => (
                <article
                  key={exam.id}
                  className="bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-blue-300 hover:shadow-md transition-all"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-bold text-blue-800">
                        {exam.subject} · Lớp {exam.grade}
                      </span>
                      <span className="font-mono-num shrink-0">
                        {exam.durationMinutes} phút · {exam.questions?.length || 0} câu
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-slate-950 leading-snug line-clamp-2">
                      {exam.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Chuẩn {exam.curriculumStandard || 'GDPT 2018'} · Mức độ: {exam.difficulty || 'Chuẩn'} ·{' '}
                      <span className="font-mono-num">{exam.attemptsCount || 0}</span> lượt luyện tập.
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onStartExam(exam)}
                      className="flex-1 py-2 px-3 rounded-xl text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Làm đề thử</span>
                    </button>
                    <button
                      type="button"
                      disabled={downloadingId === exam.id}
                      onClick={() =>
                        handleDownload({
                          kind: 'exams',
                          id: exam.id,
                          title: exam.title,
                          subject: exam.subject,
                          grade: exam.grade,
                          schoolTag: schoolFilter !== 'Tất cả trường' ? schoolFilter : undefined,
                          summary: `Chuẩn ${exam.curriculumStandard || 'GDPT 2018'} · ${exam.durationMinutes} phút · ${exam.questions?.length || 0} câu hỏi.`,
                          questionPreview: (exam.questions || [])
                            .slice(0, 5)
                            .map((q) => q.prompt)
                            .filter(Boolean),
                        })
                      }
                      className={`py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer border transition-colors ${
                        isUnlocked
                          ? 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                          : 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900'
                      }`}
                    >
                      {isUnlocked ? <Download className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      <span>{isUnlocked ? 'Tải đề' : 'Tải miễn phí'}</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )
        ) : filteredPreps.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            Chưa có bài soạn riêng khớp với bộ lọc hiện tại.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredPreps.slice(0, 9).map((prep) => (
              <article
                key={prep.id}
                className="bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-blue-300 hover:shadow-md transition-all"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-bold text-blue-800">
                      {prep.subject} · Khối {prep.grade}
                    </span>
                    <span className="font-mono-num shrink-0">Tuần {prep.weekNumber}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-950 leading-snug line-clamp-2">
                    {prep.title}
                  </h3>
                  <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Áp dụng: {prep.schoolTag}</span>
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {prep.summary}
                  </p>
                  {prep.keyTakeaways && prep.keyTakeaways.length > 0 && (
                    <ul className="space-y-1 text-[11px] text-slate-600 pt-1">
                      {prep.keyTakeaways.slice(0, 2).map((k, i) => (
                        <li key={i} className="truncate">
                          • {k}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    {isUnlocked ? 'Tài liệu nội bộ R2' : 'Xem trước · Học viên được tải'}
                  </span>
                  <button
                    type="button"
                    disabled={downloadingId === prep.id}
                    onClick={() =>
                      handleDownload({
                        kind: 'lesson-preps',
                        id: prep.id,
                        title: prep.title,
                        subject: prep.subject,
                        grade: prep.grade,
                        schoolTag: prep.schoolTag,
                        summary: prep.summary,
                        keyTakeaways: prep.keyTakeaways,
                      })
                    }
                    className={`py-2 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isUnlocked
                        ? 'bg-blue-900 hover:bg-blue-800 text-white'
                        : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200'
                    }`}
                  >
                    {isUnlocked ? <Download className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    <span>
                      {downloadingId === prep.id
                        ? 'Đang tải...'
                        : isUnlocked
                          ? 'Tải bài soạn đầy đủ'
                          : 'Mở khóa tải (10s)'}
                    </span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
          </>
        )}
      </div>

      <LibraryLeadGateModal
        item={gateItem}
        onClose={() => setGateItem(null)}
        onUnlocked={(unlockedItem, code) => {
          setSoftUnlocked(true);
          try {
            window.sessionStorage.setItem(SOFT_UNLOCK_SESSION_KEY, '1');
          } catch {
            // ignore storage quota errors
          }
          setNotice(
            `Đã mở khóa nhanh (${code}) & tải tài liệu "${unlockedItem.title}".`,
          );
        }}
        onOpenTrialCta={onOpenTrialForItem}
      />
    </section>
  );
};
