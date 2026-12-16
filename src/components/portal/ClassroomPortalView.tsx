import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  BookOpen,
  Calendar,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Printer,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  AuthPolicy,
  AuthUser,
  DayOfWeek,
  Language,
  LessonPrepRecord,
  NationalExam,
  SiteConfig,
  TimetableSlot,
  UserRole,
  VisionAnalysisMode,
} from '../../types';
import {
  roleLabel,
  submitSyncedClassExam,
  type BootstrapPayload,
  type WorkspacePayload,
} from '../../lib/api';
import type { SeasonKey, SeasonVisualTheme, SeasonalThemeConfig } from '../../lib/seasonalThemeEngine';
import { InlineEditable } from '../InlineEditable';
import { ClassroomAuthGate, type StudentLoginResult } from '../PortalAuthGates';
import {
  ClassroomPortalFeatureShowcase,
  PortalSeasonalBackdropMotif,
  PortalSeasonalTopBar,
  PortalVisualPhotoStage,
  resolveExamSubjectCoverImage,
} from '../PortalModeVisualEnhancements';
import { MicroRemediationChallenge, StudentProgressStreakCard } from '../SmartLearningRetentionWidgets';
import {
  StudentDailyChecklistCard,
  StudentDigitalPortfolioCard,
  TeacherQuickGroupReviewPanel,
} from '../RolePortalWidgets';

const StudentPracticeArena = lazy(() =>
  import('../StudentPracticeArena').then((m) => ({ default: m.StudentPracticeArena })),
);
import { StudentAssignedExamsAndSyncCard } from '../Sync360HubWidgets';

const QuickClassBanner = lazy(() =>
  import('../QuickClassHub').then((m) => ({ default: m.QuickClassBanner })),
);
const SchoolGradebookAppView = lazy(() =>
  import('../SchoolGradebookAppView').then((m) => ({ default: m.SchoolGradebookAppView })),
);
const UnifiedStudentScheduleHub = lazy(() =>
  import('../UnifiedStudentScheduleHub').then((m) => ({ default: m.UnifiedStudentScheduleHub })),
);
const LiveSyncTimetableHub = lazy(() =>
  import('../LiveSyncTimetableHub').then((m) => ({ default: m.LiveSyncTimetableHub })),
);
const ExamSmartWorkbench = lazy(() =>
  import('../ExamSmartWorkbench').then((m) => ({ default: m.ExamSmartWorkbench })),
);
const TeacherPocketCheckin = lazy(() =>
  import('../TeacherPocketCheckin').then((m) => ({ default: m.TeacherPocketCheckin })),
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

function normalizeAssetUrl(url?: string): string {
  const fallback = '/assets/aistudio/IMG_9559_62d21d91.webp';
  if (!url) return fallback;
  return url.replace(/\/assets\/aistudio\/([^/?#]+)\.jpe?g$/i, '/assets/aistudio/$1.webp');
}

function getTodayWeekday(): DayOfWeek {
  const jsDay = new Date().getDay();
  const map: Record<number, DayOfWeek> = {
    1: 'T2',
    2: 'T3',
    3: 'T4',
    4: 'T5',
    5: 'T6',
    6: 'T7',
  };
  return map[jsDay] || 'T2';
}

export interface ClassroomPortalViewProps {
  bootstrap: BootstrapPayload;
  workspace: WorkspacePayload | null;
  siteConfig: SiteConfig;
  authPolicy: AuthPolicy;
  currentUser: AuthUser | null;
  lang: Language;
  isEditingActive: boolean;
  authBusy: boolean;
  seasonTheme: SeasonVisualTheme;
  activeSeason: SeasonKey;
  seasonalConfig: SeasonalThemeConfig;
  onPreviewSeason: (s: SeasonKey | null) => void;
  zaloUrl: string;
  liveTimetable: TimetableSlot[];
  liveExams: NationalExam[];
  liveLessonPreps: LessonPrepRecord[];
  editorialArticlesTotal: number;
  isPrimaryLevelPublished: boolean;
  activeExam: NationalExam | null;
  onChangeActiveExam: (exam: NationalExam | null) => void;
  teacherDriveFeedback: string;
  teacherDriveSaving: boolean;
  onOpenTeacherDrivePicker: () => void;
  onOpenCameraIntake: (mode: VisionAnalysisMode) => void;
  onOpenQuickLookup: () => void;
  onOpenPrintDoc: (doc: { title: string; fileName: string; html: string }) => void;
  onQuickSaveConfig: (patch: Partial<SiteConfig>) => Promise<void>;
  onRefreshWorkspace?: () => Promise<void>;
  onStudentLogin: (payload: {
    method: 'STUDENT_CODE' | 'PARENT_PHONE';
    studentCode?: string;
    phoneLast4?: string;
    phone?: string;
    secret?: string;
    studentId?: string;
  }) => Promise<StudentLoginResult>;
  onSignInGmail: (
    intent?: 'PARENT' | 'STUDENT' | 'TEACHER' | 'AUTO',
    studentId?: string,
  ) => Promise<StudentLoginResult | void>;
  onQuickPreviewRole?: (role: UserRole) => Promise<void>;
  onLogout: () => Promise<void>;
  onOpenCms: (tab?: string) => void;
  onOpenNotificationPrefs?: () => void;
  onJumpToAttendance?: (centerClass: string, shiftLabel: string) => void;
  fanpageFeedSection: React.ReactNode;
}

export const ClassroomPortalView: React.FC<ClassroomPortalViewProps> = ({
  bootstrap,
  workspace,
  siteConfig,
  authPolicy,
  currentUser,
  lang,
  isEditingActive,
  authBusy,
  seasonTheme,
  activeSeason,
  seasonalConfig,
  onPreviewSeason,
  zaloUrl,
  liveTimetable,
  liveExams,
  liveLessonPreps,
  editorialArticlesTotal,
  isPrimaryLevelPublished,
  activeExam,
  onChangeActiveExam,
  teacherDriveFeedback,
  teacherDriveSaving,
  onOpenTeacherDrivePicker,
  onOpenCameraIntake,
  onOpenQuickLookup,
  onOpenPrintDoc,
  onQuickSaveConfig,
  onRefreshWorkspace,
  onStudentLogin,
  onSignInGmail,
  onQuickPreviewRole,
  onLogout,
  onOpenCms,
  onOpenNotificationPrefs,
  onJumpToAttendance,
  fanpageFeedSection,
}) => {
  const todayDay = useMemo(() => getTodayWeekday(), []);
  const [showTodayOnly, setShowTodayOnly] = useState(false);
  const [filterClass, setFilterClass] = useState<string>('ALL');
  const [filterPeriod, setFilterPeriod] = useState<'ALL' | 'SANG' | 'CHIEU' | 'TOI'>('ALL');
  const [examAnswers, setExamAnswers] = useState<Record<number, number>>({});
  const [examResult, setExamResult] = useState<{ correct: number; total: number; score: number } | null>(
    null,
  );
  const [activeAssignmentId, setActiveAssignmentId] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser?.role === 'STUDENT' && workspace?.students?.[0]?.centerClass) {
      setFilterClass(workspace.students[0].centerClass);
    } else if (!currentUser) {
      setFilterClass('ALL');
    }
  }, [currentUser, workspace]);

  useEffect(() => {
    setExamAnswers({});
    setExamResult(null);
  }, [activeExam?.id]);

  const classOptions = useMemo(() => {
    const set = new Set(liveTimetable.map((s) => s.centerClass));
    return Array.from(set).sort();
  }, [liveTimetable]);

  const filteredTimetable = useMemo(() => {
    return liveTimetable.filter((slot) => {
      if (filterClass !== 'ALL' && slot.centerClass !== filterClass) return false;
      if (filterPeriod !== 'ALL' && slot.period !== filterPeriod) return false;
      return true;
    });
  }, [liveTimetable, filterClass, filterPeriod]);

  function handleSubmitQuickExam() {
    if (!activeExam) return;
    let correct = 0;
    const missedIds: string[] = [];
    activeExam.questions.forEach((q, idx) => {
      if (examAnswers[idx] === q.correctIndex) {
        correct += 1;
      } else {
        missedIds.push(q.id);
      }
    });
    const score = Math.round((correct / activeExam.questions.length) * 10 * 100) / 100;
    setExamResult({ correct, total: activeExam.questions.length, score });
    if (currentUser && workspace?.students?.[0]) {
      const targetStudentId = currentUser.linkedStudentId || workspace.students[0].id;
      void submitSyncedClassExam({
        assignmentId: activeAssignmentId || undefined,
        examId: activeExam.id,
        studentId: targetStudentId,
        correctCount: correct,
        totalQuestions: activeExam.questions.length,
        missedQuestionIds: missedIds,
      })
        .then(() => onRefreshWorkspace?.())
        .catch(() => {
          // Keep local exam result visible even if offline
        });
    }
  }

  return (
    <main>
      {authPolicy.requireAuthForClassroom && !currentUser ? (
        <>
          <ClassroomAuthGate
            policy={authPolicy}
            siteConfig={siteConfig}
            authBusy={authBusy}
            seasonTheme={seasonTheme}
            activeSeason={activeSeason}
            allowVisitorPreview={seasonalConfig.allowVisitorPreview}
            onPreviewSeason={onPreviewSeason}
            zaloUrl={zaloUrl}
            onStudentLogin={onStudentLogin}
            onSignInGmail={onSignInGmail}
            onQuickPreviewRole={onQuickPreviewRole}
            onOpenQuickLookup={onOpenQuickLookup}
          />
          <ClassroomPortalFeatureShowcase
            seasonTheme={seasonTheme}
            stats={{
              timetableCount: liveTimetable.length,
              teachersCount: bootstrap.stats.teachersCount || bootstrap.teachers.length,
              examsCount: liveExams.length,
              editorialArticlesTotal,
              studentsCount: bootstrap.stats.activeStudents,
            }}
            allowDemoPreview={authPolicy.allowDemoPreview}
            onOpenQuickLookup={onOpenQuickLookup}
            onQuickPreviewStudent={
              onQuickPreviewRole ? () => onQuickPreviewRole('STUDENT') : undefined
            }
            onQuickPreviewTeacher={
              onQuickPreviewRole ? () => onQuickPreviewRole('TEACHER') : undefined
            }
          />
          {fanpageFeedSection}
        </>
      ) : (
        <>
          {currentUser && (
            <div className="bg-blue-50/70 border-b border-blue-200/80">
              <div className="max-w-7xl mx-auto px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-slate-800">
                  <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
                  <span>
                    Đang vào lớp: <strong>{currentUser.name}</strong> ·{' '}
                    <span className="font-semibold text-blue-900">
                      {roleLabel(currentUser.role, lang)}
                    </span>
                  </span>
                  {currentUser.role === 'STUDENT' && workspace?.students?.[0] && (
                    <span className="font-mono-num text-slate-600">
                      · {workspace.students[0].code} ({workspace.students[0].centerClass})
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {onOpenNotificationPrefs && (
                    <button
                      type="button"
                      onClick={onOpenNotificationPrefs}
                      className="inline-flex items-center gap-1 font-semibold text-amber-800 hover:text-amber-950 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      <span>Cài đặt nhắc trước 10 phút</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onLogout()}
                    className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Đổi tài khoản / Đăng xuất</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {currentUser && workspace && (
            <section className="bg-white border-b border-slate-200">
              <div className="max-w-7xl mx-auto px-6 py-5">
                <Suspense
                  fallback={
                    <div className="p-6 text-center text-xs text-slate-500">
                      Đang tải phân hệ...
                    </div>
                  }
                >
                  <QuickClassBanner
                    user={currentUser}
                    timetable={liveTimetable}
                    students={workspace.students}
                    checkins={workspace.classCheckins || []}
                    leadMinutes={
                      workspace.myNotificationPref?.leadMinutes ??
                      bootstrap.notificationLeadMinutes ??
                      10
                    }
                    onCheckedIn={() => {
                      onRefreshWorkspace?.();
                    }}
                    onOpenExamForSubject={() => {
                      document
                        .getElementById('luyen-de-gdpt')
                        ?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    onJumpToAttendance={onJumpToAttendance}
                    onOpenNotificationPrefs={onOpenNotificationPrefs}
                  />
                </Suspense>
              </div>
            </section>
          )}

          {currentUser?.role === 'STUDENT' && workspace && workspace.students?.[0] && (
            <section className="bg-slate-50 border-b border-slate-200">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 space-y-4">
                <StudentProgressStreakCard
                  student={workspace.students[0]}
                  attendance={workspace.attendance || []}
                  scores={workspace.scores || []}
                  viewerMode="STUDENT"
                />
                <StudentDailyChecklistCard
                  student={workspace.students[0]}
                  checklists={workspace.studyChecklists || []}
                  attendance={workspace.attendance || []}
                  pedagogicalNotes={workspace.pedagogicalNotes || []}
                  lessonPreps={liveLessonPreps}
                  exams={liveExams}
                  onStartExam={(exam) => {
                    setActiveAssignmentId(null);
                    onChangeActiveExam(exam);
                    setExamAnswers({});
                    setExamResult(null);
                    document
                      .getElementById('luyen-de-gdpt')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  onRefresh={onRefreshWorkspace}
                />
                <StudentDigitalPortfolioCard
                  student={workspace.students[0]}
                  attendance={workspace.attendance || []}
                  pedagogicalNotes={workspace.pedagogicalNotes || []}
                />
                <Suspense
                  fallback={
                    <div className="p-6 text-center text-xs text-slate-500">
                      Đang tải phân hệ...
                    </div>
                  }
                >
                  <SchoolGradebookAppView
                    student={workspace.students[0]}
                    schoolScores={workspace.schoolScores || []}
                    centerPracticeScores={workspace.centerPracticeScores || []}
                    legacyScores={workspace.scores || []}
                    auditLogs={workspace.schoolScoreAuditLogs || []}
                    interventionAlerts={workspace.interventionAlerts || []}
                    pendingUploads={workspace.pendingGradebookUploads || []}
                    exams={liveExams}
                    teacherResources={workspace.teacherResources || []}
                    viewerRole="STUDENT"
                    onRefresh={onRefreshWorkspace}
                    onStartExam={(exam) => {
                      setActiveAssignmentId(null);
                      onChangeActiveExam(exam);
                      setExamAnswers({});
                      setExamResult(null);
                      document
                        .getElementById('luyen-de-gdpt')
                        ?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  />
                </Suspense>
                <StudentAssignedExamsAndSyncCard
                  student={workspace.students[0]}
                  assignments={workspace.classExamAssignments || []}
                  exams={liveExams}
                  onStartExam={(exam, asgId) => {
                    setActiveAssignmentId(asgId);
                    onChangeActiveExam(exam);
                    setExamAnswers({});
                    setExamResult(null);
                    document
                      .getElementById('luyen-de-gdpt')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  onOpenCameraIntake={() => onOpenCameraIntake('SCORE_PAPER')}
                />
                <Suspense
                  fallback={
                    <div className="p-4 text-xs text-slate-500 bg-white border border-slate-200 rounded-xl">
                      Đang tải Thời khóa biểu cá nhân &amp; TKB Chính khóa trường...
                    </div>
                  }
                >
                  <UnifiedStudentScheduleHub
                    student={workspace.students[0]}
                    allTimetableSlots={liveTimetable}
                    specialBlocks={
                      workspace.timetableSpecialBlocks || bootstrap.timetableSpecialBlocks || []
                    }
                    schoolSchedules={workspace.schoolSchedules || []}
                    scores={workspace.scores || []}
                    siteConfig={siteConfig}
                    viewerRole="STUDENT"
                    canEditProfile
                    canEditSchoolTimetable
                    onProfileOrScheduleSaved={onRefreshWorkspace}
                  />
                </Suspense>
                <Suspense
                  fallback={
                    <div className="p-6 text-center text-xs text-slate-500">
                      Đang tải phân hệ...
                    </div>
                  }
                >
                  <LiveSyncTimetableHub
                    currentUser={currentUser}
                    timetableChanges={workspace.timetableChanges || []}
                    timetableChangeAcks={workspace.timetableChangeAcks || []}
                    schoolSchedules={workspace.schoolSchedules || []}
                    onRefresh={onRefreshWorkspace}
                    onOpenCameraForTimetable={() => onOpenCameraIntake('SCHOOL_TIMETABLE')}
                  />
                </Suspense>
              </div>
            </section>
          )}

          {currentUser?.role === 'TEACHER' && (
            <section className="bg-blue-950 text-white border-b border-blue-900">
              <div className="max-w-7xl mx-auto px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                    Không gian nhanh của Giáo viên · {currentUser.name}
                  </p>
                  <p className="text-xs text-blue-100 mt-0.5">
                    Chụp ảnh đề giấy giao lớp, cập nhật điểm kèm ảnh bài thi, tải bảng Excel hoặc gửi tài liệu Google Drive.
                  </p>
                  {teacherDriveFeedback && (
                    <p className="text-xs text-emerald-300 font-semibold mt-1">{teacherDriveFeedback}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href="/#exam-studio?draftId=tks-active-draft"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#C8102E] hover:bg-[#A30D25] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Soạn Đề Thi &amp; Tài Liệu (Chuẩn Bộ GD&amp;ĐT)</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => onOpenCameraIntake('EXAM_DIGITIZE')}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Chụp ảnh &amp; Nhập liệu (Đề / Điểm / TKB)</span>
                  </button>
                  <button
                    type="button"
                    disabled={teacherDriveSaving}
                    onClick={onOpenTeacherDrivePicker}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{teacherDriveSaving ? 'Đang gửi...' : 'Gửi tài liệu từ Google Drive'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCms('teacher-portal')}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    <span>Mở Hồ sơ, Lịch rảnh &amp; TKB</span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {workspace &&
            currentUser &&
            ['TEACHER', 'MANAGER', 'ADMIN', 'SUPER_ADMIN'].includes(currentUser.role) && (
              <section className="bg-slate-50 border-b border-slate-200">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
                  <TeacherQuickGroupReviewPanel
                    students={workspace.students || []}
                    makeupRequests={workspace.makeupRequests || []}
                    onRefresh={onRefreshWorkspace}
                  />
                  <Suspense
                    fallback={
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 text-xs text-slate-500">
                        Đang tải Teacher Pocket Mode (Chấm trả bài 1-chạm)...
                      </div>
                    }
                  >
                    <TeacherPocketCheckin />
                  </Suspense>
                </div>
              </section>
            )}

          <section
            className={`${seasonTheme.surfaceTintClass} border-b ${seasonTheme.cardBorderClass} relative overflow-hidden`}
          >
            <PortalSeasonalBackdropMotif theme={seasonTheme} />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-10 sm:pt-7 sm:pb-12 relative z-10 space-y-5">
              <PortalSeasonalTopBar
                seasonTheme={seasonTheme}
                activeSeason={activeSeason}
                allowVisitorPreview={seasonalConfig.allowVisitorPreview}
                onPreviewSeason={onPreviewSeason}
                shareTitle={`${siteConfig.centerName} — Cổng Vào Lớp`}
                shareText={siteConfig.heroSubtitleTeacherStudent}
                zaloUrl={zaloUrl}
              />

              <div
                className={`rounded-2xl overflow-hidden border ${seasonTheme.heroFrameBorderClass} bg-white shadow-xl shadow-slate-900/10`}
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                  <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between space-y-6">
                    <div className="space-y-3.5">
                      <p
                        className="text-xs font-extrabold tracking-wide uppercase flex flex-wrap items-center gap-2"
                        style={{ color: seasonTheme.accentPrimaryHex }}
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>Cổng Vào Lớp · Giáo viên &amp; Học sinh</span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <InlineEditable
                          value={siteConfig.slogan}
                          editMode={isEditingActive}
                          onSave={(val) => onQuickSaveConfig({ slogan: val })}
                          className="text-slate-500 font-semibold normal-case tracking-normal"
                        />
                      </p>
                      <InlineEditable
                        as="h1"
                        value={siteConfig.heroTitleTeacherStudent}
                        editMode={isEditingActive}
                        onSave={(val) => onQuickSaveConfig({ heroTitleTeacherStudent: val })}
                        className="text-2xl sm:text-3xl lg:text-[36px] font-extrabold tracking-tight text-slate-950 leading-[1.16]"
                      />
                      <InlineEditable
                        as="p"
                        multiline
                        value={siteConfig.heroSubtitleTeacherStudent}
                        editMode={isEditingActive}
                        onSave={(val) => onQuickSaveConfig({ heroSubtitleTeacherStudent: val })}
                        className="text-sm sm:text-[15px] text-slate-600 leading-relaxed max-w-2xl"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <a
                        href="#tkb-tuan"
                        className={`inline-flex items-center gap-2 px-4 sm:px-5 min-h-[44px] text-xs sm:text-sm font-bold rounded-xl shadow-md transition-all whitespace-nowrap ${seasonTheme.buttonPrimaryClass}`}
                      >
                        <Calendar className="w-4 h-4 shrink-0" />
                        <span>Xem Thời khóa biểu Tuần</span>
                      </a>
                      <a
                        href="#luyen-de-gdpt"
                        className={`inline-flex items-center gap-2 px-4 min-h-[44px] text-xs sm:text-sm font-bold rounded-xl transition-colors whitespace-nowrap ${seasonTheme.buttonSecondaryClass}`}
                      >
                        <BookOpen className="w-4 h-4 shrink-0" />
                        <span>Luyện đề GDPT 2018</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          if (currentUser) {
                            onOpenCms('scores');
                          } else {
                            onSignInGmail('AUTO').catch(() => {});
                          }
                        }}
                        className="inline-flex items-center gap-2 px-4 min-h-[44px] text-xs sm:text-sm font-bold text-amber-950 bg-amber-100/90 hover:bg-amber-200/80 border border-amber-300 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>Chụp bài kiểm tra</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-4 pt-5 border-t border-slate-100 text-xs">
                      <div>
                        <p
                          className="font-mono-num text-lg sm:text-xl font-extrabold"
                          style={{ color: seasonTheme.accentPrimaryHex }}
                        >
                          {liveTimetable.length} ca học
                        </p>
                        <p className="text-slate-500 mt-0.5">Sáng · Chiều · Tối đồng bộ</p>
                      </div>
                      <div>
                        <p
                          className="font-mono-num text-lg sm:text-xl font-extrabold"
                          style={{ color: seasonTheme.accentPrimaryHex }}
                        >
                          {bootstrap.teachers.length} giáo viên
                        </p>
                        <p className="text-slate-500 mt-0.5">Đứng lớp &amp; Trả bài trực tiếp</p>
                      </div>
                      <div>
                        <p className="font-mono-num text-lg sm:text-xl font-extrabold text-amber-700">
                          {liveExams.length} bộ đề
                        </p>
                        <p className="text-slate-500 mt-0.5">Chuẩn quốc gia GDPT 2018</p>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-5">
                    <PortalVisualPhotoStage
                      seasonTheme={seasonTheme}
                      minHeightClass="min-h-[250px] sm:min-h-[300px] lg:min-h-full"
                      slides={[
                        {
                          id: 'ts-hero-1',
                          eyebrow: siteConfig.centerName,
                          title: 'Lớp học năng động · Kèm sát từng học sinh',
                          caption: siteConfig.heroCaption || siteConfig.philosophy,
                          imageUrl:
                            normalizeAssetUrl(siteConfig.heroImageUrl) ||
                            '/assets/activities/classroom_review.jpg',
                        },
                        {
                          id: 'ts-hero-2',
                          eyebrow: 'Ôn luyện chuẩn GDPT 2018',
                          title: 'Làm đề trực tuyến — Xem lời giải tức thì',
                          caption: isPrimaryLevelPublished
                            ? 'Kho đề bám sát chương trình Tiểu học – THCS – Tuyển sinh 10 An Giang.'
                            : 'Kho đề bám sát chương trình THCS – THPT & Tuyển sinh 10 An Giang.',
                          imageUrl: '/assets/activities/exam_prep.jpg',
                        },
                        {
                          id: 'ts-hero-3',
                          eyebrow: 'Tổ Giáo viên Trả kiểm bài Nhân Trí',
                          title: 'Vững bài cũ, sẵn sàng bài mới mỗi buổi học',
                          caption:
                            'Tự động bố trí ca tối 17h30–19h00 khi trùng giờ Thể dục tại trường.',
                          imageUrl: '/assets/activities/math_geometry.jpg',
                        },
                      ]}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section id="tkb-tuan" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-14 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p
                  className="text-xs font-extrabold uppercase tracking-wide"
                  style={{ color: seasonTheme.accentPrimaryHex }}
                >
                  Đồng bộ lịch giáo viên &amp; lịch học sinh
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 mt-0.5">
                  Thời khóa biểu động tuần hiện tại
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterClass}
                  onChange={(e) => setFilterClass(e.target.value)}
                  className="min-h-[40px] px-3 text-xs font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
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
                      onClick={() => setFilterPeriod(p.id as 'ALL' | 'SANG' | 'CHIEU' | 'TOI')}
                      className={`px-3 min-h-[40px] cursor-pointer transition-colors whitespace-nowrap ${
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
                    onClick={() => setShowTodayOnly(true)}
                    className={`px-3 min-h-[40px] cursor-pointer transition-colors whitespace-nowrap ${
                      showTodayOnly
                        ? 'text-white'
                        : 'bg-white text-slate-700 hover:bg-slate-50'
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
                    onClick={() => setShowTodayOnly(false)}
                    className={`px-3 min-h-[40px] cursor-pointer transition-colors whitespace-nowrap ${
                      !showTodayOnly
                        ? 'text-white'
                        : 'bg-white text-slate-700 hover:bg-slate-50'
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
                    className="h-9 px-3 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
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
                                <span className="text-red-700 font-semibold">
                                  {' '}
                                  · Học bù Thể dục
                                </span>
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

          {siteConfig.enableOnlineExams && (
            <section
              id="luyen-de-gdpt"
              className={`${seasonTheme.surfaceTintClass} border-y ${seasonTheme.cardBorderClass} py-12 sm:py-16`}
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div>
                    <p
                      className="text-xs font-extrabold uppercase tracking-wide"
                      style={{ color: seasonTheme.accentPrimaryHex }}
                    >
                      Thực hành trực tiếp &amp; Chấm điểm tức thì
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 mt-0.5">
                      Thư viện Đề chuẩn Quốc gia (GDPT 2018)
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-md">
                    Học sinh có thể làm bài ngay tại đây; đăng nhập Gmail để tự động lưu điểm vào Học bạ Online.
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
                    student={workspace?.students?.[0] || null}
                    liveExams={liveExams}
                  />
                </Suspense>

                {activeExam ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
                      <div>
                        <p className="text-xs text-blue-900 font-semibold">
                          Khối {activeExam.grade} · {activeExam.subject} · {activeExam.durationMinutes}{' '}
                          phút
                        </p>
                        <h3 className="text-lg font-bold text-slate-950 mt-0.5">
                          {activeExam.title}
                        </h3>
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>
                            {examResult ? 'In đề + Đáp án (Logo)' : 'In / Tải đề (Logo)'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onChangeActiveExam(null);
                            setExamResult(null);
                            setExamAnswers({});
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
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
                              let cls =
                                'border-slate-200 hover:border-blue-400 bg-white text-slate-800';
                              if (showGrading && isRight) {
                                cls =
                                  'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold';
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
                                  onClick={() =>
                                    setExamAnswers((prev) => ({ ...prev, [idx]: optIdx }))
                                  }
                                  className={`text-left px-3.5 py-2.5 text-xs border rounded-lg transition-colors cursor-pointer ${cls}`}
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
                            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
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
                          Đã chọn {Object.keys(examAnswers).length}/{activeExam.questions.length} câu
                          hỏi.
                        </p>
                      )}
                      {!examResult && (
                        <button
                          type="button"
                          onClick={handleSubmitQuickExam}
                          className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                        >
                          Nộp bài &amp; Xem đáp án
                        </button>
                      )}
                    </div>
                    {examResult && (
                      <MicroRemediationChallenge exam={activeExam} answers={examAnswers} />
                    )}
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
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
                            <p className="text-xs text-slate-600 line-clamp-2">
                              {ex.curriculumStandard}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                onChangeActiveExam(ex);
                                setExamAnswers({});
                                setExamResult(null);
                              }}
                              className={`min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${seasonTheme.buttonPrimaryClass}`}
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
                                  fileName: `DeThi_NhanTri_Lop${ex.grade}_${ex.id.slice(
                                    0,
                                    6,
                                  )}.html`,
                                  html: buildExamDocumentHtml({
                                    exam: ex,
                                    includeAnswerKey: false,
                                    studentName: currentUser?.name,
                                    siteConfig,
                                  }),
                                });
                              }}
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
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
          )}

          {fanpageFeedSection}
        </>
      )}
    </main>
  );
};
