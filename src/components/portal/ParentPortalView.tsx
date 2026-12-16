import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  BellRing,
  Copy,
  CreditCard,
  Download,
  GraduationCap,
  Link2,
  LogOut,
  Printer,
  ShieldCheck,
  Sparkles,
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
  formatVnd,
  roleLabel,
  type BootstrapPayload,
  type WorkspacePayload,
} from '../../lib/api';
import { buildTuitionTransferMemo, buildVietQrUrl } from '../../lib/vietqr';
import { findFamilyForStudent } from '../../lib/tuitionCalculator';
import { buildParentReferralUrl } from '../../lib/referralAttribution';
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

const SchoolGradebookAppView = lazy(() =>
  import('../SchoolGradebookAppView').then((m) => ({ default: m.SchoolGradebookAppView })),
);
const LiveSyncTimetableHub = lazy(() =>
  import('../LiveSyncTimetableHub').then((m) => ({ default: m.LiveSyncTimetableHub })),
);
const StudentSmartScorePortal = lazy(() =>
  import('../StudentSmartScorePortal').then((m) => ({ default: m.StudentSmartScorePortal })),
);
const UnifiedStudentScheduleHub = lazy(() =>
  import('../UnifiedStudentScheduleHub').then((m) => ({ default: m.UnifiedStudentScheduleHub })),
);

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
  const [linkCodeInput, setLinkCodeInput] = useState('');
  const [linkSecretInput, setLinkSecretInput] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkNotice, setLinkNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [transferBusyId, setTransferBusyId] = useState<string | null>(null);
  const [transferNotice, setTransferNotice] = useState('');
  const [qrCopiedField, setQrCopiedField] = useState('');
  const [showFamilyCombinedQr, setShowFamilyCombinedQr] = useState(false);
  const [zaloCopied, setZaloCopied] = useState(false);
  const [referralCopied, setReferralCopied] = useState(false);
  const [digestBusy, setDigestBusy] = useState(false);
  const [digestStatusMsg, setDigestStatusMsg] = useState('');
  const [parentFeedbackSent, setParentFeedbackSent] = useState('');
  const [parentFeedbackForm, setParentFeedbackForm] = useState({
    authorName: '',
    phone: '',
    subject: '',
    message: '',
  });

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
      setParentFeedbackSent(
        'Không thể gửi ngay lúc này, vui lòng liên hệ trực tiếp Zalo trung tâm.',
      );
    }
  }

  return (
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
            onPreviewSeason={onPreviewSeason}
            shareTitle={`${siteConfig.centerName} — Cổng Phụ huynh`}
            shareText={siteConfig.heroSubtitleParent}
            zaloUrl={zaloUrl}
          />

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
                      <form
                        onSubmit={handleParentLinkSubmit}
                        className="flex flex-wrap items-center gap-1.5"
                      >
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
                          downloadStudentIcs(
                            focusedStudent.id,
                            `TKB-NhanTri-${focusedStudent.code}.ics`,
                          )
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
                        <span>
                          {zaloCopied ? 'Đã sao chép mẫu Zalo' : 'Sao chép báo cáo Zalo'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={digestBusy}
                        onClick={async () => {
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
                            await navigator.clipboard?.writeText(res.url);
                            setDigestStatusMsg(`Đã chép link Sổ liên lạc tuần bảo mật (hiệu lực 14 ngày): ${res.url}`);
                          } catch (err) {
                            setDigestStatusMsg(
                              err instanceof Error ? err.message : 'Chưa tạo được link Sổ liên lạc tuần.',
                            );
                          } finally {
                            setDigestBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>{digestBusy ? 'Đang tạo link...' : 'Link Sổ liên lạc tuần'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {digestStatusMsg && (
                  <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 break-all">
                    {digestStatusMsg}
                  </p>
                )}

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
                      Để bảo vệ quyền riêng tư học sinh, Cổng Phụ huynh không hiển thị danh sách học
                      sinh chung của trung tâm. Vui lòng nhập{' '}
                      <strong>Mã liên kết Phụ huynh (PH-...)</strong> và{' '}
                      <strong>Mã PIN / 4 số cuối SĐT</strong> ở ô phía trên để gắn hồ sơ con em của
                      gia đình bạn.
                    </p>
                  </div>
                )}
              </div>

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
                              · Ưu đãi nhiều con -{parentFamily.siblingDiscountPercent}% trên học phí
                              chính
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
                              {due > 0
                                ? `Còn: ${formatVnd(due)}`
                                : `Đã thu: ${formatVnd(rec.paidAmount)}`}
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
                                : `Hiện mã VietQR gộp ${familyBillingSummary.unpaidChildren.length} con (${formatVnd(
                                    familyBillingSummary.totalRemaining,
                                  )})`}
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
                                  Chuyển khoản 1 lần cho cả{' '}
                                  {familyBillingSummary.unpaidChildren.length} con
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
                        onOpenCameraForTimetable={() => onOpenCameraIntake('SCHOOL_TIMETABLE')}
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
                    <div className="lg:col-span-7 space-y-6">
                      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                          <div>
                            <p className="text-xs font-mono-num text-blue-900 font-semibold">
                              {focusedStudent.code} · {focusedStudent.centerClass} ·{' '}
                              {focusedStudent.school}
                            </p>
                            <h2 className="text-lg font-bold text-slate-950 mt-0.5">
                              {focusedStudent.fullName}
                            </h2>
                            <p className="text-xs text-slate-500">
                              Giáo viên quản nhiệm: {focusedStudent.homeroomTeacher} (
                              {focusedStudent.room})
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
                                  '../../lib/brandedDocumentExporter'
                                );
                                onOpenPrintDoc({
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
                              <p className="text-xs text-slate-400">
                                Đi học đầy đủ các ca trong tuần.
                              </p>
                            ) : (
                              focusedAttendance.slice(0, 4).map((a) => (
                                <div
                                  key={a.id}
                                  className="flex items-center justify-between text-xs p-2.5 bg-slate-50 rounded-lg"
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
                                  <span className="font-semibold text-slate-800">
                                    {t.monthLabel}
                                  </span>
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
                                        '../../lib/brandedDocumentExporter'
                                      );
                                      onOpenPrintDoc({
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
                            <p className="font-bold text-blue-950">
                              Thông tin chuyển khoản chính thức
                            </p>
                            <p>
                              Ngân hàng:{' '}
                              <span className="font-semibold">{siteConfig.bankName}</span>
                            </p>
                            <p>
                              Số tài khoản:{' '}
                              <span className="font-mono-num font-bold text-slate-950">
                                {siteConfig.bankAccount}
                              </span>
                            </p>
                            <p>
                              Chủ tài khoản:{' '}
                              <span className="font-semibold">{siteConfig.bankOwner}</span>
                            </p>
                            <p>
                              Ví MoMo / ZaloPay:{' '}
                              <span className="font-mono-num font-semibold">
                                {siteConfig.momoPhone}
                              </span>
                            </p>
                          </div>
                        </div>
                      )}

                      {focusedStudent && (
                        <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-5 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900">
                                Chương trình tri ân Phụ huynh Nhân Trí
                              </p>
                              <h3 className="text-sm font-extrabold text-slate-950 mt-0.5">
                                Mời bạn học cùng — Nhận ưu đãi học phí
                              </h3>
                              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                Chia sẻ đường link giới thiệu riêng của gia đình em{' '}
                                <strong>{focusedStudent.fullName}</strong>. Khi phụ huynh bạn bè đăng ký học thử qua link này, hệ thống tự động ghi nhận mã ưu đãi cho cả hai gia đình.
                              </p>
                            </div>
                          </div>
                          {(() => {
                            const refUrl = buildParentReferralUrl(focusedStudent.code);
                            const shareText = `Mình đang cho bé học tại Trung Tâm Nhân Trí Long Xuyên (nhóm nhỏ 6–7 em, kèm trả bài sát sao). Mời gia đình bạn đăng ký học thử miễn phí qua link giới thiệu này để cùng nhận ưu đãi học phí nhé: ${refUrl}`;
                            return (
                              <div className="space-y-2.5">
                                <div className="bg-white border border-blue-200 rounded-lg px-3 py-2 text-xs font-mono-num text-slate-800 break-all">
                                  {refUrl}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(refUrl);
                                      setReferralCopied(true);
                                      window.setTimeout(() => setReferralCopied(false), 2400);
                                    }}
                                    className="flex-1 min-h-[40px] px-3.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>{referralCopied ? 'Đã sao chép link mời!' : 'Chép link giới thiệu'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(shareText);
                                      setReferralCopied(true);
                                      window.setTimeout(() => setReferralCopied(false), 2400);
                                    }}
                                    className="min-h-[40px] px-3.5 rounded-lg bg-white border border-blue-300 hover:bg-blue-100 text-blue-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                  >
                                    <Link2 className="w-3.5 h-3.5" />
                                    <span>Chép lời mời gửi Zalo</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })()}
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
                              setParentFeedbackForm({
                                ...parentFeedbackForm,
                                authorName: e.target.value,
                              })
                            }
                            placeholder="Họ tên phụ huynh *"
                            className="h-10 sm:h-9 px-3 text-xs border border-slate-300 rounded-lg"
                          />
                          <input
                            type="tel"
                            value={parentFeedbackForm.phone}
                            onChange={(e) =>
                              setParentFeedbackForm({
                                ...parentFeedbackForm,
                                phone: e.target.value,
                              })
                            }
                            placeholder="SĐT Zalo"
                            className="h-10 sm:h-9 px-3 text-xs border border-slate-300 rounded-lg"
                          />
                        </div>
                        <input
                          type="text"
                          value={parentFeedbackForm.subject}
                          onChange={(e) =>
                            setParentFeedbackForm({
                              ...parentFeedbackForm,
                              subject: e.target.value,
                            })
                          }
                          placeholder="Tiêu đề (VD: Xin học bù tối thứ 4)"
                          className="w-full h-10 sm:h-9 px-3 text-xs border border-slate-300 rounded-lg"
                        />
                        <textarea
                          required
                          rows={2}
                          value={parentFeedbackForm.message}
                          onChange={(e) =>
                            setParentFeedbackForm({
                              ...parentFeedbackForm,
                              message: e.target.value,
                            })
                          }
                          placeholder="Nội dung nhắn gửi tới thầy cô..."
                          className="w-full p-3 text-xs border border-slate-300 rounded-lg"
                        />
                        {parentFeedbackSent && (
                          <p className="text-xs text-emerald-700 font-medium">
                            {parentFeedbackSent}
                          </p>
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
  );
};
