import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArchiveRestore,
  Check,
  Database,
  Download,
  ExternalLink,
  Globe,
  HardDrive,
  History,
  Lock,
  MapPin,
  Pencil,
  RefreshCw,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import type {
  AccessAuditLog,
  ArchivedStudentRecord,
  ArchivedTeacherRecord,
  AuthPolicy,
  AuthUser,
  AutoBackupEntry,
  CoursePackage,
  DataHealthReport,
  EducationLevelVisibilityConfig,
  FamilyProfile,
  FrontendMode,
  GmailAccessBackupSnapshot,
  NationalExam,
  RoleInviteDoc,
  SchoolInfo,
  SiteConfig,
  Student,
  TimetableSlot,
  UserProfileDoc,
  UserRole,
} from '../types';
import { LevelVisibilityControl } from './LevelVisibilityControl';
import { GmailAccessProvisioningPanel } from './GmailAccessProvisioningPanel';
import { CloudflareEdgeCenter } from './CloudflareEdgeCenter';
import { CloudflareInfraControlPanel } from './CloudflareInfraControlPanel';
import { R2MediaVaultPanel } from './R2MediaVaultPanel';
import { SchoolManagerPanel } from './SchoolManagerPanel';
import { SeasonalAndSlidesCmsPanel } from './SeasonalAndSlidesCmsPanel';
import { DEFAULT_LEVEL_VISIBILITY } from '../lib/gradeLevelConfig';
import { resolveCampusMapUrl } from '../lib/campusLocationUtils';
import type { SnapshotDiffPreview } from '../lib/operationsEngine';
import { ADMIN_EMAIL, ADMIN_EMAIL_SECONDARY, SUPER_ADMIN_EMAIL } from '../lib/firebase';
import {
  deleteRoleInvite,
  fetchRbacDirectory,
  saveCourseToFirestore,
  saveSiteConfigPatch,
  updateUserActiveStatus,
  updateUserProfileRole,
  upsertRoleInvite,
} from '../lib/firestoreStore';
import {
  apiRequest,
  formatVnd,
  isSuperAdminRole,
  roleLabel,
  syncD1RelationalTables,
  type BootstrapPayload,
  type D1RelationalSyncCounts,
  type WorkspacePayload,
} from '../lib/api';

interface SystemConfigCmsProps {
  currentUser: AuthUser;
  workspace?: WorkspacePayload | null;
  siteConfig: SiteConfig;
  authPolicy: AuthPolicy;
  levelVisibility?: EducationLevelVisibilityConfig;
  workspaceStudents?: Student[];
  workspaceSchools?: SchoolInfo[];
  workspaceFamilies?: FamilyProfile[];
  gmailAccessBackups?: GmailAccessBackupSnapshot[];
  workspaceTimetable?: TimetableSlot[];
  workspaceExams?: NationalExam[];
  auditLogs: AccessAuditLog[];
  archivedStudents?: ArchivedStudentRecord[];
  archivedTeachers?: ArchivedTeacherRecord[];
  courses: CoursePackage[];
  bootstrap: BootstrapPayload;
  onConfigSaved: (next: SiteConfig) => void;
  onUpdateAuthPolicy: (next: AuthPolicy) => Promise<void>;
  onUpdateLevelVisibility?: (next: EducationLevelVisibilityConfig) => Promise<void>;
  onJumpToInlineEdit: () => void;
  onRefreshWorkspace?: () => Promise<void>;
}

export const SystemConfigCms: React.FC<SystemConfigCmsProps> = ({
  currentUser,
  workspace = null,
  siteConfig,
  authPolicy,
  levelVisibility,
  workspaceStudents = [],
  workspaceSchools = [],
  workspaceFamilies = [],
  gmailAccessBackups = [],
  workspaceTimetable = [],
  workspaceExams = [],
  auditLogs,
  archivedStudents = [],
  archivedTeachers = [],
  courses,
  bootstrap,
  onConfigSaved,
  onUpdateAuthPolicy,
  onUpdateLevelVisibility,
  onJumpToInlineEdit,
  onRefreshWorkspace,
}) => {
  const isSuperAdmin = isSuperAdminRole(currentUser.role);
  const canManageOperationalRbac = isSuperAdmin || currentUser.role === 'ADMIN';
  const [subTab, setSubTab] = useState<'content' | 'schools' | 'system' | 'rbac'>('content');

  // Local editable form state synced with Firestore SiteConfig
  const [form, setForm] = useState<SiteConfig>(siteConfig);
  const [policyDraft, setPolicyDraft] = useState<AuthPolicy>(authPolicy);
  const [saving, setSaving] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Data Health Audit & Auto-Repair state
  const [healthReport, setHealthReport] = useState<DataHealthReport | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthRepairing, setHealthRepairing] = useState(false);
  const [healthSummary, setHealthSummary] = useState<string[]>([]);

  // Admin Storage & Runtime Diagnostics state
  const [diagnostics, setDiagnostics] = useState<{
    runtime: 'NODE_EXPRESS' | 'CLOUDFLARE_WORKERS';
    stateVersion: number;
    storage: {
      d1Bound: boolean;
      d1GdptSummariesCount: number;
      r2Bound: boolean;
      r2MediaCount?: number;
      kvBound: boolean;
      kvCacheReady?: boolean;
      localUploadsCount: number;
      d1RelationalCounts?: D1RelationalSyncCounts | null;
    };
    counts: {
      students: number;
      teachers: number;
      rooms: number;
      timetableSlots: number;
      scores: number;
      tuition: number;
      auditLogs: number;
    };
    security?: {
      sessionSecretConfigured: boolean;
      geminiConfigured: boolean;
      adminPasscodeConfigured: boolean;
      bankWebhookConfigured: boolean;
      productionMode: boolean;
      firestoreDecoupled: boolean;
      tokenRevocationEnabled?: boolean;
    };
    timestamp: string;
  } | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [d1SyncBusy, setD1SyncBusy] = useState(false);

  // Phase 4: Snapshot Backup/Restore & Archive Restore state
  const [backupBusy, setBackupBusy] = useState(false);
  const [pendingSnapshot, setPendingSnapshot] = useState<unknown>(null);
  const [snapshotPreview, setSnapshotPreview] = useState<SnapshotDiffPreview | null>(null);
  const [restoreConfirmPhrase, setRestoreConfirmPhrase] = useState('');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoringArchiveId, setRestoringArchiveId] = useState<string | null>(null);

  // Phase 7: Auto-Backup Vault (R2 / Local) & Paginated History Explorer
  const [autoBackups, setAutoBackups] = useState<AutoBackupEntry[]>([]);
  const [autoBackupStorage, setAutoBackupStorage] = useState<'R2' | 'LOCAL'>('LOCAL');
  const [autoBackupBusy, setAutoBackupBusy] = useState(false);
  const [selectedAutoBackupFile, setSelectedAutoBackupFile] = useState<string | null>(null);
  const [autoBackupPreview, setAutoBackupPreview] = useState<SnapshotDiffPreview | null>(null);
  const [autoRestorePhrase, setAutoRestorePhrase] = useState('');

  const [histEntity, setHistEntity] = useState<'attendance' | 'audit' | 'reminders'>('attendance');
  const [histSearch, setHistSearch] = useState('');
  const [histPage, setHistPage] = useState(1);
  const [histData, setHistData] = useState<{
    total: number;
    totalPages: number;
    page: number;
    items: Record<string, unknown>[];
  } | null>(null);
  const [histLoading, setHistLoading] = useState(false);

  // Editable courses state
  const [courseDrafts, setCourseDrafts] = useState<CoursePackage[]>(courses);
  const [savingCourseId, setSavingCourseId] = useState<string | null>(null);

  // RBAC directory state (backed by Cloudflare D1)
  const [usersList, setUsersList] = useState<UserProfileDoc[]>([]);
  const [invitesList, setInvitesList] = useState<RoleInviteDoc[]>([]);
  const [rbacLoading, setRbacLoading] = useState(false);
  const [newInvite, setNewInvite] = useState({
    email: '',
    role: 'TEACHER' as Exclude<UserRole, 'SUPER_ADMIN'>,
    displayName: '',
    linkedStudentId: '',
  });
  const [goLivePhrase, setGoLivePhrase] = useState('');
  const [goLiveClearContent, setGoLiveClearContent] = useState(true);
  const [goLiveClearExams, setGoLiveClearExams] = useState(false);
  const [goLiveBusy, setGoLiveBusy] = useState(false);

  async function handleRunHealthCheck() {
    setHealthLoading(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ report: DataHealthReport }>('/api/v1/system/data-health');
      setHealthReport(res.report);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể kiểm toán sức khỏe dữ liệu.');
    } finally {
      setHealthLoading(false);
    }
  }

  async function handleLoadDiagnostics() {
    setDiagLoading(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<NonNullable<typeof diagnostics>>('/api/v1/system/diagnostics');
      setDiagnostics(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải thông số hạ tầng lưu trữ.');
    } finally {
      setDiagLoading(false);
    }
  }

  async function handleSyncD1Relational() {
    setD1SyncBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await syncD1RelationalTables();
      setStatusMsg(
        `${res.message} (${res.counts.students} HS · ${res.counts.teachers} GV · ${res.counts.timetableSlots} TKB · ${res.counts.scoreRecords} điểm · ${res.counts.tuitionRecords} học phí).`,
      );
      await handleLoadDiagnostics();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đồng bộ các bảng SQL của Cloudflare D1.');
    } finally {
      setD1SyncBusy(false);
    }
  }

  async function handleDownloadBackup() {
    setBackupBusy(true);
    setErrorMsg('');
    try {
      const pkg = await apiRequest<{
        schemaVersion: string;
        exportedAt: string;
        stateVersion: number;
        checksumSha256: string;
        data: unknown;
      }>('/api/v1/system/backup');
      const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `NhanTri_Backup_v${pkg.stateVersion}_${pkg.exportedAt.slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMsg(
        `Đã tải bản sao lưu toàn CSDL (phiên bản v${pkg.stateVersion} · SHA-256 ${pkg.checksumSha256.slice(0, 12)}...).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xuất bản sao lưu CSDL.');
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleSelectSnapshotFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setSnapshotPreview(null);
    setPendingSnapshot(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await apiRequest<{ dryRun: boolean; preview: SnapshotDiffPreview }>(
        '/api/v1/system/restore',
        {
          method: 'POST',
          body: JSON.stringify({ snapshot: parsed, dryRun: true }),
        },
      );
      setPendingSnapshot(parsed);
      setSnapshotPreview(res.preview);
      setRestoreConfirmPhrase('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Tệp sao lưu JSON không hợp lệ.');
    }
  }

  async function handleConfirmRestoreSnapshot() {
    if (!pendingSnapshot) return;
    setRestoreBusy(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ restored: boolean; stateVersion: number }>(
        '/api/v1/system/restore',
        {
          method: 'POST',
          body: JSON.stringify({
            snapshot: pendingSnapshot,
            dryRun: false,
            confirmPhrase: restoreConfirmPhrase,
          }),
        },
      );
      setPendingSnapshot(null);
      setSnapshotPreview(null);
      setRestoreConfirmPhrase('');
      setStatusMsg(`Đã khôi phục thành công toàn bộ CSDL (phiên bản mới v${res.stateVersion}).`);
      await onRefreshWorkspace?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể khôi phục CSDL từ bản sao lưu.');
    } finally {
      setRestoreBusy(false);
    }
  }

  async function handleRestoreArchive(kind: 'students' | 'teachers', archiveId: string, label: string) {
    setRestoringArchiveId(archiveId);
    setErrorMsg('');
    try {
      await apiRequest(`/api/v1/archives/${kind}/${archiveId}/restore`, { method: 'POST' });
      setStatusMsg(`Đã khôi phục hồ sơ "${label}" trở lại danh sách hoạt động.`);
      await onRefreshWorkspace?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể khôi phục hồ sơ lưu trữ.');
    } finally {
      setRestoringArchiveId(null);
    }
  }

  async function handleLoadAutoBackups() {
    setAutoBackupBusy(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ storage: 'R2' | 'LOCAL'; backups: AutoBackupEntry[] }>(
        '/api/v1/system/auto-backups',
      );
      setAutoBackupStorage(res.storage);
      setAutoBackups(res.backups || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách bản sao lưu tự động.');
    } finally {
      setAutoBackupBusy(false);
    }
  }

  async function handleRunAutoBackupNow() {
    setAutoBackupBusy(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ backup: AutoBackupEntry }>('/api/v1/system/auto-backups/run', {
        method: 'POST',
      });
      setStatusMsg(`Đã tạo bản sao lưu tự động ${res.backup.filename} trên kho ${res.backup.storage}.`);
      await handleLoadAutoBackups();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tạo bản sao lưu tự động.');
    } finally {
      setAutoBackupBusy(false);
    }
  }

  async function handlePreviewAutoBackup(filename: string) {
    setAutoBackupBusy(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ preview: SnapshotDiffPreview }>(
        `/api/v1/system/auto-backups/${encodeURIComponent(filename)}/restore`,
        {
          method: 'POST',
          body: JSON.stringify({ dryRun: true }),
        },
      );
      setSelectedAutoBackupFile(filename);
      setAutoBackupPreview(res.preview);
      setAutoRestorePhrase('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể kiểm tra bản sao lưu.');
    } finally {
      setAutoBackupBusy(false);
    }
  }

  async function handleConfirmAutoBackupRestore() {
    if (!selectedAutoBackupFile) return;
    setAutoBackupBusy(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ stateVersion: number }>(
        `/api/v1/system/auto-backups/${encodeURIComponent(selectedAutoBackupFile)}/restore`,
        {
          method: 'POST',
          body: JSON.stringify({ dryRun: false, confirmPhrase: autoRestorePhrase }),
        },
      );
      setSelectedAutoBackupFile(null);
      setAutoBackupPreview(null);
      setAutoRestorePhrase('');
      setStatusMsg(`Đã khôi phục CSDL từ bản sao lưu tự động (phiên bản v${res.stateVersion}).`);
      await onRefreshWorkspace?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể khôi phục từ bản sao lưu tự động.');
    } finally {
      setAutoBackupBusy(false);
    }
  }

  async function handleLoadPaginatedHistory(
    nextEntity = histEntity,
    nextPage = histPage,
    nextSearch = histSearch,
  ) {
    setHistLoading(true);
    setErrorMsg('');
    try {
      const q = new URLSearchParams({
        entity: nextEntity,
        page: String(nextPage),
        limit: '15',
        search: nextSearch,
      });
      const res = await apiRequest<{
        total: number;
        totalPages: number;
        page: number;
        items: Record<string, unknown>[];
      }>(`/api/v1/history/paginated?${q.toString()}`);
      setHistData(res);
      setHistPage(res.page);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể truy vấn lịch sử phân trang.');
    } finally {
      setHistLoading(false);
    }
  }

  async function handleAutoRepairHealth() {
    setHealthRepairing(true);
    setErrorMsg('');
    setHealthSummary([]);
    try {
      const res = await apiRequest<{
        fixedCount: number;
        summary: string[];
        reportAfter: DataHealthReport;
      }>('/api/v1/system/data-health/repair', { method: 'POST' });
      setHealthReport(res.reportAfter);
      setHealthSummary(res.summary);
      setStatusMsg(
        res.fixedCount > 0
          ? `Đã tự động chuẩn hóa ${res.fixedCount} liên kết dữ liệu. Điểm sức khỏe hiện tại: ${res.reportAfter.healthyScore}/100.`
          : `CSDL đang chuẩn sạch (${res.reportAfter.healthyScore}/100), không có lỗi cần sửa.`,
      );
      await onRefreshWorkspace?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chạy tự động sửa lỗi CSDL.');
    } finally {
      setHealthRepairing(false);
    }
  }

  useEffect(() => {
    setForm(siteConfig);
  }, [siteConfig]);

  useEffect(() => {
    setPolicyDraft(authPolicy);
  }, [authPolicy]);

  useEffect(() => {
    setCourseDrafts(courses);
  }, [courses]);

  async function loadRbacDirectory() {
    if (!canManageOperationalRbac) return;
    setRbacLoading(true);
    try {
      const dir = await fetchRbacDirectory();
      setUsersList(dir.users || []);
      setInvitesList(dir.invites || []);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh bạ phân quyền Gmail.');
    } finally {
      setRbacLoading(false);
    }
  }

  useEffect(() => {
    if (canManageOperationalRbac && subTab === 'rbac') {
      void loadRbacDirectory();
    }
  }, [canManageOperationalRbac, subTab]);

  async function saveCurrentSiteForm() {
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const saved = await saveSiteConfigPatch(
        siteConfig,
        form,
        currentUser.email,
        isSuperAdmin,
      );
      onConfigSaved(saved);
      setStatusMsg(
        'Đã lưu cấu hình trực tiếp vào Cơ sở dữ liệu Cloudflare D1 và đồng bộ tới daythemnhantri.com.',
      );
      await onRefreshWorkspace?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu cấu hình.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    await saveCurrentSiteForm();
  }

  async function handleSaveCourse(course: CoursePackage) {
    setSavingCourseId(course.id);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await saveCourseToFirestore(course);
      setStatusMsg(`Đã lưu khóa học "${course.title}" vào Cơ sở dữ liệu chính thức.`);
      await onRefreshWorkspace?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu khóa học.');
    } finally {
      setSavingCourseId(null);
    }
  }

  async function handleSaveAuthPolicy(e: React.FormEvent) {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setSavingPolicy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await onUpdateAuthPolicy(policyDraft);
      setStatusMsg('Đã cập nhật Chính sách Định danh & Xác thực toàn hệ thống.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu chính sách định danh.');
    } finally {
      setSavingPolicy(false);
    }
  }

  async function handleCreateInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageOperationalRbac || !newInvite.email.trim()) return;
    if (!isSuperAdmin && newInvite.role === 'ADMIN') {
      setErrorMsg('Chỉ SuperAdmin mới được cấp quyền Admin Vận hành.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    try {
      const dir = await upsertRoleInvite({
        email: newInvite.email.trim().toLowerCase(),
        role: newInvite.role,
        displayName: newInvite.displayName.trim() || undefined,
        linkedStudentId: newInvite.linkedStudentId.trim() || undefined,
        createdBy: currentUser.email,
      });
      setUsersList(dir.users || []);
      setInvitesList(dir.invites || []);
      setStatusMsg(`Đã cấp quyền ${roleLabel(newInvite.role, 'vi')} cho Gmail ${newInvite.email.trim().toLowerCase()} trong CSDL D1.`);
      setNewInvite({ email: '', role: 'TEACHER', displayName: '', linkedStudentId: '' });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cấp quyền Gmail.');
    }
  }

  async function handleDeleteInvite(email: string) {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const dir = await deleteRoleInvite(email);
      setUsersList(dir.users || []);
      setInvitesList(dir.invites || []);
      setStatusMsg(`Đã thu hồi lời mời phân quyền của ${email}.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể thu hồi lời mời.');
    }
  }

  async function handleUpdateUserRole(uid: string, role: UserRole) {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const dir = await updateUserProfileRole(uid, role);
      setUsersList(dir.users || []);
      setInvitesList(dir.invites || []);
      setStatusMsg('Đã cập nhật vai trò tài khoản Gmail trong CSDL D1.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật vai trò.');
    }
  }

  async function handleToggleUserActive(uid: string, active: boolean) {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const dir = await updateUserActiveStatus(uid, active);
      setUsersList(dir.users || []);
      setInvitesList(dir.invites || []);
      setStatusMsg(active ? 'Đã mở khóa tài khoản Gmail.' : 'Đã khóa quyền đăng nhập của tài khoản Gmail.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái tài khoản.');
    }
  }

  async function handleGoLiveClean(e: React.FormEvent) {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setGoLiveBusy(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await apiRequest('/api/v1/system/go-live-clean', {
        method: 'POST',
        body: JSON.stringify({
          confirmPhrase: goLivePhrase,
          clearSampleContent: goLiveClearContent,
          clearSampleExams: goLiveClearExams,
        }),
      });
      setGoLivePhrase('');
      setStatusMsg(
        'Đã dọn sạch nội dung mẫu, tắt chế độ Demo/Mockdata và khóa hệ thống ở Chế độ Hoạt động Chính thức.',
      );
      await onRefreshWorkspace?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể thực hiện dọn dữ liệu mẫu.');
    } finally {
      setGoLiveBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-900">
            Hệ quản trị CMS Toàn diện · {siteConfig.domain}
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 mt-0.5">
            Cấu hình Hệ thống, Frontend 1-Click &amp; Phân quyền Gmail
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onJumpToInlineEdit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Mở chế độ Sửa trực tiếp 1-Click trên Frontend</span>
          </button>
        </div>
      </div>

      {/* Always-Accessible School Level & Grade Publish/Unpublish Control Panel */}
      {onUpdateLevelVisibility && (
        <LevelVisibilityControl
          variant="panel"
          visibility={levelVisibility || siteConfig.levelVisibility || DEFAULT_LEVEL_VISIBILITY}
          canEdit={canManageOperationalRbac}
          students={workspaceStudents}
          timetable={workspaceTimetable}
          exams={workspaceExams}
          onChange={onUpdateLevelVisibility}
        />
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'content', label: 'Nội dung 3 giao diện & Khóa học', icon: <Sliders className="w-4 h-4" /> },
          { id: 'schools', label: 'Danh mục Trường học (Cấp 1–2–3)', icon: <Database className="w-4 h-4" /> },
          { id: 'system', label: 'Tên miền, SEO & Thanh toán (SuperAdmin)', icon: <Globe className="w-4 h-4" /> },
          { id: 'rbac', label: 'Chính sách Định danh & Phân quyền RBAC', icon: <ShieldCheck className="w-4 h-4" /> },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as 'content' | 'schools' | 'system' | 'rbac')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              subTab === t.id
                ? 'bg-blue-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: FRONTEND CONTENT & COURSES (SuperAdmin + Admin) */}
      {subTab === 'content' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveConfig} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-950">Thông tin thương hiệu &amp; 3 chế độ Frontend</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mọi thay đổi tại đây đồng bộ trực tiếp với nút Sửa nhanh 1-Click trên trang chủ.
                </p>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Đang lưu...' : 'Lưu toàn bộ nội dung'}</span>
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên đầy đủ Trung tâm</label>
                <input
                  type="text"
                  value={form.centerName}
                  onChange={(e) => setForm({ ...form, centerName: e.target.value })}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Chế độ hiển thị mặc định khi vào web</label>
                <select
                  value={form.defaultFrontendMode}
                  onChange={(e) => setForm({ ...form, defaultFrontendMode: e.target.value as FrontendMode })}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="NEW_CUSTOMER">Khách (Mặc định khuyến nghị)</option>
                  <option value="PARENT">Phụ huynh (Yêu cầu xác thực SĐT / Gmail)</option>
                  <option value="TEACHER_STUDENT">Giáo viên &amp; Học sinh (Cổng vào lớp)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Khẩu hiệu (Slogan)</label>
                <input
                  type="text"
                  value={form.slogan}
                  onChange={(e) => setForm({ ...form, slogan: e.target.value })}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hotline / SĐT liên hệ hiển thị toàn trang
                </label>
                <input
                  type="text"
                  value={form.hotlineZalo}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    const digits = nextVal.replace(/\D/g, '');
                    setForm((prev) => ({
                      ...prev,
                      hotlineZalo: nextVal,
                      zaloUrl:
                        digits.length >= 9 && (!prev.zaloUrl || prev.zaloUrl.startsWith('https://zalo.me/'))
                          ? `https://zalo.me/${digits}`
                          : prev.zaloUrl,
                    }));
                  }}
                  placeholder="VD: 0383 884 575 (Cô Mẫn)"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Liên kết Zalo tư vấn trực tiếp (tự cập nhật toàn bộ nút Zalo)
                </label>
                <input
                  type="url"
                  value={form.zaloUrl || ''}
                  onChange={(e) => setForm({ ...form, zaloUrl: e.target.value })}
                  placeholder="https://zalo.me/0383884575"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg font-mono-num"
                />
              </div>
              <div className="md:col-span-2 pt-2 border-t border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-blue-900" />
                    <span>Địa chỉ từng Cơ sở &amp; Liên kết Google Maps (hiển thị tách dòng ở chân trang Frontend)</span>
                  </p>
                  <span className="text-[11px] text-slate-500">
                    Bỏ trống link Maps sẽ tự mở đúng địa chỉ tương ứng trên Google Maps
                  </span>
                </div>

                {/* Cơ sở 1 */}
                <div className="grid md:grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Cơ sở 1 (Tên &amp; Địa chỉ hiển thị)
                    </label>
                    <input
                      type="text"
                      value={form.campus1}
                      onChange={(e) => setForm({ ...form, campus1: e.target.value })}
                      placeholder="Cơ sở 1: TT Nhân Trí 1 — 35 Lý Thường Kiệt, P. Long Xuyên, Tỉnh An Giang"
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        Link Google Maps — Cơ sở 1
                      </label>
                      <a
                        href={resolveCampusMapUrl(form.campus1, form.campus1MapUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 hover:underline"
                      >
                        <span>Mở thử Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <input
                      type="url"
                      value={form.campus1MapUrl || ''}
                      onChange={(e) => setForm({ ...form, campus1MapUrl: e.target.value })}
                      placeholder="https://maps.app.goo.gl/... hoặc https://www.google.com/maps/..."
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                </div>

                {/* Cơ sở 2 */}
                <div className="grid md:grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Cơ sở 2 (Tên &amp; Địa chỉ hiển thị)
                    </label>
                    <input
                      type="text"
                      value={form.campus2}
                      onChange={(e) => setForm({ ...form, campus2: e.target.value })}
                      placeholder="Cơ sở 2: TT Nhân Trí 2 — 80B Lê Lợi, P. Long Xuyên, Tỉnh An Giang"
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        Link Google Maps — Cơ sở 2
                      </label>
                      <a
                        href={resolveCampusMapUrl(form.campus2, form.campus2MapUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 hover:underline"
                      >
                        <span>Mở thử Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <input
                      type="url"
                      value={form.campus2MapUrl || ''}
                      onChange={(e) => setForm({ ...form, campus2MapUrl: e.target.value })}
                      placeholder="https://maps.app.goo.gl/... hoặc https://www.google.com/maps/..."
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                </div>

                {/* Cơ sở 3 (tùy chọn) */}
                <div className="grid md:grid-cols-2 gap-3 p-3 bg-slate-50/70 border border-dashed border-slate-300 rounded-xl">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Cơ sở 3 (tùy chọn — bỏ trống sẽ tự ẩn trên Frontend)
                    </label>
                    <input
                      type="text"
                      value={form.campus3 || ''}
                      onChange={(e) => setForm({ ...form, campus3: e.target.value })}
                      placeholder="VD: Cơ sở 3: TT Nhân Trí 3 — 120 Nguyễn Trãi, P. Long Xuyên, Tỉnh An Giang"
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        Link Google Maps — Cơ sở 3
                      </label>
                      {form.campus3?.trim() && (
                        <a
                          href={resolveCampusMapUrl(form.campus3, form.campus3MapUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 hover:underline"
                        >
                          <span>Mở thử Maps</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <input
                      type="url"
                      value={form.campus3MapUrl || ''}
                      onChange={(e) => setForm({ ...form, campus3MapUrl: e.target.value })}
                      placeholder="https://maps.app.goo.gl/... hoặc https://www.google.com/maps/..."
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Đường dẫn Fanpage Facebook chính thức</label>
                <input
                  type="url"
                  value={form.facebookUrl || ''}
                  onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
                  placeholder="https://www.facebook.com/..."
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.showAnnouncement}
                  onChange={(e) => setForm({ ...form, showAnnouncement: e.target.checked })}
                />
                <span>Hiển thị thanh thông báo nổi bật trên cùng website</span>
              </label>
              <input
                type="text"
                value={form.announcementBanner}
                onChange={(e) => setForm({ ...form, announcementBanner: e.target.value })}
                placeholder="Nội dung thanh thông báo..."
                className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid lg:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <p className="text-xs font-bold text-blue-950">1. Giao diện Giáo viên &amp; Học sinh</p>
                <input
                  type="text"
                  value={form.heroTitleTeacherStudent}
                  onChange={(e) => setForm({ ...form, heroTitleTeacherStudent: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
                <textarea
                  rows={3}
                  value={form.heroSubtitleTeacherStudent}
                  onChange={(e) => setForm({ ...form, heroSubtitleTeacherStudent: e.target.value })}
                  className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <p className="text-xs font-bold text-blue-950">2. Giao diện Phụ huynh</p>
                <input
                  type="text"
                  value={form.heroTitleParent}
                  onChange={(e) => setForm({ ...form, heroTitleParent: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
                <textarea
                  rows={3}
                  value={form.heroSubtitleParent}
                  onChange={(e) => setForm({ ...form, heroSubtitleParent: e.target.value })}
                  className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <p className="text-xs font-bold text-blue-950">3. Giao diện Khách</p>
                <input
                  type="text"
                  value={form.heroTitleCustomer}
                  onChange={(e) => setForm({ ...form, heroTitleCustomer: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
                <textarea
                  rows={3}
                  value={form.heroSubtitleCustomer}
                  onChange={(e) => setForm({ ...form, heroSubtitleCustomer: e.target.value })}
                  className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            {/* Hero Image Picker from Real Uploaded Center Photos */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">Ảnh đại diện chính (chọn từ ảnh thật Trung tâm)</p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                {bootstrap.gallery.map((photo) => {
                  const selected = form.heroImageUrl === photo.url;
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setForm({ ...form, heroImageUrl: photo.url, heroCaption: photo.caption })}
                      className={`rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${
                        selected ? 'border-blue-900' : 'border-slate-200 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img src={photo.url} alt={photo.title} className="w-full h-14 object-cover" />
                    </button>
                  );
                })}
              </div>
            </div>
          </form>

          {/* 4-Season Frontend Template Scheduler & Hero Intro Carousel Slides Manager */}
          <SeasonalAndSlidesCmsPanel
            seasonalTheme={form.seasonalTheme}
            heroSlides={form.heroSlides}
            saving={saving}
            onChangeSeasonalTheme={(next) => setForm((prev) => ({ ...prev, seasonalTheme: next }))}
            onChangeHeroSlides={(next) => setForm((prev) => ({ ...prev, heroSlides: next }))}
            onSaveNow={() => {
              void saveCurrentSiteForm();
            }}
          />

          {/* Course Packages Live Price Editor */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-950">Quản lý Khóa học &amp; Biểu phí Cấp 1 – 2 – 3</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Cập nhật tên gói, học phí hàng tháng, phụ thu bán trú &amp; đưa rước — tự động áp dụng lên Dự toán học phí.
              </p>
            </div>
            <div className="grid lg:grid-cols-3 gap-4">
              {courseDrafts.map((c, idx) => (
                <div key={c.id} className="p-4 border border-slate-200 rounded-xl space-y-3">
                  <p className="text-xs font-bold text-blue-900">{c.grades}</p>
                  <input
                    type="text"
                    value={c.title}
                    onChange={(e) => {
                      const next = [...courseDrafts];
                      next[idx] = { ...c, title: e.target.value };
                      setCourseDrafts(next);
                    }}
                    className="w-full h-9 px-2.5 text-xs font-semibold border border-slate-300 rounded-lg"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">Học phí/tháng (VNĐ)</label>
                      <input
                        type="number"
                        value={c.monthlyPrice}
                        onChange={(e) => {
                          const next = [...courseDrafts];
                          next[idx] = { ...c, monthlyPrice: Number(e.target.value) || 0 };
                          setCourseDrafts(next);
                        }}
                        className="w-full h-8 px-2 text-xs font-mono-num border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">Bán trú (VNĐ)</label>
                      <input
                        type="number"
                        value={c.boardingAddonPrice || 0}
                        onChange={(e) => {
                          const next = [...courseDrafts];
                          next[idx] = { ...c, boardingAddonPrice: Number(e.target.value) || 0 };
                          setCourseDrafts(next);
                        }}
                        className="w-full h-8 px-2 text-xs font-mono-num border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="font-mono-num text-xs font-bold text-slate-700">
                      {formatVnd(c.monthlyPrice)}
                    </span>
                    <button
                      type="button"
                      disabled={savingCourseId === c.id}
                      onClick={() => handleSaveCourse(c)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                    >
                      {savingCourseId === c.id ? 'Đang lưu...' : 'Lưu khóa học'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1B: SCHOOL DIRECTORY MANAGEMENT (CẤP 1 / CẤP 2 / CẤP 3) */}
      {subTab === 'schools' && (
        <SchoolManagerPanel
          schools={workspaceSchools.length > 0 ? workspaceSchools : bootstrap.schools || []}
          students={workspaceStudents}
          onRefresh={async () => {
            if (onRefreshWorkspace) await onRefreshWorkspace();
          }}
          onNotify={(msg) => setStatusMsg(msg)}
        />
      )}

      {/* TAB 2: DOMAIN, SEO, PAYMENT & SYSTEM (SuperAdmin ONLY) */}
      {subTab === 'system' && (
        <div className="space-y-6">
          {!isSuperAdmin && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2.5">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Phân khu cấu hình tên miền, SEO, tài khoản nhận học phí và bật/tắt mô-đun chỉ dành riêng cho{' '}
                <strong>SuperAdmin ({SUPER_ADMIN_EMAIL})</strong>. Các tài khoản Admin ({ADMIN_EMAIL}, {ADMIN_EMAIL_SECONDARY}) có quyền xem thông số.
              </span>
            </div>
          )}

          <form onSubmit={handleSaveConfig} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-950">Cấu hình Tên miền chính thức &amp; SEO</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tên miền triển khai chính thức: <strong className="font-mono-num text-blue-900">https://{form.domain}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => void handleDownloadBackup()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{backupBusy ? 'Đang xuất...' : 'Xuất Snapshot SHA-256 (D1)'}</span>
                </button>
                <button
                  type="button"
                  disabled={autoBackupBusy}
                  onClick={() => void handleRunAutoBackupNow()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>{autoBackupBusy ? 'Đang sao lưu...' : 'Chụp Sao lưu R2 ngay'}</span>
                </button>
                {isSuperAdmin && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Lưu cấu hình hệ thống</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên miền chính thức</label>
                <input
                  disabled={!isSuperAdmin}
                  type="text"
                  value={form.domain}
                  onChange={(e) => setForm({ ...form, domain: e.target.value })}
                  className="w-full h-9 px-3 text-sm font-mono-num border border-slate-300 rounded-lg disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ưu đãi đóng trọn năm (%)</label>
                <input
                  disabled={!isSuperAdmin}
                  type="number"
                  min={0}
                  max={50}
                  value={form.annualDiscountPercent}
                  onChange={(e) => setForm({ ...form, annualDiscountPercent: Number(e.target.value) || 0 })}
                  className="w-full h-9 px-3 text-sm font-mono-num border border-slate-300 rounded-lg disabled:bg-slate-50"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tiêu đề SEO (Title Tag)</label>
                <input
                  disabled={!isSuperAdmin}
                  type="text"
                  value={form.seoTitle}
                  onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả SEO (Meta Description)</label>
                <textarea
                  disabled={!isSuperAdmin}
                  rows={2}
                  value={form.seoDescription}
                  onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                  className="w-full p-2.5 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <h3 className="text-sm font-bold text-slate-950">Tài khoản Ngân hàng VietQR &amp; Ví điện tử</h3>
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ngân hàng</label>
                  <input
                    disabled={!isSuperAdmin}
                    type="text"
                    value={form.bankName}
                    onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Số tài khoản</label>
                  <input
                    disabled={!isSuperAdmin}
                    type="text"
                    value={form.bankAccount}
                    onChange={(e) => setForm({ ...form, bankAccount: e.target.value })}
                    className="w-full h-9 px-3 text-sm font-mono-num border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tên chủ tài khoản</label>
                  <input
                    disabled={!isSuperAdmin}
                    type="text"
                    value={form.bankOwner}
                    onChange={(e) => setForm({ ...form, bankOwner: e.target.value })}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Số ví MoMo / ZaloPay</label>
                  <input
                    disabled={!isSuperAdmin}
                    type="text"
                    value={form.momoPhone}
                    onChange={(e) => setForm({ ...form, momoPhone: e.target.value })}
                    className="w-full h-9 px-3 text-sm font-mono-num border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-950">Công tắc bật / tắt tính năng Frontend &amp; Xử lý Tự động</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <label className="flex items-center gap-2 p-3 border border-slate-200 rounded-lg cursor-pointer">
                  <input
                    disabled={!isSuperAdmin}
                    type="checkbox"
                    checked={form.enableAiAdvisor}
                    onChange={(e) => setForm({ ...form, enableAiAdvisor: e.target.checked })}
                  />
                  <span>Cố vấn Tư vấn Tự động 24/7</span>
                </label>
                <label className="flex items-center gap-2 p-3 border border-slate-200 rounded-lg cursor-pointer">
                  <input
                    disabled={!isSuperAdmin}
                    type="checkbox"
                    checked={Boolean(form.enableOptionalAiBoost)}
                    onChange={(e) => setForm({ ...form, enableOptionalAiBoost: e.target.checked })}
                  />
                  <span>Hỗ trợ AI chữ viết tay (Tùy chọn)</span>
                </label>
                <label className="flex items-center gap-2 p-3 border border-slate-200 rounded-lg cursor-pointer">
                  <input
                    disabled={!isSuperAdmin}
                    type="checkbox"
                    checked={form.enableOnlineExams}
                    onChange={(e) => setForm({ ...form, enableOnlineExams: e.target.checked })}
                  />
                  <span>Kho đề thi GDPT 2018</span>
                </label>
                <label className="flex items-center gap-2 p-3 border border-slate-200 rounded-lg cursor-pointer">
                  <input
                    disabled={!isSuperAdmin}
                    type="checkbox"
                    checked={form.enableOnlinePayment}
                    onChange={(e) => setForm({ ...form, enableOnlinePayment: e.target.checked })}
                  />
                  <span>Thanh toán học phí QR</span>
                </label>
              </div>
            </div>
          </form>

          {canManageOperationalRbac && (
            <CloudflareInfraControlPanel
              canManage={canManageOperationalRbac}
              enableOptionalAiBoost={Boolean(form.enableOptionalAiBoost)}
              onToggleOptionalAiBoost={async (next) => {
                const nextForm = { ...form, enableOptionalAiBoost: next };
                setForm(nextForm);
                const saved = await saveSiteConfigPatch(
                  siteConfig,
                  nextForm,
                  currentUser.email,
                  isSuperAdmin,
                );
                onConfigSaved(saved);
                await onRefreshWorkspace?.();
              }}
              onRefreshWorkspace={onRefreshWorkspace}
            />
          )}

          {/* Official Production Mode & Sample Content Cleanup */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-950">
                  Chế độ Hoạt động Chính thức (Đã ngừng chế độ Mockdata / Demo)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Kiến trúc <strong>Cloudflare-First</strong> (đã ngắt hoàn toàn Cloud Firestore, chỉ giữ Google Sign-In &amp; Google Drive miễn phí). Mọi dữ liệu vận hành lưu tập trung trên <strong>Cloudflare D1 + KV + R2</strong> kèm sao lưu SHA-256 tự động hằng đêm.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200">
                <Check className="w-3.5 h-3.5" />
                <span>Hoạt động Chính thức</span>
              </span>
            </div>

            {isSuperAdmin && (
              <form
                onSubmit={handleGoLiveClean}
                className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
              >
                <p className="text-xs font-bold text-slate-900">
                  Dọn sạch bài viết / banner mẫu còn lại (tùy chọn của SuperAdmin)
                </p>
                <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={goLiveClearContent}
                      onChange={(e) => setGoLiveClearContent(e.target.checked)}
                    />
                    <span>Xóa bài viết Tin tức / Banner / Cộng đồng mẫu</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={goLiveClearExams}
                      onChange={(e) => setGoLiveClearExams(e.target.checked)}
                    />
                    <span>Xóa luôn kho đề trắc nghiệm khởi tạo ban đầu</span>
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={goLivePhrase}
                    onChange={(e) => setGoLivePhrase(e.target.value)}
                    placeholder="Nhập chính xác: CHUYEN CHINH THUC"
                    className="flex-1 min-w-[220px] h-9 px-3 text-xs font-mono-num bg-white border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={goLiveBusy || goLivePhrase.trim().toUpperCase() !== 'CHUYEN CHINH THUC'}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{goLiveBusy ? 'Đang dọn...' : 'Xác nhận dọn nội dung mẫu'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: IDENTITY POLICY MATRIX, SCOPED RBAC & AUDIT LOGS */}
      {subTab === 'rbac' && (
        <div className="space-y-6">
          <GmailAccessProvisioningPanel
            students={workspaceStudents || []}
            families={workspaceFamilies || []}
            backups={gmailAccessBackups || []}
            onRefresh={async () => {
              await onRefreshWorkspace?.();
            }}
          />

          <div className="grid md:grid-cols-2 gap-4">
            <div className="p-5 bg-white border border-slate-200 rounded-xl space-y-1.5">
              <p className="text-xs font-bold text-red-700 uppercase tracking-wider">SuperAdmin Hệ thống (Gốc)</p>
              <p className="font-mono-num text-sm font-bold text-slate-950">{SUPER_ADMIN_EMAIL}</p>
              <p className="text-xs text-slate-600">
                Giữ toàn bộ công tắc Chính sách Định danh (ngưỡng lớp dùng Gmail cá nhân, PIN, chế độ xem thử), cấp/gỡ Admin và kiểm soát Nhật ký hệ thống.
              </p>
            </div>
            <div className="p-5 bg-white border border-slate-200 rounded-xl space-y-1.5">
              <p className="text-xs font-bold text-blue-900 uppercase tracking-wider">Admin Vận hành (Gốc)</p>
              <p className="font-mono-num text-sm font-bold text-slate-950">{ADMIN_EMAIL}</p>
              <p className="font-mono-num text-sm font-bold text-slate-950">{ADMIN_EMAIL_SECONDARY}</p>
              <p className="text-xs text-slate-600">
                Đồng cấp quản trị vận hành (dưới cấp SuperAdmin): cấp/khóa tài khoản Giáo viên, Quản lý, Phụ huynh, Học sinh; gắn SĐT/Gmail &amp; cấp lại Mã PIN cho hồ sơ học sinh.
              </p>
            </div>
          </div>

          {/* SECTION 1: AUTH POLICY MATRIX (SUPER_ADMIN EDITABLE, ADMIN READ-ONLY) */}
          <form
            onSubmit={handleSaveAuthPolicy}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-950">
                  Bảng Chính sách Định danh &amp; Kiểm soát Truy cập (Auth Policy)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kiểm soát trực tiếp Cổng Phụ huynh, Cổng Vào lớp Học sinh và quy tắc độ tuổi dùng Gmail cá nhân.
                </p>
              </div>
              {isSuperAdmin ? (
                <button
                  type="submit"
                  disabled={savingPolicy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingPolicy ? 'Đang lưu...' : 'Lưu chính sách định danh'}</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Chỉ SuperAdmin được thay đổi chính sách gốc</span>
                </span>
              )}
            </div>

            <div className="grid md:grid-cols-2 gap-3 text-xs">
              {[
                {
                  key: 'allowParentPhoneLogin' as const,
                  label: 'Cho phép Phụ huynh đăng nhập bằng SĐT đã đăng ký',
                  desc: 'Áp dụng cho Cổng Phụ huynh (Học bạ & Học phí QR).',
                },
                {
                  key: 'requireParentPinOrCode' as const,
                  label: 'Bắt buộc kèm Mã PIN gia đình hoặc Mã HS con khi nhập SĐT',
                  desc: 'Ngăn người lạ dò số điện thoại xem trộm học bạ.',
                },
                {
                  key: 'allowParentGmailLogin' as const,
                  label: 'Cho phép Phụ huynh đăng nhập bằng Gmail (Google Auth)',
                  desc: 'Tự động nhận diện toàn bộ con gắn cùng Gmail Phụ huynh.',
                },
                {
                  key: 'requireAuthForClassroom' as const,
                  label: 'Yêu cầu xác thực khi vào giao diện Giáo viên & Học sinh',
                  desc: 'Hiển thị Cổng Xác thực Vào lớp trước khi mở TKB & Kho đề.',
                },
                {
                  key: 'allowStudentCodeLogin' as const,
                  label: 'Cho phép Học sinh vào lớp bằng Mã số học sinh',
                  desc: 'VD: NT-6A1-01 hoặc Mã liên kết nhanh NT6A1H.',
                },
                {
                  key: 'requirePhoneLast4ForStudentCode' as const,
                  label: 'Bắt buộc thêm 4 số cuối SĐT Phụ huynh khi nhập Mã HS',
                  desc: 'Tăng thêm 1 lớp xác minh phụ nếu cần bảo mật cao hơn.',
                },
                {
                  key: 'allowStudentParentPhoneLogin' as const,
                  label: 'Cho phép Học sinh vào lớp bằng SĐT Phụ huynh',
                  desc: 'Tự hiện danh sách chọn tên nếu gia đình có từ 2 con trở lên.',
                },
                {
                  key: 'allowStudentParentGmailLogin' as const,
                  label: 'Cho phép Học sinh vào lớp bằng Gmail Phụ huynh',
                  desc: 'Áp dụng cho mọi khối lớp (đặc biệt Tiểu học & Lớp 6–7).',
                },
                {
                  key: 'allowStudentPersonalGmail' as const,
                  label: 'Cho phép Học sinh đủ lớp dùng Gmail cá nhân vào lớp',
                  desc: 'Áp dụng theo ngưỡng lớp bên dưới hoặc ngoại lệ do Admin cấp.',
                },
                {
                  key: 'allowDemoPreview' as const,
                  label: 'Bật nút Xem thử vai trò / Điền mẫu thử trên giao diện',
                  desc: 'Nên tắt khi vận hành chính thức năm học để khóa tài khoản mẫu.',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className={`flex items-start gap-2.5 p-3.5 border rounded-lg ${
                    isSuperAdmin
                      ? 'border-slate-200 hover:bg-slate-50 cursor-pointer'
                      : 'border-slate-200 bg-slate-50/60 cursor-not-allowed'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!isSuperAdmin}
                    checked={Boolean(policyDraft[item.key])}
                    onChange={(e) =>
                      setPolicyDraft({ ...policyDraft, [item.key]: e.target.checked })
                    }
                    className="mt-0.5"
                  />
                  <div>
                    <p className="font-semibold text-slate-900">{item.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{item.desc}</p>
                  </div>
                </label>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs">
                <p className="font-bold text-slate-950">
                  Ngưỡng khối lớp tối thiểu để Học sinh được dùng Gmail cá nhân
                </p>
                <p className="text-slate-500 mt-0.5">
                  Học sinh nhỏ hơn lớp này cần vào bằng Mã HS, SĐT/Gmail Phụ huynh hoặc có ngoại lệ từ Admin.
                </p>
              </div>
              <select
                disabled={!isSuperAdmin}
                value={policyDraft.minGradeForPersonalGmail}
                onChange={(e) =>
                  setPolicyDraft({
                    ...policyDraft,
                    minGradeForPersonalGmail: Number(e.target.value),
                  })
                }
                className="h-9 px-3 text-xs font-semibold border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              >
                {[6, 7, 8, 9, 10, 11, 12].map((g) => (
                  <option key={g} value={g}>
                    Từ Lớp {g} trở lên {g === 8 ? '(Khuyến nghị)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </form>

          {/* SECTION 2: GMAIL RBAC INVITES & USERS (CLOUDFLARE D1-BACKED) */}
          {canManageOperationalRbac ? (
            <>
              <form
                onSubmit={handleCreateInvite}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-blue-900" />
                    <span>Cấp quyền trước theo địa chỉ Gmail (Lưu trên Cloudflare D1)</span>
                  </h2>
                  <div className="flex items-center gap-2">
                    {!isSuperAdmin && (
                      <span className="text-[11px] text-slate-500">
                        Phạm vi Admin: Quản lý, Giáo viên, Phụ huynh, Học sinh
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={rbacLoading}
                      onClick={() => void loadRbacDirectory()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${rbacLoading ? 'animate-spin' : ''}`} />
                      <span>Tải lại</span>
                    </button>
                  </div>
                </div>
                <div className="grid sm:grid-cols-4 gap-3">
                  <input
                    required
                    type="email"
                    value={newInvite.email}
                    onChange={(e) => setNewInvite({ ...newInvite, email: e.target.value })}
                    placeholder="giaovien@gmail.com *"
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                  <select
                    value={newInvite.role}
                    onChange={(e) =>
                      setNewInvite({
                        ...newInvite,
                        role: e.target.value as Exclude<UserRole, 'SUPER_ADMIN'>,
                      })
                    }
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {isSuperAdmin && <option value="ADMIN">Admin Vận hành</option>}
                    <option value="MANAGER">Người quản lý (TKB, Phòng &amp; Học vụ)</option>
                    <option value="TEACHER">Giáo viên</option>
                    <option value="PARENT">Phụ huynh</option>
                    <option value="STUDENT">Học sinh</option>
                  </select>
                  <input
                    type="text"
                    value={newInvite.displayName}
                    onChange={(e) => setNewInvite({ ...newInvite, displayName: e.target.value })}
                    placeholder="Tên hiển thị (tùy chọn)"
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="h-9 px-4 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    Lưu phân quyền Gmail
                  </button>
                </div>

                {invitesList.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 divide-y divide-slate-100">
                    {invitesList.map((inv) => {
                      const canRevoke = isSuperAdmin || inv.role !== 'ADMIN';
                      return (
                        <div
                          key={inv.email}
                          className="py-2.5 flex items-center justify-between gap-4 text-xs"
                        >
                          <div>
                            <span className="font-mono-num font-semibold text-slate-950">
                              {inv.email}
                            </span>
                            <span className="ml-2 text-blue-900 font-semibold">
                              {roleLabel(inv.role, 'vi')}
                            </span>
                            {inv.displayName && (
                              <span className="ml-2 text-slate-500">· {inv.displayName}</span>
                            )}
                          </div>
                          {canRevoke && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteInvite(inv.email)}
                              className="text-red-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Thu hồi</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </form>

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-900" />
                  <span>Tài khoản Gmail đã đăng nhập trên hệ thống ({usersList.length})</span>
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4 font-semibold">Gmail</th>
                        <th className="py-2 pr-4 font-semibold">Họ tên</th>
                        <th className="py-2 pr-4 font-semibold">Vai trò hiện tại</th>
                        <th className="py-2 pr-4 font-semibold text-right">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {usersList.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-4 text-slate-400">
                            Chưa có tài khoản Gmail nào ghi nhận trong danh bạ D1. Tài khoản sẽ tự động xuất hiện sau lần đăng nhập Google đầu tiên.
                          </td>
                        </tr>
                      ) : (
                        usersList.map((u) => {
                          const isProtectedRoot = u.email === SUPER_ADMIN_EMAIL;
                          const canEditRow =
                            !isProtectedRoot &&
                            (isSuperAdmin ||
                              (u.role !== 'SUPER_ADMIN' && u.role !== 'ADMIN'));
                          return (
                            <tr key={u.uid}>
                              <td className="py-2.5 pr-4 font-mono-num text-slate-900">{u.email}</td>
                              <td className="py-2.5 pr-4 font-medium text-slate-800">
                                {u.displayName}
                              </td>
                              <td className="py-2.5 pr-4">
                                <select
                                  disabled={!canEditRow}
                                  value={u.role}
                                  onChange={(e) =>
                                    void handleUpdateUserRole(u.uid, e.target.value as UserRole)
                                  }
                                  className="h-8 px-2.5 text-xs border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                                >
                                  {isSuperAdmin && <option value="SUPER_ADMIN">SuperAdmin</option>}
                                  {(isSuperAdmin || u.role === 'ADMIN') && (
                                    <option value="ADMIN">Admin Vận hành</option>
                                  )}
                                  <option value="MANAGER">Người quản lý (TKB &amp; Học vụ)</option>
                                  <option value="TEACHER">Giáo viên</option>
                                  <option value="PARENT">Phụ huynh</option>
                                  <option value="STUDENT">Học sinh</option>
                                </select>
                              </td>
                              <td className="py-2.5 pr-4 text-right whitespace-nowrap">
                                {canEditRow ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleUserActive(u.uid, !u.active)}
                                    className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                                      u.active
                                        ? 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100'
                                        : 'text-red-800 bg-red-50 hover:bg-red-100'
                                    }`}
                                  >
                                    {u.active ? 'Đang mở · Khóa' : 'Đang khóa · Mở lại'}
                                  </button>
                                ) : (
                                  <span className="text-slate-500 font-medium">
                                    {u.active ? 'Hoạt động' : 'Đã khóa'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600">
              Chỉ <strong>SuperAdmin ({SUPER_ADMIN_EMAIL})</strong> và <strong>Admin Vận hành</strong> mới có quyền quản trị danh bạ phân quyền Gmail trên Cloudflare D1.
            </div>
          )}

          {/* SECTION 2.5: DATA HEALTH AUDIT & 1-CLICK AUTO-REPAIR */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-blue-900" />
                  <span>Kiểm toán &amp; Chuẩn hóa Toàn vẹn Dữ liệu (Data Health Audit)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Quét tự động khóa ngoại Giáo viên – Phòng học – TKB, mã học sinh NT26 trùng, QR động và gom nhóm Gia đình nhiều con.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRunHealthCheck()}
                  disabled={healthLoading}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
                  <span>{healthLoading ? 'Đang kiểm toán...' : 'Kiểm tra ngay'}</span>
                </button>
                {canManageOperationalRbac && (
                  <button
                    type="button"
                    onClick={() => void handleAutoRepairHealth()}
                    disabled={healthRepairing}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>{healthRepairing ? 'Đang chuẩn hóa...' : 'Tự động sửa lỗi (1-Click)'}</span>
                  </button>
                )}
              </div>
            </div>

            {healthSummary.length > 0 && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 space-y-1">
                {healthSummary.map((line, i) => (
                  <p key={i}>• {line}</p>
                ))}
              </div>
            )}

            {healthReport && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-slate-500">Điểm Toàn vẹn</div>
                    <div
                      className={`text-lg font-extrabold font-mono-num mt-0.5 ${
                        healthReport.healthyScore >= 90
                          ? 'text-emerald-700'
                          : healthReport.healthyScore >= 70
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {healthReport.healthyScore}/100
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-slate-500">Giáo viên / Phòng</div>
                    <div className="text-sm font-bold font-mono-num text-slate-900 mt-1">
                      {healthReport.stats.teachers} GV · {healthReport.stats.rooms} Phòng
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-slate-500">Học sinh / Gia đình</div>
                    <div className="text-sm font-bold font-mono-num text-slate-900 mt-1">
                      {healthReport.stats.students} HS · {healthReport.stats.families} GĐ
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-slate-500">TKB / Mẫu in</div>
                    <div className="text-sm font-bold font-mono-num text-slate-900 mt-1">
                      {healthReport.stats.timetableSlots} ca · {healthReport.stats.printTemplates} mẫu
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-slate-500">Cảnh báo phát hiện</div>
                    <div className="text-lg font-extrabold font-mono-num text-slate-900 mt-0.5">
                      {healthReport.issues.length}
                    </div>
                  </div>
                </div>

                {healthReport.issues.length === 0 ? (
                  <p className="text-xs font-semibold text-emerald-700">
                    Tuyệt vời! Toàn bộ liên kết khóa ngoại, mã học sinh NT26, mã QR động và hộ gia đình đều đồng bộ chuẩn.
                  </p>
                ) : (
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {healthReport.issues.slice(0, 20).map((issue) => (
                      <div key={issue.id} className="px-3 py-2 text-xs flex items-start justify-between gap-3">
                        <div>
                          <span className="font-bold text-slate-900">{issue.entityLabel}</span>
                          <p className="text-slate-600 mt-0.5">{issue.detail}</p>
                        </div>
                        <span
                          className={`font-bold shrink-0 ${
                            issue.severity === 'HIGH'
                              ? 'text-red-700'
                              : issue.severity === 'MEDIUM'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {issue.autoFixable ? 'Tự sửa được' : 'Cần rà soát'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* SECTION 2.6: ADMIN STORAGE & RUNTIME DIAGNOSTICS (D1 / R2 / STATE VERSION) */}
          {canManageOperationalRbac && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-blue-900" />
                    <span>Chẩn đoán Hạ tầng Lưu trữ (D1 / R2 / Khóa phiên bản State)</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Kiểm tra phiên bản khóa ghi đồng thời (Optimistic Lock), trạng thái kết nối Cloudflare D1, kho ảnh R2/Local và tổng số bản ghi hệ thống.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSyncD1Relational()}
                    disabled={d1SyncBusy}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>{d1SyncBusy ? 'Đang đồng bộ SQL...' : 'Đồng bộ 7 bảng SQL D1'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLoadDiagnostics()}
                    disabled={diagLoading}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${diagLoading ? 'animate-spin' : ''}`} />
                    <span>{diagLoading ? 'Đang kiểm tra...' : 'Tải thông số hạ tầng'}</span>
                  </button>
                </div>
              </div>

              {diagnostics && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                      <div className="text-slate-500">Môi trường chạy</div>
                      <div className="font-mono-num font-bold text-blue-950 mt-1">
                        {diagnostics.runtime === 'CLOUDFLARE_WORKERS'
                          ? 'Cloudflare Workers'
                          : 'Node Express'}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                      <div className="text-slate-500">State Version Lock</div>
                      <div className="font-mono-num text-base font-extrabold text-emerald-700 mt-0.5">
                        v{diagnostics.stateVersion}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                      <div className="text-slate-500">Cloudflare D1 / SQL</div>
                      <div className="font-mono-num font-bold text-slate-900 mt-1">
                        {diagnostics.storage.d1Bound
                          ? `D1 Bật · ${diagnostics.storage.d1RelationalCounts?.students ?? diagnostics.counts.students} HS SQL`
                          : 'JSON Store cục bộ'}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                      <div className="text-slate-500">Kho Media (R2/Local)</div>
                      <div className="font-mono-num font-bold text-slate-900 mt-1">
                        {diagnostics.storage.r2Bound
                          ? `R2 · ${diagnostics.storage.r2MediaCount ?? 0} tệp`
                          : `Local: ${diagnostics.storage.localUploadsCount} tệp`}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono-num text-slate-600">
                    <span>HS: {diagnostics.counts.students}</span>
                    <span>GV: {diagnostics.counts.teachers}</span>
                    <span>Phòng: {diagnostics.counts.rooms}</span>
                    <span>Ca TKB: {diagnostics.counts.timetableSlots}</span>
                    <span>Bản ghi điểm: {diagnostics.counts.scores}</span>
                    <span>Học phí: {diagnostics.counts.tuition}</span>
                    <span>Audit: {diagnostics.counts.auditLogs}</span>
                  </div>
                  {diagnostics.security && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                      <div className="px-2.5 py-1.5 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                        <span className="text-slate-600">SESSION_SECRET</span>
                        <span className={diagnostics.security.sessionSecretConfigured ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
                          {diagnostics.security.sessionSecretConfigured ? 'Đã cấu hình' : 'Tạm thời'}
                        </span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                        <span className="text-slate-600">GEMINI_API_KEY</span>
                        <span className={diagnostics.security.geminiConfigured ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
                          {diagnostics.security.geminiConfigured ? 'Sẵn sàng' : 'Chưa gắn'}
                        </span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                        <span className="text-slate-600">ADMIN_PASSCODE</span>
                        <span className={diagnostics.security.adminPasscodeConfigured ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
                          {diagnostics.security.adminPasscodeConfigured ? 'Đã cấu hình' : 'Chưa gắn'}
                        </span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                        <span className="text-slate-600">KV Edge Cache</span>
                        <span className={diagnostics.storage.kvBound ? 'font-bold text-emerald-700' : 'font-bold text-slate-500'}>
                          {diagnostics.storage.kvBound
                            ? diagnostics.storage.kvCacheReady
                              ? 'KV-HIT Sẵn sàng'
                              : 'Đã gắn'
                            : 'Local Dev'}
                        </span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                        <span className="text-slate-600">Thu hồi JWT (Logout)</span>
                        <span className="font-bold text-emerald-700">
                          {diagnostics.security.tokenRevocationEnabled ? 'Bật (KV Revoke)' : 'Cơ bản'}
                        </span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
                        <span className="text-slate-600">Chế độ Chính thức</span>
                        <span className={diagnostics.security.productionMode ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
                          {diagnostics.security.productionMode ? 'Khóa thật (Tắt Mock)' : 'Chưa bật'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SECTION 2.6: CLOUDFLARE EDGE & AI OPERATIONS CENTER (PHASES 1, 2 & 3) */}
          {canManageOperationalRbac && (
            <CloudflareEdgeCenter
              students={workspace?.students || workspaceStudents}
              isAdmin={canManageOperationalRbac}
            />
          )}

          {/* SECTION 2.65: CLOUDFLARE R2 MEDIA VAULT MANAGER */}
          {canManageOperationalRbac && (
            <R2MediaVaultPanel
              canDelete={canManageOperationalRbac}
              onSelectUrl={(url) => {
                setForm((prev) => ({ ...prev, heroImageUrl: url }));
                setStatusMsg('Đã chọn ảnh từ kho Cloudflare R2 làm Ảnh đại diện chính (vào tab Nội dung để nhấn Lưu).');
              }}
            />
          )}

          {/* SECTION 2.7: SNAPSHOT BACKUP/RESTORE (SHA-256) & ARCHIVE TRASH RESTORE */}
          {canManageOperationalRbac && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                    <ArchiveRestore className="w-4 h-4 text-blue-900" />
                    <span>Sao lưu Snapshot (SHA-256) &amp; Khôi phục Hồ sơ Lưu trữ</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Xuất bản sao lưu toàn CSDL có mã kiểm tra toàn vẹn SHA-256 (tự ẩn mật khẩu quản trị) và khôi phục nhanh học sinh / giáo viên đã xóa tạm.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => void handleDownloadBackup()}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{backupBusy ? 'Đang xuất...' : 'Tải bản Sao lưu JSON'}</span>
                  </button>
                  {isSuperAdmin && (
                    <label className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-amber-950 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Nạp tệp Khôi phục (.json)</span>
                      <input
                        type="file"
                        accept=".json,application/json"
                        onChange={handleSelectSnapshotFile}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              {snapshotPreview && isSuperAdmin && (
                <div className="p-4 bg-amber-50/70 border border-amber-300 rounded-xl space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-amber-950">
                      Xem trước đối chiếu trước khi khôi phục (Dry-Run) · v{snapshotPreview.incomingStateVersion}
                    </p>
                    <span className="font-mono-num font-bold text-emerald-800">
                      {snapshotPreview.checksumValid ? 'SHA-256 Hợp lệ' : 'Bản không có SHA-256'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num">
                    {Object.keys(snapshotPreview.incomingCounts).map((k) => (
                      <div key={k} className="bg-white border border-amber-200 rounded-lg p-2">
                        <span className="text-[10px] uppercase text-slate-500 block">{k}</span>
                        <span className="text-slate-600">{snapshotPreview.currentCounts[k] ?? 0}</span>
                        <span className="mx-1 text-slate-400">→</span>
                        <strong className="text-blue-950">{snapshotPreview.incomingCounts[k] ?? 0}</strong>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={restoreConfirmPhrase}
                      onChange={(e) => setRestoreConfirmPhrase(e.target.value)}
                      placeholder='Nhập chính xác: KHOI PHUC NHAN TRI'
                      className="flex-1 min-w-[220px] h-9 px-3 bg-white border border-amber-300 rounded-lg font-mono-num text-xs"
                    />
                    <button
                      type="button"
                      disabled={restoreBusy || restoreConfirmPhrase.trim().toUpperCase() !== 'KHOI PHUC NHAN TRI'}
                      onClick={() => void handleConfirmRestoreSnapshot()}
                      className="h-9 px-4 rounded-lg bg-red-700 hover:bg-red-800 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {restoreBusy ? 'Đang khôi phục...' : 'Xác nhận Khôi phục CSDL'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSnapshotPreview(null);
                        setPendingSnapshot(null);
                      }}
                      className="h-9 px-3 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}

              {/* Archive Trash: Students & Teachers */}
              <div className="grid md:grid-cols-2 gap-4 text-xs">
                <div className="border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                  <p className="font-bold text-slate-900">
                    Kho lưu trữ Học sinh đã xóa ({archivedStudents.length})
                  </p>
                  {archivedStudents.length === 0 ? (
                    <p className="text-slate-400">Chưa có hồ sơ học sinh nào trong kho lưu trữ.</p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {archivedStudents.map((st) => (
                        <div
                          key={st.id}
                          className="flex items-center justify-between gap-2 p-2 bg-slate-50 rounded-lg"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">
                              {st.fullName} <span className="font-mono-num font-normal text-slate-500">({st.code})</span>
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {st.centerClass} · Bảo lưu {st.preservedScoresCount} điểm, {st.preservedTuitionCount} HP
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={restoringArchiveId === st.id}
                            onClick={() => void handleRestoreArchive('students', st.id, st.fullName)}
                            className="shrink-0 px-2.5 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {restoringArchiveId === st.id ? '...' : 'Khôi phục'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                  <p className="font-bold text-slate-900">
                    Kho lưu trữ Giáo viên đã xóa ({archivedTeachers.length})
                  </p>
                  {archivedTeachers.length === 0 ? (
                    <p className="text-slate-400">Chưa có hồ sơ giáo viên nào trong kho lưu trữ.</p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {archivedTeachers.map((tc) => (
                        <div
                          key={tc.id}
                          className="flex items-center justify-between gap-2 p-2 bg-slate-50 rounded-lg"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">
                              {tc.name} <span className="text-slate-500 font-normal">({tc.shortName})</span>
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {(tc.subjects || []).join(', ')}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={restoringArchiveId === tc.id}
                            onClick={() => void handleRestoreArchive('teachers', tc.id, tc.name)}
                            className="shrink-0 px-2.5 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {restoringArchiveId === tc.id ? '...' : 'Khôi phục'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Phase 7: Auto-Backup Vault (Cloudflare R2 / Local) */}
              <div className="border-t border-slate-100 pt-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">
                      Kho Sao lưu Tự động Hằng đêm ({autoBackupStorage} · Xoay vòng 30 ngày)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Cron tự động sao lưu mỗi đêm lên Cloudflare R2 (hoặc .data/backups) kèm mã kiểm tra SHA-256.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={autoBackupBusy}
                      onClick={() => void handleLoadAutoBackups()}
                      className="h-9 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Tải danh sách
                    </button>
                    <button
                      type="button"
                      disabled={autoBackupBusy}
                      onClick={() => void handleRunAutoBackupNow()}
                      className="h-9 px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      {autoBackupBusy ? 'Đang chạy...' : 'Chụp Sao lưu ngay'}
                    </button>
                  </div>
                </div>

                {autoBackups.length > 0 && (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-48 overflow-y-auto">
                    {autoBackups.map((bk) => (
                      <div key={bk.key} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="font-mono-num">
                          <span className="font-semibold text-slate-900">{bk.filename}</span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-slate-500">{(bk.sizeBytes / 1024).toFixed(1)} KB</span>
                        </div>
                        {isSuperAdmin && (
                          <button
                            type="button"
                            disabled={autoBackupBusy}
                            onClick={() => void handlePreviewAutoBackup(bk.filename)}
                            className="px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 font-semibold cursor-pointer"
                          >
                            Xem trước &amp; Khôi phục
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {selectedAutoBackupFile && autoBackupPreview && isSuperAdmin && (
                  <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 space-y-2.5">
                    <p className="font-bold text-amber-950">
                      Khôi phục từ {selectedAutoBackupFile} · SHA-256:{' '}
                      {autoBackupPreview.checksumValid ? 'Hợp lệ' : 'Chưa xác thực'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={autoRestorePhrase}
                        onChange={(e) => setAutoRestorePhrase(e.target.value)}
                        placeholder="Nhập: KHOI PHUC NHAN TRI"
                        className="flex-1 min-w-[200px] h-9 px-3 bg-white border border-amber-300 rounded-lg font-mono-num text-xs"
                      />
                      <button
                        type="button"
                        disabled={
                          autoBackupBusy ||
                          autoRestorePhrase.trim().toUpperCase() !== 'KHOI PHUC NHAN TRI'
                        }
                        onClick={() => void handleConfirmAutoBackupRestore()}
                        className="h-9 px-3.5 rounded-lg bg-red-700 hover:bg-red-800 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        Xác nhận Khôi phục
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAutoBackupFile(null);
                          setAutoBackupPreview(null);
                        }}
                        className="h-9 px-3 rounded-lg bg-white border border-slate-300 text-slate-700 cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 2.8: PAGINATED HISTORY EXPLORER (ATTENDANCE / AUDIT / REMINDERS) */}
          {canManageOperationalRbac && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-950">
                    Tra cứu Lịch sử Phân trang (Tối ưu tải dữ liệu lớn)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Truy vấn theo trang độc lập cho lịch sử Điểm danh, Nhật ký Hệ thống và Lịch sử gửi nhắc học.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={histEntity}
                    onChange={(e) => {
                      const next = e.target.value as 'attendance' | 'audit' | 'reminders';
                      setHistEntity(next);
                      void handleLoadPaginatedHistory(next, 1, histSearch);
                    }}
                    className="h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="attendance">Lịch sử Điểm danh</option>
                    <option value="audit">Nhật ký Audit hệ thống</option>
                    <option value="reminders">Nhật ký Nhắc lịch học</option>
                  </select>
                  <input
                    type="text"
                    value={histSearch}
                    onChange={(e) => setHistSearch(e.target.value)}
                    placeholder="Tìm tên, lớp, sự kiện..."
                    className="h-9 px-3 border border-slate-300 rounded-lg w-44"
                  />
                  <button
                    type="button"
                    disabled={histLoading}
                    onClick={() => void handleLoadPaginatedHistory(histEntity, 1, histSearch)}
                    className="h-9 px-3.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-semibold cursor-pointer"
                  >
                    {histLoading ? 'Đang tải...' : 'Tra cứu'}
                  </button>
                </div>
              </div>

              {histData && (
                <div className="space-y-3">
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {histData.items.length === 0 ? (
                      <p className="p-4 text-slate-500">Không có bản ghi nào khớp điều kiện.</p>
                    ) : (
                      histData.items.map((item, idx) => (
                        <div key={String(item.id || idx)} className="px-3.5 py-2.5 flex flex-wrap justify-between gap-2">
                          <span className="font-medium text-slate-900">
                            {String(
                              item.studentName || item.action || item.recipientName || 'Bản ghi',
                            )}
                            {item.centerClass ? ` · ${String(item.centerClass)}` : ''}
                            {item.targetLabel ? ` · ${String(item.targetLabel)}` : ''}
                          </span>
                          <span className="text-slate-600 truncate max-w-md">
                            {String(item.detail || item.note || item.shiftLabel || item.status || '')}
                          </span>
                          <span className="font-mono-num text-[11px] text-slate-400">
                            {String(item.date || item.createdAt || item.sentAt || '').slice(0, 16)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-600">
                    <span>
                      Trang {histData.page}/{histData.totalPages} · Tổng {histData.total} bản ghi
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={histData.page <= 1 || histLoading}
                        onClick={() => void handleLoadPaginatedHistory(histEntity, histData.page - 1, histSearch)}
                        className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
                      >
                        Trang trước
                      </button>
                      <button
                        type="button"
                        disabled={histData.page >= histData.totalPages || histLoading}
                        onClick={() => void handleLoadPaginatedHistory(histEntity, histData.page + 1, histSearch)}
                        className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 cursor-pointer"
                      >
                        Trang sau
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: ACCESS AUDIT LOGS */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                <History className="w-4 h-4 text-blue-900" />
                <span>Nhật ký Định danh &amp; Thay đổi Quyền (Audit Log)</span>
              </h2>
              <span className="font-mono-num text-[11px] text-slate-500">
                {auditLogs.length} bản ghi gần nhất
              </span>
            </div>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-400">Chưa có sự kiện định danh nào được ghi nhận.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Thời gian</th>
                      <th className="py-2 pr-3 font-semibold">Tác nhân</th>
                      <th className="py-2 pr-3 font-semibold">Hành động</th>
                      <th className="py-2 pr-3 font-semibold">Đối tượng</th>
                      <th className="py-2 pr-3 font-semibold">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.slice(0, 20).map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-3 font-mono-num text-slate-500 whitespace-nowrap">
                          {log.createdAt.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="py-2.5 pr-3 font-mono-num text-slate-800 whitespace-nowrap">
                          {log.actorEmail}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-blue-900 whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-slate-900 whitespace-nowrap">
                          {log.targetLabel || log.target || '—'}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">{log.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
