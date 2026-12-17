import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Camera,
  Check,
  Copy,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FolderOpen,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Pencil,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { PrintTemplate, SiteConfig, StudentAccessStatus, StudentRecord } from '../types';
import { apiRequest, type WorkspacePayload } from '../lib/api';
import { isStudentPublished, sanitizeLevelVisibility } from '../lib/gradeLevelConfig';
import {
  buildZaloAccessCardText,
  DEFAULT_AUTH_POLICY,
  generateAccessPin,
} from '../lib/identityPolicy';
import { compressImageFile } from '../lib/imageOptimizer';
import {
  buildDeterministicQrToken,
  buildStudentQrUrl,
  generateSmartStudentCode,
} from '../lib/smartCodeAndQr';
import { renderQrDataUrl } from '../lib/qrRenderer';
import { buildStudentQrCardsHtml } from '../lib/brandedDocumentExporter';
import { ensureSystemPrintTemplates, type WorkspaceIndexes } from '../lib/workspaceIntegrity';
import { BrandedPrintModal } from './BrandedPrintModal';
import { UniversalSmartImportModal } from './UniversalSmartImportModal';
import { QrAttendanceScannerModal, StudentQrCardModal } from './StudentQrHub';
import { CustomPrintTemplateStudio } from './CustomPrintTemplateStudio';
import { InlineErrorAlert } from './ContextualReloginBanner';
import { SchoolSelectField } from './SchoolSelectField';
import { SafeDeleteConfirmModal } from './SafeDeleteConfirmModal';
import { StudentAvatarModal, StudentAvatarThumb } from './StudentAvatarEditor';
import { CenterClassManagerModal, CenterClassSelect } from './CenterClassManagerPanel';
import type { CrossNavIntent, QuickDrawerTarget } from './EntityQuickDrawer';
import { StudentQuickFilterReviewGroupsTab } from './StudentQuickFilterReviewGroupsTab';
import { reconcileReviewGroupsFromState } from '../lib/reviewGroupsEngine';

const NotebookLabelStudioTab = lazy(() =>
  import('./NotebookLabelStudioTab').then((m) => ({ default: m.NotebookLabelStudioTab })),
);
const StudentOnboardingKitModal = lazy(() =>
  import('./StudentOnboardingKitModal').then((m) => ({ default: m.StudentOnboardingKitModal })),
);

interface StudentsAttendanceModuleProps {
  workspace: WorkspacePayload;
  indexes?: WorkspaceIndexes | null;
  siteConfig?: SiteConfig;
  onRefresh: () => Promise<void>;
  initialClassFilter?: string;
  initialShiftLabel?: string;
  initialTeacherId?: string;
  quickAction?: { nonce: number; type: 'CREATE' | 'IMPORT' } | null;
  onOpenDrawer?: (target: QuickDrawerTarget) => void;
  onCrossNavigate?: (intent: CrossNavIntent) => void;
  onRequestRelogin?: () => void;
}

interface PreviewRow {
  fullName: string;
  schoolClass: string;
  school: string;
  centerClass: string;
  parentPhone: string;
  homeroomTeacher: string;
}

function parseDelimitedText(text: string): Record<string, string>[] {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const delimiter = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  const headers = splitLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = vals[i] ?? '';
    });
    return obj;
  });
}

export const StudentsAttendanceModule: React.FC<StudentsAttendanceModuleProps> = ({
  workspace,
  indexes,
  siteConfig,
  onRefresh,
  initialClassFilter,
  initialShiftLabel,
  initialTeacherId,
  quickAction,
  onOpenDrawer,
  onCrossNavigate,
  onRequestRelogin,
}) => {
  const isStaff =
    workspace.user.role === 'SUPER_ADMIN' ||
    workspace.user.role === 'ADMIN' ||
    workspace.user.role === 'MANAGER' ||
    workspace.user.role === 'TEACHER';
  const canManageTemplates =
    workspace.user.role === 'SUPER_ADMIN' ||
    workspace.user.role === 'ADMIN' ||
    workspace.user.role === 'MANAGER';
  const isAdmin =
    workspace.user.role === 'SUPER_ADMIN' || workspace.user.role === 'ADMIN';
  const minGradeForGmail =
    workspace.authPolicy?.minGradeForPersonalGmail ??
    DEFAULT_AUTH_POLICY.minGradeForPersonalGmail;

  const [activeSubTab, setActiveSubTab] = useState<'ROSTER' | 'QUICK_FILTER' | 'LABELS'>('ROSTER');
  const [labelPreselectedIds, setLabelPreselectedIds] = useState<string[]>([]);
  const reviewGroupCount = useMemo(
    () =>
      reconcileReviewGroupsFromState(
        workspace.reviewGroups,
        workspace.timetable,
        workspace.students,
        workspace.centerClasses,
      ).length,
    [workspace.reviewGroups, workspace.timetable, workspace.students, workspace.centerClasses],
  );
  const [search, setSearch] = useState(initialClassFilter || '');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | 'CAP_1' | 'CAP_2' | 'CAP_3'>('ALL');
  const [showHiddenLevels, setShowHiddenLevels] = useState(false);
  const [classSelect, setClassSelect] = useState<string>(initialClassFilter || 'ALL');
  const [teacherFilter, setTeacherFilter] = useState<string>(initialTeacherId || 'ALL');
  const [serviceFilter, setServiceFilter] = useState<'ALL' | 'BOARDING' | 'SHUTTLE' | 'ANNUAL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL');
  const [shiftLabel, setShiftLabel] = useState(initialShiftLabel || 'Chiều Ca 2 (15:15–16:45)');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [onboardingStudent, setOnboardingStudent] = useState<StudentRecord | null>(null);
  const [recentCreatedRef, setRecentCreatedRef] = useState<{ id?: string; fullName: string; parentPhone: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [customPrintOpen, setCustomPrintOpen] = useState(false);
  const [localTemplates, setLocalTemplates] = useState<PrintTemplate[]>(() =>
    ensureSystemPrintTemplates(workspace.printTemplates),
  );

  useEffect(() => {
    if (initialClassFilter) {
      setClassSelect(initialClassFilter);
      setSearch('');
      setGradeFilter('ALL');
      setTeacherFilter('ALL');
    }
    if (initialTeacherId) {
      setTeacherFilter(initialTeacherId);
      setClassSelect('ALL');
      setSearch('');
      setGradeFilter('ALL');
    }
    if (initialShiftLabel) {
      setShiftLabel(initialShiftLabel);
    }
  }, [initialClassFilter, initialTeacherId, initialShiftLabel]);

  // Per-Student Identity & Access Binding Modal (Admin / SuperAdmin)
  const [editingAccessStudent, setEditingAccessStudent] = useState<StudentRecord | null>(null);
  const [deletingStudent, setDeletingStudent] = useState<StudentRecord | null>(null);
  const [accessForm, setAccessForm] = useState({
    parentPhone: '',
    parentSecondaryPhone: '',
    parentEmailsText: '',
    studentEmail: '',
    allowPersonalGmailOverride: false,
    accessPin: '',
    parentLinkCode: '',
    accessStatus: 'ACTIVE' as StudentAccessStatus,
    accessNote: '',
  });
  const [savingAccess, setSavingAccess] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [optimisticAttendance, setOptimisticAttendance] = useState<
    Record<string, 'PRESENT' | 'LATE' | 'EXCUSED' | 'MAKEUP_EVENING'>
  >({});

  // Smart Import State (CSV/Excel + Image OCR)
  const [showImport, setShowImport] = useState(false);
  const [importPreview, setImportPreview] = useState<PreviewRow[]>([]);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [importing, setImporting] = useState(false);

  // Add Single Student State
  const [showAdd, setShowAdd] = useState(false);
  const [newStudent, setNewStudent] = useState({
    fullName: '',
    grade: 7,
    centerClass: 'Lớp 7A1',
    schoolClass: '7A2',
    school: 'THCS Lý Thường Kiệt',
    studentPhone: '',
    studentEmail: '',
    parentName: '',
    parentPhone: '',
    parentZaloSameAsPhone: true,
    parentZalo: '',
    parentEmailsText: '',
    hasBoarding: true,
    hasShuttle: false,
  });

  // Multi-Dimensional Smart Import, Dynamic QR Card & Camera Attendance Scanner
  const [smartImportOpen, setSmartImportOpen] = useState(false);
  const lastQuickNonceRef = React.useRef<number>(0);

  useEffect(() => {
    if (!quickAction || !isStaff || quickAction.nonce === lastQuickNonceRef.current) return;
    lastQuickNonceRef.current = quickAction.nonce;
    if (quickAction.type === 'CREATE') {
      setShowAdd(true);
    } else if (quickAction.type === 'IMPORT') {
      setSmartImportOpen(true);
    }
  }, [quickAction, isStaff]);
  const [qrCardStudent, setQrCardStudent] = useState<StudentRecord | null>(null);
  const [avatarStudent, setAvatarStudent] = useState<StudentRecord | null>(null);
  const [classManagerOpen, setClassManagerOpen] = useState(false);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [classQrPrintHtml, setClassQrPrintHtml] = useState<string | null>(null);
  const [buildingClassQr, setBuildingClassQr] = useState(false);

  // Fast Multi-Select Bulk Edit & 1-Row Quick Add
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMoveClass, setBulkMoveClass] = useState('');
  const [bulkTeacherId, setBulkTeacherId] = useState('');
  const [quickStu, setQuickStu] = useState({
    fullName: '',
    centerClass: 'Lớp 7A1',
    parentPhone: '',
    hasBoarding: true,
    hasShuttle: false,
  });
  const [quickStuBusy, setQuickStuBusy] = useState(false);

  const previewSmartCode = useMemo(
    () =>
      generateSmartStudentCode(
        newStudent.centerClass,
        workspace.students.map((s) => s.code),
      ),
    [newStudent.centerClass, workspace.students],
  );

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    workspace.students.forEach((s) => {
      if (s.centerClass) set.add(s.centerClass);
    });
    return Array.from(set).sort();
  }, [workspace.students]);

  const mergedTemplates = useMemo(
    () => ensureSystemPrintTemplates(workspace.printTemplates?.length ? workspace.printTemplates : localTemplates),
    [workspace.printTemplates, localTemplates],
  );

  const teacherStudentIds = useMemo(() => {
    if (teacherFilter === 'ALL') return null;
    const fromIndex = indexes?.studentsByTeacherId.get(teacherFilter);
    if (fromIndex) return new Set(fromIndex.map((s) => s.id));
    const tea = workspace.teachers.find((t) => t.id === teacherFilter);
    return new Set(
      workspace.students
        .filter(
          (st) =>
            st.homeroomTeacherId === teacherFilter ||
            (tea && (st.homeroomTeacher === tea.shortName || st.homeroomTeacher === tea.name)),
        )
        .map((s) => s.id),
    );
  }, [teacherFilter, indexes, workspace.students, workspace.teachers]);

  const levelVis = useMemo(
    () => sanitizeLevelVisibility(workspace.levelVisibility),
    [workspace.levelVisibility],
  );
  const enforceCmsLevelFilter = levelVis.applyInCmsViews !== false && !showHiddenLevels;
  const hiddenByLevelCount = useMemo(
    () => workspace.students.filter((st) => !isStudentPublished(st, levelVis)).length,
    [workspace.students, levelVis],
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.students.filter((st) => {
      if (enforceCmsLevelFilter && !isStudentPublished(st, levelVis)) return false;
      if (gradeFilter !== 'ALL' && st.level !== gradeFilter) return false;
      if (classSelect !== 'ALL' && st.centerClass !== classSelect) return false;
      if (teacherStudentIds && !teacherStudentIds.has(st.id)) return false;
      if (serviceFilter === 'BOARDING' && !st.hasBoarding) return false;
      if (serviceFilter === 'SHUTTLE' && !st.hasShuttle) return false;
      if (serviceFilter === 'ANNUAL' && !st.annualPrepaid) return false;
      if (statusFilter !== 'ALL' && st.status !== statusFilter) return false;
      if (!q) return true;
      return (
        st.fullName.toLowerCase().includes(q) ||
        st.centerClass.toLowerCase().includes(q) ||
        st.school.toLowerCase().includes(q) ||
        st.code.toLowerCase().includes(q) ||
        st.parentName.toLowerCase().includes(q) ||
        st.parentPhone.toLowerCase().includes(q)
      );
    });
  }, [
    workspace.students,
    enforceCmsLevelFilter,
    levelVis,
    search,
    gradeFilter,
    classSelect,
    teacherStudentIds,
    serviceFilter,
    statusFilter,
  ]);

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (gradeFilter !== 'ALL') parts.push(gradeFilter === 'CAP_1' ? 'Cấp 1' : gradeFilter === 'CAP_2' ? 'Cấp 2' : 'Cấp 3');
    if (classSelect !== 'ALL') parts.push(`Lớp ${classSelect}`);
    if (teacherFilter !== 'ALL') {
      const t = workspace.teachers.find((item) => item.id === teacherFilter);
      if (t) parts.push(`GV: ${t.shortName}`);
    }
    if (serviceFilter === 'BOARDING') parts.push('Có Bán trú');
    if (serviceFilter === 'SHUTTLE') parts.push('Có Đưa rước');
    if (serviceFilter === 'ANNUAL') parts.push('Đóng 12 tháng');
    if (statusFilter !== 'ALL') parts.push(statusFilter === 'ACTIVE' ? 'Đang học' : 'Tạm nghỉ');
    if (search.trim()) parts.push(`Từ khóa "${search.trim()}"`);
    return parts.length > 0 ? parts.join(' · ') : 'Toàn bộ danh sách Học sinh Trung tâm';
  }, [gradeFilter, classSelect, teacherFilter, serviceFilter, statusFilter, search, workspace.teachers]);

  async function handlePrintFilteredQrCards() {
    if (filteredStudents.length === 0) return;
    setBuildingClassQr(true);
    setErrorMsg('');
    try {
      const cards: { student: StudentRecord; qrDataUrl: string; qrUrl: string }[] = [];
      for (const st of filteredStudents) {
        const token = st.qrToken || buildDeterministicQrToken(st.id, st.code);
        const qrUrl = buildStudentQrUrl(token);
        const qrDataUrl = await renderQrDataUrl(qrUrl, 240);
        cards.push({ student: st, qrDataUrl, qrUrl });
      }
      const html = buildStudentQrCardsHtml({
        cards,
        siteConfig,
        title: `Bộ Thẻ QR Học sinh (${filteredStudents.length} em)`,
      });
      setClassQrPrintHtml(html);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tạo bộ thẻ QR in A4.');
    } finally {
      setBuildingClassQr(false);
    }
  }

  async function handleQuickAttendance(
    studentId: string,
    status: 'PRESENT' | 'LATE' | 'EXCUSED' | 'MAKEUP_EVENING',
  ) {
    setErrorMsg('');
    const prevStatus = optimisticAttendance[studentId];
    setOptimisticAttendance((prev) => ({ ...prev, [studentId]: status }));
    try {
      await apiRequest('/api/v1/attendance', {
        method: 'POST',
        body: JSON.stringify({ studentId, shiftLabel, status }),
      });
      await onRefresh();
      setFeedbackMsg('Đã ghi nhận điểm danh và gửi thông báo đẩy tới phụ huynh.');
    } catch (err: unknown) {
      setOptimisticAttendance((prev) => {
        const next = { ...prev };
        if (prevStatus) next[studentId] = prevStatus;
        else delete next[studentId];
        return next;
      });
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi ghi nhận điểm danh.');
    }
  }

  function handleDownloadCsvTemplate() {
    const csv =
      '\uFEFFHọ và tên,Lớp,Trường,Lớp TT,SĐT,Giáo viên\n' +
      'Nguyễn Minh Khôi,7A3,THCS Lý Thường Kiệt,Lớp 7A1,0918 *** 221,Cô Nghi\n' +
      'Lê Hoàng Bảo Ngọc,6A4,THCS Nguyễn Trãi,Lớp 6A2,0939 *** 884,Cô Mẫn\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Mau-Danh-Sach-Hoc-Sinh-NhanTri.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleExcelUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = String(evt.target?.result || '');
        const jsonRows = parseDelimitedText(text);
        const mapped: PreviewRow[] = jsonRows
          .map((r) => ({
            fullName: String(r['Họ và tên'] || r['HO VA TEN'] || r['fullName'] || r['Name'] || '').trim(),
            schoolClass: String(r['Lớp'] || r['LOP'] || r['schoolClass'] || '7A').trim(),
            school: String(r['Trường'] || r['TRUONG'] || r['school'] || 'THCS Lý Thường Kiệt').trim(),
            centerClass: String(r['Lớp TT'] || r['centerClass'] || 'Lớp 7A1').trim(),
            parentPhone: String(r['SĐT'] || r['Ghi chú'] || r['parentPhone'] || '0918 *** 000').trim(),
            homeroomTeacher: String(r['Giáo viên'] || r['homeroomTeacher'] || 'Cô Nghi').trim(),
          }))
          .filter((r) => r.fullName.length > 1);
        if (mapped.length === 0) {
          setErrorMsg('File CSV từ Excel cần có dòng tiêu đề gồm cột "Họ và tên". Bạn có thể tải file mẫu bên cạnh.');
        } else {
          setImportPreview(mapped);
          setFeedbackMsg(`Đã đọc ${mapped.length} học sinh từ bảng tính. Kiểm tra và bấm Xác nhận nhập.`);
        }
      } catch {
        setErrorMsg('Không thể đọc file bảng tính. Vui lòng xuất CSV UTF-8 từ Excel hoặc dùng tính năng Quét ảnh AI.');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  async function handleImageRosterOcr(file?: File, sampleFilename?: string) {
    setOcrLoading(true);
    setErrorMsg('');
    try {
      let body: Record<string, string> = {};
      let compressionNote = '';
      if (sampleFilename) {
        body = { sampleFilename };
      } else if (file) {
        const compressed = await compressImageFile(file, { maxDim: 1600, quality: 0.84 });
        body = { imageBase64: compressed.dataUrl, mimeType: compressed.mimeType };
        compressionNote = ` (đã nén ảnh ${compressed.originalKB} KB → ${compressed.compressedKB} KB)`;
      }
      const res = await apiRequest<{ rows: PreviewRow[] }>('/api/v1/ai/import-students-image', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setImportPreview(res.rows);
      setFeedbackMsg(
        `AI đã nhận dạng ${res.rows.length} học sinh từ ảnh danh sách${compressionNote}. Vui lòng kiểm tra trước khi lưu.`,
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi phân tích ảnh danh sách học sinh.');
    } finally {
      setOcrLoading(false);
    }
  }

  async function handleCommitImport() {
    if (importPreview.length === 0) return;
    setImporting(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ importedCount: number }>('/api/v1/students/import', {
        method: 'POST',
        body: JSON.stringify({ students: importPreview }),
      });
      await onRefresh();
      setImportPreview([]);
      setShowImport(false);
      setFeedbackMsg(`Đã nhập thành công ${res.importedCount} học sinh vào cơ sở dữ liệu Trung Tâm Nhân Trí.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu danh sách nhập.');
    } finally {
      setImporting(false);
    }
  }

  function openAccessModal(st: StudentRecord) {
    setEditingAccessStudent(st);
    setCopiedCard(false);
    setAccessForm({
      parentPhone: st.parentPhone || '',
      parentSecondaryPhone: st.parentSecondaryPhone || '',
      parentEmailsText: (st.parentEmails || []).join(', '),
      studentEmail: st.studentEmail || '',
      allowPersonalGmailOverride: Boolean(st.allowPersonalGmailOverride),
      accessPin: st.accessPin || generateAccessPin(),
      parentLinkCode: st.parentLinkCode || '',
      accessStatus: st.accessStatus || 'ACTIVE',
      accessNote: st.accessNote || '',
    });
  }

  async function handleSaveStudentAccess(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAccessStudent) return;
    setSavingAccess(true);
    setErrorMsg('');
    try {
      const parentEmails = accessForm.parentEmailsText
        .split(/[\s,;]+/)
        .map((x) => x.trim().toLowerCase())
        .filter((x) => x.includes('@'));
      const res = await apiRequest<{ student: StudentRecord }>(
        `/api/v1/students/${editingAccessStudent.id}/access`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            parentPhone: accessForm.parentPhone.trim(),
            parentSecondaryPhone: accessForm.parentSecondaryPhone.trim(),
            parentEmails,
            studentEmail: accessForm.studentEmail.trim().toLowerCase(),
            allowPersonalGmailOverride: accessForm.allowPersonalGmailOverride,
            accessPin: accessForm.accessPin.trim(),
            parentLinkCode: accessForm.parentLinkCode.trim().toUpperCase(),
            accessStatus: accessForm.accessStatus,
            accessNote: accessForm.accessNote.trim(),
          }),
        },
      );
      setEditingAccessStudent(res.student);
      await onRefresh();
      setFeedbackMsg(
        `Đã cập nhật quyền định danh & Mã PIN cho học sinh ${res.student.fullName} (${res.student.code}).`,
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu quyền định danh.');
    } finally {
      setSavingAccess(false);
    }
  }

  function handleCopyZaloAccessCard() {
    if (!editingAccessStudent) return;
    const previewStudent: StudentRecord = {
      ...editingAccessStudent,
      parentPhone: accessForm.parentPhone.trim(),
      parentEmails: accessForm.parentEmailsText
        .split(/[\s,;]+/)
        .map((x) => x.trim().toLowerCase())
        .filter((x) => x.includes('@')),
      studentEmail: accessForm.studentEmail.trim().toLowerCase() || undefined,
      accessPin: accessForm.accessPin.trim(),
      parentLinkCode: accessForm.parentLinkCode.trim().toUpperCase(),
    };
    const cardText = buildZaloAccessCardText(previewStudent);
    navigator.clipboard?.writeText(cardText);
    setCopiedCard(true);
    setTimeout(() => setCopiedCard(false), 3000);
  }

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      const matchGrade = Number((newStudent.centerClass.match(/(\d{1,2})/) || [])[1]);
      const inferredGrade =
        Number.isFinite(matchGrade) && matchGrade >= 1 && matchGrade <= 12
          ? matchGrade
          : Math.max(1, Math.min(12, Number(newStudent.grade) || 7));
      const resolvedParentZalo = newStudent.parentZaloSameAsPhone
        ? newStudent.parentPhone.trim()
        : (newStudent.parentZalo.trim() || newStudent.parentPhone.trim());
      const parsedParentEmails = newStudent.parentEmailsText
        .split(/[\s,;]+/)
        .map((x) => x.trim().toLowerCase())
        .filter((x) => x.includes('@'));

      const createdName = newStudent.fullName.trim();
      const createdPhone = newStudent.parentPhone.trim();
      const createdClass = newStudent.centerClass.trim();
      const createRes = await apiRequest<{ student?: StudentRecord }>('/api/v1/students', {
        method: 'POST',
        body: JSON.stringify({
          fullName: createdName,
          grade: inferredGrade,
          centerClass: createdClass,
          schoolClass: newStudent.schoolClass || `${inferredGrade}A`,
          school: newStudent.school.trim(),
          studentPhone: newStudent.studentPhone.trim() || undefined,
          studentEmail: newStudent.studentEmail.trim().toLowerCase() || undefined,
          parentName: newStudent.parentName.trim(),
          parentPhone: createdPhone,
          parentZalo: resolvedParentZalo,
          parentEmails: parsedParentEmails,
          hasBoarding: newStudent.hasBoarding,
          hasShuttle: newStudent.hasShuttle,
        }),
      });
      await onRefresh();
      setShowAdd(false);
      setNewStudent({
        fullName: '',
        grade: inferredGrade,
        centerClass: newStudent.centerClass,
        schoolClass: `${inferredGrade}A`,
        school: newStudent.school,
        studentPhone: '',
        studentEmail: '',
        parentName: '',
        parentPhone: '',
        parentZaloSameAsPhone: true,
        parentZalo: '',
        parentEmailsText: '',
        hasBoarding: true,
        hasShuttle: false,
      });
      setRecentCreatedRef({ id: createRes?.student?.id, fullName: createdName, parentPhone: createdPhone });
      setFeedbackMsg(`Đã thêm học sinh ${createdName} vào lớp ${createdClass}.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể thêm học sinh.');
    }
  }

  const toggleSelectStudent = (id: string) => {
    setSelectedStudentIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allFilteredStudentsSelected =
    filteredStudents.length > 0 && filteredStudents.every((s) => selectedStudentIds.includes(s.id));

  const toggleSelectAllFilteredStudents = () => {
    if (allFilteredStudentsSelected) {
      const fSet = new Set(filteredStudents.map((s) => s.id));
      setSelectedStudentIds((prev) => prev.filter((id) => !fSet.has(id)));
    } else {
      setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...filteredStudents.map((s) => s.id)])));
    }
  };

  async function runBulkPatchStudents(
    ids: string[],
    patch: Record<string, unknown>,
    successLabel: string,
  ) {
    if (ids.length === 0) return;
    setBulkBusy(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ updatedCount: number }>('/api/v1/students/bulk-patch', {
        method: 'POST',
        body: JSON.stringify({ ids, patch }),
      });
      setFeedbackMsg(`Đã cập nhật ${res.updatedCount} học sinh: ${successLabel}.`);
      setSelectedStudentIds([]);
      await onRefresh();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật hàng loạt học sinh.');
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleQuickAddStudentRow(e: React.FormEvent) {
    e.preventDefault();
    if (quickStu.fullName.trim().length < 2) return;
    setQuickStuBusy(true);
    setErrorMsg('');
    try {
      const cls = quickStu.centerClass.trim() || 'Lớp 7A1';
      const gradeNum = Math.max(1, Math.min(12, Number((cls.match(/(\d{1,2})/) || [])[1]) || 7));
      const defaultSchool =
        gradeNum <= 5
          ? 'Tiểu học Hoàng Hoa Thám'
          : gradeNum <= 9
            ? 'THCS Lý Thường Kiệt'
            : 'THPT Nguyễn Đình Chiểu';
      await apiRequest('/api/v1/students', {
        method: 'POST',
        body: JSON.stringify({
          fullName: quickStu.fullName.trim(),
          grade: gradeNum,
          centerClass: cls.toLowerCase().startsWith('lớp') ? cls : `Lớp ${cls}`,
          schoolClass: `${gradeNum}A`,
          school: defaultSchool,
          parentName: `PH em ${quickStu.fullName.trim().split(/\s+/).slice(-1)[0]}`,
          parentPhone: quickStu.parentPhone.trim() || '0383884575',
          hasBoarding: quickStu.hasBoarding,
          hasShuttle: quickStu.hasShuttle,
        }),
      });
      setFeedbackMsg(`Thêm nhanh thành công học sinh ${quickStu.fullName.trim()} (${cls}) kèm mã NT26 + QR động.`);
      setQuickStu((prev) => ({ ...prev, fullName: '', parentPhone: '' }));
      await onRefresh();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể thêm nhanh học sinh.');
    } finally {
      setQuickStuBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            Danh sách Học sinh, Lớp học &amp; Điểm danh tự động
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Quản lý hồ sơ Cấp 1–2–3, nhập hàng loạt thông minh từ Excel hoặc ảnh chụp bảng danh sách bằng AI.
          </p>
        </div>

        {isStaff && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSmartImportOpen(true);
                setShowAdd(false);
                setShowImport(false);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Nhập đa chiều (Excel / Camera / PDF)</span>
            </button>
            <button
              type="button"
              onClick={() => setQrScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-600 whitespace-nowrap cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Quét QR Điểm danh</span>
            </button>
            <button
              type="button"
              onClick={() => setCustomPrintOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-950 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4 text-blue-900" />
              <span>In Danh sách Lớp tùy biến ({filteredStudents.length})</span>
            </button>
            <button
              type="button"
              disabled={buildingClassQr || filteredStudents.length === 0}
              onClick={() => void handlePrintFilteredQrCards()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-950 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <QrCode className="w-4 h-4 text-amber-700" />
              <span>{buildingClassQr ? 'Đang tạo thẻ...' : `In Bộ Thẻ QR (${filteredStudents.length})`}</span>
            </button>
            {canManageTemplates && (
              <button
                type="button"
                onClick={() => setClassManagerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-950 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap cursor-pointer"
              >
                <Layers className="w-4 h-4 text-blue-900" />
                <span>Cấu hình Lớp TT</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveSubTab('ROSTER');
                setShowAdd((v) => !v);
                setShowImport(false);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Thêm nhanh 1 HS</span>
            </button>
          </div>
        )}
      </div>

      {/* 2-Tab Navigation: Roster & Attendance | Quick Filter & Review Groups */}
      {isStaff && (
        <div className="border-b border-slate-200 flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab('ROSTER')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
              activeSubTab === 'ROSTER'
                ? 'border-blue-900 text-blue-950'
                : 'border-transparent text-slate-600 hover:text-slate-950 hover:border-slate-300'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Danh sách &amp; Điểm danh ({workspace.students.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('QUICK_FILTER')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
              activeSubTab === 'QUICK_FILTER'
                ? 'border-blue-900 text-blue-950'
                : 'border-transparent text-slate-600 hover:text-slate-950 hover:border-slate-300'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Lọc nhanh &amp; Nhóm trả bài ({reviewGroupCount} nhóm)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('LABELS')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'LABELS'
                ? 'border-blue-900 text-blue-950'
                : 'border-transparent text-slate-600 hover:text-slate-950 hover:border-slate-300'
            }`}
          >
            <Tag className="w-4 h-4" />
            <span>Nhãn tập &amp; Sách A4</span>
          </button>
        </div>
      )}

      {feedbackMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-900 flex flex-wrap items-center justify-between gap-2">
          <span>{feedbackMsg}</span>
          <div className="flex items-center gap-2">
            {recentCreatedRef && (() => {
              const createdSt =
                (recentCreatedRef.id && workspace.students.find((s) => s.id === recentCreatedRef.id)) ||
                [...workspace.students]
                  .reverse()
                  .find(
                    (s) =>
                      s.fullName.trim().toLowerCase() === recentCreatedRef.fullName.toLowerCase() &&
                      (!recentCreatedRef.parentPhone || s.parentPhone === recentCreatedRef.parentPhone),
                  );
              if (!createdSt) return null;
              return (
                <button
                  type="button"
                  onClick={() => setOnboardingStudent(createdSt)}
                  className="min-h-[36px] px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-amber-300" />
                  <span>In Bộ Hồ Sơ Nhập Học A4 (4 trong 1)</span>
                </button>
              );
            })()}
            <button
              type="button"
              onClick={() => {
                setFeedbackMsg('');
                setRecentCreatedRef(null);
              }}
              className="cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      <InlineErrorAlert
        message={errorMsg || null}
        onRequestRelogin={onRequestRelogin}
        onDismiss={() => setErrorMsg('')}
      />

      {isStaff && activeSubTab === 'QUICK_FILTER' ? (
        <StudentQuickFilterReviewGroupsTab
          workspace={workspace}
          siteConfig={siteConfig}
          canManage={canManageTemplates}
          initialClassFilter={classSelect !== 'ALL' ? classSelect : initialClassFilter}
          onRefresh={onRefresh}
          onOpenDrawer={onOpenDrawer}
          onCrossNavigate={onCrossNavigate}
          onRequestRelogin={onRequestRelogin}
        />
      ) : isStaff && activeSubTab === 'LABELS' ? (
        <Suspense
          fallback={
            <div className="p-8 text-center text-xs font-semibold text-slate-500 bg-white border border-slate-200 rounded-2xl">
              Đang mở xưởng tạo Nhãn tập &amp; Sách A4...
            </div>
          }
        >
          <NotebookLabelStudioTab
            students={workspace.students}
            canManagePresets={canManageTemplates}
            preselectedStudentIds={labelPreselectedIds}
            onRefreshWorkspace={onRefresh}
          />
        </Suspense>
      ) : (
        <>
          {/* Smart Import Panel (Excel + Gemini Vision Roster OCR) */}
          {showImport && isStaff && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-950">
              Cập nhật danh sách học sinh tự động từ Excel hoặc Ảnh chụp
            </h2>
            <button type="button" onClick={() => setShowImport(false)} className="cursor-pointer text-slate-500">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="p-4 border border-slate-200 rounded-lg space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                  Cách 1: Tải file bảng tính Excel (.csv UTF-8)
                </p>
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 hover:underline cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Tải file mẫu</span>
                </button>
              </div>
              <p className="text-xs text-slate-600">
                Hỗ trợ các cột: Họ và tên, Lớp, Trường, Lớp TT, SĐT, Giáo viên (lưu CSV UTF-8 từ Excel).
              </p>
              <input
                type="file"
                accept=".csv,.tsv,.txt"
                onChange={handleExcelUpload}
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-900 hover:file:bg-slate-200"
              />
            </div>

            <div className="p-4 border border-slate-200 rounded-lg space-y-2.5">
              <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-blue-900" />
                Cách 2: Quét ảnh danh sách học sinh bằng Gemini Vision
              </p>
              <p className="text-xs text-slate-600">
                Chụp bảng danh sách giấy tại trung tâm để AI tự động tách thành dòng dữ liệu.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Chọn ảnh tải lên</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageRosterOcr(f);
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={ocrLoading}
                  onClick={() => handleImageRosterOcr(undefined, 'IMG_9538_cadb03a1.webp')}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {ocrLoading ? 'AI đang đọc ảnh...' : 'Thử ngay ảnh Danh sách Lớp 7A1 thực'}
                </button>
              </div>
            </div>
          </div>

          {importPreview.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-900">
                  Xem trước dữ liệu chuẩn hóa ({importPreview.length} học sinh)
                </p>
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleCommitImport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{importing ? 'Đang lưu...' : 'Xác nhận lưu vào Database'}</span>
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Họ tên</th>
                      <th className="py-2 px-3">Lớp TT</th>
                      <th className="py-2 px-3">Lớp trường</th>
                      <th className="py-2 px-3">Trường</th>
                      <th className="py-2 px-3">GV phụ trách</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {importPreview.map((r, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 font-semibold text-slate-900">{r.fullName}</td>
                        <td className="py-2 px-3">{r.centerClass}</td>
                        <td className="py-2 px-3">{r.schoolClass}</td>
                        <td className="py-2 px-3">{r.school}</td>
                        <td className="py-2 px-3">{r.homeroomTeacher || 'Cô Nghi'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add Student Form */}
      {showAdd && isStaff && (
        <form
          onSubmit={handleCreateStudent}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-950">Thêm hồ sơ học sinh mới</h2>
            <span className="text-xs text-slate-600">
              Mã HS thông minh tự cấp:{' '}
              <strong className="font-mono-num text-blue-900">{previewSmartCode}</strong> + QR động
            </span>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Họ và tên học sinh <span className="text-rose-600">*</span>
              </label>
              <input
                required
                placeholder="VD: Nguyễn Minh Khang"
                value={newStudent.fullName}
                onChange={(e) => setNewStudent({ ...newStudent, fullName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Lớp tại Trung tâm <span className="text-rose-600">*</span>
              </label>
              <CenterClassSelect
                required
                value={newStudent.centerClass}
                centerClasses={workspace.centerClasses}
                students={workspace.students}
                timetable={workspace.timetable}
                onChange={(nextClass, cfg) =>
                  setNewStudent({
                    ...newStudent,
                    centerClass: nextClass,
                    grade: cfg?.grade || newStudent.grade,
                  })
                }
                onOpenManager={canManageTemplates ? () => setClassManagerOpen(true) : undefined}
                className="!min-h-[38px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Lớp tại trường (Chính khóa)
              </label>
              <input
                placeholder="VD: 7A2, 10A1..."
                value={newStudent.schoolClass}
                onChange={(e) => setNewStudent({ ...newStudent, schoolClass: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Trường học chính khóa</label>
              <SchoolSelectField
                value={newStudent.school}
                grade={Number((newStudent.centerClass.match(/(\d{1,2})/) || [])[1]) || 7}
                schools={workspace.schools}
                onChange={(school) => setNewStudent({ ...newStudent, school })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                SĐT học sinh <span className="font-normal text-slate-400">(không bắt buộc)</span>
              </label>
              <input
                type="tel"
                placeholder="VD: 0912 345 678"
                value={newStudent.studentPhone}
                onChange={(e) => setNewStudent({ ...newStudent, studentPhone: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Email / Gmail học sinh <span className="font-normal text-slate-400">(không bắt buộc)</span>
              </label>
              <input
                type="email"
                placeholder="VD: hocsinh.khang@gmail.com"
                value={newStudent.studentEmail}
                onChange={(e) => setNewStudent({ ...newStudent, studentEmail: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Họ tên Phụ huynh</label>
              <input
                placeholder="VD: Anh Nguyễn Văn Hùng"
                value={newStudent.parentName}
                onChange={(e) => setNewStudent({ ...newStudent, parentName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">SĐT Phụ huynh</label>
              <input
                type="tel"
                placeholder="VD: 0947 123 456"
                value={newStudent.parentPhone}
                onChange={(e) =>
                  setNewStudent({
                    ...newStudent,
                    parentPhone: e.target.value,
                    parentZalo: newStudent.parentZaloSameAsPhone ? e.target.value : newStudent.parentZalo,
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-[11px] font-bold text-slate-600">SĐT Zalo Phụ huynh</label>
                <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newStudent.parentZaloSameAsPhone}
                    onChange={(e) =>
                      setNewStudent({
                        ...newStudent,
                        parentZaloSameAsPhone: e.target.checked,
                        parentZalo: e.target.checked ? newStudent.parentPhone : newStudent.parentZalo,
                      })
                    }
                    className="rounded border-slate-300 text-blue-900"
                  />
                  Giống SĐT phụ huynh
                </label>
              </div>
              <input
                type="tel"
                disabled={newStudent.parentZaloSameAsPhone}
                placeholder={
                  newStudent.parentZaloSameAsPhone
                    ? 'Tự đồng bộ theo SĐT Phụ huynh'
                    : 'Nhập số Zalo riêng của phụ huynh...'
                }
                value={newStudent.parentZaloSameAsPhone ? newStudent.parentPhone : newStudent.parentZalo}
                onChange={(e) => setNewStudent({ ...newStudent, parentZalo: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-blue-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Gmail Phụ huynh <span className="font-normal text-slate-400">(cấp quyền xem học bạ)</span>
              </label>
              <input
                type="text"
                placeholder="VD: phuhuynh@gmail.com (nhiều mail cách nhau dấu phẩy)"
                value={newStudent.parentEmailsText}
                onChange={(e) => setNewStudent({ ...newStudent, parentEmailsText: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newStudent.hasBoarding}
                  onChange={(e) => setNewStudent({ ...newStudent, hasBoarding: e.target.checked })}
                  className="rounded border-slate-300 text-blue-900"
                />
                Đăng ký Bán trú
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newStudent.hasShuttle}
                  onChange={(e) => setNewStudent({ ...newStudent, hasShuttle: e.target.checked })}
                  className="rounded border-slate-300 text-blue-900"
                />
                Đăng ký Đưa rước
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                Lưu hồ sơ học sinh
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 1-Line Quick-Add Inline Bar */}
      {isStaff && (
        <form
          onSubmit={handleQuickAddStudentRow}
          className="bg-white border border-blue-200/80 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center gap-2"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900 whitespace-nowrap shrink-0 pr-1">
            <Zap className="w-4 h-4 text-amber-600" />
            Thêm nhanh 1 HS:
          </div>
          <input
            type="text"
            required
            value={quickStu.fullName}
            onChange={(e) => setQuickStu({ ...quickStu, fullName: e.target.value })}
            placeholder="Họ và tên học sinh..."
            className="flex-1 min-w-[180px] min-h-[40px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-blue-900"
          />
          <div className="w-full lg:w-44">
            <CenterClassSelect
              value={quickStu.centerClass}
              centerClasses={workspace.centerClasses}
              students={workspace.students}
              timetable={workspace.timetable}
              onChange={(nextClass) => setQuickStu({ ...quickStu, centerClass: nextClass })}
              placeholder="Chọn lớp TT..."
              className="!min-h-[40px] !text-xs !font-semibold"
            />
          </div>
          <input
            type="text"
            value={quickStu.parentPhone}
            onChange={(e) => setQuickStu({ ...quickStu, parentPhone: e.target.value })}
            placeholder="SĐT Zalo PH..."
            className="w-full lg:w-36 min-h-[40px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono-num"
          />
          <div className="flex items-center gap-3 px-1">
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer">
              <input
                type="checkbox"
                checked={quickStu.hasBoarding}
                onChange={(e) => setQuickStu({ ...quickStu, hasBoarding: e.target.checked })}
                className="rounded border-slate-300 text-blue-900"
              />
              Bán trú
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer">
              <input
                type="checkbox"
                checked={quickStu.hasShuttle}
                onChange={(e) => setQuickStu({ ...quickStu, hasShuttle: e.target.checked })}
                className="rounded border-slate-300 text-blue-900"
              />
              Đưa rước
            </label>
          </div>
          <button
            type="submit"
            disabled={quickStuBusy || quickStu.fullName.trim().length < 2}
            className="min-h-[40px] px-4 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-bold hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {quickStuBusy ? 'Đang lưu...' : '+ Lưu nhanh (Enter)'}
          </button>
        </form>
      )}

      {/* Sticky Bulk Action Bar for Selected Students */}
      {canManageTemplates && selectedStudentIds.length > 0 && (
        <div className="sticky top-2 z-20 rounded-xl border border-blue-900 bg-blue-950 text-white p-3.5 shadow-lg flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Layers className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="tabular-nums">Đã chọn {selectedStudentIds.length} học sinh</span>
            <button
              type="button"
              onClick={() => setSelectedStudentIds([])}
              className="text-blue-200 hover:text-white underline text-[11px] font-semibold cursor-pointer"
            >
              Bỏ chọn
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-1">
              <div className="w-36">
                <CenterClassSelect
                  value={bulkMoveClass}
                  centerClasses={workspace.centerClasses}
                  students={workspace.students}
                  timetable={workspace.timetable}
                  onChange={(nextClass) => setBulkMoveClass(nextClass)}
                  placeholder="Chuyển lớp TT..."
                  className="!min-h-[34px] !py-1 !text-xs !font-semibold"
                />
              </div>
              {bulkMoveClass.trim() && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => {
                    void runBulkPatchStudents(selectedStudentIds, { centerClass: bulkMoveClass.trim() }, `Chuyển sang ${bulkMoveClass.trim()}`);
                    setBulkMoveClass('');
                  }}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 cursor-pointer"
                >
                  Chuyển
                </button>
              )}
            </div>

            <div className="inline-flex items-center gap-1">
              <select
                value={bulkTeacherId}
                onChange={(e) => setBulkTeacherId(e.target.value)}
                className="min-h-[34px] rounded-lg bg-white text-slate-900 px-2 py-1 text-xs font-semibold"
              >
                <option value="">Gán GVCN...</option>
                {workspace.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.shortName}
                  </option>
                ))}
              </select>
              {bulkTeacherId && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => {
                    const tName = workspace.teachers.find((t) => t.id === bulkTeacherId)?.shortName || 'GV mới';
                    void runBulkPatchStudents(selectedStudentIds, { homeroomTeacherId: bulkTeacherId }, `GVCN ${tName}`);
                    setBulkTeacherId('');
                  }}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 cursor-pointer"
                >
                  Gán
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulkPatchStudents(selectedStudentIds, { hasBoarding: true }, 'Bật Bán trú')}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              + Bán trú
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulkPatchStudents(selectedStudentIds, { hasShuttle: true }, 'Bật Đưa rước')}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              + Đưa rước
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulkPatchStudents(selectedStudentIds, { status: 'ACTIVE' }, 'Đang học')}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              Đang học
            </button>
            <button
              type="button"
              onClick={() => {
                setLabelPreselectedIds(selectedStudentIds);
                setActiveSubTab('LABELS');
              }}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5" />
              <span>In nhãn A4 ({selectedStudentIds.length})</span>
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulkPatchStudents(selectedStudentIds, { status: 'PAUSED' }, 'Tạm nghỉ')}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              Tạm nghỉ
            </button>
          </div>
        </div>
      )}

      {/* Search, Multi-Criteria Filter & Attendance Shift Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên HS, mã NT26, SĐT PH..."
                className="pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg w-60 focus:outline-none focus:border-blue-900"
              />
            </div>

            <div className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-lg">
              {[
                { id: 'ALL', label: 'Tất cả' },
                { id: 'CAP_1', label: 'Cấp 1 (1–5)' },
                { id: 'CAP_2', label: 'Cấp 2 (6–9)' },
                { id: 'CAP_3', label: 'Cấp 3 (10–12)' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setGradeFilter(f.id as 'ALL' | 'CAP_1' | 'CAP_2' | 'CAP_3')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                    gradeFilter === f.id ? 'bg-white text-blue-950 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {hiddenByLevelCount > 0 && levelVis.applyInCmsViews !== false && (
              <button
                type="button"
                onClick={() => setShowHiddenLevels((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  showHiddenLevels
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {showHiddenLevels ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>
                  {showHiddenLevels
                    ? `Đang hiện cả ${hiddenByLevelCount} HS thuộc cấp tạm ẩn`
                    : `Hiện cả ${hiddenByLevelCount} HS thuộc cấp đang tạm ẩn`}
                </span>
              </button>
            )}
          </div>

          {isStaff && (
            <div className="flex items-center gap-2 text-xs">
              <UserCheck className="w-4 h-4 text-blue-900" />
              <span className="text-slate-600">Ca điểm danh:</span>
              <select
                value={shiftLabel}
                onChange={(e) => setShiftLabel(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-slate-900 font-medium"
              >
                <option>Sáng Ca 1 (07:15–08:45)</option>
                <option>Sáng Ca 2 (09:15–10:45)</option>
                <option>Chiều Ca 1 (13:30–15:00)</option>
                <option>Chiều Ca 2 (15:15–16:45)</option>
                <option>Tối Ca 1 (17:30–19:00)</option>
                <option>Tối Ca 2 (19:00–20:30)</option>
              </select>
            </div>
          )}
        </div>

        {/* Secondary Multi-Criteria Filter Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
          <select
            value={classSelect}
            onChange={(e) => setClassSelect(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-medium text-slate-800"
          >
            <option value="ALL">Tất cả Lớp Trung tâm</option>
            {classOptions.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>

          <select
            value={teacherFilter}
            onChange={(e) => setTeacherFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-medium text-slate-800"
          >
            <option value="ALL">Tất cả Giáo viên phụ trách</option>
            {workspace.teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.shortName} ({t.name})
              </option>
            ))}
          </select>

          <select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value as 'ALL' | 'BOARDING' | 'SHUTTLE' | 'ANNUAL')}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-medium text-slate-800"
          >
            <option value="ALL">Mọi dịch vụ (Bán trú / Đưa rước)</option>
            <option value="BOARDING">Có đăng ký Bán trú</option>
            <option value="SHUTTLE">Có đăng ký Đưa rước</option>
            <option value="ANNUAL">Đóng học phí trọn 12 tháng</option>
          </select>

          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'PAUSED')}
              className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-medium text-slate-800"
            >
              <option value="ALL">Mọi trạng thái</option>
              <option value="ACTIVE">Đang theo học</option>
              <option value="PAUSED">Tạm nghỉ / Bảo lưu</option>
            </select>
            {(search || gradeFilter !== 'ALL' || classSelect !== 'ALL' || teacherFilter !== 'ALL' || serviceFilter !== 'ALL' || statusFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setGradeFilter('ALL');
                  setClassSelect('ALL');
                  setTeacherFilter('ALL');
                  setServiceFilter('ALL');
                  setStatusFilter('ALL');
                }}
                className="text-xs font-semibold text-blue-900 hover:underline whitespace-nowrap"
              >
                Xóa lọc
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Smartphone Stacked Student Cards (< 768px) */}
      <div className="md:hidden space-y-3">
        {filteredStudents.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
            Không có học sinh nào khớp với bộ lọc hiện tại.
          </div>
        ) : (
          filteredStudents.map((st) => (
            <div
              key={`mob-st-${st.id}`}
              className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                {canManageTemplates && (
                  <input
                    type="checkbox"
                    checked={selectedStudentIds.includes(st.id)}
                    onChange={() => toggleSelectStudent(st.id)}
                    aria-label={`Chọn ${st.fullName}`}
                    className="mt-1 w-4 h-4 rounded border-slate-300 text-blue-900 shrink-0"
                  />
                )}
                <StudentAvatarThumb
                  student={st}
                  size="sm"
                  onClick={isStaff ? () => setAvatarStudent(st) : undefined}
                />
                <button
                  type="button"
                  onClick={() => onOpenDrawer?.({ type: 'STUDENT', id: st.id })}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-mono-num text-slate-500 flex-wrap">
                    <span className="font-semibold text-slate-700">{st.code}</span>
                    {st.parentLinkCode && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-blue-900">Mã PH: {st.parentLinkCode}</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-bold text-slate-950 mt-0.5 truncate">{st.fullName}</p>
                  <p className="text-xs text-slate-500 truncate">
                    Lớp trường: {st.schoolClass || '—'} · {st.school}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onCrossNavigate?.({ tab: 'timetable', classFilter: st.centerClass })}
                  className="shrink-0 text-right cursor-pointer"
                >
                  <p className="text-xs font-bold text-blue-950">{st.centerClass}</p>
                  <p className="text-[11px] text-slate-500">{st.room}</p>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-50 rounded-lg p-2.5">
                  <p className="text-[10px] uppercase font-semibold text-slate-500">Gói &amp; GVCN</p>
                  <p className="font-semibold text-slate-800 mt-0.5">
                    {st.packageType === 'ALL_IN_ONE'
                      ? 'Trọn gói'
                      : st.packageType === 'TUTORING'
                        ? 'Dạy kèm'
                        : 'Theo môn'}
                    {st.hasBoarding ? ' · Bán trú' : ''}
                    {st.hasShuttle ? ' · Đưa rước' : ''}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">{st.homeroomTeacher}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-2.5">
                  <p className="text-[10px] uppercase font-semibold text-slate-500">Zalo Phụ huynh</p>
                  <p className="font-semibold text-slate-800 mt-0.5 truncate">{st.parentName}</p>
                  <p className="font-mono-num text-[11px] text-slate-600">{st.parentPhone}</p>
                  <p
                    className={`text-[10px] font-semibold mt-0.5 ${
                      st.accessStatus === 'LOCKED'
                        ? 'text-red-700'
                        : st.accessStatus === 'PENDING_VERIFY'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {st.accessStatus === 'LOCKED'
                      ? 'Tạm khóa'
                      : st.accessStatus === 'PENDING_VERIFY'
                        ? 'Chờ xác minh'
                        : 'Đang mở'}
                    {isAdmin && st.accessPin ? ` · PIN ${st.accessPin}` : ''}
                  </p>
                </div>
              </div>

              {st.peConflictDay && (
                <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  Bù TD: Tối {st.peConflictDay} (17h30)
                </p>
              )}

              {isStaff && (() => {
                const activeAtt = optimisticAttendance[st.id];
                return (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickAttendance(st.id, 'PRESENT')}
                      className={`min-h-[44px] px-2 text-xs font-bold border rounded-lg cursor-pointer transition inline-flex items-center justify-center gap-1 ${
                        activeAtt === 'PRESENT'
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                          : 'text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                      }`}
                    >
                      {activeAtt === 'PRESENT' && <Check className="w-3.5 h-3.5" />}
                      <span>Có mặt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAttendance(st.id, 'LATE')}
                      className={`min-h-[44px] px-2 text-xs font-bold border rounded-lg cursor-pointer transition inline-flex items-center justify-center gap-1 ${
                        activeAtt === 'LATE'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : 'text-amber-900 bg-amber-50 hover:bg-amber-100 border-amber-200'
                      }`}
                    >
                      {activeAtt === 'LATE' && <Check className="w-3.5 h-3.5" />}
                      <span>Trễ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAttendance(st.id, 'MAKEUP_EVENING')}
                      className={`min-h-[44px] px-2 text-xs font-bold border rounded-lg cursor-pointer transition inline-flex items-center justify-center gap-1 ${
                        activeAtt === 'MAKEUP_EVENING'
                          ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                          : 'text-blue-950 bg-blue-50 hover:bg-blue-100 border-blue-200'
                      }`}
                    >
                      {activeAtt === 'MAKEUP_EVENING' && <Check className="w-3.5 h-3.5" />}
                      <span>Bù tối</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {onOpenDrawer && (
                      <button
                        type="button"
                        onClick={() => onOpenDrawer({ type: 'STUDENT', id: st.id })}
                        className="min-h-[40px] inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer"
                      >
                        <Pencil className="w-3 h-3 text-blue-900" />
                        <span>Sửa</span>
                      </button>
                    )}
                    {onCrossNavigate && (
                      <>
                        <button
                          type="button"
                          onClick={() => onCrossNavigate({ tab: 'timetable', classFilter: st.centerClass })}
                          className="min-h-[40px] inline-flex items-center gap-1 px-2.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
                        >
                          <Calendar className="w-3 h-3 text-blue-900" />
                          <span>TKB</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onCrossNavigate({ tab: 'scores', studentId: st.id })}
                          className="min-h-[40px] inline-flex items-center gap-1 px-2.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
                        >
                          <BookOpen className="w-3 h-3 text-emerald-700" />
                          <span>Điểm</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => onCrossNavigate({ tab: 'tuition', studentId: st.id })}
                            className="min-h-[40px] inline-flex items-center gap-1 px-2.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
                          >
                            <CreditCard className="w-3 h-3 text-amber-700" />
                            <span>HP</span>
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setQrCardStudent(st)}
                      className="min-h-[40px] inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-blue-950 bg-blue-50 border border-blue-200 rounded-lg cursor-pointer"
                    >
                      <QrCode className="w-3 h-3 text-blue-900" />
                      <span>QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLabelPreselectedIds([st.id]);
                        setActiveSubTab('LABELS');
                      }}
                      title="In nhãn tập A4 cho học sinh này"
                      className="min-h-[40px] inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-amber-950 bg-amber-50 border border-amber-200 rounded-lg cursor-pointer"
                    >
                      <Tag className="w-3 h-3 text-amber-700" />
                      <span>Nhãn A4</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnboardingStudent(st)}
                      title="Bộ hồ sơ nhập học A4 (4 trong 1)"
                      className="min-h-[40px] inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-indigo-950 bg-indigo-50 border border-indigo-200 rounded-lg cursor-pointer"
                    >
                      <FolderOpen className="w-3 h-3 text-indigo-700" />
                      <span>Hồ sơ A4</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => openAccessModal(st)}
                        className="min-h-[40px] inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3 text-blue-900" />
                        <span>PIN</span>
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setDeletingStudent(st)}
                        className="min-h-[40px] inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Xóa</span>
                      </button>
                    )}
                  </div>
                </div>
                );
              })()}
            </div>
          ))
        )}
      </div>

      {/* Students Table (Desktop >= 768px) */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full min-w-[920px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
            <tr>
              {canManageTemplates && (
                <th className="py-3 pl-4 pr-1 w-9">
                  <input
                    type="checkbox"
                    checked={allFilteredStudentsSelected}
                    onChange={toggleSelectAllFilteredStudents}
                    aria-label="Chọn tất cả học sinh đang hiển thị"
                    className="w-4 h-4 rounded border-slate-300 text-blue-900"
                  />
                </th>
              )}
              <th className="py-3 px-4 font-medium">Mã HS</th>
              <th className="py-3 px-4 font-medium">Họ tên &amp; Lớp trường</th>
              <th className="py-3 px-4 font-medium">Lớp TT &amp; GV</th>
              <th className="py-3 px-4 font-medium">Dịch vụ &amp; Trạng thái</th>
              <th className="py-3 px-4 font-medium">Zalo Phụ huynh</th>
              {isStaff && <th className="py-3 px-4 font-medium text-right">Điểm danh nhanh</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredStudents.map((st) => (
              <tr
                key={st.id}
                className={selectedStudentIds.includes(st.id) ? 'bg-blue-50/60' : 'hover:bg-slate-50'}
              >
                {canManageTemplates && (
                  <td className="py-3 pl-4 pr-1">
                    <input
                      type="checkbox"
                      checked={selectedStudentIds.includes(st.id)}
                      onChange={() => toggleSelectStudent(st.id)}
                      aria-label={`Chọn ${st.fullName}`}
                      className="w-4 h-4 rounded border-slate-300 text-blue-900"
                    />
                  </td>
                )}
                <td className="py-3 px-4 font-mono-num text-xs text-slate-500">
                  <p>{st.code}</p>
                  {st.parentLinkCode && (
                    <p className="text-[11px] font-semibold text-blue-900 mt-0.5">
                      Mã PH: {st.parentLinkCode}
                    </p>
                  )}
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2.5">
                    <StudentAvatarThumb
                      student={st}
                      size="sm"
                      onClick={isStaff ? () => setAvatarStudent(st) : undefined}
                    />
                    <button
                      type="button"
                      onClick={() => onOpenDrawer?.({ type: 'STUDENT', id: st.id })}
                      className="text-left group cursor-pointer min-w-0"
                    >
                      <p className="font-semibold text-slate-950 group-hover:text-blue-900 transition">
                        {st.fullName}
                      </p>
                      <p className="text-xs text-slate-500">
                        Lớp trường: {st.schoolClass || '—'} · {st.school}
                      </p>
                    </button>
                  </div>
                </td>
                <td className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => onCrossNavigate?.({ tab: 'timetable', classFilter: st.centerClass })}
                    className="text-left group cursor-pointer"
                    title="Mở Thời khóa biểu lọc theo lớp này"
                  >
                    <p className="font-semibold text-blue-950 group-hover:underline">{st.centerClass}</p>
                    <p className="text-xs text-slate-500">
                      {st.homeroomTeacher} · {st.room}
                    </p>
                  </button>
                </td>
                <td className="py-3 px-4 text-xs text-slate-700">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="font-semibold">
                      {st.packageType === 'ALL_IN_ONE'
                        ? 'Trọn gói'
                        : st.packageType === 'TUTORING'
                          ? 'Dạy kèm'
                          : 'Theo môn'}
                    </span>
                    {canManageTemplates ? (
                      <>
                        <span>·</span>
                        <button
                          type="button"
                          disabled={bulkBusy}
                          onClick={() =>
                            void runBulkPatchStudents(
                              [st.id],
                              { hasBoarding: !st.hasBoarding },
                              st.hasBoarding ? 'Tắt Bán trú' : 'Bật Bán trú',
                            )
                          }
                          title="Bấm 1 chạm để bật/tắt Bán trú"
                          className={`underline decoration-dotted cursor-pointer ${
                            st.hasBoarding ? 'font-semibold text-blue-900' : 'text-slate-400 hover:text-blue-800'
                          }`}
                        >
                          {st.hasBoarding ? 'Bán trú' : '+Bán trú'}
                        </button>
                        <span>·</span>
                        <button
                          type="button"
                          disabled={bulkBusy}
                          onClick={() =>
                            void runBulkPatchStudents(
                              [st.id],
                              { hasShuttle: !st.hasShuttle },
                              st.hasShuttle ? 'Tắt Đưa rước' : 'Bật Đưa rước',
                            )
                          }
                          title="Bấm 1 chạm để bật/tắt Đưa rước"
                          className={`underline decoration-dotted cursor-pointer ${
                            st.hasShuttle ? 'font-semibold text-emerald-700' : 'text-slate-400 hover:text-emerald-700'
                          }`}
                        >
                          {st.hasShuttle ? 'Đưa rước' : '+Đưa rước'}
                        </button>
                        <span>·</span>
                        <button
                          type="button"
                          disabled={bulkBusy}
                          onClick={() =>
                            void runBulkPatchStudents(
                              [st.id],
                              { status: st.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' },
                              st.status === 'ACTIVE' ? 'Tạm nghỉ' : 'Đang học',
                            )
                          }
                          title="Bấm 1 chạm để chuyển Đang học / Tạm nghỉ"
                          className={`font-semibold underline decoration-dotted cursor-pointer ${
                            st.status === 'ACTIVE' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {st.status === 'ACTIVE' ? 'Đang học' : 'Tạm nghỉ'}
                        </button>
                      </>
                    ) : (
                      <>
                        {st.hasBoarding ? ' · Bán trú' : ''}
                        {st.hasShuttle ? ' · Đưa rước' : ''}
                      </>
                    )}
                    {st.annualPrepaid ? ' · Đóng năm -10%' : ''}
                  </div>
                  {st.peConflictDay && (
                    <p className="text-amber-700 mt-0.5">Bù TD: Tối {st.peConflictDay} (17h30)</p>
                  )}
                </td>
                <td className="py-3 px-4 text-xs">
                  <p className="font-medium text-slate-800">{st.parentName}</p>
                  <p className="font-mono-num text-slate-500">{st.parentPhone}</p>
                  <p
                    className={`text-[11px] font-semibold mt-0.5 ${
                      st.accessStatus === 'LOCKED'
                        ? 'text-red-700'
                        : st.accessStatus === 'PENDING_VERIFY'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {st.accessStatus === 'LOCKED'
                      ? 'Định danh: Tạm khóa'
                      : st.accessStatus === 'PENDING_VERIFY'
                        ? 'Định danh: Chờ xác minh'
                        : 'Định danh: Đang mở'}
                    {isAdmin && st.accessPin ? ` · PIN ${st.accessPin}` : ''}
                  </p>
                </td>
                {isStaff && (
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1 flex-wrap justify-end">
                      {onOpenDrawer && (
                        <button
                          type="button"
                          onClick={() => onOpenDrawer({ type: 'STUDENT', id: st.id })}
                          title="Mở ngăn kéo Xem / Sửa nhanh hồ sơ"
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer"
                        >
                          <Pencil className="w-3 h-3 text-blue-900" />
                          <span>Sửa</span>
                        </button>
                      )}
                      {onCrossNavigate && (
                        <>
                          <button
                            type="button"
                            onClick={() => onCrossNavigate({ tab: 'timetable', classFilter: st.centerClass })}
                            title="Mở TKB lớp này"
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                          >
                            <Calendar className="w-3 h-3 text-blue-900" />
                            <span>TKB</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onCrossNavigate({ tab: 'scores', studentId: st.id })}
                            title="Mở Học bạ & Điểm em này"
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                          >
                            <BookOpen className="w-3 h-3 text-emerald-700" />
                            <span>Điểm</span>
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => onCrossNavigate({ tab: 'tuition', studentId: st.id })}
                              title="Mở Học phí em này"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                            >
                              <CreditCard className="w-3 h-3 text-amber-700" />
                              <span>HP</span>
                            </button>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setQrCardStudent(st)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md cursor-pointer"
                      >
                        <QrCode className="w-3 h-3 text-blue-900" />
                        <span>QR</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLabelPreselectedIds([st.id]);
                          setActiveSubTab('LABELS');
                        }}
                        title="In nhãn tập A4 cho học sinh này"
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-amber-950 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md cursor-pointer"
                      >
                        <Tag className="w-3 h-3 text-amber-700" />
                        <span>Nhãn</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOnboardingStudent(st)}
                        title="Bộ hồ sơ nhập học A4 (4 trong 1)"
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-indigo-950 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md cursor-pointer"
                      >
                        <FolderOpen className="w-3 h-3 text-indigo-700" />
                        <span>Hồ sơ</span>
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => openAccessModal(st)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                        >
                          <KeyRound className="w-3 h-3 text-blue-900" />
                          <span>PIN</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleQuickAttendance(st.id, 'PRESENT')}
                        className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md cursor-pointer"
                      >
                        Có mặt
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickAttendance(st.id, 'LATE')}
                        className="px-2.5 py-1 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-md cursor-pointer"
                      >
                        Trễ
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickAttendance(st.id, 'MAKEUP_EVENING')}
                        className="px-2.5 py-1 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                      >
                        Bù tối
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setDeletingStudent(st)}
                          title="Xóa hồ sơ học sinh an toàn (nhập đúng tên)"
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Xóa</span>
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
        </>
      )}

      {/* Per-Student Identity Binding & PIN Governance Modal (Admin & SuperAdmin) */}
      {editingAccessStudent && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
          <form
            onSubmit={handleSaveStudentAccess}
            className="bg-white border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-2xl max-w-2xl w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-safe space-y-5 shadow-2xl animate-sheet-up sm:animate-fade-in"
          >
            <div className="sm:hidden flex justify-center -mt-1 pb-1" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs font-semibold text-blue-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    Cấp quyền Định danh &amp; Mã PIN · {editingAccessStudent.code} ({editingAccessStudent.centerClass})
                  </span>
                </p>
                <h2 className="text-lg font-bold text-slate-950 mt-0.5">
                  {editingAccessStudent.fullName} — Khối {editingAccessStudent.grade}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingAccessStudent(null)}
                className="text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SĐT Phụ huynh chính (Zalo) *
                </label>
                <input
                  type="tel"
                  required
                  value={accessForm.parentPhone}
                  onChange={(e) => setAccessForm({ ...accessForm, parentPhone: e.target.value })}
                  className="w-full h-9 px-3 text-sm font-mono-num border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SĐT Phụ huynh phụ (Bố/Mẹ thứ 2)
                </label>
                <input
                  type="tel"
                  value={accessForm.parentSecondaryPhone}
                  onChange={(e) =>
                    setAccessForm({ ...accessForm, parentSecondaryPhone: e.target.value })
                  }
                  placeholder="Tùy chọn"
                  className="w-full h-9 px-3 text-sm font-mono-num border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gmail Phụ huynh (cách nhau bằng dấu phẩy nếu cả Bố và Mẹ)
                </label>
                <input
                  type="text"
                  value={accessForm.parentEmailsText}
                  onChange={(e) =>
                    setAccessForm({ ...accessForm, parentEmailsText: e.target.value })
                  }
                  placeholder="phuhuynh1@gmail.com, phuhuynh2@gmail.com"
                  className="w-full h-9 px-3 text-sm font-mono-num border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mã PIN gia đình (6 số)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={accessForm.accessPin}
                    onChange={(e) => setAccessForm({ ...accessForm, accessPin: e.target.value })}
                    className="flex-1 h-9 px-3 text-sm font-mono-num border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setAccessForm({ ...accessForm, accessPin: generateAccessPin() })
                    }
                    className="inline-flex items-center gap-1 h-9 px-3 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Tạo PIN</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mã liên kết nhanh (Parent Link Code)
                </label>
                <input
                  type="text"
                  value={accessForm.parentLinkCode}
                  onChange={(e) =>
                    setAccessForm({
                      ...accessForm,
                      parentLinkCode: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-full h-9 px-3 text-sm font-mono-num uppercase border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gmail cá nhân Học sinh (Áp dụng từ Lớp {minGradeForGmail}+)
                </label>
                <input
                  type="email"
                  value={accessForm.studentEmail}
                  onChange={(e) => setAccessForm({ ...accessForm, studentEmail: e.target.value })}
                  placeholder="hocsinh@gmail.com"
                  className="w-full h-9 px-3 text-sm font-mono-num border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Trạng thái quyền truy cập
                </label>
                <select
                  value={accessForm.accessStatus}
                  onChange={(e) =>
                    setAccessForm({
                      ...accessForm,
                      accessStatus: e.target.value as StudentAccessStatus,
                    })
                  }
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ACTIVE">Đang mở (ACTIVE)</option>
                  <option value="PENDING_VERIFY">Chờ xác minh (PENDING_VERIFY)</option>
                  <option value="LOCKED">Tạm khóa (LOCKED — chặn đăng nhập)</option>
                </select>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={accessForm.allowPersonalGmailOverride}
                onChange={(e) =>
                  setAccessForm({
                    ...accessForm,
                    allowPersonalGmailOverride: e.target.checked,
                  })
                }
                className="mt-0.5"
              />
              <span className="text-slate-700 leading-relaxed">
                <strong className="text-slate-950">
                  Cấp ngoại lệ Gmail cá nhân (vượt ngưỡng Lớp {minGradeForGmail})
                </strong>{' '}
                — Cho phép học sinh Khối {editingAccessStudent.grade} dùng Gmail cá nhân vào lớp khi có xác nhận từ Phụ huynh.
              </span>
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ghi chú học vụ / xác minh (nội bộ)
              </label>
              <input
                type="text"
                value={accessForm.accessNote}
                onChange={(e) => setAccessForm({ ...accessForm, accessNote: e.target.value })}
                placeholder="VD: Phụ huynh đã xác nhận qua Zalo ngày 26/11"
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={handleCopyZaloAccessCard}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>
                  {copiedCard ? 'Đã chép Thẻ Đăng nhập!' : 'Chép Thẻ Đăng nhập gửi Zalo'}
                </span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingAccessStudent(null)}
                  className="px-4 h-9 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={savingAccess}
                  className="inline-flex items-center gap-1.5 px-4 h-9 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingAccess ? 'Đang lưu...' : 'Lưu quyền định danh'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Multi-Dimensional Smart Ingestion Studio (Students) */}
      <UniversalSmartImportModal
        open={smartImportOpen}
        entityType="STUDENTS"
        workspace={workspace}
        onClose={() => setSmartImportOpen(false)}
        onSuccess={async (msg) => {
          await onRefresh();
          setFeedbackMsg(msg);
        }}
      />

      {/* Dynamic Student QR ID Card Modal */}
      <StudentQrCardModal
        student={qrCardStudent}
        allStudents={workspace.students}
        canManage={isAdmin}
        siteConfig={siteConfig}
        onClose={() => setQrCardStudent(null)}
        onRotated={async () => {
          await onRefresh();
          setFeedbackMsg('Đã cấp lại Mã QR động & bảo mật mới cho học sinh.');
        }}
      />

      {/* Live Camera QR Attendance Scanner Modal */}
      <QrAttendanceScannerModal
        open={qrScannerOpen}
        defaultShiftLabel={shiftLabel}
        onClose={() => setQrScannerOpen(false)}
        onAttendanceLogged={onRefresh}
      />

      {/* Batch A4 Branded QR Cards Print Modal */}
      {classQrPrintHtml && (
        <BrandedPrintModal
          open={Boolean(classQrPrintHtml)}
          title={`Bộ Thẻ QR Học sinh (${filteredStudents.length} em)`}
          subtitle="Logo & Watermark chính thức Trung Tâm Nhân Trí · 6 thẻ/trang A4"
          htmlContent={classQrPrintHtml}
          fileName={`Bo_The_QR_NhanTri_${filteredStudents.length}HS.html`}
          onClose={() => setClassQrPrintHtml(null)}
        />
      )}

      {/* Center-Standard Custom Directory Print Studio */}
      <CustomPrintTemplateStudio
        open={customPrintOpen}
        entityType="STUDENTS"
        students={filteredStudents}
        indexes={indexes}
        templates={mergedTemplates}
        canManageTemplates={canManageTemplates}
        filterSummary={activeFilterSummary}
        siteConfig={siteConfig}
        onClose={() => setCustomPrintOpen(false)}
        onTemplatesChanged={(next) => {
          setLocalTemplates(next);
          void onRefresh();
        }}
        onRequestRelogin={onRequestRelogin}
      />
      {/* 2-Step Safe Student Delete Confirmation Modal */}
      <SafeDeleteConfirmModal
        open={Boolean(deletingStudent)}
        entityType="STUDENT"
        targetName={deletingStudent?.fullName || ''}
        targetSubLabel={
          deletingStudent
            ? `Mã HS: ${deletingStudent.code} · ${deletingStudent.centerClass} · PH: ${deletingStudent.parentName} (${deletingStudent.parentPhone})`
            : ''
        }
        requesterLabel={`${workspace.user.name} (${workspace.user.email})`}
        impactSummary={
          deletingStudent
            ? [
                `Xóa "${deletingStudent.fullName}" khỏi danh sách lớp học & điểm danh đang vận hành.`,
                `Lưu trữ nguyên vẹn bản sao hồ sơ vào kho lưu trữ Học sinh đã nghỉ học.`,
                `Bảo toàn 100% lịch sử bảng điểm (${workspace.scores.filter((s) => s.studentId === deletingStudent.id).length} bài kiểm tra) và học phí (${workspace.tuition.filter((t) => t.studentId === deletingStudent.id).length} kỳ thu) để đối soát tài chính.`,
              ]
            : []
        }
        onConfirmDelete={async ({ confirmName, reason }) => {
          if (!deletingStudent) return;
          await apiRequest(`/api/v1/students/${encodeURIComponent(deletingStudent.id)}`, {
            method: 'DELETE',
            body: JSON.stringify({ confirmName, reason }),
          });
          const removedName = deletingStudent.fullName;
          setDeletingStudent(null);
          await onRefresh();
          setFeedbackMsg(
            `Đã xóa hồ sơ học sinh "${removedName}" khỏi danh sách vận hành và bảo lưu an toàn lịch sử điểm & học phí.`,
          );
        }}
        onClose={() => setDeletingStudent(null)}
      />

      {/* Student 1:1 Avatar & School Class Modal */}
      <StudentAvatarModal
        student={avatarStudent}
        open={Boolean(avatarStudent)}
        onClose={() => setAvatarStudent(null)}
        allowSchoolClassEdit={isStaff}
        onSaved={async () => {
          setFeedbackMsg('Đã cập nhật ảnh đại diện 1:1 và thông tin lớp tại trường của học sinh.');
          await onRefresh();
        }}
      />

      {/* Center Class Registry CRUD Modal */}
      <CenterClassManagerModal
        open={classManagerOpen}
        onClose={() => setClassManagerOpen(false)}
        centerClasses={workspace.centerClasses}
        students={workspace.students}
        teachers={workspace.teachers}
        timetable={workspace.timetable}
        rooms={workspace.rooms.map((r) => r.name)}
        campuses={workspace.campuses}
        onRefreshWorkspace={onRefresh}
        onNotify={(msg) => setFeedbackMsg(msg)}
      />

      {onboardingStudent && (
        <Suspense fallback={null}>
          <StudentOnboardingKitModal
            open={Boolean(onboardingStudent)}
            student={onboardingStudent}
            timetable={workspace.timetable}
            tuitionRecords={workspace.tuition}
            siteConfig={siteConfig}
            viewerRole={workspace.user.role}
            onClose={() => setOnboardingStudent(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
