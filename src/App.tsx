import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  BellRing,
  Check,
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
  NationalExam,
  SiteConfig,
  Student,
  TimetableSlot,
  UserRole,
} from './types';
import {
  ADMIN_EMAIL,
  ADMIN_EMAIL_SECONDARY,
  auth,
  signInWithGmailPopup,
  signOutGmail,
  SUPER_ADMIN_EMAIL,
} from './lib/firebase';
import { BrandLogo } from './components/BrandLogo';
import {
  DEFAULT_SITE_CONFIG,
  ensureUserProfileFromGmail,
  readCloudLiveMeta,
  readLiveDatabaseFromFirestore,
  saveCourseToFirestore,
  saveSiteConfigPatch,
  subscribeCourses,
  subscribePublicExams,
  subscribePublicTimetable,
  subscribeSiteConfig,
  syncLiveWorkspaceToFirestore,
} from './lib/firestoreStore';
import { DEFAULT_AUTH_POLICY } from './lib/identityPolicy';
import {
  apiRequest,
  canManageFinance,
  isAdminOrSuper,
  isSuperAdminRole,
  isTimetableManager,
  registerSilentSessionRefresher,
  roleLabel,
  setAuthToken,
  subscribeSessionExpired,
  type BootstrapPayload,
  type WorkspacePayload,
} from './lib/api';
import {
  DEFAULT_LEVEL_VISIBILITY,
  formatLevelVisibilitySummary,
  sanitizeLevelVisibility,
} from './lib/gradeLevelConfig';
import { buildWorkspaceIndexes } from './lib/workspaceIntegrity';
import { FrontendPortal } from './components/FrontendPortal';
import { LevelVisibilityControl } from './components/LevelVisibilityControl';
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

export default function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapPayload | null>(null);
  const [bootstrapError, setBootstrapError] = useState('');
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [liveCourses, setLiveCourses] = useState<CoursePackage[]>([]);
  const [liveTimetable, setLiveTimetable] = useState<TimetableSlot[]>([]);
  const [liveExams, setLiveExams] = useState<NationalExam[]>([]);

  // Detect explicit /admin or /?view=frontend route intent
  const routeIntentRef = useRef<{ isAdminPath: boolean; forceFrontend: boolean }>({
    isAdminPath:
      typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/admin',
    forceFrontend:
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('view') === 'frontend',
  });

  // Default Frontend Display Mode: Always New Customer (Khách hàng mới) on initial visit
  const [frontendMode, setFrontendMode] = useState<FrontendMode>('NEW_CUSTOMER');

  const [viewShell, setViewShell] = useState<'FRONTEND' | 'CMS'>('FRONTEND');
  const [activeTab, setActiveTab] = useState<CmsTab>('overview');
  const [lang, setLang] = useState<Language>('vi');

  // Authenticated Gmail / Session user
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [showRoleModal, setShowRoleModal] = useState(
    () => routeIntentRef.current.isAdminPath && !routeIntentRef.current.forceFrontend,
  );
  const [pendingStaffPreviewRole, setPendingStaffPreviewRole] = useState<UserRole | null>(null);
  const [staffPasscodeInput, setStaffPasscodeInput] = useState('');
  const [adminLoginPasscode, setAdminLoginPasscode] = useState('');
  const [needsAdminClaimSetup, setNeedsAdminClaimSetup] = useState(false);
  const cloudHydratedRef = useRef(false);
  const lastCloudSyncedVersionRef = useRef<number>(0);

  // 1-Click Visual Inline Editing State (SuperAdmin & Admin only)
  const [editMode, setEditMode] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const toastTimerRef = useRef<number | null>(null);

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
  const [activeReceiptToken, setActiveReceiptToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('receipt');
    return raw ? raw.trim() : null;
  });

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

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage('');
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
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
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('qr');
      url.searchParams.delete('report');
      url.searchParams.delete('receipt');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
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
                body: `Phòng ${snapshot.nextSlot.room} · Lớp ${snapshot.nextSlot.centerClass} · ${snapshot.nextSlot.teacherName} (${snapshot.nextSlot.timeRange})`,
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

  const bootstrapFallbackRef = useRef<{
    courses: CoursePackage[];
    exams: NationalExam[];
    timetable: TimetableSlot[];
  }>({ courses: [], exams: [], timetable: [] });

  const loadBootstrap = useCallback(async () => {
    setBootstrapError('');
    try {
      const data = await apiRequest<BootstrapPayload>('/api/v1/bootstrap');
      bootstrapFallbackRef.current = {
        courses: data.courses || [],
        exams: data.exams || [],
        timetable: data.timetable || [],
      };
      setBootstrap(data);
      setLiveCourses((prev) => (prev.length > 0 ? prev : data.courses));
    } catch (err: unknown) {
      setBootstrapError(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối máy chủ Trung Tâm Nhân Trí. Vui lòng thử lại.',
      );
    }
  }, []);

  const refreshWorkspace = useCallback(async () => {
    try {
      const data = await apiRequest<WorkspacePayload>('/api/v1/workspace');
      setWorkspace(data);
    } catch {
      // ignore if session expired
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  // Subscribe to live Firestore SiteConfig (keep guest landing strictly on NEW_CUSTOMER)
  useEffect(() => {
    const unsub = subscribeSiteConfig((cfg) => {
      setSiteConfig((prev) => ({
        ...prev,
        ...cfg,
        ...(bootstrap?.siteConfigOverrides || {}),
      }));
      if (cfg.seoTitle) {
        document.title = cfg.seoTitle;
      }
    });
    return () => unsub();
  }, [bootstrap?.siteConfigOverrides]);

  useEffect(() => {
    if (bootstrap?.siteConfigOverrides) {
      setSiteConfig((prev) => ({ ...prev, ...bootstrap.siteConfigOverrides }));
    }
  }, [bootstrap?.siteConfigOverrides]);

  const bootstrapReady = Boolean(bootstrap);

  // Subscribe to live Firestore Courses & Exams (public catalog — stable across bootstrap refreshes)
  useEffect(() => {
    if (!bootstrapReady) return;
    const unsubCourses = subscribeCourses(bootstrapFallbackRef.current.courses, setLiveCourses);
    const unsubExams = subscribePublicExams(bootstrapFallbackRef.current.exams, setLiveExams);
    return () => {
      unsubCourses();
      unsubExams();
    };
  }, [bootstrapReady]);

  // Subscribe to Firestore timetable ONLY when authenticated (strict privacy for guests)
  useEffect(() => {
    if (!bootstrapReady || !currentUser) {
      setLiveTimetable([]);
      return;
    }
    const unsubTimetable = subscribePublicTimetable(
      bootstrapFallbackRef.current.timetable,
      setLiveTimetable,
      true,
    );
    return () => unsubTimetable();
  }, [bootstrapReady, currentUser]);

  const mergedBootstrap = useMemo<BootstrapPayload | null>(() => {
    if (!bootstrap) return null;
    return {
      ...bootstrap,
      courses: liveCourses.length > 0 ? liveCourses : bootstrap.courses,
      timetable: liveTimetable.length > 0 ? liveTimetable : bootstrap.timetable,
      exams: liveExams.length > 0 ? liveExams : bootstrap.exams,
    };
  }, [bootstrap, liveCourses, liveTimetable, liveExams]);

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

  // Memoized O(1) relational indexes across Teachers, Students, Timetable, Scores, Tuition
  const workspaceIndexes = useMemo(
    () => (workspace ? buildWorkspaceIndexes(workspace) : null),
    [workspace],
  );

  // Automatic Live Cloud Firestore Hydration & Continuous Background Persistence (Verified Admin Gmail)
  useEffect(() => {
    if (
      !bootstrap ||
      !workspace ||
      !currentUser ||
      currentUser.authProvider !== 'GOOGLE_FIREBASE' ||
      !isAdminOrSuper(currentUser.role)
    ) {
      return;
    }

    const currentVersion = workspace.stateVersion || 1;
    const isLocalOperationalEmpty =
      workspace.students.length === 0 &&
      workspace.teachers.length === 0 &&
      workspace.timetable.length === 0;

    if (!cloudHydratedRef.current) {
      cloudHydratedRef.current = true;
      lastCloudSyncedVersionRef.current = currentVersion;
      if (isLocalOperationalEmpty) {
        void (async () => {
          const meta = await readCloudLiveMeta();
          if (
            meta &&
            (meta.counts.students > 0 ||
              meta.counts.teachers > 0 ||
              meta.counts.timetable > 0 ||
              meta.counts.scores > 0)
          ) {
            const cloudData = await readLiveDatabaseFromFirestore();
            const res = await apiRequest<{ hydrated: boolean; applied: string[]; stateVersion?: number }>(
              '/api/v1/system/hydrate-from-cloud',
              {
                method: 'POST',
                body: JSON.stringify(cloudData),
              },
            );
            if (res.hydrated) {
              if (res.stateVersion) {
                lastCloudSyncedVersionRef.current = res.stateVersion;
              }
              await Promise.all([loadBootstrap(), refreshWorkspace()]);
              showToast(`Đã tự động đồng bộ dữ liệu chính thức từ Cloud Firestore (${res.applied.length} bảng).`);
            }
          }
        })().catch(() => {});
      }
      return;
    }

    if (currentVersion <= lastCloudSyncedVersionRef.current) return;

    const timer = window.setTimeout(() => {
      lastCloudSyncedVersionRef.current = currentVersion;
      void syncLiveWorkspaceToFirestore(workspace, bootstrap, siteConfig, currentUser.email).catch(
        (err) => {
          console.warn('Background Cloud Firestore sync deferred:', err);
        },
      );
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [bootstrap, workspace, currentUser, siteConfig, loadBootstrap, refreshWorkspace, showToast]);

  // Guard against duplicate bridge calls when interactive popup login is active
  const interactiveAuthInFlightRef = useRef(false);

  // Silent single-flight Firebase session recovery (prevents 401 interruption on server restart)
  const attemptSilentSessionRecovery = useCallback(async (): Promise<string | null> => {
    const fbUser = auth.currentUser;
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
      ensureUserProfileFromGmail(fbUser).catch(() => {});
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

  // Subscribe to Firebase Auth state (passive background Gmail session restore — never locks login button)
  useEffect(() => {
    let cancelled = false;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser || interactiveAuthInFlightRef.current) {
        return;
      }
      try {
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
              setActiveTab(resolvedUser.role === 'TEACHER' ? 'teacher-portal' : 'overview');
              setViewShell('CMS');
            } else if (routeIntentRef.current.forceFrontend) {
              setViewShell('FRONTEND');
            }
          }
          ensureUserProfileFromGmail(fbUser).catch(() => {});
        }
      } catch (err) {
        console.error('Firebase auth sync error:', err);
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  async function handleSignInGmail(
    portalIntent: 'PARENT' | 'STUDENT' | 'TEACHER' | 'AUTO' = 'AUTO',
    studentId?: string,
  ): Promise<StudentLoginResult | void> {
    if (interactiveAuthInFlightRef.current) return;
    interactiveAuthInFlightRef.current = true;
    setAuthBusy(true);
    setAuthError('');
    try {
      const fbUser =
        studentId && auth.currentUser ? auth.currentUser : (await signInWithGmailPopup()).user;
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

      // Sync Firestore profile non-blocking in the background
      ensureUserProfileFromGmail(fbUser).catch(() => {});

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
        setActiveTab('overview');
        setViewShell('CMS');
      } else if (resolvedUser.role === 'TEACHER') {
        setActiveTab('teacher-portal');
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
    setLevelVisBusy(true);
    try {
      const res = await apiRequest<{
        levelVisibility: EducationLevelVisibilityConfig;
        summary?: string;
      }>('/api/v1/system/level-visibility', {
        method: 'PATCH',
        body: JSON.stringify(nextVis),
      });
      const savedVis = sanitizeLevelVisibility(res.levelVisibility);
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
      setWorkspace((prev) => (prev ? { ...prev, levelVisibility: savedVis } : prev));
      await Promise.all([loadBootstrap(), refreshWorkspace()]);
      showToast(`Đã cập nhật hiển thị cấp học: ${res.summary || formatLevelVisibilitySummary(savedVis)}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái hiển thị cấp học.');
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
      setActiveTab('overview');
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
      showToast('Đã thiết lập mật khẩu Quản trị viên và vào hệ thống CMS.');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Không thể thiết lập mật khẩu quản trị.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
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
    cloudHydratedRef.current = false;
    lastCloudSyncedVersionRef.current = 0;
    showToast('Đã đăng xuất an toàn.');
  }

  async function handleQuickSaveConfig(patch: Partial<SiteConfig>) {
    if (!currentUser || !isAdminOrSuper(currentUser.role)) return;
    const saved = await saveSiteConfigPatch(
      siteConfig,
      patch,
      currentUser.email,
      isSuperAdminRole(currentUser.role),
      { syncFirestore: currentUser.authProvider === 'GOOGLE_FIREBASE' },
    );
    setSiteConfig(saved);
    await loadBootstrap();
    showToast(
      currentUser.authProvider === 'GOOGLE_FIREBASE'
        ? 'Đã lưu thay đổi vào Cơ sở dữ liệu & Cloud Firestore.'
        : 'Đã lưu thay đổi vào Cơ sở dữ liệu chính thức.',
    );
  }

  async function handleQuickSaveCourse(updatedCourse: CoursePackage) {
    if (!currentUser || !isAdminOrSuper(currentUser.role)) return;
    await saveCourseToFirestore(updatedCourse, {
      syncFirestore: currentUser.authProvider === 'GOOGLE_FIREBASE',
    });
    setLiveCourses((prev) => prev.map((c) => (c.id === updatedCourse.id ? updatedCourse : c)));
    await loadBootstrap();
    showToast(`Đã lưu khóa học "${updatedCourse.title}" vào Cơ sở dữ liệu.`);
  }

  async function handleReadAllNotifications() {
    await apiRequest('/api/v1/notifications/read-all', { method: 'POST' });
    await refreshWorkspace();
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

  if (!bootstrap) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3 max-w-md">
          <div className="flex justify-center">
            <BrandLogo size="lg" />
          </div>
          {bootstrapError ? (
            <>
              <p className="text-sm font-bold text-slate-900">
                Chưa thể tải dữ liệu Trung Tâm Nhân Trí
              </p>
              <p className="text-xs text-slate-600">{bootstrapError}</p>
              <button
                type="button"
                onClick={() => {
                  void loadBootstrap();
                }}
                className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                Thử kết nối lại ngay
              </button>
            </>
          ) : (
            <p className="text-sm font-semibold text-slate-900">
              Đang khởi tạo daythemnhantri.com...
            </p>
          )}
        </div>
      </div>
    );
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

  return (
    <>
      {viewShell === 'FRONTEND' || !workspace || !currentUser ? (
        <FrontendPortal
          bootstrap={mergedBootstrap || bootstrap}
          workspace={workspace}
          siteConfig={siteConfig}
          authPolicy={activeAuthPolicy}
          levelVisibility={activeLevelVisibility}
          courses={liveCourses.length > 0 ? liveCourses : bootstrap.courses}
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
          onOpenRoleModal={() => setShowRoleModal(true)}
          onOpenCms={(tab) => {
            if (tab) setActiveTab(tab as CmsTab);
            setViewShell('CMS');
            if (!workspace && currentUser) {
              void refreshWorkspace();
            }
          }}
          onOpenNotificationPrefs={currentUser ? () => setShowNotifPrefsModal(true) : undefined}
          onJumpToAttendance={handleJumpToAttendance}
          authBusy={authBusy}
        />
      ) : (
        <Suspense
          fallback={
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-xs text-slate-500">
              Đang mở không gian quản trị Nhân Trí CMS...
            </div>
          }
        >
          <CmsNavigationShell
            currentUser={currentUser}
            workspace={workspace}
            siteConfig={siteConfig}
            lang={lang}
            activeTab={activeTab}
            activeLevelVisibility={activeLevelVisibility}
            levelVisBusy={levelVisBusy}
            unreadCount={unreadCount}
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
              <Suspense
                fallback={
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
                    Đang tải phân hệ quản trị...
                  </div>
                }
              >
                {activeTab === 'overview' && (
                  <CmsOverview
                    workspace={workspace}
                    onNavigate={(t) => setActiveTab(t as CmsTab)}
                    onJumpToAttendance={handleJumpToAttendance}
                    onOpenNotificationPrefs={() => setShowNotifPrefsModal(true)}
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
                    courses={liveCourses.length > 0 ? liveCourses : bootstrap.courses}
                    bootstrap={mergedBootstrap || bootstrap}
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
                    onRefresh={refreshWorkspace}
                  />
                )}
                {activeTab === 'tuition' && showTuitionNav && (
                  <TuitionModule
                    workspace={workspace}
                    siteConfig={siteConfig}
                    initialStudentId={crossNavPreset?.studentId}
                    onRefresh={refreshWorkspace}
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

      {/* Detailed Grade & School-Level Visibility Modal (accessible from any CMS tab) */}
      {showLevelVisModal && currentUser && isTimetableManager(activeRole) && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-blue-900">
                  Điều khiển hiển thị toàn hệ thống · Public / Tạm ẩn
                </p>
                <h2 className="text-lg font-extrabold text-slate-950">
                  Cấp học &amp; Khối lớp (Khối 1–12)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowLevelVisModal(false)}
                aria-label="Đóng cửa sổ cấu hình hiển thị cấp học"
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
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
          </div>
        </div>
      )}

      {/* Gmail Sign-In & Role Preview Modal */}
      {showRoleModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-blue-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Đăng nhập Gmail &amp; Phân quyền RBAC · {siteConfig.domain}</span>
                </p>
                <h2 className="text-lg font-bold text-slate-950 mt-0.5">
                  Đăng nhập tài khoản Trung Tâm Nhân Trí
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowRoleModal(false)}
                className="text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {authError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                {authError}
              </div>
            )}

            <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-3">
              <div className="flex items-start gap-3">
                <BrandLogo size="sm" />
                <div className="text-xs text-slate-700 space-y-1 min-w-0">
                  <p className="font-bold text-blue-950">Đăng nhập chính thức bằng Gmail (Firebase Auth)</p>
                  <p className="truncate">
                    SuperAdmin: <span className="font-mono-num font-semibold">{SUPER_ADMIN_EMAIL}</span>
                  </p>
                  <p className="truncate">
                    Admin Vận hành: <span className="font-mono-num font-semibold">{ADMIN_EMAIL}</span>
                  </p>
                  <p className="truncate">
                    Admin Vận hành 2: <span className="font-mono-num font-semibold">{ADMIN_EMAIL_SECONDARY}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => {
                  handleSignInGmail('AUTO').catch(() => {});
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{authBusy ? 'Đang mở xác thực Google...' : 'Tiếp tục với tài khoản Gmail'}</span>
              </button>
            </div>

            {/* Official Production Admin Passcode Sign-In (Works independently of Demo Mode) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!adminLoginPasscode.trim()) return;
                if (!bootstrap.security.adminPasscodeConfigured || needsAdminClaimSetup) {
                  void handleClaimFirstAdminPasscode(adminLoginPasscode.trim());
                } else {
                  void handleAdminPasscodeLogin(adminLoginPasscode.trim());
                }
              }}
              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
            >
              <p className="text-xs font-bold text-slate-900">
                {!bootstrap.security.adminPasscodeConfigured || needsAdminClaimSetup
                  ? 'Thiết lập Mật khẩu Quản trị viên lần đầu (dự phòng khi không dùng Gmail)'
                  : 'Đăng nhập Quản trị viên bằng Mật khẩu nội bộ'}
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={adminLoginPasscode}
                  onChange={(e) => setAdminLoginPasscode(e.target.value)}
                  placeholder={
                    !bootstrap.security.adminPasscodeConfigured || needsAdminClaimSetup
                      ? 'Tạo mật khẩu quản trị (≥ 6 ký tự)'
                      : 'Nhập mật khẩu Quản trị viên...'
                  }
                  className="flex-1 h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                />
                <button
                  type="submit"
                  disabled={authBusy || adminLoginPasscode.trim().length < 6}
                  className="h-9 px-3.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {!bootstrap.security.adminPasscodeConfigured || needsAdminClaimSetup
                    ? 'Thiết lập & Vào'
                    : 'Đăng nhập Admin'}
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Phụ huynh &amp; Học sinh vui lòng đăng nhập trực tiếp tại cổng Phụ huynh / Cổng Học sinh bằng SĐT, Mã HS hoặc Gmail đã đăng ký.
              </p>
            </form>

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
          </div>
        </div>
      )}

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
                  Phòng <strong className="font-mono-num text-blue-950">{upcomingAlert.room}</strong> ·{' '}
                  {upcomingAlert.teacherName} ({upcomingAlert.timeRange})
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

      {/* Subtle Toast Confirmation */}
      {toastMessage && (
        <div className="fixed top-20 right-4 z-50 bg-slate-950 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2 border border-slate-800">
          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  );
}
