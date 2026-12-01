import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  Layers,
  Lock,
  Plus,
  Users,
  X,
} from 'lucide-react';
import type {
  CampusCode,
  DayOfWeek,
  Room,
  SessionPeriod,
  ShiftCode,
  Teacher,
  TimetableSlot,
} from '../types';
import { apiRequest, type WorkspacePayload } from '../lib/api';
import {
  DAYS,
  SHIFT_ROWS,
  TUTOR_GROUP_MAX_SIZE,
  TUTOR_GROUP_MIN_SIZE,
  classesShareStudents,
  dayLabel,
  evaluateMoveOrSwap,
  findTeacherLeave,
  formatCampusLabel,
  getCampusCatalog,
  isMainTimetableSlot,
  isReviewTimetableSlot,
  makeShiftKey,
  partitionClassStudentsIntoGroups,
  planParallelTutorGroups,
  rankTeachersForSlot,
  recommendTutorGroupCount,
  resolveCampusFromRoom,
  shiftLabel,
  studentBelongsToClass,
  type ConstraintContext,
  type MoveOrSwapEvaluation,
} from '../lib/timetableEngine';
import { isTimetableSlotPublished, sanitizeLevelVisibility } from '../lib/gradeLevelConfig';
import { TUTOR_ACTIVITY_PRESETS } from '../lib/subjectCatalog';

interface EditableReviewGroupRow {
  groupLabel: string;
  teacherId: string;
  roomId: string;
  room: string;
  studentIds: string[];
  studentNames: string[];
  estimatedSize: number;
  warnings: string[];
}

export interface ReviewTimetableBoardProps {
  workspace: WorkspacePayload;
  engineCtx: ConstraintContext;
  classOptions: string[];
  classFilter: string;
  setClassFilter: (val: string) => void;
  campusFilter: 'ALL' | CampusCode;
  setCampusFilter: (val: 'ALL' | CampusCode) => void;
  teacherFilter: string;
  setTeacherFilter: (val: string) => void;
  showHiddenLevels: boolean;
  setShowHiddenLevels: (updater: boolean | ((v: boolean) => boolean)) => void;
  canEdit: boolean;
  draggedSlotId: string | null;
  setDraggedSlotId: (id: string | null) => void;
  hoverCellKey: string | null;
  setHoverCellKey: (key: string | null) => void;
  hoverTargetSlotId: string | null;
  setHoverTargetSlotId: (id: string | null) => void;
  onDropOnCell: (day: DayOfWeek, period: SessionPeriod, shift: ShiftCode) => void;
  onDropOnBlock: (e: React.DragEvent, targetSlot: TimetableSlot) => void;
  onEditSlot: (slot: TimetableSlot) => void;
  onCreateSingleReviewSlot: (preset: {
    day?: DayOfWeek;
    period?: SessionPeriod;
    shift?: ShiftCode;
    centerClass?: string;
    groupLabel?: string;
    slotType?: TimetableSlot['slotType'];
    subject?: string;
    teacherId?: string;
  }) => void;
  onReviewLeave: (leaveId: string, decision: 'APPROVED' | 'REJECTED') => void;
  onOpenSubstitute: (slot: TimetableSlot) => void;
  onSwitchToMainGrid: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  openSplitModalSignal?: number;
}

export const ReviewTimetableBoard: React.FC<ReviewTimetableBoardProps> = ({
  workspace,
  engineCtx,
  classOptions,
  classFilter,
  setClassFilter,
  campusFilter,
  setCampusFilter,
  teacherFilter,
  setTeacherFilter,
  showHiddenLevels,
  setShowHiddenLevels,
  canEdit,
  draggedSlotId,
  setDraggedSlotId,
  hoverCellKey,
  setHoverCellKey,
  hoverTargetSlotId,
  setHoverTargetSlotId,
  onDropOnCell,
  onDropOnBlock,
  onEditSlot,
  onCreateSingleReviewSlot,
  onReviewLeave,
  onOpenSubstitute,
  onSwitchToMainGrid,
  onRefresh,
  onNotify,
  onError,
  openSplitModalSignal,
}) => {
  const teacherMap = useMemo(() => {
    const m = new Map<string, Teacher>();
    workspace.teachers.forEach((t) => m.set(t.id, t));
    return m;
  }, [workspace.teachers]);

  const studentMap = useMemo(() => {
    const m = new Map<string, string>();
    workspace.students.forEach((s) => m.set(s.id, s.fullName));
    return m;
  }, [workspace.students]);

  const campusCatalog = useMemo(
    () => getCampusCatalog(workspace.campuses, true),
    [workspace.campuses],
  );

  const levelVis = useMemo(
    () => sanitizeLevelVisibility(workspace.levelVisibility),
    [workspace.levelVisibility],
  );
  const enforceCmsLevelFilter = levelVis.applyInCmsViews !== false && !showHiddenLevels;

  const allReviewSlots = useMemo(
    () => workspace.timetable.filter((s) => s.status !== 'OFF' && isReviewTimetableSlot(s)),
    [workspace.timetable],
  );

  const allMainSlots = useMemo(
    () => workspace.timetable.filter((s) => s.status !== 'OFF' && isMainTimetableSlot(s)),
    [workspace.timetable],
  );

  const hiddenReviewSlotsCount = useMemo(
    () => allReviewSlots.filter((s) => !isTimetableSlotPublished(s, levelVis)).length,
    [allReviewSlots, levelVis],
  );

  const filteredReviewSlots = useMemo(() => {
    return workspace.timetable.filter((slot) => {
      if (!isReviewTimetableSlot(slot)) return false;
      if (enforceCmsLevelFilter && !isTimetableSlotPublished(slot, levelVis)) return false;
      if (classFilter !== 'Tất cả lớp' && slot.centerClass !== classFilter) return false;
      if (teacherFilter !== 'ALL' && slot.teacherId !== teacherFilter) return false;
      if (campusFilter !== 'ALL') {
        const rm = workspace.rooms.find((r) => r.id === slot.roomId || r.name === slot.room);
        const slotCampus = slot.campus || resolveCampusFromRoom(rm, slot.room);
        if (slotCampus !== campusFilter) return false;
      }
      return true;
    });
  }, [
    workspace.timetable,
    workspace.rooms,
    enforceCmsLevelFilter,
    levelVis,
    classFilter,
    teacherFilter,
    campusFilter,
  ]);

  const tutorTeachers = useMemo(
    () => workspace.teachers.filter((t) => t.teacherGroup === 'TUTOR_REVIEW'),
    [workspace.teachers],
  );

  const reviewStats = useMemo(() => {
    const distinctClasses = new Set(allReviewSlots.map((s) => s.centerClass));
    const distinctTeachers = new Set(allReviewSlots.map((s) => s.teacherId));
    return {
      totalGroups: allReviewSlots.length,
      classesCovered: distinctClasses.size,
      activeReviewTeachers: distinctTeachers.size,
      totalReviewTeachersPool: tutorTeachers.filter((t) => t.status === 'ACTIVE').length,
    };
  }, [allReviewSlots, tutorTeachers]);

  const draggedSlot = useMemo(
    () => (draggedSlotId ? workspace.timetable.find((s) => s.id === draggedSlotId) || null : null),
    [draggedSlotId, workspace.timetable],
  );

  // ============================================================
  // BUILT-IN SPLIT-GROUP MODAL STATE (6-7 HS/NHÓM · MẶC ĐỊNH 3 NHÓM)
  // ============================================================
  const concreteClassOptions = useMemo(() => classOptions.filter((c) => c !== 'Tất cả lớp'), [classOptions]);
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [splitDay, setSplitDay] = useState<DayOfWeek>('T2');
  const [splitPeriod, setSplitPeriod] = useState<SessionPeriod>('CHIEU');
  const [splitShift, setSplitShift] = useState<ShiftCode>('CA_1');
  const [splitClass, setSplitClass] = useState<string>(concreteClassOptions[0] || 'Lớp 7A1');
  const [splitSlotType, setSplitSlotType] = useState<'TRA_BAI' | 'PHU_DAO'>('TRA_BAI');
  const [splitSubject, setSplitSubject] = useState<string>('Trả bài & Kiểm tra soạn bài');
  const [splitCampus, setSplitCampus] = useState<CampusCode | 'ANY'>('ANY');
  const [splitGroupCount, setSplitGroupCount] = useState<number>(3);
  const [editableRows, setEditableRows] = useState<EditableReviewGroupRow[]>([]);
  const [expandedRosterIdx, setExpandedRosterIdx] = useState<number | null>(null);
  const [savingSplit, setSavingSplit] = useState(false);
  const [splitError, setSplitError] = useState('');

  // Open split modal when triggered externally from header button
  useEffect(() => {
    if (openSplitModalSignal && openSplitModalSignal > 0) {
      openSplitModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSplitModalSignal]);

  function openSplitModal(preset?: { day?: DayOfWeek; period?: SessionPeriod; shift?: ShiftCode; centerClass?: string }) {
    const targetClass =
      preset?.centerClass ||
      (classFilter !== 'Tất cả lớp' ? classFilter : concreteClassOptions[0] || 'Lớp 7A1');
    const activeStudentsCount = workspace.students.filter(
      (s) => s.status !== 'PAUSED' && studentBelongsToClass(s, targetClass),
    ).length;
    setSplitDay(preset?.day || 'T2');
    setSplitPeriod(preset?.period || 'CHIEU');
    setSplitShift(preset?.shift || 'CA_1');
    setSplitClass(targetClass);
    setSplitGroupCount(recommendTutorGroupCount(activeStudentsCount));
    setSplitSlotType('TRA_BAI');
    setSplitSubject('Trả bài & Kiểm tra soạn bài');
    setSplitCampus(campusFilter === 'ALL' ? 'ANY' : campusFilter);
    setSplitError('');
    setExpandedRosterIdx(null);
    setSplitModalOpen(true);
  }

  const classActiveStudents = useMemo(
    () =>
      workspace.students
        .filter((s) => s.status !== 'PAUSED' && studentBelongsToClass(s, splitClass))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi')),
    [workspace.students, splitClass],
  );

  // Check if splitClass is blocked by a MAIN Subject slot in the chosen shift
  const mainClashForSplit = useMemo(() => {
    if (!splitModalOpen) return null;
    return (
      allMainSlots.find((s) => {
        if (s.day !== splitDay || s.period !== splitPeriod || s.shift !== splitShift) return false;
        if (s.centerClass.trim().toLowerCase() === splitClass.trim().toLowerCase()) return true;
        return classesShareStudents(splitClass, s.centerClass, workspace.students).length > 0;
      }) || null
    );
  }, [splitModalOpen, allMainSlots, splitDay, splitPeriod, splitShift, splitClass, workspace.students]);

  // Auto-plan parallel groups whenever modal parameters change
  const autoSplitPlan = useMemo(() => {
    if (!splitModalOpen) return { planned: [], shortageNote: undefined, blockedByMainSlot: undefined };
    return planParallelTutorGroups(
      {
        day: splitDay,
        period: splitPeriod,
        shift: splitShift,
        centerClass: splitClass,
        subject: splitSubject,
        slotType: splitSlotType,
        groupCount: splitGroupCount,
        preferredCampus: splitCampus,
      },
      engineCtx,
    );
  }, [
    splitModalOpen,
    splitDay,
    splitPeriod,
    splitShift,
    splitClass,
    splitSubject,
    splitSlotType,
    splitGroupCount,
    splitCampus,
    engineCtx,
  ]);

  // Suggest free shifts for splitClass when currently blocked by TKB Chính
  const suggestedFreeShiftsForClass = useMemo(() => {
    if (!splitModalOpen || !mainClashForSplit) return [];
    const results: { day: DayOfWeek; period: SessionPeriod; shift: ShiftCode; freeTutorCount: number }[] = [];
    for (const day of DAYS) {
      for (const row of SHIFT_ROWS) {
        const hasMain = allMainSlots.some(
          (s) =>
            s.day === day.code &&
            s.period === row.period &&
            s.shift === row.shift &&
            (s.centerClass.trim().toLowerCase() === splitClass.trim().toLowerCase() ||
              classesShareStudents(splitClass, s.centerClass, workspace.students).length > 0),
        );
        if (hasMain) continue;
        const plan = planParallelTutorGroups(
          {
            day: day.code,
            period: row.period,
            shift: row.shift,
            centerClass: splitClass,
            groupCount: splitGroupCount,
            preferredCampus: splitCampus,
          },
          engineCtx,
        );
        if (plan.planned.length > 0) {
          results.push({
            day: day.code,
            period: row.period,
            shift: row.shift,
            freeTutorCount: plan.planned.length,
          });
        }
        if (results.length >= 6) return results;
      }
    }
    return results;
  }, [splitModalOpen, mainClashForSplit, allMainSlots, splitClass, workspace.students, splitGroupCount, splitCampus, engineCtx]);

  // Sync editableRows when autoSplitPlan recomputes
  useEffect(() => {
    if (!splitModalOpen) return;
    if (autoSplitPlan.blockedByMainSlot) {
      setEditableRows([]);
      return;
    }
    const partitions = partitionClassStudentsIntoGroups(
      workspace.students,
      splitClass,
      splitGroupCount,
    );
    const nextRows: EditableReviewGroupRow[] = autoSplitPlan.planned.map((p, idx) => ({
      groupLabel: p.groupLabel,
      teacherId: p.teacher.id,
      roomId: p.room.id,
      room: p.room.name,
      studentIds: p.studentIds,
      studentNames: p.studentNames,
      estimatedSize: p.estimatedSize || partitions[idx]?.estimatedSize || 7,
      warnings: p.warnings,
    }));
    setEditableRows(nextRows);
  }, [splitModalOpen, autoSplitPlan, workspace.students, splitClass, splitGroupCount]);

  // Available teachers & rooms for manual override dropdowns inside split modal
  const rankedModalTeachers = useMemo(() => {
    if (!splitModalOpen) return [];
    return rankTeachersForSlot(
      {
        day: splitDay,
        period: splitPeriod,
        shift: splitShift,
        centerClass: splitClass,
        subject: splitSubject,
        slotType: splitSlotType,
        campus: splitCampus === 'ANY' ? undefined : splitCampus,
      },
      engineCtx,
    );
  }, [splitModalOpen, splitDay, splitPeriod, splitShift, splitClass, splitSubject, splitSlotType, splitCampus, engineCtx]);

  const busyRoomNamesInSplitShift = useMemo(() => {
    if (!splitModalOpen) return new Set<string>();
    return new Set(
      workspace.timetable
        .filter(
          (s) =>
            s.status !== 'OFF' &&
            s.day === splitDay &&
            s.period === splitPeriod &&
            s.shift === splitShift,
        )
        .map((s) => s.room.trim().toLowerCase()),
    );
  }, [splitModalOpen, workspace.timetable, splitDay, splitPeriod, splitShift]);

  const availableRoomsInSplitShift = useMemo(
    () =>
      workspace.rooms.filter(
        (r) => r.active && !busyRoomNamesInSplitShift.has(r.name.trim().toLowerCase()),
      ),
    [workspace.rooms, busyRoomNamesInSplitShift],
  );

  // Live duplicate-teacher / duplicate-room validation across editable rows
  const splitValidationIssues = useMemo(() => {
    const issues: string[] = [];
    const seenTeachers = new Set<string>();
    const seenRooms = new Set<string>();
    for (const row of editableRows) {
      if (!row.teacherId) {
        issues.push(`${row.groupLabel} chưa chọn Giáo viên Trả kiểm bài.`);
      } else if (seenTeachers.has(row.teacherId)) {
        const t = teacherMap.get(row.teacherId);
        issues.push(
          `Trùng giáo viên giữa các nhóm: ${t?.shortName || row.teacherId} đang được chọn cho nhiều nhóm trong cùng ca (mỗi nhóm phải do 1 GV Trả kiểm bài khác nhau phụ trách).`,
        );
      } else {
        seenTeachers.add(row.teacherId);
      }
      const rKey = row.room.trim().toLowerCase();
      if (!rKey) {
        issues.push(`${row.groupLabel} chưa chọn phòng học.`);
      } else if (seenRooms.has(rKey)) {
        issues.push(`Trùng phòng học ${row.room} giữa các nhóm trong cùng ca.`);
      } else {
        seenRooms.add(rKey);
      }
    }
    return issues;
  }, [editableRows, teacherMap]);

  async function handleCommitSplitGroups(e: React.FormEvent) {
    e.preventDefault();
    if (mainClashForSplit || editableRows.length === 0 || splitValidationIssues.length > 0) return;
    setSavingSplit(true);
    setSplitError('');
    try {
      const payloadSlots = editableRows.map((row) => ({
        day: splitDay,
        period: splitPeriod,
        shift: splitShift,
        centerClass: splitClass,
        groupLabel: row.groupLabel,
        studentIds: row.studentIds.length > 0 ? row.studentIds : undefined,
        subject: splitSubject.trim() || 'Trả bài & Kiểm tra soạn bài',
        teacherId: row.teacherId,
        roomId: row.roomId || undefined,
        room: row.room,
        slotType: splitSlotType,
        note: `Chia ${editableRows.length} nhóm Trả kiểm bài (${row.studentIds.length > 0 ? `${row.studentIds.length} HS` : `~${row.estimatedSize} HS`})`,
      }));
      const res = await apiRequest<{ count: number }>('/api/v1/timetable/batch-groups', {
        method: 'POST',
        body: JSON.stringify({ slots: payloadSlots }),
      });
      await onRefresh();
      setSplitModalOpen(false);
      onNotify(
        `Đã xếp ${res.count} nhóm Trả kiểm bài song song cho ${splitClass} vào ${dayLabel(splitDay)} · ${shiftLabel(splitPeriod, splitShift)} trên TKB Phụ.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể lưu lịch chia nhóm Trả kiểm bài.';
      setSplitError(msg);
      onError(msg);
    } finally {
      setSavingSplit(false);
    }
  }

  const openRemedialNotes = useMemo(
    () => (workspace.pedagogicalNotes || []).filter((n) => n.type === 'REMEDIAL' && !n.resolvedByTutor),
    [workspace.pedagogicalNotes],
  );

  return (
    <div className="space-y-4">
      {openRemedialNotes.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-amber-950">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              <span>
                Đề xuất Bổ túc kiến thức từ GV Bộ môn ({openRemedialNotes.length} học sinh cần GV Trả kiểm bài kèm ngay trong ca tới)
              </span>
            </span>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {openRemedialNotes.slice(0, 6).map((note) => (
              <div key={note.id} className="bg-white border border-amber-200 rounded-lg p-2.5 text-xs">
                <div className="font-bold text-slate-950">
                  {note.studentName} · <span className="text-teal-800">{note.centerClass}</span> ({note.subject})
                </div>
                {note.weakTopic && (
                  <div className="text-[11px] font-semibold text-rose-800 mt-0.5">
                    Cần kèm: {note.weakTopic}
                  </div>
                )}
                <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{note.remedialPlan || note.content}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Secondary Timetable Identity & Operations Strip (Teal/Emerald palette — distinct from Main Blue Grid) */}
      <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-teal-900">
            <BookOpenCheck className="w-4 h-4 text-teal-700 shrink-0" />
            <span>Thời khóa biểu Phụ — Lịch Trả kiểm bài (Nhóm 2: Giáo viên Trả kiểm bài)</span>
          </div>
          <p className="text-xs text-teal-950/80 leading-relaxed max-w-3xl">
            Dùng riêng để sắp xếp các nhóm Trả kiểm bài theo quy chuẩn <strong>{TUTOR_GROUP_MIN_SIZE}–{TUTOR_GROUP_MAX_SIZE} học sinh/nhóm</strong> (lớp ~20 em chia <strong>3 nhóm</strong>, mỗi nhóm 1 GV Trả kiểm bài riêng). Tự động khóa chéo với TKB Chính: lớp đã học GV Bộ môn ở ca nào thì không xếp Trả kiểm bài ca đó và ngược lại.
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-teal-900/90 pt-0.5 tabular-nums">
            <span>
              <strong className="font-mono-num">{reviewStats.totalGroups}</strong> nhóm Trả kiểm bài/tuần
            </span>
            <span aria-hidden="true" className="text-teal-400">·</span>
            <span>
              <strong className="font-mono-num">{reviewStats.classesCovered}</strong> lớp đã có lịch phụ
            </span>
            <span aria-hidden="true" className="text-teal-400">·</span>
            <span>
              <strong className="font-mono-num">
                {reviewStats.activeReviewTeachers}/{reviewStats.totalReviewTeachersPool}
              </strong>{' '}
              GV Trả kiểm bài đang tham gia
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSwitchToMainGrid}
            className="min-h-[38px] px-3.5 py-2 rounded-lg border border-teal-300 bg-white text-teal-950 hover:bg-teal-50 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            Xem TKB Chính (GV Bộ môn)
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() =>
                  onCreateSingleReviewSlot({
                    slotType: 'TRA_BAI',
                    groupLabel: 'Nhóm 1',
                    subject: 'Trả bài & Kiểm tra soạn bài',
                    teacherId: tutorTeachers[0]?.id,
                  })
                }
                className="min-h-[38px] px-3.5 py-2 rounded-lg border border-teal-700/30 bg-white text-teal-900 hover:bg-teal-100/70 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm 1 nhóm lẻ</span>
              </button>
              <button
                type="button"
                onClick={() => openSplitModal()}
                className="min-h-[38px] px-4 py-2 rounded-lg bg-teal-800 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                <span>Chia nhóm Trả kiểm bài (3 nhóm)</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter Bar for Secondary Review Timetable */}
      <div className="bg-white border border-teal-200/80 rounded-xl p-3.5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium text-teal-900">Lớp:</span>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="h-8 px-2.5 border border-teal-200 rounded-lg text-slate-900 bg-white"
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {hiddenReviewSlotsCount > 0 && levelVis.applyInCmsViews !== false && (
          <button
            type="button"
            onClick={() => setShowHiddenLevels((v) => !v)}
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
              showHiddenLevels
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-white border-teal-200 text-teal-900 hover:bg-teal-50'
            }`}
          >
            {showHiddenLevels ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>
              {showHiddenLevels
                ? `Đang hiện cả ${hiddenReviewSlotsCount} nhóm thuộc cấp tạm ẩn`
                : `Hiện cả ${hiddenReviewSlotsCount} nhóm thuộc cấp tạm ẩn`}
            </span>
          </button>
        )}

        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium text-teal-900">Cơ sở:</span>
          <select
            value={campusFilter}
            onChange={(e) => setCampusFilter(e.target.value as 'ALL' | CampusCode)}
            className="h-8 px-2.5 border border-teal-200 rounded-lg text-slate-900 bg-white"
          >
            <option value="ALL">Tất cả cơ sở ({campusCatalog.map((c) => c.code).join(', ')})</option>
            {campusCatalog.map((c) => (
              <option key={c.code} value={c.code}>
                {formatCampusLabel(c)} ({c.code})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium text-teal-900">GV Trả kiểm bài:</span>
          <select
            value={teacherFilter}
            onChange={(e) => setTeacherFilter(e.target.value)}
            className="h-8 px-2.5 border border-teal-200 rounded-lg text-slate-900 bg-white"
          >
            <option value="ALL">Tất cả GV Trả kiểm bài</option>
            <optgroup label="Nhóm 2: Giáo viên Trả kiểm bài">
              {tutorTeachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.shortName} · Trả kiểm bài
                </option>
              ))}
            </optgroup>
            {workspace.teachers.some((t) => t.teacherGroup === 'SUBJECT') && (
              <optgroup label="GV Bộ môn (nếu có hỗ trợ kèm)">
                {workspace.teachers
                  .filter((t) => t.teacherGroup === 'SUBJECT')
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.shortName} · Bộ môn
                    </option>
                  ))}
              </optgroup>
            )}
          </select>
        </div>

        <div className="ml-auto text-[11px] text-teal-800/80">
          Kéo từng nhóm sang ca trống để dời · Bấm vào nhóm để đổi GV / phòng / danh sách 6–7 HS
        </div>
      </div>

      {/* 6x6 Secondary Timetable Matrix (Distinct Teal/Emerald Visual Theme) */}
      <div className="bg-white border border-teal-200 rounded-xl overflow-x-auto">
        <table className="w-full min-w-[1080px] text-left border-collapse">
          <thead>
            <tr className="bg-teal-900 text-white text-xs">
              <th className="py-3 px-4 font-semibold w-44 border-r border-teal-800">
                Buổi / Ca Trả bài
              </th>
              {DAYS.map((d) => (
                <th
                  key={d.code}
                  className="py-3 px-3 font-semibold border-r border-teal-800 last:border-r-0"
                >
                  <span>{d.label}</span>
                  <span className="ml-1.5 font-mono-num text-teal-200">{d.short}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-teal-100 text-xs">
            {SHIFT_ROWS.map((row) => (
              <tr key={`${row.period}_${row.shift}`} className="align-top">
                <td className="py-3 px-4 bg-teal-50/60 border-r border-teal-200">
                  <p className="font-bold text-teal-950">{row.label}</p>
                  <p className="font-mono-num text-teal-700 mt-0.5 tabular-nums">{row.time}</p>
                </td>
                {DAYS.map((day) => {
                  const cellKey = makeShiftKey(day.code, row.period, row.shift);
                  const cellReviewSlots = filteredReviewSlots.filter(
                    (s) => s.day === day.code && s.period === row.period && s.shift === row.shift,
                  );

                  // Main slots in this exact shift (Rule #4: locked classes that CANNOT have review groups in this shift)
                  const cellMainSlots = allMainSlots.filter(
                    (s) =>
                      s.day === day.code &&
                      s.period === row.period &&
                      s.shift === row.shift &&
                      (enforceCmsLevelFilter ? isTimetableSlotPublished(s, levelVis) : true),
                  );
                  const selectedClassLockedByMain =
                    classFilter !== 'Tất cả lớp'
                      ? cellMainSlots.find(
                          (s) =>
                            s.centerClass.trim().toLowerCase() === classFilter.trim().toLowerCase() ||
                            classesShareStudents(classFilter, s.centerClass, workspace.students).length > 0,
                        )
                      : undefined;

                  // Group review slots in this cell by centerClass so 3 parallel groups of a class render as 1 crisp cluster
                  const groupedByClass = new Map<string, TimetableSlot[]>();
                  for (const sl of cellReviewSlots) {
                    const list = groupedByClass.get(sl.centerClass) || [];
                    list.push(sl);
                    groupedByClass.set(sl.centerClass, list);
                  }
                  const classClusters = Array.from(groupedByClass.entries()).sort((a, b) =>
                    a[0].localeCompare(b[0], 'vi'),
                  );

                  // Drag validation preview
                  let cellEval: MoveOrSwapEvaluation | null = null;
                  if (draggedSlot) {
                    const isSameCell =
                      draggedSlot.day === day.code &&
                      draggedSlot.period === row.period &&
                      draggedSlot.shift === row.shift;
                    if (!isSameCell) {
                      cellEval = evaluateMoveOrSwap(
                        draggedSlot,
                        { day: day.code, period: row.period, shift: row.shift },
                        null,
                        engineCtx,
                      );
                    }
                  }

                  const isHovered = hoverCellKey === cellKey;
                  const cellBg =
                    draggedSlot && cellEval
                      ? cellEval.valid
                        ? isHovered
                          ? cellEval.mode === 'MOVE_AUTO_ROOM'
                            ? 'bg-amber-100/80 ring-2 ring-inset ring-amber-400'
                            : 'bg-teal-100/80 ring-2 ring-inset ring-teal-600'
                          : 'bg-teal-50/60'
                        : isHovered
                          ? 'bg-red-100/70 ring-2 ring-inset ring-red-400'
                          : 'bg-red-50/25'
                      : selectedClassLockedByMain
                        ? 'bg-slate-100/75'
                        : 'bg-teal-50/15';

                  return (
                    <td
                      key={day.code}
                      onDragOver={(e) => {
                        if (!draggedSlot) return;
                        e.preventDefault();
                        if (hoverCellKey !== cellKey) setHoverCellKey(cellKey);
                      }}
                      onDragLeave={() => {
                        if (hoverCellKey === cellKey) setHoverCellKey(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        onDropOnCell(day.code, row.period, row.shift);
                      }}
                      className={`p-2 border-r border-teal-100 last:border-r-0 space-y-2 transition-colors min-h-[92px] ${cellBg}`}
                    >
                      {draggedSlot && cellEval && isHovered && (
                        <div
                          className={`text-[10px] font-semibold px-2 py-1 rounded ${
                            cellEval.valid
                              ? cellEval.mode === 'MOVE_AUTO_ROOM'
                                ? 'bg-amber-200/80 text-amber-950'
                                : 'bg-teal-200/80 text-teal-950'
                              : 'bg-red-200/80 text-red-950'
                          }`}
                        >
                          {cellEval.valid
                            ? cellEval.mode === 'MOVE_AUTO_ROOM' && cellEval.autoRoom
                              ? `Thả để dời · Tự đổi sang ${cellEval.autoRoom.name}`
                              : 'Thả để chuyển nhóm sang ca này'
                            : cellEval.reasons[0]}
                        </div>
                      )}

                      {/* Rule #4 Cross-Board Awareness Banner */}
                      {selectedClassLockedByMain ? (
                        <div className="p-2 rounded-lg border border-slate-200 bg-white/90 text-[11px] text-slate-600 space-y-0.5">
                          <p className="font-semibold text-slate-800 flex items-center gap-1">
                            <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                            <span>Đang học TKB Chính</span>
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {selectedClassLockedByMain.centerClass} · {selectedClassLockedByMain.subject} ({selectedClassLockedByMain.teacherName})
                          </p>
                        </div>
                      ) : (
                        cellMainSlots.length > 0 && (
                          <p className="text-[10px] text-slate-500 px-1 leading-snug">
                            <span className="font-semibold text-slate-700">Bận TKB Chính:</span>{' '}
                            {Array.from(new Set(cellMainSlots.map((m) => `${m.centerClass} (${m.subject})`))).join(', ')}
                          </p>
                        )
                      )}

                      {/* Class-Grouped Review Clusters */}
                      {classClusters.map(([clsName, slots]) => {
                        const sortedSlots = [...slots].sort((a, b) =>
                          (a.groupLabel || '').localeCompare(b.groupLabel || '', 'vi'),
                        );
                        const explicitStudentTotal = sortedSlots.reduce(
                          (acc, s) => acc + (s.studentIds?.length || 0),
                          0,
                        );
                        const classActualCount = workspace.students.filter(
                          (st) => st.status !== 'PAUSED' && studentBelongsToClass(st, clsName),
                        ).length;
                        const displayTotalStudents =
                          explicitStudentTotal > 0 ? explicitStudentTotal : classActualCount;

                        return (
                          <div
                            key={clsName}
                            className="rounded-lg border border-teal-200 bg-white overflow-hidden"
                          >
                            {/* Cluster Header */}
                            <div className="px-2.5 py-1.5 bg-teal-50/90 border-b border-teal-100 flex items-center justify-between gap-1.5">
                              <div className="min-w-0">
                                <span className="font-bold text-teal-950 truncate block">{clsName}</span>
                                <span className="text-[10px] text-teal-800 tabular-nums">
                                  {sortedSlots.length} nhóm
                                  {displayTotalStudents > 0 ? ` · ${displayTotalStudents} HS` : ' · 6–7 HS/nhóm'}
                                </span>
                              </div>
                              {canEdit && (
                                <button
                                  type="button"
                                  title={`Thêm nhóm Trả kiểm bài cho ${clsName} ở ca này`}
                                  onClick={() =>
                                    onCreateSingleReviewSlot({
                                      day: day.code,
                                      period: row.period,
                                      shift: row.shift,
                                      centerClass: clsName,
                                      groupLabel: `Nhóm ${sortedSlots.length + 1}`,
                                      slotType: 'TRA_BAI',
                                      subject: 'Trả bài & Kiểm tra soạn bài',
                                    })
                                  }
                                  className="p-1 rounded text-teal-700 hover:bg-teal-100 cursor-pointer shrink-0"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            {/* Individual Group Rows (6-7 HS each, distinct GV Trả kiểm bài) */}
                            <div className="divide-y divide-teal-100">
                              {sortedSlots.map((slot) => {
                                const matchedLeave = findTeacherLeave(
                                  slot.teacherId,
                                  slot.day,
                                  slot.period,
                                  slot.shift,
                                  workspace.teacherLeaves,
                                );
                                const isDraggingThis = draggedSlotId === slot.id;
                                const isTargetHovered =
                                  hoverTargetSlotId === slot.id && draggedSlot && draggedSlot.id !== slot.id;

                                let swapPreview: MoveOrSwapEvaluation | null = null;
                                if (isTargetHovered && draggedSlot) {
                                  swapPreview = evaluateMoveOrSwap(
                                    draggedSlot,
                                    { day: slot.day, period: slot.period, shift: slot.shift },
                                    slot,
                                    engineCtx,
                                  );
                                }

                                const groupStudentsCount = slot.studentIds?.length || 0;
                                const studentNamesPreview = (slot.studentIds || [])
                                  .slice(0, 3)
                                  .map((id) => studentMap.get(id))
                                  .filter(Boolean)
                                  .join(', ');

                                return (
                                  <div
                                    key={slot.id}
                                    draggable={canEdit}
                                    onDragStart={(e) => {
                                      e.dataTransfer.effectAllowed = 'move';
                                      e.dataTransfer.setData('text/plain', slot.id);
                                      setDraggedSlotId(slot.id);
                                    }}
                                    onDragEnd={() => {
                                      setDraggedSlotId(null);
                                      setHoverCellKey(null);
                                      setHoverTargetSlotId(null);
                                    }}
                                    onDragOver={(e) => {
                                      if (!draggedSlot || draggedSlot.id === slot.id) return;
                                      e.preventDefault();
                                      e.stopPropagation();
                                      if (hoverTargetSlotId !== slot.id) setHoverTargetSlotId(slot.id);
                                    }}
                                    onDragLeave={(e) => {
                                      e.stopPropagation();
                                      if (hoverTargetSlotId === slot.id) setHoverTargetSlotId(null);
                                    }}
                                    onDrop={(e) => onDropOnBlock(e, slot)}
                                    onClick={() => onEditSlot(slot)}
                                    className={`px-2.5 py-2 transition-colors cursor-pointer select-none ${
                                      matchedLeave || slot.status === 'TEACHER_ABSENT'
                                        ? 'bg-red-50'
                                        : slot.slotType === 'BU_THE_DUC'
                                          ? 'bg-amber-50/50 hover:bg-amber-50'
                                          : 'hover:bg-teal-50/50'
                                    } ${isDraggingThis ? 'opacity-40' : ''} ${
                                      isTargetHovered
                                        ? swapPreview?.valid
                                          ? 'ring-2 ring-inset ring-amber-500 bg-amber-50'
                                          : 'ring-2 ring-inset ring-red-500 bg-red-50'
                                        : ''
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <div className="flex items-center gap-1 min-w-0">
                                        <GripVertical className="w-3 h-3 text-teal-400 shrink-0 cursor-grab" />
                                        <span className="font-bold text-slate-900 truncate">
                                          {slot.groupLabel || 'Nhóm trả bài'}
                                        </span>
                                        <span className="text-[10px] text-teal-800 font-mono-num shrink-0">
                                          · {groupStudentsCount > 0 ? `${groupStudentsCount} HS` : '6–7 HS'}
                                        </span>
                                      </div>
                                      <span className="text-[10px] font-mono-num text-slate-500 shrink-0">
                                        {slot.room}
                                        {slot.campus ? ` (${slot.campus})` : ''}
                                      </span>
                                    </div>

                                    <div className="flex items-center justify-between gap-1 text-[11px] text-slate-700 mt-0.5 pl-4">
                                      <span className="font-medium truncate">{slot.teacherName}</span>
                                      <span className="text-[10px] text-teal-700 shrink-0">
                                        {slot.slotType === 'PHU_DAO'
                                          ? 'Phụ đạo'
                                          : slot.slotType === 'BU_THE_DUC'
                                            ? 'Bù TD'
                                            : 'Trả kiểm bài'}
                                      </span>
                                    </div>

                                    {studentNamesPreview && (
                                      <p
                                        title={(slot.studentIds || []).map((id) => studentMap.get(id) || id).join(', ')}
                                        className="text-[10px] text-slate-500 truncate pl-4 mt-0.5"
                                      >
                                        {studentNamesPreview}
                                        {groupStudentsCount > 3 ? ` (+${groupStudentsCount - 3})` : ''}
                                      </p>
                                    )}

                                    {matchedLeave && (
                                      <div className="mt-1.5 pt-1.5 border-t border-red-200 text-[10px] font-semibold text-red-800 space-y-1">
                                        <p>
                                          {matchedLeave.status === 'PENDING' ? 'GV báo nghỉ' : 'GV đã duyệt nghỉ'}: {matchedLeave.reason}
                                        </p>
                                        <div className="flex items-center gap-2">
                                          {matchedLeave.status === 'PENDING' && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onReviewLeave(matchedLeave.id, 'APPROVED');
                                              }}
                                              className="px-2 py-0.5 rounded bg-red-700 text-white font-bold cursor-pointer"
                                            >
                                              Duyệt nghỉ
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onOpenSubstitute(slot);
                                            }}
                                            className="text-teal-900 font-bold hover:underline cursor-pointer"
                                          >
                                            Tìm GV thay
                                          </button>
                                        </div>
                                      </div>
                                    )}

                                    {isTargetHovered && swapPreview && (
                                      <p
                                        className={`mt-1 text-[10px] font-bold ${
                                          swapPreview.valid ? 'text-amber-900' : 'text-red-800'
                                        }`}
                                      >
                                        {swapPreview.valid ? 'Thả để Hoán đổi 2 chiều' : swapPreview.reasons[0]}
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}

                      {/* Cell Quick Split CTA */}
                      {canEdit && !draggedSlot && !selectedClassLockedByMain && (
                        <button
                          type="button"
                          onClick={() =>
                            openSplitModal({
                              day: day.code,
                              period: row.period,
                              shift: row.shift,
                              centerClass: classFilter !== 'Tất cả lớp' ? classFilter : undefined,
                            })
                          }
                          className="w-full py-2 px-2 text-[11px] font-medium text-teal-800/75 hover:text-teal-950 hover:bg-teal-100/60 rounded-lg border border-dashed border-teal-200/80 hover:border-teal-400 transition-colors cursor-pointer"
                        >
                          + Chia nhóm trả bài
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ===================================================================== */}
      {/* MODAL: CHIA NHÓM TRẢ KIỂM BÀI (6-7 HS/NHÓM · MẶC ĐỊNH 3 NHÓM / 20 HS) */}
      {/* ===================================================================== */}
      {splitModalOpen && canEdit && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form
            onSubmit={handleCommitSplitGroups}
            className="bg-white border border-teal-200 rounded-xl max-w-3xl w-full max-h-[92dvh] flex flex-col overflow-hidden my-4"
          >
            {/* Modal Header */}
            <div className="px-5 py-4 bg-teal-900 text-white flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-teal-200">
                  Thời khóa biểu Phụ · Phân nhóm Trả kiểm bài song song
                </p>
                <h3 className="text-base sm:text-lg font-bold mt-0.5">
                  Chia nhóm Trả kiểm bài (6–7 học sinh/nhóm · Mỗi nhóm 1 GV riêng)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSplitModalOpen(false)}
                className="p-1.5 rounded-lg text-teal-200 hover:text-white hover:bg-teal-800 cursor-pointer"
                aria-label="Đóng hộp thoại chia nhóm"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {/* Row 1: Shift, Class, Group Count */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-teal-50/60 border border-teal-200 rounded-xl p-3.5">
                <div>
                  <label className="block font-semibold text-teal-950 mb-1">Thứ</label>
                  <select
                    value={splitDay}
                    onChange={(e) => setSplitDay(e.target.value as DayOfWeek)}
                    className="w-full h-9 px-2.5 border border-teal-200 rounded-lg bg-white"
                  >
                    {DAYS.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.label} ({d.short})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-teal-950 mb-1">Buổi &amp; Ca học</label>
                  <select
                    value={`${splitPeriod}_${splitShift}`}
                    onChange={(e) => {
                      const [p, s] = e.target.value.split('_') as [SessionPeriod, ShiftCode];
                      setSplitPeriod(p);
                      setSplitShift(s);
                    }}
                    className="w-full h-9 px-2.5 border border-teal-200 rounded-lg bg-white"
                  >
                    {SHIFT_ROWS.map((r) => (
                      <option key={`${r.period}_${r.shift}`} value={`${r.period}_${r.shift}`}>
                        {r.label} ({r.time})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-teal-950 mb-1">Lớp học *</label>
                  <select
                    value={splitClass}
                    onChange={(e) => {
                      const nextCls = e.target.value;
                      setSplitClass(nextCls);
                      const count = workspace.students.filter(
                        (st) => st.status !== 'PAUSED' && studentBelongsToClass(st, nextCls),
                      ).length;
                      setSplitGroupCount(recommendTutorGroupCount(count));
                    }}
                    className="w-full h-9 px-2.5 border border-teal-200 rounded-lg bg-white font-semibold"
                  >
                    {concreteClassOptions.map((cls) => {
                      const busyMain = allMainSlots.some(
                        (s) =>
                          s.day === splitDay &&
                          s.period === splitPeriod &&
                          s.shift === splitShift &&
                          s.centerClass.trim().toLowerCase() === cls.trim().toLowerCase(),
                      );
                      return (
                        <option key={cls} value={cls}>
                          {cls}
                          {busyMain ? ' — Đang học TKB Chính' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-teal-950 mb-1">Số nhóm (6–7 HS/nhóm)</label>
                  <select
                    value={splitGroupCount}
                    onChange={(e) => setSplitGroupCount(Number(e.target.value))}
                    className="w-full h-9 px-2.5 border border-teal-200 rounded-lg bg-white font-semibold tabular-nums"
                  >
                    <option value={1}>1 nhóm (≤ 7 HS)</option>
                    <option value={2}>2 nhóm (12–14 HS)</option>
                    <option value={3}>3 nhóm (chuẩn ~20 HS · 7-7-6)</option>
                    <option value={4}>4 nhóm (24–28 HS)</option>
                    <option value={5}>5 nhóm (30–35 HS)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-teal-950 mb-1">Nội dung Trả kiểm bài</label>
                  <select
                    value={splitSubject}
                    onChange={(e) => setSplitSubject(e.target.value)}
                    className="w-full h-9 px-2.5 border border-teal-200 rounded-lg bg-white"
                  >
                    {TUTOR_ACTIVITY_PRESETS.map((act) => (
                      <option key={act} value={act}>
                        {act}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-teal-950 mb-1">Loại hình</label>
                  <select
                    value={splitSlotType}
                    onChange={(e) => setSplitSlotType(e.target.value as 'TRA_BAI' | 'PHU_DAO')}
                    className="w-full h-9 px-2.5 border border-teal-200 rounded-lg bg-white"
                  >
                    <option value="TRA_BAI">Trả kiểm bài nhóm nhỏ</option>
                    <option value="PHU_DAO">Phụ đạo / Kèm sát</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-teal-950 mb-1">Ưu tiên Cơ sở</label>
                  <select
                    value={splitCampus}
                    onChange={(e) => setSplitCampus(e.target.value as CampusCode | 'ANY')}
                    className="w-full h-9 px-2.5 border border-teal-200 rounded-lg bg-white"
                  >
                    <option value="ANY">Linh hoạt tất cả cơ sở</option>
                    {campusCatalog.map((c) => (
                      <option key={c.code} value={c.code}>
                        Ưu tiên {formatCampusLabel(c)} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Class Roster Summary Line */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-slate-700 tabular-nums">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>
                    Lớp <strong>{splitClass}</strong>:{' '}
                    {classActiveStudents.length > 0 ? (
                      <>
                        <strong>{classActiveStudents.length} học sinh</strong> đang theo học → đề xuất{' '}
                        <strong>{recommendTutorGroupCount(classActiveStudents.length)} nhóm</strong> (6–7 HS/nhóm)
                      </>
                    ) : (
                      <>
                        Chưa nhập danh sách HS cụ thể · Áp dụng quy chuẩn <strong>~20 HS → 3 nhóm</strong> (7 + 7 + 6 HS)
                      </>
                    )}
                  </span>
                </div>
              </div>

              {/* Rule #4 Hard Exclusion Alert + 1-Click Free Shift Jump */}
              {mainClashForSplit && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 space-y-2.5">
                  <div className="flex items-start gap-2">
                    <Lock className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold">
                        Không thể xếp Trả kiểm bài: {splitClass} đang học GV Bộ môn ở TKB Chính cùng ca này!
                      </p>
                      <p className="text-red-800">
                        {mainClashForSplit.centerClass} đang học môn <strong>{mainClashForSplit.subject}</strong> với{' '}
                        <strong>{mainClashForSplit.teacherName}</strong> ({mainClashForSplit.room}) vào{' '}
                        {dayLabel(splitDay)} · {shiftLabel(splitPeriod, splitShift)}. Học sinh không thể học song song cả GV Bộ môn và GV Trả kiểm bài.
                      </p>
                    </div>
                  </div>
                  {suggestedFreeShiftsForClass.length > 0 && (
                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-red-950">Chuyển nhanh sang ca rảnh TKB Chính:</span>
                      {suggestedFreeShiftsForClass.map((opt) => (
                        <button
                          key={`${opt.day}_${opt.period}_${opt.shift}`}
                          type="button"
                          onClick={() => {
                            setSplitDay(opt.day);
                            setSplitPeriod(opt.period);
                            setSplitShift(opt.shift);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white border border-teal-300 text-teal-900 font-semibold hover:bg-teal-50 cursor-pointer tabular-nums"
                        >
                          {dayLabel(opt.day)} · {shiftLabel(opt.period, opt.shift)} ({opt.freeTutorCount} nhóm khả dụng)
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Shortage warning if not enough free review teachers or rooms */}
              {!mainClashForSplit && autoSplitPlan.shortageNote && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>{autoSplitPlan.shortageNote}</span>
                </div>
              )}

              {/* Editable Parallel Group Table */}
              {!mainClashForSplit && editableRows.length > 0 && (
                <div className="border border-teal-200 rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-teal-50/80 border-b border-teal-200 flex items-center justify-between">
                    <span className="font-bold text-teal-950">
                      Phân công từng nhóm ({editableRows.length} nhóm · Mỗi nhóm 1 GV Trả kiểm bài &amp; 1 phòng riêng)
                    </span>
                    <span className="text-[11px] text-teal-800 tabular-nums">
                      Tổng: {editableRows.reduce((s, r) => s + (r.studentIds.length || r.estimatedSize), 0)} HS
                    </span>
                  </div>
                  <div className="divide-y divide-teal-100">
                    {editableRows.map((row, idx) => {
                      const isExpanded = expandedRosterIdx === idx;
                      const sizeLabel =
                        row.studentIds.length > 0
                          ? `${row.studentIds.length} HS đã chia`
                          : `~${row.estimatedSize} HS`;
                      const selectableRooms: Room[] = [
                        ...availableRoomsInSplitShift,
                        ...workspace.rooms.filter(
                          (r) =>
                            r.id === row.roomId &&
                            !availableRoomsInSplitShift.some((ar) => ar.id === r.id),
                        ),
                      ];

                      return (
                        <div key={row.groupLabel} className="p-3 space-y-2 bg-white">
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                            <div className="md:col-span-3">
                              <input
                                type="text"
                                value={row.groupLabel}
                                onChange={(e) =>
                                  setEditableRows((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, groupLabel: e.target.value } : r)),
                                  )
                                }
                                className="w-full h-9 px-2.5 border border-slate-300 rounded-lg font-bold text-teal-950"
                              />
                              <p className="text-[10px] text-teal-700 mt-0.5 tabular-nums">{sizeLabel}</p>
                            </div>

                            <div className="md:col-span-5">
                              <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                                GV Trả kiểm bài phụ trách nhóm *
                              </label>
                              <select
                                value={row.teacherId}
                                onChange={(e) =>
                                  setEditableRows((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, teacherId: e.target.value } : r)),
                                  )
                                }
                                className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
                              >
                                {rankedModalTeachers.map((opt) => (
                                  <option key={opt.teacher.id} value={opt.teacher.id}>
                                    {opt.teacher.shortName} —{' '}
                                    {opt.teacher.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả kiểm bài' : 'GV Bộ môn'} —{' '}
                                    {opt.canAssign ? `Rảnh (${opt.weeklyLoad} ca)` : opt.blockReason}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="md:col-span-3">
                              <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                                Phòng trống *
                              </label>
                              <select
                                value={row.roomId || row.room}
                                onChange={(e) => {
                                  const rm = workspace.rooms.find(
                                    (r) => r.id === e.target.value || r.name === e.target.value,
                                  );
                                  setEditableRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? { ...r, roomId: rm?.id || '', room: rm?.name || e.target.value }
                                        : r,
                                    ),
                                  );
                                }}
                                className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
                              >
                                {selectableRooms.map((rm) => (
                                  <option key={rm.id} value={rm.id}>
                                    {rm.name} ({resolveCampusFromRoom(rm)})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="md:col-span-1 flex justify-end">
                              {row.studentNames.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedRosterIdx(isExpanded ? null : idx)}
                                  className="p-2 rounded-lg text-teal-800 hover:bg-teal-50 cursor-pointer"
                                  title="Xem danh sách học sinh trong nhóm"
                                >
                                  {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                </button>
                              )}
                            </div>
                          </div>

                          {row.warnings.length > 0 && (
                            <p className="text-[11px] text-amber-800">{row.warnings[0]}</p>
                          )}

                          {isExpanded && row.studentNames.length > 0 && (
                            <div className="p-2.5 rounded-lg bg-teal-50/60 border border-teal-100 text-[11px] text-teal-950">
                              <p className="font-semibold mb-1">
                                Danh sách {row.studentNames.length} học sinh tự động phân vào {row.groupLabel}:
                              </p>
                              <p className="text-slate-700 leading-relaxed">
                                {row.studentNames.map((n, i) => `${i + 1}. ${n}`).join('  ·  ')}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Validation Issues */}
              {splitValidationIssues.length > 0 && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 space-y-1">
                  {splitValidationIssues.map((msg, i) => (
                    <p key={i} className="font-medium">
                      • {msg}
                    </p>
                  ))}
                </div>
              )}

              {splitError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 font-medium">
                  {splitError}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-600">
                Kiểm duyệt cứng: Cấm trùng TKB Chính ↔ TKB Phụ · Cấm trùng GV · Cấm trùng phòng &amp; học sinh.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSplitModalOpen(false)}
                  className="min-h-[38px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={
                    savingSplit ||
                    Boolean(mainClashForSplit) ||
                    editableRows.length === 0 ||
                    splitValidationIssues.length > 0
                  }
                  className="min-h-[38px] px-4 py-2 rounded-lg bg-teal-800 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {savingSplit
                      ? 'Đang lưu...'
                      : `Lưu ${editableRows.length} nhóm vào TKB Phụ`}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
