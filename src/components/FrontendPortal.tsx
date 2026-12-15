import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  CreditCard,
  DoorOpen,
  Download,
  ExternalLink,
  FileBarChart2,
  GraduationCap,
  LayoutDashboard,
  Link2,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Pencil,
  Phone,
  Play,
  Printer,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  AuthPolicy,
  AuthUser,
  CoursePackage,
  DayOfWeek,
  EducationLevel,
  EducationLevelVisibilityConfig,
  FrontendMode,
  Language,
  NationalExam,
  ProspectRegistrationMeta,
  SiteConfig,
  TimetableSlot,
  TrialLeadRecord,
  UserRole,
} from '../types';
import {
  apiRequest,
  buildZaloReportText,
  downloadStudentIcs,
  formatVnd,
  isAdminOrSuper,
  roleLabel,
  submitTrialLead,
  type BootstrapPayload,
  type WorkspacePayload,
} from '../lib/api';
import {
  buildLeadZaloConsultText,
  LONG_XUYEN_SCHOOL_OPTIONS,
} from '../lib/upgradeWorkflowEngine';
import { buildTuitionTransferMemo, buildVietQrUrl } from '../lib/vietqr';
import { calculateTuitionBreakdown, findFamilyForStudent } from '../lib/tuitionCalculator';
import { studentBelongsToClass } from '../lib/timetableEngine';
import { resolveTeacherAvatarDisplay } from '../lib/teacherAvatarLibrary';
import { resolveFooterCampusLocations } from '../lib/campusLocationUtils';
import {
  applyVisibilityToCourse,
  DEFAULT_LEVEL_VISIBILITY,
  EDUCATION_LEVELS,
  formatGradesShortRange,
  formatLevelVisibilitySummary,
  getPublishedGradesForLevel,
  getPublishedLevels,
  getPublishedLevelsHeadline,
  hasAnyHiddenGradeOrLevel,
  isClassNamePublished,
  isGradePublished,
  sanitizeLevelVisibility,
} from '../lib/gradeLevelConfig';
import { BrandLogo } from './BrandLogo';
import { InlineEditable } from './InlineEditable';
import { PWAInstallButton } from './PWAInstallPrompt';
import {
  ClassroomAuthGate,
  ParentAuthGate,
  type StudentLoginResult,
} from './PortalAuthGates';
import { SocialActivityLibrary } from './SocialActivityLibrary';
import { ShareMenu } from './ShareMenu';
import { FrontendBannerSlot, FrontendEditorialFeed } from './FrontendPromoLayer';
import {
  MicroRemediationChallenge,
  StudentProgressStreakCard,
} from './SmartLearningRetentionWidgets';
import {
  ParentTodayStatusDashboard,
  StudentDailyChecklistCard,
  StudentDigitalPortfolioCard,
  TeacherQuickGroupReviewPanel,
} from './RolePortalWidgets';
import {
  StudentAssignedExamsAndSyncCard,
  UnifiedStudent360Timeline,
} from './Sync360HubWidgets';
import { submitSyncedClassExam } from '../lib/api';
import type { VisionAnalysisMode } from '../types';
import { isBannerVisibleNow, sanitizeSafeUrl } from '../lib/contentStudioEngine';
import {
  getSeasonTheme,
  resolveActiveSeason,
  sanitizeHeroSlides,
  sanitizeSeasonalThemeConfig,
  type HeroSlideActionTarget,
  type SeasonKey,
} from '../lib/seasonalThemeEngine';
import { ModuleQuickGuideBar } from './ModuleQuickGuideBar';
import { EnrollmentMarqueeBar } from './EnrollmentMarqueeBar';
import { HeroIntroCarousel } from './HeroIntroCarousel';
import { SoanTraBaiShowcase } from './SoanTraBaiShowcase';
import { OnboardingStepsInfographic } from './OnboardingStepsInfographic';
import { CoursePackagesShowcase } from './CoursePackagesShowcase';
import { FacultyDirectoryShowcase } from './FacultyDirectoryShowcase';
import { PublicLibraryPreviewSection } from './PublicLibraryPreviewSection';
import { DEFAULT_PRICING_RULES } from '../lib/dynamicTokensEngine';
import {
  ClassroomPortalFeatureShowcase,
  ParentPortalFeatureShowcase,
  PortalSeasonalBackdropMotif,
  PortalSeasonalTopBar,
  PortalVisualPhotoStage,
  resolveExamSubjectCoverImage,
} from './PortalModeVisualEnhancements';
import { resolveContactLinks } from '../lib/brandWatermark';

const BrandedPrintModal = lazy(() =>
  import('./BrandedPrintModal').then((m) => ({ default: m.BrandedPrintModal })),
);
const ExamSmartWorkbench = lazy(() =>
  import('./ExamSmartWorkbench').then((m) => ({ default: m.ExamSmartWorkbench })),
);
const UnifiedStudentScheduleHub = lazy(() =>
  import('./UnifiedStudentScheduleHub').then((m) => ({ default: m.UnifiedStudentScheduleHub })),
);
const QuickClassBanner = lazy(() =>
  import('./QuickClassHub').then((m) => ({ default: m.QuickClassBanner })),
);
const QuickClassLookupModal = lazy(() =>
  import('./QuickClassHub').then((m) => ({ default: m.QuickClassLookupModal })),
);
const UniversalCameraIntakeModal = lazy(() =>
  import('./UniversalCameraIntakeModal').then((m) => ({ default: m.UniversalCameraIntakeModal })),
);
const LiveSyncTimetableHub = lazy(() =>
  import('./LiveSyncTimetableHub').then((m) => ({ default: m.LiveSyncTimetableHub })),
);
const ResultsAndAiReportPreview = lazy(() =>
  import('./ResultsAndAiReportPreview').then((m) => ({ default: m.ResultsAndAiReportPreview })),
);
const SchoolGradebookAppView = lazy(() =>
  import('./SchoolGradebookAppView').then((m) => ({ default: m.SchoolGradebookAppView })),
);
const ZpdFrontendManualModal = lazy(() =>
  import('./ZpdFrontendManualModal').then((m) => ({ default: m.ZpdFrontendManualModal })),
);
const CommunitySocialFeed = lazy(() =>
  import('./CommunitySocialFeed').then((m) => ({ default: m.CommunitySocialFeed })),
);
const GoogleDrivePickerModal = lazy(() =>
  import('./GoogleDrivePickerModal').then((m) => ({ default: m.GoogleDrivePickerModal })),
);
const StudentSmartScorePortal = lazy(() =>
  import('./StudentSmartScorePortal').then((m) => ({ default: m.StudentSmartScorePortal })),
);
import { SchoolSelectField } from './SchoolSelectField';

interface FrontendPortalProps {
  bootstrap: BootstrapPayload;
  workspace: WorkspacePayload | null;
  siteConfig: SiteConfig;
  authPolicy: AuthPolicy;
  levelVisibility?: EducationLevelVisibilityConfig;
  courses: CoursePackage[];
  currentUser: AuthUser | null;
  frontendMode: FrontendMode;
  onChangeFrontendMode: (mode: FrontendMode) => void;
  lang: Language;
  onToggleLang: () => void;
  editMode: boolean;
  onToggleEditMode: () => void;
  onQuickSaveConfig: (patch: Partial<SiteConfig>) => Promise<void>;
  onQuickSaveCourse: (course: CoursePackage) => Promise<void>;
  onLinkStudent?: (linkCode: string, verifySecret?: string) => Promise<{ studentName: string }>;
  onRefreshWorkspace?: () => Promise<void>;
  onParentPhoneLogin: (phone: string, secret: string) => Promise<void>;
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
  onOpenRoleModal: () => void;
  prefillProspect?: { nonce: number; prospect: ProspectRegistrationMeta } | null;
  onConsumePrefillProspect?: () => void;
  onOpenCms: (tab?: string) => void;
  onOpenNotificationPrefs?: () => void;
  onJumpToAttendance?: (centerClass: string, shiftLabel: string) => void;
  authBusy: boolean;
}

const MODE_OPTIONS: {
  id: FrontendMode;
  labelVi: string;
  labelEn: string;
  descVi: string;
  shortVi: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'NEW_CUSTOMER',
    labelVi: 'Khách',
    labelEn: 'Guests',
    descVi: 'Khóa học Khối 1–12, Dự toán học phí, Ảnh lớp học & Tư vấn Cô Mẫn',
    shortVi: 'Khách',
    icon: <Sparkles className="w-3.5 h-3.5" />,
  },
  {
    id: 'PARENT',
    labelVi: 'Phụ huynh',
    labelEn: 'Parents',
    descVi: 'TKB Trung tâm & Chính khóa ở trường, Học bạ, Điểm danh & Học phí VietQR',
    shortVi: 'Phụ huynh',
    icon: <Users className="w-3.5 h-3.5" />,
  },
  {
    id: 'TEACHER_STUDENT',
    labelVi: 'Giáo viên & Học sinh',
    labelEn: 'Teachers & Students',
    descVi: 'Thời khóa biểu cá nhân, Kho đề thi thử & Cập nhật điểm nhanh',
    shortVi: 'Vào lớp: GV & HS',
    icon: <GraduationCap className="w-3.5 h-3.5" />,
  },
];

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
  const jsDay = new Date().getDay(); // 0=Sun, 1=Mon..6=Sat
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

export const FrontendPortal: React.FC<FrontendPortalProps> = ({
  bootstrap,
  workspace,
  siteConfig,
  authPolicy,
  levelVisibility,
  courses,
  currentUser,
  frontendMode,
  onChangeFrontendMode,
  lang,
  onToggleLang,
  editMode,
  onToggleEditMode,
  onQuickSaveConfig,
  onQuickSaveCourse,
  onLinkStudent,
  onRefreshWorkspace,
  onParentPhoneLogin,
  onStudentLogin,
  onSignInGmail,
  onQuickPreviewRole,
  onLogout,
  onOpenRoleModal,
  prefillProspect,
  onConsumePrefillProspect,
  onOpenCms,
  onOpenNotificationPrefs,
  onJumpToAttendance,
  authBusy,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showQuickLookup, setShowQuickLookup] = useState(false);
  const [showZpdManual, setShowZpdManual] = useState(false);
  const [frontendPrintDoc, setFrontendPrintDoc] = useState<{
    title: string;
    fileName: string;
    html: string;
  } | null>(null);
  const [teacherDrivePickerOpen, setTeacherDrivePickerOpen] = useState(false);
  const [teacherDriveFeedback, setTeacherDriveFeedback] = useState('');
  const [teacherDriveSaving, setTeacherDriveSaving] = useState(false);
  const [previewSeason, setPreviewSeason] = useState<SeasonKey | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const canInlineEdit = isAdminOrSuper(currentUser?.role);
  const isEditingActive = canInlineEdit && editMode;

  const seasonalConfig = useMemo(
    () => sanitizeSeasonalThemeConfig(siteConfig.seasonalTheme),
    [siteConfig.seasonalTheme],
  );
  const scheduledSeason = useMemo(() => resolveActiveSeason(seasonalConfig), [seasonalConfig]);
  const activeSeason: SeasonKey =
    seasonalConfig.allowVisitorPreview && previewSeason ? previewSeason : scheduledSeason;
  const seasonTheme = useMemo(() => getSeasonTheme(activeSeason), [activeSeason]);
  const resolvedHeroSlides = useMemo(
    () => sanitizeHeroSlides(siteConfig.heroSlides),
    [siteConfig.heroSlides],
  );

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // --- Shared Enrollment & AI Advisor State (Mode 3: New Customer) ---
  const [selectedCourse, setSelectedCourse] = useState<CoursePackage | null>(null);
  const [enrollForm, setEnrollForm] = useState({
    studentName: '',
    parentName: '',
    parentPhone: '',
    grade: 6,
    school: 'THCS Lý Thường Kiệt',
    selectedSubjects: ['Toán', 'Ngữ Văn', 'Tiếng Anh'],
    hasBoarding: true,
    hasShuttle: false,
    annualPrepaid: true,
    peConflictDay: '' as '' | DayOfWeek,
    trackingCode: '',
  });
  const [enrollSubmitting, setEnrollSubmitting] = useState(false);
  const [enrollResult, setEnrollResult] = useState<{ message: string; total: number } | null>(null);
  const [enrollError, setEnrollError] = useState('');

  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // Quick tuition estimator (3 Cấp Văn hóa + 4 Khóa Công nghệ STEM Độc bản)
  const [calcLevel, setCalcLevel] = useState<'CAP_1' | 'CAP_2' | 'CAP_3'>('CAP_2');
  const [calcMode, setCalcMode] = useState<'CAP_1' | 'CAP_2' | 'CAP_3' | 'STEM'>('CAP_2');
  const [calcStemIds, setCalcStemIds] = useState<string[]>(['software_coding']);
  const [calcSubjectsCount, setCalcSubjectsCount] = useState(3);
  const [calcBoarding, setCalcBoarding] = useState(true);
  const [calcShuttle, setCalcShuttle] = useState(false);
  const [calcAnnual, setCalcAnnual] = useState(true);
  const [calcSiblingPct, setCalcSiblingPct] = useState<number>(0);

  // Phase 2: 1-Touch Trial & Placement Booking Form (attached to 30s Estimator)
  const [showTrialLeadForm, setShowTrialLeadForm] = useState(true);
  const [trialLeadForm, setTrialLeadForm] = useState({
    parentOrStudentName: '',
    phone: '',
    school: LONG_XUYEN_SCHOOL_OPTIONS[0],
    note: '',
  });
  const [trialLeadSubmitting, setTrialLeadSubmitting] = useState(false);
  const [trialLeadError, setTrialLeadError] = useState('');
  const [trialLeadSaved, setTrialLeadSaved] = useState<TrialLeadRecord | null>(null);
  const [trialLeadZaloCopied, setTrialLeadZaloCopied] = useState(false);
  const [estimateCopied, setEstimateCopied] = useState(false);

  // --- Mode 1 (Teacher & Student) State ---
  const todayDay = useMemo(() => getTodayWeekday(), []);
  const [showTodayOnly, setShowTodayOnly] = useState(false);
  const [filterClass, setFilterClass] = useState<string>('ALL');
  const [filterPeriod, setFilterPeriod] = useState<'ALL' | 'SANG' | 'CHIEU' | 'TOI'>('ALL');
  const [activeExam, setActiveExam] = useState<NationalExam | null>(null);
  const [examAnswers, setExamAnswers] = useState<Record<number, number>>({});
  const [examResult, setExamResult] = useState<{ correct: number; total: number; score: number } | null>(null);

  // Auto-filter timetable to the authenticated student's center class
  useEffect(() => {
    if (currentUser?.role === 'STUDENT' && workspace?.students?.[0]?.centerClass) {
      setFilterClass(workspace.students[0].centerClass);
    } else if (!currentUser) {
      setFilterClass('ALL');
    }
  }, [currentUser, workspace]);

  // --- Mode 2 (Parent) State (Strictly private — never lists other students) ---
  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const [linkCodeInput, setLinkCodeInput] = useState('');
  const [linkSecretInput, setLinkSecretInput] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkNotice, setLinkNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [transferBusyId, setTransferBusyId] = useState<string | null>(null);
  const [transferNotice, setTransferNotice] = useState('');
  const [qrCopiedField, setQrCopiedField] = useState('');
  const [showFamilyCombinedQr, setShowFamilyCombinedQr] = useState(false);
  const [zaloCopied, setZaloCopied] = useState(false);
  const [parentFeedbackSent, setParentFeedbackSent] = useState('');
  const [parentFeedbackForm, setParentFeedbackForm] = useState({
    authorName: '',
    phone: '',
    subject: '',
    message: '',
  });

  const activeLevelVis = useMemo(
    () =>
      sanitizeLevelVisibility(
        levelVisibility ||
          workspace?.levelVisibility ||
          bootstrap.levelVisibility ||
          siteConfig.levelVisibility ||
          DEFAULT_LEVEL_VISIBILITY,
      ),
    [levelVisibility, workspace?.levelVisibility, bootstrap.levelVisibility, siteConfig.levelVisibility],
  );

  const publishedLevels = useMemo(() => getPublishedLevels(activeLevelVis), [activeLevelVis]);

  const visibleCourses = useMemo(
    () =>
      courses
        .map((c) => applyVisibilityToCourse(c, activeLevelVis))
        .filter((c): c is CoursePackage => Boolean(c)),
    [courses, activeLevelVis],
  );

  // Auto-keep tuition calculator synced to an active published level
  useEffect(() => {
    if (publishedLevels.length > 0 && !publishedLevels.includes(calcLevel)) {
      setCalcLevel(publishedLevels[0]);
    }
  }, [publishedLevels, calcLevel]);

  const liveTimetable: TimetableSlot[] = useMemo(() => {
    const raw = workspace?.timetable || bootstrap.timetable || [];
    if (currentUser?.role === 'STUDENT' || currentUser?.role === 'PARENT') {
      return raw;
    }
    return raw.filter((slot) => isClassNamePublished(slot.centerClass, activeLevelVis));
  }, [workspace, bootstrap, currentUser?.role, activeLevelVis]);

  const liveExams: NationalExam[] = useMemo(() => {
    const raw = workspace?.exams || bootstrap.exams || [];
    return raw.filter((ex) => isGradePublished(ex.grade, activeLevelVis));
  }, [workspace, bootstrap, activeLevelVis]);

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

  const livePricingRules = useMemo(
    () => workspace?.pricingRules || bootstrap.pricingRules || DEFAULT_PRICING_RULES,
    [workspace?.pricingRules, bootstrap.pricingRules],
  );
  const liveDynamicTokens = useMemo(
    () => workspace?.dynamicTokens || bootstrap.dynamicTokens,
    [workspace?.dynamicTokens, bootstrap.dynamicTokens],
  );
  const liveLessonPreps = useMemo(
    () => workspace?.lessonPreps || bootstrap.lessonPreps || [],
    [workspace?.lessonPreps, bootstrap.lessonPreps],
  );
  const stemCoursesList = useMemo(
    () => visibleCourses.filter((c) => c.category === 'STEM_DOC_BAN'),
    [visibleCourses],
  );

  const estimatedFee = useMemo(() => {
    const annualPct =
      livePricingRules.annualDiscountPct ?? siteConfig.annualDiscountPercent ?? 10;

    if (calcMode === 'STEM') {
      const picked = stemCoursesList.filter((c) => calcStemIds.includes(c.id));
      const activeList = picked.length > 0 ? picked : stemCoursesList.slice(0, 1);
      const monthlyBase = activeList.reduce((acc, c) => acc + c.monthlyPrice, 0);
      const breakdown = calculateTuitionBreakdown({
        baseMonthly: monthlyBase,
        boardingMonthly: 0,
        shuttleMonthly: 0,
        billingCycle: calcAnnual ? 'ANNUAL_12M' : 'MONTHLY',
        siblingDiscountPercent: calcSiblingPct,
        annualDiscountPercent: annualPct,
      });
      return {
        monthlyBase,
        monthlyBoarding: 0,
        monthlyShuttle: 0,
        ...breakdown,
      };
    }

    const vanHoaList = visibleCourses.filter((c) => c.category !== 'STEM_DOC_BAN');
    const course =
      vanHoaList.find((c) => c.level === calcLevel) || vanHoaList[0] || courses[0];
    if (!course) {
      return {
        monthlyBase: 0,
        monthlyBoarding: 0,
        monthlyShuttle: 0,
        monthsCount: 1,
        baseAmount: 0,
        boardingAmount: 0,
        shuttleAmount: 0,
        siblingDiscountPercent: 0,
        annualDiscountPercent: 0,
        combinedDiscountPercent: 0,
        siblingDiscountAmount: 0,
        annualDiscountAmount: 0,
        discountAmount: 0,
        totalAmount: 0,
        monthlyEquivalent: 0,
      };
    }
    const monthlyBase =
      course.billingModel === 'PER_SUBJECT'
        ? course.monthlyPrice * calcSubjectsCount
        : course.monthlyPrice;
    const boardingUnit = livePricingRules.boardingFee ?? course.boardingAddonPrice ?? 0;
    const shuttleUnit = livePricingRules.shuttleFee ?? course.shuttleAddonPrice ?? 0;
    const monthlyBoarding = calcLevel !== 'CAP_3' && calcBoarding ? boardingUnit : 0;
    const monthlyShuttle = calcLevel !== 'CAP_3' && calcShuttle ? shuttleUnit : 0;
    const breakdown = calculateTuitionBreakdown({
      baseMonthly: monthlyBase,
      boardingMonthly: monthlyBoarding,
      shuttleMonthly: monthlyShuttle,
      billingCycle: calcAnnual ? 'ANNUAL_12M' : 'MONTHLY',
      siblingDiscountPercent: calcSiblingPct,
      annualDiscountPercent: annualPct,
    });
    return {
      monthlyBase,
      monthlyBoarding,
      monthlyShuttle,
      ...breakdown,
    };
  }, [
    courses,
    visibleCourses,
    stemCoursesList,
    livePricingRules,
    calcMode,
    calcStemIds,
    calcLevel,
    calcSubjectsCount,
    calcBoarding,
    calcShuttle,
    calcAnnual,
    calcSiblingPct,
    siteConfig.annualDiscountPercent,
  ]);

  const modalEstimatedFee = useMemo(() => {
    if (!selectedCourse) {
      return { totalAmount: 0, monthlyEquivalent: 0, discountAmount: 0, monthsCount: 1 };
    }
    const monthlyBase =
      selectedCourse.billingModel === 'PER_SUBJECT'
        ? selectedCourse.monthlyPrice * Math.max(1, enrollForm.selectedSubjects.length)
        : selectedCourse.monthlyPrice;
    const monthlyBoarding =
      enrollForm.hasBoarding && selectedCourse.boardingAddonPrice
        ? selectedCourse.boardingAddonPrice
        : 0;
    const monthlyShuttle =
      enrollForm.hasShuttle && selectedCourse.shuttleAddonPrice
        ? selectedCourse.shuttleAddonPrice
        : 0;
    const annualPct = siteConfig.annualDiscountPercent ?? selectedCourse.annualDiscountPercent ?? 10;
    return calculateTuitionBreakdown({
      baseMonthly: monthlyBase,
      boardingMonthly: monthlyBoarding,
      shuttleMonthly: monthlyShuttle,
      billingCycle: enrollForm.annualPrepaid ? 'ANNUAL_12M' : 'MONTHLY',
      siblingDiscountPercent: 0,
      annualDiscountPercent: annualPct,
    });
  }, [selectedCourse, enrollForm, siteConfig.annualDiscountPercent]);

  // Strictly private Parent portal student list: ONLY explicitly linked children of currentUser
  // Never exposes center-wide student directory (even when Admin/Staff previews Parent mode)
  const parentStudents = useMemo(() => {
    const list = workspace?.students || [];
    if (!currentUser || list.length === 0) return [];
    const linkedIds = new Set<string>([
      ...(currentUser.linkedStudentIds || []),
      ...(currentUser.linkedStudentId ? [currentUser.linkedStudentId] : []),
    ]);
    if (linkedIds.size > 0) {
      return list.filter((s) => linkedIds.has(s.id));
    }
    if (currentUser.role === 'PARENT') {
      const userEmail = String(currentUser.email || '').trim().toLowerCase();
      if (userEmail) {
        const emailMatched = list.filter((s) =>
          (s.parentEmails || []).some((em) => String(em || '').trim().toLowerCase() === userEmail),
        );
        if (emailMatched.length > 0) return emailMatched;
      }
      // Backend already scopes workspace.students for authenticated PARENT accounts
      return list.length <= 5 ? list : [];
    }
    return [];
  }, [workspace, currentUser]);

  const focusedStudent = useMemo(() => {
    if (parentStudents.length === 0) return null;
    if (selectedChildId) {
      const matched = parentStudents.find((s) => s.id === selectedChildId);
      if (matched) return matched;
    }
    return parentStudents[0];
  }, [parentStudents, selectedChildId]);
  const focusedScores = useMemo(() => {
    if (!focusedStudent || !workspace) return [];
    return workspace.scores.filter((sc) => sc.studentId === focusedStudent.id);
  }, [focusedStudent, workspace]);
  const focusedAttendance = useMemo(() => {
    if (!focusedStudent || !workspace) return [];
    return workspace.attendance.filter((a) => a.studentId === focusedStudent.id);
  }, [focusedStudent, workspace]);
  const focusedTuition = useMemo(() => {
    if (!focusedStudent || !workspace) return [];
    return workspace.tuition.filter((t) => t.studentId === focusedStudent.id);
  }, [focusedStudent, workspace]);

  const focusedTimetable = useMemo(() => {
    if (!focusedStudent || !workspace) return [];
    const dayOrder: Record<DayOfWeek, number> = { T2: 1, T3: 2, T4: 3, T5: 4, T6: 5, T7: 6 };
    return workspace.timetable
      .filter((sl) => studentBelongsToClass(focusedStudent, sl.centerClass))
      .sort((a, b) => dayOrder[a.day] - dayOrder[b.day] || a.timeRange.localeCompare(b.timeRange));
  }, [focusedStudent, workspace]);

  const parentFamily = useMemo(() => {
    if (!focusedStudent || !workspace?.families?.length) return null;
    return findFamilyForStudent(focusedStudent, workspace.families) || null;
  }, [focusedStudent, workspace]);

  const familyBillingSummary = useMemo(() => {
    const allowedIds = new Set(parentStudents.map((s) => s.id));
    const records = (workspace?.tuition || []).filter((t) => allowedIds.has(t.studentId));
    const totalAmount = records.reduce((s, t) => s + t.totalAmount, 0);
    const totalPaid = records.reduce((s, t) => s + t.paidAmount, 0);
    const totalRemaining = Math.max(0, totalAmount - totalPaid);
    const unpaidChildren = records.filter((t) => t.totalAmount - t.paidAmount > 0);
    return { records, totalAmount, totalPaid, totalRemaining, unpaidChildren };
  }, [workspace, parentStudents]);

  async function handleParentLinkSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!onLinkStudent || !linkCodeInput.trim()) return;
    setLinkBusy(true);
    setLinkNotice(null);
    try {
      const res = await onLinkStudent(
        linkCodeInput.trim().toUpperCase(),
        linkSecretInput.trim() || undefined,
      );
      setLinkNotice({ ok: true, text: `Đã liên kết thành công hồ sơ em ${res.studentName}.` });
      setLinkCodeInput('');
      setLinkSecretInput('');
    } catch (err: unknown) {
      setLinkNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Mã liên kết chưa hợp lệ.',
      });
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleReportTransfer(tuitionId: string) {
    setTransferBusyId(tuitionId);
    setTransferNotice('');
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/v1/tuition/${tuitionId}/confirm-transfer`,
        {
          method: 'POST',
          body: JSON.stringify({ paymentMethod: 'VIETQR' }),
        },
      );
      setTransferNotice(res.message);
      if (onRefreshWorkspace) await onRefreshWorkspace();
    } catch (err: unknown) {
      setTransferNotice(
        err instanceof Error ? err.message : 'Không thể gửi báo đã chuyển khoản ngay lúc này.',
      );
    } finally {
      setTransferBusyId(null);
    }
  }

  function handleCopyEstimateForZalo() {
    const activeGrades = getPublishedGradesForLevel(calcLevel, activeLevelVis);
    const rangeLabel = formatGradesShortRange(activeGrades);
    const pickedStemTitles = stemCoursesList
      .filter((c) => calcStemIds.includes(c.id))
      .map((c) => c.title);
    const levelLabel =
      calcMode === 'STEM'
        ? `Công nghệ STEM Độc bản (${pickedStemTitles.join(' + ') || 'Lập trình Phần mềm'})`
        : calcLevel === 'CAP_1'
          ? `Cấp 1 (Tiểu học Lớp ${rangeLabel})`
          : calcLevel === 'CAP_2'
            ? `Cấp 2 (THCS Trọn gói Lớp ${rangeLabel})`
            : `Cấp 3 (THPT Lớp ${rangeLabel} · ${calcSubjectsCount} môn)`;
    const addons = [
      calcMode !== 'STEM' && calcLevel !== 'CAP_3' && calcBoarding ? 'Bán trú cơm nước' : null,
      calcMode !== 'STEM' && calcLevel !== 'CAP_3' && calcShuttle ? 'Đưa rước tận nơi' : null,
      calcSiblingPct > 0 ? `Ưu đãi gia đình nhiều con (-${calcSiblingPct}% học phí chính)` : null,
      calcAnnual
        ? `Đóng nguyên năm 12 tháng (-${livePricingRules.annualDiscountPct}% trên học phí chính)`
        : 'Đóng theo tháng',
    ]
      .filter(Boolean)
      .join(' · ');
    const summaryText = [
      `[DỰ TOÁN HỌC PHÍ — ${siteConfig.shortName.toUpperCase()}]`,
      `• Chương trình: ${levelLabel}`,
      `• Tùy chọn: ${addons}`,
      `• Học phí quy đổi/tháng: ${formatVnd(estimatedFee.monthlyEquivalent)}/tháng`,
      calcAnnual
        ? `• Tổng đóng nguyên năm 12 tháng: ${formatVnd(estimatedFee.totalAmount)} (Tiết kiệm ${formatVnd(estimatedFee.discountAmount)})`
        : null,
      `Nhờ Trung tâm Nhân Trí (${siteConfig.hotlineZalo || '0383.88.45.75 (Cô Mẫn)'}) tư vấn lịch học phù hợp cho bé giúp gia đình ạ!`,
    ]
      .filter(Boolean)
      .join('\n');
    navigator.clipboard?.writeText(summaryText);
    setEstimateCopied(true);
    setTimeout(() => setEstimateCopied(false), 3500);
  }

  function openCourseModal(course: CoursePackage) {
    const allowedGrades = getPublishedGradesForLevel(course.level, activeLevelVis);
    const defaultGrade =
      allowedGrades[0] ?? (course.level === 'CAP_1' ? 1 : course.level === 'CAP_2' ? 6 : 10);
    setSelectedCourse(course);
    setEnrollResult(null);
    setEnrollError('');
    setEnrollForm({
      studentName: '',
      parentName: '',
      parentPhone: '',
      grade: defaultGrade,
      school:
        course.level === 'CAP_1'
          ? 'Tiểu học Nguyễn Du'
          : course.level === 'CAP_2'
            ? 'THCS Lý Thường Kiệt'
            : 'THPT Thoại Ngọc Hầu',
      selectedSubjects: course.subjects.slice(0, course.level === 'CAP_3' ? 2 : 4),
      hasBoarding: course.level === 'CAP_2',
      hasShuttle: false,
      annualPrepaid: true,
      peConflictDay: '',
      trackingCode: '',
    });
  }

  // Auto-open & prefill Course Enrollment modal when coming from Login Modal -> Prospect Registration
  useEffect(() => {
    if (!prefillProspect?.prospect) return;
    const p = prefillProspect.prospect;
    const targetLevel: EducationLevel =
      p.grade <= 5 ? 'CAP_1' : p.grade <= 9 ? 'CAP_2' : 'CAP_3';
    const matchedCourse =
      visibleCourses.find((c) => c.id === p.courseId) ||
      visibleCourses.find((c) => c.level === targetLevel) ||
      visibleCourses[0] ||
      courses[0];
    if (matchedCourse) {
      const allowedGrades = getPublishedGradesForLevel(matchedCourse.level, activeLevelVis);
      const safeGrade = allowedGrades.includes(p.grade)
        ? p.grade
        : allowedGrades[0] ?? p.grade;
      setSelectedCourse(matchedCourse);
      setEnrollResult(null);
      setEnrollError('');
      setEnrollForm({
        studentName: p.studentName || '',
        parentName: p.parentName || '',
        parentPhone: p.parentPhone || '',
        grade: safeGrade,
        school:
          p.school ||
          (matchedCourse.level === 'CAP_1'
            ? 'Tiểu học Nguyễn Du'
            : matchedCourse.level === 'CAP_2'
              ? 'THCS Lý Thường Kiệt'
              : 'THPT Thoại Ngọc Hầu'),
        selectedSubjects:
          p.selectedSubjects && p.selectedSubjects.length > 0
            ? p.selectedSubjects
            : matchedCourse.subjects.slice(0, matchedCourse.level === 'CAP_3' ? 2 : 4),
        hasBoarding: Boolean(p.hasBoarding ?? matchedCourse.level === 'CAP_2'),
        hasShuttle: Boolean(p.hasShuttle),
        annualPrepaid: Boolean(p.annualPrepaid ?? true),
        peConflictDay: '',
        trackingCode: p.trackingCode || '',
      });
    }
    onConsumePrefillProspect?.();
  }, [prefillProspect, visibleCourses, courses, activeLevelVis, onConsumePrefillProspect]);

  async function handleEnrollSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourse) return;
    setEnrollSubmitting(true);
    setEnrollError('');
    try {
      const res = await apiRequest<{
        student: { fullName: string };
        tuition: { totalAmount: number; monthsCount?: number };
      }>(
        '/api/v1/enrollments',
        {
          method: 'POST',
          body: JSON.stringify({
            ...enrollForm,
            billingCycle: enrollForm.annualPrepaid ? 'ANNUAL_12M' : 'MONTHLY',
            courseId: selectedCourse.id,
          }),
        },
      );
      const months = res.tuition.monthsCount || (enrollForm.annualPrepaid ? 12 : 1);
      setEnrollResult({
        message: `Đã ghi nhận hồ sơ em ${res.student.fullName} vào hệ thống Trung Tâm Nhân Trí (${
          months === 12 ? 'Kỳ nguyên năm 12 tháng' : 'Kỳ hàng tháng'
        }). Ban học vụ sẽ gửi TKB cá nhân qua Zalo ngay.`,
        total: res.tuition.totalAmount,
      });
    } catch (err: unknown) {
      setEnrollError(err instanceof Error ? err.message : 'Không thể gửi đăng ký.');
    } finally {
      setEnrollSubmitting(false);
    }
  }

  async function handleAskAdvisor(preset?: string) {
    const q = (preset ?? aiQuestion).trim();
    if (!q) return;
    setAiQuestion(q);
    setAiLoading(true);
    setAiError('');
    try {
      const res = await apiRequest<{ answer: string }>('/api/v1/ai/consult', {
        method: 'POST',
        body: JSON.stringify({ question: q, language: lang }),
      });
      setAiAnswer(res.answer);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Cố vấn tự động tạm thời không phản hồi.');
    } finally {
      setAiLoading(false);
    }
  }

  const [cameraIntakeOpen, setCameraIntakeOpen] = useState(false);
  const [cameraIntakeMode, setCameraIntakeMode] = useState<VisionAnalysisMode>('SCORE_PAPER');
  const [activeAssignmentId, setActiveAssignmentId] = useState<string | null>(null);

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
    const score = Math.round(((correct / activeExam.questions.length) * 10) * 100) / 100;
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

  async function handleSendParentFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!parentFeedbackForm.authorName || !parentFeedbackForm.message) return;
    try {
      await apiRequest('/api/v1/tickets', {
        method: 'POST',
        body: JSON.stringify({
          authorName: parentFeedbackForm.authorName,
          phone: parentFeedbackForm.phone,
          category: 'FEEDBACK',
          subject: parentFeedbackForm.subject || 'Góp ý / Trao đổi từ Cổng Phụ huynh',
          message: parentFeedbackForm.message,
        }),
      });
      setParentFeedbackSent('Đã gửi thông điệp tới Ban Học vụ Trung Tâm Nhân Trí.');
      setParentFeedbackForm({ authorName: '', phone: '', subject: '', message: '' });
    } catch {
      setParentFeedbackSent('Không thể gửi ngay lúc này, vui lòng liên hệ trực tiếp Zalo trung tâm.');
    }
  }

  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === frontendMode) || MODE_OPTIONS[0];
  const contactLinks = resolveContactLinks(siteConfig);
  const hotlineDigits = contactLinks.hotlineDigits;
  const fanpageUrl =
    siteConfig.facebookUrl ||
    bootstrap.center.facebookUrl ||
    'https://www.facebook.com/people/Trung-t%C3%A2m-d%E1%BA%A1y-th%C3%AAm-Nh%C3%A2n-Tr%C3%AD/61586568261774/';
  const socialChannels = workspace?.socialChannels || bootstrap.socialChannels || [];
  const socialPosts = workspace?.socialPosts || bootstrap.socialPosts || [];
  const promoBanners = workspace?.promoBanners || bootstrap.promoBanners || [];
  const editorialArticles = workspace?.editorialArticles || bootstrap.editorialArticles || [];
  const editorialArticlesTotal = Math.max(
    bootstrap.editorialArticlesTotal || bootstrap.stats.editorialArticlesTotal || 0,
    editorialArticles.length,
    60,
  );
  const isPrimaryLevelPublished = publishedLevels.includes('CAP_1');
  const displayAnnouncementText = useMemo(() => {
    const raw = siteConfig.announcementBanner || '';
    if (isPrimaryLevelPublished) return raw;
    return raw
      .replace(/Tiểu học[^·|—–-]*[·|]\s*/gi, '')
      .replace(/Cấp\s*1\s*\(?Tiểu học[^)]*\)?\s*[·,|]\s*/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }, [siteConfig.announcementBanner, isPrimaryLevelPublished]);

  const fanpageFeedSection = (
    <section id="hoat-dong-nhantri" className="bg-white border-t border-slate-200 py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10 sm:space-y-12">
        <FrontendBannerSlot banners={promoBanners} placement="MID_PAGE" mode={frontendMode} />
        <FrontendEditorialFeed
          articles={editorialArticles}
          totalArticlesCount={editorialArticlesTotal}
          dynamicTokens={liveDynamicTokens}
          onJumpToTarget={(courseId, linkedModule) => {
            const modLower = String(linkedModule || '').toLowerCase();
            if (
              modLower === 'library' ||
              modLower === 'exams' ||
              modLower.includes('đề thi') ||
              modLower.includes('bài soạn') ||
              modLower.includes('kho đề') ||
              modLower.includes('r2')
            ) {
              document.getElementById('thu-vien-de')?.scrollIntoView({ behavior: 'smooth' });
              return;
            }
            if (
              modLower.includes('đội ngũ') ||
              modLower.includes('bộ lọc gv') ||
              modLower.includes('lớp ngữ văn') ||
              modLower.includes('lớp anh') ||
              modLower.includes('lớp toán')
            ) {
              document.getElementById('giao-vien')?.scrollIntoView({ behavior: 'smooth' });
              return;
            }
            if (modLower.includes('cổng phụ huynh')) {
              onChangeFrontendMode('PARENT');
              window.scrollTo({ top: 0, behavior: 'smooth' });
              return;
            }
            if (modLower.includes('cổng học sinh')) {
              onChangeFrontendMode('TEACHER_STUDENT');
              window.scrollTo({ top: 0, behavior: 'smooth' });
              return;
            }
            if (
              courseId &&
              (stemCoursesList.some((c) => c.id === courseId || c.courseKey === courseId) ||
                ['software_coding', 'arduino_robotics', 'video_creator', 'advanced_it'].includes(courseId))
            ) {
              setCalcMode('STEM');
              setCalcStemIds([courseId]);
              setShowTrialLeadForm(true);
              document.getElementById('tu-van')?.scrollIntoView({ behavior: 'smooth' });
              return;
            }
            if (courseId === 'cap1' || courseId === 'primary_skills') {
              setCalcLevel('CAP_1');
              setCalcMode('CAP_1');
            } else if (courseId === 'cap2' || courseId === 'thcs_full') {
              setCalcLevel('CAP_2');
              setCalcMode('CAP_2');
            } else if (courseId === 'cap3' || courseId === 'thpt_subject') {
              setCalcLevel('CAP_3');
              setCalcMode('CAP_3');
            }
            setShowTrialLeadForm(true);
            document.getElementById('tu-van')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />
        <SocialActivityLibrary channels={socialChannels} posts={socialPosts} />
      </div>
    </section>
  );

  return (
    <div className={`min-h-screen ${seasonTheme.pageBgClass} text-slate-900 pb-20 md:pb-0 transition-colors duration-300`}>
      {/* Dynamic Promotional TOP_BAR Banner (managed in Backend Banner Studio) */}
      <FrontendBannerSlot banners={promoBanners} placement="TOP_BAR" mode={frontendMode} />
      {/* Full-Width Horizontal Scrolling Chiêu Sinh Marquee Banner (Seasonal & 1-Click Editable) */}
      {siteConfig.showAnnouncement && displayAnnouncementText && (
        <EnrollmentMarqueeBar
          text={displayAnnouncementText}
          domain={siteConfig.domain}
          hotlineZalo={siteConfig.hotlineZalo}
          zaloUrl={siteConfig.zaloUrl}
          hotlineDigits={hotlineDigits}
          seasonTheme={seasonTheme}
          editMode={isEditingActive}
          onSaveText={(val) => onQuickSaveConfig({ announcementBanner: val })}
        />
      )}

      {/* Single-Row Responsive Sticky Header (56px mobile / 64px desktop — respects <=15% mobile sticky cap) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand Mark */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0">
            <BrandLogo size="sm" />
            <div className="leading-tight min-w-0">
              <InlineEditable
                value={siteConfig.shortName}
                editMode={isEditingActive}
                onSave={(val) => onQuickSaveConfig({ shortName: val })}
                className="text-sm sm:text-base font-extrabold tracking-tight text-blue-950 block truncate"
              />
              <span className="text-[11px] text-slate-500 hidden sm:block font-mono-num truncate">
                {siteConfig.domain}
              </span>
            </div>
          </div>

          {/* Zone 2: Direct Segmented Mode Switcher on Desktop (lg+) */}
          <nav
            aria-label="Chọn cổng truy cập"
            className="hidden lg:flex items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl shrink-0"
          >
            {MODE_OPTIONS.map((opt) => {
              const isActive = opt.id === frontendMode;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeFrontendMode(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-blue-900 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white hover:text-slate-950'
                  }`}
                >
                  <span className={isActive ? 'text-blue-200' : 'text-blue-900'}>{opt.icon}</span>
                  <span>{lang === 'vi' ? opt.labelVi : opt.labelEn}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 2 (Tablet md..lg): Compact Dropdown Switcher (Mobile < md uses Thumb-Zone Bottom Nav + Drawer) */}
          <div className="relative hidden md:block lg:hidden" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setDropdownOpen((o) => !o)}
              aria-expanded={dropdownOpen}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-xs font-medium text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200/90 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="text-blue-900 shrink-0">{activeModeMeta.icon}</span>
              <span className="font-semibold text-slate-950">
                {lang === 'vi' ? activeModeMeta.labelVi : activeModeMeta.labelEn}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {dropdownOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 z-50">
                <p className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Chọn cổng truy cập
                </p>
                {MODE_OPTIONS.map((opt) => {
                  const isActive = opt.id === frontendMode;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onChangeFrontendMode(opt.id);
                        setDropdownOpen(false);
                      }}
                      className={`w-full min-h-[44px] text-left px-3 py-2.5 rounded-lg transition-colors flex items-start gap-2.5 cursor-pointer ${
                        isActive ? 'bg-blue-50/90 text-blue-950' : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <span
                        className={`mt-0.5 shrink-0 ${
                          isActive ? 'text-blue-900' : 'text-slate-400'
                        }`}
                      >
                        {opt.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold">
                            {lang === 'vi' ? opt.labelVi : opt.labelEn}
                          </span>
                          {isActive && <Check className="w-3.5 h-3.5 text-blue-900 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                          {opt.descVi}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Zone 3: Primary Actions (Clean single-line on all devices) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="hidden md:flex items-center gap-1.5">
              <PWAInstallButton variant="header" />

              <button
                type="button"
                onClick={() => setShowZpdManual(true)}
                title="Mở Cẩm nang hướng dẫn"
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                <span>Cẩm nang</span>
              </button>

              <button
                type="button"
                onClick={onToggleLang}
                aria-label="Đổi ngôn ngữ"
                className="inline-flex items-center justify-center min-h-[38px] px-2.5 text-xs font-semibold text-slate-600 hover:text-slate-950 hover:bg-slate-100 border border-slate-200/70 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'vi' ? 'EN' : 'VI'}
              </button>
            </div>

            {currentUser ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onOpenCms(currentUser.role === 'TEACHER' ? 'teacher-portal' : 'overview')
                  }
                  className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[38px] px-3 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {currentUser.role === 'TEACHER'
                      ? 'Cổng GV'
                      : isAdminOrSuper(currentUser.role)
                        ? 'Quản trị'
                        : 'Không gian học'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onLogout()}
                  title="Đăng xuất"
                  className="hidden md:inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xl:inline">Đăng xuất</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onOpenRoleModal}
                  className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[38px] px-3 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>{authBusy ? 'Đang kết nối...' : 'Đăng nhập'}</span>
                </button>
              </div>
            )}

            {/* Mobile Utility Menu Trigger (< md) */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Mở menu tiện ích"
              className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Non-Sticky Single-Line Section Anchor Ribbon (Horizontally scrollable on smartphones, zero wrap bloat) */}
      <div className="border-b border-slate-200/80 bg-slate-50/90">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 flex items-center justify-between gap-2">
          <nav
            aria-label="Điều hướng mục nội dung"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-nowrap py-0.5 min-w-0"
          >
            {(frontendMode === 'NEW_CUSTOMER'
              ? [
                  { href: '#khoa-hoc', label: 'Khóa học & Biểu phí' },
                  { href: '#quy-trinh', label: 'Quy trình Dạy & Học' },
                  { href: '#doi-ngu-gv', label: 'Đội ngũ Giáo viên' },
                  { href: '#tu-van', label: 'Dự toán 30s & Tư vấn' },
                  { href: '#hoat-dong-nhantri', label: 'Tin tức & Hoạt động' },
                ]
              : frontendMode === 'TEACHER_STUDENT'
                ? [
                    { href: '#tkb-tuan', label: 'Thời khóa biểu tuần' },
                    { href: '#luyen-de-gdpt', label: 'Ngân hàng Đề GDPT 2018' },
                    { href: '#hoat-dong-nhantri', label: 'Tin tức & Hoạt động' },
                  ]
                : [
                    { href: '#hoc-ba-phu-huynh', label: 'Học bạ & Chuyên cần' },
                    { href: '#hoat-dong-nhantri', label: 'Tin tức & Hoạt động' },
                  ]
            ).map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-blue-950 hover:bg-white rounded-md border border-transparent hover:border-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {canInlineEdit && hasAnyHiddenGradeOrLevel(activeLevelVis) && (
            <button
              type="button"
              onClick={() => onOpenCms('system')}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 cursor-pointer whitespace-nowrap shrink-0"
              title={formatLevelVisibilitySummary(activeLevelVis)}
            >
              <span>Đang tạm ẩn một số cấp/khối · Điều chỉnh</span>
            </button>
          )}
        </div>
      </div>

      {/* Smartphone Slide-Over Utility Drawer (< md) */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex justify-end animate-fade-in">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative w-[min(20.5rem,88vw)] bg-white h-[100dvh] flex flex-col justify-between p-4 pb-safe z-10 shadow-2xl">
            <div className="flex flex-col min-h-0 flex-1">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BrandLogo size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-blue-950 truncate">{siteConfig.shortName}</p>
                    <p className="text-[11px] font-mono-num text-slate-500 truncate">{siteConfig.domain}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Đóng menu"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4 space-y-5 overflow-y-auto scroll-touch flex-1 pr-1">
                {/* Portal Switcher */}
                <div className="space-y-1.5">
                  <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Chọn cổng truy cập
                  </p>
                  {MODE_OPTIONS.map((opt) => {
                    const isActive = opt.id === frontendMode;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onChangeFrontendMode(opt.id);
                          setMobileDrawerOpen(false);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`w-full min-h-[48px] text-left px-3 py-2.5 rounded-xl transition-colors flex items-start gap-3 cursor-pointer ${
                          isActive
                            ? 'bg-blue-900 text-white'
                            : 'bg-slate-50 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <span className={`mt-0.5 shrink-0 ${isActive ? 'text-blue-200' : 'text-blue-900'}`}>
                          {opt.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold">
                            {lang === 'vi' ? opt.labelVi : opt.labelEn}
                          </p>
                          <p className={`text-[11px] mt-0.5 leading-snug ${isActive ? 'text-blue-100' : 'text-slate-500'}`}>
                            {opt.descVi}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Quick Utilities */}
                <div className="space-y-1.5">
                  <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Tiện ích nhanh
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      setShowQuickLookup(true);
                    }}
                    className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 cursor-pointer"
                  >
                    <DoorOpen className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Tra cứu nhanh lớp học bằng Mã HS</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      setShowZpdManual(true);
                    }}
                    className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-blue-900 shrink-0" />
                    <span>Cẩm nang hướng dẫn sử dụng</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleLang();
                      setMobileDrawerOpen(false);
                    }}
                    className="w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 cursor-pointer"
                  >
                    <span>Ngôn ngữ hiển thị</span>
                    <span className="font-mono-num text-blue-900">
                      {lang === 'vi' ? 'Tiếng Việt (VI)' : 'English (EN)'}
                    </span>
                  </button>
                  <a
                    href={sanitizeSafeUrl(siteConfig.zaloUrl, false) || `tel:${hotlineDigits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100"
                  >
                    <Phone className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="truncate">Zalo tư vấn: {siteConfig.hotlineZalo}</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Bottom Account & Install Controls */}
            <div className="pt-3 border-t border-slate-200 space-y-2 shrink-0">
              <PWAInstallButton variant="sidebar" />
              {currentUser ? (
                <div className="space-y-2">
                  <div className="px-1 text-xs">
                    <p className="font-bold text-slate-950 truncate">{currentUser.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{roleLabel(currentUser.role, lang)}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false);
                        onOpenCms(currentUser.role === 'TEACHER' ? 'teacher-portal' : 'overview');
                      }}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5" />
                      <span>{currentUser.role === 'TEACHER' ? 'Cổng GV' : 'Quản trị'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileDrawerOpen(false);
                        void onLogout();
                      }}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    onOpenRoleModal();
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Đăng nhập tài khoản</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Promotional HERO_SPOTLIGHT Banner (managed in Backend Banner Studio) */}
      {promoBanners.some((b) => b.placement === 'HERO_SPOTLIGHT' && isBannerVisibleNow(b, frontendMode)) && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5">
          <FrontendBannerSlot
            banners={promoBanners}
            placement="HERO_SPOTLIGHT"
            mode={frontendMode}
          />
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE 1: GIÁO VIÊN & HỌC SINH (VÀO LỚP — CÓ CỔNG XÁC THỰC)             */}
      {/* ===================================================================== */}
      {frontendMode === 'TEACHER_STUDENT' && (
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
                onPreviewSeason={(s) => setPreviewSeason(s)}
                zaloUrl={contactLinks.zaloUrl}
                onStudentLogin={onStudentLogin}
                onSignInGmail={onSignInGmail}
                onQuickPreviewRole={onQuickPreviewRole}
                onOpenQuickLookup={() => setShowQuickLookup(true)}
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
                onOpenQuickLookup={() => setShowQuickLookup(true)}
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

              {/* Live Quick Class Entry Banner (Auto-surfaced for logged-in Student / Teacher) */}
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
                        setActiveExam(exam);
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
                          setActiveExam(exam);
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
                        setActiveExam(exam);
                        setExamAnswers({});
                        setExamResult(null);
                        document
                          .getElementById('luyen-de-gdpt')
                          ?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      onOpenCameraIntake={() => {
                        setCameraIntakeMode('SCORE_PAPER');
                        setCameraIntakeOpen(true);
                      }}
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
                        onOpenCameraForTimetable={() => {
                          setCameraIntakeMode('SCHOOL_TIMETABLE');
                          setCameraIntakeOpen(true);
                        }}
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
                        onClick={() => {
                          setCameraIntakeMode('EXAM_DIGITIZE');
                          setCameraIntakeOpen(true);
                        }}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Chụp ảnh &amp; Nhập liệu (Đề / Điểm / TKB)</span>
                      </button>
                      <button
                        type="button"
                        disabled={teacherDriveSaving}
                        onClick={() => {
                          setTeacherDriveFeedback('');
                          setTeacherDrivePickerOpen(true);
                        }}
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

              {/* Phase 3: Mobile-First Teacher 1-Touch Group Review & Today Evening Makeup List */}
              {workspace &&
                currentUser &&
                ['TEACHER', 'MANAGER', 'ADMIN', 'SUPER_ADMIN'].includes(currentUser.role) && (
                  <section className="bg-slate-50 border-b border-slate-200">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5">
                      <TeacherQuickGroupReviewPanel
                        students={workspace.students || []}
                        makeupRequests={workspace.makeupRequests || []}
                        onRefresh={onRefreshWorkspace}
                      />
                    </div>
                  </section>
                )}

              {/* Stylized 4-Season Academic Hero */}
              <section
                className={`${seasonTheme.surfaceTintClass} border-b ${seasonTheme.cardBorderClass} relative overflow-hidden`}
              >
                <PortalSeasonalBackdropMotif theme={seasonTheme} />
                <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-10 sm:pt-7 sm:pb-12 relative z-10 space-y-5">
                  <PortalSeasonalTopBar
                    seasonTheme={seasonTheme}
                    activeSeason={activeSeason}
                    allowVisitorPreview={seasonalConfig.allowVisitorPreview}
                    onPreviewSeason={(s) => setPreviewSeason(s)}
                    shareTitle={`${siteConfig.centerName} — Cổng Vào Lớp`}
                    shareText={siteConfig.heroSubtitleTeacherStudent}
                    zaloUrl={contactLinks.zaloUrl}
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
                            <span aria-hidden="true" className="text-slate-300">·</span>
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

          {/* Live Dynamic Weekly Timetable Viewer */}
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

            <div className={`grid gap-4 ${showTodayOnly ? 'md:grid-cols-1 max-w-2xl' : 'md:grid-cols-2 lg:grid-cols-3'}`}>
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
                        <p className="p-4 text-xs text-slate-400">Không có lịch theo bộ lọc hiện tại.</p>
                      ) : (
                        daySlots.map((slot) => (
                          <div key={slot.id} className="p-3.5 space-y-1 hover:bg-slate-50/70 transition-colors">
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

          {/* Interactive National GDPT 2018 Exam Practice */}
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

                {activeExam ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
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
                              '../lib/brandedDocumentExporter'
                            );
                            const ansByQ: Record<string, number> = {};
                            activeExam.questions.forEach((q, idx) => {
                              if (examAnswers[idx] !== undefined) ansByQ[q.id] = examAnswers[idx];
                            });
                            setFrontendPrintDoc({
                              title: `${activeExam.title}${examResult ? ' (Kèm Đáp án)' : ''}`,
                              fileName: `DeThi_NhanTri_Lop${activeExam.grade}_${activeExam.id.slice(0, 6)}.html`,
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
                          <span>{examResult ? 'In đề + Đáp án (Logo)' : 'In / Tải đề (Logo)'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveExam(null);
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
                                  onClick={() => setExamAnswers((prev) => ({ ...prev, [idx]: optIdx }))}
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
                          Đã chọn {Object.keys(examAnswers).length}/{activeExam.questions.length} câu hỏi.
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
                              Khối {ex.grade} · {ex.subject} · {ex.durationMinutes} phút · {ex.questions.length} câu
                            </p>
                            <h3 className="text-sm sm:text-base font-extrabold text-slate-950 leading-snug">
                              {ex.title}
                            </h3>
                            <p className="text-xs text-slate-600 line-clamp-2">{ex.curriculumStandard}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveExam(ex);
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
                                  '../lib/brandedDocumentExporter'
                                );
                                setFrontendPrintDoc({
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
      )}

      {/* ===================================================================== */}
      {/* MODE 2: PHỤ HUYNH (PARENT PORTAL — XÁC THỰC SĐT + PIN HOẶC GMAIL)     */}
      {/* ===================================================================== */}
      {frontendMode === 'PARENT' && (
        <main>
          <section
            className={`${seasonTheme.surfaceTintClass} border-b ${seasonTheme.cardBorderClass} relative overflow-hidden`}
          >
            <PortalSeasonalBackdropMotif theme={seasonTheme} />

            <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-10 sm:pt-7 sm:pb-12 relative z-10 space-y-6">
              <PortalSeasonalTopBar
                seasonTheme={seasonTheme}
                activeSeason={activeSeason}
                allowVisitorPreview={seasonalConfig.allowVisitorPreview}
                onPreviewSeason={(s) => setPreviewSeason(s)}
                shareTitle={`${siteConfig.centerName} — Cổng Phụ huynh`}
                shareText={siteConfig.heroSubtitleParent}
                zaloUrl={contactLinks.zaloUrl}
              />

              {/* Editorial Parent Portal Masthead */}
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="max-w-3xl space-y-2">
                  <p
                    className="text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5"
                    style={{ color: seasonTheme.accentPrimaryHex }}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Cổng Phụ huynh · Học bạ Online &amp; Thanh toán học phí VietQR</span>
                  </p>
                  <InlineEditable
                    as="h1"
                    value={siteConfig.heroTitleParent}
                    editMode={isEditingActive}
                    onSave={(val) => onQuickSaveConfig({ heroTitleParent: val })}
                    className="text-2xl sm:text-3xl lg:text-[38px] font-extrabold tracking-tight text-slate-950 leading-[1.15]"
                  />
                  <InlineEditable
                    as="p"
                    multiline
                    value={siteConfig.heroSubtitleParent}
                    editMode={isEditingActive}
                    onSave={(val) => onQuickSaveConfig({ heroSubtitleParent: val })}
                    className="text-sm sm:text-[15px] text-slate-600 leading-relaxed"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-600 shrink-0">
                  <span>Học bạ GDPT 2018</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span>Lịch học đồng bộ</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span>VietQR minh bạch</span>
                </div>
              </div>

              {!workspace || !currentUser || currentUser.role === 'STUDENT' ? (
                <ParentAuthGate
                  policy={authPolicy}
                  siteConfig={siteConfig}
                  authBusy={authBusy}
                  seasonTheme={seasonTheme}
                  onParentPhoneLogin={onParentPhoneLogin}
                  onSignInGmail={onSignInGmail}
                  onOpenRoleModal={onOpenRoleModal}
                  onQuickPreviewRole={onQuickPreviewRole}
                />
              ) : (
                <div className="space-y-6">
                  {/* Signed-in Parent Session Strip */}
                  <div className="bg-blue-50/70 border border-blue-200/80 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-slate-800">
                      <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
                      <span>
                        Phiên Cổng Phụ huynh: <strong>{currentUser.name}</strong> ·{' '}
                        <span className="font-semibold text-blue-900">
                          {roleLabel(currentUser.role, lang)}
                        </span>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {onOpenNotificationPrefs && (
                        <button
                          type="button"
                          onClick={onOpenNotificationPrefs}
                          className="inline-flex items-center gap-1 font-semibold text-amber-800 hover:text-amber-950 hover:underline cursor-pointer whitespace-nowrap"
                        >
                          <BellRing className="w-3.5 h-3.5" />
                          <span>Cài đặt nhắc lịch 10 phút</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onLogout()}
                        className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Đăng xuất</span>
                      </button>
                    </div>
                  </div>

                  <ModuleQuickGuideBar
                    guideId="parent-portal-flow"
                    title="Theo dõi việc học của con trong 3 bước"
                    accent="emerald"
                    steps={[
                      {
                        step: '01',
                        label: 'Chọn tên con (nếu gia đình có nhiều bé)',
                        hint: 'Chuyển nhanh giữa các con ngay thanh chọn bên dưới, dữ liệu tự cập nhật riêng từng bé.',
                      },
                      {
                        step: '02',
                        label: 'Xem TKB Nhân Trí & TKB Chính khóa trường',
                        hint: 'Đối chiếu lịch học thêm với lịch ở trường, kiểm tra cảnh báo trùng giờ và tải/in lịch.',
                      },
                      {
                        step: '03',
                        label: 'Xem điểm, ảnh bài thi & học phí VietQR',
                        hint: 'Kiểm tra điểm từng môn, lời nhận xét của thầy cô và quét mã học phí minh bạch.',
                      },
                    ]}
                  />

                  {/* Strictly Private Linked-Child Action Bar (Never displays general center student list) */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5 flex-1">
                        {parentStudents.length === 1 && focusedStudent ? (
                          <div className="inline-flex items-center gap-2 px-3 min-h-[38px] bg-slate-50 border border-slate-200 rounded-lg text-xs">
                            <GraduationCap className="w-4 h-4 text-blue-900 shrink-0" />
                            <span className="font-bold text-slate-950">{focusedStudent.fullName}</span>
                            <span className="text-slate-500 font-mono-num">
                              · {focusedStudent.centerClass}
                            </span>
                          </div>
                        ) : parentStudents.length > 1 ? (
                          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                            <span>Hồ sơ con trong gia đình:</span>
                            <select
                              value={focusedStudent?.id || ''}
                              onChange={(e) => setSelectedChildId(e.target.value)}
                              className="min-h-[38px] px-3 text-xs font-bold text-slate-950 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                            >
                              {parentStudents.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {st.fullName} · {st.centerClass}
                                </option>
                              ))}
                            </select>
                          </label>
                        ) : null}

                        {onLinkStudent && (
                          <form onSubmit={handleParentLinkSubmit} className="flex flex-wrap items-center gap-1.5">
                            <div className="relative">
                              <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                value={linkCodeInput}
                                onChange={(e) => setLinkCodeInput(e.target.value.toUpperCase())}
                                placeholder="Mã PH (VD: PH-NT7A1)"
                                maxLength={16}
                                className="min-h-[38px] pl-8 pr-2.5 w-40 text-xs font-mono-num uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                              />
                            </div>
                            <input
                              type="password"
                              value={linkSecretInput}
                              onChange={(e) => setLinkSecretInput(e.target.value)}
                              placeholder="PIN / 4 số cuối SĐT"
                              maxLength={12}
                              className="min-h-[38px] px-2.5 w-36 text-xs font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                            />
                            <button
                              type="submit"
                              disabled={linkBusy || !linkCodeInput.trim()}
                              className="min-h-[38px] px-3 text-xs font-semibold text-blue-950 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              {linkBusy ? 'Đang nối...' : 'Liên kết con'}
                            </button>
                          </form>
                        )}
                      </div>

                      {focusedStudent && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              downloadStudentIcs(focusedStudent.id, `TKB-NhanTri-${focusedStudent.code}.ics`)
                            }
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Tải Google Calendar (.ics)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const txt = buildZaloReportText(
                                focusedStudent,
                                workspace.scores,
                                workspace.timetable,
                                workspace.attendance,
                              );
                              navigator.clipboard?.writeText(txt);
                              setZaloCopied(true);
                              setTimeout(() => setZaloCopied(false), 2500);
                            }}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{zaloCopied ? 'Đã sao chép mẫu Zalo' : 'Sao chép báo cáo Zalo'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {linkNotice && (
                      <p
                        className={`text-xs font-medium ${
                          linkNotice.ok ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {linkNotice.text}
                      </p>
                    )}

                    {parentStudents.length === 0 && (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1.5">
                        <p className="font-bold text-slate-950 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
                          <span>Chế độ bảo mật riêng tư Phụ huynh</span>
                        </p>
                        <p className="leading-relaxed text-slate-600">
                          Để bảo vệ quyền riêng tư học sinh, Cổng Phụ huynh không hiển thị danh sách học sinh chung của trung tâm. Vui lòng nhập <strong>Mã liên kết Phụ huynh (PH-...)</strong> và <strong>Mã PIN / 4 số cuối SĐT</strong> ở ô phía trên để gắn hồ sơ con em của gia đình bạn.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Phase 3: Parent "Hôm nay con thế nào?" 3-Card Status + 1-Touch Evening Makeup (17h30-19h00) */}
                  {focusedStudent && (
                    <ParentTodayStatusDashboard
                      student={focusedStudent}
                      attendance={workspace.attendance || []}
                      scores={workspace.scores || []}
                      pedagogicalNotes={workspace.pedagogicalNotes || []}
                      makeupRequests={workspace.makeupRequests || []}
                      studyChecklists={workspace.studyChecklists || []}
                      tuition={workspace.tuition || []}
                      onRefresh={onRefreshWorkspace}
                    />
                  )}

                  {/* Circular 22 Official School Gradebook ("KQ Học Tập") + Smartphone Photo Sync & Progress Chart */}
                  {focusedStudent && (
                    <Suspense
                      fallback={
                        <div className="p-6 text-center text-xs text-slate-500">
                          Đang tải phân hệ...
                        </div>
                      }
                    >
                      <SchoolGradebookAppView
                        student={focusedStudent}
                        schoolScores={workspace.schoolScores || []}
                        centerPracticeScores={workspace.centerPracticeScores || []}
                        legacyScores={workspace.scores || []}
                        auditLogs={workspace.schoolScoreAuditLogs || []}
                        interventionAlerts={workspace.interventionAlerts || []}
                        pendingUploads={workspace.pendingGradebookUploads || []}
                        exams={liveExams}
                        teacherResources={workspace.teacherResources || []}
                        viewerRole="PARENT"
                        onRefresh={onRefreshWorkspace}
                      />
                    </Suspense>
                  )}

                  {/* Consolidated Multi-Child Family Tuition Summary */}
                  {familyBillingSummary.records.length > 0 &&
                    (parentStudents.length > 1 || Boolean(parentFamily)) && (
                      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold text-blue-900">
                              Tổng hợp Học phí Gia đình ({parentStudents.length} học sinh)
                            </p>
                            <h3 className="text-base font-bold text-slate-950 mt-0.5">
                              {parentFamily?.parentName || currentUser?.name}
                              {parentFamily && parentFamily.siblingDiscountPercent > 0 && (
                                <span className="ml-2 text-xs font-semibold text-emerald-700">
                                  · Ưu đãi nhiều con -{parentFamily.siblingDiscountPercent}% trên học phí chính
                                </span>
                              )}
                            </h3>
                          </div>
                          <div className="text-right">
                            <p className="text-[11px] text-slate-500">Tổng còn cần đóng cả gia đình</p>
                            <p
                              className={`font-mono-num text-lg font-extrabold ${
                                familyBillingSummary.totalRemaining > 0
                                  ? 'text-red-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {formatVnd(familyBillingSummary.totalRemaining)}
                            </p>
                          </div>
                        </div>

                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {familyBillingSummary.records.map((rec) => {
                            const due = Math.max(0, rec.totalAmount - rec.paidAmount);
                            return (
                              <div
                                key={rec.id}
                                className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-950 truncate">
                                    {rec.studentName}
                                  </span>
                                  <span
                                    className={`font-semibold shrink-0 ${
                                      due === 0 ? 'text-emerald-700' : 'text-amber-700'
                                    }`}
                                  >
                                    {due === 0 ? 'Đã đóng' : 'Chưa đóng'}
                                  </span>
                                </div>
                                <p className="text-slate-500">
                                  {rec.centerClass} · {rec.monthLabel}
                                </p>
                                <p className="font-mono-num font-bold text-slate-900">
                                  {due > 0 ? `Còn: ${formatVnd(due)}` : `Đã thu: ${formatVnd(rec.paidAmount)}`}
                                </p>
                                {rec.discountAmount > 0 && (
                                  <p className="text-[11px] text-emerald-700 font-mono-num">
                                    Đã giảm: -{formatVnd(rec.discountAmount)}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {familyBillingSummary.totalRemaining > 0 &&
                          familyBillingSummary.unpaidChildren.length > 1 &&
                          siteConfig.enableOnlinePayment && (
                            <div className="pt-2 border-t border-slate-100 space-y-3">
                              <button
                                type="button"
                                onClick={() => setShowFamilyCombinedQr((v) => !v)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                <span>
                                  {showFamilyCombinedQr
                                    ? 'Ẩn mã VietQR gộp cả gia đình'
                                    : `Hiện mã VietQR gộp ${familyBillingSummary.unpaidChildren.length} con (${formatVnd(familyBillingSummary.totalRemaining)})`}
                                </span>
                              </button>
                              {showFamilyCombinedQr && (
                                <div className="flex flex-col sm:flex-row items-center gap-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                                  <div className="w-40 bg-white p-1.5 rounded-lg border border-slate-200 shrink-0">
                                    <img
                                      src={buildVietQrUrl({
                                        bankName: siteConfig.bankName,
                                        accountNo: siteConfig.bankAccount,
                                        accountName: siteConfig.bankOwner,
                                        amount: familyBillingSummary.totalRemaining,
                                        memo: buildTuitionTransferMemo(
                                          'GIADINH',
                                          parentFamily?.parentName || currentUser?.name || 'PHUHUYNH',
                                        ),
                                      })}
                                      alt="Mã VietQR thanh toán học phí gộp cả gia đình"
                                      loading="lazy"
                                      className="w-full h-auto rounded"
                                    />
                                  </div>
                                  <div className="text-xs text-slate-700 space-y-1">
                                    <p className="font-bold text-slate-950">
                                      Chuyển khoản 1 lần cho cả {familyBillingSummary.unpaidChildren.length} con
                                    </p>
                                    <p>
                                      Số tiền:{' '}
                                      <strong className="font-mono-num text-blue-950">
                                        {formatVnd(familyBillingSummary.totalRemaining)}
                                      </strong>
                                    </p>
                                    <p>
                                      Nội dung:{' '}
                                      <strong className="font-mono-num">
                                        {buildTuitionTransferMemo(
                                          'GIADINH',
                                          parentFamily?.parentName || currentUser?.name || 'PHUHUYNH',
                                        )}
                                      </strong>
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                      </div>
                    )}

                  {focusedStudent && (
                    <div className="space-y-6">
                      {workspace && (
                        <StudentProgressStreakCard
                          student={focusedStudent}
                          attendance={workspace.attendance || []}
                          scores={workspace.scores || []}
                          viewerMode="PARENT"
                        />
                      )}
                      {currentUser && workspace && (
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
                            onOpenCameraForTimetable={() => {
                              setCameraIntakeMode('SCHOOL_TIMETABLE');
                              setCameraIntakeOpen(true);
                            }}
                          />
                        </Suspense>
                      )}
                      {workspace && (
                        <UnifiedStudent360Timeline
                          student={focusedStudent}
                          scores={workspace.scores || []}
                          attendance={workspace.attendance || []}
                          timetableChanges={workspace.timetableChanges || []}
                          schoolSchedules={workspace.schoolSchedules || []}
                          classExamAssignments={workspace.classExamAssignments || []}
                          pedagogicalNotes={workspace.pedagogicalNotes || []}
                          notifications={workspace.notifications || []}
                        />
                      )}
                      {currentUser && workspace && (
                        <Suspense
                          fallback={
                            <div className="p-5 bg-white border border-slate-200 rounded-2xl text-xs text-slate-500">
                              Đang mở Cổng nhập điểm thông minh bằng Smartphone...
                            </div>
                          }
                        >
                          <StudentSmartScorePortal
                            currentUser={currentUser}
                            students={focusedStudent ? [focusedStudent] : parentStudents}
                            subjectCatalog={workspace.subjectCatalog || bootstrap.subjectCatalog || []}
                            examArchives={workspace.examArchives || []}
                            scoreAuditLogs={workspace.scoreAuditLogs || []}
                            onRefresh={async () => {
                              if (onRefreshWorkspace) await onRefreshWorkspace();
                            }}
                          />
                        </Suspense>
                      )}
                      <div className="grid lg:grid-cols-12 gap-6">
                      {/* Left: Học bạ & Chuyên cần */}
                      <div className="lg:col-span-7 space-y-6">
                        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                            <div>
                              <p className="text-xs font-mono-num text-blue-900 font-semibold">
                                {focusedStudent.code} · {focusedStudent.centerClass} · {focusedStudent.school}
                              </p>
                              <h2 className="text-lg font-bold text-slate-950 mt-0.5">
                                {focusedStudent.fullName}
                              </h2>
                              <p className="text-xs text-slate-500">
                                Giáo viên quản nhiệm: {focusedStudent.homeroomTeacher} ({focusedStudent.room})
                              </p>
                            </div>
                            {focusedStudent.eveningMakeupSlot && (
                              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
                                {focusedStudent.eveningMakeupSlot}
                              </div>
                            )}
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                Học bạ Online gần đây
                              </h3>
                              <button
                                type="button"
                                onClick={async () => {
                                  const { buildReportCardDocumentHtml } = await import(
                                    '../lib/brandedDocumentExporter'
                                  );
                                  setFrontendPrintDoc({
                                    title: `Học bạ Online — ${focusedStudent.fullName}`,
                                    fileName: `HocBa_NhanTri_${focusedStudent.code}.html`,
                                    html: buildReportCardDocumentHtml({
                                      student: focusedStudent,
                                      scores: focusedScores,
                                      siteConfig,
                                    }),
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md cursor-pointer whitespace-nowrap"
                              >
                                <Printer className="w-3 h-3" />
                                <span>In / Tải Học bạ (Logo)</span>
                              </button>
                            </div>
                            <div className="divide-y divide-slate-100 border border-slate-100 rounded-lg">
                              {focusedScores.length === 0 ? (
                                <p className="p-4 text-xs text-slate-400">Chưa có cột điểm mới.</p>
                              ) : (
                                focusedScores.map((sc) => (
                                  <div key={sc.id} className="p-3.5 flex items-start justify-between gap-4">
                                    <div className="space-y-1">
                                      <p className="text-sm font-bold text-slate-950">
                                        {sc.subject}{' '}
                                        <span className="text-xs font-normal text-slate-500">
                                          · {sc.date}
                                        </span>
                                      </p>
                                      {sc.aiSummary && (
                                        <p className="text-xs text-slate-600">{sc.aiSummary}</p>
                                      )}
                                    </div>
                                    <span className="font-mono-num text-lg font-extrabold text-blue-950 shrink-0">
                                      {sc.score.toFixed(1)}
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>

                          <div>
                            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5">
                              Nhật ký Điểm danh
                            </h3>
                            <div className="space-y-2">
                              {focusedAttendance.length === 0 ? (
                                <p className="text-xs text-slate-400">Đi học đầy đủ các ca trong tuần.</p>
                              ) : (
                                focusedAttendance.slice(0, 4).map((a) => (
                                  <div
                                    key={a.id}
                                    className="flex items-center justify-between text-xs p-2.5 bg-slate-50 rounded-lg"
                                  >
                                    <div>
                                      <span className="font-mono-num font-semibold text-slate-800">{a.date}</span>
                                      <span className="text-slate-500 ml-2">{a.shiftLabel}</span>
                                    </div>
                                    <span className="font-semibold text-blue-900">{a.status}</span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>

                          <Suspense
                            fallback={
                              <div className="p-4 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl">
                                Đang tải thời khóa biểu học sinh...
                              </div>
                            }
                          >
                            <UnifiedStudentScheduleHub
                              student={focusedStudent}
                              allTimetableSlots={liveTimetable}
                              specialBlocks={
                                workspace?.timetableSpecialBlocks ||
                                bootstrap.timetableSpecialBlocks ||
                                []
                              }
                              schoolSchedules={workspace?.schoolSchedules || []}
                              scores={focusedScores}
                              siteConfig={siteConfig}
                              viewerRole="PARENT"
                              canEditProfile={Boolean(currentUser)}
                              canEditSchoolTimetable={Boolean(currentUser)}
                              onProfileOrScheduleSaved={onRefreshWorkspace}
                            />
                          </Suspense>
                        </div>
                      </div>

                      {/* Right: Học phí VietQR + Góp ý phụ huynh */}
                      <div className="lg:col-span-5 space-y-6">
                        {siteConfig.enableOnlinePayment && (
                          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                            <div className="flex items-center justify-between">
                              <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                                <CreditCard className="w-4 h-4 text-blue-900" />
                                <span>Học phí &amp; Chuyển khoản VietQR</span>
                              </h3>
                              <button
                                type="button"
                                onClick={() => onOpenCms('tuition')}
                                className="text-xs font-semibold text-blue-900 hover:underline cursor-pointer"
                              >
                                Chi tiết
                              </button>
                            </div>

                            {focusedTuition.map((t) => {
                              const due = Math.max(0, t.totalAmount - t.paidAmount);
                              const memo = buildTuitionTransferMemo(t.centerClass, t.studentName);
                              const qrSrc =
                                due > 0
                                  ? buildVietQrUrl({
                                      bankName: siteConfig.bankName,
                                      accountNo: siteConfig.bankAccount,
                                      accountName: siteConfig.bankOwner,
                                      amount: due,
                                      memo,
                                    })
                                  : '';
                              return (
                                <div
                                  key={t.id}
                                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5 text-xs"
                                >
                                  <div className="flex justify-between">
                                    <span className="font-semibold text-slate-800">{t.monthLabel}</span>
                                    <span
                                      className={`font-bold ${
                                        t.status === 'PAID'
                                          ? 'text-emerald-700'
                                          : t.status === 'OVERDUE'
                                            ? 'text-red-700'
                                            : 'text-amber-700'
                                      }`}
                                    >
                                      {t.status === 'PAID'
                                        ? 'Đã hoàn tất'
                                        : t.status === 'OVERDUE'
                                          ? 'Quá hạn'
                                          : 'Sắp đến hạn'}
                                    </span>
                                  </div>
                                  <div className="flex justify-between font-mono-num text-sm font-bold text-slate-950">
                                    <span>{due > 0 ? 'Còn cần đóng:' : 'Tổng học phí:'}</span>
                                    <span>{formatVnd(due > 0 ? due : t.totalAmount)}</span>
                                  </div>
                                  {t.discountAmount > 0 && (
                                    <p className="text-[11px] text-emerald-700 font-mono-num">
                                      Đã ưu đãi{' '}
                                      {[
                                        t.siblingDiscountPercent
                                          ? `-${t.siblingDiscountPercent}% nhiều con`
                                          : null,
                                        t.annualDiscountPercent
                                          ? `-${t.annualDiscountPercent}% đóng 12 tháng`
                                          : t.billingCycle === 'ANNUAL_12M'
                                            ? '-10% đóng 12 tháng'
                                            : null,
                                      ]
                                        .filter(Boolean)
                                        .join(' + ')}
                                      : -{formatVnd(t.discountAmount)} (trên học phí chính)
                                    </p>
                                  )}

                                  {due > 0 && qrSrc && (
                                    <div className="pt-2 border-t border-slate-200 space-y-2.5">
                                      <div className="w-44 mx-auto bg-white p-1.5 rounded-lg border border-slate-200">
                                        <img
                                          src={qrSrc}
                                          alt={`Mã VietQR đóng học phí ${t.studentName}`}
                                          loading="lazy"
                                          className="w-full h-auto rounded"
                                        />
                                      </div>
                                      <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-md px-2.5 py-1.5">
                                        <span className="font-mono-num text-[11px] font-semibold text-blue-950 truncate">
                                          {memo}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            navigator.clipboard?.writeText(memo);
                                            setQrCopiedField(t.id);
                                            setTimeout(() => setQrCopiedField(''), 2000);
                                          }}
                                          className="text-[11px] font-semibold text-blue-900 hover:underline shrink-0 cursor-pointer"
                                        >
                                          {qrCopiedField === t.id ? 'Đã chép' : 'Chép ND'}
                                        </button>
                                      </div>
                                      <button
                                        type="button"
                                        disabled={transferBusyId === t.id}
                                        onClick={() => handleReportTransfer(t.id)}
                                        className="w-full py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer"
                                      >
                                        {transferBusyId === t.id
                                          ? 'Đang gửi thông báo...'
                                          : 'Tôi đã chuyển khoản — Báo Ban Học vụ đối soát'}
                                      </button>
                                    </div>
                                  )}
                                  <div className="pt-1 flex justify-end">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const { buildTuitionReceiptDocumentHtml } = await import(
                                          '../lib/brandedDocumentExporter'
                                        );
                                        setFrontendPrintDoc({
                                          title:
                                            t.status === 'PAID'
                                              ? `Biên nhận Học phí — ${t.studentName}`
                                              : `Phiếu Học phí — ${t.studentName}`,
                                          fileName: `HocPhi_NhanTri_${t.id.slice(0, 8)}.html`,
                                          html: buildTuitionReceiptDocumentHtml({
                                            record: t,
                                            siteConfig,
                                          }),
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-950 bg-white hover:bg-blue-50 border border-blue-200 rounded-md cursor-pointer"
                                    >
                                      <Printer className="w-3 h-3" />
                                      <span>
                                        {t.status === 'PAID'
                                          ? 'In / Tải Biên nhận (Logo)'
                                          : 'In / Tải Phiếu học phí (Logo)'}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })}

                            {transferNotice && (
                              <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                                {transferNotice}
                              </p>
                            )}

                            <div className="p-3.5 bg-blue-50/60 border border-blue-100 rounded-lg text-xs space-y-1 text-slate-700">
                              <p className="font-bold text-blue-950">Thông tin chuyển khoản chính thức</p>
                              <p>Ngân hàng: <span className="font-semibold">{siteConfig.bankName}</span></p>
                              <p>Số tài khoản: <span className="font-mono-num font-bold text-slate-950">{siteConfig.bankAccount}</span></p>
                              <p>Chủ tài khoản: <span className="font-semibold">{siteConfig.bankOwner}</span></p>
                              <p>Ví MoMo / ZaloPay: <span className="font-mono-num font-semibold">{siteConfig.momoPhone}</span></p>
                            </div>
                          </div>
                        )}

                        <form
                          onSubmit={handleSendParentFeedback}
                          className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                        >
                          <h3 className="text-sm font-bold text-slate-950">
                            Gửi góp ý / Xin phép nghỉ / Đổi ca học
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              required
                              type="text"
                              value={parentFeedbackForm.authorName}
                              onChange={(e) =>
                                setParentFeedbackForm({ ...parentFeedbackForm, authorName: e.target.value })
                              }
                              placeholder="Họ tên phụ huynh *"
                              className="h-10 sm:h-9 px-3 text-xs border border-slate-300 rounded-lg"
                            />
                            <input
                              type="tel"
                              value={parentFeedbackForm.phone}
                              onChange={(e) =>
                                setParentFeedbackForm({ ...parentFeedbackForm, phone: e.target.value })
                              }
                              placeholder="SĐT Zalo"
                              className="h-10 sm:h-9 px-3 text-xs border border-slate-300 rounded-lg"
                            />
                          </div>
                          <input
                            type="text"
                            value={parentFeedbackForm.subject}
                            onChange={(e) =>
                              setParentFeedbackForm({ ...parentFeedbackForm, subject: e.target.value })
                            }
                            placeholder="Tiêu đề (VD: Xin học bù tối thứ 4)"
                            className="w-full h-10 sm:h-9 px-3 text-xs border border-slate-300 rounded-lg"
                          />
                          <textarea
                            required
                            rows={2}
                            value={parentFeedbackForm.message}
                            onChange={(e) =>
                              setParentFeedbackForm({ ...parentFeedbackForm, message: e.target.value })
                            }
                            placeholder="Nội dung nhắn gửi tới thầy cô..."
                            className="w-full p-3 text-xs border border-slate-300 rounded-lg"
                          />
                          {parentFeedbackSent && (
                            <p className="text-xs text-emerald-700 font-medium">{parentFeedbackSent}</p>
                          )}
                          <button
                            type="submit"
                            className="w-full min-h-[42px] py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                          >
                            Gửi tới Ban Học vụ
                          </button>
                        </form>
                      </div>
                    </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Photo-rich Parent Portal Visual Tour & Onboarding Guide */}
          {(!workspace || !currentUser || currentUser.role === 'STUDENT') && (
            <ParentPortalFeatureShowcase
              seasonTheme={seasonTheme}
              stats={{
                teachersCount: bootstrap.stats.teachersCount || bootstrap.teachers.length,
                studentsCount: bootstrap.stats.activeStudents,
                examsCount: liveExams.length,
              }}
              allowDemoPreview={authPolicy.allowDemoPreview}
              onJumpToAuth={() =>
                document.getElementById('parent-auth-gate')?.scrollIntoView({ behavior: 'smooth' })
              }
              onQuickPreviewParent={
                onQuickPreviewRole ? () => onQuickPreviewRole('PARENT') : undefined
              }
            />
          )}

          {fanpageFeedSection}
        </main>
      )}

      {/* ===================================================================== */}
      {/* MODE 3: KHÁCH HÀNG MỚI (STREAMLINED 7-STEP PERSUASION & CONVERSION)   */}
      {/* ===================================================================== */}
      {frontendMode === 'NEW_CUSTOMER' && (
        <main>
          {/* Step 1: Streamlined Hero (1 Primary CTA + 1 Secondary CTA + 3 Cấp học stats) */}
          <div id="top">
            <HeroIntroCarousel
              slides={resolvedHeroSlides}
              seasonTheme={seasonTheme}
              activeSeason={activeSeason}
              allowVisitorPreview={false}
              onPreviewSeason={(s) => setPreviewSeason(s)}
              centerName={siteConfig.centerName}
              philosophy={siteConfig.philosophy}
              zaloUrl={contactLinks.zaloUrl}
              stats={{
                levelsCount: publishedLevels.length || 3,
                levelsHeadline: getPublishedLevelsHeadline(activeLevelVis),
                stemCoursesCount: stemCoursesList.length || 4,
                teachersCount: bootstrap.stats.teachersCount,
                studentsCount: bootstrap.stats.activeStudents,
                examsCount: bootstrap.stats.examsCount,
                lessonPrepsCount: liveLessonPreps.length || bootstrap.stats.lessonPrepsCount || 10,
                editorialArticlesTotal,
              }}
              onAction={(target) => {
                if (target === 'TRIAL_REGISTER') {
                  setShowTrialLeadForm(true);
                  document.getElementById('tu-van')?.scrollIntoView({ behavior: 'smooth' });
                } else if (target === 'ESTIMATOR') {
                  document.getElementById('tu-van')?.scrollIntoView({ behavior: 'smooth' });
                } else if (target === 'COURSES') {
                  document.getElementById('khoa-hoc')?.scrollIntoView({ behavior: 'smooth' });
                } else if (target === 'PARENT_PORTAL') {
                  onChangeFrontendMode('PARENT');
                } else if (target === 'TIMETABLE') {
                  onChangeFrontendMode('TEACHER_STUDENT');
                } else if (target === 'ZALO') {
                  setShowTrialLeadForm(true);
                  document.getElementById('tu-van')?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
            />
          </div>

          {/* Step 2: 3 Standardized Course Packages (Tiểu học · THCS · THPT) + 4 STEM Độc bản */}
          <section id="khoa-hoc" className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 space-y-12 sm:space-y-14">
            <div id="danh-sach-khoa-hoc">
              <CoursePackagesShowcase
                courses={visibleCourses}
                teachers={bootstrap.teachers}
                siteConfig={siteConfig}
                hotlineDigits={hotlineDigits}
                seasonTheme={seasonTheme}
                isEditingActive={isEditingActive}
                onQuickSaveCourse={onQuickSaveCourse}
                onOpenCourseModal={(course) => {
                  if (course.category === 'STEM_DOC_BAN') {
                    setCalcMode('STEM');
                    setCalcStemIds([course.id]);
                  } else {
                    setCalcLevel(course.level);
                    setCalcMode(course.level);
                  }
                  setShowTrialLeadForm(true);
                  document.getElementById('tu-van')?.scrollIntoView({ behavior: 'smooth' });
                }}
              />
            </div>

            <OnboardingStepsInfographic
              seasonTheme={seasonTheme}
              hotlineLabel={contactLinks.hotlineLabel}
              zaloUrl={contactLinks.zaloUrl}
              onJumpCourses={() => {
                document.getElementById('danh-sach-khoa-hoc')?.scrollIntoView({ behavior: 'smooth' });
              }}
              onJumpProcess={() => {
                document.getElementById('quy-trinh')?.scrollIntoView({ behavior: 'smooth' });
              }}
              onJumpConsult={() => {
                setShowTrialLeadForm(true);
                document.getElementById('tu-van')?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          </section>

          {/* Step 3: 30s Tuition Estimator + 1-Touch Trial & Placement Booking Funnel + 24/7 Advisor */}
          <section id="tu-van" className="bg-slate-950 text-white py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-8 lg:gap-10">
              <div className="lg:col-span-7 space-y-6">
                <div>
                  <p className="text-xs font-semibold text-blue-300">
                    Minh bạch học phí &amp; Đăng ký học thử miễn phí
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
                    Dự toán học phí 30s &amp; Giữ chỗ đánh giá đầu vào
                  </h2>
                </div>

                <div className="space-y-4 bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-2">
                      Chọn chương trình học (3 Cấp Văn hóa · 4 Khóa Công nghệ STEM Độc bản)
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {EDUCATION_LEVELS.filter((lv) => publishedLevels.includes(lv.code)).map((lv) => {
                        const activeGrades = getPublishedGradesForLevel(lv.code, activeLevelVis);
                        return (
                          <button
                            key={lv.code}
                            type="button"
                            onClick={() => {
                              setCalcLevel(lv.code as EducationLevel);
                              setCalcMode(lv.code as EducationLevel);
                            }}
                            className={`py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              calcMode === lv.code
                                ? 'bg-blue-700 text-white'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {lv.shortLabel} ({formatGradesShortRange(activeGrades)})
                          </button>
                        );
                      })}
                      {stemCoursesList.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setCalcMode('STEM')}
                          className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                            calcMode === 'STEM'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-amber-300 hover:bg-slate-700 border border-amber-400/30'
                          }`}
                        >
                          Công nghệ Độc bản ({stemCoursesList.length})
                        </button>
                      )}
                    </div>
                  </div>

                  {calcMode === 'STEM' && (
                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-medium text-amber-300">
                        Chọn 1 hoặc nhiều khóa Công nghệ STEM Độc bản (nhóm nhỏ 6–7 HS):
                      </p>
                      <div className="grid sm:grid-cols-2 gap-2">
                        {stemCoursesList.map((sc) => {
                          const checked = calcStemIds.includes(sc.id);
                          return (
                            <label
                              key={sc.id}
                              className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-blue-900/40 border-blue-500 text-white'
                                  : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setCalcStemIds((prev) => Array.from(new Set([...prev, sc.id])));
                                  } else {
                                    setCalcStemIds((prev) => {
                                      const next = prev.filter((id) => id !== sc.id);
                                      return next.length > 0 ? next : [sc.id];
                                    });
                                  }
                                }}
                                className="mt-0.5 rounded accent-amber-400"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="font-bold block leading-snug">{sc.title}</span>
                                <span className="font-mono-num text-amber-300">
                                  {formatVnd(sc.monthlyPrice)} {sc.unitLabel || '/ tháng'}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {calcMode === 'CAP_3' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-2">
                        Số môn đăng ký: <span className="font-mono-num text-white">{calcSubjectsCount} môn</span>
                      </label>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        value={calcSubjectsCount}
                        onChange={(e) => setCalcSubjectsCount(Number(e.target.value))}
                        className="w-full accent-blue-500"
                      />
                    </div>
                  )}

                  {calcMode !== 'CAP_3' && calcMode !== 'STEM' && (
                    <div className="grid sm:grid-cols-2 gap-3 pt-1">
                      <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={calcBoarding}
                          onChange={(e) => setCalcBoarding(e.target.checked)}
                          className="rounded accent-blue-500"
                        />
                        <span>Bán trú cơm nước (+{formatVnd(livePricingRules.boardingFee)})</span>
                      </label>
                      <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={calcShuttle}
                          onChange={(e) => setCalcShuttle(e.target.checked)}
                          className="rounded accent-blue-500"
                        />
                        <span>Đưa rước học sinh (+{formatVnd(livePricingRules.shuttleFee)})</span>
                      </label>
                    </div>
                  )}

                  <div className="space-y-2.5 pt-1">
                    <label className="flex items-center gap-2.5 text-sm text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={calcAnnual}
                        onChange={(e) => setCalcAnnual(e.target.checked)}
                        className="rounded accent-amber-400"
                      />
                      <span>
                        Đóng trước nguyên năm 12 tháng (Ưu đãi -{livePricingRules.annualDiscountPct}% trên học phí chính)
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                      <span>Gia đình gửi nhiều con (cộng dồn % trên học phí chính):</span>
                      <div className="inline-flex items-center gap-1">
                        {[
                          0,
                          livePricingRules.sibling2Pct,
                          livePricingRules.sibling3Pct,
                          livePricingRules.sibling4Pct,
                        ].map((pct, idx) => (
                          <button
                            key={`${pct}-${idx}`}
                            type="button"
                            onClick={() => setCalcSiblingPct(pct)}
                            className={`px-2 py-1 rounded font-mono-num font-semibold cursor-pointer ${
                              calcSiblingPct === pct
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {idx === 0 ? '1 con' : `-${pct}%`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-800 space-y-1.5 text-sm">
                    <div className="flex justify-between text-slate-300">
                      <span>Học phí chính khóa ({estimatedFee.monthsCount} tháng)</span>
                      <span className="font-mono-num">{formatVnd(estimatedFee.baseAmount)}</span>
                    </div>
                    {estimatedFee.boardingAmount > 0 && (
                      <div className="flex justify-between text-slate-300">
                        <span>Bán trú cơm nước (không giảm %)</span>
                        <span className="font-mono-num">{formatVnd(estimatedFee.boardingAmount)}</span>
                      </div>
                    )}
                    {estimatedFee.shuttleAmount > 0 && (
                      <div className="flex justify-between text-slate-300">
                        <span>Đưa rước tận nơi (không giảm %)</span>
                        <span className="font-mono-num">{formatVnd(estimatedFee.shuttleAmount)}</span>
                      </div>
                    )}
                    {estimatedFee.siblingDiscountAmount > 0 && (
                      <div className="flex justify-between text-emerald-400">
                        <span>Ưu đãi nhiều con (-{estimatedFee.siblingDiscountPercent}% học phí chính)</span>
                        <span className="font-mono-num">-{formatVnd(estimatedFee.siblingDiscountAmount)}</span>
                      </div>
                    )}
                    {estimatedFee.annualDiscountAmount > 0 && (
                      <div className="flex justify-between text-emerald-400">
                        <span>Ưu đãi đóng 12 tháng (-{estimatedFee.annualDiscountPercent}% học phí chính)</span>
                        <span className="font-mono-num">-{formatVnd(estimatedFee.annualDiscountAmount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-baseline pt-2 border-t border-slate-800">
                      <span className="font-semibold text-white">
                        {calcAnnual ? 'Quy đổi trung bình / tháng' : 'Học phí thực đóng / tháng'}
                      </span>
                      <span className="font-mono-num text-xl font-bold text-white">
                        {formatVnd(estimatedFee.monthlyEquivalent)}
                      </span>
                    </div>
                    {calcAnnual && (
                      <div className="flex justify-between items-baseline text-xs text-amber-300">
                        <span>Tổng đóng nguyên năm 12 tháng (tiết kiệm {formatVnd(estimatedFee.discountAmount)})</span>
                        <span className="font-mono-num font-bold text-sm">
                          {formatVnd(estimatedFee.totalAmount)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Quick Secondary Actions: Copy to Zalo + Open Zalo */}
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowTrialLeadForm((prev) => !prev)}
                      className="flex-1 py-2.5 px-4 bg-white text-slate-950 font-bold text-sm rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                    >
                      {showTrialLeadForm ? 'Đang mở form Đăng ký học thử ↓' : 'Đăng ký giữ chỗ & Học thử ngay'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyEstimateForZalo}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 bg-blue-700 hover:bg-blue-600 text-white text-sm font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      {estimateCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{estimateCopied ? 'Đã chép dự toán' : 'Chép gửi Zalo tư vấn'}</span>
                    </button>
                  </div>

                  {/* 1-Touch 3-Field Trial & Placement Booking Form (Saves straight to CMS Leads) */}
                  {showTrialLeadForm && (
                    <div className="mt-3 pt-4 border-t border-slate-800">
                      {trialLeadSaved ? (
                        <div className="rounded-xl bg-emerald-950/80 border border-emerald-700/80 p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-xs font-extrabold text-emerald-300 uppercase tracking-wide">
                                Đã tiếp nhận đăng ký học thử · Mã {trialLeadSaved.trackingCode}
                              </p>
                              <p className="text-sm font-bold text-white mt-1">
                                Cô Mẫn sẽ liên hệ qua Zalo số {trialLeadSaved.phone} trong giờ làm việc!
                              </p>
                              <p className="text-xs text-emerald-100/90 mt-1">
                                Gói đã chọn: {trialLeadSaved.levelLabel} · {trialLeadSaved.school}
                                {trialLeadSaved.estimatedTotalFee
                                  ? ` · Dự kiến ${formatVnd(trialLeadSaved.estimatedTotalFee)}`
                                  : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(buildLeadZaloConsultText(trialLeadSaved));
                                setTrialLeadZaloCopied(true);
                                setTimeout(() => setTrialLeadZaloCopied(false), 2500);
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                            >
                              {trialLeadZaloCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{trialLeadZaloCopied ? 'Đã chép nội dung gửi Zalo' : 'Chép gửi Zalo Cô Mẫn'}</span>
                            </button>
                            <a
                              href={sanitizeSafeUrl(siteConfig.zaloUrl, false) || `https://zalo.me/${hotlineDigits}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-slate-950 hover:bg-slate-100 text-xs font-bold"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>Mở Zalo {siteConfig.hotlineZalo}</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setTrialLeadSaved(null);
                                setTrialLeadForm({
                                  parentOrStudentName: '',
                                  phone: '',
                                  school: LONG_XUYEN_SCHOOL_OPTIONS[0],
                                  note: '',
                                });
                              }}
                              className="text-xs font-semibold text-emerald-200 hover:underline ml-auto cursor-pointer"
                            >
                              Đăng ký thêm bé khác
                            </button>
                          </div>
                        </div>
                      ) : (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setTrialLeadSubmitting(true);
                            setTrialLeadError('');
                            try {
                              const lvMeta = EDUCATION_LEVELS.find((l) => l.code === calcLevel);
                              const siblingCount =
                                calcSiblingPct === 0
                                  ? 1
                                  : calcSiblingPct <= livePricingRules.sibling2Pct
                                    ? 2
                                    : 3;
                              const pickedStemTitles = stemCoursesList
                                .filter((c) => calcStemIds.includes(c.id))
                                .map((c) => c.title);
                              const res = await submitTrialLead({
                                source: 'ESTIMATOR_30S',
                                parentOrStudentName: trialLeadForm.parentOrStudentName.trim(),
                                phone: trialLeadForm.phone.trim(),
                                school: trialLeadForm.school,
                                level: calcMode === 'STEM' ? 'CAP_2' : calcLevel,
                                levelLabel:
                                  calcMode === 'STEM'
                                    ? `Công nghệ STEM (${pickedStemTitles.join(' + ') || 'Lập trình'})`
                                    : lvMeta
                                      ? `${lvMeta.shortLabel} (${lvMeta.defaultGradesRange})`
                                      : calcLevel,
                                subjectCount:
                                  calcMode === 'CAP_3'
                                    ? calcSubjectsCount
                                    : calcMode === 'STEM'
                                      ? pickedStemTitles.length
                                      : undefined,
                                selectedSubjects:
                                  calcMode === 'STEM' ? pickedStemTitles : undefined,
                                hasBoarding:
                                  calcMode !== 'CAP_3' && calcMode !== 'STEM'
                                    ? calcBoarding
                                    : false,
                                hasShuttle:
                                  calcMode !== 'CAP_3' && calcMode !== 'STEM'
                                    ? calcShuttle
                                    : false,
                                annualPrepaid: calcAnnual,
                                siblingCount,
                                estimatedMonthlyFee: estimatedFee.monthlyEquivalent,
                                estimatedTotalFee: calcAnnual
                                  ? estimatedFee.totalAmount
                                  : estimatedFee.monthlyEquivalent,
                                note: trialLeadForm.note.trim() || undefined,
                              });
                              setTrialLeadSaved(res.lead);
                            } catch (err) {
                              setTrialLeadError(
                                err instanceof Error
                                  ? err.message
                                  : 'Chưa thể gửi đăng ký. Vui lòng kiểm tra lại SĐT 10 số.',
                              );
                            } finally {
                              setTrialLeadSubmitting(false);
                            }
                          }}
                          className="space-y-3"
                        >
                          <p className="text-xs font-bold text-amber-300">
                            Chỉ cần 3 thông tin để giữ chỗ test đầu vào &amp; học thử miễn phí (tự đính kèm cấu hình học phí trên):
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <input
                              type="text"
                              required
                              value={trialLeadForm.parentOrStudentName}
                              onChange={(e) =>
                                setTrialLeadForm((p) => ({
                                  ...p,
                                  parentOrStudentName: e.target.value,
                                }))
                              }
                              placeholder="Họ tên PH / Học sinh *"
                              className="min-h-[42px] px-3 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                            />
                            <input
                              type="tel"
                              required
                              value={trialLeadForm.phone}
                              onChange={(e) =>
                                setTrialLeadForm((p) => ({ ...p, phone: e.target.value }))
                              }
                              placeholder="SĐT / Zalo (10 số) *"
                              className="min-h-[42px] px-3 text-xs font-mono-num bg-slate-950 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                            />
                            <select
                              value={trialLeadForm.school}
                              onChange={(e) =>
                                setTrialLeadForm((p) => ({ ...p, school: e.target.value }))
                              }
                              className="min-h-[42px] px-3 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
                            >
                              {LONG_XUYEN_SCHOOL_OPTIONS.map((sc) => (
                                <option key={sc} value={sc}>
                                  {sc}
                                </option>
                              ))}
                            </select>
                          </div>
                          {trialLeadError && (
                            <p className="text-xs font-medium text-rose-400">{trialLeadError}</p>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="submit"
                              disabled={trialLeadSubmitting}
                              className="px-5 min-h-[42px] bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-extrabold text-xs rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              {trialLeadSubmitting
                                ? 'Đang gửi đăng ký...'
                                : 'Gửi đăng ký học thử & Nhận lịch test'}
                            </button>
                            <a
                              href={sanitizeSafeUrl(siteConfig.zaloUrl, false) || `https://zalo.me/${hotlineDigits}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-semibold text-blue-300 hover:underline inline-flex items-center gap-1"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>Gọi / Zalo Cô Mẫn: {siteConfig.hotlineZalo}</span>
                            </a>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {siteConfig.enableAiAdvisor && (
                <div className="lg:col-span-5 flex flex-col justify-between bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-blue-300 text-xs font-semibold">
                      <Sparkles className="w-4 h-4" />
                      <span>Cố vấn Tư vấn &amp; Tra cứu Tự động 24/7</span>
                    </div>
                    <h3 className="text-xl font-bold">Hỏi nhanh lịch học, bán trú hoặc bù Thể dục</h3>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {[
                      'Học phí các khóa Công nghệ STEM Lập trình & Robotics bao nhiêu?',
                      isPrimaryLevelPublished
                        ? 'Tiểu học theo Thông tư 29 Nhân Trí dạy những kỹ năng gì?'
                        : 'Lộ trình luyện thi vào Lớp 10 chuyên & công lập tại Nhân Trí thế nào?',
                      'Gói lớp 7 trọn gói có bán trú cơm nước bao nhiêu?',
                      'Con bị trùng tiết Thể dục sáng thứ 4 thì học bù thế nào?',
                    ].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => handleAskAdvisor(q)}
                        className="text-left text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 min-h-[150px] bg-slate-950/70 border border-slate-800 rounded-lg p-4 text-sm text-slate-200 whitespace-pre-line overflow-y-auto max-h-64">
                    {aiLoading ? (
                      <p className="text-slate-400">Đang tổng hợp câu trả lời từ dữ liệu Trung Tâm Nhân Trí...</p>
                    ) : aiError ? (
                      <p className="text-red-400">{aiError}</p>
                    ) : aiAnswer ? (
                      aiAnswer
                    ) : (
                      <p className="text-slate-400">
                        Chọn câu hỏi mẫu phía trên hoặc nhập thắc mắc của Quý Phụ huynh / Học sinh bên dưới.
                      </p>
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAskAdvisor();
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={aiQuestion}
                      onChange={(e) => setAiQuestion(e.target.value)}
                      placeholder="Nhập câu hỏi tư vấn lịch học, học phí..."
                      className="flex-1 px-3.5 py-2.5 text-sm bg-slate-950 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={aiLoading}
                      className="px-4 py-2.5 bg-blue-700 hover:bg-blue-600 disabled:opacity-50 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Send className="w-4 h-4" />
                      <span>Gửi</span>
                    </button>
                  </form>
                </div>
              )}
            </div>
          </section>

          {/* Step 4: 4-Step Close-Mentoring Process (Soạn bài - Trả bài 1-1 - Tự động bù Thể dục - Báo cáo AI) */}
          <SoanTraBaiShowcase
            seasonTheme={seasonTheme}
            gallery={bootstrap.gallery}
            zaloUrl={contactLinks.zaloUrl}
            onOpenTimetable={() => onChangeFrontendMode('TEACHER_STUDENT')}
            onOpenParentPortal={() => onChangeFrontendMode('PARENT')}
          />

          {/* Step 5: Real Local Results & Interactive Sample Online Report Card Preview */}
          <Suspense
            fallback={
              <div className="p-6 text-center text-xs text-slate-500">Đang tải phân hệ...</div>
            }
          >
            <ResultsAndAiReportPreview
              seasonTheme={seasonTheme}
              onJumpToTrialBooking={() => {
                setShowTrialLeadForm(true);
                document.getElementById('tu-van')?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          </Suspense>

          {/* Step 6: Faculty Directory with Level/Subject Filters & Small-Group Slot Indicators */}
          <FacultyDirectoryShowcase
            teachers={bootstrap.teachers}
            seasonTheme={seasonTheme}
            onSelectTrialWithTeacher={(t) => {
              setTrialLeadForm((prev) => ({
                ...prev,
                note: `Quan tâm lớp của ${t.name} (${t.subjects.join(', ')})`,
              }));
              setShowTrialLeadForm(true);
              document.getElementById('tu-van')?.scrollIntoView({ behavior: 'smooth' });
            }}
          />

          {/* Step 7: Public Preview + Protected Full Access Exam & Lesson Prep Library */}
          <PublicLibraryPreviewSection
            exams={liveExams}
            lessonPreps={liveLessonPreps}
            currentUser={currentUser}
            seasonTheme={seasonTheme}
            onRequireLogin={onOpenRoleModal}
            onStartExam={(exam) => {
              setActiveExam(exam);
              setExamAnswers({});
              setExamResult(null);
              setActiveAssignmentId(null);
              onChangeFrontendMode('TEACHER_STUDENT');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />

          {/* Step 8: 60-Article Ecosystem & Activity Gallery */}
          {fanpageFeedSection}
        </main>
      )}

      {/* Mini Social Network: Góc Lớp Học Nhân Trí — Only visible inside PARENT & TEACHER_STUDENT Portals */}
      {frontendMode !== 'NEW_CUSTOMER' && (
        <section id="goc-lop-hoc" className="bg-slate-50 border-t border-slate-200 py-10">
          <div className="max-w-7xl mx-auto px-6">
            <Suspense
              fallback={
                <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-500">
                  Đang tải Góc Lớp Học Nhân Trí...
                </div>
              }
            >
              <CommunitySocialFeed
                posts={workspace?.communityPosts || bootstrap.communityPosts || []}
                currentUser={currentUser}
                classOptions={Array.from(
                  new Set(
                    (workspace?.timetable || bootstrap.timetable || [])
                      .map((s) => s.centerClass)
                      .filter(Boolean),
                  ),
                )}
                siteConfig={siteConfig}
                onRefresh={async () => {
                  if (onRefreshWorkspace) await onRefreshWorkspace();
                }}
                onRequireLogin={() => onOpenRoleModal()}
              />
            </Suspense>
          </div>
        </section>
      )}

      {teacherDrivePickerOpen && (
        <Suspense fallback={null}>
          <GoogleDrivePickerModal
            open={teacherDrivePickerOpen}
            mode="ALL"
            title="Chọn tài liệu / đề kiểm tra từ Google Drive gửi vào Thư viện Trung tâm"
            onSelectDriveItem={async (item) => {
              setTeacherDrivePickerOpen(false);
              setTeacherDriveSaving(true);
              setTeacherDriveFeedback('');
              try {
                await apiRequest('/api/v1/teacher-resources', {
                  method: 'POST',
                  body: JSON.stringify({
                    title: item.name,
                    subject: 'Chung',
                    category: 'WORKSHEET',
                    description: 'Gửi nhanh từ Google Drive cá nhân trên Cổng Giáo viên.',
                    fileUrl: item.webViewLink || `https://drive.google.com/file/d/${item.id}/view`,
                    driveFileId: item.id,
                    mimeType: item.mimeType,
                    sourceType: 'GOOGLE_DRIVE',
                  }),
                });
                setTeacherDriveFeedback(`Đã gửi tài liệu "${item.name}" từ Google Drive vào Kho thư viện Trung tâm.`);
                if (onRefreshWorkspace) await onRefreshWorkspace();
              } catch (err: unknown) {
                setTeacherDriveFeedback(
                  err instanceof Error ? err.message : 'Không thể gửi tài liệu từ Google Drive.',
                );
              } finally {
                setTeacherDriveSaving(false);
              }
            }}
            onClose={() => setTeacherDrivePickerOpen(false)}
          />
        </Suspense>
      )}

      {/* Unified Clean Footer */}
      <footer className="bg-white border-t border-slate-200 py-8 sm:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-sm text-slate-600">
          <div className="flex items-start gap-3.5 min-w-0">
            <BrandLogo size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <InlineEditable
                  value={siteConfig.centerName}
                  editMode={isEditingActive}
                  onSave={(val) => onQuickSaveConfig({ centerName: val })}
                  className="font-bold text-slate-950 block"
                />
                <span className="text-[11px] font-mono-num font-bold tracking-wider text-blue-900">
                  · SINCE 2023
                </span>
              </div>
              <ul className="mt-2 space-y-1.5">
                {resolveFooterCampusLocations(siteConfig, bootstrap.center.campusDetails).map(
                  (loc) => (
                    <li key={loc.code} className="text-xs leading-relaxed">
                      <a
                        href={loc.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Mở chỉ đường Google Maps tới ${loc.label}`}
                        className="group inline-flex items-start gap-1.5 text-slate-600 hover:text-blue-900 transition-colors"
                      >
                        <MapPin className="w-3.5 h-3.5 text-blue-900 shrink-0 mt-0.5" />
                        <span className="group-hover:underline underline-offset-2">
                          {loc.addressText}
                        </span>
                        <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-blue-900 shrink-0 mt-0.5" />
                      </a>
                    </li>
                  ),
                )}
              </ul>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <span className="font-mono-num font-semibold text-blue-900">{siteConfig.domain}</span>
            {(socialChannels.length > 0
              ? socialChannels.filter((c) => c.active)
              : [
                  {
                    platform: 'FACEBOOK',
                    label: 'Fanpage Facebook',
                    url: fanpageUrl,
                  },
                ]
            ).map((ch) => {
              const safeUrl = sanitizeSafeUrl(ch.url, false);
              if (!safeUrl) return null;
              return (
                <a
                  key={ch.platform}
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-blue-900 hover:underline whitespace-nowrap"
                >
                  <span>{ch.platform === 'FACEBOOK' ? 'Facebook' : ch.platform === 'YOUTUBE' ? 'YouTube' : ch.platform === 'TIKTOK' ? 'TikTok' : 'Zalo OA'}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              );
            })}
            <span>
              Zalo:{' '}
              <InlineEditable
                value={siteConfig.hotlineZalo}
                editMode={isEditingActive}
                onSave={(val) => onQuickSaveConfig({ hotlineZalo: val })}
                className="font-semibold text-slate-900"
              />
            </span>
            <span>
              Email:{' '}
              <InlineEditable
                value={siteConfig.contactEmail}
                editMode={isEditingActive}
                onSave={(val) => onQuickSaveConfig({ contactEmail: val })}
              />
            </span>
            <ShareMenu
              title={siteConfig.centerName}
              text={siteConfig.heroSubtitleCustomer}
              zaloUrl={contactLinks.zaloUrl}
              label="Chia sẻ trang"
              size="sm"
              align="right"
            />
          </div>
        </div>
      </footer>

      {/* Slim Floating 1-Click Visual Inline Editor Bar (SuperAdmin & Admin Only, clears mobile bottom nav) */}
      {canInlineEdit && !activeExam && (
        <div className="fixed bottom-20 md:bottom-4 right-3 md:right-4 z-40 flex items-center gap-2 bg-slate-950/95 text-white border border-slate-700 rounded-xl px-3 py-2 shadow-xl max-w-[calc(100vw-1.5rem)]">
          <div className="text-[11px] pr-2 border-r border-slate-700 hidden sm:block">
            <p className="font-bold text-blue-300">{roleLabel(currentUser!.role, 'vi')}</p>
            <p className="text-slate-400 truncate max-w-[140px]">{currentUser!.name}</p>
          </div>
          <button
            type="button"
            onClick={onToggleEditMode}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              editMode
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-blue-700 hover:bg-blue-600 text-white'
            }`}
          >
            <Pencil className="w-3.5 h-3.5 shrink-0" />
            <span>{editMode ? 'Đang sửa 1-Click' : 'Sửa 1-Click'}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenCms('system')}
            className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
            <span>Quản trị</span>
          </button>
        </div>
      )}

      {/* Branded Print & Download Modal for Frontend Documents (Lazy-loaded on demand) */}
      {frontendPrintDoc && (
        <Suspense fallback={null}>
          <BrandedPrintModal
            open={Boolean(frontendPrintDoc)}
            title={frontendPrintDoc.title || ''}
            fileName={frontendPrintDoc.fileName || 'tai-lieu-nhan-tri.html'}
            htmlContent={frontendPrintDoc.html || ''}
            onClose={() => setFrontendPrintDoc(null)}
          />
        </Suspense>
      )}

      {/* Personalized Frontend ZPD Interactive Manual Modal (Lazy-loaded on demand) */}
      {showZpdManual && (
        <Suspense fallback={null}>
          <ZpdFrontendManualModal
            open={showZpdManual}
            frontendMode={frontendMode}
            userRole={currentUser?.role}
            onClose={() => setShowZpdManual(false)}
            onJumpToAnchor={(anchor, suggestedMode) => {
              if (anchor === '#teacher-portal' && currentUser?.role === 'TEACHER') {
                onOpenCms('teacher-portal');
                return;
              }
              if (suggestedMode && suggestedMode !== frontendMode) {
                onChangeFrontendMode(suggestedMode);
              }
              const cleanId = anchor.replace(/^#/, '');
              setTimeout(() => {
                const el = document.getElementById(cleanId);
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }, 120);
            }}
          />
        </Suspense>
      )}

      {/* Enrollment Bottom Sheet (Mobile) / Centered Dialog (Desktop) */}
      {selectedCourse && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto animate-fade-in"
          onClick={() => setSelectedCourse(null)}
        >
          <div
            className="bg-white border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-2xl max-w-lg w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-safe space-y-5 sm:my-8 shadow-2xl animate-sheet-up sm:animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center -mt-1 pb-1" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-blue-900">{selectedCourse.grades}</p>
                <h3 className="text-lg font-bold text-slate-950 mt-0.5">{selectedCourse.title}</h3>
              </div>
              <button
                type="button"
                aria-label="Đóng cửa sổ đăng ký"
                onClick={() => setSelectedCourse(null)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {enrollResult ? (
              <div className="space-y-4 py-2">
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-900">
                  <p className="font-semibold">Đăng ký thành công</p>
                  <p className="mt-1">{enrollResult.message}</p>
                  <p className="mt-2 font-mono-num font-bold">
                    Tổng học phí kỳ đăng ký: {formatVnd(enrollResult.total)}
                    {enrollForm.annualPrepaid ? ' (Nguyên năm 12 tháng)' : ' / tháng'}
                  </p>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCourse(null)}
                    className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleEnrollSubmit} className="space-y-4">
                {enrollForm.trackingCode && (
                  <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-950 flex items-center justify-between gap-2">
                    <span>
                      Đang liên kết với hồ sơ đăng ký mới{' '}
                      <strong className="font-mono-num">{enrollForm.trackingCode}</strong>
                    </span>
                    <span className="text-[11px] text-blue-800 font-medium">Đã điền sẵn</span>
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Họ tên học sinh *</label>
                    <input
                      required
                      type="text"
                      value={enrollForm.studentName}
                      onChange={(e) => setEnrollForm({ ...enrollForm, studentName: e.target.value })}
                      placeholder="VD: Trần Minh Khang"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Khối lớp *</label>
                    <select
                      value={enrollForm.grade}
                      onChange={(e) => setEnrollForm({ ...enrollForm, grade: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      {getPublishedGradesForLevel(selectedCourse.level, activeLevelVis).map((g) => (
                        <option key={g} value={g}>
                          Lớp {g}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Trường học chính khóa (theo cấp lớp {enrollForm.grade})
                  </label>
                  <SchoolSelectField
                    value={enrollForm.school}
                    grade={enrollForm.grade}
                    schools={workspace?.schools || bootstrap.schools}
                    onChange={(school) => setEnrollForm({ ...enrollForm, school })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Họ tên phụ huynh</label>
                    <input
                      type="text"
                      value={enrollForm.parentName}
                      onChange={(e) => setEnrollForm({ ...enrollForm, parentName: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">SĐT Zalo phụ huynh *</label>
                    <input
                      required
                      type="tel"
                      value={enrollForm.parentPhone}
                      onChange={(e) => setEnrollForm({ ...enrollForm, parentPhone: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                {selectedCourse.boardingAddonPrice && (
                  <div className="flex flex-wrap gap-4 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enrollForm.hasBoarding}
                        onChange={(e) => setEnrollForm({ ...enrollForm, hasBoarding: e.target.checked })}
                      />
                      <span>Bán trú cơm nước (+{formatVnd(selectedCourse.boardingAddonPrice)})</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enrollForm.hasShuttle}
                        onChange={(e) => setEnrollForm({ ...enrollForm, hasShuttle: e.target.checked })}
                      />
                      <span>Đưa rước (+{formatVnd(selectedCourse.shuttleAddonPrice || 0)})</span>
                    </label>
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs text-blue-900 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enrollForm.annualPrepaid}
                    onChange={(e) => setEnrollForm({ ...enrollForm, annualPrepaid: e.target.checked })}
                  />
                  <span>
                    Đóng trước nguyên năm 12 tháng (Ưu đãi -{siteConfig.annualDiscountPercent}% trên học phí chính)
                  </span>
                </label>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">
                      {enrollForm.annualPrepaid
                        ? 'Tổng học phí nguyên năm (12 tháng):'
                        : 'Ước tính học phí / tháng:'}
                    </span>
                    <span className="font-mono-num font-bold text-blue-950">
                      {formatVnd(modalEstimatedFee.totalAmount)}
                    </span>
                  </div>
                  {enrollForm.annualPrepaid && (
                    <p className="text-[11px] text-emerald-700 font-mono-num text-right">
                      Quy đổi {formatVnd(modalEstimatedFee.monthlyEquivalent)}/tháng · Tiết kiệm{' '}
                      {formatVnd(modalEstimatedFee.discountAmount)}
                    </p>
                  )}
                </div>

                {enrollError && <p className="text-xs text-red-700">{enrollError}</p>}

                <button
                  type="submit"
                  disabled={enrollSubmitting}
                  className="w-full min-h-[44px] py-2.5 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-xl cursor-pointer transition"
                >
                  {enrollSubmitting ? 'Đang lưu hồ sơ...' : 'Xác nhận đăng ký'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 3-Second Student Code Quick Class Lookup Modal (Lazy-loaded on demand) */}
      {showQuickLookup && (
        <Suspense fallback={null}>
          <QuickClassLookupModal
            open={showQuickLookup}
            onClose={() => setShowQuickLookup(false)}
            onProceedToLogin={() => {
              setShowQuickLookup(false);
              onChangeFrontendMode('TEACHER_STUDENT');
            }}
          />
        </Suspense>
      )}

      {/* Universal 3-in-1 Smart Intake Modal (OCR WASM / CSV-Excel / Text / R2 Proof) */}
      {currentUser && cameraIntakeOpen && (
        <Suspense
          fallback={
            <div className="p-6 text-center text-xs text-slate-500">Đang tải phân hệ...</div>
          }
        >
          <UniversalCameraIntakeModal
            open={cameraIntakeOpen}
            onClose={() => setCameraIntakeOpen(false)}
            currentUser={currentUser}
            students={workspace?.students || []}
            timetable={liveTimetable}
            initialMode={cameraIntakeMode}
            enableOptionalAiBoost={Boolean(siteConfig.enableOptionalAiBoost)}
            onSynced={onRefreshWorkspace}
          />
        </Suspense>
      )}

      {/* Dynamic Promotional POPUP Banner (session-dismissible, managed in Backend Banner Studio) */}
      <FrontendBannerSlot banners={promoBanners} placement="POPUP" mode={frontendMode} />

      {/* Smartphone Thumb-Zone Bottom Navigation Bar (Compact 60px to keep total sticky chrome <= 15%) */}
      <nav
        aria-label="Điều hướng nhanh trên điện thoại"
        className="md:hidden fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
      >
        <div className="grid grid-cols-4 h-[60px]">
          {MODE_OPTIONS.map((opt) => {
            const isActive = frontendMode === opt.id;
            const shortLabel =
              opt.id === 'NEW_CUSTOMER'
                ? 'Khám phá'
                : opt.id === 'PARENT'
                  ? 'Phụ huynh'
                  : 'Vào lớp';
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onChangeFrontendMode(opt.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  isActive ? 'text-blue-900' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {isActive && (
                  <span aria-hidden="true" className="absolute top-0 inset-x-4 h-0.5 bg-blue-900 rounded-b-full" />
                )}
                <span className={`p-1 rounded-lg ${isActive ? 'bg-blue-50 text-blue-900' : ''}`}>
                  {opt.icon}
                </span>
                <span className="truncate max-w-full px-1">{shortLabel}</span>
              </button>
            );
          })}
          {currentUser ? (
            <button
              type="button"
              onClick={() =>
                onOpenCms(currentUser.role === 'TEACHER' ? 'teacher-portal' : 'overview')
              }
              className="min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-blue-900 cursor-pointer"
            >
              <span className="p-1 rounded-lg bg-blue-900 text-white">
                <LayoutDashboard className="w-4 h-4" />
              </span>
              <span className="truncate max-w-full px-1">
                {currentUser.role === 'TEACHER' ? 'Cổng GV' : 'Quản trị'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowQuickLookup(true)}
              className="min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-amber-800 cursor-pointer"
            >
              <span className="p-1 rounded-lg bg-amber-50 text-amber-700">
                <DoorOpen className="w-4 h-4" />
              </span>
              <span className="truncate max-w-full px-1">Tra Mã HS</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
};
