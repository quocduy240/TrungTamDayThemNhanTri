import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  Award,
  BellRing,
  BookOpenCheck,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  Download,
  GraduationCap,
  Link2,
  LogOut,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Sun,
  Tag,
} from 'lucide-react';
import type {
  AuthPolicy,
  AuthUser,
  Language,
  NationalExam,
  SiteConfig,
  TimetableSlot,
  UserRole,
  VisionAnalysisMode,
} from '../../types';
import {
  apiRequest,
  buildZaloReportText,
  downloadStudentIcs,
  roleLabel,
  type BootstrapPayload,
  type WorkspacePayload,
} from '../../lib/api';
import { findFamilyForStudent } from '../../lib/tuitionCalculator';
import type { SeasonKey, SeasonVisualTheme, SeasonalThemeConfig } from '../../lib/seasonalThemeEngine';
import { InlineEditable } from '../InlineEditable';
import { ModuleQuickGuideBar } from '../ModuleQuickGuideBar';
import { ParentAuthGate, type StudentLoginResult } from '../PortalAuthGates';
import {
  ParentPortalFeatureShowcase,
  PortalSeasonalBackdropMotif,
  PortalSeasonalTopBar,
} from '../PortalModeVisualEnhancements';
import { ParentTodayStatusDashboard } from '../RolePortalWidgets';
import { StudentProgressStreakCard } from '../SmartLearningRetentionWidgets';
import { UnifiedStudent360Timeline } from '../Sync360HubWidgets';
import { ParentTuitionTabPanel } from './ParentTuitionTabPanel';

const SchoolGradebookAppView = lazy(() =>
  import('../SchoolGradebookAppView').then((m) => ({ default: m.SchoolGradebookAppView })),
);
const LiveSyncTimetableHub = lazy(() =>
  import('../LiveSyncTimetableHub').then((m) => ({ default: m.LiveSyncTimetableHub })),
);
const StudentSmartScorePortal = lazy(() =>
  import('../StudentSmartScorePortal').then((m) => ({ default: m.StudentSmartScorePortal })),
);
const PortalNotebookLabelModal = lazy(() =>
  import('./PortalNotebookLabelModal').then((m) => ({ default: m.PortalNotebookLabelModal })),
);
const ParentAchievementCardModal = lazy(() =>
  import('./ParentAchievementCardModal').then((m) => ({ default: m.ParentAchievementCardModal })),
);
const UnifiedStudentScheduleHub = lazy(() =>
  import('../UnifiedStudentScheduleHub').then((m) => ({ default: m.UnifiedStudentScheduleHub })),
);

export type ParentPortalTab = 'TODAY' | 'GRADEBOOK' | 'TIMETABLE' | 'TUITION';

export interface ParentPortalViewProps {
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
  onQuickSaveConfig: (patch: Partial<SiteConfig>) => Promise<void>;
  onLinkStudent?: (linkCode: string, verifySecret?: string) => Promise<{ studentName: string }>;
  onRefreshWorkspace?: () => Promise<void>;
  onParentPhoneLogin: (phone: string, secret: string) => Promise<void>;
  onSignInGmail: (
    intent?: 'PARENT' | 'STUDENT' | 'TEACHER' | 'AUTO',
    studentId?: string,
  ) => Promise<StudentLoginResult | void>;
  onQuickPreviewRole?: (role: UserRole) => Promise<void>;
  onLogout: () => Promise<void>;
  onOpenRoleModal: () => void;
  onOpenCms: (tab?: string) => void;
  onOpenNotificationPrefs?: () => void;
  onOpenCameraIntake: (mode: VisionAnalysisMode) => void;
  onOpenPrintDoc: (doc: { title: string; fileName: string; html: string }) => void;
  fanpageFeedSection: React.ReactNode;
}

export const ParentPortalView: React.FC<ParentPortalViewProps> = ({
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
  onQuickSaveConfig,
  onLinkStudent,
  onRefreshWorkspace,
  onParentPhoneLogin,
  onSignInGmail,
  onQuickPreviewRole,
  onLogout,
  onOpenRoleModal,
  onOpenCms,
  onOpenNotificationPrefs,
  onOpenCameraIntake,
  onOpenPrintDoc,
  fanpageFeedSection,
}) => {
  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const [parentTab, setParentTab] = useState<ParentPortalTab>('TODAY');
  const [linkFormOverride, setLinkFormOverride] = useState<boolean | null>(null);
  const [linkCodeInput, setLinkCodeInput] = useState('');
  const [linkSecretInput, setLinkSecretInput] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkNotice, setLinkNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [zaloCopied, setZaloCopied] = useState(false);
  const [digestBusy, setDigestBusy] = useState(false);
  const [digestStatusMsg, setDigestStatusMsg] = useState('');
  const [digestUrl, setDigestUrl] = useState('');
  const [showLabelModal, setShowLabelModal] = useState(false);
  const [showAchievementModal, setShowAchievementModal] = useState(false);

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
      return list.length <= 5 ? list : [];
    }
    return [];
  }, [workspace, currentUser]);

  const isLinkFormOpen = linkFormOverride !== null ? linkFormOverride : parentStudents.length === 0;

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
      setLinkFormOverride(false);
    } catch (err: unknown) {
      setLinkNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Mã liên kết chưa hợp lệ.',
      });
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleIssueWeeklyDigest() {
    if (!focusedStudent) return;
    setDigestBusy(true);
    setDigestStatusMsg('');
    try {
      const res = await apiRequest<{ ok: boolean; url: string; zaloText: string }>(
        '/api/v1/digest/issue',
        {
          method: 'POST',
          body: JSON.stringify({ studentId: focusedStudent.id }),
        },
      );
      setDigestUrl(res.url);
      await navigator.clipboard?.writeText(res.url);
      setDigestStatusMsg(`Đã chép link Sổ liên lạc tuần bảo mật (hiệu lực 14 ngày): ${res.url}`);
    } catch (err) {
      setDigestStatusMsg(
        err instanceof Error ? err.message : 'Chưa tạo được link Sổ liên lạc tuần.',
      );
    } finally {
      setDigestBusy(false);
    }
  }

  function handleCopyZaloReport() {
    if (!focusedStudent || !workspace) return;
    const txt = buildZaloReportText(
      focusedStudent,
      workspace.scores,
      workspace.timetable,
      workspace.attendance,
    );
    navigator.clipboard?.writeText(txt);
    setZaloCopied(true);
    window.setTimeout(() => setZaloCopied(false), 2500);
  }

  async function handlePrintReportCard() {
    if (!focusedStudent) return;
    const { buildReportCardDocumentHtml } = await import('../../lib/brandedDocumentExporter');
    onOpenPrintDoc({
      title: `Học bạ Online — ${focusedStudent.fullName}`,
      fileName: `HocBa_NhanTri_${focusedStudent.code}.html`,
      html: buildReportCardDocumentHtml({
        student: focusedStudent,
        scores: focusedScores,
        siteConfig,
      }),
    });
  }

  const parentTabs: { id: ParentPortalTab; label: string; icon: React.ReactNode; badge?: string }[] = [
    { id: 'TODAY', label: 'Hôm nay', icon: <Sun className="w-4 h-4 shrink-0" /> },
    { id: 'GRADEBOOK', label: 'Học bạ & Điểm', icon: <BookOpenCheck className="w-4 h-4 shrink-0" /> },
    { id: 'TIMETABLE', label: 'Thời khóa biểu', icon: <CalendarDays className="w-4 h-4 shrink-0" /> },
    {
      id: 'TUITION',
      label: 'Học phí & VietQR',
      icon: <CreditCard className="w-4 h-4 shrink-0" />,
      badge: familyBillingSummary.totalRemaining > 0 ? '!' : undefined,
    },
  ];

  const isAuthenticatedParent = Boolean(workspace && currentUser && currentUser.role !== 'STUDENT');

  return (
    <main>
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
            shareTitle={`${siteConfig.centerName} — Cổng Phụ huynh`}
            shareText={siteConfig.heroSubtitleParent}
            zaloUrl={zaloUrl}
          />

          {!isAuthenticatedParent && (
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
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>Lịch học đồng bộ</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>VietQR minh bạch</span>
              </div>
            </div>
          )}

          {!isAuthenticatedParent || !workspace || !currentUser ? (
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
            <div className="space-y-4">
              {/* Compact session header */}
              <div className="bg-blue-50/80 border border-blue-200/80 rounded-2xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-slate-800">
                  <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
                  <span>
                    Cổng Phụ huynh: <strong>{currentUser.name}</strong> ·{' '}
                    <span className="font-semibold text-blue-900">
                      {roleLabel(currentUser.role, lang)}
                    </span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenNotificationPrefs && (
                    <button
                      type="button"
                      onClick={onOpenNotificationPrefs}
                      className="min-h-[44px] px-2.5 inline-flex items-center gap-1.5 font-semibold text-amber-800 hover:bg-amber-100/70 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      <span>Nhắc lịch 10 phút</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onLogout()}
                    className="min-h-[44px] px-2.5 inline-flex items-center gap-1.5 font-semibold text-red-700 hover:bg-red-50 rounded-lg cursor-pointer whitespace-nowrap"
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
                    label: 'Chuyển 4 tab gọn: Hôm nay · Học bạ · TKB · Học phí',
                    hint: 'Theo dõi trạng thái hôm nay, điểm số GDPT 2018 và lịch học đối chiếu với trường.',
                  },
                  {
                    step: '03',
                    label: 'Quét VietQR học phí & chép Sổ liên lạc tuần',
                    hint: 'Đóng riêng từng con hoặc gộp cả gia đình chỉ trong một màn hình duy nhất.',
                  },
                ]}
              />

              {/* Child Selector + Collapsible Link Child Form + Primary Actions */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    {parentStudents.length === 1 && focusedStudent ? (
                      <div className="inline-flex items-center gap-2 px-3.5 min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl text-xs">
                        <GraduationCap className="w-4 h-4 text-blue-900 shrink-0" />
                        <span className="font-bold text-slate-950">{focusedStudent.fullName}</span>
                        <span className="text-slate-500 font-mono-num">
                          · {focusedStudent.centerClass}
                        </span>
                      </div>
                    ) : parentStudents.length > 1 ? (
                      <label className="inline-flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700 w-full sm:w-auto">
                        <span className="shrink-0">Hồ sơ con:</span>
                        <select
                          value={focusedStudent?.id || ''}
                          onChange={(e) => setSelectedChildId(e.target.value)}
                          className="min-h-[44px] flex-1 sm:flex-none px-3 text-xs font-bold text-slate-950 bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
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
                      <button
                        type="button"
                        onClick={() => setLinkFormOverride(!isLinkFormOpen)}
                        aria-expanded={isLinkFormOpen}
                        className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 text-xs font-bold text-blue-950 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>Liên kết thêm con</span>
                        {isLinkFormOpen ? (
                          <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </button>
                    )}
                  </div>

                  {focusedStudent && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handlePrintReportCard}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 text-xs font-bold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>In học bạ</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyZaloReport}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{zaloCopied ? 'Đã chép Zalo' : 'Chép Zalo'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLabelModal(true)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 text-xs font-bold text-amber-950 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>In nhãn tập A4</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAchievementModal(true)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 text-xs font-bold text-indigo-950 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>Tải ảnh thành tích</span>
                      </button>
                      <button
                        type="button"
                        disabled={digestBusy}
                        onClick={handleIssueWeeklyDigest}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 text-xs font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-xl cursor-pointer whitespace-nowrap"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>{digestBusy ? 'Đang tạo...' : 'Sổ liên lạc tuần'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {onLinkStudent && isLinkFormOpen && (
                  <form
                    onSubmit={handleParentLinkSubmit}
                    className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2"
                  >
                    <div className="relative w-full sm:w-40">
                      <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={linkCodeInput}
                        onChange={(e) => setLinkCodeInput(e.target.value.toUpperCase())}
                        placeholder="Mã PH (PH-NT7A1)"
                        maxLength={16}
                        className="min-h-[44px] pl-8 pr-3 w-full sm:w-40 text-xs font-mono-num uppercase border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
                      />
                    </div>
                    <input
                      type="password"
                      value={linkSecretInput}
                      onChange={(e) => setLinkSecretInput(e.target.value)}
                      placeholder="PIN / 4 số cuối SĐT"
                      maxLength={12}
                      className="min-h-[44px] px-3 w-full sm:w-40 text-xs font-mono-num border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
                    />
                    <button
                      type="submit"
                      disabled={linkBusy || !linkCodeInput.trim()}
                      className="min-h-[44px] px-4 w-full sm:w-auto text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      {linkBusy ? 'Đang nối...' : 'Xác nhận liên kết'}
                    </button>
                  </form>
                )}

                {digestStatusMsg && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                    <span className="break-all">{digestStatusMsg}</span>
                    {digestUrl && (
                      <a
                        href={digestUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] px-3 inline-flex items-center bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold whitespace-nowrap shrink-0"
                      >
                        Mở sổ tuần
                      </a>
                    )}
                  </div>
                )}

                {linkNotice && (
                  <p
                    className={`text-xs font-semibold ${
                      linkNotice.ok ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {linkNotice.text}
                  </p>
                )}

                {parentStudents.length === 0 && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 space-y-1.5">
                    <p className="font-bold text-slate-950 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-blue-900 shrink-0" />
                      <span>Chế độ bảo mật riêng tư Phụ huynh</span>
                    </p>
                    <p className="leading-relaxed text-slate-600">
                      Để bảo vệ quyền riêng tư học sinh, Cổng Phụ huynh không hiển thị danh sách học
                      sinh chung của trung tâm. Vui lòng nhập{' '}
                      <strong>Mã liên kết Phụ huynh (PH-...)</strong> và{' '}
                      <strong>Mã PIN / 4 số cuối SĐT</strong> ở ô phía trên để gắn hồ sơ con em của
                      gia đình bạn.
                    </p>
                  </div>
                )}
              </div>

              {/* Single-row horizontally scrollable Mobile App-like Tab Bar */}
              {focusedStudent && (
                <>
                  <nav
                    aria-label="Điều hướng Cổng Phụ huynh"
                    className="sticky top-[56px] z-20 -mx-4 px-4 sm:mx-0 sm:px-0 py-1.5 bg-slate-50/95 backdrop-blur-md border-y sm:border border-slate-200/90 sm:rounded-2xl shadow-xs"
                  >
                    <div
                      role="tablist"
                      className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar sm:p-1"
                    >
                      {parentTabs.map((tab) => {
                        const active = parentTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setParentTab(tab.id)}
                            className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                              active
                                ? 'bg-blue-900 text-white shadow-sm'
                                : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/80'
                            }`}
                          >
                            {tab.icon}
                            <span>{tab.label}</span>
                            {tab.badge && (
                              <span
                                className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-extrabold ${
                                  active ? 'bg-amber-400 text-slate-950' : 'bg-red-100 text-red-700'
                                }`}
                              >
                                {tab.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </nav>

                  {/* TAB 1: TODAY */}
                  {parentTab === 'TODAY' && (
                    <div className="space-y-5">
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

                      <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="text-xs font-extrabold uppercase tracking-wide text-emerald-900">
                            Sổ liên lạc tuần bảo mật (14 ngày)
                          </p>
                          <p className="text-xs text-slate-700">
                            Tổng hợp chuyên cần, điểm số &amp; luyện tập tuần của em{' '}
                            <strong>{focusedStudent.fullName}</strong> để xem nhanh hoặc gửi người thân.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={digestBusy}
                            onClick={handleIssueWeeklyDigest}
                            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Link2 className="w-4 h-4" />
                            <span>
                              {digestBusy ? 'Đang tạo Sổ tuần...' : 'Mở / Chép Sổ liên lạc tuần'}
                            </span>
                          </button>
                          {digestUrl && (
                            <a
                              href={digestUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[44px] px-4 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-950 text-xs font-bold inline-flex items-center whitespace-nowrap"
                            >
                              Xem ngay
                            </a>
                          )}
                        </div>
                      </div>

                      <StudentProgressStreakCard
                        student={focusedStudent}
                        attendance={workspace.attendance || []}
                        scores={workspace.scores || []}
                        viewerMode="PARENT"
                      />
                    </div>
                  )}

                  {/* TAB 2: GRADEBOOK */}
                  {parentTab === 'GRADEBOOK' && (
                    <div className="space-y-5">
                      <Suspense
                        fallback={
                          <div className="p-6 text-center text-xs text-slate-500">
                            Đang tải Học bạ GDPT 2018...
                          </div>
                        }
                      >
                        <SchoolGradebookAppView
                          student={focusedStudent}
                          schoolScores={workspace.schoolScores || []}
                          centerPracticeScores={workspace.centerPracticeScores || []}
                          legacyScores={workspace.scores || []}
                          auditLogs={workspace.schoolScoreAuditLogs || []}
                          uploadSessions={workspace.gradebookUploadSessions || []}
                          interventionAlerts={workspace.interventionAlerts || []}
                          pendingUploads={workspace.pendingGradebookUploads || []}
                          exams={liveExams}
                          teacherResources={workspace.teacherResources || []}
                          viewerRole="PARENT"
                          onRefresh={onRefreshWorkspace}
                        />
                      </Suspense>

                      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                          <div>
                            <p className="text-xs font-mono-num text-blue-900 font-semibold">
                              {focusedStudent.code} · {focusedStudent.centerClass} ·{' '}
                              {focusedStudent.school}
                            </p>
                            <h2 className="text-base sm:text-lg font-extrabold text-slate-950 mt-0.5">
                              {focusedStudent.fullName}
                            </h2>
                            <p className="text-xs text-slate-500">
                              Giáo viên quản nhiệm: {focusedStudent.homeroomTeacher} (
                              {focusedStudent.room})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handlePrintReportCard}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 text-xs font-bold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl cursor-pointer whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>In / Tải Học bạ (Logo)</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          <div>
                            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5">
                              Cột điểm gần đây
                            </h3>
                            <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
                              {focusedScores.length === 0 ? (
                                <p className="p-4 text-xs text-slate-400">Chưa có cột điểm mới.</p>
                              ) : (
                                focusedScores.map((sc) => (
                                  <div
                                    key={sc.id}
                                    className="p-3.5 flex items-start justify-between gap-4"
                                  >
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
                                <p className="text-xs text-slate-400 p-3 bg-slate-50 rounded-xl">
                                  Đi học đầy đủ các ca trong tuần.
                                </p>
                              ) : (
                                focusedAttendance.slice(0, 5).map((a) => (
                                  <div
                                    key={a.id}
                                    className="flex items-center justify-between text-xs p-3 bg-slate-50 rounded-xl"
                                  >
                                    <div>
                                      <span className="font-mono-num font-semibold text-slate-800">
                                        {a.date}
                                      </span>
                                      <span className="text-slate-500 ml-2">{a.shiftLabel}</span>
                                    </div>
                                    <span className="font-semibold text-blue-900">{a.status}</span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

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
                    </div>
                  )}

                  {/* TAB 3: TIMETABLE */}
                  {parentTab === 'TIMETABLE' && (
                    <div className="space-y-5">
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="text-xs font-extrabold uppercase tracking-wide text-blue-900">
                            Lịch học đồng bộ Nhân Trí &amp; Chính khóa trường
                          </p>
                          <p className="text-xs text-slate-600">
                            {focusedStudent.fullName} · {focusedStudent.centerClass}
                            {focusedStudent.eveningMakeupSlot
                              ? ` · ${focusedStudent.eveningMakeupSlot}`
                              : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            downloadStudentIcs(
                              focusedStudent.id,
                              `TKB-NhanTri-${focusedStudent.code}.ics`,
                            )
                          }
                          className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 text-xs font-bold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Download className="w-4 h-4" />
                          <span>Tải Google Calendar (.ics)</span>
                        </button>
                      </div>

                      <Suspense
                        fallback={
                          <div className="p-5 text-xs text-slate-500 bg-white border border-slate-200 rounded-2xl">
                            Đang tải thời khóa biểu học sinh...
                          </div>
                        }
                      >
                        <UnifiedStudentScheduleHub
                          student={focusedStudent}
                          allTimetableSlots={liveTimetable}
                          specialBlocks={
                            workspace.timetableSpecialBlocks ||
                            bootstrap.timetableSpecialBlocks ||
                            []
                          }
                          schoolSchedules={workspace.schoolSchedules || []}
                          scores={focusedScores}
                          siteConfig={siteConfig}
                          viewerRole="PARENT"
                          canEditProfile={Boolean(currentUser)}
                          canEditSchoolTimetable={Boolean(currentUser)}
                          onProfileOrScheduleSaved={onRefreshWorkspace}
                        />
                      </Suspense>

                      <Suspense
                        fallback={
                          <div className="p-6 text-center text-xs text-slate-500">
                            Đang tải đồng bộ thay đổi TKB...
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
                  )}

                  {/* TAB 4: TUITION + REFERRAL + FEEDBACK */}
                  {parentTab === 'TUITION' && (
                    <ParentTuitionTabPanel
                      focusedStudent={focusedStudent}
                      parentStudentsCount={parentStudents.length}
                      focusedTuition={focusedTuition}
                      parentFamily={parentFamily}
                      familyBillingSummary={familyBillingSummary}
                      currentUser={currentUser}
                      siteConfig={siteConfig}
                      onRefreshWorkspace={onRefreshWorkspace}
                      onOpenCms={onOpenCms}
                      onOpenPrintDoc={onOpenPrintDoc}
                    />
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {!isAuthenticatedParent && (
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

      {showLabelModal && isAuthenticatedParent && parentStudents.length > 0 && (
        <Suspense fallback={null}>
          <PortalNotebookLabelModal
            open={showLabelModal}
            students={parentStudents}
            initialStudentId={focusedStudent?.id}
            onClose={() => setShowLabelModal(false)}
          />
        </Suspense>
      )}
      {showAchievementModal && isAuthenticatedParent && focusedStudent && (
        <Suspense fallback={null}>
          <ParentAchievementCardModal
            open={showAchievementModal}
            student={focusedStudent}
            onClose={() => setShowAchievementModal(false)}
          />
        </Suspense>
      )}
    </main>
  );
};
