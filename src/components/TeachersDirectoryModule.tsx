import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  EyeOff,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Mail,
  Pencil,
  Phone,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import type { CampusCode, PrintTemplate, SiteConfig, Teacher, TeacherGroup, TeacherTeachingRule } from '../types';
import { apiRequest, type WorkspacePayload } from '../lib/api';
import {
  ALL_GRADES,
  formatTeachableGrades,
  getCampusCatalog,
  MULTI_SUBJECT_SUPPORT_LABEL,
  resolveCampusFromRoom,
  teacherSupportsMultiSubject,
} from '../lib/timetableEngine';
import {
  getTeacherCoreSubjects,
  getTeacherSubjectWorkloadBreakdown,
  isMultiSubjectSpecialist,
  sanitizeSubjectCatalog,
} from '../lib/subjectCatalog';
import { ensureSystemPrintTemplates, type WorkspaceIndexes } from '../lib/workspaceIntegrity';
import { UniversalSmartImportModal } from './UniversalSmartImportModal';
import { CustomPrintTemplateStudio } from './CustomPrintTemplateStudio';
import { InlineErrorAlert } from './ContextualReloginBanner';
import { SafeDeleteConfirmModal } from './SafeDeleteConfirmModal';
import { SubjectChecklistPicker } from './SubjectChecklistPicker';
import { TeacherCapabilityMatrixEditor } from './TeacherCapabilityMatrixEditor';
import { TeacherAvatarQuickModal } from './TeacherAvatarEditor';
import { resolveTeacherAvatarDisplay } from '../lib/teacherAvatarLibrary';
import { normalizeRoomInput } from '../lib/upgradeWorkflowEngine';
import type { CrossNavIntent, QuickDrawerTarget } from './EntityQuickDrawer';

interface TeachersDirectoryModuleProps {
  workspace: WorkspacePayload;
  indexes: WorkspaceIndexes | null;
  siteConfig?: Partial<SiteConfig>;
  quickAction?: { nonce: number; type: 'CREATE' | 'IMPORT' } | null;
  onRefresh: () => Promise<void>;
  onOpenDrawer: (target: QuickDrawerTarget) => void;
  onCrossNavigate: (intent: CrossNavIntent) => void;
  onRequestRelogin?: () => void;
}

export const TeachersDirectoryModule: React.FC<TeachersDirectoryModuleProps> = ({
  workspace,
  indexes,
  siteConfig,
  quickAction,
  onRefresh,
  onOpenDrawer,
  onCrossNavigate,
  onRequestRelogin,
}) => {
  const canManage =
    workspace.user.role === 'SUPER_ADMIN' ||
    workspace.user.role === 'ADMIN' ||
    workspace.user.role === 'MANAGER';

  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<'ALL' | TeacherGroup>('ALL');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [roomFilter, setRoomFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'ON_LEAVE'>('ALL');

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showPrintStudio, setShowPrintStudio] = useState(false);
  const lastQuickNonceRef = useRef<number>(0);

  useEffect(() => {
    if (!quickAction || !canManage || quickAction.nonce === lastQuickNonceRef.current) return;
    lastQuickNonceRef.current = quickAction.nonce;
    if (quickAction.type === 'CREATE') {
      setShowCreateForm(true);
    } else if (quickAction.type === 'IMPORT') {
      setShowImportModal(true);
    }
  }, [quickAction, canManage]);
  const [localTemplates, setLocalTemplates] = useState<PrintTemplate[]>(() =>
    ensureSystemPrintTemplates(workspace.printTemplates),
  );

  const [creating, setCreating] = useState(false);
  const [deletingTeacher, setDeletingTeacher] = useState<Teacher | null>(null);
  const [avatarTeacher, setAvatarTeacher] = useState<Teacher | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fast Multi-Select & Bulk Edit + 1-Row Quick Add
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkRoomValue, setBulkRoomValue] = useState('');
  const [quickRow, setQuickRow] = useState({
    name: '',
    teacherGroup: 'SUBJECT' as TeacherGroup,
    subjects: ['Toán'] as string[],
    campusMode: 'BOTH' as 'BOTH' | 'CS1' | 'CS2',
    phone: '',
  });
  const [quickAdding, setQuickAdding] = useState(false);

  const campusCatalog = useMemo(() => getCampusCatalog(workspace.campuses), [workspace.campuses]);

  const [newTeacher, setNewTeacher] = useState({
    name: '',
    shortName: '',
    teacherGroup: 'SUBJECT' as TeacherGroup,
    subjects: ['Toán'] as string[],
    teachableGrades: [] as number[],
    campuses: ['CS1', 'CS2'] as CampusCode[],
    allowedRoomIds: [] as string[],
    teachingMatrix: [] as TeacherTeachingRule[],
    multiSubjectSupport: false,
    degree: 'Cử nhân Sư phạm',
    experienceYears: 4,
    phone: '',
    email: '',
    roomDefault: workspace.rooms[0]?.name || 'Phòng 1',
  });

  const toggleNewTeacherGrade = (grade: number) => {
    setNewTeacher((prev) => ({
      ...prev,
      teachableGrades: prev.teachableGrades.includes(grade)
        ? prev.teachableGrades.filter((g) => g !== grade)
        : [...prev.teachableGrades, grade].sort((a, b) => a - b),
    }));
  };

  const mergedTemplates = useMemo(
    () => ensureSystemPrintTemplates(workspace.printTemplates?.length ? workspace.printTemplates : localTemplates),
    [workspace.printTemplates, localTemplates],
  );

  const subjectOptions = useMemo(() => {
    const teacherSubjects = workspace.teachers.flatMap((t) => getTeacherCoreSubjects(t));
    return sanitizeSubjectCatalog(workspace.subjectCatalog, teacherSubjects);
  }, [workspace.subjectCatalog, workspace.teachers]);

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.teachers.filter((t) => {
      if (groupFilter !== 'ALL' && t.teacherGroup !== groupFilter) return false;
      if (subjectFilter !== 'ALL' && !getTeacherCoreSubjects(t).includes(subjectFilter) && !(t.subjects || []).includes(subjectFilter)) return false;
      if (roomFilter !== 'ALL' && t.roomDefault !== roomFilter) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.shortName.toLowerCase().includes(q) ||
        (t.phone || '').toLowerCase().includes(q) ||
        (t.email || '').toLowerCase().includes(q) ||
        (t.subjects || []).some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [workspace.teachers, search, groupFilter, subjectFilter, roomFilter, statusFilter]);

  const subjectGroupTeachers = useMemo(
    () => filteredTeachers.filter((t) => t.teacherGroup === 'SUBJECT'),
    [filteredTeachers],
  );
  const tutorGroupTeachers = useMemo(
    () => filteredTeachers.filter((t) => t.teacherGroup === 'TUTOR_REVIEW'),
    [filteredTeachers],
  );

  const filterSummary = useMemo(() => {
    const parts: string[] = [];
    if (groupFilter !== 'ALL') parts.push(groupFilter === 'SUBJECT' ? 'GV Bộ môn' : 'GV Trả bài');
    if (subjectFilter !== 'ALL') parts.push(`Môn: ${subjectFilter}`);
    if (roomFilter !== 'ALL') parts.push(`Phòng: ${roomFilter}`);
    if (statusFilter !== 'ALL') parts.push(statusFilter === 'ACTIVE' ? 'Đang dạy' : 'Đang nghỉ');
    if (search.trim()) parts.push(`Từ khóa "${search.trim()}"`);
    return parts.length > 0 ? parts.join(' · ') : 'Toàn bộ đội ngũ Giáo viên Trung tâm';
  }, [groupFilter, subjectFilter, roomFilter, statusFilter, search]);

  const stats = useMemo(() => {
    const total = workspace.teachers.length;
    const subjectTeachers = workspace.teachers.filter((t) => t.teacherGroup === 'SUBJECT');
    const subjectCount = subjectTeachers.length;
    const multiSubjectCount = subjectTeachers.filter((t) => isMultiSubjectSpecialist(t)).length;
    const tutorCount = workspace.teachers.filter((t) => t.teacherGroup === 'TUTOR_REVIEW').length;
    const weeklySlots = workspace.timetable.filter((s) => s.status !== 'OFF').length;
    const pendingLeaves = workspace.teacherLeaves.filter((l) => l.status === 'PENDING').length;
    return { total, subjectCount, multiSubjectCount, tutorCount, weeklySlots, pendingLeaves };
  }, [workspace.teachers, workspace.timetable, workspace.teacherLeaves]);

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const parsedSubjects =
        newTeacher.subjects.length > 0
          ? newTeacher.subjects
          : newTeacher.teacherGroup === 'TUTOR_REVIEW'
            ? [MULTI_SUBJECT_SUPPORT_LABEL, 'Trả bài', 'Soạn bài']
            : ['Toán'];
      const res = await apiRequest<{ teacher: Teacher }>('/api/v1/teachers', {
        method: 'POST',
        body: JSON.stringify({
          name: newTeacher.name,
          shortName: newTeacher.shortName || newTeacher.name.split(' ').slice(-2).join(' '),
          teacherGroup: newTeacher.teacherGroup,
          subjects: parsedSubjects,
          teachableGrades: newTeacher.teachableGrades,
          campuses: newTeacher.campuses,
          allowedRoomIds: newTeacher.allowedRoomIds,
          teachingMatrix: newTeacher.teachingMatrix,
          multiSubjectSupport:
            newTeacher.teacherGroup === 'TUTOR_REVIEW' ? true : newTeacher.multiSubjectSupport,
          degree: newTeacher.degree,
          experienceYears: Number(newTeacher.experienceYears) || 0,
          phone: newTeacher.phone,
          email: newTeacher.email || undefined,
          roomDefault: normalizeRoomInput(newTeacher.roomDefault),
        }),
      });
      setFeedback(`Đã thêm giáo viên ${res.teacher.name} (${res.teacher.shortName}) vào hồ sơ Trung tâm.`);
      setNewTeacher({
        name: '',
        shortName: '',
        teacherGroup: newTeacher.teacherGroup,
        subjects: newTeacher.teacherGroup === 'SUBJECT' ? ['Toán'] : [],
        teachableGrades: [],
        campuses: campusCatalog.map((c) => c.code),
        allowedRoomIds: [],
        teachingMatrix: [],
        multiSubjectSupport: newTeacher.teacherGroup === 'TUTOR_REVIEW',
        degree: 'Cử nhân Sư phạm',
        experienceYears: 4,
        phone: '',
        email: '',
        roomDefault: workspace.rooms[0]?.name || 'Phòng 1',
      });
      setShowCreateForm(false);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể thêm giáo viên mới.');
    } finally {
      setCreating(false);
    }
  };

  const toggleSelectTeacher = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allFilteredSelected =
    filteredTeachers.length > 0 && filteredTeachers.every((t) => selectedIds.includes(t.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredTeachers.map((t) => t.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredTeachers.map((t) => t.id)])));
    }
  };

  const runBulkPatchTeachers = async (
    ids: string[],
    patch: Record<string, unknown>,
    successLabel: string,
  ) => {
    if (ids.length === 0) return;
    setBulkBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ updatedCount: number }>('/api/v1/teachers/bulk-patch', {
        method: 'POST',
        body: JSON.stringify({ ids, patch }),
      });
      setFeedback(`Đã cập nhật ${res.updatedCount} giáo viên: ${successLabel}.`);
      setSelectedIds([]);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật hàng loạt giáo viên.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleQuickAddRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quickRow.name.trim().length < 2) return;
    setQuickAdding(true);
    setErrorMsg(null);
    try {
      const campuses: CampusCode[] =
        quickRow.campusMode === 'CS1' ? ['CS1'] : quickRow.campusMode === 'CS2' ? ['CS2'] : ['CS1', 'CS2'];
      const isTutor = quickRow.teacherGroup === 'TUTOR_REVIEW';
      const subjects =
        quickRow.subjects.length > 0
          ? quickRow.subjects
          : isTutor
            ? [MULTI_SUBJECT_SUPPORT_LABEL, 'Trả bài', 'Soạn bài']
            : ['Toán'];
      const res = await apiRequest<{ teacher: Teacher }>('/api/v1/teachers', {
        method: 'POST',
        body: JSON.stringify({
          name: quickRow.name.trim(),
          shortName: quickRow.name.trim().split(/\s+/).slice(-2).join(' '),
          teacherGroup: quickRow.teacherGroup,
          subjects,
          campuses,
          multiSubjectSupport: isTutor,
          degree: 'Cử nhân Sư phạm',
          experienceYears: 3,
          phone: quickRow.phone.trim(),
          roomDefault: workspace.rooms[0]?.name || 'Phòng 1',
        }),
      });
      setFeedback(`Thêm nhanh thành công: ${res.teacher.name} (${campuses.join(' & ')}).`);
      setQuickRow({
        name: '',
        teacherGroup: quickRow.teacherGroup,
        subjects: quickRow.teacherGroup === 'SUBJECT' ? ['Toán'] : [],
        campusMode: quickRow.campusMode,
        phone: '',
      });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể thêm nhanh giáo viên.');
    } finally {
      setQuickAdding(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Quản lý Đội ngũ Giáo viên
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Hồ sơ chuyên môn, phân nhóm Bộ môn / Trả bài, nhập danh sách đa chiều và in ấn chuẩn Trung tâm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                Nhập GV đa chiều (Excel / AI)
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold hover:bg-[#172e6e] transition whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" />
                Thêm Giáo viên
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowPrintStudio(true)}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-xs font-bold hover:bg-amber-100 transition whitespace-nowrap"
          >
            <Printer className="w-4 h-4 text-amber-700" />
            In Danh sách GV tùy biến
          </button>
        </div>
      </div>

      {/* Compact Tabular KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-3">
          <div className="text-xs font-medium text-slate-500">Tổng số Giáo viên</div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">{stats.total}</div>
        </div>
        <div className="bg-white rounded-xl border border-blue-200/80 px-4 py-3">
          <div className="text-xs font-semibold text-blue-900">Nhóm 1: GV Bộ môn</div>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span className="text-2xl font-extrabold text-[#1E3A8A] tabular-nums">{stats.subjectCount}</span>
            {stats.multiSubjectCount > 0 && (
              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                {stats.multiSubjectCount} đa môn
              </span>
            )}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200/80 px-4 py-3">
          <div className="text-xs font-semibold text-emerald-800">Nhóm 2: GV Trả bài / Kèm sát</div>
          <div className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-0.5">{stats.tutorCount}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-3">
          <div className="text-xs font-medium text-slate-500">Tổng ca dạy / tuần</div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">{stats.weeklySlots}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 col-span-2 lg:col-span-1">
          <div className="text-xs font-medium text-slate-500">Đơn nghỉ chờ duyệt</div>
          <div className="text-2xl font-extrabold text-amber-600 tabular-nums mt-0.5">{stats.pendingLeaves}</div>
        </div>
      </div>

      <InlineErrorAlert
        message={errorMsg}
        onRequestRelogin={onRequestRelogin}
        onDismiss={() => setErrorMsg(null)}
      />
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="p-1 hover:bg-emerald-100 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Collapsible Create Form */}
      {showCreateForm && canManage && (
        <form
          onSubmit={handleCreateTeacher}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1E3A8A]" />
              Thêm hồ sơ Giáo viên mới
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Thu gọn
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Họ và tên đầy đủ *</label>
              <input
                type="text"
                required
                value={newTeacher.name}
                onChange={(e) => setNewTeacher({ ...newTeacher, name: e.target.value })}
                placeholder="VD: Cô Trần Thị Thu Thảo"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tên gọi tắt (hiển thị TKB)</label>
              <input
                type="text"
                value={newTeacher.shortName}
                onChange={(e) => setNewTeacher({ ...newTeacher, shortName: e.target.value })}
                placeholder="VD: Cô Thảo"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phân nhóm GV *</label>
              <select
                value={newTeacher.teacherGroup}
                onChange={(e) => {
                  const nextGroup = e.target.value as TeacherGroup;
                  setNewTeacher((prev) => ({
                    ...prev,
                    teacherGroup: nextGroup,
                    multiSubjectSupport: nextGroup === 'TUTOR_REVIEW' ? true : prev.multiSubjectSupport,
                    subjects:
                      nextGroup === 'SUBJECT' && prev.subjects.length === 0
                        ? ['Toán']
                        : prev.subjects,
                  }));
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
              >
                <option value="SUBJECT">Nhóm 1: Giáo viên Bộ môn (Toán, Lý, Hóa, Anh, Văn, Sinh...)</option>
                <option value="TUTOR_REVIEW">Nhóm 2: Giáo viên Trả bài &amp; Kèm sát (Hỗ trợ nhiều môn)</option>
              </select>
            </div>
            <div>
              <SubjectChecklistPicker
                label={
                  newTeacher.teacherGroup === 'SUBJECT'
                    ? 'Môn học (Bảng check & Thêm môn mới) *'
                    : 'Môn thế mạnh hỗ trợ thêm (tùy chọn)'
                }
                value={newTeacher.subjects}
                onChange={(nextSubjects) => setNewTeacher((prev) => ({ ...prev, subjects: nextSubjects }))}
                catalog={workspace.subjectCatalog}
                onCatalogUpdated={() => void onRefresh()}
                teacherGroup={newTeacher.teacherGroup}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Trình độ / Bằng cấp</label>
              <input
                type="text"
                value={newTeacher.degree}
                onChange={(e) => setNewTeacher({ ...newTeacher, degree: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
              <input
                type="text"
                value={newTeacher.phone}
                onChange={(e) => setNewTeacher({ ...newTeacher, phone: e.target.value })}
                placeholder="0947..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gmail công vụ (để đăng nhập)</label>
              <input
                type="email"
                value={newTeacher.email}
                onChange={(e) => setNewTeacher({ ...newTeacher, email: e.target.value })}
                placeholder="giaovien@gmail.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phòng ưu tiên (có thể xếp mọi phòng)</label>
              <select
                value={newTeacher.roomDefault}
                onChange={(e) => setNewTeacher({ ...newTeacher, roomDefault: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {workspace.rooms.map((r) => (
                  <option key={r.id} value={r.name}>
                    {r.name} ({resolveCampusFromRoom(r)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Multi-grade & Multi-subject Tutor Specialization */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-2 border-t border-slate-100">
            <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">Khối lớp giảng dạy tổng quát</span>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setNewTeacher((p) => ({ ...p, teachableGrades: [] }))}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer ${
                      newTeacher.teachableGrades.length === 0
                        ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    Mọi khối
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewTeacher((p) => ({ ...p, teachableGrades: [1, 2, 3, 4, 5] }))}
                    className="px-2 py-0.5 rounded text-[11px] font-semibold bg-white text-slate-600 border border-slate-300 hover:border-[#1E3A8A] cursor-pointer"
                  >
                    Cấp 1 (1–5)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewTeacher((p) => ({ ...p, teachableGrades: [6, 7, 8, 9] }))}
                    className="px-2 py-0.5 rounded text-[11px] font-semibold bg-white text-slate-600 border border-slate-300 hover:border-[#1E3A8A] cursor-pointer"
                  >
                    Cấp 2
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewTeacher((p) => ({ ...p, teachableGrades: [10, 11, 12] }))}
                    className="px-2 py-0.5 rounded text-[11px] font-semibold bg-white text-slate-600 border border-slate-300 hover:border-[#1E3A8A] cursor-pointer"
                  >
                    Cấp 3
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_GRADES.map((g) => {
                  const selected = newTeacher.teachableGrades.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => toggleNewTeacherGrade(g)}
                      className={`min-w-[36px] px-2 py-1 rounded-lg text-xs font-bold tabular-nums border transition cursor-pointer ${
                        selected
                          ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-[#1E3A8A]'
                      }`}
                    >
                      K{g}
                    </button>
                  );
                })}
              </div>
              <div className="text-[11px] text-slate-500">
                Hiện chọn: <strong className="text-slate-700">{formatTeachableGrades(newTeacher.teachableGrades)}</strong>
              </div>
            </div>

            <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <div className="text-xs font-bold text-slate-800">Chuyên môn Hỗ trợ Trả bài &amp; Kiểm tra</div>
              <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-emerald-200 bg-emerald-50/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newTeacher.multiSubjectSupport}
                  onChange={(e) =>
                    setNewTeacher((prev) => ({ ...prev, multiSubjectSupport: e.target.checked }))
                  }
                  className="mt-0.5 rounded border-emerald-400 text-emerald-700"
                />
                <span className="text-xs text-slate-800 leading-snug">
                  <strong className="text-emerald-900">{MULTI_SUBJECT_SUPPORT_LABEL}</strong>
                  <span className="block text-[11px] text-slate-600 mt-0.5">
                    Dùng cho GV Trả bài / Kèm nhóm nhỏ: kiểm tra soạn bài, dò bài nhiều môn, bổ túc kiến thức.
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* 4D Capability Matrix: Multi-Campus (CS1/CS2/CS3+) × Subject × Grades × Room Checklist */}
          <TeacherCapabilityMatrixEditor
            teacherGroup={newTeacher.teacherGroup}
            subjects={newTeacher.subjects}
            subjectCatalog={subjectOptions}
            campuses={newTeacher.campuses}
            teachableGrades={newTeacher.teachableGrades}
            allowedRoomIds={newTeacher.allowedRoomIds}
            teachingMatrix={newTeacher.teachingMatrix}
            allCampuses={workspace.campuses}
            rooms={workspace.rooms}
            onChangeCampuses={(next) => setNewTeacher((p) => ({ ...p, campuses: next }))}
            onChangeGrades={(next) => setNewTeacher((p) => ({ ...p, teachableGrades: next }))}
            onChangeAllowedRoomIds={(next) => setNewTeacher((p) => ({ ...p, allowedRoomIds: next }))}
            onChangeTeachingMatrix={(next) => setNewTeacher((p) => ({ ...p, teachingMatrix: next }))}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={creating}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold hover:bg-[#172e6e] disabled:opacity-60"
            >
              {creating ? 'Đang lưu...' : 'Lưu Giáo viên mới'}
            </button>
          </div>
        </form>
      )}

      {/* 1-Line Quick-Add Inline Bar */}
      {canManage && (
        <form
          onSubmit={handleQuickAddRow}
          className="bg-white rounded-2xl border border-blue-200/80 p-3.5 flex flex-col lg:flex-row lg:items-center gap-2"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E3A8A] whitespace-nowrap shrink-0 pr-1">
            <Zap className="w-4 h-4 text-amber-600" />
            Thêm nhanh 1 dòng:
          </div>
          <input
            type="text"
            required
            value={quickRow.name}
            onChange={(e) => setQuickRow({ ...quickRow, name: e.target.value })}
            placeholder="Họ tên GV (VD: Thầy Nguyễn Văn Hùng)..."
            className="flex-1 min-w-[180px] min-h-[40px] rounded-xl border border-slate-300 px-3 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-[#1E3A8A]"
          />
          <select
            value={quickRow.teacherGroup}
            onChange={(e) => {
              const nextGroup = e.target.value as TeacherGroup;
              setQuickRow((prev) => ({
                ...prev,
                teacherGroup: nextGroup,
                subjects: nextGroup === 'SUBJECT' && prev.subjects.length === 0 ? ['Toán'] : prev.subjects,
              }));
            }}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
          >
            <option value="SUBJECT">Nhóm 1: GV Bộ môn</option>
            <option value="TUTOR_REVIEW">Nhóm 2: GV Trả bài</option>
          </select>
          <div className="w-full lg:w-52">
            <SubjectChecklistPicker
              compact
              value={quickRow.subjects}
              onChange={(nextSubjects) => setQuickRow((prev) => ({ ...prev, subjects: nextSubjects }))}
              catalog={workspace.subjectCatalog}
              onCatalogUpdated={() => void onRefresh()}
              teacherGroup={quickRow.teacherGroup}
              placeholder={quickRow.teacherGroup === 'SUBJECT' ? 'Chọn môn (bảng check)...' : 'Hỗ trợ nhiều môn...'}
            />
          </div>
          <select
            value={quickRow.campusMode}
            onChange={(e) => setQuickRow({ ...quickRow, campusMode: e.target.value as 'BOTH' | 'CS1' | 'CS2' })}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
          >
            <option value="BOTH">CS1 &amp; CS2</option>
            <option value="CS1">Chỉ CS1</option>
            <option value="CS2">Chỉ CS2</option>
          </select>
          <input
            type="text"
            value={quickRow.phone}
            onChange={(e) => setQuickRow({ ...quickRow, phone: e.target.value })}
            placeholder="SĐT (tùy chọn)"
            className="w-full lg:w-32 min-h-[40px] rounded-xl border border-slate-300 px-3 py-1.5 text-xs tabular-nums"
          />
          <button
            type="submit"
            disabled={quickAdding || quickRow.name.trim().length < 2}
            className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#1E3A8A] text-white text-xs font-bold hover:bg-[#172e6e] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {quickAdding ? 'Đang lưu...' : '+ Lưu nhanh (Enter)'}
          </button>
        </form>
      )}

      {/* Sticky Bulk Action Bar */}
      {canManage && selectedIds.length > 0 && (
        <div className="sticky top-2 z-20 rounded-2xl border border-[#1E3A8A] bg-blue-950 text-white p-3.5 shadow-lg flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Layers className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="tabular-nums">Đã chọn {selectedIds.length} giáo viên</span>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-blue-200 hover:text-white underline text-[11px] font-semibold cursor-pointer"
            >
              Bỏ chọn
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulkPatchTeachers(selectedIds, { status: 'ACTIVE' }, 'Đang dạy')}
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              Đang dạy
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulkPatchTeachers(selectedIds, { status: 'ON_LEAVE' }, 'Nghỉ phép')}
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              Nghỉ phép
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulkPatchTeachers(selectedIds, { campuses: ['CS1', 'CS2'] }, 'Cả CS1 & CS2')}
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              Gán CS1 &amp; CS2
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulkPatchTeachers(selectedIds, { multiSubjectSupport: true }, 'Bật Hỗ trợ nhiều môn')}
              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              + Hỗ trợ nhiều môn
            </button>
            <div className="inline-flex items-center gap-1">
              <select
                value={bulkRoomValue}
                onChange={(e) => setBulkRoomValue(e.target.value)}
                className="min-h-[36px] rounded-lg bg-white text-slate-900 px-2 py-1 text-xs font-semibold"
              >
                <option value="">Đổi phòng ưu tiên...</option>
                {workspace.rooms.map((r) => (
                  <option key={r.id} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </select>
              {bulkRoomValue && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => {
                    void runBulkPatchTeachers(selectedIds, { roomDefault: bulkRoomValue }, `Phòng ${bulkRoomValue}`);
                    setBulkRoomValue('');
                  }}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 cursor-pointer"
                >
                  Áp dụng
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Clear 2-Group Navigation Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-100/90 border border-slate-200 rounded-2xl p-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            {
              id: 'ALL' as const,
              label: `Tất cả · Tách 2 nhóm (${workspace.teachers.length})`,
              tone: 'bg-slate-900 text-white',
            },
            {
              id: 'SUBJECT' as const,
              label: `Nhóm 1: Giáo viên Bộ môn (${stats.subjectCount})`,
              tone: 'bg-[#1E3A8A] text-white',
            },
            {
              id: 'TUTOR_REVIEW' as const,
              label: `Nhóm 2: Giáo viên Trả bài & Kèm sát (${stats.tutorCount})`,
              tone: 'bg-emerald-700 text-white',
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGroupFilter(tab.id)}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                groupFilter === tab.id
                  ? `${tab.tone} shadow-sm`
                  : 'bg-white/70 text-slate-700 hover:bg-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {canManage && (
          <div className="flex items-center gap-1.5 pr-1">
            <button
              type="button"
              onClick={() => {
                setNewTeacher((prev) => ({
                  ...prev,
                  teacherGroup: 'SUBJECT',
                  multiSubjectSupport: false,
                  subjects: prev.subjects.length > 0 ? prev.subjects : ['Toán'],
                }));
                setShowCreateForm(true);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-[11px] font-bold text-[#1E3A8A] hover:bg-blue-100 cursor-pointer whitespace-nowrap"
            >
              + Thêm GV Bộ môn
            </button>
            <button
              type="button"
              onClick={() => {
                setNewTeacher((prev) => ({
                  ...prev,
                  teacherGroup: 'TUTOR_REVIEW',
                  multiSubjectSupport: true,
                  subjects: [],
                }));
                setShowCreateForm(true);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
            >
              + Thêm GV Trả bài
            </button>
          </div>
        )}
      </div>

      {/* Multi-Criteria Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên GV, môn dạy, SĐT, Gmail..."
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value as 'ALL' | TeacherGroup)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="ALL">Tất cả (Tách 2 nhóm)</option>
            <option value="SUBJECT">Nhóm 1: GV Bộ môn</option>
            <option value="TUTOR_REVIEW">Nhóm 2: GV Trả bài / Kèm sát</option>
          </select>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="ALL">Tất cả môn dạy</option>
            {subjectOptions.map((subj) => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="ALL">Mọi phòng</option>
              {workspace.rooms.map((r) => (
                <option key={r.id} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'ON_LEAVE')}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="ALL">Mọi TT</option>
              <option value="ACTIVE">Đang dạy</option>
              <option value="ON_LEAVE">Nghỉ phép</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1 border-t border-slate-100">
          <span>
            Hiển thị <strong className="text-slate-900 tabular-nums">{filteredTeachers.length}</strong> /{' '}
            <span className="tabular-nums">{workspace.teachers.length}</span> giáo viên · {filterSummary}
          </span>
          {(search || groupFilter !== 'ALL' || subjectFilter !== 'ALL' || roomFilter !== 'ALL' || statusFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setGroupFilter('ALL');
                setSubjectFilter('ALL');
                setRoomFilter('ALL');
                setStatusFilter('ALL');
              }}
              className="text-[#1E3A8A] font-semibold hover:underline"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* Separated 2-Group Directory Renderers (Desktop Table + Smartphone Cards) */}
      {(() => {
        const sections: {
          key: TeacherGroup;
          title: string;
          subtitle: string;
          badgeClass: string;
          headerBg: string;
          icon: React.ReactNode;
          list: Teacher[];
        }[] = [];

        if (groupFilter === 'ALL' || groupFilter === 'SUBJECT') {
          sections.push({
            key: 'SUBJECT',
            title: 'Nhóm 1 — Giáo viên Bộ môn',
            subtitle:
              'Giảng dạy các môn chính khóa (Toán, Lý, Hóa, Tiếng Anh, Ngữ Văn, Sinh...). Giáo viên dạy nhiều môn sẽ hiển thị tùy chọn môn cụ thể khi xếp Thời khóa biểu.',
            badgeClass: 'bg-blue-100 text-blue-950 border-blue-200',
            headerBg: 'bg-blue-50/70 border-b border-blue-200/80',
            icon: <BookOpen className="w-4 h-4 text-[#1E3A8A]" />,
            list: subjectGroupTeachers,
          });
        }

        if (groupFilter === 'ALL' || groupFilter === 'TUTOR_REVIEW') {
          sections.push({
            key: 'TUTOR_REVIEW',
            title: 'Nhóm 2 — Giáo viên Trả bài & Kèm sát',
            subtitle:
              'Hỗ trợ nhiều môn linh hoạt: kiểm tra soạn bài, dò bài nhóm nhỏ, phụ đạo và kèm bài tập về nhà song song nhiều nhóm.',
            badgeClass: 'bg-emerald-100 text-emerald-950 border-emerald-200',
            headerBg: 'bg-emerald-50/70 border-b border-emerald-200/80',
            icon: <UserCheck className="w-4 h-4 text-emerald-700" />,
            list: tutorGroupTeachers,
          });
        }

        return (
          <div className="space-y-5">
            {sections.map((sec) => (
              <div key={sec.key} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className={`px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${sec.headerBg}`}>
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="mt-0.5 shrink-0">{sec.icon}</div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-extrabold text-slate-950">{sec.title}</h2>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-bold tabular-nums ${sec.badgeClass}`}
                        >
                          {sec.list.length} giáo viên
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">{sec.subtitle}</p>
                    </div>
                  </div>
                </div>

                {/* Mobile Cards (< md) */}
                <div className="md:hidden divide-y divide-slate-100">
                  {sec.list.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Chưa có giáo viên nào trong {sec.title} phù hợp bộ lọc hiện tại.
                    </div>
                  ) : (
                    sec.list.map((t) => {
                      const slots = indexes?.slotsByTeacherId.get(t.id) || [];
                      const assignedClasses = Array.from(new Set(slots.map((s) => s.centerClass))).sort();
                      const assignedStudents = indexes?.studentsByTeacherId.get(t.id) || [];
                      const coreSubjects = getTeacherCoreSubjects(t);
                      const isMulti = isMultiSubjectSpecialist(t);
                      const workloadBySubj = getTeacherSubjectWorkloadBreakdown(t.id, workspace.timetable);
                      const avatarInfo = resolveTeacherAvatarDisplay(t);
                      return (
                        <div key={`mob-tch-${t.id}`} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2.5 pb-2 border-b border-slate-100">
                            {canManage && (
                              <input
                                type="checkbox"
                                checked={selectedIds.includes(t.id)}
                                onChange={() => toggleSelectTeacher(t.id)}
                                aria-label={`Chọn ${t.name}`}
                                className="mt-1 w-4 h-4 rounded border-slate-300 text-[#1E3A8A] shrink-0"
                              />
                            )}
                            <button
                              type="button"
                              disabled={!canManage}
                              onClick={() => canManage && setAvatarTeacher(t)}
                              title={canManage ? 'Đổi ảnh đại diện 1:1' : undefined}
                              className="relative w-11 h-11 aspect-square rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center group cursor-pointer disabled:cursor-default"
                            >
                              {avatarInfo.visible && avatarInfo.src ? (
                                <img
                                  src={avatarInfo.src}
                                  alt={t.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <EyeOff className="w-4 h-4 text-slate-400" />
                              )}
                              {canManage && (
                                <span className="absolute inset-x-0 bottom-0 bg-slate-950/60 text-white py-0.5 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                                  <Camera className="w-3 h-3" />
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenDrawer({ type: 'TEACHER', id: t.id })}
                              className="text-left min-w-0 flex-1 cursor-pointer"
                            >
                              <p className="text-sm font-bold text-slate-950 truncate">{t.name}</p>
                              <p className="text-xs text-slate-500 mt-0.5 truncate">
                                TKB: <span className="font-semibold text-slate-700">{t.shortName}</span> · {t.degree} ({t.experienceYears} năm)
                              </p>
                            </button>
                            <span
                              className={`shrink-0 text-[11px] font-bold ${
                                t.status === 'ACTIVE' ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {t.status === 'ACTIVE' ? 'Đang dạy' : 'Nghỉ phép'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="bg-slate-50 rounded-lg p-2.5 space-y-1">
                              <div className="flex items-center justify-between gap-1">
                                <p className="text-[10px] uppercase font-semibold text-slate-500">Môn phụ trách</p>
                                {isMulti && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-100 text-[10px] font-bold text-indigo-900">
                                    <Sparkles className="w-2.5 h-2.5" />
                                    Đa môn
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {(coreSubjects.length > 0 ? coreSubjects : t.subjects || []).map((subj) => (
                                  <span
                                    key={subj}
                                    className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-semibold text-slate-800"
                                  >
                                    {subj}
                                  </span>
                                ))}
                              </div>
                              <p className="text-[10px] text-slate-500 tabular-nums">
                                {formatTeachableGrades(t.teachableGrades)}
                              </p>
                            </div>
                            <div className="bg-slate-50 rounded-lg p-2.5">
                              <p className="text-[10px] uppercase font-semibold text-slate-500">Liên hệ &amp; Ca</p>
                              <p className="font-mono-num font-semibold text-slate-800 mt-0.5 truncate">
                                {t.phone || 'Chưa cập nhật'}
                              </p>
                              <p className="text-[11px] font-semibold text-[#1E3A8A] mt-0.5 tabular-nums">
                                {t.roomDefault} · {slots.length} ca/tuần
                              </p>
                              {workloadBySubj.length > 1 ? (
                                <p className="text-[10px] text-indigo-800 font-medium truncate mt-0.5">
                                  {workloadBySubj.map((w) => `${w.count} ${w.subject}`).join(' · ')}
                                </p>
                              ) : (
                                <p className="text-[10px] text-slate-500 truncate mt-0.5">
                                  {assignedClasses.length > 0
                                    ? `${assignedClasses.join(', ')}`
                                    : `Rảnh ${(t.availability || []).length}/36 ca`}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => onOpenDrawer({ type: 'TEACHER', id: t.id })}
                              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>{canManage ? 'Sửa & Chọn môn' : 'Chi tiết'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onCrossNavigate({ tab: 'timetable', teacherId: t.id })}
                              className="min-h-[44px] inline-flex items-center justify-center gap-1 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>Lịch dạy</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onCrossNavigate({ tab: 'students', teacherId: t.id })}
                              className="min-h-[44px] inline-flex items-center justify-center gap-1 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              <GraduationCap className="w-3.5 h-3.5" />
                              <span>HS ({assignedStudents.length})</span>
                            </button>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => setDeletingTeacher(t)}
                                className="min-h-[44px] inline-flex items-center justify-center gap-1 px-2.5 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Xóa</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {canManage && (
                          <th className="py-2.5 pl-4 pr-1 w-9">
                            <input
                              type="checkbox"
                              checked={sec.list.length > 0 && sec.list.every((t) => selectedIds.includes(t.id))}
                              onChange={() => {
                                const allInSec = sec.list.every((t) => selectedIds.includes(t.id));
                                const secSet = new Set(sec.list.map((t) => t.id));
                                if (allInSec) {
                                  setSelectedIds((prev) => prev.filter((id) => !secSet.has(id)));
                                } else {
                                  setSelectedIds((prev) => Array.from(new Set([...prev, ...sec.list.map((t) => t.id)])));
                                }
                              }}
                              aria-label={`Chọn tất cả ${sec.title}`}
                              className="w-4 h-4 rounded border-slate-300 text-[#1E3A8A]"
                            />
                          </th>
                        )}
                        <th className="py-2.5 px-4">Giáo viên</th>
                        <th className="py-2.5 px-3">Môn chuyên môn &amp; Khối lớp</th>
                        <th className="py-2.5 px-3">Liên hệ</th>
                        <th className="py-2.5 px-3">Phòng &amp; Khối lượng theo môn</th>
                        <th className="py-2.5 px-3">Trạng thái</th>
                        <th className="py-2.5 px-4 text-right">Thao tác &amp; Liên kết nhanh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {sec.list.length === 0 ? (
                        <tr>
                          <td colSpan={canManage ? 7 : 6} className="py-8 text-center text-slate-500 text-xs">
                            Chưa có giáo viên nào trong {sec.title} phù hợp bộ lọc hiện tại.
                          </td>
                        </tr>
                      ) : (
                        sec.list.map((t) => {
                          const slots = indexes?.slotsByTeacherId.get(t.id) || [];
                          const assignedClasses = Array.from(new Set(slots.map((s) => s.centerClass))).sort();
                          const assignedStudents = indexes?.studentsByTeacherId.get(t.id) || [];
                          const isSelected = selectedIds.includes(t.id);
                          const coreSubjects = getTeacherCoreSubjects(t);
                          const isMulti = isMultiSubjectSpecialist(t);
                          const workloadBySubj = getTeacherSubjectWorkloadBreakdown(t.id, workspace.timetable);
                          const avatarInfo = resolveTeacherAvatarDisplay(t);
                          return (
                            <tr
                              key={t.id}
                              className={`transition ${isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/80'}`}
                            >
                              {canManage && (
                                <td className="py-3 pl-4 pr-1">
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => toggleSelectTeacher(t.id)}
                                    aria-label={`Chọn ${t.name}`}
                                    className="w-4 h-4 rounded border-slate-300 text-[#1E3A8A]"
                                  />
                                </td>
                              )}
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    disabled={!canManage}
                                    onClick={() => canManage && setAvatarTeacher(t)}
                                    title={canManage ? 'Tải ảnh 1:1 / Chọn ảnh mẫu / Ẩn ảnh' : undefined}
                                    className="relative w-11 h-11 aspect-square rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center group cursor-pointer disabled:cursor-default"
                                  >
                                    {avatarInfo.visible && avatarInfo.src ? (
                                      <img
                                        src={avatarInfo.src}
                                        alt={t.name}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <EyeOff className="w-4 h-4 text-slate-400" />
                                    )}
                                    {canManage && (
                                      <span className="absolute inset-0 bg-slate-950/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                                        <Camera className="w-3.5 h-3.5" />
                                      </span>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onOpenDrawer({ type: 'TEACHER', id: t.id })}
                                    className="text-left group cursor-pointer min-w-0"
                                  >
                                    <div className="font-bold text-slate-900 group-hover:text-[#1E3A8A] transition">
                                      {t.name}
                                    </div>
                                    <div className="text-xs text-slate-500 mt-0.5">
                                      Tên TKB: <span className="font-semibold text-slate-700">{t.shortName}</span> · {t.degree} ({t.experienceYears} năm KN)
                                    </div>
                                  </button>
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex flex-wrap items-center gap-1">
                                  {sec.key === 'SUBJECT' ? (
                                    <>
                                      {(coreSubjects.length > 0 ? coreSubjects : t.subjects || []).map((subj) => (
                                        <span
                                          key={subj}
                                          className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-950"
                                        >
                                          {subj}
                                        </span>
                                      ))}
                                      {isMulti && (
                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-indigo-100 text-[10px] font-bold text-indigo-900">
                                          <Sparkles className="w-2.5 h-2.5" />
                                          Đa môn ({coreSubjects.length})
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    <>
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
                                        {teacherSupportsMultiSubject(t) ? 'Hỗ trợ nhiều môn' : 'Trả bài & Kèm sát'}
                                      </span>
                                      {coreSubjects.map((subj) => (
                                        <span
                                          key={subj}
                                          className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 text-[11px] font-medium text-slate-700"
                                        >
                                          {subj}
                                        </span>
                                      ))}
                                    </>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                                  {formatTeachableGrades(t.teachableGrades)} · Cơ sở:{' '}
                                  {(t.campuses && t.campuses.length > 0 ? t.campuses : ['CS1', 'CS2']).join(' & ')}
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="text-xs text-slate-800 tabular-nums flex items-center gap-1.5">
                                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  {t.phone || 'Chưa cập nhật'}
                                </div>
                                {t.email && (
                                  <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span className="truncate max-w-[180px]">{t.email}</span>
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3">
                                <div className="text-xs font-semibold text-slate-800">
                                  Ưu tiên {t.roomDefault} ·{' '}
                                  <span className="tabular-nums text-[#1E3A8A]">{slots.length} ca/tuần</span>
                                </div>
                                {workloadBySubj.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {workloadBySubj.map((w) => (
                                      <span
                                        key={w.subject}
                                        className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-700 tabular-nums"
                                      >
                                        {w.subject}: {w.count} ca
                                      </span>
                                    ))}
                                  </div>
                                )}
                                <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[230px]">
                                  {assignedClasses.length > 0
                                    ? `${assignedClasses.join(', ')} (${assignedStudents.length} HS)`
                                    : `Rảnh ${(t.availability || []).length}/36 ca tuần`}
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                {canManage ? (
                                  <button
                                    type="button"
                                    disabled={bulkBusy}
                                    onClick={() =>
                                      void runBulkPatchTeachers(
                                        [t.id],
                                        { status: t.status === 'ACTIVE' ? 'ON_LEAVE' : 'ACTIVE' },
                                        t.status === 'ACTIVE' ? 'Nghỉ phép' : 'Đang dạy',
                                      )
                                    }
                                    title="Bấm 1 chạm để chuyển Đang dạy / Nghỉ phép"
                                    className={`inline-flex items-center gap-1.5 text-xs font-bold hover:underline cursor-pointer ${
                                      t.status === 'ACTIVE' ? 'text-emerald-700' : 'text-amber-700'
                                    }`}
                                  >
                                    <span
                                      className={`w-2 h-2 rounded-full ${
                                        t.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-amber-500'
                                      }`}
                                    />
                                    {t.status === 'ACTIVE' ? 'Đang dạy' : 'Nghỉ phép'}
                                  </button>
                                ) : (
                                  <span
                                    className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                                      t.status === 'ACTIVE' ? 'text-emerald-700' : 'text-amber-700'
                                    }`}
                                  >
                                    <span
                                      className={`w-2 h-2 rounded-full ${
                                        t.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-amber-500'
                                      }`}
                                    />
                                    {t.status === 'ACTIVE' ? 'Đang dạy' : 'Nghỉ phép'}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => onOpenDrawer({ type: 'TEACHER', id: t.id })}
                                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition whitespace-nowrap cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                    {canManage ? 'Sửa & Môn' : 'Chi tiết'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onCrossNavigate({ tab: 'timetable', teacherId: t.id })}
                                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition whitespace-nowrap cursor-pointer"
                                  >
                                    <Calendar className="w-3.5 h-3.5" />
                                    Lịch dạy
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onCrossNavigate({ tab: 'students', teacherId: t.id })}
                                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition whitespace-nowrap cursor-pointer"
                                  >
                                    <GraduationCap className="w-3.5 h-3.5" />
                                    HS ({assignedStudents.length})
                                  </button>
                                  {canManage && (
                                    <button
                                      type="button"
                                      onClick={() => setDeletingTeacher(t)}
                                      title="Xóa hồ sơ giáo viên an toàn (nhập đúng tên)"
                                      className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition whitespace-nowrap cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      Xóa
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        );
      })()}

      {/* Modals */}
      <UniversalSmartImportModal
        open={showImportModal}
        entityType="TEACHERS"
        workspace={workspace}
        onClose={() => setShowImportModal(false)}
        onSuccess={async (msg) => {
          setFeedback(msg);
          await onRefresh();
        }}
      />

      <CustomPrintTemplateStudio
        open={showPrintStudio}
        entityType="TEACHERS"
        teachers={filteredTeachers}
        indexes={indexes}
        templates={mergedTemplates}
        canManageTemplates={canManage}
        filterSummary={filterSummary}
        siteConfig={siteConfig}
        onClose={() => setShowPrintStudio(false)}
        onTemplatesChanged={(next) => {
          setLocalTemplates(next);
          void onRefresh();
        }}
        onRequestRelogin={onRequestRelogin}
      />
      {/* 2-Step Safe Teacher Delete Confirmation Modal */}
      <SafeDeleteConfirmModal
        open={Boolean(deletingTeacher)}
        entityType="TEACHER"
        targetName={deletingTeacher?.name || ''}
        targetSubLabel={
          deletingTeacher
            ? `Tên TKB: ${deletingTeacher.shortName} · ${
                deletingTeacher.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả bài & Kèm sát' : 'GV Bộ môn'
              } · Môn: ${(deletingTeacher.subjects || []).join(', ')}`
            : ''
        }
        requesterLabel={`${workspace.user.name} (${workspace.user.email})`}
        impactSummary={
          deletingTeacher
            ? [
                `Xóa "${deletingTeacher.name}" khỏi danh sách Giáo viên đang hoạt động.`,
                `Lưu trữ hồ sơ nhân sự vào kho Giáo viên đã lưu trữ để phục vụ đối chiếu lịch sử.`,
                `Gỡ ${(indexes?.slotsByTeacherId.get(deletingTeacher.id) || []).length} ca dạy trên Thời khóa biểu hiện tại và ghi nhật ký thay đổi TKB.`,
              ]
            : []
        }
        onConfirmDelete={async ({ confirmName, reason }) => {
          if (!deletingTeacher) return;
          await apiRequest(`/api/v1/teachers/${encodeURIComponent(deletingTeacher.id)}`, {
            method: 'DELETE',
            body: JSON.stringify({ confirmName, reason }),
          });
          const removedName = deletingTeacher.name;
          setDeletingTeacher(null);
          await onRefresh();
          setFeedback(
            `Đã xóa hồ sơ giáo viên "${removedName}", lưu trữ lịch sử nhân sự và cập nhật Thời khóa biểu.`,
          );
        }}
        onClose={() => setDeletingTeacher(null)}
      />
      <TeacherAvatarQuickModal
        teacher={avatarTeacher}
        onClose={() => setAvatarTeacher(null)}
        onSaved={async () => {
          await onRefresh();
          setFeedback('Đã cập nhật ảnh đại diện 1:1 của giáo viên và đồng bộ lên trang chủ.');
        }}
      />
    </div>
  );
};
