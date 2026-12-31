import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  DoorOpen,
  LogIn,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AuthPolicy,
  AuthUser,
  CoursePackage,
  EducationLevelVisibilityConfig,
  FrontendMode,
  Language,
  ProspectRegistrationMeta,
  SiteConfig,
  Student,
  UserRole,
} from './types';
import {
  getLoadedFirebaseUser,
  hasFirebaseAuthHint,
  setFirebaseAuthHint,
  signInWithGmailPopup,
  signOutGmail,
  subscribeFirebaseAuthState,
} from './lib/firebase';
import { BRAND_LOGO_URL, BrandLogo } from './components/BrandLogo';
import type { SharedTimetableSnapshot } from './lib/timetableExportShare';
import type { WorkspaceIndexes } from './lib/workspaceIntegrity';
import {
  DEFAULT_SITE_CONFIG,
  sanitizeSiteConfig,
  saveCoursePackage,
  saveSiteConfigPatch,
} from './lib/siteConfigStore';
import { DEFAULT_AUTH_POLICY } from './lib/identityPolicy';
import {
  apiRequest,
  canManageFinance,
  getLatestStateVersion,
  isAdminOrSuper,
  isSuperAdminRole,
  isTimetableManager,
  logoutSession,
  readCachedBootstrapFallback,
  readInitialBootstrapFromWindow,
  registerSilentSessionRefresher,
  roleLabel,
  setAuthToken,
  subscribeSessionExpired,
  type BootstrapPayload,
  type WorkspacePayload,
} from './lib/api';
import {
  startRealtimeConnection,
  stopRealtimeConnection,
  subscribeRealtimeEvents,
} from './lib/realtimeClient';
import {
  DEFAULT_LEVEL_VISIBILITY,
  formatLevelVisibilitySummary,
  sanitizeLevelVisibility,
} from './lib/gradeLevelConfig';
import { FrontendPortal } from './components/FrontendPortal';
import { OfflineIndicator } from './components/PWAInstallPrompt';
import type { StudentLoginResult } from './components/PortalAuthGates';
import {
  ContextualReloginModal,
  SessionExpiredBanner,
} from './components/ContextualReloginBanner';
import type {
  CrossNavIntent,
  QuickDrawerTarget,
} from './components/EntityQuickDrawer';
import type { CmsTab, QuickEntryAction } from './components/CmsNavigationShell';
import { computeQuickClassSnapshot, formatCountdownSeconds } from './lib/quickClassEngine';
import {
  CmsModuleSkeleton,
  CmsShellSkeleton,
  PortalBootstrapSkeleton,
  ResponsiveSheet,
  ToastStack,
  useToastQueue,
  type ToastOptions,
} from './components/ResponsiveUiKit';
import { useSmartWorkspaceSync } from './hooks/useSmartWorkspaceSync';
import { captureReferralFromUrl } from './lib/referralAttribution';
import { resetHomeSeoMeta, updatePageSeoMeta } from './lib/seoMetaManager';

const PublicStudentPortfolioView = lazy(() =>
  import('./components/PublicStudentPortfolioView').then((m) => ({
    default: m.PublicStudentPortfolioView,
  })),
);

const CmsAuthGuardView = lazy(() =>
  import('./components/CmsAuthGuardView').then((m) => ({
    default: m.CmsAuthGuardView,
  })),
);
const ProspectRegistrationPanel = lazy(() =>
  import('./components/ProspectRegistrationPanel').then((m) => ({
    default: m.ProspectRegistrationPanel,
  })),
);
const LevelVisibilityControl = lazy(() =>
  import('./components/LevelVisibilityControl').then((m) => ({
    default: m.LevelVisibilityControl,
  })),
);

function formatRoomDisplay(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return 'Phòng linh hoạt';
  const stripped = trimmed
    .replace(/^(?:phòng|phong|p\.?)\s+/gi, '')
    .replace(/^(?:phòng|phong|p\.?)\s+/gi, '')
    .trim();
  return stripped ? `Phòng ${stripped}` : 'Phòng linh hoạt';
}

const CmsNavigationShell = lazy(() =>
  import('./components/CmsNavigationShell').then((m) => ({
    default: m.CmsNavigationShell,
  })),
);

const NotificationPrefsModal = lazy(() =>
  import('./components/NotificationPrefsModal').then((m) => ({
    default: m.NotificationPrefsModal,
  })),
);
const EntityQuickDrawer = lazy(() =>
  import('./components/EntityQuickDrawer').then((m) => ({
    default: m.EntityQuickDrawer,
  })),
);
const DynamicQrLandingView = lazy(() =>
  import('./components/StudentQrHub').then((m) => ({
    default: m.DynamicQrLandingView,
  })),
);
const StudentQrCardModal = lazy(() =>
  import('./components/StudentQrHub').then((m) => ({
    default: m.StudentQrCardModal,
  })),
);
const ZpdBackendManualDrawer = lazy(() =>
  import('./components/ZpdBackendManualDrawer').then((m) => ({
    default: m.ZpdBackendManualDrawer,
  })),
);
const StandaloneExamStudioPage = lazy(() =>
  import('./examStudio/components/StandaloneExamStudioPage').then((m) => ({
    default: m.StandaloneExamStudioPage,
  })),
);
const PublicWeeklyDigestView = lazy(() =>
  import('./components/PublicWeeklyDigestView').then((m) => ({
    default: m.PublicWeeklyDigestView,
  })),
);

function isExamStudioHash(hash: string): boolean {
  const clean = (hash || '').trim().toLowerCase();
  return (
    clean === '#exam-studio' ||
    clean.startsWith('#exam-studio?') ||
    clean === '#soan-de' ||
    clean.startsWith('#soan-de?')
  );
}

const CmsOverview = lazy(() =>
  import('./components/CmsOverview').then((m) => ({ default: m.CmsOverview })),
);
const TimetableModule = lazy(() =>
  import('./components/TimetableModule').then((m) => ({ default: m.TimetableModule })),
);
const TeachersDirectoryModule = lazy(() =>
  import('./components/TeachersDirectoryModule').then((m) => ({
    default: m.TeachersDirectoryModule,
  })),
);
const StudentsAttendanceModule = lazy(() =>
  import('./components/StudentsAttendanceModule').then((m) => ({
    default: m.StudentsAttendanceModule,
  })),
);
const ScoresAiModule = lazy(() =>
  import('./components/ScoresAiModule').then((m) => ({ default: m.ScoresAiModule })),
);
const ExamLibraryModule = lazy(() =>
  import('./components/ExamLibraryModule').then((m) => ({ default: m.ExamLibraryModule })),
);
const TuitionModule = lazy(() =>
  import('./components/TuitionSupportModule').then((m) => ({ default: m.TuitionModule })),
);
const SupportSystemModule = lazy(() =>
  import('./components/TuitionSupportModule').then((m) => ({ default: m.SupportSystemModule })),
);
const SystemConfigCms = lazy(() =>
  import('./components/SystemConfigCms').then((m) => ({ default: m.SystemConfigCms })),
);
const SocialNotificationCms = lazy(() =>
  import('./components/SocialNotificationCms').then((m) => ({
    default: m.SocialNotificationCms,
  })),
);
const TeacherSelfServiceHub = lazy(() =>
  import('./components/TeacherSelfServiceHub').then((m) => ({
    default: m.TeacherSelfServiceHub,
  })),
);
const OperationsHubModule = lazy(() =>
  import('./components/OperationsHubModule').then((m) => ({
    default: m.OperationsHubModule,
  })),
);
const PublicProgressReportView = lazy(() =>
  import('./components/PublicReportAndReceiptView').then((m) => ({
    default: m.PublicProgressReportView,
  })),
);
const PublicReceiptVerifyView = lazy(() =>
  import('./components/PublicReportAndReceiptView').then((m) => ({
    default: m.PublicReceiptVerifyView,
  })),
);
const SharedTimetablePublicView = lazy(() =>
  import('./components/SharedTimetablePublicView').then((m) => ({
    default: m.SharedTimetablePublicView,
  })),
);
const LeadsManagementModule = lazy(() =>
  import('./components/LeadsManagementModule').then((m) => ({
    default: m.LeadsManagementModule,
  })),
);

function parseCmsTabParam(raw: string | null): CmsTab {
  if (!raw) return 'overview';
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'academics') return 'timetable';
  if (normalized === 'content') return 'social';
  if (normalized === 'library') return 'exams';
  const validTabs: CmsTab[] = [
    'overview',
    'leads',
    'operations',
    'teacher-portal',
    'system',
    'social',
    'timetable',
    'teachers',
    'students',
    'scores',
    'exams',
    'tuition',
    'support',
  ];
  return validTabs.includes(normalized as CmsTab) ? (normalized as CmsTab) : 'overview';
}

export default function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapPayload | null>(() => readInitialBootstrapFromWindow());
  const [bootstrapError, setBootstrapError] = useState('');
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);

  // Detect explicit /admin, /?view=cms, or /?view=frontend route intent
  const routeIntentRef = useRef<{ isAdminPath: boolean; forceFrontend: boolean }>({
    isAdminPath:
      typeof window !== 'undefined' &&
      (window.location.pathname.replace(/\/+$/, '') === '/admin' ||
        new URLSearchParams(window.location.search).get('view') === 'cms'),
    forceFrontend:
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('view') === 'frontend',
  });

  // Initial URL-driven mode & tab hydration (deep-link & refresh safe)
  const [frontendMode, setFrontendMode] = useState<FrontendMode>(() => {
    if (typeof window === 'undefined') return 'NEW_CUSTOMER';
    const raw = new URLSearchParams(window.location.search).get('mode');
    if (raw === 'PARENT' || raw === 'TEACHER_STUDENT' || raw === 'NEW_CUSTOMER') return raw;
    return 'NEW_CUSTOMER';
  });

  const [viewShell, setViewShell] = useState<'FRONTEND' | 'CMS'>(() =>
    routeIntentRef.current.isAdminPath && !routeIntentRef.current.forceFrontend ? 'CMS' : 'FRONTEND',
  );
  const [activeTab, setActiveTab] = useState<CmsTab>(() => {
    if (typeof window === 'undefined') return 'overview';
    return parseCmsTabParam(new URLSearchParams(window.location.search).get('tab'));
  });
  const [lang, setLang] = useState<Language>('vi');

  // Authenticated Gmail / Session user
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [prefillProspect, setPrefillProspect] = useState<{
    nonce: number;
    prospect: ProspectRegistrationMeta;
  } | null>(null);
  const [pendingStaffPreviewRole, setPendingStaffPreviewRole] = useState<UserRole | null>(null);
  const [staffPasscodeInput, setStaffPasscodeInput] = useState('');
  const [adminLoginPasscode, setAdminLoginPasscode] = useState('');
  const [needsAdminClaimSetup, setNeedsAdminClaimSetup] = useState(false);
  const [showAdminPasscodeForm, setShowAdminPasscodeForm] = useState(false);

  // 1-Click Visual Inline Editing State (SuperAdmin & Admin only)
  const [editMode, setEditMode] = useState(false);
  const { toasts, pushToast, dismissToast } = useToastQueue();

  // Dynamic QR, Electronic Progress Report (?report=...) & E-Receipt (?receipt=...) URL tokens
  const [activeQrToken, setActiveQrToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('qr');
    return raw ? raw.trim() : null;
  });
  const [activeReportToken, setActiveReportToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('report');
    return raw ? raw.trim() : null;
  });
  const [sharedTimetable, setSharedTimetable] = useState<SharedTimetableSnapshot | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raw = `${window.location.search}${window.location.hash}`;
    if (!/tkb/i.test(raw)) return;
    let active = true;
    void import('./lib/timetableExportShare').then((m) => {
      if (!active) return;
      const parsed = m.parseSharedTimetableFromLocation();
      if (parsed) setSharedTimetable(parsed);
    });
    return () => {
      active = false;
    };
  }, []);
  const [activeReceiptToken, setActiveReceiptToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('receipt');
    return raw ? raw.trim() : null;
  });
  const [activeDigestToken, setActiveDigestToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const match = window.location.pathname.match(/^\/so-lien-lac\/([A-Za-z0-9._-]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : null;
  });
  const [activePortfolioCode, setActivePortfolioCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const match = window.location.pathname.match(/^\/ho-so\/([A-Za-z0-9._-]+)\/?$/i);
    return match ? decodeURIComponent(match[1]) : null;
  });
  const [isExamStudioRoute, setIsExamStudioRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isExamStudioHash(window.location.hash) : false,
  );

  useEffect(() => {
    captureReferralFromUrl();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      setIsExamStudioRoute(isExamStudioHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Zero-Data-Loss Session Recovery State
  const [sessionExpiredReason, setSessionExpiredReason] = useState<string | null>(null);
  const [showReloginModal, setShowReloginModal] = useState(false);
  const [recoveringSession, setRecoveringSession] = useState(false);

  // Cross-Entity Quick Drawer & Auto-Filtered Navigation Presets
  const [drawerTarget, setDrawerTarget] = useState<QuickDrawerTarget | null>(null);
  const [drawerQrStudent, setDrawerQrStudent] = useState<Student | null>(null);
  const [crossNavPreset, setCrossNavPreset] = useState<{
    nonce: number;
    classFilter?: string;
    teacherId?: string;
    studentId?: string;
    timetableSubTab?: 'SCHEDULE' | 'REVIEW_GRID' | 'AVAILABILITY' | 'LEAVES' | 'ROOMS';
    shiftLabel?: string;
  } | null>(null);

  // Global Quick Data-Entry Action Triggers (+ Nhập liệu nhanh) across all Backend screens
  const [studentQuickAction, setStudentQuickAction] = useState<{
    nonce: number;
    type: 'CREATE' | 'IMPORT';
  } | null>(null);
  const [teacherQuickAction, setTeacherQuickAction] = useState<{
    nonce: number;
    type: 'CREATE' | 'IMPORT';
  } | null>(null);
  const [timetableQuickAction, setTimetableQuickAction] = useState<{
    nonce: number;
    type: 'CREATE_MAIN' | 'SPLIT_REVIEW' | 'IMPORT' | 'AUTO_SCHEDULE';
  } | null>(null);

  // Notifications, Preferences, Attendance Preset & Level Visibility Modal
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [showNotifPrefsModal, setShowNotifPrefsModal] = useState(false);
  const [showLevelVisModal, setShowLevelVisModal] = useState(false);
  const [levelVisBusy, setLevelVisBusy] = useState(false);
  const [attendancePreset, setAttendancePreset] = useState<{
    centerClass?: string;
    shiftLabel?: string;
  } | null>(null);
  const [upcomingAlert, setUpcomingAlert] = useState<{
    slotId: string;
    subject: string;
    centerClass: string;
    room: string;
    teacherName: string;
    timeRange: string;
    secondsLeft: number;
  } | null>(null);
  const dismissedAlertSlotsRef = useRef<Set<string>>(new Set());
  const browserNotifiedSlotsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback(
    (msg: string, opts?: ToastOptions) => {
      pushToast(msg, opts);
    },
    [pushToast],
  );

  // Two-way URL synchronization for smooth refresh & browser Back/Forward UX
  useEffect(() => {
    if (typeof window === 'undefined' || activeQrToken || activeReportToken || activeReceiptToken) {
      return;
    }
    const url = new URL(window.location.href);
    if (viewShell === 'CMS') {
      url.searchParams.set('view', 'cms');
      url.searchParams.set('tab', activeTab);
      url.searchParams.delete('mode');
    } else {
      if (url.searchParams.get('view') === 'cms') {
        url.searchParams.delete('view');
      }
      url.searchParams.delete('tab');
      if (frontendMode !== 'NEW_CUSTOMER') {
        url.searchParams.set('mode', frontendMode);
      } else {
        url.searchParams.delete('mode');
      }
    }
    const nextHref = `${url.pathname}${url.search}${url.hash}`;
    const currentHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextHref !== currentHref) {
      window.history.replaceState({}, '', nextHref);
    }
  }, [viewShell, activeTab, frontendMode, activeQrToken, activeReportToken, activeReceiptToken]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const modeParam = params.get('mode');
      if (modeParam === 'PARENT' || modeParam === 'TEACHER_STUDENT' || modeParam === 'NEW_CUSTOMER') {
        setFrontendMode(modeParam);
      }
      const tabParam = params.get('tab');
      if (tabParam) {
        setActiveTab(parseCmsTabParam(tabParam));
      }
      const viewParam = params.get('view');
      const isAdminPath = window.location.pathname.replace(/\/+$/, '') === '/admin';
      if (viewParam === 'frontend') {
        setViewShell('FRONTEND');
      } else if (viewParam === 'cms' || isAdminPath) {
        setViewShell('CMS');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleJumpToAttendance = useCallback((centerClass: string, shiftLabel: string) => {
    setAttendancePreset({ centerClass, shiftLabel });
    setCrossNavPreset({ nonce: Date.now(), classFilter: centerClass, shiftLabel });
    setActiveTab('students');
    setViewShell('CMS');
  }, []);

  const handleCrossNavigate = useCallback((intent: CrossNavIntent) => {
    setCrossNavPreset({
      nonce: Date.now(),
      classFilter: intent.classFilter,
      teacherId: intent.teacherId,
      studentId: intent.studentId,
      timetableSubTab: intent.timetableSubTab,
      shiftLabel: intent.shiftLabel,
    });
    if (intent.tab === 'students' && (intent.classFilter || intent.shiftLabel)) {
      setAttendancePreset({ centerClass: intent.classFilter, shiftLabel: intent.shiftLabel });
    }
    setActiveTab(intent.tab);
    setViewShell('CMS');
  }, []);

  const handleExitQrView = useCallback(() => {
    setActiveQrToken(null);
    setActiveReportToken(null);
    setActiveReceiptToken(null);
    setActiveDigestToken(null);
    setActivePortfolioCode(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('qr');
      url.searchParams.delete('report');
      url.searchParams.delete('receipt');
      const nextPath = /^\/(?:so-lien-lac|ho-so)\//i.test(url.pathname) ? '/' : url.pathname;
      window.history.replaceState({}, '', `${nextPath}${url.search}${url.hash}`);
    }
  }, []);

  // Client-side Live T-10m Pre-Class Reminder Engine (Vietnam Time UTC+7)
  useEffect(() => {
    if (!currentUser || !workspace) {
      setUpcomingAlert(null);
      return;
    }
    const pref = workspace.myNotificationPref;
    if (pref && (!pref.enabled || !pref.channels.WEB)) {
      setUpcomingAlert(null);
      return;
    }
    if (currentUser.role !== 'STUDENT' && currentUser.role !== 'TEACHER') {
      setUpcomingAlert(null);
      return;
    }

    const leadMinutes =
      pref?.leadMinutes ?? workspace.notificationConfig?.leadMinutes ?? 10;

    const evaluateUpcoming = () => {
      const snapshot = computeQuickClassSnapshot(
        workspace.timetable,
        {
          role: currentUser.role,
          teacherId: currentUser.linkedTeacherId,
          students: workspace.students,
        },
        new Date(),
      );
      if (
        snapshot.nextSlot &&
        snapshot.secondsUntilNext !== null &&
        snapshot.secondsUntilNext > 0 &&
        snapshot.secondsUntilNext <= leadMinutes * 60
      ) {
        const slotKey = `${snapshot.todayDateStr}:${snapshot.nextSlot.id}`;
        if (dismissedAlertSlotsRef.current.has(slotKey)) {
          setUpcomingAlert(null);
          return;
        }
        setUpcomingAlert({
          slotId: slotKey,
          subject: snapshot.nextSlot.subject,
          centerClass: snapshot.nextSlot.centerClass,
          room: snapshot.nextSlot.room,
          teacherName: snapshot.nextSlot.teacherName,
          timeRange: snapshot.nextSlot.timeRange,
          secondsLeft: snapshot.secondsUntilNext,
        });

        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted' &&
          !browserNotifiedSlotsRef.current.has(slotKey)
        ) {
          browserNotifiedSlotsRef.current.add(slotKey);
          try {
            new Notification(
              `Sắp vào lớp trong ${Math.ceil(snapshot.secondsUntilNext / 60)} phút — ${snapshot.nextSlot.subject}`,
              {
                body: `${formatRoomDisplay(snapshot.nextSlot.room)} · Lớp ${snapshot.nextSlot.centerClass} · ${snapshot.nextSlot.teacherName} (${snapshot.nextSlot.timeRange})`,
              },
            );
          } catch {
            // Browser blocked notification
          }
        }
      } else {
        setUpcomingAlert(null);
      }
    };

    evaluateUpcoming();
    const timer = window.setInterval(evaluateUpcoming, 15000);
    return () => window.clearInterval(timer);
  }, [currentUser, workspace]);

  const {
    isBackgroundSyncing,
    isOffline,
    fetchBootstrapCoalesced,
    refreshWorkspaceCoalesced,
    scheduleDebouncedSync,
    mutateWorkspaceOptimistic,
  } = useSmartWorkspaceSync({
    bootstrap,
    setBootstrap,
    workspace,
    setWorkspace,
    isAuthenticated: Boolean(currentUser),
    onSyncError: (message, retry) => {
      showToast(message, {
        variant: 'error',
        actionLabel: retry ? 'Thử lại' : undefined,
        onAction: retry,
      });
    },
  });

  const loadBootstrap = useCallback(async () => {
    setBootstrapError('');
    try {
      await fetchBootstrapCoalesced();
    } catch (err: unknown) {
      setBootstrap((prev) => prev ?? readCachedBootstrapFallback());
      setBootstrapError(
        err instanceof Error
          ? err.message
          : 'Mạng đang chậm hoặc máy chủ tạm gián đoạn. Đang hiển thị bản dữ liệu dự phòng.',
      );
    }
  }, [fetchBootstrapCoalesced]);

  const refreshWorkspace = useCallback(async () => {
    await refreshWorkspaceCoalesced();
  }, [refreshWorkspaceCoalesced]);

  useEffect(() => {
    const ssrBootstrapAt =
      typeof window !== 'undefined'
        ? Number((window as unknown as { __INITIAL_BOOTSTRAP_AT__?: number }).__INITIAL_BOOTSTRAP_AT__ || 0)
        : 0;
    const hasFreshSsrBootstrap = Boolean(bootstrap && ssrBootstrapAt > 0 && Date.now() - ssrBootstrapAt < 45_000);
    if (hasFreshSsrBootstrap) return;
    void loadBootstrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadBootstrap]);

  // Sync SiteConfig & full SEO/OG metadata strictly from Cloudflare D1 / API bootstrap
  useEffect(() => {
    const mergedCfg = sanitizeSiteConfig({
      ...DEFAULT_SITE_CONFIG,
      ...(bootstrap?.siteConfigOverrides || {}),
      ...(bootstrap?.authPolicy ? { authPolicy: bootstrap.authPolicy } : {}),
      ...(bootstrap?.levelVisibility ? { levelVisibility: bootstrap.levelVisibility } : {}),
    });
    setSiteConfig(mergedCfg);
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    if (pathname === '/' || pathname === '/index.html') {
      resetHomeSeoMeta(mergedCfg.seoTitle, mergedCfg.seoDescription);
    } else if (pathname.startsWith('/khoa-hoc')) {
      updatePageSeoMeta({
        title: 'Khóa học & Biểu phí 3 Cấp Văn hóa · 4 Khóa STEM Độc bản | Trung Tâm Nhân Trí',
        description:
          'Biểu phí minh bạch Tiểu học (Thông tư 29), THCS trọn gói, THPT luyện thi và 4 khóa Công nghệ STEM Độc bản nhóm nhỏ 6–7 học sinh tại Long Xuyên, An Giang.',
        canonicalPath: '/khoa-hoc',
      });
    } else if (pathname === '/kho-de' || pathname === '/kho-de/') {
      updatePageSeoMeta({
        title: 'Kho Đề Thi & Luyện Tập Chuẩn BGD 2025 (GDPT 2018) | Trung Tâm Nhân Trí',
        description:
          'Kho đề thi và luyện tập trực tuyến miễn phí chuẩn cấu trúc 3 phần BGD 2025 (MCQ, Đúng/Sai lũy tiến, Trả lời ngắn) tại Long Xuyên, An Giang.',
        canonicalPath: '/kho-de',
      });
    } else if (mergedCfg.seoTitle) {
      document.title = mergedCfg.seoTitle;
    }
  }, [bootstrap?.siteConfigOverrides, bootstrap?.authPolicy, bootstrap?.levelVisibility]);

  const activeAuthPolicy = useMemo<AuthPolicy>(
    () =>
      siteConfig.authPolicy ||
      workspace?.authPolicy ||
      bootstrap?.authPolicy ||
      DEFAULT_AUTH_POLICY,
    [siteConfig.authPolicy, workspace?.authPolicy, bootstrap?.authPolicy],
  );

  const activeLevelVisibility = useMemo<EducationLevelVisibilityConfig>(
    () =>
      sanitizeLevelVisibility(
        workspace?.levelVisibility ||
          bootstrap?.levelVisibility ||
          siteConfig.levelVisibility ||
          DEFAULT_LEVEL_VISIBILITY,
      ),
    [workspace?.levelVisibility, bootstrap?.levelVisibility, siteConfig.levelVisibility],
  );

  // Lazily built O(1) relational indexes (only loaded after authentication)
  const [workspaceIndexes, setWorkspaceIndexes] = useState<WorkspaceIndexes | null>(null);
  useEffect(() => {
    if (!workspace) {
      setWorkspaceIndexes(null);
      return;
    }
    let active = true;
    void import('./lib/workspaceIntegrity').then((m) => {
      if (active) setWorkspaceIndexes(m.buildWorkspaceIndexes(workspace));
    });
    return () => {
      active = false;
    };
  }, [workspace]);

  // Guard against duplicate bridge calls when interactive popup login is active
  const interactiveAuthInFlightRef = useRef(false);

  // Silent single-flight Firebase session recovery (prevents 401 interruption on server restart)
  const attemptSilentSessionRecovery = useCallback(async (): Promise<string | null> => {
    const fbUser = getLoadedFirebaseUser();
    if (!fbUser) return null;
    setRecoveringSession(true);
    try {
      const idToken = await fbUser.getIdToken(true);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      let res: Response;
      try {
        res = await fetch('/api/v1/auth/firebase-bridge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idToken,
            portalIntent: 'AUTO',
          }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }
      if (!res.ok) return null;
      const bridged = (await res.json()) as { token?: string; user?: AuthUser };
      if (!bridged.token || !bridged.user) return null;
      setAuthToken(bridged.token);
      setCurrentUser({
        ...bridged.user,
        photoURL: fbUser.photoURL || bridged.user.photoURL,
        authProvider: 'GOOGLE_FIREBASE',
      });
      setSessionExpiredReason(null);
      return bridged.token;
    } catch {
      return null;
    } finally {
      setRecoveringSession(false);
    }
  }, []);

  useEffect(() => {
    registerSilentSessionRefresher(attemptSilentSessionRecovery);
    const unsub = subscribeSessionExpired((reason) => {
      setSessionExpiredReason(reason);
    });
    return () => {
      registerSilentSessionRefresher(null);
      unsub();
    };
  }, [attemptSilentSessionRecovery]);

  // Subscribe to Firebase Auth state ONLY when user interacts with auth/portal/CMS or has a returning session hint
  const shouldLoadFirebaseAuth =
    showRoleModal ||
    viewShell === 'CMS' ||
    frontendMode !== 'NEW_CUSTOMER' ||
    routeIntentRef.current.isAdminPath ||
    hasFirebaseAuthHint();

  useEffect(() => {
    if (!shouldLoadFirebaseAuth) return;
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    void subscribeFirebaseAuthState(async (fbUser) => {
      if (!fbUser) {
        setFirebaseAuthHint(false);
        return;
      }
      if (interactiveAuthInFlightRef.current) {
        return;
      }
      try {
        setFirebaseAuthHint(true);
        const idToken = await fbUser.getIdToken();
        if (cancelled || interactiveAuthInFlightRef.current) return;
        const bridged = await apiRequest<{
          token?: string;
          user?: AuthUser;
          requiresChildSelection?: boolean;
        }>('/api/v1/auth/firebase-bridge', {
          method: 'POST',
          body: JSON.stringify({
            idToken,
            portalIntent: 'AUTO',
          }),
        });
        if (cancelled || interactiveAuthInFlightRef.current) return;
        if (bridged.token && bridged.user) {
          const resolvedUser: AuthUser = {
            ...bridged.user,
            photoURL: fbUser.photoURL || bridged.user.photoURL,
            authProvider: 'GOOGLE_FIREBASE',
          };
          setAuthToken(bridged.token);
          setCurrentUser(resolvedUser);
          setSessionExpiredReason(null);
          const ws = await apiRequest<WorkspacePayload>('/api/v1/workspace');
          if (!cancelled) {
            setWorkspace({ ...ws, user: resolvedUser });
            if (
              routeIntentRef.current.isAdminPath &&
              !routeIntentRef.current.forceFrontend &&
              ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(resolvedUser.role)
            ) {
              setShowRoleModal(false);
              setActiveTab((prev) =>
                resolvedUser.role === 'TEACHER' && prev === 'overview' ? 'teacher-portal' : prev,
              );
              setViewShell('CMS');
            } else if (routeIntentRef.current.forceFrontend) {
              setViewShell('FRONTEND');
            }
          }
        }
      } catch (err) {
        console.error('Firebase auth sync error:', err);
      }
    }).then((unsub) => {
      if (cancelled) {
        unsub();
      } else {
        unsubscribe = unsub;
      }
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [shouldLoadFirebaseAuth]);

  async function handleSignInGmail(
    portalIntent: 'PARENT' | 'STUDENT' | 'TEACHER' | 'AUTO' = 'AUTO',
    studentId?: string,
  ): Promise<StudentLoginResult | void> {
    if (interactiveAuthInFlightRef.current) return;
    interactiveAuthInFlightRef.current = true;
    setAuthBusy(true);
    setAuthError('');
    try {
      const existingUser = getLoadedFirebaseUser();
      const fbUser =
        studentId && existingUser ? existingUser : (await signInWithGmailPopup()).user;
      const idToken = await fbUser.getIdToken(true);
      const bridged = await apiRequest<{
        token?: string;
        user?: AuthUser;
        requiresChildSelection?: boolean;
        candidates?: StudentLoginResult['candidates'];
      }>('/api/v1/auth/firebase-bridge', {
        method: 'POST',
        body: JSON.stringify({
          idToken,
          portalIntent,
          studentId,
        }),
      });

      if (bridged.requiresChildSelection && bridged.candidates) {
        return {
          requiresChildSelection: true,
          candidates: bridged.candidates,
        };
      }

      if (!bridged.token || !bridged.user) {
        throw new Error('Không thể khởi tạo phiên đăng nhập Gmail.');
      }

      const resolvedUser: AuthUser = {
        ...bridged.user,
        photoURL: fbUser.photoURL || bridged.user.photoURL,
        authProvider: 'GOOGLE_FIREBASE',
      };
      setAuthToken(bridged.token);
      setCurrentUser(resolvedUser);
      setSessionExpiredReason(null);
      const ws = await apiRequest<WorkspacePayload>('/api/v1/workspace');
      setWorkspace({ ...ws, user: resolvedUser });
      setShowRoleModal(false);

      if (portalIntent === 'PARENT') {
        setFrontendMode('PARENT');
        setViewShell('FRONTEND');
      } else if (portalIntent === 'STUDENT') {
        setFrontendMode('TEACHER_STUDENT');
        setViewShell('FRONTEND');
      } else if (
        resolvedUser.role === 'SUPER_ADMIN' ||
        resolvedUser.role === 'ADMIN' ||
        resolvedUser.role === 'MANAGER'
      ) {
        if (viewShell !== 'CMS') setActiveTab('overview');
        setViewShell('CMS');
      } else if (resolvedUser.role === 'TEACHER') {
        if (viewShell !== 'CMS' || activeTab === 'overview') {
          setActiveTab('teacher-portal');
        }
        setFrontendMode('TEACHER_STUDENT');
        setViewShell('CMS');
      } else if (resolvedUser.role === 'PARENT') {
        setFrontendMode('PARENT');
        setViewShell('FRONTEND');
      } else {
        setFrontendMode('TEACHER_STUDENT');
        setViewShell('FRONTEND');
      }
      showToast(`Chào mừng ${resolvedUser.name} (${roleLabel(resolvedUser.role, 'vi')})`);
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Đăng nhập Gmail chưa thành công.';
      const isCancelled =
        rawMsg.includes('popup-closed-by-user') || rawMsg.includes('cancelled-popup-request');
      if (!isCancelled) {
        const friendlyMsg = rawMsg.includes('popup-blocked')
          ? 'Trình duyệt đang chặn cửa sổ đăng nhập Google. Vui lòng cho phép popup rồi thử lại.'
          : rawMsg;
        setAuthError(friendlyMsg);
        showToast(friendlyMsg);
      }
      throw err;
    } finally {
      interactiveAuthInFlightRef.current = false;
      setAuthBusy(false);
    }
  }

  async function handleParentPhoneLogin(phone: string, secret: string): Promise<void> {
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await apiRequest<{
        token: string;
        user: AuthUser;
        matchedCount: number;
      }>('/api/v1/auth/parent-login', {
        method: 'POST',
        body: JSON.stringify({ phone, secret }),
      });
      setAuthToken(res.token);
      const localUser: AuthUser = { ...res.user, authProvider: 'LOCAL_SESSION' };
      setCurrentUser(localUser);
      const ws = await apiRequest<WorkspacePayload>('/api/v1/workspace');
      setWorkspace({ ...ws, user: localUser });
      setFrontendMode('PARENT');
      setViewShell('FRONTEND');
      showToast(`Xác thực Phụ huynh thành công (${res.matchedCount} hồ sơ con).`);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleStudentLogin(payload: {
    method: 'STUDENT_CODE' | 'PARENT_PHONE';
    studentCode?: string;
    phoneLast4?: string;
    phone?: string;
    secret?: string;
    studentId?: string;
  }): Promise<StudentLoginResult> {
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await apiRequest<{
        token?: string;
        user?: AuthUser;
        requiresChildSelection?: boolean;
        candidates?: StudentLoginResult['candidates'];
      }>('/api/v1/auth/student-login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.requiresChildSelection && res.candidates) {
        return {
          requiresChildSelection: true,
          candidates: res.candidates,
        };
      }

      if (!res.token || !res.user) {
        throw new Error('Không thể khởi tạo phiên vào lớp.');
      }

      setAuthToken(res.token);
      const localUser: AuthUser = { ...res.user, authProvider: 'LOCAL_SESSION' };
      setCurrentUser(localUser);
      const ws = await apiRequest<WorkspacePayload>('/api/v1/workspace');
      setWorkspace({ ...ws, user: localUser });
      setFrontendMode('TEACHER_STUDENT');
      setViewShell('FRONTEND');
      showToast(`Chào mừng em ${localUser.name} đã vào lớp!`);
      return {};
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleUpdateAuthPolicy(nextPolicy: AuthPolicy): Promise<void> {
    const res = await apiRequest<{ authPolicy: AuthPolicy }>('/api/v1/system/auth-policy', {
      method: 'PATCH',
      body: JSON.stringify(nextPolicy),
    });
    if (currentUser?.authProvider === 'GOOGLE_FIREBASE' && isSuperAdminRole(currentUser.role)) {
      try {
        const saved = await saveSiteConfigPatch(
          siteConfig,
          { authPolicy: res.authPolicy },
          currentUser.email,
          true,
        );
        setSiteConfig(saved);
      } catch {
        setSiteConfig((prev) => ({ ...prev, authPolicy: res.authPolicy }));
      }
    } else {
      setSiteConfig((prev) => ({ ...prev, authPolicy: res.authPolicy }));
    }
    setBootstrap((prev) => (prev ? { ...prev, authPolicy: res.authPolicy } : prev));
    await refreshWorkspace();
    showToast('Đã lưu Chính sách Định danh & Xác thực toàn hệ thống.');
  }

  async function handleUpdateLevelVisibility(nextVis: EducationLevelVisibilityConfig): Promise<void> {
    const cleanNext = sanitizeLevelVisibility(nextVis);
    const prevSiteConfig = siteConfig;
    const prevBootstrap = bootstrap;
    setLevelVisBusy(true);
    setSiteConfig((prev) => ({ ...prev, levelVisibility: cleanNext }));
    setBootstrap((prev) => (prev ? { ...prev, levelVisibility: cleanNext } : prev));
    try {
      const res = await mutateWorkspaceOptimistic(
        (prev) => ({ ...prev, levelVisibility: cleanNext }),
        async () => {
          const apiRes = await apiRequest<{
            levelVisibility: EducationLevelVisibilityConfig;
            summary?: string;
          }>('/api/v1/system/level-visibility', {
            method: 'PATCH',
            body: JSON.stringify(cleanNext),
          });
          const savedVis = sanitizeLevelVisibility(apiRes.levelVisibility);
          if (currentUser?.authProvider === 'GOOGLE_FIREBASE' && isAdminOrSuper(currentUser.role)) {
            try {
              const savedCfg = await saveSiteConfigPatch(
                siteConfig,
                { levelVisibility: savedVis },
                currentUser.email,
                isSuperAdminRole(currentUser.role),
              );
              setSiteConfig(savedCfg);
            } catch {
              setSiteConfig((prev) => ({ ...prev, levelVisibility: savedVis }));
            }
          } else {
            setSiteConfig((prev) => ({ ...prev, levelVisibility: savedVis }));
          }
          return { savedVis, summary: apiRes.summary };
        },
        {
          reconcileAfter: true,
          errorFallback: 'Không thể cập nhật trạng thái hiển thị cấp học.',
        },
      );
      if (res) {
        scheduleDebouncedSync(true);
        showToast(
          `Đã cập nhật hiển thị cấp học: ${res.summary || formatLevelVisibilitySummary(res.savedVis)}`,
        );
      } else {
        setSiteConfig(prevSiteConfig);
        setBootstrap(prevBootstrap);
      }
    } finally {
      setLevelVisBusy(false);
    }
  }

  async function signInPreviewRole(role: UserRole, passcode?: string) {
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/v1/auth/role-session', {
        method: 'POST',
        body: JSON.stringify({ role, passcode }),
      });
      setAuthToken(res.token);
      const localUser: AuthUser = { ...res.user, authProvider: 'LOCAL_SESSION' };
      setCurrentUser(localUser);
      const ws = await apiRequest<WorkspacePayload>('/api/v1/workspace');
      setWorkspace({ ...ws, user: localUser });
      setShowRoleModal(false);
      setPendingStaffPreviewRole(null);
      setStaffPasscodeInput('');
      setNeedsAdminClaimSetup(false);
      if (role === 'PARENT') {
        setFrontendMode('PARENT');
        setViewShell('FRONTEND');
      } else if (role === 'STUDENT') {
        setFrontendMode('TEACHER_STUDENT');
        setViewShell('FRONTEND');
      } else if (role === 'TEACHER') {
        setActiveTab('teacher-portal');
        setViewShell('CMS');
      } else {
        setViewShell('CMS');
      }
      showToast(`Đã chuyển phiên xem thử: ${roleLabel(role, 'vi')}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể chuyển vai trò.';
      if (role === 'ADMIN' || role === 'MANAGER' || role === 'TEACHER') {
        setPendingStaffPreviewRole(role);
        setNeedsAdminClaimSetup(msg.includes('chưa thiết lập mật khẩu Quản trị'));
      }
      setAuthError(msg);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleAdminPasscodeLogin(passcode: string) {
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/v1/auth/admin-login', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setAuthToken(res.token);
      const localUser: AuthUser = { ...res.user, authProvider: 'LOCAL_SESSION' };
      setCurrentUser(localUser);
      const ws = await apiRequest<WorkspacePayload>('/api/v1/workspace');
      setWorkspace({ ...ws, user: localUser });
      setShowRoleModal(false);
      setAdminLoginPasscode('');
      setNeedsAdminClaimSetup(false);
      if (viewShell !== 'CMS') setActiveTab('overview');
      setViewShell('CMS');
      showToast('Đã đăng nhập Quản trị viên (Chế độ chính thức).');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Mật khẩu Quản trị viên không chính xác.';
      setNeedsAdminClaimSetup(msg.includes('Chưa thiết lập mật khẩu Quản trị viên'));
      setAuthError(msg);
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleClaimFirstAdminPasscode(passcode: string) {
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/v1/auth/admin-claim', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setAuthToken(res.token);
      const localUser: AuthUser = { ...res.user, authProvider: 'LOCAL_SESSION' };
      setCurrentUser(localUser);
      const ws = await apiRequest<WorkspacePayload>('/api/v1/workspace');
      setWorkspace({ ...ws, user: localUser });
      setShowRoleModal(false);
      setPendingStaffPreviewRole(null);
      setStaffPasscodeInput('');
      setAdminLoginPasscode('');
      setNeedsAdminClaimSetup(false);
      setViewShell('CMS');
      showToast('Đã thiết lập mật khẩu quản trị và mở không gian quản trị.');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Không thể thiết lập mật khẩu quản trị.');
    } finally {
      setAuthBusy(false);
    }
  }

  useEffect(() => {
    if (!currentUser) {
      stopRealtimeConnection();
      return;
    }
    startRealtimeConnection('all');
    const unsubscribe = subscribeRealtimeEvents((ev) => {
      if (ev.type === 'ADMIN_BROADCAST') {
        showToast(`${ev.title}${ev.detail ? ` — ${ev.detail}` : ''}`);
        return;
      }
      if (
        ev.channel === 'timetable' ||
        ev.channel === 'scores' ||
        ev.channel === 'exams' ||
        ev.channel === 'attendance'
      ) {
        if (ev.title) {
          showToast(ev.title, { variant: 'info' });
        }
        scheduleDebouncedSync(false);
        return;
      }
      if (ev.type === 'STATE_SYNCED' && typeof ev.stateVersion === 'number') {
        const currentVer = getLatestStateVersion() || 0;
        if (ev.stateVersion > currentVer) {
          scheduleDebouncedSync(false);
        }
      }
    });
    return () => {
      unsubscribe();
      stopRealtimeConnection();
    };
  }, [currentUser?.id, scheduleDebouncedSync, showToast]);

  async function handleLogout() {
    stopRealtimeConnection();
    await logoutSession();
    try {
      await signOutGmail();
    } catch {
      // ignore if local session only
    }
    setAuthToken(null);
    setCurrentUser(null);
    setWorkspace(null);
    setEditMode(false);
    setViewShell('FRONTEND');
    showToast('Đã đăng xuất an toàn và thu hồi phiên trên máy chủ.');
  }

  async function handleQuickSaveConfig(patch: Partial<SiteConfig>) {
    if (!currentUser || !isAdminOrSuper(currentUser.role)) return;
    const saved = await saveSiteConfigPatch(
      siteConfig,
      patch,
      currentUser.email,
      isSuperAdminRole(currentUser.role),
    );
    setSiteConfig(saved);
    await loadBootstrap();
    showToast('Đã lưu thay đổi thành công.');
  }

  async function handleQuickSaveCourse(updatedCourse: CoursePackage) {
    if (!currentUser || !isAdminOrSuper(currentUser.role)) return;
    await saveCoursePackage(updatedCourse);
    await loadBootstrap();
    showToast(`Đã lưu khóa học "${updatedCourse.title}" thành công.`);
  }

  async function handleReadAllNotifications() {
    await mutateWorkspaceOptimistic(
      (prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, read: true })),
      }),
      () => apiRequest('/api/v1/notifications/read-all', { method: 'POST' }),
      {
        reconcileAfter: true,
        errorFallback: 'Không thể cập nhật trạng thái thông báo.',
      },
    );
  }

  async function handleLinkStudent(
    linkCode: string,
    verifySecret?: string,
  ): Promise<{ studentName: string }> {
    const res = await apiRequest<{
      token: string;
      user: AuthUser;
      student: { id: string; fullName: string; centerClass: string };
    }>('/api/v1/auth/link-student', {
      method: 'POST',
      body: JSON.stringify({ linkCode, verifySecret }),
    });
    setAuthToken(res.token);
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            linkedStudentId: res.user.linkedStudentId,
            linkedStudentIds: res.user.linkedStudentIds,
          }
        : res.user,
    );
    await refreshWorkspace();
    showToast(`Đã liên kết học sinh ${res.student.fullName} (${res.student.centerClass}).`);
    return { studentName: res.student.fullName };
  }

  // Standalone Fullscreen Teacher Exam & Document Authoring Studio (#exam-studio / #soan-de)
  if (isExamStudioRoute) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-6 text-sm font-medium text-[#0F2D52]">
            Đang mở Trình Soạn Đề Thi &amp; Tài Liệu Giáo Viên (Trung Tâm Nhân Trí)...
          </div>
        }
      >
        <StandaloneExamStudioPage
          authUser={currentUser}
          isVerifiedAdmin={isAdminOrSuper(currentUser?.role)}
          onBackToLibrary={() => {
            if (typeof window !== 'undefined') {
              const url = new URL(window.location.href);
              url.hash = '';
              window.history.replaceState({}, '', url.toString());
            }
            setIsExamStudioRoute(false);
            if (currentUser) {
              setViewShell('CMS');
              setActiveTab('exams');
            }
          }}
        />
      </Suspense>
    );
  }

  if (!bootstrap) {
    return <PortalBootstrapSkeleton />;
  }

  const unreadCount = workspace?.notifications.filter((n) => !n.read).length ?? 0;
  const activeRole = currentUser?.role || workspace?.user.role;
  const showSystemCmsNav = isAdminOrSuper(activeRole);
  const showSocialCmsNav = isAdminOrSuper(activeRole) || activeRole === 'MANAGER';
  const showTeachersNav =
    isAdminOrSuper(activeRole) || activeRole === 'MANAGER' || activeRole === 'TEACHER';
  const showTuitionNav =
    canManageFinance(activeRole) || activeRole === 'PARENT' || activeRole === 'STUDENT';
  const showTeacherPortalNav =
    activeRole === 'TEACHER' || activeRole === 'MANAGER' || isAdminOrSuper(activeRole);

  function triggerQuickEntry(action: QuickEntryAction) {
    const nonce = Date.now();
    setViewShell('CMS');
    if (action === 'NEW_STUDENT') {
      setActiveTab('students');
      setStudentQuickAction({ nonce, type: 'CREATE' });
    } else if (action === 'IMPORT_STUDENTS') {
      setActiveTab('students');
      setStudentQuickAction({ nonce, type: 'IMPORT' });
    } else if (action === 'NEW_TEACHER') {
      setActiveTab('teachers');
      setTeacherQuickAction({ nonce, type: 'CREATE' });
    } else if (action === 'IMPORT_TEACHERS') {
      setActiveTab('teachers');
      setTeacherQuickAction({ nonce, type: 'IMPORT' });
    } else if (action === 'NEW_MAIN_SLOT') {
      setActiveTab('timetable');
      setCrossNavPreset({ nonce, timetableSubTab: 'SCHEDULE' });
      setTimetableQuickAction({ nonce, type: 'CREATE_MAIN' });
    } else if (action === 'SPLIT_REVIEW_GROUPS') {
      setActiveTab('timetable');
      setCrossNavPreset({ nonce, timetableSubTab: 'REVIEW_GRID' });
      setTimetableQuickAction({ nonce, type: 'SPLIT_REVIEW' });
    } else if (action === 'AUTO_SCHEDULE') {
      setActiveTab('timetable');
      setTimetableQuickAction({ nonce, type: 'AUTO_SCHEDULE' });
    } else if (action === 'IMPORT_TIMETABLE') {
      setActiveTab('timetable');
      setTimetableQuickAction({ nonce, type: 'IMPORT' });
    }
  }

  // Privacy-safe Shared Personal Timetable View (#shared_tkb=... or ?shared_tkb=...)
  if (sharedTimetable) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-xs text-slate-500">
            Đang tải Thời khóa biểu chia sẻ Nhân Trí...
          </div>
        }
      >
        <SharedTimetablePublicView
          snapshot={sharedTimetable}
          siteConfig={siteConfig}
          onExit={() => {
            setSharedTimetable(null);
            if (typeof window !== 'undefined') {
              const url = new URL(window.location.href);
              url.searchParams.delete('shared_tkb');
              if (url.hash.includes('shared_tkb=')) url.hash = '';
              window.history.replaceState({}, '', url.toString());
            }
          }}
        />
      </Suspense>
    );
  }

  // Dynamic QR Student Card, Electronic Progress Report & E-Receipt Landing Views
  if (activeReportToken) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-xs text-slate-500">
            Đang tải Sổ Liên Lạc Điện Tử Nhân Trí...
          </div>
        }
      >
        <PublicProgressReportView token={activeReportToken} onExit={handleExitQrView} />
      </Suspense>
    );
  }

  if (activeReceiptToken) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-xs text-slate-500">
            Đang xác thực Biên lai Điện tử Nhân Trí...
          </div>
        }
      >
        <PublicReceiptVerifyView token={activeReceiptToken} onExit={handleExitQrView} />
      </Suspense>
    );
  }

  if (activeDigestToken) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-xs text-slate-500">
            Đang mở Sổ liên lạc tuần 1-chạm Nhân Trí...
          </div>
        }
      >
        <PublicWeeklyDigestView token={activeDigestToken} onExit={handleExitQrView} />
      </Suspense>
    );
  }

  if (activePortfolioCode) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-xs text-slate-500">
            Đang mở Hồ sơ Năng lực Số &amp; STEM Nhân Trí...
          </div>
        }
      >
        <PublicStudentPortfolioView studentCode={activePortfolioCode} onExit={handleExitQrView} />
      </Suspense>
    );
  }

  if (activeQrToken) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-xs text-slate-500">
            Đang mở thẻ QR học sinh Nhân Trí...
          </div>
        }
      >
        <DynamicQrLandingView
          qrToken={activeQrToken}
          currentUser={currentUser}
          siteConfig={siteConfig}
          onExitQr={handleExitQrView}
        />
      </Suspense>
    );
  }

  const isStaffUser = Boolean(
    currentUser && ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(currentUser.role),
  );

  return (
    <>
      {bootstrapError && (
        <div
          role="status"
          className="sticky top-0 z-50 bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-center gap-3"
        >
          <span>
            Đang hiển thị bản dữ liệu dự phòng do kết nối mạng chậm ({bootstrapError}).
          </span>
          <button
            type="button"
            onClick={() => {
              void loadBootstrap();
            }}
            className="px-3 py-1 rounded-lg bg-amber-900 text-white font-semibold hover:bg-amber-800 cursor-pointer transition-colors"
          >
            Thử đồng bộ lại
          </button>
        </div>
      )}
      {viewShell === 'FRONTEND' ? (
        <FrontendPortal
          bootstrap={bootstrap}
          workspace={workspace}
          siteConfig={siteConfig}
          authPolicy={activeAuthPolicy}
          levelVisibility={activeLevelVisibility}
          courses={bootstrap.courses}
          currentUser={currentUser}
          frontendMode={frontendMode}
          onChangeFrontendMode={setFrontendMode}
          lang={lang}
          onToggleLang={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
          editMode={editMode}
          onToggleEditMode={() => setEditMode((e) => !e)}
          onQuickSaveConfig={handleQuickSaveConfig}
          onQuickSaveCourse={handleQuickSaveCourse}
          onLinkStudent={handleLinkStudent}
          onRefreshWorkspace={refreshWorkspace}
          onParentPhoneLogin={handleParentPhoneLogin}
          onStudentLogin={handleStudentLogin}
          onSignInGmail={handleSignInGmail}
          onQuickPreviewRole={activeAuthPolicy.allowDemoPreview ? signInPreviewRole : undefined}
          onLogout={handleLogout}
          onOpenRoleModal={() => {
            setAuthModalTab('LOGIN');
            setShowRoleModal(true);
          }}
          prefillProspect={prefillProspect}
          onConsumePrefillProspect={() => setPrefillProspect(null)}
          onOpenCms={(tab) => {
            if (tab) setActiveTab(parseCmsTabParam(tab));
            setViewShell('CMS');
            if (!workspace && currentUser) {
              void refreshWorkspace();
            }
          }}
          onOpenNotificationPrefs={currentUser ? () => setShowNotifPrefsModal(true) : undefined}
          onJumpToAttendance={handleJumpToAttendance}
          authBusy={authBusy}
        />
      ) : !isStaffUser ? (
        <Suspense fallback={<CmsShellSkeleton />}>
          <CmsAuthGuardView
            siteConfig={siteConfig}
            currentUser={currentUser}
            intendedTab={activeTab}
            adminPasscodeConfigured={Boolean(bootstrap.security?.adminPasscodeConfigured)}
            needsAdminClaimSetup={needsAdminClaimSetup}
            authBusy={authBusy}
            authError={authError}
            onSignInGmail={() => handleSignInGmail('AUTO')}
            onAdminPasscodeLogin={handleAdminPasscodeLogin}
            onClaimFirstAdminPasscode={handleClaimFirstAdminPasscode}
            onLogout={handleLogout}
            onReturnHome={() => {
              setAuthError('');
              setViewShell('FRONTEND');
            }}
          />
        </Suspense>
      ) : !workspace || !currentUser ? (
        <CmsShellSkeleton />
      ) : (
        <Suspense fallback={<CmsShellSkeleton />}>
          <CmsNavigationShell
            currentUser={currentUser}
            workspace={workspace}
            siteConfig={siteConfig}
            lang={lang}
            activeTab={activeTab}
            activeLevelVisibility={activeLevelVisibility}
            levelVisBusy={levelVisBusy}
            unreadCount={unreadCount}
            isBackgroundSyncing={isBackgroundSyncing}
            isOffline={isOffline}
            onManualSync={refreshWorkspace}
            onSelectTab={setActiveTab}
            onSelectTimetableSubTab={(subTab) =>
              setCrossNavPreset({ nonce: Date.now(), timetableSubTab: subTab })
            }
            onTriggerQuickEntry={triggerQuickEntry}
            onToggleLang={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
            onOpenNotifPrefs={() => setShowNotifPrefsModal(true)}
            onOpenNotifDrawer={() => setShowNotifDrawer(true)}
            onUpdateLevelVisibility={handleUpdateLevelVisibility}
            onOpenLevelVisDetail={() => setShowLevelVisModal(true)}
            onSwitchToFrontend={(enableEdit) => {
              if (enableEdit) setEditMode(true);
              setViewShell('FRONTEND');
            }}
            onLogout={handleLogout}
          >

              <SessionExpiredBanner
                reason={sessionExpiredReason}
                recovering={recoveringSession}
                onAttemptSilentRefresh={async () => {
                  const ok = await attemptSilentSessionRecovery();
                  if (ok) {
                    showToast('Đã khôi phục phiên làm việc thành công.');
                    await refreshWorkspace();
                  } else {
                    setShowReloginModal(true);
                  }
                }}
                onOpenReloginModal={() => setShowReloginModal(true)}
                onDismiss={() => setSessionExpiredReason(null)}
              />
              <Suspense fallback={<CmsModuleSkeleton />}>
                {activeTab === 'overview' && (
                  <CmsOverview
                    workspace={workspace}
                    onNavigate={(t) => setActiveTab(parseCmsTabParam(t))}
                    onJumpToAttendance={handleJumpToAttendance}
                    onOpenNotificationPrefs={() => setShowNotifPrefsModal(true)}
                    onRefresh={refreshWorkspace}
                  />
                )}
                {activeTab === 'leads' && showSocialCmsNav && (
                  <LeadsManagementModule
                    workspace={workspace}
                    siteConfig={siteConfig}
                    onRefresh={refreshWorkspace}
                  />
                )}
                {activeTab === 'operations' && (
                  <OperationsHubModule workspace={workspace} onRefresh={refreshWorkspace} />
                )}
                {activeTab === 'teacher-portal' && showTeacherPortalNav && (
                  <TeacherSelfServiceHub
                    currentUser={currentUser}
                    teachers={workspace.teachers}
                    timetable={workspace.timetable}
                    teacherLeaves={workspace.teacherLeaves}
                    students={workspace.students}
                    exams={workspace.exams}
                    scores={workspace.scores || []}
                    classExamAssignments={workspace.classExamAssignments || []}
                    timetableChangeAcks={workspace.timetableChangeAcks || []}
                    schoolSchedules={workspace.schoolSchedules || []}
                    pedagogicalNotes={workspace.pedagogicalNotes || []}
                    teacherResources={workspace.teacherResources || []}
                    communityPosts={workspace.communityPosts || bootstrap.communityPosts || []}
                    timetableUpdatedAt={workspace.timetableUpdatedAt}
                    timetableVersion={workspace.timetableVersion}
                    timetableChanges={workspace.timetableChanges}
                    specialBlocks={
                      workspace.timetableSpecialBlocks || bootstrap.timetableSpecialBlocks || []
                    }
                    siteConfig={siteConfig}
                    onRefresh={refreshWorkspace}
                  />
                )}
                {activeTab === 'system' && showSystemCmsNav && (
                  <SystemConfigCms
                    currentUser={currentUser}
                    workspace={workspace}
                    siteConfig={siteConfig}
                    authPolicy={activeAuthPolicy}
                    levelVisibility={activeLevelVisibility}
                    workspaceStudents={workspace.students}
                    workspaceSchools={workspace.schools || bootstrap.schools || []}
                    workspaceFamilies={workspace.families}
                    gmailAccessBackups={workspace.gmailAccessBackups || []}
                    workspaceTimetable={workspace.timetable}
                    workspaceExams={workspace.exams}
                    auditLogs={workspace.auditLogs || []}
                    archivedStudents={workspace.archivedStudents || []}
                    archivedTeachers={workspace.archivedTeachers || []}
                    courses={bootstrap.courses}
                    bootstrap={bootstrap}
                    onConfigSaved={(next) => {
                      setSiteConfig(next);
                      void loadBootstrap();
                      showToast('Đã lưu cấu hình vào cơ sở dữ liệu chính thức.');
                    }}
                    onUpdateAuthPolicy={handleUpdateAuthPolicy}
                    onUpdateLevelVisibility={handleUpdateLevelVisibility}
                    onJumpToInlineEdit={() => {
                      setEditMode(true);
                      setViewShell('FRONTEND');
                    }}
                    onRefreshWorkspace={async () => {
                      await Promise.all([refreshWorkspace(), loadBootstrap()]);
                    }}
                  />
                )}
                {activeTab === 'social' && showSocialCmsNav && (
                  <SocialNotificationCms
                    user={currentUser}
                    channels={workspace.socialChannels || bootstrap.socialChannels || []}
                    posts={workspace.socialPosts || bootstrap.socialPosts || []}
                    communityPosts={workspace.communityPosts || bootstrap.communityPosts || []}
                    communityModerationConfig={workspace.communityModerationConfig}
                    editorialArticles={workspace.editorialArticles || bootstrap.editorialArticles || []}
                    reusableBlocks={workspace.reusableBlocks || []}
                    promoBanners={workspace.promoBanners || bootstrap.promoBanners || []}
                    notificationConfig={workspace.notificationConfig}
                    dispatchLogs={workspace.reminderDispatchLogs || []}
                    timetable={workspace.timetable}
                    dynamicTokens={workspace.dynamicTokens || bootstrap.dynamicTokens}
                    courses={workspace.courses || bootstrap.courses || []}
                    onRefresh={async () => {
                      await Promise.all([refreshWorkspace(), loadBootstrap()]);
                    }}
                  />
                )}
                {activeTab === 'timetable' && (
                  <TimetableModule
                    workspace={workspace}
                    siteConfig={siteConfig}
                    initialClassFilter={crossNavPreset?.classFilter}
                    initialTeacherFilter={crossNavPreset?.teacherId}
                    initialSubTab={crossNavPreset?.timetableSubTab}
                    quickAction={timetableQuickAction}
                    onRefresh={refreshWorkspace}
                    onOpenDrawer={setDrawerTarget}
                    onCrossNavigate={handleCrossNavigate}
                    onRequestRelogin={() => setShowReloginModal(true)}
                  />
                )}
                {activeTab === 'teachers' && showTeachersNav && (
                  <TeachersDirectoryModule
                    workspace={workspace}
                    indexes={workspaceIndexes}
                    siteConfig={siteConfig}
                    quickAction={teacherQuickAction}
                    onRefresh={refreshWorkspace}
                    onOpenDrawer={setDrawerTarget}
                    onCrossNavigate={handleCrossNavigate}
                    onRequestRelogin={() => setShowReloginModal(true)}
                  />
                )}
                {activeTab === 'students' && (
                  <StudentsAttendanceModule
                    workspace={workspace}
                    indexes={workspaceIndexes}
                    siteConfig={siteConfig}
                    onRefresh={refreshWorkspace}
                    initialClassFilter={crossNavPreset?.classFilter || attendancePreset?.centerClass}
                    initialShiftLabel={crossNavPreset?.shiftLabel || attendancePreset?.shiftLabel}
                    initialTeacherId={crossNavPreset?.teacherId}
                    quickAction={studentQuickAction}
                    onOpenDrawer={setDrawerTarget}
                    onCrossNavigate={handleCrossNavigate}
                    onRequestRelogin={() => setShowReloginModal(true)}
                  />
                )}
                {activeTab === 'scores' && (
                  <ScoresAiModule
                    workspace={workspace}
                    siteConfig={siteConfig}
                    initialStudentId={crossNavPreset?.studentId}
                    onRefresh={refreshWorkspace}
                    onOpenDrawer={setDrawerTarget}
                  />
                )}
                {activeTab === 'exams' && (
                  <ExamLibraryModule
                    workspace={workspace}
                    siteConfig={siteConfig}
                    onRefresh={async () => {
                      await Promise.all([refreshWorkspace(), loadBootstrap()]);
                    }}
                  />
                )}
                {activeTab === 'tuition' && showTuitionNav && (
                  <TuitionModule
                    workspace={workspace}
                    siteConfig={siteConfig}
                    initialStudentId={crossNavPreset?.studentId}
                    onRefresh={async () => {
                      await Promise.all([refreshWorkspace(), loadBootstrap()]);
                    }}
                    onOpenDrawer={setDrawerTarget}
                  />
                )}
                {activeTab === 'support' && (
                  <SupportSystemModule workspace={workspace} onRefresh={refreshWorkspace} />
                )}
              </Suspense>
            {/* Right-Edge Docked 2-Level ZPD Backend Admin Manual (Collapsed by default) */}
            <Suspense fallback={null}>
              <ZpdBackendManualDrawer
                activeTab={activeTab}
                onNavigateTab={(tabId) => setActiveTab(tabId as CmsTab)}
              />
            </Suspense>
          </CmsNavigationShell>
        </Suspense>
      )}

      {/* Detailed Grade & School-Level Visibility Modal (Mobile Bottom Sheet / Desktop Dialog) */}
      <ResponsiveSheet
        open={Boolean(showLevelVisModal && currentUser && isTimetableManager(activeRole))}
        onClose={() => setShowLevelVisModal(false)}
        maxWidthClass="sm:max-w-4xl"
        kicker="Điều khiển hiển thị toàn hệ thống · Public / Tạm ẩn"
        title="Cấp học & Khối lớp (Khối 1–12)"
      >
        <Suspense
          fallback={
            <div className="p-6 text-center text-xs text-slate-500">Đang tải điều khiển cấp học...</div>
          }
        >
          <LevelVisibilityControl
            variant="panel"
            visibility={activeLevelVisibility}
            canEdit={isTimetableManager(activeRole)}
            busy={levelVisBusy}
            students={workspace?.students || []}
            timetable={workspace?.timetable || []}
            exams={workspace?.exams || bootstrap.exams || []}
            onChange={handleUpdateLevelVisibility}
          />
        </Suspense>
      </ResponsiveSheet>

      {/* Unified Account Sign-In & New Prospect Registration Sheet */}
      <ResponsiveSheet
        open={showRoleModal}
        onClose={() => setShowRoleModal(false)}
        maxWidthClass="sm:max-w-lg"
        kicker={
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{siteConfig.shortName} · Tài khoản Trung tâm</span>
          </span>
        }
        title={
          authModalTab === 'LOGIN'
            ? 'Đăng nhập hệ thống'
            : 'Đăng ký mới (Phụ huynh / Học sinh)'
        }
      >
        <div className="space-y-5">

            {/* 2-Tab Switcher: Login vs New Prospect Registration */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 border border-slate-200 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setAuthModalTab('LOGIN');
                  setAuthError('');
                }}
                className={`min-h-[40px] px-3 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                  authModalTab === 'LOGIN'
                    ? 'bg-white text-blue-950 shadow-sm border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthModalTab('REGISTER');
                  setAuthError('');
                }}
                className={`min-h-[40px] px-3 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                  authModalTab === 'REGISTER'
                    ? 'bg-white text-blue-950 shadow-sm border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Đăng ký mới (HS / PH)
              </button>
            </div>

            {authModalTab === 'REGISTER' ? (
              <Suspense
                fallback={
                  <div className="p-6 text-center text-xs text-slate-500">
                    Đang mở biểu mẫu đăng ký...
                  </div>
                }
              >
                <ProspectRegistrationPanel
                  courses={bootstrap.courses || []}
                  onSwitchToLogin={() => setAuthModalTab('LOGIN')}
                  onProceedToCoursePurchase={(prospect) => {
                    setShowRoleModal(false);
                    setViewShell('FRONTEND');
                    setFrontendMode('NEW_CUSTOMER');
                    setPrefillProspect({ nonce: Date.now(), prospect });
                    showToast(
                      `Đã điền sẵn thông tin hồ sơ ${prospect.trackingCode} vào biểu mẫu đăng ký khóa học.`,
                    );
                  }}
                />
              </Suspense>
            ) : (
              <>
                {authError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 leading-relaxed">
                    {authError}
                  </div>
                )}

                <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-3.5">
                  <div className="flex items-start gap-3">
                    <BrandLogo size="sm" />
                    <div className="text-xs text-slate-700 space-y-1 min-w-0">
                      <p className="font-bold text-blue-950">Đăng nhập bằng tài khoản Google</p>
                      <p className="text-slate-600 leading-relaxed">
                        Dành cho Giáo viên, Ban Quản trị, Phụ huynh và Học sinh đã được Trung tâm cấp quyền truy cập.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => {
                      handleSignInGmail('AUTO').catch(() => {});
                    }}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>{authBusy ? 'Đang mở xác thực Google...' : 'Tiếp tục với tài khoản Gmail'}</span>
                  </button>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600">
                    Phụ huynh hoặc Học sinh chưa có tài khoản?
                  </span>
                  <button
                    type="button"
                    onClick={() => setAuthModalTab('REGISTER')}
                    className="font-bold text-blue-900 hover:underline cursor-pointer text-left sm:text-right shrink-0"
                  >
                    Đăng ký mới &amp; mua khóa học →
                  </button>
                </div>

                <div className="text-xs text-slate-500 leading-relaxed">
                  Phụ huynh &amp; Học sinh cũng có thể đăng nhập nhanh bằng <strong>Số điện thoại</strong> hoặc <strong>Mã học sinh</strong> trực tiếp tại cổng Phụ huynh / Vào lớp.
                </div>

                {/* Secondary Admin Passcode Fallback (Collapsed by default for clean public UX) */}
                {(!bootstrap.security?.adminPasscodeConfigured || needsAdminClaimSetup || showAdminPasscodeForm) ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!adminLoginPasscode.trim()) return;
                      if (!bootstrap.security?.adminPasscodeConfigured || needsAdminClaimSetup) {
                        void handleClaimFirstAdminPasscode(adminLoginPasscode.trim());
                      } else {
                        void handleAdminPasscodeLogin(adminLoginPasscode.trim());
                      }
                    }}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">
                        {!bootstrap.security?.adminPasscodeConfigured || needsAdminClaimSetup
                          ? 'Thiết lập mật khẩu quản trị lần đầu'
                          : 'Đăng nhập quản trị dự phòng'}
                      </p>
                      {bootstrap.security?.adminPasscodeConfigured && !needsAdminClaimSetup && (
                        <button
                          type="button"
                          onClick={() => setShowAdminPasscodeForm(false)}
                          className="text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Thu gọn
                        </button>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="password"
                        value={adminLoginPasscode}
                        onChange={(e) => setAdminLoginPasscode(e.target.value)}
                        placeholder={
                          !bootstrap.security?.adminPasscodeConfigured || needsAdminClaimSetup
                            ? 'Tạo mật khẩu quản trị (≥ 6 ký tự)'
                            : 'Nhập mật khẩu quản trị...'
                        }
                        className="flex-1 min-h-[44px] px-3 text-base sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                      />
                      <button
                        type="submit"
                        disabled={authBusy || adminLoginPasscode.trim().length < 6}
                        className="min-h-[44px] px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        {!bootstrap.security?.adminPasscodeConfigured || needsAdminClaimSetup
                          ? 'Thiết lập & Vào'
                          : 'Đăng nhập'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="pt-1 border-t border-slate-100 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setShowAdminPasscodeForm(true)}
                      className="min-h-[40px] px-3 text-xs font-medium text-slate-500 hover:text-blue-900 transition-colors cursor-pointer"
                    >
                      Đăng nhập quản trị viên dự phòng
                    </button>
                  </div>
                )}

                {activeAuthPolicy.allowDemoPreview && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200">
                    <p className="text-xs font-semibold text-slate-500">
                      Hoặc trải nghiệm nhanh giao diện theo vai trò (vai trò nội bộ yêu cầu mã quản trị):
                    </p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {[
                    { role: 'MANAGER' as UserRole, label: 'Người quản lý', desc: 'Yêu cầu mã quản trị · TKB, GV & HS' },
                    { role: 'TEACHER' as UserRole, label: 'Giáo viên', desc: 'Yêu cầu mã quản trị · Lịch & Điểm danh' },
                    { role: 'PARENT' as UserRole, label: 'Phụ huynh', desc: 'Xem thử TKB, Học bạ & Học phí' },
                    { role: 'STUDENT' as UserRole, label: 'Học sinh', desc: 'Xem thử TKB lớp, Đề thi & AI chấm' },
                  ].map((item) => (
                    <button
                      key={item.role}
                      type="button"
                      disabled={authBusy}
                      onClick={() => {
                        if (item.role === 'MANAGER' || item.role === 'TEACHER') {
                          setPendingStaffPreviewRole(item.role);
                          setAuthError('');
                        } else {
                          setPendingStaffPreviewRole(null);
                          void signInPreviewRole(item.role);
                        }
                      }}
                      className={`text-left p-3 border rounded-lg cursor-pointer ${
                        pendingStaffPreviewRole === item.role
                          ? 'border-blue-900 bg-blue-50/70'
                          : 'border-slate-200 hover:border-blue-900 hover:bg-blue-50/40'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-950">{item.label}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{item.desc}</p>
                    </button>
                  ))}
                </div>

                {pendingStaffPreviewRole && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!staffPasscodeInput.trim()) return;
                      if (needsAdminClaimSetup) {
                        void handleClaimFirstAdminPasscode(staffPasscodeInput.trim());
                      } else {
                        void signInPreviewRole(pendingStaffPreviewRole, staffPasscodeInput.trim());
                      }
                    }}
                    className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2"
                  >
                    <p className="text-[11px] font-semibold text-slate-700">
                      {needsAdminClaimSetup
                        ? 'Thiết lập mật khẩu Quản trị lần đầu (tối thiểu 6 ký tự):'
                        : `Nhập mật khẩu Quản trị viên để vào phiên ${roleLabel(pendingStaffPreviewRole, 'vi')}:`}
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={staffPasscodeInput}
                        onChange={(e) => setStaffPasscodeInput(e.target.value)}
                        placeholder={needsAdminClaimSetup ? 'Tạo mật khẩu mới (≥ 6 ký tự)' : 'Mật khẩu Quản trị viên'}
                        className="flex-1 h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                      />
                      <button
                        type="submit"
                        disabled={authBusy || staffPasscodeInput.trim().length < 4}
                        className="h-9 px-3.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        {needsAdminClaimSetup ? 'Thiết lập & Vào' : 'Xác nhận'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
              </>
            )}
        </div>
      </ResponsiveSheet>

      {/* Real-Time Notifications Slide-Over */}
      {showNotifDrawer && workspace && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowNotifDrawer(false)} />
          <div className="relative w-full max-w-md bg-white h-full border-l border-slate-200 z-10 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-950">Trung tâm Thông báo đẩy</h2>
                <p className="text-xs text-slate-500">Đồng bộ App · Zalo Phụ huynh · Email</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReadAllNotifications}
                  className="text-xs font-semibold text-blue-900 hover:underline cursor-pointer"
                >
                  Đánh dấu đã đọc
                </button>
                <button type="button" onClick={() => setShowNotifDrawer(false)} className="cursor-pointer">
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {workspace.notifications.map((n) => (
                <div key={n.id} className={`p-4 space-y-1 ${n.read ? 'bg-white' : 'bg-blue-50/40'}`}>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-semibold text-blue-900">Kênh: {n.channel}</span>
                    <span className="font-mono-num">{n.createdAt}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-950">{n.title}</p>
                  <p className="text-xs text-slate-600 leading-relaxed">{n.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Account Notification Preferences Modal (Zalo / Email / Facebook / Web) */}
      {currentUser && showNotifPrefsModal && (
        <Suspense fallback={null}>
          <NotificationPrefsModal
            open={showNotifPrefsModal}
            onClose={() => setShowNotifPrefsModal(false)}
            initialPref={workspace?.myNotificationPref}
            onSaved={() => {
              refreshWorkspace();
              showToast('Đã lưu cài đặt nhận nhắc lịch trước ca học.');
            }}
          />
        </Suspense>
      )}

      {/* Live T-10m Pre-Class Reminder Floating Alert */}
      {upcomingAlert && currentUser && (
        <div className="fixed bottom-4 left-4 z-50 max-w-md w-[calc(100vw-2rem)] bg-white border-2 border-amber-400 rounded-xl p-4 shadow-xl space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-amber-800 font-mono-num">
                  Sắp vào lớp sau {formatCountdownSeconds(upcomingAlert.secondsLeft)}
                </p>
                <p className="text-sm font-bold text-slate-950 truncate">
                  {upcomingAlert.subject} · {upcomingAlert.centerClass}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  <strong className="font-mono-num text-blue-950">
                    {formatRoomDisplay(upcomingAlert.room)}
                  </strong>{' '}
                  · {upcomingAlert.teacherName} ({upcomingAlert.timeRange})
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                dismissedAlertSlotsRef.current.add(upcomingAlert.slotId);
                setUpcomingAlert(null);
              }}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              aria-label="Đóng nhắc lịch"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowNotifPrefsModal(true)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cài đặt kênh nhắc
            </button>
            <button
              type="button"
              onClick={() => {
                setFrontendMode('TEACHER_STUDENT');
                setViewShell('FRONTEND');
                dismissedAlertSlotsRef.current.add(upcomingAlert.slotId);
                setUpcomingAlert(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <DoorOpen className="w-3.5 h-3.5" />
              <span>Vào lớp nhanh</span>
            </button>
          </div>
        </div>
      )}

      {/* Contextual In-Place Re-Login Modal (Preserves Active CMS Forms & Tabs) */}
      <ContextualReloginModal
        open={showReloginModal}
        user={currentUser}
        reason={sessionExpiredReason}
        allowDemoPreview={activeAuthPolicy.allowDemoPreview}
        onClose={() => setShowReloginModal(false)}
        onGoogleRelogin={async () => {
          const silentOk = await attemptSilentSessionRecovery();
          if (silentOk) {
            await refreshWorkspace();
            return true;
          }
          await handleSignInGmail('AUTO');
          setSessionExpiredReason(null);
          return true;
        }}
        onDemoRoleRelogin={
          activeAuthPolicy.allowDemoPreview && currentUser
            ? async () => {
                await signInPreviewRole(currentUser.role);
                setSessionExpiredReason(null);
                return true;
              }
            : undefined
        }
        onSwitchToFullLogin={() => setShowRoleModal(true)}
      />

      {/* Cross-Entity Quick-Inspect & Inline-Edit Slide-Over Drawer */}
      {workspace && drawerTarget && (
        <Suspense fallback={null}>
          <EntityQuickDrawer
            target={drawerTarget}
            workspace={workspace}
            indexes={workspaceIndexes}
            canEdit={
              isAdminOrSuper(activeRole) || activeRole === 'MANAGER'
            }
            canSeeFinance={canManageFinance(activeRole)}
            onClose={() => setDrawerTarget(null)}
            onSaved={refreshWorkspace}
            onCrossNavigate={handleCrossNavigate}
            onOpenQrCard={(st) => setDrawerQrStudent(st)}
            onRequestRelogin={() => setShowReloginModal(true)}
          />
        </Suspense>
      )}

      {/* Quick QR Modal triggered from EntityQuickDrawer */}
      {workspace && drawerQrStudent && (
        <Suspense fallback={null}>
          <StudentQrCardModal
            student={drawerQrStudent}
            allStudents={workspace.students}
            canManage={isAdminOrSuper(activeRole)}
            siteConfig={siteConfig}
            onClose={() => setDrawerQrStudent(null)}
            onRotated={async () => {
              await refreshWorkspace();
              showToast('Đã cấp lại Mã QR động mới cho học sinh.');
            }}
          />
        </Suspense>
      )}

      {/* Offline Network Status Indicator */}
      <OfflineIndicator />

      {/* Unified Multi-State Toast Queue (Bottom-nav safe on mobile) */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Global Official Nhân Trí NT Logo Watermark for Direct Browser Printing (Ctrl+P) */}
      <div
        aria-hidden="true"
        className="hidden print:flex fixed inset-0 pointer-events-none select-none z-0 flex-col items-center justify-center overflow-hidden"
      >
        <img
          src={BRAND_LOGO_URL}
          alt=""
          className="w-80 h-80 object-contain opacity-[0.065] -rotate-12"
        />
        <span className="mt-2 text-lg font-extrabold tracking-[0.22em] text-blue-900 opacity-[0.055] -rotate-12 uppercase">
          NHÂN TRÍ · DAYTHEMNHANTRI.COM
        </span>
      </div>
    </>
  );
}
