import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  Copy,
  DoorOpen,
  ExternalLink,
  GraduationCap,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Pencil,
  Phone,
  Send,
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
  UserRole,
  VisionAnalysisMode,
} from '../types';
import {
  apiRequest,
  formatVnd,
  isAdminOrSuper,
  roleLabel,
  type BootstrapPayload,
  type WorkspacePayload,
} from '../lib/api';
import { calculateTuitionBreakdown } from '../lib/tuitionCalculator';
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
import type { StudentLoginResult } from './PortalAuthGates';
import { ShareMenu } from './ShareMenu';
import { FrontendBannerSlot } from './FrontendBannerSlot';
import { isBannerVisibleNow, sanitizeSafeUrl } from '../lib/bannerUrlUtils';
import {
  getSeasonTheme,
  resolveActiveSeason,
  sanitizeHeroSlides,
  sanitizeSeasonalThemeConfig,
  type SeasonKey,
} from '../lib/seasonalThemeEngine';
import { EnrollmentMarqueeBar } from './EnrollmentMarqueeBar';
import { HeroIntroCarousel } from './HeroIntroCarousel';
import { OnboardingStepsInfographic } from './OnboardingStepsInfographic';
import { CoursePackagesShowcase } from './CoursePackagesShowcase';
import { DEFAULT_PRICING_RULES } from '../lib/defaultPricingRules';
import { resolveContactLinks } from '../lib/brandWatermark';
import type { UnifiedSheetContext } from './UnifiedRegistrationSheet';
import { SchoolSelectField } from './SchoolSelectField';

const ClassroomPortalView = lazy(() =>
  import('./portal/ClassroomPortalView').then((m) => ({ default: m.ClassroomPortalView })),
);
const ParentPortalView = lazy(() =>
  import('./portal/ParentPortalView').then((m) => ({ default: m.ParentPortalView })),
);
const FrontendEditorialFeed = lazy(() =>
  import('./FrontendPromoLayer').then((m) => ({ default: m.FrontendEditorialFeed })),
);
const SocialActivityLibrary = lazy(() =>
  import('./SocialActivityLibrary').then((m) => ({ default: m.SocialActivityLibrary })),
);
const SoanTraBaiShowcase = lazy(() =>
  import('./SoanTraBaiShowcase').then((m) => ({ default: m.SoanTraBaiShowcase })),
);
const FacultyDirectoryShowcase = lazy(() =>
  import('./FacultyDirectoryShowcase').then((m) => ({ default: m.FacultyDirectoryShowcase })),
);
const PublicLibraryPreviewSection = lazy(() =>
  import('./PublicLibraryPreviewSection').then((m) => ({
    default: m.PublicLibraryPreviewSection,
  })),
);
const BrandedPrintModal = lazy(() =>
  import('./BrandedPrintModal').then((m) => ({ default: m.BrandedPrintModal })),
);
const QuickClassLookupModal = lazy(() =>
  import('./QuickClassHub').then((m) => ({ default: m.QuickClassLookupModal })),
);
const UniversalCameraIntakeModal = lazy(() =>
  import('./UniversalCameraIntakeModal').then((m) => ({ default: m.UniversalCameraIntakeModal })),
);
const ResultsAndAiReportPreview = lazy(() =>
  import('./ResultsAndAiReportPreview').then((m) => ({ default: m.ResultsAndAiReportPreview })),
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
import { captureReferralFromUrl } from '../lib/referralAttribution';

const UnifiedRegistrationSheet = lazy(() =>
  import('./UnifiedRegistrationSheet').then((m) => ({ default: m.UnifiedRegistrationSheet })),
);
const DiagnosticQuizSheet = lazy(() =>
  import('./DiagnosticQuizSheet').then((m) => ({ default: m.DiagnosticQuizSheet })),
);
const ScheduleMatcherWidget = lazy(() =>
  import('./ScheduleMatcherWidget').then((m) => ({ default: m.ScheduleMatcherWidget })),
);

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

  // Phase 2: Unified 2-Step Registration Bottom Sheet / Modal + 3-Tab Content Hub
  const [unifiedSheetOpen, setUnifiedSheetOpen] = useState(false);
  const [unifiedSheetContext, setUnifiedSheetContext] = useState<UnifiedSheetContext>({
    source: 'HERO_CTA',
  });
  const [guestHubTab, setGuestHubTab] = useState<'ARTICLES' | 'MEDIA' | 'COMMUNITY'>('ARTICLES');
  const [estimateCopied, setEstimateCopied] = useState(false);
  const [initialArticleSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const match = window.location.pathname.match(/^\/bai-viet\/([a-z0-9-]+)\/?$/i);
    return match ? decodeURIComponent(match[1]) : null;
  });

  const [diagnosticQuizOpen, setDiagnosticQuizOpen] = useState(false);

  useEffect(() => {
    captureReferralFromUrl();
    if (typeof window === 'undefined') return;
    if (/^\/khoa-hoc(\/|$)/i.test(window.location.pathname)) {
      const timer = window.setTimeout(() => {
        document.getElementById('khoa-hoc')?.scrollIntoView({ behavior: 'smooth' });
      }, 220);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, []);

  // Shared selected exam when jumping from Public Library into Classroom Portal
  const [activeExam, setActiveExam] = useState<NationalExam | null>(null);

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

  function openUnifiedSheet(ctx: UnifiedSheetContext) {
    setUnifiedSheetContext(ctx);
    setUnifiedSheetOpen(true);
  }

  function openUnifiedSheetFromEstimator(
    source: string,
    extra?: Partial<UnifiedSheetContext>,
  ) {
    const siblingCount =
      calcSiblingPct === 0
        ? 1
        : calcSiblingPct <= livePricingRules.sibling2Pct
          ? 2
          : calcSiblingPct <= livePricingRules.sibling3Pct
            ? 3
            : 4;
    const pickedStem = stemCoursesList.filter((c) => calcStemIds.includes(c.id));
    const activeStem = pickedStem.length > 0 ? pickedStem : stemCoursesList.slice(0, 1);
    const activeVanHoa = visibleCourses.find(
      (c) => c.category !== 'STEM_DOC_BAN' && c.level === calcLevel,
    );
    const courseTitle =
      calcMode === 'STEM'
        ? `Công nghệ STEM (${activeStem.map((c) => c.title).join(' + ') || 'Lập trình'})`
        : activeVanHoa?.title ||
          (calcLevel === 'CAP_1'
            ? 'Gói Tiểu học (Thông tư 29)'
            : calcLevel === 'CAP_3'
              ? `Gói THPT (${calcSubjectsCount} môn)`
              : 'Gói THCS Trọn gói');

    openUnifiedSheet({
      source,
      courseId: calcMode === 'STEM' ? activeStem[0]?.id : activeVanHoa?.id,
      courseTitle,
      level: calcMode === 'STEM' ? 'CAP_2' : calcLevel,
      selectedSubjects:
        calcMode === 'STEM' ? activeStem.map((c) => c.title) : undefined,
      hasBoarding: calcMode !== 'CAP_3' && calcMode !== 'STEM' ? calcBoarding : false,
      hasShuttle: calcMode !== 'CAP_3' && calcMode !== 'STEM' ? calcShuttle : false,
      annualPrepaid: calcAnnual,
      siblingCount,
      estimatedMonthlyFee: estimatedFee.monthlyEquivalent,
      estimatedTotalFee: calcAnnual
        ? estimatedFee.totalAmount
        : estimatedFee.monthlyEquivalent,
      ...extra,
    });
  }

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
    <section id="hoat-dong-nhantri" className="scroll-mt-20 bg-white border-t border-slate-200 py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6 sm:space-y-8">
        <FrontendBannerSlot banners={promoBanners} placement="MID_PAGE" mode={frontendMode} />

        {/* Phase 2 CRO: Compact 3-Tab Content & Community Hub to cut vertical scroll by ~45% */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wide text-blue-900">
              Hệ sinh thái Nội dung &amp; Hoạt động Trung tâm
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 mt-0.5">
              Cẩm nang Phụ huynh · Video Hoạt động · Góc Lớp Học
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Chuyển đổi mục nội dung trung tâm"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl self-start sm:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={guestHubTab === 'ARTICLES'}
              onClick={() => setGuestHubTab('ARTICLES')}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                guestHubTab === 'ARTICLES'
                  ? 'bg-white text-blue-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Bản tin &amp; Kinh nghiệm ({editorialArticlesTotal})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={guestHubTab === 'MEDIA'}
              onClick={() => setGuestHubTab('MEDIA')}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                guestHubTab === 'MEDIA'
                  ? 'bg-white text-blue-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Video &amp; Hoạt động
            </button>
            {frontendMode === 'NEW_CUSTOMER' && (
              <button
                type="button"
                role="tab"
                aria-selected={guestHubTab === 'COMMUNITY'}
                onClick={() => setGuestHubTab('COMMUNITY')}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  guestHubTab === 'COMMUNITY'
                    ? 'bg-white text-blue-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Góc Lớp Học
              </button>
            )}
          </div>
        </div>

        {guestHubTab === 'ARTICLES' && (
          <Suspense
            fallback={
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-xs text-slate-500">
                Đang tải Cẩm nang &amp; Bản tin Trung Tâm Nhân Trí...
              </div>
            }
          >
            <FrontendEditorialFeed
              articles={editorialArticles}
              totalArticlesCount={editorialArticlesTotal}
              dynamicTokens={liveDynamicTokens}
              initialArticleSlug={initialArticleSlug}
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
                  document.getElementById('doi-ngu-gv')?.scrollIntoView({ behavior: 'smooth' });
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
                    ['software_coding', 'arduino_robotics', 'video_creator', 'advanced_it'].includes(
                      courseId,
                    ))
                ) {
                  const matchedStem = stemCoursesList.find(
                    (c) => c.id === courseId || c.courseKey === courseId,
                  );
                  setCalcMode('STEM');
                  setCalcStemIds([matchedStem?.id || courseId]);
                  openUnifiedSheet({
                    source: 'ARTICLE_CTA',
                    courseId: matchedStem?.id || courseId,
                    courseTitle: matchedStem?.title || 'Khóa Công nghệ STEM Độc bản',
                    level: 'CAP_2',
                    estimatedMonthlyFee: matchedStem?.monthlyPrice || 0,
                    estimatedTotalFee: matchedStem?.monthlyPrice || 0,
                  });
                  return;
                }
                let targetLevel: EducationLevel = calcLevel;
                if (courseId === 'cap1' || courseId === 'primary_skills') {
                  targetLevel = 'CAP_1';
                  setCalcLevel('CAP_1');
                  setCalcMode('CAP_1');
                } else if (courseId === 'cap2' || courseId === 'thcs_full') {
                  targetLevel = 'CAP_2';
                  setCalcLevel('CAP_2');
                  setCalcMode('CAP_2');
                } else if (courseId === 'cap3' || courseId === 'thpt_subject') {
                  targetLevel = 'CAP_3';
                  setCalcLevel('CAP_3');
                  setCalcMode('CAP_3');
                }
                const matchedCourse = visibleCourses.find(
                  (c) => c.category !== 'STEM_DOC_BAN' && c.level === targetLevel,
                );
                openUnifiedSheet({
                  source: 'ARTICLE_CTA',
                  courseId: matchedCourse?.id || courseId,
                  courseTitle: matchedCourse?.title,
                  level: targetLevel,
                  estimatedMonthlyFee: matchedCourse?.monthlyPrice || estimatedFee.monthlyEquivalent,
                  estimatedTotalFee: matchedCourse?.monthlyPrice || estimatedFee.monthlyEquivalent,
                });
              }}
            />
          </Suspense>
        )}

        {guestHubTab === 'MEDIA' && (
          <Suspense
            fallback={
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-xs text-slate-500">
                Đang tải Video &amp; Hoạt động Trung tâm...
              </div>
            }
          >
            <SocialActivityLibrary channels={socialChannels} posts={socialPosts} />
          </Suspense>
        )}

        {guestHubTab === 'COMMUNITY' && frontendMode === 'NEW_CUSTOMER' && (
          <Suspense
            fallback={
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-xs text-slate-500">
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
        )}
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
      {/* MODE 1: GIÁO VIÊN & HỌC SINH (LAZY-LOADED)                            */}
      {/* ===================================================================== */}
      {frontendMode === 'TEACHER_STUDENT' && (
        <Suspense
          fallback={
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 text-center text-sm text-slate-500">
              Đang mở Cổng Vào Lớp Giáo viên &amp; Học sinh...
            </div>
          }
        >
          <ClassroomPortalView
            bootstrap={bootstrap}
            workspace={workspace}
            siteConfig={siteConfig}
            authPolicy={authPolicy}
            currentUser={currentUser}
            lang={lang}
            isEditingActive={isEditingActive}
            authBusy={authBusy}
            seasonTheme={seasonTheme}
            activeSeason={activeSeason}
            seasonalConfig={seasonalConfig}
            onPreviewSeason={(s) => setPreviewSeason(s)}
            zaloUrl={contactLinks.zaloUrl}
            liveTimetable={liveTimetable}
            liveExams={liveExams}
            liveLessonPreps={liveLessonPreps}
            editorialArticlesTotal={editorialArticlesTotal}
            isPrimaryLevelPublished={isPrimaryLevelPublished}
            activeExam={activeExam}
            onChangeActiveExam={setActiveExam}
            teacherDriveFeedback={teacherDriveFeedback}
            teacherDriveSaving={teacherDriveSaving}
            onOpenTeacherDrivePicker={() => {
              setTeacherDriveFeedback('');
              setTeacherDrivePickerOpen(true);
            }}
            onOpenCameraIntake={(mode) => {
              setCameraIntakeMode(mode);
              setCameraIntakeOpen(true);
            }}
            onOpenQuickLookup={() => setShowQuickLookup(true)}
            onOpenPrintDoc={setFrontendPrintDoc}
            onQuickSaveConfig={onQuickSaveConfig}
            onRefreshWorkspace={onRefreshWorkspace}
            onStudentLogin={onStudentLogin}
            onSignInGmail={onSignInGmail}
            onQuickPreviewRole={onQuickPreviewRole}
            onLogout={onLogout}
            onOpenCms={onOpenCms}
            onOpenNotificationPrefs={onOpenNotificationPrefs}
            onJumpToAttendance={onJumpToAttendance}
            fanpageFeedSection={fanpageFeedSection}
          />
        </Suspense>
      )}

      {/* ===================================================================== */}
      {/* MODE 2: PHỤ HUYNH (LAZY-LOADED)                                       */}
      {/* ===================================================================== */}
      {frontendMode === 'PARENT' && (
        <Suspense
          fallback={
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 text-center text-sm text-slate-500">
              Đang mở Cổng Phụ huynh &amp; Học bạ Online...
            </div>
          }
        >
          <ParentPortalView
            bootstrap={bootstrap}
            workspace={workspace}
            siteConfig={siteConfig}
            authPolicy={authPolicy}
            currentUser={currentUser}
            lang={lang}
            isEditingActive={isEditingActive}
            authBusy={authBusy}
            seasonTheme={seasonTheme}
            activeSeason={activeSeason}
            seasonalConfig={seasonalConfig}
            onPreviewSeason={(s) => setPreviewSeason(s)}
            zaloUrl={contactLinks.zaloUrl}
            liveTimetable={liveTimetable}
            liveExams={liveExams}
            onQuickSaveConfig={onQuickSaveConfig}
            onLinkStudent={onLinkStudent}
            onRefreshWorkspace={onRefreshWorkspace}
            onParentPhoneLogin={onParentPhoneLogin}
            onSignInGmail={onSignInGmail}
            onQuickPreviewRole={onQuickPreviewRole}
            onLogout={onLogout}
            onOpenRoleModal={onOpenRoleModal}
            onOpenCms={onOpenCms}
            onOpenNotificationPrefs={onOpenNotificationPrefs}
            onOpenCameraIntake={(mode) => {
              setCameraIntakeMode(mode);
              setCameraIntakeOpen(true);
            }}
            onOpenPrintDoc={setFrontendPrintDoc}
            fanpageFeedSection={fanpageFeedSection}
          />
        </Suspense>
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
                if (target === 'TRIAL_REGISTER' || target === 'ZALO') {
                  openUnifiedSheetFromEstimator(target === 'ZALO' ? 'HERO_ZALO' : 'HERO_CTA');
                } else if (target === 'ESTIMATOR') {
                  document.getElementById('du-toan-30s')?.scrollIntoView({ behavior: 'smooth' });
                } else if (target === 'COURSES') {
                  document.getElementById('khoa-hoc')?.scrollIntoView({ behavior: 'smooth' });
                } else if (target === 'PARENT_PORTAL') {
                  onChangeFrontendMode('PARENT');
                } else if (target === 'TIMETABLE') {
                  onChangeFrontendMode('TEACHER_STUDENT');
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
                  openUnifiedSheet({
                    source: 'COURSE_CARD',
                    courseId: course.id,
                    courseTitle: course.title,
                    level: course.level,
                    selectedSubjects: course.subjects?.slice(0, 4),
                    hasBoarding: course.category !== 'STEM_DOC_BAN' && course.level === 'CAP_2' ? calcBoarding : false,
                    hasShuttle: course.category !== 'STEM_DOC_BAN' && course.level === 'CAP_2' ? calcShuttle : false,
                    annualPrepaid: false,
                    estimatedMonthlyFee: course.monthlyPrice,
                    estimatedTotalFee: course.monthlyPrice,
                  });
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
                openUnifiedSheetFromEstimator('ONBOARDING_3_STEPS');
              }}
            />
          </section>

          {/* Step 3: 30s Tuition Estimator + Unified 2-Step Trial & Placement Booking Funnel + 24/7 Advisor */}
          <section id="tu-van" className="bg-slate-950 text-white py-16">
            <div id="du-toan-30s" className="scroll-mt-20" />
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

                  {/* Unified 2-Step Conversion CTA: Attaches live 30s Estimator config straight to D1 Sheet */}
                  <div className="flex flex-wrap gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => openUnifiedSheetFromEstimator('ESTIMATOR_30S')}
                      className="flex-1 min-h-[46px] py-2.5 px-5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm rounded-xl cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <span>Đăng ký giữ chỗ &amp; Học thử ngay</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyEstimateForZalo}
                      className="min-h-[46px] inline-flex items-center justify-center gap-1.5 py-2.5 px-4 bg-blue-700 hover:bg-blue-600 text-white text-sm font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      {estimateCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{estimateCopied ? 'Đã chép dự toán' : 'Chép gửi Zalo tư vấn'}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Chỉ cần 3 thông tin (Họ tên, SĐT/Zalo, Khối lớp) trong 15 giây — tự động đính kèm cấu hình học phí trên và nhận mã giữ chỗ <strong className="text-slate-200 font-mono-num">DK-XXXXXX</strong>.
                  </p>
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
            {/* Phase 3C: Interactive Growth Tools (5-Min Diagnostic Quiz CTA + PE-Conflict Schedule Matcher) */}
            <div className="space-y-6 pt-2">
              <div className="bg-slate-950 text-white rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-slate-800">
                <div className="space-y-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    Chẩn đoán học lực GDPT 2018 · Miễn phí 100% · Chấm tức thì
                  </p>
                  <h3 className="text-lg sm:text-xl font-extrabold tracking-tight">
                    Khám lỗ hổng kiến thức 5 phút (Toán · Văn · Anh · KHTN Lớp 6–12)
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                    Làm nhanh 5 câu trọng tâm để biết ngay em đang hổng mảng <strong>Nền tảng</strong>, <strong>Vận dụng</strong> hay <strong>Trình bày</strong> và nhận lộ trình bù nền riêng tại Nhân Trí.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDiagnosticQuizOpen(true)}
                  className="min-h-[46px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Khám lỗ hổng ngay (5 phút)</span>
                </button>
              </div>

              <Suspense
                fallback={
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                    Đang tải công cụ Xếp lịch chống trùng tiết Thể dục...
                  </div>
                }
              >
                <ScheduleMatcherWidget
                  onReserveSchedule={(plan) => {
                    openUnifiedSheet({
                      source: 'SCHEDULE_MATCHER',
                      level: calcMode === 'STEM' ? 'CAP_2' : calcLevel,
                      campus: plan.campus,
                      school: plan.schoolName,
                      peConflictNote: plan.peConflictNote,
                      note: plan.summaryText,
                    });
                  }}
                />
              </Suspense>
            </div>
            </div>
          </section>

          {/* Step 4: 4-Step Close-Mentoring Process (Lazy-loaded below the fold) */}
          <Suspense
            fallback={
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 text-center text-xs text-slate-500">
                Đang tải Quy trình Soạn bài &amp; Trả bài 1-1...
              </div>
            }
          >
            <SoanTraBaiShowcase
              seasonTheme={seasonTheme}
              gallery={bootstrap.gallery}
              zaloUrl={contactLinks.zaloUrl}
              onOpenTimetable={() => onChangeFrontendMode('TEACHER_STUDENT')}
              onOpenParentPortal={() => onChangeFrontendMode('PARENT')}
            />
          </Suspense>

          {/* Step 5: Real Local Results & Interactive Sample Online Report Card Preview */}
          <Suspense
            fallback={
              <div className="p-6 text-center text-xs text-slate-500">Đang tải phân hệ...</div>
            }
          >
            <ResultsAndAiReportPreview
              seasonTheme={seasonTheme}
              onJumpToTrialBooking={() => {
                openUnifiedSheetFromEstimator('RESULTS_PREVIEW_CTA');
              }}
            />
          </Suspense>

          {/* Step 6: Faculty Directory (Lazy-loaded below the fold) */}
          <Suspense
            fallback={
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 text-center text-xs text-slate-500">
                Đang tải Đội ngũ Giáo viên Nhân Trí...
              </div>
            }
          >
            <FacultyDirectoryShowcase
              teachers={bootstrap.teachers}
              seasonTheme={seasonTheme}
              onSelectTrialWithTeacher={(t) => {
                openUnifiedSheet({
                  source: 'FACULTY_CARD',
                  level: calcMode === 'STEM' ? 'CAP_2' : calcLevel,
                  note: `Quan tâm lớp của ${t.name} (${t.subjects.join(', ')})`,
                });
              }}
            />
          </Suspense>

          {/* Step 7: Public Preview + Protected Full Access Exam & Lesson Prep Library (Lazy-loaded) */}
          <Suspense
            fallback={
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 text-center text-xs text-slate-500">
                Đang tải Thư viện Đề thi &amp; Bài soạn...
              </div>
            }
          >
            <PublicLibraryPreviewSection
              exams={liveExams}
              lessonPreps={liveLessonPreps}
              currentUser={currentUser}
              seasonTheme={seasonTheme}
              onRequireLogin={onOpenRoleModal}
              onStartExam={(exam) => {
                setActiveExam(exam);
                onChangeFrontendMode('TEACHER_STUDENT');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenTrialForItem={(item) => {
                openUnifiedSheet({
                  source: 'LIBRARY_EXAM_GATE',
                  grade: item.grade,
                  level: item.grade <= 5 ? 'CAP_1' : item.grade <= 9 ? 'CAP_2' : 'CAP_3',
                  school: item.schoolTag && item.schoolTag !== 'Chung' ? item.schoolTag : undefined,
                  selectedSubjects: [item.subject],
                  note: `Nhận lịch học thử sau khi tải tài liệu: ${item.title}`,
                });
              }}
            />
          </Suspense>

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

      {/* Phase 2: Unified 2-Step Mobile Bottom Sheet / Desktop Modal */}
      {unifiedSheetOpen && (
        <Suspense fallback={null}>
          <UnifiedRegistrationSheet
            open={unifiedSheetOpen}
            onClose={() => setUnifiedSheetOpen(false)}
            context={unifiedSheetContext}
            activeLevelVis={activeLevelVis}
            schools={workspace?.schools || bootstrap.schools}
            siteConfig={siteConfig}
          />
        </Suspense>
      )}

      {/* Phase 3C: 5-Minute Zero-LLM Diagnostic Quiz Sheet */}
      {diagnosticQuizOpen && (
        <Suspense fallback={null}>
          <DiagnosticQuizSheet
            open={diagnosticQuizOpen}
            onClose={() => setDiagnosticQuizOpen(false)}
            defaultGrade={calcLevel === 'CAP_3' ? 10 : 8}
            onClaimRoadmap={(res) => {
              openUnifiedSheet({
                source: 'DIAGNOSTIC_QUIZ',
                grade: res.grade,
                level: res.grade <= 5 ? 'CAP_1' : res.grade <= 9 ? 'CAP_2' : 'CAP_3',
                selectedSubjects: [res.subjectLabel],
                diagnosticSummary: res.summaryText,
                note: `${res.summaryText} · Đề xuất: ${res.recommendedPackage}`,
              });
            }}
          />
        </Suspense>
      )}

      {/* Dynamic Promotional POPUP Banner (session-dismissible, managed in Backend Banner Studio) */}
      <FrontendBannerSlot banners={promoBanners} placement="POPUP" mode={frontendMode} />

      {/* Smartphone Thumb-Zone Bottom Navigation Bar (Guest CRO Sticky Bar vs Portal Switcher) */}
      <nav
        aria-label="Điều hướng nhanh trên điện thoại"
        className="md:hidden fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe shadow-[0_-4px_16px_rgba(15,23,42,0.08)]"
      >
        {frontendMode === 'NEW_CUSTOMER' && !currentUser ? (
          <div className="flex items-center gap-2 px-3 py-2 h-[64px]">
            <button
              type="button"
              onClick={() => {
                document.getElementById('du-toan-30s')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="flex-1 min-h-[44px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Calculator className="w-4 h-4 text-blue-900 shrink-0" />
              <span>Tính học phí</span>
            </button>
            <button
              type="button"
              onClick={() => openUnifiedSheetFromEstimator('MOBILE_STICKY_CTA')}
              className="flex-[1.25] min-h-[44px] px-3 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Đăng ký học thử</span>
            </button>
            <button
              type="button"
              onClick={() => setShowQuickLookup(true)}
              aria-label="Vào lớp hoặc tra điểm học sinh"
              className="min-h-[44px] px-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold inline-flex flex-col items-center justify-center leading-tight shrink-0 cursor-pointer"
            >
              <DoorOpen className="w-3.5 h-3.5 text-amber-700" />
              <span>Vào lớp</span>
            </button>
          </div>
        ) : (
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
        )}
      </nav>
    </div>
  );
};
