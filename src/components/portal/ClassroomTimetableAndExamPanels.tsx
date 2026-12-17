import React, { Suspense, lazy } from 'react';
import { Printer } from 'lucide-react';
import type {
  AuthUser,
  DayOfWeek,
  NationalExam,
  SiteConfig,
  Student,
  TimetableSlot,
} from '../../types';
import type { SeasonVisualTheme } from '../../lib/seasonalThemeEngine';
import { resolveExamSubjectCoverImage } from '../PortalModeVisualEnhancements';
import { MicroRemediationChallenge } from '../SmartLearningRetentionWidgets';

const StudentPracticeArena = lazy(() =>
  import('../StudentPracticeArena').then((m) => ({ default: m.StudentPracticeArena })),
);
const ExamSmartWorkbench = lazy(() =>
  import('../ExamSmartWorkbench').then((m) => ({ default: m.ExamSmartWorkbench })),
);
const NhanTriStudentExamHub = lazy(() =>
  import('../NhanTriStudentExamHub').then((m) => ({ default: m.NhanTriStudentExamHub })),
);

const DAYS: DayOfWeek[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const DAY_LABELS: Record<DayOfWeek, string> = {
  T2: 'Thứ 2',
  T3: 'Thứ 3',
  T4: 'Thứ 4',
  T5: 'Thứ 5',
  T6: 'Thứ 6',
  T7: 'Thứ 7',
};

export interface ClassroomDynamicTimetableSectionProps {
  seasonTheme: SeasonVisualTheme;
  todayDay: DayOfWeek;
  showTodayOnly: boolean;
  onChangeShowTodayOnly: (todayOnly: boolean) => void;
  filterClass: string;
  onChangeFilterClass: (val: string) => void;
  classOptions: string[];
  filterPeriod: 'ALL' | 'SANG' | 'CHIEU' | 'TOI';
  onChangeFilterPeriod: (val: 'ALL' | 'SANG' | 'CHIEU' | 'TOI') => void;
  filteredTimetable: TimetableSlot[];
  currentUser: AuthUser | null;
  onOpenCms: (tab?: string) => void;
  compactPadding?: boolean;
}

export const ClassroomDynamicTimetableSection: React.FC<ClassroomDynamicTimetableSectionProps> = ({
  seasonTheme,
  todayDay,
  showTodayOnly,
  onChangeShowTodayOnly,
  filterClass,
  onChangeFilterClass,
  classOptions,
  filterPeriod,
  onChangeFilterPeriod,
  filteredTimetable,
  currentUser,
  onOpenCms,
  compactPadding = false,
}) => {
  return (
    <section
      id="tkb-tuan"
      className={
        compactPadding
          ? 'space-y-5'
          : 'max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-6'
      }
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p
            className="text-xs font-extrabold uppercase tracking-wide"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            Đồng bộ lịch giáo viên &amp; lịch học sinh
          </p>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 mt-0.5">
            Thời khóa biểu động tuần hiện tại
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterClass}
            onChange={(e) => onChangeFilterClass(e.target.value)}
            aria-label="Lọc theo lớp"
            className="min-h-[44px] px-3 text-xs font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
          >
            <option value="ALL">Tất cả khối lớp ({classOptions.length})</option>
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="inline-flex border border-slate-200 rounded-xl overflow-hidden text-xs font-bold bg-white shadow-xs">
            {[
              { id: 'ALL', label: 'Cả ngày' },
              { id: 'SANG', label: 'Sáng' },
              { id: 'CHIEU', label: 'Chiều' },
              { id: 'TOI', label: 'Tối / Bù TD' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangeFilterPeriod(p.id as 'ALL' | 'SANG' | 'CHIEU' | 'TOI')}
                className={`px-3 min-h-[44px] cursor-pointer transition-colors whitespace-nowrap ${
                  filterPeriod === p.id
                    ? 'text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
                style={
                  filterPeriod === p.id
                    ? { backgroundColor: seasonTheme.accentPrimaryHex }
                    : undefined
                }
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="inline-flex border border-slate-200 rounded-xl overflow-hidden text-xs font-bold bg-white shadow-xs">
            <button
              type="button"
              onClick={() => onChangeShowTodayOnly(true)}
              className={`px-3 min-h-[44px] cursor-pointer transition-colors whitespace-nowrap ${
                showTodayOnly ? 'text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
              }`}
              style={
                showTodayOnly
                  ? { backgroundColor: seasonTheme.accentPrimaryHex }
                  : undefined
              }
            >
              Hôm nay ({DAY_LABELS[todayDay]})
            </button>
            <button
              type="button"
              onClick={() => onChangeShowTodayOnly(false)}
              className={`px-3 min-h-[44px] cursor-pointer transition-colors whitespace-nowrap ${
                !showTodayOnly ? 'text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
              }`}
              style={
                !showTodayOnly
                  ? { backgroundColor: seasonTheme.accentPrimaryHex }
                  : undefined
              }
            >
              Cả tuần
            </button>
          </div>

          {currentUser && (
            <button
              type="button"
              onClick={() => onOpenCms('timetable')}
              className="min-h-[44px] px-3.5 text-xs font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl cursor-pointer whitespace-nowrap"
            >
              Xếp lịch / Dạy thay
            </button>
          )}
        </div>
      </div>

      <div
        className={`grid gap-4 ${
          showTodayOnly ? 'md:grid-cols-1 max-w-2xl' : 'md:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {(showTodayOnly ? [todayDay] : DAYS).map((day) => {
          const daySlots = filteredTimetable.filter((s) => s.day === day);
          const isToday = day === todayDay;
          return (
            <div
              key={day}
              className={`bg-white rounded-2xl overflow-hidden flex flex-col border transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                isToday
                  ? `${seasonTheme.accentBorderClass} ring-1 ring-slate-900/5 shadow-sm`
                  : 'border-slate-200/90'
              }`}
            >
              <div
                className={`px-4 py-3 border-b flex items-center justify-between ${
                  isToday
                    ? `${seasonTheme.accentSoftBgClass} ${seasonTheme.accentBorderClass}`
                    : 'bg-slate-50/80 border-slate-200'
                }`}
              >
                <span className="text-xs font-extrabold text-slate-950 flex items-center gap-2">
                  <span>{DAY_LABELS[day]}</span>
                  {isToday && (
                    <span
                      className="text-[11px] font-bold"
                      style={{ color: seasonTheme.accentPrimaryHex }}
                    >
                      · Hôm nay
                    </span>
                  )}
                </span>
                <span className="font-mono-num text-[11px] font-semibold text-slate-500">
                  {daySlots.length} ca
                </span>
              </div>
              <div className="divide-y divide-slate-100 flex-1">
                {daySlots.length === 0 ? (
                  <p className="p-4 text-xs text-slate-400">
                    Không có lịch theo bộ lọc hiện tại.
                  </p>
                ) : (
                  daySlots.map((slot) => (
                    <div
                      key={slot.id}
                      className="p-3.5 space-y-1 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span
                          className="font-mono-num font-bold"
                          style={{ color: seasonTheme.accentPrimaryHex }}
                        >
                          {slot.timeRange}
                        </span>
                        <span className="font-bold text-slate-700">{slot.centerClass}</span>
                      </div>
                      <p className="text-sm font-extrabold text-slate-950">{slot.subject}</p>
                      <p className="text-xs text-slate-600">
                        {slot.teacherName} · {slot.room}
                        {slot.slotType === 'BU_THE_DUC' && (
                          <span className="text-red-700 font-semibold"> · Học bù Thể dục</span>
                        )}
                      </p>
                      {slot.note && (
                        <p className="text-[11px] text-slate-500 italic">{slot.note}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export interface ClassroomExamLibrarySectionProps {
  seasonTheme: SeasonVisualTheme;
  siteConfig: SiteConfig;
  currentUser: AuthUser | null;
  student: Student | null;
  liveExams: NationalExam[];
  activeExam: NationalExam | null;
  examAnswers: Record<number, number>;
  examResult: { correct: number; total: number; score: number } | null;
  onSelectExamAnswer: (questionIdx: number, optIdx: number) => void;
  onSubmitQuickExam: () => void;
  onSelectExam: (exam: NationalExam | null) => void;
  onOpenPrintDoc: (doc: { title: string; fileName: string; html: string }) => void;
  compactPadding?: boolean;
}

export const ClassroomExamLibrarySection: React.FC<ClassroomExamLibrarySectionProps> = ({
  seasonTheme,
  siteConfig,
  currentUser,
  student,
  liveExams,
  activeExam,
  examAnswers,
  examResult,
  onSelectExamAnswer,
  onSubmitQuickExam,
  onSelectExam,
  onOpenPrintDoc,
  compactPadding = false,
}) => {
  if (!siteConfig.enableOnlineExams) return null;

  return (
    <section
      id="luyen-de-gdpt"
      className={
        compactPadding
          ? 'space-y-6'
          : `${seasonTheme.surfaceTintClass} border-y ${seasonTheme.cardBorderClass} py-12 sm:py-16`
      }
    >
      <div className={compactPadding ? 'space-y-6' : 'max-w-7xl mx-auto px-4 sm:px-6 space-y-6'}>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p
              className="text-xs font-extrabold uppercase tracking-wide"
              style={{ color: seasonTheme.accentPrimaryHex }}
            >
              Thực hành trực tiếp &amp; Chấm điểm tức thì
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 mt-0.5">
              Thư viện Đề chuẩn Quốc gia (GDPT 2018)
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md">
            Học sinh có thể làm bài ngay tại đây; đăng nhập để tự động lưu điểm vào Học bạ Online.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="p-5 bg-white border border-slate-200 rounded-2xl text-xs text-slate-500">
              Đang tải Đấu trường Tự Luyện chuyên đề Long Xuyên...
            </div>
          }
        >
          <StudentPracticeArena
            currentUser={currentUser}
            student={student}
            liveExams={liveExams}
          />
        </Suspense>

        <Suspense
          fallback={
            <div className="p-5 bg-white border border-slate-200 rounded-2xl text-xs text-slate-500">
              Đang tải Kho Thực hành &amp; Bài Kiểm thử theo lớp Nhân Trí...
            </div>
          }
        >
          <NhanTriStudentExamHub
            studentId={student?.id || currentUser?.linkedStudentId || currentUser?.id}
            studentName={student?.fullName || currentUser?.name}
            studentClass={student?.centerClass || ''}
          />
        </Suspense>

        {activeExam ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs text-blue-900 font-semibold">
                  Khối {activeExam.grade} · {activeExam.subject} · {activeExam.durationMinutes} phút
                </p>
                <h3 className="text-lg font-bold text-slate-950 mt-0.5">{activeExam.title}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const { buildExamDocumentHtml } = await import(
                      '../../lib/brandedDocumentExporter'
                    );
                    const ansByQ: Record<string, number> = {};
                    activeExam.questions.forEach((q, idx) => {
                      if (examAnswers[idx] !== undefined) ansByQ[q.id] = examAnswers[idx];
                    });
                    onOpenPrintDoc({
                      title: `${activeExam.title}${examResult ? ' (Kèm Đáp án)' : ''}`,
                      fileName: `DeThi_NhanTri_Lop${activeExam.grade}_${activeExam.id.slice(
                        0,
                        6,
                      )}.html`,
                      html: buildExamDocumentHtml({
                        exam: activeExam,
                        includeAnswerKey: Boolean(examResult),
                        studentName: currentUser?.name,
                        studentAnswers: ansByQ,
                        scoreOutOf10: examResult?.score,
                        siteConfig,
                      }),
                    });
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 text-xs font-bold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{examResult ? 'In đề + Đáp án (Logo)' : 'In / Tải đề (Logo)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectExam(null)}
                  className="min-h-[44px] px-3.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Quay lại danh sách đề
                </button>
              </div>
            </div>

            <div className="space-y-5">
              {activeExam.questions.map((q, idx) => (
                <div key={q.id} className="space-y-2.5">
                  <p className="text-sm font-semibold text-slate-950">
                    Câu {idx + 1}. {q.prompt}
                  </p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const picked = examAnswers[idx] === optIdx;
                      const showGrading = examResult !== null;
                      const isRight = optIdx === q.correctIndex;
                      let cls = 'border-slate-200 hover:border-blue-400 bg-white text-slate-800';
                      if (showGrading && isRight) {
                        cls = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold';
                      } else if (showGrading && picked && !isRight) {
                        cls = 'border-red-500 bg-red-50 text-red-900';
                      } else if (picked) {
                        cls = 'border-blue-900 bg-blue-50 text-blue-950 font-semibold';
                      }
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={showGrading}
                          onClick={() => onSelectExamAnswer(idx, optIdx)}
                          className={`min-h-[44px] text-left px-3.5 py-2.5 text-xs border rounded-xl transition-colors cursor-pointer ${cls}`}
                        >
                          <span className="font-mono-num font-bold mr-2">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {examResult && (
                    <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                      Giải thích: {q.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
              {examResult ? (
                <div className="text-sm">
                  <span className="text-slate-600">Kết quả: </span>
                  <span className="font-mono-num font-bold text-blue-950 text-base">
                    {examResult.score}/10
                  </span>
                  <span className="text-slate-500 ml-2">
                    (Đúng {examResult.correct}/{examResult.total} câu)
                  </span>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Đã chọn {Object.keys(examAnswers).length}/{activeExam.questions.length} câu hỏi.
                </p>
              )}
              {!examResult && (
                <button
                  type="button"
                  onClick={onSubmitQuickExam}
                  className="min-h-[44px] px-5 text-sm font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl cursor-pointer"
                >
                  Nộp bài &amp; Xem đáp án
                </button>
              )}
            </div>
            {examResult && <MicroRemediationChallenge exam={activeExam} answers={examAnswers} />}
            <Suspense
              fallback={
                <div className="p-4 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl">
                  Đang tải bảng nháp toán học &amp; máy tính thông minh...
                </div>
              }
            >
              <ExamSmartWorkbench examTitle={activeExam.title} />
            </Suspense>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {liveExams.map((ex) => (
              <article
                key={ex.id}
                className="group bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col sm:flex-row items-stretch shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
              >
                <div className="sm:w-36 md:w-40 aspect-[16/9] sm:aspect-auto bg-slate-100 shrink-0 overflow-hidden">
                  <img
                    src={resolveExamSubjectCoverImage(ex.subject)}
                    alt={`Đề luyện tập môn ${ex.subject} khối ${ex.grade}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = '/assets/activities/exam_prep.jpg';
                    }}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-4 sm:p-5 flex-1 min-w-0 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <p
                      className="text-xs font-bold font-mono-num"
                      style={{ color: seasonTheme.accentPrimaryHex }}
                    >
                      Khối {ex.grade} · {ex.subject} · {ex.durationMinutes} phút ·{' '}
                      {ex.questions.length} câu
                    </p>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-950 leading-snug">
                      {ex.title}
                    </h3>
                    <p className="text-xs text-slate-600 line-clamp-2">{ex.curriculumStandard}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectExam(ex)}
                      className={`min-h-[44px] px-4 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${seasonTheme.buttonPrimaryClass}`}
                    >
                      Làm bài ngay
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const { buildExamDocumentHtml } = await import(
                          '../../lib/brandedDocumentExporter'
                        );
                        onOpenPrintDoc({
                          title: ex.title,
                          fileName: `DeThi_NhanTri_Lop${ex.grade}_${ex.id.slice(0, 6)}.html`,
                          html: buildExamDocumentHtml({
                            exam: ex,
                            includeAnswerKey: false,
                            studentName: currentUser?.name,
                            siteConfig,
                          }),
                        });
                      }}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                      title="In hoặc tải đề thi có gắn Logo & Watermark Nhân Trí"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>In đề</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
