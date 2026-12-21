import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BellRing,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckSquare,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  PenTool,
  ShieldCheck,
  Sparkles,
  Sun,
  Tag,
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
} from '../PortalModeVisualEnhancements';
import { StudentProgressStreakCard } from '../SmartLearningRetentionWidgets';
import {
  StudentDailyChecklistCard,
  StudentDigitalPortfolioCard,
  TeacherQuickGroupReviewPanel,
} from '../RolePortalWidgets';
import { StudentAssignedExamsAndSyncCard } from '../Sync360HubWidgets';
import {
  ClassroomDynamicTimetableSection,
  ClassroomExamLibrarySection,
} from './ClassroomTimetableAndExamPanels';

const PortalNotebookLabelModal = lazy(() =>
  import('./PortalNotebookLabelModal').then((m) => ({ default: m.PortalNotebookLabelModal })),
);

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
const TeacherPocketCheckin = lazy(() =>
  import('../TeacherPocketCheckin').then((m) => ({ default: m.TeacherPocketCheckin })),
);

export type ClassroomTab =
  | 'POCKET'
  | 'TODAY'
  | 'PRACTICE'
  | 'TIMETABLE'
  | 'EXAMS'
  | 'PORTFOLIO';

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

function isTeacherRole(role?: UserRole): boolean {
  return Boolean(role && ['TEACHER', 'MANAGER', 'ADMIN', 'SUPER_ADMIN'].includes(role));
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
  const isTeacher = isTeacherRole(currentUser?.role);
  const [classroomTab, setClassroomTab] = useState<ClassroomTab>(isTeacher ? 'POCKET' : 'TODAY');
  const [showTodayOnly, setShowTodayOnly] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : true,
  );
  const [filterClass, setFilterClass] = useState<string>('ALL');
  const [filterPeriod, setFilterPeriod] = useState<'ALL' | 'SANG' | 'CHIEU' | 'TOI'>('ALL');
  const [examAnswers, setExamAnswers] = useState<Record<number, number>>({});
  const [examResult, setExamResult] = useState<{ correct: number; total: number; score: number } | null>(
    null,
  );
  const [activeAssignmentId, setActiveAssignmentId] = useState<string | null>(null);
  const [showLabelModal, setShowLabelModal] = useState(false);

  useEffect(() => {
    setClassroomTab(isTeacherRole(currentUser?.role) ? 'POCKET' : 'TODAY');
  }, [currentUser?.role, currentUser?.id]);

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

  const activeStudent = workspace?.students?.[0] || null;

  function openExamInPracticeTab(exam: NationalExam, assignmentId: string | null = null) {
    setActiveAssignmentId(assignmentId);
    onChangeActiveExam(exam);
    setExamAnswers({});
    setExamResult(null);
    setClassroomTab(isTeacher ? 'EXAMS' : 'PRACTICE');
    window.setTimeout(() => {
      document.getElementById('luyen-de-gdpt')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  }

  function handleSelectExam(exam: NationalExam | null) {
    onChangeActiveExam(exam);
    setExamAnswers({});
    setExamResult(null);
  }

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
    if (currentUser && activeStudent) {
      const targetStudentId = currentUser.linkedStudentId || activeStudent.id;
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

  const teacherTabs: { id: ClassroomTab; label: string; icon: React.ReactNode }[] = [
    { id: 'POCKET', label: 'Chấm trả bài', icon: <CheckSquare className="w-4 h-4 shrink-0" /> },
    { id: 'TIMETABLE', label: 'Thời khóa biểu', icon: <CalendarDays className="w-4 h-4 shrink-0" /> },
    { id: 'EXAMS', label: 'Kho đề & Luyện tập', icon: <BookOpen className="w-4 h-4 shrink-0" /> },
  ];

  const studentTabs: { id: ClassroomTab; label: string; icon: React.ReactNode }[] = [
    { id: 'TODAY', label: 'Hôm nay', icon: <Sun className="w-4 h-4 shrink-0" /> },
    { id: 'PRACTICE', label: 'Luyện đề', icon: <PenTool className="w-4 h-4 shrink-0" /> },
    { id: 'TIMETABLE', label: 'Thời khóa biểu', icon: <CalendarDays className="w-4 h-4 shrink-0" /> },
    { id: 'PORTFOLIO', label: 'Học bạ & Hồ sơ', icon: <Award className="w-4 h-4 shrink-0" /> },
  ];

  const activeTabs = isTeacher ? teacherTabs : studentTabs;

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
      ) : currentUser ? (
        /* LOGGED-IN MOBILE APP-LIKE TABBED CLASSROOM EXPERIENCE */
        <>
          {/* Compact 1-line Greeting Header (replaces tall marketing Hero) */}
          <section className="bg-blue-50/80 border-b border-blue-200/80">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-900 min-w-0">
                <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
                <span className="truncate">
                  Xin chào, <strong>{currentUser.name}</strong> ·{' '}
                  <span className="font-bold text-blue-900">
                    {roleLabel(currentUser.role, lang)}
                  </span>
                </span>
                {currentUser.role === 'STUDENT' && activeStudent && (
                  <span className="font-mono-num text-slate-600 whitespace-nowrap">
                    · {activeStudent.code} ({activeStudent.centerClass})
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {!isTeacher && activeStudent && (
                  <button
                    type="button"
                    onClick={() => setShowLabelModal(true)}
                    className="min-h-[44px] px-3 inline-flex items-center gap-1.5 font-bold text-amber-950 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>In nhãn tập A4</span>
                  </button>
                )}
                {onOpenNotificationPrefs && (
                  <button
                    type="button"
                    onClick={onOpenNotificationPrefs}
                    className="min-h-[44px] px-2.5 inline-flex items-center gap-1.5 font-semibold text-amber-800 hover:bg-amber-100/70 rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>Nhắc trước 10 phút</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onLogout()}
                  className="min-h-[44px] px-2.5 inline-flex items-center gap-1.5 font-semibold text-red-700 hover:bg-red-50 rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>
          </section>

          {/* Teacher Quick Action Toolbar (all buttons min-h-[44px]) */}
          {currentUser.role === 'TEACHER' && (
            <section className="bg-blue-950 text-white border-b border-blue-900">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                    Không gian nhanh của Giáo viên · {currentUser.name}
                  </p>
                  {teacherDriveFeedback && (
                    <p className="text-xs text-emerald-300 font-semibold mt-1">
                      {teacherDriveFeedback}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href="/#exam-studio?draftId=tks-active-draft"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#C8102E] hover:bg-[#A30D25] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Soạn Đề Thi &amp; Tài Liệu</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => onOpenCameraIntake('EXAM_DIGITIZE')}
                    className="min-h-[44px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Chụp ảnh &amp; Nhập liệu</span>
                  </button>
                  <button
                    type="button"
                    disabled={teacherDriveSaving}
                    onClick={onOpenTeacherDrivePicker}
                    className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{teacherDriveSaving ? 'Đang gửi...' : 'Gửi Google Drive'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCms('teacher-portal')}
                    className="min-h-[44px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    <span>Hồ sơ &amp; Lịch rảnh</span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Sticky Mobile App-like Tab Bar */}
          <nav
            aria-label="Điều hướng Cổng Vào Lớp"
            className="sticky top-[56px] z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2">
              <div
                role="tablist"
                className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar"
              >
                {activeTabs.map((tab) => {
                  const active = classroomTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setClassroomTab(tab.id)}
                      className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-900 text-white shadow-sm'
                          : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </nav>

          {/* Active Tab Content */}
          <section className="bg-slate-50/70 min-h-[50vh]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
              {/* TEACHER: POCKET TAB */}
              {isTeacher && classroomTab === 'POCKET' && workspace && (
                <div className="space-y-5">
                  <Suspense
                    fallback={
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 text-xs text-slate-500">
                        Đang tải Teacher Pocket Mode (Chấm trả bài 1-chạm)...
                      </div>
                    }
                  >
                    <TeacherPocketCheckin />
                  </Suspense>
                  <TeacherQuickGroupReviewPanel
                    students={workspace.students || []}
                    makeupRequests={workspace.makeupRequests || []}
                    onRefresh={onRefreshWorkspace}
                  />
                  <Suspense
                    fallback={
                      <div className="p-5 bg-white border border-slate-200 rounded-2xl text-xs text-slate-500">
                        Đang tải ca dạy sắp tới...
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
                      onCheckedIn={() => onRefreshWorkspace?.()}
                      onOpenExamForSubject={() => setClassroomTab('EXAMS')}
                      onJumpToAttendance={onJumpToAttendance}
                      onOpenNotificationPrefs={onOpenNotificationPrefs}
                    />
                  </Suspense>
                </div>
              )}

              {/* STUDENT: TODAY TAB */}
              {!isTeacher && classroomTab === 'TODAY' && workspace && (
                <div className="space-y-5">
                  <Suspense
                    fallback={
                      <div className="p-5 bg-white border border-slate-200 rounded-2xl text-xs text-slate-500">
                        Đang tải ca học hôm nay...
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
                      onCheckedIn={() => onRefreshWorkspace?.()}
                      onOpenExamForSubject={() => setClassroomTab('PRACTICE')}
                      onJumpToAttendance={onJumpToAttendance}
                      onOpenNotificationPrefs={onOpenNotificationPrefs}
                    />
                  </Suspense>

                  {activeStudent && (
                    <>
                      <StudentDailyChecklistCard
                        student={activeStudent}
                        checklists={workspace.studyChecklists || []}
                        attendance={workspace.attendance || []}
                        pedagogicalNotes={workspace.pedagogicalNotes || []}
                        lessonPreps={liveLessonPreps}
                        exams={liveExams}
                        onStartExam={(exam) => openExamInPracticeTab(exam, null)}
                        onRefresh={onRefreshWorkspace}
                      />
                      <StudentAssignedExamsAndSyncCard
                        student={activeStudent}
                        assignments={workspace.classExamAssignments || []}
                        exams={liveExams}
                        onStartExam={(exam, asgId) => openExamInPracticeTab(exam, asgId)}
                        onOpenCameraIntake={() => onOpenCameraIntake('SCORE_PAPER')}
                      />
                      <StudentProgressStreakCard
                        student={activeStudent}
                        attendance={workspace.attendance || []}
                        scores={workspace.scores || []}
                        viewerMode="STUDENT"
                      />
                    </>
                  )}
                </div>
              )}

              {/* STUDENT PRACTICE TAB / TEACHER EXAMS TAB */}
              {((!isTeacher && classroomTab === 'PRACTICE') ||
                (isTeacher && classroomTab === 'EXAMS')) && (
                <ClassroomExamLibrarySection
                  seasonTheme={seasonTheme}
                  siteConfig={siteConfig}
                  currentUser={currentUser}
                  student={activeStudent}
                  liveExams={liveExams}
                  activeExam={activeExam}
                  examAnswers={examAnswers}
                  examResult={examResult}
                  onSelectExamAnswer={(idx, optIdx) =>
                    setExamAnswers((prev) => ({ ...prev, [idx]: optIdx }))
                  }
                  onSubmitQuickExam={handleSubmitQuickExam}
                  onSelectExam={handleSelectExam}
                  onOpenPrintDoc={onOpenPrintDoc}
                  compactPadding
                />
              )}

              {/* TIMETABLE TAB (BOTH TEACHER & STUDENT) */}
              {classroomTab === 'TIMETABLE' && (
                <div className="space-y-6">
                  {!isTeacher && workspace && activeStudent && (
                    <Suspense
                      fallback={
                        <div className="p-4 text-xs text-slate-500 bg-white border border-slate-200 rounded-2xl">
                          Đang tải Thời khóa biểu cá nhân &amp; TKB Chính khóa trường...
                        </div>
                      }
                    >
                      <UnifiedStudentScheduleHub
                        student={activeStudent}
                        allTimetableSlots={liveTimetable}
                        specialBlocks={
                          workspace.timetableSpecialBlocks ||
                          bootstrap.timetableSpecialBlocks ||
                          []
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
                  )}

                  {workspace && (
                    <Suspense
                      fallback={
                        <div className="p-5 bg-white border border-slate-200 rounded-2xl text-xs text-slate-500">
                          Đang tải đồng bộ lịch thay đổi...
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
                  )}

                  <ClassroomDynamicTimetableSection
                    seasonTheme={seasonTheme}
                    todayDay={todayDay}
                    showTodayOnly={showTodayOnly}
                    onChangeShowTodayOnly={setShowTodayOnly}
                    filterClass={filterClass}
                    onChangeFilterClass={setFilterClass}
                    classOptions={classOptions}
                    filterPeriod={filterPeriod}
                    onChangeFilterPeriod={setFilterPeriod}
                    filteredTimetable={filteredTimetable}
                    currentUser={currentUser}
                    onOpenCms={onOpenCms}
                    compactPadding
                  />
                </div>
              )}

              {/* STUDENT: PORTFOLIO TAB */}
              {!isTeacher && classroomTab === 'PORTFOLIO' && workspace && activeStudent && (
                <div className="space-y-5">
                  <Suspense
                    fallback={
                      <div className="p-6 text-center text-xs text-slate-500">
                        Đang tải Học bạ GDPT 2018...
                      </div>
                    }
                  >
                    <SchoolGradebookAppView
                      student={activeStudent}
                      schoolScores={workspace.schoolScores || []}
                      centerPracticeScores={workspace.centerPracticeScores || []}
                      legacyScores={workspace.scores || []}
                      auditLogs={workspace.schoolScoreAuditLogs || []}
                      uploadSessions={workspace.gradebookUploadSessions || []}
                      interventionAlerts={workspace.interventionAlerts || []}
                      pendingUploads={workspace.pendingGradebookUploads || []}
                      exams={liveExams}
                      teacherResources={workspace.teacherResources || []}
                      viewerRole="STUDENT"
                      onRefresh={onRefreshWorkspace}
                      onStartExam={(exam) => openExamInPracticeTab(exam, null)}
                    />
                  </Suspense>

                  <StudentDigitalPortfolioCard
                    student={activeStudent}
                    attendance={workspace.attendance || []}
                    pedagogicalNotes={workspace.pedagogicalNotes || []}
                  />
                </div>
              )}
            </div>
          </section>

          {fanpageFeedSection}
        </>
      ) : (
        /* GUEST MODE WHEN requireAuthForClassroom IS DISABLED */
        <>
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
                        onClick={() => onSignInGmail('AUTO').catch(() => {})}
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

          <ClassroomDynamicTimetableSection
            seasonTheme={seasonTheme}
            todayDay={todayDay}
            showTodayOnly={showTodayOnly}
            onChangeShowTodayOnly={setShowTodayOnly}
            filterClass={filterClass}
            onChangeFilterClass={setFilterClass}
            classOptions={classOptions}
            filterPeriod={filterPeriod}
            onChangeFilterPeriod={setFilterPeriod}
            filteredTimetable={filteredTimetable}
            currentUser={null}
            onOpenCms={onOpenCms}
          />

          <ClassroomExamLibrarySection
            seasonTheme={seasonTheme}
            siteConfig={siteConfig}
            currentUser={null}
            student={null}
            liveExams={liveExams}
            activeExam={activeExam}
            examAnswers={examAnswers}
            examResult={examResult}
            onSelectExamAnswer={(idx, optIdx) =>
              setExamAnswers((prev) => ({ ...prev, [idx]: optIdx }))
            }
            onSubmitQuickExam={handleSubmitQuickExam}
            onSelectExam={handleSelectExam}
            onOpenPrintDoc={onOpenPrintDoc}
          />

          {fanpageFeedSection}
        </>
      )}
      {showLabelModal && !isTeacher && activeStudent && (
        <Suspense fallback={null}>
          <PortalNotebookLabelModal
            open={showLabelModal}
            students={[activeStudent]}
            initialStudentId={activeStudent.id}
            onClose={() => setShowLabelModal(false)}
          />
        </Suspense>
      )}
    </main>
  );
};
