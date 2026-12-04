import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  Filter,
  Loader2,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Shuffle,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { ReviewGroup, SiteConfig, Student, Teacher } from '../types';
import {
  assignReviewGroupStudentsApi,
  autoSplitReviewGroupsApi,
  createReviewGroupApi,
  deleteReviewGroupApi,
  updateReviewGroupApi,
  type ReviewGroupSyncSummary,
  type WorkspacePayload,
} from '../lib/api';
import {
  buildReviewGroupsPrintHtml,
  getReviewGroupLinkedSlots,
  normalizeClassKey,
  reconcileReviewGroupsFromState,
  studentBelongsToCenterClass,
} from '../lib/reviewGroupsEngine';
import { mergeCenterClassCatalog } from '../lib/schoolTimetableUtils';
import { BrandedPrintModal } from './BrandedPrintModal';
import { InlineErrorAlert } from './ContextualReloginBanner';
import type { CrossNavIntent, QuickDrawerTarget } from './EntityQuickDrawer';
import { StudentAvatarThumb } from './StudentAvatarEditor';

interface StudentQuickFilterReviewGroupsTabProps {
  workspace: WorkspacePayload;
  siteConfig?: SiteConfig;
  canManage: boolean;
  initialClassFilter?: string;
  onRefresh: () => Promise<void>;
  onOpenDrawer?: (target: QuickDrawerTarget) => void;
  onCrossNavigate?: (intent: CrossNavIntent) => void;
  onRequestRelogin?: () => void;
}

const UNASSIGNED_FILTER = '__UNASSIGNED__';

export const StudentQuickFilterReviewGroupsTab: React.FC<
  StudentQuickFilterReviewGroupsTabProps
> = ({
  workspace,
  siteConfig,
  canManage,
  initialClassFilter,
  onRefresh,
  onOpenDrawer,
  onCrossNavigate,
  onRequestRelogin,
}) => {
  // Cascading 3-tier filter state
  const [selectedGrade, setSelectedGrade] = useState<number | 'ALL'>('ALL');
  const [selectedClass, setSelectedClass] = useState<string>(initialClassFilter || 'ALL');
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Multi-select students for batch assignment
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [batchTargetGroupId, setBatchTargetGroupId] = useState<string>('');
  const [batchSaving, setBatchSaving] = useState(false);

  // Per-row saving indicators
  const [savingGroupId, setSavingGroupId] = useState<string | null>(null);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);

  // Feedback & Sync Conflict Alerts
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [syncConflicts, setSyncConflicts] = useState<ReviewGroupSyncSummary['conflictSlots']>([]);

  // Create / Edit Review Group Modal
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ReviewGroup | null>(null);
  const [groupForm, setGroupForm] = useState({
    centerClass: '',
    name: '',
    tutorTeacherId: '',
    room: '',
    note: '',
    syncTimetable: true,
  });
  const [submittingGroup, setSubmittingGroup] = useState(false);

  // Auto-Split Modal
  const [autoSplitOpen, setAutoSplitOpen] = useState(false);
  const [autoSplitClass, setAutoSplitClass] = useState('');
  const [autoSplitCount, setAutoSplitCount] = useState(2);
  const [autoSplitMode, setAutoSplitMode] = useState<'ONLY_UNASSIGNED' | 'REBALANCE_ALL'>(
    'ONLY_UNASSIGNED',
  );
  const [autoSplitSync, setAutoSplitSync] = useState(true);
  const [autoSplitting, setAutoSplitting] = useState(false);

  // Delete Confirmation Modal
  const [deletingGroup, setDeletingGroup] = useState<ReviewGroup | null>(null);
  const [deleteWithSlots, setDeleteWithSlots] = useState(false);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Branded A4 Print Modal
  const [printPreview, setPrintPreview] = useState<{
    title: string;
    subtitle: string;
    fileName: string;
    html: string;
  } | null>(null);

  // Sync initialClassFilter when navigating from another module
  useEffect(() => {
    if (initialClassFilter && initialClassFilter !== 'ALL') {
      setSelectedClass(initialClassFilter);
      setSelectedGroupFilter('ALL');
    }
  }, [initialClassFilter]);

  // Official reconciled center classes & review groups (zero mock data)
  const centerClasses = useMemo(
    () =>
      mergeCenterClassCatalog(
        workspace.centerClasses,
        workspace.students,
        workspace.timetable,
      ).filter((c) => c.active !== false),
    [workspace.centerClasses, workspace.students, workspace.timetable],
  );

  const reviewGroups = useMemo(
    () =>
      reconcileReviewGroupsFromState(
        workspace.reviewGroups,
        workspace.timetable,
        workspace.students,
        centerClasses,
      ),
    [workspace.reviewGroups, workspace.timetable, workspace.students, centerClasses],
  );

  const activeStudents = useMemo(
    () => workspace.students.filter((s) => s.status !== 'PAUSED'),
    [workspace.students],
  );

  // Prioritize TUTOR_REVIEW teachers for "Kiểm và trả bài"
  const { tutorReviewTeachers, subjectTeachers } = useMemo(() => {
    const tutors: Teacher[] = [];
    const subjects: Teacher[] = [];
    for (const t of workspace.teachers) {
      if (t.teacherGroup === 'TUTOR_REVIEW') {
        tutors.push(t);
      } else {
        subjects.push(t);
      }
    }
    const sortByName = (a: Teacher, b: Teacher) => a.name.localeCompare(b.name, 'vi');
    return {
      tutorReviewTeachers: tutors.sort(sortByName),
      subjectTeachers: subjects.sort(sortByName),
    };
  }, [workspace.teachers]);

  // Lookup map: `${normalizedClass}::${studentId}` -> ReviewGroup
  const studentGroupByClass = useMemo(() => {
    const map = new Map<string, ReviewGroup>();
    for (const g of reviewGroups) {
      const ck = normalizeClassKey(g.centerClass);
      for (const sid of g.studentIds) {
        map.set(`${ck}::${sid}`, g);
      }
    }
    return map;
  }, [reviewGroups]);

  // Groups indexed by normalized class key
  const groupsByClassKey = useMemo(() => {
    const map = new Map<string, ReviewGroup[]>();
    for (const g of reviewGroups) {
      const ck = normalizeClassKey(g.centerClass);
      const list = map.get(ck) || [];
      list.push(g);
      map.set(ck, list);
    }
    return map;
  }, [reviewGroups]);

  // Available grades with student counts
  const gradeOptions = useMemo(() => {
    const counts = new Map<number, number>();
    for (const cc of centerClasses) {
      if (!counts.has(cc.grade)) counts.set(cc.grade, 0);
    }
    for (const st of activeStudents) {
      counts.set(st.grade, (counts.get(st.grade) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([grade, count]) => ({ grade, count }));
  }, [centerClasses, activeStudents]);

  // Center classes filtered by selectedGrade with live student & group counts
  const visibleClasses = useMemo(() => {
    const filtered =
      selectedGrade === 'ALL'
        ? centerClasses
        : centerClasses.filter((c) => c.grade === selectedGrade);

    return filtered
      .map((cc) => {
        const ck = normalizeClassKey(cc.name);
        const studentsInClass = activeStudents.filter((s) =>
          studentBelongsToCenterClass(s, cc.name),
        );
        const clsGroups = groupsByClassKey.get(ck) || [];
        const assignedSet = new Set(clsGroups.flatMap((g) => g.studentIds));
        const unassignedCount = studentsInClass.filter((s) => !assignedSet.has(s.id)).length;
        return {
          config: cc,
          studentCount: studentsInClass.length,
          groupCount: clsGroups.length,
          unassignedCount,
        };
      })
      .sort((a, b) => {
        if (a.config.grade !== b.config.grade) return a.config.grade - b.config.grade;
        return a.config.name.localeCompare(b.config.name, 'vi');
      });
  }, [centerClasses, selectedGrade, activeStudents, groupsByClassKey]);

  // Reset selectedClass if grade changes and class is no longer visible
  useEffect(() => {
    if (selectedClass === 'ALL') return;
    const stillVisible = visibleClasses.some(
      (vc) => normalizeClassKey(vc.config.name) === normalizeClassKey(selectedClass),
    );
    if (!stillVisible) {
      setSelectedClass('ALL');
      setSelectedGroupFilter('ALL');
    }
  }, [visibleClasses, selectedClass]);

  // Review groups in current Grade + Class filter scope
  const scopedGroups = useMemo(() => {
    return reviewGroups.filter((g) => {
      if (selectedGrade !== 'ALL' && g.grade !== selectedGrade) return false;
      if (
        selectedClass !== 'ALL' &&
        normalizeClassKey(g.centerClass) !== normalizeClassKey(selectedClass)
      ) {
        return false;
      }
      return true;
    });
  }, [reviewGroups, selectedGrade, selectedClass]);

  // Reset selectedGroupFilter if group no longer exists in scope
  useEffect(() => {
    if (selectedGroupFilter === 'ALL' || selectedGroupFilter === UNASSIGNED_FILTER) return;
    if (!scopedGroups.some((g) => g.id === selectedGroupFilter)) {
      setSelectedGroupFilter('ALL');
    }
  }, [scopedGroups, selectedGroupFilter]);

  // Students in Grade + Class scope (before group/search filter) for accurate counts
  const classScopedStudents = useMemo(() => {
    return activeStudents.filter((st) => {
      if (selectedGrade !== 'ALL' && st.grade !== selectedGrade) return false;
      if (selectedClass !== 'ALL' && !studentBelongsToCenterClass(st, selectedClass)) {
        return false;
      }
      return true;
    });
  }, [activeStudents, selectedGrade, selectedClass]);

  // Helper to get student's ReviewGroup in the active class context
  const getStudentGroupInContext = (st: Student): ReviewGroup | undefined => {
    const clsName = selectedClass !== 'ALL' ? selectedClass : st.centerClass;
    return studentGroupByClass.get(`${normalizeClassKey(clsName)}::${st.id}`);
  };

  // Unassigned count within current Grade + Class scope
  const unassignedInScopeCount = useMemo(() => {
    return classScopedStudents.filter((st) => !getStudentGroupInContext(st)).length;
  }, [classScopedStudents, selectedClass, studentGroupByClass]);

  // Final filtered students for bottom roster table
  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classScopedStudents
      .filter((st) => {
        const grp = getStudentGroupInContext(st);
        if (selectedGroupFilter === UNASSIGNED_FILTER) {
          if (grp) return false;
        } else if (selectedGroupFilter !== 'ALL') {
          if (!grp || grp.id !== selectedGroupFilter) return false;
        }
        if (q) {
          const hay = `${st.fullName} ${st.code} ${st.schoolClass} ${st.school} ${st.centerClass} ${st.parentPhone}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  }, [classScopedStudents, selectedGroupFilter, searchQuery, selectedClass, studentGroupByClass]);

  // Clear stale selection whenever filteredStudents change
  useEffect(() => {
    const validIds = new Set(filteredStudents.map((s) => s.id));
    setSelectedStudentIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [filteredStudents]);

  // Determine the single centerClass context of currently selected students (for batch move)
  const batchClassContext = useMemo(() => {
    if (selectedClass !== 'ALL') return selectedClass;
    if (selectedStudentIds.length === 0) return null;
    const selectedSet = new Set(selectedStudentIds);
    const distinctClasses = Array.from(
      new Set(
        filteredStudents
          .filter((s) => selectedSet.has(s.id))
          .map((s) => s.centerClass)
          .filter(Boolean),
      ),
    );
    return distinctClasses.length === 1 ? distinctClasses[0] : null;
  }, [selectedClass, selectedStudentIds, filteredStudents]);

  const batchAvailableGroups = useMemo(() => {
    if (!batchClassContext) return [];
    return groupsByClassKey.get(normalizeClassKey(batchClassContext)) || [];
  }, [batchClassContext, groupsByClassKey]);

  const applySyncFeedback = (baseMessage: string, sync?: ReviewGroupSyncSummary) => {
    const parts = [baseMessage];
    if (sync && sync.updatedSlotsCount > 0) {
      parts.push(`Đã đồng bộ ${sync.updatedSlotsCount} ca Trả bài trên Thời khóa biểu.`);
    }
    setSuccessMsg(parts.join(' '));
    setSyncConflicts(sync?.conflictSlots || []);
  };

  // --- Handlers ---

  function openCreateGroupModal(presetClass?: string) {
    const defaultClass =
      presetClass ||
      (selectedClass !== 'ALL' ? selectedClass : visibleClasses[0]?.config.name || '');
    const existingForClass = groupsByClassKey.get(normalizeClassKey(defaultClass)) || [];
    const nextNum = existingForClass.length + 1;
    const ccObj = centerClasses.find(
      (c) => normalizeClassKey(c.name) === normalizeClassKey(defaultClass),
    );
    setEditingGroup(null);
    setGroupForm({
      centerClass: defaultClass,
      name: `Nhóm ${nextNum}`,
      tutorTeacherId: '',
      room: ccObj?.defaultRoom || '',
      note: '',
      syncTimetable: true,
    });
    setGroupModalOpen(true);
  }

  function openEditGroupModal(grp: ReviewGroup) {
    setEditingGroup(grp);
    setGroupForm({
      centerClass: grp.centerClass,
      name: grp.name,
      tutorTeacherId: grp.tutorTeacherId || '',
      room: grp.room || '',
      note: grp.note || '',
      syncTimetable: true,
    });
    setGroupModalOpen(true);
  }

  async function handleSaveGroupModal(e: React.FormEvent) {
    e.preventDefault();
    if (!groupForm.centerClass.trim() || !groupForm.name.trim()) {
      setErrorMsg('Vui lòng chọn Lớp tại trung tâm và nhập tên Nhóm trả bài.');
      return;
    }
    setSubmittingGroup(true);
    setErrorMsg('');
    try {
      if (editingGroup) {
        const res = await updateReviewGroupApi(editingGroup.id, {
          name: groupForm.name.trim(),
          tutorTeacherId: groupForm.tutorTeacherId || null,
          room: groupForm.room.trim(),
          note: groupForm.note.trim(),
          syncTimetable: groupForm.syncTimetable,
        });
        await onRefresh();
        applySyncFeedback(
          `Đã cập nhật "${res.reviewGroup.name}" (${res.reviewGroup.centerClass}).`,
          res.sync,
        );
      } else {
        const res = await createReviewGroupApi({
          centerClass: groupForm.centerClass.trim(),
          name: groupForm.name.trim(),
          tutorTeacherId: groupForm.tutorTeacherId || undefined,
          room: groupForm.room.trim() || undefined,
          note: groupForm.note.trim() || undefined,
          syncTimetable: groupForm.syncTimetable,
        });
        await onRefresh();
        setSelectedClass(res.reviewGroup.centerClass);
        setSelectedGroupFilter(res.reviewGroup.id);
        applySyncFeedback(
          `Đã tạo "${res.reviewGroup.name}" cho lớp ${res.reviewGroup.centerClass}.`,
          res.sync,
        );
      }
      setGroupModalOpen(false);
      setEditingGroup(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu nhóm trả bài.');
    } finally {
      setSubmittingGroup(false);
    }
  }

  async function handleInlineTeacherChange(grp: ReviewGroup, nextTeacherId: string) {
    setSavingGroupId(grp.id);
    setErrorMsg('');
    try {
      const res = await updateReviewGroupApi(grp.id, {
        tutorTeacherId: nextTeacherId || null,
        syncTimetable: true,
      });
      await onRefresh();
      const teacherLabel = res.reviewGroup.tutorTeacherName || 'Chưa phân công';
      applySyncFeedback(
        `Đã cập nhật GV Kiểm & trả bài cho ${grp.centerClass} · ${grp.name} → ${teacherLabel}.`,
        res.sync,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật giáo viên phụ trách.');
    } finally {
      setSavingGroupId(null);
    }
  }

  async function handleConfirmDeleteGroup() {
    if (!deletingGroup) return;
    setDeletingBusy(true);
    setErrorMsg('');
    try {
      const res = await deleteReviewGroupApi(deletingGroup.id, {
        removeLinkedTimetableSlots: deleteWithSlots,
      });
      if (selectedGroupFilter === deletingGroup.id) {
        setSelectedGroupFilter('ALL');
      }
      await onRefresh();
      const extra =
        res.removedSlotsCount && res.removedSlotsCount > 0
          ? ` và gỡ ${res.removedSlotsCount} ca Trả bài liên kết trên TKB`
          : '';
      setSuccessMsg(
        `Đã xóa nhóm "${deletingGroup.name}" (${deletingGroup.centerClass})${extra}. Các học sinh trong nhóm chuyển về trạng thái Chưa phân nhóm.`,
      );
      setSyncConflicts([]);
      setDeletingGroup(null);
      setDeleteWithSlots(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa nhóm trả bài.');
    } finally {
      setDeletingBusy(false);
    }
  }

  async function handleSingleStudentGroupChange(student: Student, nextGroupId: string) {
    const clsName = selectedClass !== 'ALL' ? selectedClass : student.centerClass;
    if (!clsName) return;
    setSavingStudentId(student.id);
    setErrorMsg('');
    try {
      const targetId = nextGroupId === '' ? null : nextGroupId;
      const res = await assignReviewGroupStudentsApi({
        centerClass: clsName,
        studentIds: [student.id],
        targetGroupId: targetId,
        syncTimetable: true,
      });
      await onRefresh();
      const targetName = targetId
        ? reviewGroups.find((g) => g.id === targetId)?.name || 'nhóm mới'
        : 'Chưa phân nhóm';
      applySyncFeedback(`Đã chuyển ${student.fullName} sang ${targetName}.`, res.sync);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chuyển nhóm học sinh.');
    } finally {
      setSavingStudentId(null);
    }
  }

  async function handleBatchAssign() {
    if (!batchClassContext || selectedStudentIds.length === 0) return;
    if (batchTargetGroupId === '') {
      setErrorMsg('Vui lòng chọn nhóm đích trước khi chuyển hàng loạt.');
      return;
    }
    setBatchSaving(true);
    setErrorMsg('');
    try {
      const targetId = batchTargetGroupId === UNASSIGNED_FILTER ? null : batchTargetGroupId;
      const res = await assignReviewGroupStudentsApi({
        centerClass: batchClassContext,
        studentIds: selectedStudentIds,
        targetGroupId: targetId,
        syncTimetable: true,
      });
      await onRefresh();
      const targetLabel = targetId
        ? batchAvailableGroups.find((g) => g.id === targetId)?.name || 'nhóm mới'
        : 'Chưa phân nhóm';
      applySyncFeedback(
        `Đã chuyển ${selectedStudentIds.length} học sinh lớp ${batchClassContext} sang ${targetLabel}.`,
        res.sync,
      );
      setSelectedStudentIds([]);
      setBatchTargetGroupId('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chuyển nhóm hàng loạt.');
    } finally {
      setBatchSaving(false);
    }
  }

  function openAutoSplitModal() {
    const defaultCls =
      selectedClass !== 'ALL' ? selectedClass : visibleClasses[0]?.config.name || '';
    const existingCount = (groupsByClassKey.get(normalizeClassKey(defaultCls)) || []).length;
    setAutoSplitClass(defaultCls);
    setAutoSplitCount(Math.max(2, existingCount || 2));
    setAutoSplitMode('ONLY_UNASSIGNED');
    setAutoSplitSync(true);
    setAutoSplitOpen(true);
  }

  async function handleConfirmAutoSplit(e: React.FormEvent) {
    e.preventDefault();
    if (!autoSplitClass) {
      setErrorMsg('Vui lòng chọn một lớp tại trung tâm để chia nhóm.');
      return;
    }
    setAutoSplitting(true);
    setErrorMsg('');
    try {
      const res = await autoSplitReviewGroupsApi({
        centerClass: autoSplitClass,
        groupCount: autoSplitCount,
        mode: autoSplitMode,
        syncTimetable: autoSplitSync,
      });
      await onRefresh();
      setSelectedClass(autoSplitClass);
      setSelectedGroupFilter('ALL');
      applySyncFeedback(
        `Đã chia nhanh lớp ${autoSplitClass} thành ${res.classGroups.length} nhóm trả bài cân bằng sĩ số.`,
        res.sync,
      );
      setAutoSplitOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chia nhanh nhóm trả bài.');
    } finally {
      setAutoSplitting(false);
    }
  }

  function handlePrintGroups(groupsToPrint: ReviewGroup[], scopeLabel: string) {
    if (groupsToPrint.length === 0) {
      setErrorMsg('Chưa có nhóm trả bài nào trong bộ lọc hiện tại để in.');
      return;
    }
    const html = buildReviewGroupsPrintHtml({
      title: `DANH SÁCH NHÓM TRẢ BÀI — ${scopeLabel.toUpperCase()}`,
      subtitle: `${groupsToPrint.length} nhóm trả bài · Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}`,
      groups: groupsToPrint,
      students: workspace.students,
      timetable: workspace.timetable,
      siteConfig,
    });
    const safeSlug = scopeLabel
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .toLowerCase();
    setPrintPreview({
      title: `Danh sách Nhóm trả bài — ${scopeLabel}`,
      subtitle: `${groupsToPrint.length} nhóm · Có gắn Logo NT & Watermark bản quyền`,
      fileName: `nhom-tra-bai-${safeSlug || 'nhan-tri'}`,
      html,
    });
  }

  function resetFilters() {
    setSelectedGrade('ALL');
    setSelectedClass('ALL');
    setSelectedGroupFilter('ALL');
    setSearchQuery('');
    setSelectedStudentIds([]);
  }

  const allFilteredSelected =
    filteredStudents.length > 0 &&
    filteredStudents.every((s) => selectedStudentIds.includes(s.id));

  function toggleSelectAllFiltered() {
    if (allFilteredSelected) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(filteredStudents.map((s) => s.id));
    }
  }

  function toggleStudentSelect(id: string) {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  // Live preview numbers inside Auto-Split modal
  const autoSplitPreview = useMemo(() => {
    if (!autoSplitClass) return { total: 0, unassigned: 0, perGroup: 0 };
    const clsStudents = activeStudents.filter((s) =>
      studentBelongsToCenterClass(s, autoSplitClass),
    );
    const existingGroups = groupsByClassKey.get(normalizeClassKey(autoSplitClass)) || [];
    const assignedIds = new Set(existingGroups.flatMap((g) => g.studentIds));
    const unassigned = clsStudents.filter((s) => !assignedIds.has(s.id)).length;
    const perGroup = autoSplitCount > 0 ? Math.ceil(clsStudents.length / autoSplitCount) : 0;
    return { total: clsStudents.length, unassigned, perGroup };
  }, [autoSplitClass, autoSplitCount, activeStudents, groupsByClassKey]);

  const hasActiveFilter =
    selectedGrade !== 'ALL' ||
    selectedClass !== 'ALL' ||
    selectedGroupFilter !== 'ALL' ||
    searchQuery.trim().length > 0;

  const assignedInScopeCount = classScopedStudents.length - unassignedInScopeCount;

  return (
    <div className="space-y-5">
      {/* Feedback & Sync Conflict Banners */}
      {successMsg && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-950 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer shrink-0"
            aria-label="Đóng thông báo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {syncConflicts.length > 0 && (
        <div className="px-4 py-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Phát hiện {syncConflicts.length} ca Trả bài trên Thời khóa biểu bị trùng lịch giáo viên (đã giữ nguyên GV cũ trên TKB):
              </span>
            </p>
            <button
              type="button"
              onClick={() => setSyncConflicts([])}
              className="text-amber-700 hover:text-amber-950 cursor-pointer"
              aria-label="Đóng cảnh báo trùng lịch"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <ul className="list-disc pl-5 space-y-0.5 text-amber-900">
            {syncConflicts.map((c) => (
              <li key={c.slotId}>
                <strong>
                  {c.day} · {c.timeRange}
                </strong>
                : {c.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      <InlineErrorAlert
        message={errorMsg || null}
        onRequestRelogin={onRequestRelogin}
        onDismiss={() => setErrorMsg('')}
      />

      {/* TOP SECTION: 3-TIER CASCADING QUICK FILTER BAR */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-blue-900 shrink-0" />
            <h2 className="text-sm font-bold text-slate-950">
              Bộ lọc nhanh 3 tầng: Khối → Lớp tại trung tâm → Nhóm trả bài
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên HS, mã HS, SĐT PH..."
                className="pl-8 pr-3 py-1.5 min-h-[36px] w-56 sm:w-64 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-800"
              />
            </div>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-3 min-h-[36px] text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Đặt lại lọc</span>
              </button>
            )}
          </div>
        </div>

        {/* Tier 1: Khối */}
        <div className="flex flex-col sm:flex-row sm:items-start gap-2">
          <span className="text-xs font-semibold text-slate-500 sm:w-28 sm:pt-1.5 shrink-0">
            1. Chọn Khối
          </span>
          <div className="flex flex-wrap items-center gap-1.5 flex-1">
            <button
              type="button"
              onClick={() => {
                setSelectedGrade('ALL');
                setSelectedClass('ALL');
                setSelectedGroupFilter('ALL');
              }}
              className={`px-3 min-h-[34px] text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                selectedGrade === 'ALL'
                  ? 'bg-blue-900 text-white border-blue-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Tất cả khối ({activeStudents.length})
            </button>
            {gradeOptions.map((g) => {
              const active = selectedGrade === g.grade;
              return (
                <button
                  key={g.grade}
                  type="button"
                  onClick={() => {
                    setSelectedGrade(g.grade);
                    setSelectedClass('ALL');
                    setSelectedGroupFilter('ALL');
                  }}
                  className={`px-3 min-h-[34px] text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Khối {g.grade} ({g.count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Tier 2: Lớp tại trung tâm */}
        <div className="flex flex-col sm:flex-row sm:items-start gap-2 pt-2 border-t border-slate-100">
          <span className="text-xs font-semibold text-slate-500 sm:w-28 sm:pt-1.5 shrink-0">
            2. Lớp trung tâm
          </span>
          <div className="flex flex-wrap items-center gap-1.5 flex-1">
            <button
              type="button"
              onClick={() => {
                setSelectedClass('ALL');
                setSelectedGroupFilter('ALL');
              }}
              className={`px-3 min-h-[34px] text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                selectedClass === 'ALL'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Tất cả lớp ({visibleClasses.length})
            </button>
            {visibleClasses.map(({ config, studentCount, groupCount }) => {
              const active = normalizeClassKey(selectedClass) === normalizeClassKey(config.name);
              return (
                <button
                  key={config.id}
                  type="button"
                  onClick={() => {
                    setSelectedClass(config.name);
                    setSelectedGroupFilter('ALL');
                  }}
                  className={`px-3 min-h-[34px] text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>{config.name}</span>
                  <span
                    className={`ml-1.5 font-normal ${active ? 'text-slate-300' : 'text-slate-500'}`}
                  >
                    · {studentCount} HS · {groupCount} nhóm
                  </span>
                </button>
              );
            })}
            {visibleClasses.length === 0 && (
              <span className="text-xs text-slate-500 py-1.5">
                Chưa có lớp trung tâm nào thuộc khối này.
              </span>
            )}
          </div>
        </div>

        {/* Tier 3: Nhóm trả bài */}
        <div className="flex flex-col sm:flex-row sm:items-start gap-2 pt-2 border-t border-slate-100">
          <span className="text-xs font-semibold text-slate-500 sm:w-28 sm:pt-1.5 shrink-0">
            3. Nhóm trả bài
          </span>
          <div className="flex flex-wrap items-center gap-1.5 flex-1">
            <button
              type="button"
              onClick={() => setSelectedGroupFilter('ALL')}
              className={`px-3 min-h-[34px] text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                selectedGroupFilter === 'ALL'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Tất cả ({classScopedStudents.length} HS)
            </button>

            {scopedGroups.map((grp) => {
              const active = selectedGroupFilter === grp.id;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setSelectedGroupFilter(grp.id)}
                  className={`px-3 min-h-[34px] text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {selectedClass === 'ALL' ? `${grp.centerClass} · ${grp.name}` : grp.name} (
                  {grp.studentIds.length})
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setSelectedGroupFilter(UNASSIGNED_FILTER)}
              className={`px-3 min-h-[34px] text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                selectedGroupFilter === UNASSIGNED_FILTER
                  ? 'bg-amber-700 text-white border-amber-700'
                  : unassignedInScopeCount > 0
                    ? 'bg-amber-50/70 text-amber-900 border-amber-300 hover:bg-amber-100/70'
                    : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Chưa phân nhóm ({unassignedInScopeCount})
            </button>
          </div>
        </div>
      </section>

      {/* MIDDLE SECTION: REVIEW GROUPS & TUTOR-REVIEW ASSIGNMENT TABLE */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-blue-900 shrink-0" />
              <span>
                Bảng Nhóm trả bài &amp; Giáo viên phụ trách “Kiểm và trả bài”
                {selectedClass !== 'ALL' ? ` — Lớp ${selectedClass}` : ''}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {scopedGroups.length} nhóm trả bài · Đã phân nhóm {assignedInScopeCount}/
              {classScopedStudents.length} HS
              {unassignedInScopeCount > 0 ? ` · Còn ${unassignedInScopeCount} HS chưa phân nhóm` : ''}
              {' · '}Mọi thay đổi tự động đồng bộ 2 chiều với ca Trả bài trên Thời khóa biểu.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => openCreateGroupModal()}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm nhóm</span>
                </button>
                <button
                  type="button"
                  onClick={openAutoSplitModal}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] text-xs font-semibold text-blue-950 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Shuffle className="w-3.5 h-3.5 text-blue-900" />
                  <span>Chia nhanh đều HS</span>
                </button>
              </>
            )}
            <button
              type="button"
              disabled={scopedGroups.length === 0}
              onClick={() =>
                handlePrintGroups(
                  scopedGroups,
                  selectedClass !== 'ALL'
                    ? selectedClass
                    : selectedGrade !== 'ALL'
                      ? `Khối ${selectedGrade}`
                      : 'Toàn Trung Tâm',
                )
              }
              className="inline-flex items-center gap-1.5 px-3 min-h-[36px] text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45"
            >
              <Printer className="w-3.5 h-3.5 text-slate-700" />
              <span>In DS nhóm (Logo NT)</span>
            </button>
          </div>
        </div>

        {scopedGroups.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              {selectedClass !== 'ALL'
                ? `Lớp ${selectedClass} chưa có nhóm trả bài nào.`
                : 'Chưa có nhóm trả bài nào trong phạm vi lọc hiện tại.'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Tạo từng nhóm thủ công hoặc dùng chức năng Chia nhanh đều học sinh để tự động phân bổ giáo viên Kiểm &amp; trả bài và đồng bộ sang Thời khóa biểu.
            </p>
            {canManage && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openCreateGroupModal()}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tạo Nhóm 1</span>
                </button>
                <button
                  type="button"
                  onClick={openAutoSplitModal}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold text-blue-950 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Chia nhanh đều HS</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <th className="py-2.5 px-4 whitespace-nowrap">Nhóm trả bài</th>
                  {selectedClass === 'ALL' && (
                    <th className="py-2.5 px-3 whitespace-nowrap">Lớp TT</th>
                  )}
                  <th className="py-2.5 px-3 min-w-[230px]">
                    GV phụ trách “Kiểm và trả bài”
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Sĩ số</th>
                  <th className="py-2.5 px-3 min-w-[210px]">
                    Phòng &amp; Ca Trả bài TKB liên kết
                  </th>
                  <th className="py-2.5 px-3 min-w-[140px]">Ghi chú</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {scopedGroups.map((grp) => {
                  const isFocused = selectedGroupFilter === grp.id;
                  const linkedSlots = getReviewGroupLinkedSlots(grp, workspace.timetable);
                  const isSaving = savingGroupId === grp.id;

                  return (
                    <tr
                      key={grp.id}
                      className={`transition-colors ${
                        isFocused ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedGroupFilter(isFocused ? 'ALL' : grp.id)
                          }
                          className="text-left group cursor-pointer"
                          title="Bấm để lọc danh sách học sinh của nhóm này bên dưới"
                        >
                          <span
                            className={`font-bold ${
                              isFocused
                                ? 'text-blue-900 underline underline-offset-2'
                                : 'text-slate-950 group-hover:text-blue-900'
                            }`}
                          >
                            {grp.name}
                          </span>
                          <span className="block text-[11px] text-slate-500">
                            {isFocused ? 'Đang lọc danh sách HS bên dưới' : 'Bấm để xem HS nhóm'}
                          </span>
                        </button>
                      </td>

                      {selectedClass === 'ALL' && (
                        <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedClass(grp.centerClass);
                              setSelectedGroupFilter(grp.id);
                            }}
                            className="hover:text-blue-900 hover:underline cursor-pointer"
                          >
                            {grp.centerClass}
                          </button>
                        </td>
                      )}

                      <td className="py-2.5 px-3">
                        {canManage ? (
                          <div className="flex items-center gap-2">
                            <select
                              value={grp.tutorTeacherId || ''}
                              disabled={isSaving}
                              onChange={(e) =>
                                void handleInlineTeacherChange(grp, e.target.value)
                              }
                              aria-label={`Chọn GV Kiểm và trả bài cho ${grp.centerClass} ${grp.name}`}
                              className="w-full max-w-[240px] min-h-[34px] px-2.5 py-1 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-800 disabled:opacity-60"
                            >
                              <option value="">-- Chưa phân công GV --</option>
                              {tutorReviewTeachers.length > 0 && (
                                <optgroup label="Giáo viên Kiểm & Trả bài">
                                  {tutorReviewTeachers.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.name} ({t.subjects?.join(', ') || (t.teacherGroup === 'TUTOR_REVIEW' ? 'Kiểm & trả bài' : 'Giáo viên')})
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              {subjectTeachers.length > 0 && (
                                <optgroup label="Giáo viên Bộ môn">
                                  {subjectTeachers.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.name} ({t.subjects?.join(', ') || (t.teacherGroup === 'TUTOR_REVIEW' ? 'Kiểm & trả bài' : 'Giáo viên')})
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                            </select>
                            {isSaving && (
                              <Loader2 className="w-3.5 h-3.5 text-blue-800 animate-spin shrink-0" />
                            )}
                          </div>
                        ) : (
                          <span className="font-semibold text-slate-900">
                            {grp.tutorTeacherName || 'Chưa phân công'}
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums">
                        <span className="font-bold text-slate-950">{grp.studentIds.length}</span>
                        <span className="text-slate-500"> HS</span>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="space-y-0.5">
                          {grp.room && (
                            <p className="text-xs font-medium text-slate-800">
                              Phòng: {grp.room}
                            </p>
                          )}
                          {linkedSlots.length > 0 ? (
                            <div className="space-y-0.5">
                              {linkedSlots.slice(0, 2).map((sl) => (
                                <p
                                  key={sl.id}
                                  className="text-[11px] text-slate-600 tabular-nums"
                                >
                                  {sl.day} · {sl.timeRange} · P.{sl.room}
                                </p>
                              ))}
                              {linkedSlots.length > 2 && (
                                <p className="text-[11px] text-slate-500">
                                  +{linkedSlots.length - 2} ca Trả bài khác
                                </p>
                              )}
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-400">
                              Chưa có ca Trả bài trên TKB
                            </p>
                          )}
                          {onCrossNavigate && (
                            <button
                              type="button"
                              onClick={() =>
                                onCrossNavigate({
                                  tab: 'timetable',
                                  timetableSubTab: 'REVIEW_GRID',
                                  classFilter: grp.centerClass,
                                })
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 hover:text-blue-950 hover:underline cursor-pointer pt-0.5"
                            >
                              <Calendar className="w-3 h-3" />
                              <span>Mở Lịch Trả bài</span>
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-slate-600 max-w-[180px] truncate" title={grp.note || ''}>
                        {grp.note || <span className="text-slate-400">—</span>}
                      </td>

                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              handlePrintGroups([grp], `${grp.centerClass} - ${grp.name}`)
                            }
                            className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-blue-50 rounded-md cursor-pointer"
                            title="In danh sách nhóm này (Logo NT)"
                            aria-label={`In danh sách ${grp.name}`}
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditGroupModal(grp)}
                                className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-blue-50 rounded-md cursor-pointer"
                                title="Sửa thông tin nhóm"
                                aria-label={`Sửa ${grp.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeletingGroup(grp);
                                  setDeleteWithSlots(false);
                                }}
                                className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
                                title="Xóa nhóm trả bài"
                                aria-label={`Xóa ${grp.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* BOTTOM SECTION: FILTERED STUDENTS LIST + INLINE & BATCH GROUP TRANSFER */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-700 shrink-0" />
              <span className="tabular-nums">
                Danh sách Học sinh theo Bộ lọc ({filteredStudents.length} HS)
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {canManage
                ? 'Đổi nhóm trực tiếp ở từng dòng hoặc đánh dấu nhiều học sinh để chuyển nhóm hàng loạt.'
                : 'Bấm vào tên học sinh để xem hồ sơ chi tiết, điểm số và lịch học.'}
            </p>
          </div>

          {/* Batch Action Bar */}
          {canManage && selectedStudentIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-lg">
              <span className="text-xs font-bold text-blue-950 whitespace-nowrap tabular-nums">
                Đã chọn {selectedStudentIds.length} HS
              </span>
              {batchClassContext ? (
                <>
                  <select
                    value={batchTargetGroupId}
                    onChange={(e) => setBatchTargetGroupId(e.target.value)}
                    aria-label="Chọn nhóm trả bài đích để chuyển hàng loạt"
                    className="min-h-[32px] px-2.5 text-xs font-medium bg-white border border-blue-300 rounded-md text-slate-900 focus:outline-none focus:border-blue-800"
                  >
                    <option value="">-- Chọn nhóm đích ({batchClassContext}) --</option>
                    {batchAvailableGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.tutorTeacherName || 'Chưa gán GV'} · {g.studentIds.length} HS)
                      </option>
                    ))}
                    <option value={UNASSIGNED_FILTER}>Bỏ khỏi nhóm (Chưa phân nhóm)</option>
                  </select>
                  <button
                    type="button"
                    disabled={batchSaving || !batchTargetGroupId}
                    onClick={() => void handleBatchAssign()}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[32px] text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-md cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    {batchSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                    )}
                    <span>Chuyển nhóm</span>
                  </button>
                </>
              ) : (
                <span className="text-[11px] text-amber-900">
                  Vui lòng chọn các HS trong cùng 1 lớp trung tâm để chuyển nhóm hàng loạt.
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedStudentIds([]);
                  setBatchTargetGroupId('');
                }}
                className="text-xs font-medium text-slate-600 hover:text-slate-950 px-1.5 cursor-pointer"
              >
                Bỏ chọn
              </button>
            </div>
          )}
        </div>

        {filteredStudents.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500">
            Không có học sinh nào khớp bộ lọc hiện tại.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  {canManage && (
                    <th className="py-2.5 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAllFiltered}
                        aria-label="Chọn tất cả học sinh đang lọc"
                        className="w-4 h-4 rounded border-slate-300 text-blue-900 cursor-pointer"
                      />
                    </th>
                  )}
                  <th className="py-2.5 px-3 whitespace-nowrap">Học sinh</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Lớp trường / Trường</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Lớp trung tâm</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">SĐT Phụ huynh</th>
                  <th className="py-2.5 px-4 min-w-[220px]">Nhóm trả bài &amp; GV phụ trách</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredStudents.map((st) => {
                  const clsName = selectedClass !== 'ALL' ? selectedClass : st.centerClass;
                  const classGroups = groupsByClassKey.get(normalizeClassKey(clsName)) || [];
                  const currentGroup = getStudentGroupInContext(st);
                  const checked = selectedStudentIds.includes(st.id);
                  const isRowSaving = savingStudentId === st.id;

                  return (
                    <tr
                      key={st.id}
                      className={`transition-colors ${
                        checked ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {canManage && (
                        <td className="py-2.5 pl-4 pr-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleStudentSelect(st.id)}
                            aria-label={`Chọn ${st.fullName}`}
                            className="w-4 h-4 rounded border-slate-300 text-blue-900 cursor-pointer"
                          />
                        </td>
                      )}

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <StudentAvatarThumb student={st} size="sm" />
                          <div>
                            <button
                              type="button"
                              onClick={() => onOpenDrawer?.({ type: 'STUDENT', id: st.id })}
                              className="font-semibold text-slate-950 hover:text-blue-900 hover:underline text-left cursor-pointer"
                            >
                              {st.fullName}
                            </button>
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {st.code}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <p className="font-medium text-slate-800">{st.schoolClass || '—'}</p>
                        <p className="text-[11px] text-slate-500 truncate max-w-[180px]">
                          {st.school || '—'}
                        </p>
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800">
                        {clsName || '—'}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-slate-700">
                        {st.parentPhone || '—'}
                      </td>

                      <td className="py-2.5 px-4">
                        {canManage ? (
                          <div className="flex items-center gap-2">
                            <select
                              value={currentGroup?.id || ''}
                              disabled={isRowSaving || classGroups.length === 0}
                              onChange={(e) =>
                                void handleSingleStudentGroupChange(st, e.target.value)
                              }
                              aria-label={`Chọn nhóm trả bài cho ${st.fullName}`}
                              className={`w-full max-w-[240px] min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-lg border focus:outline-none focus:border-blue-800 disabled:opacity-60 ${
                                currentGroup
                                  ? 'bg-white border-slate-300 text-slate-900'
                                  : 'bg-amber-50/50 border-amber-300 text-amber-950'
                              }`}
                            >
                              <option value="">
                                {classGroups.length === 0
                                  ? 'Lớp chưa có nhóm trả bài'
                                  : 'Chưa phân nhóm'}
                              </option>
                              {classGroups.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.name} · {g.tutorTeacherName || 'Chưa gán GV'}
                                </option>
                              ))}
                            </select>
                            {isRowSaving && (
                              <Loader2 className="w-3.5 h-3.5 text-blue-800 animate-spin shrink-0" />
                            )}
                          </div>
                        ) : currentGroup ? (
                          <div>
                            <span className="font-semibold text-slate-900">
                              {currentGroup.name}
                            </span>
                            <span className="block text-[11px] text-slate-500">
                              GV: {currentGroup.tutorTeacherName || 'Chưa phân công'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-amber-800 font-medium">Chưa phân nhóm</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* MODAL 1: CREATE / EDIT REVIEW GROUP */}
      {groupModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-950">
                {editingGroup
                  ? `Cập nhật Nhóm trả bài — ${editingGroup.centerClass}`
                  : 'Thêm Nhóm trả bài mới'}
              </h3>
              <button
                type="button"
                onClick={() => setGroupModalOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Đóng hộp thoại"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveGroupModal(e)} className="p-5 space-y-4">
              <div className="grid sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Lớp tại trung tâm *</span>
                  <select
                    required
                    disabled={Boolean(editingGroup)}
                    value={groupForm.centerClass}
                    onChange={(e) => {
                      const nextCls = e.target.value;
                      const ccObj = centerClasses.find(
                        (c) => normalizeClassKey(c.name) === normalizeClassKey(nextCls),
                      );
                      const existing = groupsByClassKey.get(normalizeClassKey(nextCls)) || [];
                      setGroupForm((prev) => ({
                        ...prev,
                        centerClass: nextCls,
                        name: editingGroup ? prev.name : `Nhóm ${existing.length + 1}`,
                        room: prev.room || ccObj?.defaultRoom || '',
                      }));
                    }}
                    className="w-full min-h-[38px] px-3 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 disabled:bg-slate-100"
                  >
                    <option value="">-- Chọn lớp trung tâm --</option>
                    {centerClasses.map((cc) => (
                      <option key={cc.id} value={cc.name}>
                        {cc.name} (Khối {cc.grade})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Tên nhóm trả bài *</span>
                  <input
                    type="text"
                    required
                    value={groupForm.name}
                    onChange={(e) => setGroupForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="VD: Nhóm 1, Nhóm 2..."
                    className="w-full min-h-[38px] px-3 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">
                    GV phụ trách Kiểm &amp; trả bài
                  </span>
                  <select
                    value={groupForm.tutorTeacherId}
                    onChange={(e) =>
                      setGroupForm((p) => ({ ...p, tutorTeacherId: e.target.value }))
                    }
                    className="w-full min-h-[38px] px-3 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
                  >
                    <option value="">-- Chưa phân công --</option>
                    {tutorReviewTeachers.length > 0 && (
                      <optgroup label="Giáo viên Kiểm & Trả bài">
                        {tutorReviewTeachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.subjects?.join(', ') || (t.teacherGroup === 'TUTOR_REVIEW' ? 'Kiểm & trả bài' : 'Giáo viên')})
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {subjectTeachers.length > 0 && (
                      <optgroup label="Giáo viên Bộ môn">
                        {subjectTeachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.subjects?.join(', ') || (t.teacherGroup === 'TUTOR_REVIEW' ? 'Kiểm & trả bài' : 'Giáo viên')})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Phòng học (tuỳ chọn)</span>
                  <input
                    type="text"
                    value={groupForm.room}
                    onChange={(e) => setGroupForm((p) => ({ ...p, room: e.target.value }))}
                    placeholder="VD: Phòng 102"
                    className="w-full min-h-[38px] px-3 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Ghi chú chuyên môn</span>
                <input
                  type="text"
                  value={groupForm.note}
                  onChange={(e) => setGroupForm((p) => ({ ...p, note: e.target.value }))}
                  placeholder="VD: Kèm sát Toán hình + kiểm tra bài cũ trước buổi chính"
                  className="w-full min-h-[38px] px-3 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
                />
              </label>

              <label className="flex items-start gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={groupForm.syncTimetable}
                  onChange={(e) =>
                    setGroupForm((p) => ({ ...p, syncTimetable: e.target.checked }))
                  }
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-900"
                />
                <span className="text-xs text-slate-700">
                  <strong>Đồng bộ 2 chiều sang Thời khóa biểu</strong>: tự động cập nhật Giáo viên, phòng và danh sách học sinh trên các ca Trả bài trùng nhóm (có kiểm tra tránh trùng lịch GV).
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  className="px-4 min-h-[38px] text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingGroup}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[38px] text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {submittingGroup && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingGroup ? 'Lưu thay đổi' : 'Tạo nhóm trả bài'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: AUTO-SPLIT BALANCED DISTRIBUTOR */}
      {autoSplitOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                <Shuffle className="w-4 h-4 text-blue-900" />
                <span>Chia nhanh đều học sinh vào các Nhóm trả bài</span>
              </h3>
              <button
                type="button"
                onClick={() => setAutoSplitOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Đóng hộp thoại chia nhanh"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleConfirmAutoSplit(e)} className="p-5 space-y-4">
              <div className="grid sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Chọn lớp trung tâm *</span>
                  <select
                    required
                    value={autoSplitClass}
                    onChange={(e) => setAutoSplitClass(e.target.value)}
                    className="w-full min-h-[38px] px-3 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
                  >
                    <option value="">-- Chọn lớp --</option>
                    {centerClasses.map((cc) => (
                      <option key={cc.id} value={cc.name}>
                        {cc.name} (Khối {cc.grade})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">
                    Số nhóm trả bài (2–6 nhóm)
                  </span>
                  <select
                    value={autoSplitCount}
                    onChange={(e) => setAutoSplitCount(Number(e.target.value))}
                    className="w-full min-h-[38px] px-3 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 tabular-nums"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} nhóm trả bài
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-700 block">Chế độ phân bổ</span>
                <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
                  <input
                    type="radio"
                    name="autoSplitMode"
                    checked={autoSplitMode === 'ONLY_UNASSIGNED'}
                    onChange={() => setAutoSplitMode('ONLY_UNASSIGNED')}
                    className="mt-0.5 text-blue-900"
                  />
                  <span className="text-xs text-slate-700">
                    <strong className="text-slate-950">Giữ nguyên nhóm cũ, chỉ chia HS chưa phân nhóm</strong>
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      Phù hợp khi lớp vừa có thêm học sinh mới và muốn giữ nguyên giáo viên kèm cũ.
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
                  <input
                    type="radio"
                    name="autoSplitMode"
                    checked={autoSplitMode === 'REBALANCE_ALL'}
                    onChange={() => setAutoSplitMode('REBALANCE_ALL')}
                    className="mt-0.5 text-blue-900"
                  />
                  <span className="text-xs text-slate-700">
                    <strong className="text-slate-950">Chia đều lại toàn bộ sĩ số lớp</strong>
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      Cân bằng lại toàn bộ học sinh theo thứ tự ABC để các nhóm chênh nhau tối đa 1 HS.
                    </span>
                  </span>
                </label>
              </div>

              {autoSplitClass && (
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-xs text-blue-950 tabular-nums space-y-0.5">
                  <p className="font-semibold">
                    Dự kiến cho lớp {autoSplitClass}: {autoSplitPreview.total} HS tổng ·{' '}
                    {autoSplitPreview.unassigned} HS chưa phân nhóm
                  </p>
                  <p className="text-[11px] text-blue-900">
                    Sau khi chia thành {autoSplitCount} nhóm: trung bình ~{autoSplitPreview.perGroup}{' '}
                    HS/nhóm (tự động ưu tiên đề xuất Giáo viên Kiểm &amp; trả bài cho nhóm mới).
                  </p>
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSplitSync}
                  onChange={(e) => setAutoSplitSync(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-900"
                />
                <span>Đồng bộ danh sách học sinh sang các ca Trả bài trên Thời khóa biểu</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAutoSplitOpen(false)}
                  className="px-4 min-h-[38px] text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={autoSplitting || !autoSplitClass}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[38px] text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {autoSplitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Thực hiện chia nhóm</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: DELETE REVIEW GROUP CONFIRMATION */}
      {deletingGroup && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-950">Xác nhận xóa Nhóm trả bài</h3>
              <button
                type="button"
                onClick={() => setDeletingGroup(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Đóng hộp thoại xóa"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-slate-700">
              <p>
                Bạn sắp xóa nhóm{' '}
                <strong className="text-slate-950">
                  {deletingGroup.centerClass} · {deletingGroup.name}
                </strong>{' '}
                (hiện có <strong className="tabular-nums">{deletingGroup.studentIds.length} HS</strong>).
                Học sinh trong nhóm sẽ <strong>không bị xóa</strong> khỏi lớp mà chuyển về trạng thái{' '}
                <em>Chưa phân nhóm</em>.
              </p>

              {(() => {
                const linkedCount = getReviewGroupLinkedSlots(
                  deletingGroup,
                  workspace.timetable,
                ).length;
                if (linkedCount === 0) return null;
                return (
                  <label className="flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-200 rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deleteWithSlots}
                      onChange={(e) => setDeleteWithSlots(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-amber-400 text-rose-700"
                    />
                    <span className="text-amber-950">
                      Đồng thời gỡ bỏ <strong>{linkedCount} ca Trả bài</strong> liên kết với nhóm này trên Thời khóa biểu.
                    </span>
                  </label>
                );
              })()}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDeletingGroup(null)}
                  className="px-4 min-h-[36px] text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={deletingBusy}
                  onClick={() => void handleConfirmDeleteGroup()}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[36px] text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {deletingBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Xóa nhóm</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: BRANDED A4 PRINT PREVIEW (LOGO NT + WATERMARK) */}
      <BrandedPrintModal
        open={Boolean(printPreview)}
        title={printPreview?.title || ''}
        subtitle={printPreview?.subtitle}
        fileName={printPreview?.fileName}
        htmlContent={printPreview?.html}
        onClose={() => setPrintPreview(null)}
      />
    </div>
  );
};
