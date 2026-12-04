import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpenCheck,
  Building2,
  Calendar,
  CalendarOff,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GripVertical,
  Layers,
  Mail,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  UserX,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CampusCode,
  DayOfWeek,
  Room,
  SessionPeriod,
  ShiftCode,
  SiteConfig,
  SmartImportEntityType,
  SubstituteSuggestion as RankedSubstituteSuggestion,
  Teacher,
  TeacherGroup,
  TeacherLeave,
  TimetableSlot,
} from '../types';
import {
  apiRequest,
  buildZaloReportText,
  downloadStudentIcs,
  isTimetableManager,
  type WorkspacePayload,
} from '../lib/api';
import {
  annotateSchoolScheduleConflicts,
  getPersonalSlotsForStudent,
} from '../lib/schoolTimetableUtils';
import { OfficialSchoolTimetablePanel } from './OfficialSchoolTimetablePanel';
import { PersonalTimetableActionBar } from './PersonalTimetableActionBar';
import { StudentAvatarThumb } from './StudentAvatarEditor';
import {
  ALL_SHIFT_KEYS,
  classesShareStudents,
  DAYS,
  dayLabel,
  evaluateMoveOrSwap,
  evaluateSlotConstraints,
  evaluateTeacherCapabilityMatch,
  findTeacherLeave,
  formatCampusLabel,
  formatTeachableGrades,
  getCampusCatalog,
  getTimeRangeForShift,
  isMainTimetableSlot,
  isReviewTimetableSlot,
  makeShiftKey,
  rankTeachersForSlot,
  resolveCampusFromRoom,
  SHIFT_ROWS,
  shiftLabel,
  SMALL_GROUP_PRESETS,
  studentBelongsToClass,
  teacherSupportsMultiSubject,
  type MoveOrSwapEvaluation,
} from '../lib/timetableEngine';
import { isTimetableSlotPublished, sanitizeLevelVisibility } from '../lib/gradeLevelConfig';
import {
  canonicalizeSubjectName,
  getTeacherCoreSubjects,
  getTeacherSubjectWorkloadBreakdown,
  isMultiSubjectSpecialist,
  sanitizeSubjectCatalog,
  subjectsAreEquivalent,
  TUTOR_ACTIVITY_PRESETS,
  validateTeacherSlotSubject,
} from '../lib/subjectCatalog';
import {
  SPECIAL_BLOCK_TYPE_LABELS,
  getSpecialBlockVisualStyle,
  resolveActiveSpecialBlocksForCell,
  resolveHighestPrioritySpecialBlock,
  sanitizeHexColor,
} from '../lib/timetableSpecialBlocks';
import { ParentTimetableView } from './ParentTimetableView';
import { SmartTimetableAdvisorPanel } from './SmartTimetableAdvisorPanel';
import { TimetableSpecialBlockStudio } from './TimetableSpecialBlockStudio';
import { UniversalSmartImportModal } from './UniversalSmartImportModal';
import { TimetablePdfDispatchModal } from './TimetablePdfDispatchModal';
import { CampusManagerPanel } from './CampusManagerPanel';
import { TimetableAutoSchedulerModal } from './TimetableAutoSchedulerModal';
import { SubjectChecklistPicker } from './SubjectChecklistPicker';
import { ReviewTimetableBoard } from './ReviewTimetableBoard';
import { InlineErrorAlert } from './ContextualReloginBanner';
import type { CrossNavIntent, QuickDrawerTarget } from './EntityQuickDrawer';
import {
  TeacherAvailabilityInlinePanel,
  evaluateTeacherCellAvailability,
} from './TeacherAvailabilityInlinePanel';

interface OutsideStagingBlock {
  id: string;
  teacherId: string;
  teacherName: string;
  subject: string;
  centerClass: string;
  roomId: string;
  roomName: string;
  isCustom?: boolean;
}

interface TimetableModuleProps {
  workspace: WorkspacePayload;
  siteConfig?: SiteConfig;
  initialClassFilter?: string;
  initialTeacherFilter?: string;
  initialSubTab?: 'SCHEDULE' | 'REVIEW_GRID' | 'AVAILABILITY' | 'LEAVES' | 'ROOMS';
  quickAction?: { nonce: number; type: 'CREATE_MAIN' | 'SPLIT_REVIEW' | 'IMPORT' | 'AUTO_SCHEDULE' } | null;
  onRefresh: () => Promise<void>;
  onOpenDrawer?: (target: QuickDrawerTarget) => void;
  onCrossNavigate?: (intent: CrossNavIntent) => void;
  onRequestRelogin?: () => void;
}

const CLASS_OPTIONS = [
  'Tất cả lớp',
  'Lớp 1A1',
  'Lớp 2A1',
  'Lớp 3A1',
  'Lớp 4,5',
  'Lớp 6A1',
  'Lớp 6A2',
  'Lớp 7A1',
  'Lớp 7NC',
  'Lớp 8A1',
  'Lớp 9A1',
  'Lớp 10',
  'Lớp 11',
  'Lớp 12',
];

type SubTab = 'GRID' | 'REVIEW_GRID' | 'SCHOOL_SCHEDULES' | 'SMART_ADVISOR' | 'SPECIAL_BLOCKS' | 'ROOMS' | 'TEACHERS' | 'LEAVES' | 'PERSONAL';

interface SubstituteSuggestion {
  slot: TimetableSlot;
  substituteTeachers: {
    teacherId: string;
    teacherName: string;
    fullName: string;
    teacherGroup?: TeacherGroup;
    subjects: string[];
    matchScore: string;
    isExactSubject: boolean;
  }[];
  eveningMakeupSuggestion: {
    day: DayOfWeek;
    period: SessionPeriod;
    shift: ShiftCode;
    timeRange: string;
    room: string;
    reason: string;
  };
}

interface PendingSwapConfirm {
  source: TimetableSlot;
  target: TimetableSlot;
  evaluation: MoveOrSwapEvaluation;
}

export const TimetableModule: React.FC<TimetableModuleProps> = ({
  workspace,
  siteConfig,
  initialClassFilter,
  initialTeacherFilter,
  initialSubTab,
  quickAction,
  onRefresh,
  onOpenDrawer,
  onCrossNavigate,
  onRequestRelogin,
}) => {
  const canEdit = isTimetableManager(workspace.user.role);
  const isTeacher = workspace.user.role === 'TEACHER';

  const [activeTab, setActiveTab] = useState<SubTab>(canEdit ? 'GRID' : 'PERSONAL');
  const [selectedSchoolStudentId, setSelectedSchoolStudentId] = useState<string>('');
  const [schoolScheduleSearch, setSchoolScheduleSearch] = useState('');
  const [editingSpecialBlockId, setEditingSpecialBlockId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Filters on Master Grid & Review Grid
  const [classFilter, setClassFilter] = useState(initialClassFilter || 'Tất cả lớp');
  const [teacherFilter, setTeacherFilter] = useState(initialTeacherFilter || 'ALL');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [campusFilter, setCampusFilter] = useState<'ALL' | CampusCode>('ALL');
  const [showHiddenLevels, setShowHiddenLevels] = useState(false);
  const [reviewSplitModalSignal, setReviewSplitModalSignal] = useState(0);
  const [mobileSelectedDay, setMobileSelectedDay] = useState<DayOfWeek>(() => {
    const jsDay = new Date().getDay(); // 0=Sun, 1=Mon..6=Sat
    const map: Record<number, DayOfWeek> = { 1: 'T2', 2: 'T3', 3: 'T4', 4: 'T5', 5: 'T6', 6: 'T7' };
    return map[jsDay] || 'T2';
  });

  // Inline "+ Thêm môn học" right inside Modal 1 subject context
  const [showInlineNewSubject, setShowInlineNewSubject] = useState(false);
  const [inlineNewSubject, setInlineNewSubject] = useState('');
  const [addingInlineSubject, setAddingInlineSubject] = useState(false);

  useEffect(() => {
    if (initialClassFilter) {
      setClassFilter(initialClassFilter);
      setTeacherFilter('ALL');
      if (canEdit) setActiveTab('GRID');
    }
    if (initialTeacherFilter) {
      setTeacherFilter(initialTeacherFilter);
      setClassFilter('Tất cả lớp');
      if (canEdit) setActiveTab(initialSubTab === 'AVAILABILITY' ? 'TEACHERS' : 'GRID');
    }
    if (initialSubTab && canEdit) {
      if (initialSubTab === 'REVIEW_GRID') setActiveTab('REVIEW_GRID');
      else if (initialSubTab === 'AVAILABILITY') setActiveTab('TEACHERS');
      else if (initialSubTab === 'LEAVES') setActiveTab('LEAVES');
      else if (initialSubTab === 'ROOMS') setActiveTab('ROOMS');
      else setActiveTab('GRID');
    }
  }, [initialClassFilter, initialTeacherFilter, initialSubTab, canEdit]);

  const lastQuickNonceRef = React.useRef<number>(0);
  useEffect(() => {
    if (!quickAction || !canEdit || quickAction.nonce === lastQuickNonceRef.current) return;
    lastQuickNonceRef.current = quickAction.nonce;
    if (quickAction.type === 'CREATE_MAIN') {
      setActiveTab('GRID');
      setSlotDraft((prev) => ({ ...prev, slotType: 'MAIN' }));
      setEditingSlotId(null);
      setEditorMode('CREATE');
    } else if (quickAction.type === 'SPLIT_REVIEW') {
      setActiveTab('REVIEW_GRID');
      setReviewSplitModalSignal((n) => n + 1);
    } else if (quickAction.type === 'IMPORT') {
      setSmartImportEntity('TIMETABLE');
    } else if (quickAction.type === 'AUTO_SCHEDULE') {
      setAutoSchedulerOpen(true);
    }
  }, [quickAction, canEdit]);

  // Smart Multi-Dimensional Import & Personalized PDF Dispatch Modals
  const [smartImportEntity, setSmartImportEntity] = useState<SmartImportEntityType | null>(null);
  const [pdfDispatchOpen, setPdfDispatchOpen] = useState(false);

  // Drag-and-drop & Undo state
  const [draggedSlotId, setDraggedSlotId] = useState<string | null>(null);
  const [hoverCellKey, setHoverCellKey] = useState<string | null>(null);
  const [hoverTargetSlotId, setHoverTargetSlotId] = useState<string | null>(null);
  const [swapConfirm, setSwapConfirm] = useState<PendingSwapConfirm | null>(null);
  const [undoSnapshots, setUndoSnapshots] = useState<TimetableSlot[] | null>(null);
  const [undoLabel, setUndoLabel] = useState('');

  // Inline Teacher Free/Busy Panel inside Add/Edit Slot Modal + Outside-Timetable Staging Tray
  const [showModalTeacherAvail, setShowModalTeacherAvail] = useState(true);
  const [customStagingBlocks, setCustomStagingBlocks] = useState<OutsideStagingBlock[]>([]);
  const [selectedStagingBlockId, setSelectedStagingBlockId] = useState<string | null>(null);
  const [draggedStagingBlockId, setDraggedStagingBlockId] = useState<string | null>(null);
  const [showStagingTray, setShowStagingTray] = useState(true);
  const [stagingDraftClass, setStagingDraftClass] = useState<string>('Lớp 9A1');
  const [stagingDraftTeacherId, setStagingDraftTeacherId] = useState<string>(
    workspace.teachers.find((t) => t.teacherGroup === 'SUBJECT')?.id || workspace.teachers[0]?.id || '',
  );
  const [stagingDraftSubject, setStagingDraftSubject] = useState<string>('Toán');
  const [focusedGridTeacherId, setFocusedGridTeacherId] = useState<string | null>(null);

  // Block Inspector / Create Modal
  const [editorMode, setEditorMode] = useState<'CREATE' | 'EDIT' | null>(null);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [slotDraft, setSlotDraft] = useState<{
    day: DayOfWeek;
    period: SessionPeriod;
    shift: ShiftCode;
    timeRange: string;
    centerClass: string;
    groupLabel: string;
    studentIds?: string[];
    subject: string;
    teacherId: string;
    roomId: string;
    room: string;
    slotType: TimetableSlot['slotType'];
    status: TimetableSlot['status'];
    note: string;
  }>({
    day: 'T2',
    period: 'SANG',
    shift: 'CA_1',
    timeRange: '07:15–08:45',
    centerClass: 'Lớp 6A1',
    groupLabel: '',
    studentIds: undefined,
    subject: 'Toán',
    teacherId: workspace.teachers[0]?.id || '',
    roomId: workspace.rooms[0]?.id || 'room-1',
    room: workspace.rooms[0]?.name || 'Phòng 1',
    slotType: 'MAIN',
    status: 'SCHEDULED',
    note: '',
  });

  // Substitute Modal
  const [subModal, setSubModal] = useState<SubstituteSuggestion | null>(null);

  // Auto-Scheduler & 1-Click Clone Slot state
  const [autoSchedulerOpen, setAutoSchedulerOpen] = useState(false);
  const [cloneTargetDays, setCloneTargetDays] = useState<DayOfWeek[]>([]);
  const [cloningSlot, setCloningSlot] = useState(false);

  async function handleCloneSlotToDays() {
    if (!editingSlotId || cloneTargetDays.length === 0) return;
    setCloningSlot(true);
    setErrorMessage('');
    try {
      const res = await apiRequest<{
        createdSlots: TimetableSlot[];
        skipped: { day: DayOfWeek; reason: string }[];
      }>(`/api/v1/timetable/${editingSlotId}/clone`, {
        method: 'POST',
        body: JSON.stringify({
          targetDays: cloneTargetDays,
          targetPeriod: slotDraft.period,
          targetShift: slotDraft.shift,
          autoPickFreeRoom: true,
        }),
      });
      await onRefresh();
      const skipNote =
        res.skipped.length > 0
          ? ` (Bỏ qua ${res.skipped.length} ô trùng: ${res.skipped.map((s) => `${s.day}`).join(', ')})`
          : '';
      setStatusMessage(
        `Đã nhân bản thành công +${res.createdSlots.length} ca học sang ${res.createdSlots.map((c) => dayLabel(c.day)).join(', ') || '0 ngày'}${skipNote}.`,
      );
      setCloneTargetDays([]);
      setEditorMode(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể nhân bản ca học.');
    } finally {
      setCloningSlot(false);
    }
  }

  // Rooms Management State
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [roomDraft, setRoomDraft] = useState({
    code: '',
    name: '',
    campus: 'Cơ sở 1 (35 Lý Thường Kiệt)',
    capacity: 18,
    active: true,
    note: '',
  });

  // Teachers & Availability Matrix State
  const [teacherGroupTab, setTeacherGroupTab] = useState<'ALL' | TeacherGroup>('ALL');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    isTeacher
      ? workspace.user.linkedTeacherId || workspace.teachers[0]?.id || ''
      : workspace.teachers[0]?.id || '',
  );
  const [showTeacherForm, setShowTeacherForm] = useState(false);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [teacherDraft, setTeacherDraft] = useState({
    name: '',
    shortName: '',
    teacherGroup: 'SUBJECT' as TeacherGroup,
    subjects: ['Toán'] as string[],
    degree: 'Cử nhân Sư phạm',
    experienceYears: 5,
    phone: '',
    email: '',
    roomDefault: workspace.rooms[0]?.name || 'Phòng 1',
    status: 'ACTIVE' as Teacher['status'],
  });
  const [availDraft, setAvailDraft] = useState<string[] | null>(null);

  // Emergency Leave State
  const [leaveDraft, setLeaveDraft] = useState({
    teacherId: workspace.user.linkedTeacherId || workspace.teachers[0]?.id || '',
    day: 'T5' as DayOfWeek,
    dateLabel: '2026-11-26',
    period: 'SANG' as TeacherLeave['period'],
    shift: 'CA_1' as ShiftCode,
    reason: '',
    autoApprove: false,
  });

  // Personal Schedule Tab State
  const [personalPerspective, setPersonalPerspective] = useState<'STUDENT' | 'TEACHER'>(
    isTeacher ? 'TEACHER' : 'STUDENT',
  );
  const [selectedStudentId, setSelectedStudentId] = useState(workspace.students[0]?.id || '');
  const [personalTeacherId, setPersonalTeacherId] = useState(
    workspace.user.linkedTeacherId || workspace.teachers[0]?.id || '',
  );
  const [copiedZalo, setCopiedZalo] = useState(false);

  const campusCatalog = useMemo(
    () => getCampusCatalog(workspace.campuses, true),
    [workspace.campuses],
  );

  const engineCtx = useMemo(
    () => ({
      timetable: workspace.timetable,
      teachers: workspace.teachers,
      rooms: workspace.rooms,
      students: workspace.students,
      leaves: workspace.teacherLeaves,
      campuses: workspace.campuses,
    }),
    [
      workspace.timetable,
      workspace.teachers,
      workspace.rooms,
      workspace.students,
      workspace.teacherLeaves,
      workspace.campuses,
    ],
  );

  const pendingLeavesCount = useMemo(
    () => workspace.teacherLeaves.filter((l) => l.status === 'PENDING').length,
    [workspace.teacherLeaves],
  );

  const teacherMap = useMemo(() => {
    const map = new Map<string, Teacher>();
    workspace.teachers.forEach((t) => map.set(t.id, t));
    return map;
  }, [workspace.teachers]);

  const levelVis = useMemo(
    () => sanitizeLevelVisibility(workspace.levelVisibility),
    [workspace.levelVisibility],
  );
  const enforceCmsLevelFilter = levelVis.applyInCmsViews !== false && !showHiddenLevels;
  const hiddenSlotsCount = useMemo(
    () => workspace.timetable.filter((slot) => !isTimetableSlotPublished(slot, levelVis)).length,
    [workspace.timetable, levelVis],
  );

  const catalogSubjects = useMemo(
    () =>
      sanitizeSubjectCatalog(
        workspace.subjectCatalog,
        workspace.teachers.flatMap((t) => (t.teacherGroup === 'SUBJECT' ? t.subjects : [])),
      ),
    [workspace.subjectCatalog, workspace.teachers],
  );

  const mainSlotsCount = useMemo(
    () => workspace.timetable.filter((s) => s.status !== 'OFF' && isMainTimetableSlot(s)).length,
    [workspace.timetable],
  );
  const reviewSlotsCount = useMemo(
    () => workspace.timetable.filter((s) => s.status !== 'OFF' && isReviewTimetableSlot(s)).length,
    [workspace.timetable],
  );
  const allReviewSlots = useMemo(
    () => workspace.timetable.filter((s) => s.status !== 'OFF' && isReviewTimetableSlot(s)),
    [workspace.timetable],
  );

  // TKB Chính (GV Bộ môn): strictly MAIN slots
  const filteredSlots = useMemo(() => {
    return workspace.timetable.filter((slot) => {
      if (!isMainTimetableSlot(slot)) return false;
      if (enforceCmsLevelFilter && !isTimetableSlotPublished(slot, levelVis)) return false;
      if (classFilter !== 'Tất cả lớp' && slot.centerClass !== classFilter) return false;
      if (teacherFilter !== 'ALL' && slot.teacherId !== teacherFilter) return false;
      if (subjectFilter !== 'ALL' && !subjectsAreEquivalent(slot.subject, subjectFilter)) return false;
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
    subjectFilter,
    campusFilter,
  ]);

  const draggedSlot = useMemo(
    () => (draggedSlotId ? workspace.timetable.find((s) => s.id === draggedSlotId) || null : null),
    [draggedSlotId, workspace.timetable],
  );

  // Live 6-layer constraint preview inside Block Inspector / Create Modal
  const draftConstraintResult = useMemo(() => {
    if (!editorMode || slotDraft.status === 'OFF') {
      return { valid: true, hardConflicts: [], warnings: [], suggestedFreeRooms: [], roomOnlyConflict: false };
    }
    const matchedRoom = workspace.rooms.find((r) => r.id === slotDraft.roomId || r.name === slotDraft.room);
    return evaluateSlotConstraints(
      {
        id: editingSlotId || undefined,
        day: slotDraft.day,
        period: slotDraft.period,
        shift: slotDraft.shift,
        centerClass: slotDraft.centerClass,
        groupLabel: slotDraft.groupLabel.trim() || undefined,
        studentIds: slotDraft.studentIds,
        subject: slotDraft.subject,
        teacherId: slotDraft.teacherId,
        roomId: slotDraft.roomId,
        room: slotDraft.room,
        campus: resolveCampusFromRoom(matchedRoom, slotDraft.room),
        slotType: slotDraft.slotType,
        status: slotDraft.status,
      },
      {
        ...engineCtx,
        ignoreSlotIds: editingSlotId ? [editingSlotId] : [],
      },
    );
  }, [editorMode, editingSlotId, slotDraft, engineCtx, workspace.rooms]);

  const rankedDraftTeachers = useMemo(() => {
    if (!editorMode) return [];
    const matchedRoom = workspace.rooms.find((r) => r.id === slotDraft.roomId || r.name === slotDraft.room);
    return rankTeachersForSlot(
      {
        id: editingSlotId || undefined,
        day: slotDraft.day,
        period: slotDraft.period,
        shift: slotDraft.shift,
        centerClass: slotDraft.centerClass,
        subject: slotDraft.subject,
        slotType: slotDraft.slotType,
        room: slotDraft.room,
        roomId: slotDraft.roomId,
        campus: resolveCampusFromRoom(matchedRoom, slotDraft.room),
      },
      {
        ...engineCtx,
        ignoreSlotIds: editingSlotId ? [editingSlotId] : [],
      },
    );
  }, [editorMode, editingSlotId, slotDraft, engineCtx, workspace.rooms]);

  const selectedSlotTeacher = useMemo(
    () => (editorMode ? teacherMap.get(slotDraft.teacherId) || null : null),
    [editorMode, teacherMap, slotDraft.teacherId],
  );

  const selectedTeacherCoreSubjects = useMemo(
    () => (selectedSlotTeacher ? getTeacherCoreSubjects(selectedSlotTeacher) : []),
    [selectedSlotTeacher],
  );

  const isSelectedTeacherMulti = useMemo(
    () => Boolean(selectedSlotTeacher && isMultiSubjectSpecialist(selectedSlotTeacher)),
    [selectedSlotTeacher],
  );

  const selectedTeacherSubjectLoads = useMemo(() => {
    if (!selectedSlotTeacher) return new Map<string, number>();
    const breakdown = getTeacherSubjectWorkloadBreakdown(selectedSlotTeacher.id, workspace.timetable);
    const map = new Map<string, number>();
    breakdown.forEach((b) => map.set(b.subject, b.count));
    return map;
  }, [selectedSlotTeacher, workspace.timetable]);

  const slotSubjectValidation = useMemo(
    () => validateTeacherSlotSubject(selectedSlotTeacher || undefined, slotDraft.subject, slotDraft.slotType),
    [selectedSlotTeacher, slotDraft.subject, slotDraft.slotType],
  );

  async function handleAddInlineSubject() {
    const canonical = canonicalizeSubjectName(inlineNewSubject);
    if (canonical.length < 2) return;
    setAddingInlineSubject(true);
    setErrorMessage('');
    try {
      await apiRequest<{ subjects: string[]; added: string }>('/api/v1/system/subjects', {
        method: 'POST',
        body: JSON.stringify({ name: canonical }),
      });
      setSlotDraft((prev) => ({ ...prev, subject: canonical }));
      setInlineNewSubject('');
      setShowInlineNewSubject(false);
      await onRefresh();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể thêm môn học mới.');
    } finally {
      setAddingInlineSubject(false);
    }
  }

  function handleDraftTeacherChange(nextTeacherId: string) {
    const nextTeacher = teacherMap.get(nextTeacherId);
    if (!nextTeacher) {
      setSlotDraft((prev) => ({ ...prev, teacherId: nextTeacherId }));
      return;
    }
    setSlotDraft((prev) => {
      if (nextTeacher.teacherGroup === 'SUBJECT') {
        const core = getTeacherCoreSubjects(nextTeacher);
        if (prev.slotType === 'MAIN' && core.length > 0) {
          const alreadyMatches = core.some((s) => subjectsAreEquivalent(s, prev.subject));
          if (!alreadyMatches) {
            return {
              ...prev,
              teacherId: nextTeacherId,
              subject: core[0],
            };
          }
        }
        return { ...prev, teacherId: nextTeacherId };
      }
      // Nhóm 2: GV Trả bài & Kèm sát
      if (editorMode === 'CREATE' && prev.slotType === 'MAIN') {
        const isSingleCoreAcademic = catalogSubjects.some((s) => subjectsAreEquivalent(s, prev.subject));
        return {
          ...prev,
          teacherId: nextTeacherId,
          slotType: 'TRA_BAI',
          groupLabel: prev.groupLabel || 'Nhóm 1',
          subject: isSingleCoreAcademic ? 'Trả bài & Kiểm tra soạn bài' : prev.subject,
        };
      }
      return { ...prev, teacherId: nextTeacherId };
    });
  }

  const selectedTeacher = useMemo(() => {
    if (isTeacher && workspace.user.linkedTeacherId) {
      return workspace.teachers.find((t) => t.id === workspace.user.linkedTeacherId) || workspace.teachers[0];
    }
    return workspace.teachers.find((t) => t.id === selectedTeacherId) || workspace.teachers[0];
  }, [isTeacher, workspace.user.linkedTeacherId, workspace.teachers, selectedTeacherId]);

  const activeAvailSet = useMemo(() => {
    const list = availDraft ?? selectedTeacher?.availability ?? [];
    return new Set(list);
  }, [availDraft, selectedTeacher]);

  const selectedStudent = useMemo(
    () => workspace.students.find((s) => s.id === selectedStudentId) || workspace.students[0],
    [workspace.students, selectedStudentId],
  );

  const personalSlots = useMemo(() => {
    if (personalPerspective === 'TEACHER') {
      const targetTid = isTeacher ? workspace.user.linkedTeacherId || personalTeacherId : personalTeacherId;
      return workspace.timetable.filter((s) => s.teacherId === targetTid && s.status !== 'OFF');
    }
    if (!selectedStudent) return [];
    return workspace.timetable.filter((s) => {
      if (s.status === 'OFF') return false;
      if (!studentBelongsToClass(selectedStudent, s.centerClass)) return false;
      // On TKB Phụ review groups with explicit 6-7 student rosters, show ONLY the student's assigned group!
      if (Array.isArray(s.studentIds) && s.studentIds.length > 0) {
        return s.studentIds.includes(selectedStudent.id);
      }
      return true;
    });
  }, [personalPerspective, isTeacher, workspace.user.linkedTeacherId, personalTeacherId, selectedStudent, workspace.timetable]);

  function openCreateModal(preset?: {
    day?: DayOfWeek;
    period?: SessionPeriod;
    shift?: ShiftCode;
    teacherId?: string;
    roomId?: string;
    room?: string;
    slotType?: TimetableSlot['slotType'];
    subject?: string;
    centerClass?: string;
    groupLabel?: string;
  }) {
    const day = preset?.day || 'T2';
    const period = preset?.period || 'SANG';
    const shift = preset?.shift || 'CA_1';
    const slotType = preset?.slotType || 'MAIN';
    const defaultTeacher =
      (preset?.teacherId ? workspace.teachers.find((t) => t.id === preset.teacherId) : undefined) ||
      workspace.teachers.find((t) =>
        slotType === 'MAIN' ? t.teacherGroup === 'SUBJECT' : t.teacherGroup === 'TUTOR_REVIEW',
      ) ||
      workspace.teachers[0];
    const activeRoom =
      workspace.rooms.find((r) => (preset?.roomId && r.id === preset.roomId) || (preset?.room && r.name === preset.room)) ||
      workspace.rooms.find((r) => r.active) ||
      workspace.rooms[0];
    setEditorMode('CREATE');
    setEditingSlotId(null);
    setSlotDraft({
      day,
      period,
      shift,
      timeRange: getTimeRangeForShift(period, shift),
      centerClass: preset?.centerClass || (classFilter !== 'Tất cả lớp' ? classFilter : 'Lớp 6A1'),
      groupLabel: preset?.groupLabel || (slotType !== 'MAIN' ? 'Nhóm 1' : ''),
      studentIds: undefined,
      subject:
        preset?.subject ||
        (slotType === 'MAIN'
          ? (defaultTeacher && getTeacherCoreSubjects(defaultTeacher)[0]) || 'Toán'
          : 'Trả bài & Kiểm tra soạn bài'),
      teacherId: defaultTeacher?.id || '',
      roomId: activeRoom?.id || '',
      room: activeRoom?.name || 'Phòng 1',
      slotType,
      status: 'SCHEDULED',
      note: '',
    });
  }

  function openEditModal(slot: TimetableSlot) {
    if (!canEdit) return;
    const matchedRoom = workspace.rooms.find((r) => r.id === slot.roomId || r.name === slot.room);
    setEditorMode('EDIT');
    setEditingSlotId(slot.id);
    setSlotDraft({
      day: slot.day,
      period: slot.period,
      shift: slot.shift,
      timeRange: slot.timeRange || getTimeRangeForShift(slot.period, slot.shift),
      centerClass: slot.centerClass,
      groupLabel: slot.groupLabel || '',
      studentIds: slot.studentIds,
      subject: slot.subject,
      teacherId: slot.teacherId,
      roomId: matchedRoom?.id || slot.roomId || '',
      room: matchedRoom?.name || slot.room,
      slotType: slot.slotType,
      status: slot.status,
      note: slot.note || '',
    });
  }

  async function handleSaveSlot(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      if (editorMode === 'CREATE') {
        await apiRequest('/api/v1/timetable', {
          method: 'POST',
          body: JSON.stringify(slotDraft),
        });
        setStatusMessage('Đã thêm ca học mới và kiểm duyệt đủ 6 lớp chống xung đột.');
      } else if (editorMode === 'EDIT' && editingSlotId) {
        await apiRequest(`/api/v1/timetable/${editingSlotId}`, {
          method: 'PATCH',
          body: JSON.stringify(slotDraft),
        });
        setStatusMessage('Đã cập nhật thông tin block ca học trên Thời khóa biểu động.');
      }
      setEditorMode(null);
      setEditingSlotId(null);
      await onRefresh();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể lưu ca học do xung đột ràng buộc.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSlot(slotId: string) {
    setBusy(true);
    setErrorMessage('');
    try {
      await apiRequest(`/api/v1/timetable/${slotId}`, { method: 'DELETE' });
      setEditorMode(null);
      setEditingSlotId(null);
      await onRefresh();
      setStatusMessage('Đã xóa block ca học khỏi Thời khóa biểu.');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể xóa ca học.');
    } finally {
      setBusy(false);
    }
  }

  // Drag & Drop handlers
  async function executeMoveOrSwap(payload: {
    slotId: string;
    targetDay: DayOfWeek;
    targetPeriod: SessionPeriod;
    targetShift: ShiftCode;
    swapWithSlotId?: string;
  }) {
    setBusy(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await apiRequest<{
        mode: string;
        previousSnapshots: TimetableSlot[];
        autoRoom?: Room;
      }>('/api/v1/timetable/move-or-swap', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setUndoSnapshots(res.previousSnapshots);
      if (res.mode === 'SWAP') {
        setUndoLabel('Vừa hoán đổi 2 chiều giữa 2 ca học.');
        setStatusMessage('Đã hoán đổi 2 chiều thành công (không trùng giáo viên, phòng, học sinh hay lịch nghỉ).');
      } else if (res.mode === 'MOVE_AUTO_ROOM' && res.autoRoom) {
        setUndoLabel(`Đã chuyển ca và tự động đổi sang ${res.autoRoom.name}.`);
        setStatusMessage(`Đã di chuyển ca học và tự động xếp vào ${res.autoRoom.name} đang trống.`);
      } else {
        setUndoLabel('Đã di chuyển ca học sang khung giờ mới.');
        setStatusMessage('Đã di chuyển ca học sang khung giờ mới an toàn.');
      }
      setSwapConfirm(null);
      await onRefresh();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể di chuyển hoặc hoán đổi ca học.');
    } finally {
      setBusy(false);
      setDraggedSlotId(null);
      setHoverCellKey(null);
      setHoverTargetSlotId(null);
    }
  }

  async function handleUndoMoveOrSwap() {
    if (!undoSnapshots || undoSnapshots.length === 0) return;
    setBusy(true);
    setErrorMessage('');
    try {
      await apiRequest('/api/v1/timetable/move-or-swap', {
        method: 'POST',
        body: JSON.stringify({ restoreSlots: undoSnapshots }),
      });
      setUndoSnapshots(null);
      setUndoLabel('');
      await onRefresh();
      setStatusMessage('Đã hoàn tác (Undo) thao tác kéo-thả gần nhất.');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể hoàn tác.');
    } finally {
      setBusy(false);
    }
  }

  // Outside-timetable staging blocks (Custom + Quick Subject-Teacher blocks for instant drag-and-drop)
  const allOutsideStagingBlocks = useMemo<OutsideStagingBlock[]>(() => {
    const defaultClass =
      classFilter !== 'Tất cả lớp'
        ? classFilter
        : stagingDraftClass || (CLASS_OPTIONS.find((c) => c !== 'Tất cả lớp') || 'Lớp 9A1');
    const activeRoom = workspace.rooms.find((r) => r.active) || workspace.rooms[0];
    const autoBlocks: OutsideStagingBlock[] = workspace.teachers
      .filter((t) => t.teacherGroup === 'SUBJECT')
      .slice(0, 12)
      .map((t) => {
        const core = getTeacherCoreSubjects(t);
        const subj = core[0] || t.subjects[0] || 'Toán';
        return {
          id: `auto-stg-${t.id}`,
          teacherId: t.id,
          teacherName: t.shortName,
          subject: subj,
          centerClass: defaultClass,
          roomId: activeRoom?.id || '',
          roomName: activeRoom?.name || 'Phòng 1',
          isCustom: false,
        };
      });
    return [...customStagingBlocks, ...autoBlocks];
  }, [customStagingBlocks, workspace.teachers, workspace.rooms, classFilter, stagingDraftClass, CLASS_OPTIONS]);

  const activeStagingBlock = useMemo<OutsideStagingBlock | null>(() => {
    const targetId = draggedStagingBlockId || selectedStagingBlockId;
    if (!targetId) return null;
    return allOutsideStagingBlocks.find((b) => b.id === targetId) || null;
  }, [draggedStagingBlockId, selectedStagingBlockId, allOutsideStagingBlocks]);

  const activeGuideTeacher = useMemo<Teacher | null>(() => {
    if (activeStagingBlock) {
      return teacherMap.get(activeStagingBlock.teacherId) || null;
    }
    if (focusedGridTeacherId) {
      return teacherMap.get(focusedGridTeacherId) || null;
    }
    return null;
  }, [activeStagingBlock, focusedGridTeacherId, teacherMap]);

  async function placeStagingBlockAtCell(
    block: OutsideStagingBlock,
    day: DayOfWeek,
    period: SessionPeriod,
    shift: ShiftCode,
  ) {
    if (!canEdit) return;
    const teacher = teacherMap.get(block.teacherId);
    if (!teacher) return;

    const teacherEval = evaluateTeacherCellAvailability({
      teacher,
      day,
      period,
      shift,
      timetable: workspace.timetable,
      teacherLeaves: workspace.teacherLeaves,
    });
    if (teacherEval.status !== 'FREE') {
      setErrorMessage(`${teacher.shortName} không rảnh ca này: ${teacherEval.detail}`);
      return;
    }

    // Pick preferred room or auto-pick first available active room in that shift
    const occupiedRoomIds = new Set(
      workspace.timetable
        .filter((s) => s.status !== 'OFF' && s.day === day && s.period === period && s.shift === shift)
        .map((s) => s.roomId || s.room),
    );
    const chosenRoom =
      workspace.rooms.find(
        (r) => r.active && (r.id === block.roomId || r.name === block.roomName) && !occupiedRoomIds.has(r.id) && !occupiedRoomIds.has(r.name),
      ) ||
      workspace.rooms.find((r) => r.active && !occupiedRoomIds.has(r.id) && !occupiedRoomIds.has(r.name)) ||
      workspace.rooms[0];

    setBusy(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await apiRequest('/api/v1/timetable', {
        method: 'POST',
        body: JSON.stringify({
          day,
          period,
          shift,
          timeRange: getTimeRangeForShift(period, shift),
          centerClass: block.centerClass,
          subject: block.subject,
          teacherId: block.teacherId,
          roomId: chosenRoom?.id || block.roomId,
          room: chosenRoom?.name || block.roomName,
          slotType: 'MAIN',
          status: 'SCHEDULED',
          note: '',
        }),
      });
      if (block.isCustom) {
        setCustomStagingBlocks((prev) => prev.filter((x) => x.id !== block.id));
        if (selectedStagingBlockId === block.id) setSelectedStagingBlockId(null);
      }
      setStatusMessage(
        `Đã xếp nhanh ca ${block.subject} (${block.centerClass}) cho ${block.teacherName} vào ${day} · ${getTimeRangeForShift(period, shift)} (${chosenRoom?.name || block.roomName}).`,
      );
      await onRefresh();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể xếp ca học vào ô này do xung đột lịch.');
    } finally {
      setBusy(false);
      setDraggedStagingBlockId(null);
      setHoverCellKey(null);
    }
  }

  function handleDropOnCell(day: DayOfWeek, period: SessionPeriod, shift: ShiftCode) {
    if (!canEdit) return;
    setHoverCellKey(null);
    setHoverTargetSlotId(null);
    if (draggedStagingBlockId) {
      const stg = allOutsideStagingBlocks.find((b) => b.id === draggedStagingBlockId);
      setDraggedStagingBlockId(null);
      if (stg) {
        void placeStagingBlockAtCell(stg, day, period, shift);
      }
      return;
    }
    if (!draggedSlot) return;
    if (draggedSlot.day === day && draggedSlot.period === period && draggedSlot.shift === shift) {
      setDraggedSlotId(null);
      return;
    }
    const evalRes = evaluateMoveOrSwap(draggedSlot, { day, period, shift }, null, engineCtx);
    if (!evalRes.valid) {
      setErrorMessage(evalRes.reasons[0] || 'Ô đích vi phạm ràng buộc lịch học.');
      setDraggedSlotId(null);
      return;
    }
    executeMoveOrSwap({
      slotId: draggedSlot.id,
      targetDay: day,
      targetPeriod: period,
      targetShift: shift,
    });
  }

  function handleDropOnBlock(e: React.DragEvent, targetSlot: TimetableSlot) {
    e.stopPropagation();
    if (!canEdit || !draggedSlot || draggedSlot.id === targetSlot.id) {
      setDraggedSlotId(null);
      return;
    }
    setHoverCellKey(null);
    setHoverTargetSlotId(null);
    const evalRes = evaluateMoveOrSwap(
      draggedSlot,
      { day: targetSlot.day, period: targetSlot.period, shift: targetSlot.shift },
      targetSlot,
      engineCtx,
    );
    if (!evalRes.valid) {
      setErrorMessage(evalRes.reasons[0] || 'Không thể hoán đổi 2 chiều do xung đột ràng buộc.');
      setDraggedSlotId(null);
      return;
    }
    setSwapConfirm({ source: draggedSlot, target: targetSlot, evaluation: evalRes });
    setDraggedSlotId(null);
  }

  // Substitute Workflow
  async function handleOpenSubstitute(slot: TimetableSlot) {
    setBusy(true);
    setErrorMessage('');
    try {
      const res = await apiRequest<SubstituteSuggestion>(
        `/api/v1/timetable/${slot.id}/suggest-substitute`,
        { method: 'POST' },
      );
      setSubModal(res);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể gợi ý giáo viên dạy thay.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApplySubstitute(payload: { newTeacherId?: string; action?: string }) {
    if (!subModal) return;
    setBusy(true);
    setErrorMessage('');
    try {
      await apiRequest(`/api/v1/timetable/${subModal.slot.id}/substitute`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setSubModal(null);
      await onRefresh();
      setStatusMessage('Đã phân công giáo viên dạy thay / đổi ca và đồng bộ thông báo tới lớp.');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể phân công dạy thay.');
    } finally {
      setBusy(false);
    }
  }

  // Rooms CRUD
  async function handleSaveRoom(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMessage('');
    try {
      if (editingRoomId) {
        await apiRequest(`/api/v1/rooms/${editingRoomId}`, {
          method: 'PATCH',
          body: JSON.stringify(roomDraft),
        });
        setStatusMessage(`Đã cập nhật thông tin ${roomDraft.name}.`);
      } else {
        await apiRequest('/api/v1/rooms', {
          method: 'POST',
          body: JSON.stringify(roomDraft),
        });
        setStatusMessage(`Đã thêm phòng học mới ${roomDraft.name} (${roomDraft.code}).`);
      }
      setEditingRoomId(null);
      setRoomDraft({
        code: '',
        name: '',
        campus: 'Cơ sở 1 (35 Lý Thường Kiệt)',
        capacity: 18,
        active: true,
        note: '',
      });
      await onRefresh();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể lưu phòng học.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleRoomActive(room: Room) {
    setBusy(true);
    setErrorMessage('');
    try {
      await apiRequest(`/api/v1/rooms/${room.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !room.active }),
      });
      await onRefresh();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể đổi trạng thái phòng.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRoom(room: Room) {
    setBusy(true);
    setErrorMessage('');
    try {
      await apiRequest(`/api/v1/rooms/${room.id}`, { method: 'DELETE' });
      await onRefresh();
      setStatusMessage(`Đã xóa ${room.name}.`);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể xóa phòng đang có lịch.');
    } finally {
      setBusy(false);
    }
  }

  // Teachers CRUD & Availability
  function startNewTeacher() {
    setEditingTeacherId(null);
    setTeacherDraft({
      name: '',
      shortName: '',
      teacherGroup: 'SUBJECT',
      subjects: ['Toán'],
      degree: 'Cử nhân Sư phạm',
      experienceYears: 5,
      phone: '',
      email: '',
      roomDefault: workspace.rooms[0]?.name || 'Phòng 1',
      status: 'ACTIVE',
    });
    setShowTeacherForm(true);
  }

  function startEditTeacher(t: Teacher) {
    setEditingTeacherId(t.id);
    setTeacherDraft({
      name: t.name,
      shortName: t.shortName,
      teacherGroup: t.teacherGroup,
      subjects: t.teacherGroup === 'TUTOR_REVIEW' ? ['Hỗ trợ nhiều môn'] : getTeacherCoreSubjects(t),
      degree: t.degree,
      experienceYears: t.experienceYears,
      phone: t.phone || '',
      email: t.email || '',
      roomDefault: t.roomDefault,
      status: t.status,
    });
    setShowTeacherForm(true);
  }

  async function handleSaveTeacher(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMessage('');
    try {
      const normalizedSubjects =
        teacherDraft.teacherGroup === 'TUTOR_REVIEW'
          ? ['Hỗ trợ nhiều môn']
          : teacherDraft.subjects.length > 0
            ? teacherDraft.subjects
            : ['Toán'];
      const payload = {
        name: teacherDraft.name,
        shortName: teacherDraft.shortName || teacherDraft.name,
        teacherGroup: teacherDraft.teacherGroup,
        subjects: normalizedSubjects,
        multiSubjectSupport: teacherDraft.teacherGroup === 'TUTOR_REVIEW',
        degree: teacherDraft.degree,
        experienceYears: Number(teacherDraft.experienceYears) || 0,
        phone: teacherDraft.phone,
        email: teacherDraft.email,
        roomDefault: teacherDraft.roomDefault,
        status: teacherDraft.status,
      };
      if (editingTeacherId) {
        await apiRequest(`/api/v1/teachers/${editingTeacherId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setStatusMessage(`Đã cập nhật hồ sơ giáo viên ${payload.name}.`);
      } else {
        const res = await apiRequest<{ teacher: Teacher }>('/api/v1/teachers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSelectedTeacherId(res.teacher.id);
        setStatusMessage(`Đã thêm giáo viên ${res.teacher.name}.`);
      }
      setShowTeacherForm(false);
      setEditingTeacherId(null);
      await onRefresh();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể lưu hồ sơ giáo viên.');
    } finally {
      setBusy(false);
    }
  }

  function toggleAvailabilityCell(key: string) {
    const next = new Set(activeAvailSet);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setAvailDraft(Array.from(next));
  }

  async function handleSaveAvailability() {
    if (!selectedTeacher) return;
    setBusy(true);
    setErrorMessage('');
    try {
      await apiRequest(`/api/v1/teachers/${selectedTeacher.id}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ availability: Array.from(activeAvailSet) }),
      });
      setAvailDraft(null);
      await onRefresh();
      setStatusMessage(`Đã lưu khung giờ có thể dạy của ${selectedTeacher.shortName}.`);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể lưu lịch rảnh.');
    } finally {
      setBusy(false);
    }
  }

  // Emergency Leave handlers
  async function handleSubmitLeave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMessage('');
    try {
      const res = await apiRequest<{ leave: TeacherLeave; affectedCount: number }>('/api/v1/teacher-leaves', {
        method: 'POST',
        body: JSON.stringify({
          teacherId: canEdit ? leaveDraft.teacherId : workspace.user.linkedTeacherId,
          day: leaveDraft.day,
          dateLabel: leaveDraft.dateLabel,
          period: leaveDraft.period,
          shift: leaveDraft.period === 'ALL' ? undefined : leaveDraft.shift,
          reason: leaveDraft.reason,
          autoApprove: canEdit && leaveDraft.autoApprove,
        }),
      });
      setLeaveDraft((prev) => ({ ...prev, reason: '' }));
      await onRefresh();
      setStatusMessage(
        `Đã ghi nhận báo nghỉ của ${res.leave.teacherName} (${res.affectedCount} ca trên TKB cần lưu ý).`,
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể gửi đơn xin nghỉ.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewLeave(leaveId: string, status: 'APPROVED' | 'REJECTED') {
    setBusy(true);
    setErrorMessage('');
    try {
      await apiRequest(`/api/v1/teacher-leaves/${leaveId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
      setStatusMessage(
        status === 'APPROVED'
          ? 'Đã duyệt đơn nghỉ và đánh dấu đỏ các ca cần bố trí giáo viên dạy thay trên TKB.'
          : 'Đã từ chối đơn xin nghỉ.',
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể cập nhật đơn nghỉ.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteLeave(leaveId: string) {
    setBusy(true);
    setErrorMessage('');
    try {
      await apiRequest(`/api/v1/teacher-leaves/${leaveId}`, { method: 'DELETE' });
      await onRefresh();
      setStatusMessage('Đã hủy đơn xin nghỉ.');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể hủy đơn nghỉ.');
    } finally {
      setBusy(false);
    }
  }

  // Smart Leave Resolution Panel (Ranked Substitutes + 1-Click Parent Cancellation Notice)
  const [resolvingLeaveId, setResolvingLeaveId] = useState<string | null>(null);
  const [leavePlanLoading, setLeavePlanLoading] = useState(false);
  const [leaveResolutionPlan, setLeaveResolutionPlan] = useState<{
    leaveId: string;
    affectedSlots: TimetableSlot[];
    suggestions: RankedSubstituteSuggestion[];
    cancelNotice: {
      affectedClasses: string[];
      zaloMessage: string;
      emailSubject: string;
      emailBody: string;
      parentPhones: string[];
      parentEmails: string[];
    };
  } | null>(null);
  const [dispatchedCancelNotice, setDispatchedCancelNotice] = useState<{
    leaveTeacherName: string;
    affectedClasses: string[];
    zaloMessage: string;
    emailSubject: string;
    emailBody: string;
    parentPhones: string[];
    parentEmails: string[];
  } | null>(null);
  const [copiedCancelZalo, setCopiedCancelZalo] = useState(false);

  async function handleLoadLeaveResolution(leaveId: string) {
    if (resolvingLeaveId === leaveId && leaveResolutionPlan?.leaveId === leaveId) {
      setResolvingLeaveId(null);
      return;
    }
    setResolvingLeaveId(leaveId);
    setLeavePlanLoading(true);
    setErrorMessage('');
    try {
      const data = await apiRequest<{
        affectedSlots: TimetableSlot[];
        suggestions: RankedSubstituteSuggestion[];
        cancelNotice: {
          affectedClasses: string[];
          zaloMessage: string;
          emailSubject: string;
          emailBody: string;
          parentPhones: string[];
          parentEmails: string[];
        };
      }>(`/api/v1/teacher-leaves/${leaveId}/substitutes`);
      setLeaveResolutionPlan({
        leaveId,
        affectedSlots: data.affectedSlots || [],
        suggestions: data.suggestions || [],
        cancelNotice: data.cancelNotice,
      });
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không tải được gợi ý xử lý đơn nghỉ.');
      setResolvingLeaveId(null);
    } finally {
      setLeavePlanLoading(false);
    }
  }

  async function handleAssignSubstituteForLeave(leaveId: string, substituteTeacherId: string, subName: string) {
    setBusy(true);
    setErrorMessage('');
    try {
      await apiRequest(`/api/v1/teacher-leaves/${leaveId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          action: 'ASSIGN_SUBSTITUTE',
          substituteTeacherId,
        }),
      });
      await onRefresh();
      setResolvingLeaveId(null);
      setLeaveResolutionPlan(null);
      setStatusMessage(
        `Đã duyệt đơn và phân công ${subName} dạy thay. Hệ thống đã bắn chuông báo TKB kèm bảng đối chiếu Cũ → Mới cho cả hai giáo viên.`,
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không gán được giáo viên dạy thay.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelAndNotifyParents(leave: TeacherLeave) {
    setBusy(true);
    setErrorMessage('');
    try {
      const res = await apiRequest<{
        cancelNotice?: {
          affectedClasses: string[];
          zaloMessage: string;
          emailSubject: string;
          emailBody: string;
          parentPhones: string[];
          parentEmails: string[];
        };
      }>(`/api/v1/teacher-leaves/${leave.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ action: 'CANCEL_AND_NOTIFY_PARENTS' }),
      });
      await onRefresh();
      setResolvingLeaveId(null);
      setLeaveResolutionPlan(null);
      if (res.cancelNotice) {
        setDispatchedCancelNotice({
          leaveTeacherName: leave.teacherName,
          ...res.cancelNotice,
        });
      }
      setStatusMessage(
        `Đã duyệt tạm nghỉ buổi học của ${leave.teacherName}, đẩy thông báo lên Cổng Phụ huynh/Học sinh và tạo sẵn tin nhắn Zalo/Email báo sớm.`,
      );
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể báo nghỉ buổi học.');
    } finally {
      setBusy(false);
    }
  }

  // Personal Calendar Export & Zalo copy
  async function handleExportIcs() {
    if (!selectedStudent) return;
    try {
      await downloadStudentIcs(selectedStudent.id, `TKB-NhanTri-${selectedStudent.code}.ics`);
      setStatusMessage(`Đã tải file Google Calendar (.ics) cho em ${selectedStudent.fullName}.`);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Lỗi xuất lịch .ics');
    }
  }

  function handleCopyPersonalZalo() {
    if (!selectedStudent) return;
    const text = buildZaloReportText(
      selectedStudent,
      workspace.scores,
      workspace.timetable,
      workspace.attendance,
    );
    navigator.clipboard?.writeText(text);
    setCopiedZalo(true);
    setTimeout(() => setCopiedZalo(false), 2500);
  }

  const activeSpecialBlocksCount = useMemo(
    () => (workspace.timetableSpecialBlocks || []).filter((b) => b.active).length,
    [workspace.timetableSpecialBlocks],
  );

  const visibleTabs: { id: SubTab; label: string; icon: React.ReactNode; badge?: number; tone?: 'MAIN' | 'REVIEW' }[] = [
    ...(canEdit
      ? [
          {
            id: 'GRID' as SubTab,
            label: `TKB Chính (GV Bộ môn · ${mainSlotsCount})`,
            icon: <Calendar className="w-3.5 h-3.5" />,
            tone: 'MAIN' as const,
          },
          {
            id: 'REVIEW_GRID' as SubTab,
            label: `TKB Phụ (Trả kiểm bài · ${reviewSlotsCount})`,
            icon: <BookOpenCheck className="w-3.5 h-3.5" />,
            tone: 'REVIEW' as const,
          },
          {
            id: 'SMART_ADVISOR' as SubTab,
            label: 'Trợ lý Xếp lịch & Chia nhóm',
            icon: <Sparkles className="w-3.5 h-3.5" />,
          },
          {
            id: 'SPECIAL_BLOCKS' as SubTab,
            label: 'Block Đặc biệt (NGHỈ / PHỤ ĐẠO)',
            icon: <Layers className="w-3.5 h-3.5" />,
            badge: activeSpecialBlocksCount > 0 ? activeSpecialBlocksCount : undefined,
          },
          {
            id: 'ROOMS' as SubTab,
            label: `Phòng học (${workspace.rooms.length})`,
            icon: <Building2 className="w-3.5 h-3.5" />,
          },
          {
            id: 'SCHOOL_SCHEDULES' as SubTab,
            label: `TKB Chính khóa HS (${workspace.students.length})`,
            icon: <BookOpenCheck className="w-3.5 h-3.5" />,
          },
        ]
      : []),
    ...(canEdit || isTeacher
      ? [
          {
            id: 'TEACHERS' as SubTab,
            label: canEdit ? `Giáo viên & Lịch rảnh (${workspace.teachers.length})` : 'Lịch rảnh của tôi',
            icon: <Users className="w-3.5 h-3.5" />,
          },
          {
            id: 'LEAVES' as SubTab,
            label: canEdit ? 'Đơn xin nghỉ' : 'Xin nghỉ đột xuất',
            icon: <CalendarOff className="w-3.5 h-3.5" />,
            badge: pendingLeavesCount > 0 ? pendingLeavesCount : undefined,
          },
        ]
      : []),
    {
      id: 'PERSONAL' as SubTab,
      label: isTeacher ? 'Lịch dạy của tôi' : 'TKB Cá nhân & Bù TD',
      icon: <Clock className="w-3.5 h-3.5" />,
    },
  ];

  const displayedTeachers = useMemo(() => {
    if (isTeacher && workspace.user.linkedTeacherId) {
      return workspace.teachers.filter((t) => t.id === workspace.user.linkedTeacherId);
    }
    return workspace.teachers.filter((t) => teacherGroupTab === 'ALL' || t.teacherGroup === teacherGroupTab);
  }, [isTeacher, workspace.user.linkedTeacherId, workspace.teachers, teacherGroupTab]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            Thời khóa biểu động, Phòng học &amp; Điều phối Giáo viên
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {canEdit
              ? 'Tách bạch TKB Chính (GV Bộ môn) & TKB Phụ (Trả kiểm bài · chia 3 nhóm 6–7 HS), kiểm duyệt 6 lớp chống trùng & loại trừ 2 chiều.'
              : isTeacher
                ? 'Xem lịch dạy cá nhân, đăng ký khung giờ rảnh hàng tuần và gửi đơn xin nghỉ đột xuất tới Quản lý.'
                : 'Thời khóa biểu cá nhân hóa đồng bộ trực tiếp từ hệ thống điều phối Nhân Trí.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => setAutoSchedulerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg whitespace-nowrap cursor-pointer"
              >
                <Wand2 className="w-4 h-4" />
                <span>Xếp TKB Tự động</span>
              </button>
              <button
                type="button"
                onClick={() => setSmartImportEntity('TIMETABLE')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-950 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-blue-900" />
                <span>Nhập TKB (Zalo / Excel / AI)</span>
              </button>
              <button
                type="button"
                onClick={() => setPdfDispatchOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-950 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-4 h-4 text-amber-700" />
                <span>Xuất &amp; Gửi PDF Cá nhân hóa</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingSpecialBlockId(null);
                  setActiveTab('SPECIAL_BLOCKS');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-950 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg whitespace-nowrap cursor-pointer"
              >
                <Layers className="w-4 h-4 text-red-700" />
                <span>Chèn Block NGHỈ / PHỤ ĐẠO</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'REVIEW_GRID') {
                    setReviewSplitModalSignal((n) => n + 1);
                  } else {
                    openCreateModal({ slotType: 'MAIN' });
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white rounded-lg whitespace-nowrap cursor-pointer ${
                  activeTab === 'REVIEW_GRID'
                    ? 'bg-teal-800 hover:bg-teal-700'
                    : 'bg-blue-900 hover:bg-blue-800'
                }`}
              >
                {activeTab === 'REVIEW_GRID' ? (
                  <>
                    <Layers className="w-4 h-4" />
                    <span>Chia nhóm Trả kiểm bài</span>
                  </>
                ) : (
                  <>
                    <CalendarPlus className="w-4 h-4" />
                    <span>Thêm ca Chính khóa</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3">
        {visibleTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const isReviewTab = tab.tone === 'REVIEW';
          const tabStyle = isActive
            ? isReviewTab
              ? 'bg-teal-800 text-white border border-teal-800'
              : 'bg-blue-900 text-white border border-blue-900'
            : isReviewTab
              ? 'bg-teal-50/70 border border-teal-300 text-teal-950 hover:bg-teal-100/70'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50';
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setErrorMessage('');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${tabStyle}`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`ml-1 font-mono-num text-[11px] font-bold ${
                    isActive ? 'text-amber-200' : 'text-red-700'
                  }`}
                >
                  ({tab.badge})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Status / Error / Undo Banners */}
      {undoSnapshots && canEdit && (
        <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-lg text-xs text-amber-950 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <ArrowLeftRight className="w-4 h-4 text-amber-800 shrink-0" />
            <span>{undoLabel}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleUndoMoveOrSwap}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-amber-800 hover:bg-amber-700 rounded-md cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Hoàn tác (Undo)</span>
            </button>
            <button
              type="button"
              onClick={() => setUndoSnapshots(null)}
              className="text-amber-800 hover:text-amber-950 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-900 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </span>
          <button type="button" onClick={() => setStatusMessage('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <InlineErrorAlert
        message={errorMessage || null}
        onRequestRelogin={onRequestRelogin}
        onDismiss={() => setErrorMessage('')}
      />

      {canEdit && (classFilter !== 'Tất cả lớp' || teacherFilter !== 'ALL') && (
        <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-xs text-blue-950 flex flex-wrap items-center justify-between gap-2">
          <span>
            Đang lọc Thời khóa biểu theo:{' '}
            {classFilter !== 'Tất cả lớp' && <strong>{classFilter}</strong>}
            {teacherFilter !== 'ALL' && (
              <strong>
                {workspace.teachers.find((t) => t.id === teacherFilter)?.name || teacherFilter}
              </strong>
            )}
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {teacherFilter !== 'ALL' && onOpenDrawer && (
              <button
                type="button"
                onClick={() => onOpenDrawer({ type: 'TEACHER', id: teacherFilter })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-300 bg-white font-semibold text-blue-950 hover:bg-blue-100 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                Sửa nhanh hồ sơ GV
              </button>
            )}
            {classFilter !== 'Tất cả lớp' && onCrossNavigate && (
              <button
                type="button"
                onClick={() => onCrossNavigate({ tab: 'students', classFilter })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-300 bg-white font-semibold text-blue-950 hover:bg-blue-100 cursor-pointer"
              >
                <Users className="w-3 h-3" />
                Danh sách HS {classFilter}
              </button>
            )}
            {teacherFilter !== 'ALL' && onCrossNavigate && (
              <button
                type="button"
                onClick={() => onCrossNavigate({ tab: 'students', teacherId: teacherFilter })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-300 bg-white font-semibold text-blue-950 hover:bg-blue-100 cursor-pointer"
              >
                <Users className="w-3 h-3" />
                HS giáo viên phụ trách
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setClassFilter('Tất cả lớp');
                setTeacherFilter('ALL');
              }}
              className="px-2.5 py-1 rounded-lg bg-blue-900 text-white font-semibold hover:bg-blue-800 cursor-pointer"
            >
              Xem toàn bộ TKB
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: TKB CHÍNH — GIÁO VIÊN BỘ MÔN (MAIN SUBJECT TIMETABLE)          */}
      {/* ===================================================================== */}
      {activeTab === 'GRID' && canEdit && (
        <div className="space-y-4">
          {/* Main Timetable Identity Strip */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-950">
                <Calendar className="w-4 h-4 text-blue-800 shrink-0" />
                <span>Thời khóa biểu Chính — Học chính môn (Nhóm 1: Giáo viên Bộ môn)</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Quản lý các ca học chính khóa (Toán, Vật Lý, Hóa Học, Tiếng Anh, Ngữ Văn, Sinh Học...). Tự động khóa chéo với TKB Phụ: lớp đang có nhóm Trả kiểm bài ca nào sẽ bị chặn xếp ca Bộ môn trùng ca đó.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('REVIEW_GRID')}
              className="min-h-[38px] px-3.5 py-2 rounded-lg bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap self-start lg:self-center cursor-pointer"
            >
              <BookOpenCheck className="w-4 h-4" />
              <span>Mở TKB Phụ · Trả kiểm bài ({reviewSlotsCount} nhóm)</span>
            </button>
          </div>

          {pendingLeavesCount > 0 && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs text-red-900">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                <span>
                  Có <strong className="font-mono-num">{pendingLeavesCount}</strong> đơn báo nghỉ đột xuất đang chờ duyệt. Các block bị ảnh hưởng được đánh dấu đỏ ngay trên lưới.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('LEAVES')}
                className="px-3 py-1.5 font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer whitespace-nowrap"
              >
                Mở duyệt nghỉ &amp; Xếp dạy thay
              </button>
            </div>
          )}

          {/* Filter & Drag Legend Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-medium text-slate-600">Lớp:</span>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="h-8 px-2.5 border border-slate-300 rounded-lg text-slate-900 bg-white"
              >
                {CLASS_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {hiddenSlotsCount > 0 && levelVis.applyInCmsViews !== false && (
              <button
                type="button"
                onClick={() => setShowHiddenLevels((v) => !v)}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  showHiddenLevels
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {showHiddenLevels ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>
                  {showHiddenLevels
                    ? `Đang hiện cả ${hiddenSlotsCount} ca thuộc cấp tạm ẩn`
                    : `Hiện cả ${hiddenSlotsCount} ca thuộc cấp đang tạm ẩn`}
                </span>
              </button>
            )}

            <div className="flex items-center gap-2 text-xs">
              <span className="font-medium text-slate-600">Môn học:</span>
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="h-8 px-2.5 border border-slate-300 rounded-lg text-slate-900 bg-white"
              >
                <option value="ALL">Tất cả môn học</option>
                {catalogSubjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="font-medium text-slate-600">Cơ sở:</span>
              <select
                value={campusFilter}
                onChange={(e) => setCampusFilter(e.target.value as 'ALL' | CampusCode)}
                className="h-8 px-2.5 border border-slate-300 rounded-lg text-slate-900 bg-white"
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
              <span className="font-medium text-slate-600">GV Bộ môn:</span>
              <select
                value={teacherFilter}
                onChange={(e) => setTeacherFilter(e.target.value)}
                className="h-8 px-2.5 border border-slate-300 rounded-lg text-slate-900 bg-white"
              >
                <option value="ALL">Tất cả GV Bộ môn</option>
                {workspace.teachers
                  .filter((t) => t.teacherGroup === 'SUBJECT')
                  .map((t) => {
                    const core = getTeacherCoreSubjects(t);
                    return (
                      <option key={t.id} value={t.id}>
                        {t.shortName} ·{' '}
                        {core.length > 1 ? `Đa môn (${core.join(', ')})` : core[0] || 'Bộ môn'}
                      </option>
                    );
                  })}
              </select>
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
              <button
                type="button"
                onClick={() => setShowStagingTray((v) => !v)}
                className="min-h-[32px] px-2.5 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                {showStagingTray ? 'Ẩn khay khối ngoài TKB' : 'Mở khay khối ngoài TKB (Kéo thả)'}
              </button>
              <span>Kéo block sang ô trống để dời · Chọn khối ngoài TKB để hiện khung rảnh GV</span>
            </div>
          </div>

          {/* Outside-Timetable Staging Blocks Tray: Select to highlight Teacher Free Frames on Grid & Drag-and-Drop */}
          {showStagingTray && (
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-100">
                <div>
                  <p className="text-xs font-bold text-slate-950">
                    Khay khối ngoài Thời khóa biểu — Chọn 1 khối để sáng khung lịch rảnh GV ngay trên lưới &amp; kéo thả xếp ca
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Bấm chọn một khối bên dưới (hoặc kéo trực tiếp vào bảng TKB) để nhìn toàn bộ ô xanh lá GV đang rảnh, không cần thoát ra chuyển tab xem lại.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <select
                    value={stagingDraftClass}
                    onChange={(e) => setStagingDraftClass(e.target.value)}
                    className="h-8 px-2 border border-slate-300 rounded-lg bg-white text-xs"
                  >
                    {CLASS_OPTIONS.filter((c) => c !== 'Tất cả lớp').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={stagingDraftTeacherId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setStagingDraftTeacherId(nextId);
                      const t = teacherMap.get(nextId);
                      if (t) {
                        const core = getTeacherCoreSubjects(t);
                        if (core[0]) setStagingDraftSubject(core[0]);
                      }
                    }}
                    className="h-8 px-2 border border-slate-300 rounded-lg bg-white text-xs"
                  >
                    {workspace.teachers
                      .filter((t) => t.teacherGroup === 'SUBJECT')
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.shortName}
                        </option>
                      ))}
                  </select>
                  <input
                    type="text"
                    value={stagingDraftSubject}
                    onChange={(e) => setStagingDraftSubject(e.target.value)}
                    placeholder="Môn học"
                    className="h-8 w-24 px-2 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const t = teacherMap.get(stagingDraftTeacherId);
                      if (!t) return;
                      const room = workspace.rooms.find((r) => r.active) || workspace.rooms[0];
                      const newId = `custom-stg-${Date.now().toString(36)}`;
                      setCustomStagingBlocks((prev) => [
                        {
                          id: newId,
                          teacherId: t.id,
                          teacherName: t.shortName,
                          subject: stagingDraftSubject.trim() || getTeacherCoreSubjects(t)[0] || 'Toán',
                          centerClass: stagingDraftClass,
                          roomId: room?.id || '',
                          roomName: room?.name || 'Phòng 1',
                          isCustom: true,
                        },
                        ...prev,
                      ]);
                      setSelectedStagingBlockId(newId);
                      setFocusedGridTeacherId(null);
                    }}
                    className="h-8 px-3 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    + Tạo khối chờ xếp
                  </button>
                </div>
              </div>

              <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
                {allOutsideStagingBlocks.map((blk) => {
                  const t = teacherMap.get(blk.teacherId);
                  let freeSlots = 0;
                  if (t) {
                    for (const r of SHIFT_ROWS) {
                      for (const d of DAYS) {
                        if (
                          evaluateTeacherCellAvailability({
                            teacher: t,
                            day: d.code,
                            period: r.period,
                            shift: r.shift,
                            timetable: workspace.timetable,
                            teacherLeaves: workspace.teacherLeaves,
                          }).status === 'FREE'
                        ) {
                          freeSlots += 1;
                        }
                      }
                    }
                  }
                  const isSelected = selectedStagingBlockId === blk.id;
                  return (
                    <div
                      key={blk.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'copy';
                        e.dataTransfer.setData('text/plain', blk.id);
                        setDraggedStagingBlockId(blk.id);
                        setSelectedStagingBlockId(blk.id);
                        setFocusedGridTeacherId(null);
                      }}
                      onDragEnd={() => {
                        setDraggedStagingBlockId(null);
                        setHoverCellKey(null);
                      }}
                      onClick={() => {
                        setSelectedStagingBlockId((prev) => (prev === blk.id ? null : blk.id));
                        setFocusedGridTeacherId(null);
                      }}
                      className={`min-w-[185px] max-w-[220px] p-2.5 rounded-lg border transition-all cursor-grab active:cursor-grabbing select-none shrink-0 ${
                        isSelected
                          ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-400'
                          : 'bg-slate-50/80 border-slate-200 hover:border-blue-400 hover:bg-blue-50/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-bold text-slate-950 truncate">{blk.teacherName}</span>
                        <span className="font-mono-num font-bold text-emerald-800 shrink-0">
                          {freeSlots} ô rảnh
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-blue-950 truncate mt-0.5">
                        {blk.subject} · {blk.centerClass}
                      </p>
                      <div className="flex items-center justify-between gap-1 mt-1 text-[10px] text-slate-500">
                        <span>{isSelected ? 'Đang soi khung rảnh' : 'Bấm soi / Kéo vào TKB'}</span>
                        {blk.isCustom && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCustomStagingBlocks((prev) => prev.filter((x) => x.id !== blk.id));
                              if (selectedStagingBlockId === blk.id) setSelectedStagingBlockId(null);
                            }}
                            className="text-red-600 hover:underline cursor-pointer"
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {activeGuideTeacher && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-300 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                  <span>
                    Đang hiển thị khung lịch rảnh trên TKB cho{' '}
                    <strong>{activeGuideTeacher.shortName}</strong>
                    {activeStagingBlock
                      ? ` (${activeStagingBlock.subject} · ${activeStagingBlock.centerClass}) — Kéo khối vào ô viền xanh lá hoặc bấm trực tiếp nút "Xếp vào đây".`
                      : ' — Các ô viền xanh lá là khung giờ GV rảnh có thể dời ca vào.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStagingBlockId(null);
                      setDraggedStagingBlockId(null);
                      setFocusedGridTeacherId(null);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-emerald-950 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    Tắt khung soi lịch
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Mobile 1-Tap Day Selector + Vertical Agenda Cards (< md) */}
          <div className="md:hidden space-y-3">
            <div
              className="grid grid-cols-6 gap-1.5 bg-white border border-slate-200 rounded-xl p-1.5 shadow-xs"
              role="tablist"
              aria-label="Chọn thứ trong tuần"
            >
              {DAYS.map((d) => {
                const count = filteredSlots.filter((s) => s.day === d.code).length;
                const active = mobileSelectedDay === d.code;
                return (
                  <button
                    key={`mob-day-${d.code}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMobileSelectedDay(d.code)}
                    className={`min-h-[48px] flex flex-col items-center justify-center rounded-lg text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#0F172A] text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>{d.short}</span>
                    <span
                      className={`text-[10px] font-mono-num font-semibold mt-0.5 ${
                        active ? 'text-blue-200' : 'text-slate-400'
                      }`}
                    >
                      {count} ca
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              {SHIFT_ROWS.map((row) => {
                const cellKey = makeShiftKey(mobileSelectedDay, row.period, row.shift);
                const cellSlots = filteredSlots.filter(
                  (s) => s.period === row.period && s.shift === row.shift && s.day === mobileSelectedDay,
                );
                const effectiveClassFilter =
                  classFilter === 'Tất cả lớp' ? undefined : classFilter;
                const cellSpecialBlocks = resolveActiveSpecialBlocksForCell(
                  workspace.timetableSpecialBlocks,
                  cellKey,
                  effectiveClassFilter,
                );
                return (
                  <div
                    key={`mob-row-${row.period}-${row.shift}`}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs"
                  >
                    <div className="px-4 py-2.5 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-900">{row.label}</p>
                        <p className="text-[11px] font-mono-num text-slate-500">{row.time}</p>
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            openCreateModal({
                              day: mobileSelectedDay,
                              period: row.period,
                              shift: row.shift,
                              slotType: 'MAIN',
                            })
                          }
                          className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 text-[11px] font-semibold text-blue-900 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Thêm ca</span>
                        </button>
                      )}
                    </div>

                    <div className="p-3 space-y-2">
                      {cellSpecialBlocks.map((sb) => (
                        <div
                          key={`mob-sb-${sb.id}`}
                          className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950"
                        >
                          <p className="font-bold">{sb.title}</p>
                          <p className="text-[11px] text-amber-800 mt-0.5">
                            {sb.targetClasses.length === 0 ? 'Toàn trung tâm' : sb.targetClasses.join(', ')}
                            {sb.subtitle ? ` · ${sb.subtitle}` : ''}
                          </p>
                        </div>
                      ))}

                      {cellSlots.length === 0 && cellSpecialBlocks.length === 0 ? (
                        <p className="text-xs text-slate-400 py-1.5 text-center">Trống lịch ca này</p>
                      ) : (
                        cellSlots.map((slot) => (
                          <button
                            key={`mob-slot-${slot.id}`}
                            type="button"
                            onClick={() => openEditModal(slot)}
                            className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-blue-300 bg-slate-50/50 active:bg-blue-50/40 transition cursor-pointer space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-blue-950 truncate">
                                {slot.centerClass}
                                {slot.groupLabel ? ` · ${slot.groupLabel}` : ''}
                              </span>
                              <span className="text-xs font-mono-num text-slate-600 shrink-0">
                                {slot.room}
                                {slot.campus ? ` (${slot.campus})` : ''}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-slate-900">
                              {slot.subject} · <span className="font-normal text-slate-600">{slot.teacherName}</span>
                            </p>
                            {slot.note && (
                              <p className="text-[11px] text-slate-500 line-clamp-1">{slot.note}</p>
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 6x6 Interactive Grid (Desktop & Tablet >= md) */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full min-w-[1060px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 font-semibold w-44 border-r border-slate-200">Buổi / Ca học</th>
                  {DAYS.map((d) => (
                    <th key={d.code} className="py-3 px-3 font-semibold border-r border-slate-200 last:border-r-0">
                      <span className="text-slate-950">{d.label}</span>
                      <span className="ml-1.5 font-mono-num text-slate-500">{d.short}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {SHIFT_ROWS.map((row) => (
                  <tr key={`${row.period}_${row.shift}`} className="align-top">
                    <td className="py-3 px-4 bg-slate-50/70 border-r border-slate-200">
                      <p className="font-bold text-slate-900">{row.label}</p>
                      <p className="font-mono-num text-slate-500 mt-0.5">{row.time}</p>
                    </td>
                    {DAYS.map((day) => {
                      const cellKey = makeShiftKey(day.code, row.period, row.shift);
                      const cellSlots = filteredSlots.filter(
                        (s) => s.period === row.period && s.shift === row.shift && s.day === day.code,
                      );
                      const effectiveClassFilter =
                        classFilter === 'Tất cả lớp' ? undefined : classFilter;
                      const cellSpecialBlocks = resolveActiveSpecialBlocksForCell(
                        workspace.timetableSpecialBlocks,
                        cellKey,
                        effectiveClassFilter,
                      );
                      const displayedSpecialBlocks = effectiveClassFilter
                        ? cellSpecialBlocks.slice(0, 1)
                        : cellSpecialBlocks;
                      const uncoveredSlots = cellSlots.filter(
                        (sl) =>
                          !resolveHighestPrioritySpecialBlock(
                            workspace.timetableSpecialBlocks,
                            cellKey,
                            sl.centerClass,
                          ),
                      );
                      const coveredCount = cellSlots.length - uncoveredSlots.length;

                      // Live cell validation while dragging OR while an outside block / teacher is selected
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

                      const guideEval = activeGuideTeacher
                        ? evaluateTeacherCellAvailability({
                            teacher: activeGuideTeacher,
                            day: day.code,
                            period: row.period,
                            shift: row.shift,
                            timetable: workspace.timetable,
                            teacherLeaves: workspace.teacherLeaves,
                          })
                        : null;
                      const stagingClassConflict =
                        activeStagingBlock &&
                        workspace.timetable.some(
                          (s) =>
                            s.status !== 'OFF' &&
                            s.day === day.code &&
                            s.period === row.period &&
                            s.shift === row.shift &&
                            s.centerClass.trim().toLowerCase() ===
                              activeStagingBlock.centerClass.trim().toLowerCase(),
                        );

                      const isHovered = hoverCellKey === cellKey;
                      const cellBg =
                        draggedSlot && cellEval
                          ? cellEval.valid
                            ? isHovered
                              ? cellEval.mode === 'MOVE_AUTO_ROOM'
                                ? 'bg-amber-100/80 ring-2 ring-inset ring-amber-400'
                                : 'bg-emerald-100/80 ring-2 ring-inset ring-emerald-500'
                              : cellEval.mode === 'MOVE_AUTO_ROOM'
                                ? 'bg-amber-50/50 ring-1 ring-inset ring-amber-300'
                                : 'bg-emerald-50/55 ring-2 ring-inset ring-emerald-400/80'
                            : isHovered
                              ? 'bg-red-100/70 ring-2 ring-inset ring-red-400'
                              : 'bg-red-50/25'
                          : guideEval
                            ? guideEval.status === 'FREE'
                              ? stagingClassConflict
                                ? 'bg-amber-50/60 ring-1 ring-inset ring-amber-400'
                                : isHovered
                                  ? 'bg-emerald-100/90 ring-2 ring-inset ring-emerald-600'
                                  : 'bg-emerald-50/75 ring-2 ring-inset ring-emerald-500'
                              : 'bg-red-50/35'
                            : day.code === 'T3' && cellSlots.length === 0 && displayedSpecialBlocks.length === 0
                              ? 'bg-slate-50/40'
                              : '';

                      const cellReviewSlotsInShift = allReviewSlots.filter(
                        (s) =>
                          s.period === row.period &&
                          s.shift === row.shift &&
                          s.day === day.code &&
                          (enforceCmsLevelFilter ? isTimetableSlotPublished(s, levelVis) : true),
                      );
                      const reviewClassCounts = new Map<string, number>();
                      for (const rs of cellReviewSlotsInShift) {
                        reviewClassCounts.set(rs.centerClass, (reviewClassCounts.get(rs.centerClass) || 0) + 1);
                      }
                      const selectedClassBusyOnReview =
                        classFilter !== 'Tất cả lớp' &&
                        cellReviewSlotsInShift.some(
                          (rs) =>
                            rs.centerClass.trim().toLowerCase() === classFilter.trim().toLowerCase() ||
                            classesShareStudents(classFilter, rs.centerClass, workspace.students).length > 0,
                        );

                      return (
                        <td
                          key={day.code}
                          onDragOver={(e) => {
                            if (!draggedSlot && !draggedStagingBlockId) return;
                            e.preventDefault();
                            if (hoverCellKey !== cellKey) setHoverCellKey(cellKey);
                          }}
                          onDragLeave={() => {
                            if (hoverCellKey === cellKey) setHoverCellKey(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            handleDropOnCell(day.code, row.period, row.shift);
                          }}
                          className={`p-2 border-r border-slate-200 last:border-r-0 space-y-2 transition-colors min-h-[82px] ${cellBg}`}
                        >
                          {draggedSlot && cellEval && (
                            <div
                              className={`text-[10px] font-semibold px-2 py-1 rounded ${
                                cellEval.valid
                                  ? cellEval.mode === 'MOVE_AUTO_ROOM'
                                    ? 'bg-amber-200/80 text-amber-950'
                                    : 'bg-emerald-200/80 text-emerald-950'
                                  : isHovered
                                    ? 'bg-red-200/80 text-red-950'
                                    : 'bg-red-100/70 text-red-900'
                              }`}
                            >
                              {cellEval.valid
                                ? cellEval.mode === 'MOVE_AUTO_ROOM' && cellEval.autoRoom
                                  ? `✓ Rảnh · Tự đổi ${cellEval.autoRoom.name}`
                                  : isHovered
                                    ? 'Thả để chuyển sang ca này'
                                    : '✓ GV rảnh · Thả vào đây'
                                : cellEval.reasons[0]}
                            </div>
                          )}

                          {!draggedSlot && guideEval && activeGuideTeacher && (
                            <div
                              className={`rounded-lg px-2 py-1.5 text-[10px] font-semibold flex items-center justify-between gap-1 ${
                                guideEval.status === 'FREE'
                                  ? stagingClassConflict
                                    ? 'bg-amber-100 text-amber-950 border border-amber-300'
                                    : 'bg-emerald-100 text-emerald-950 border border-emerald-400'
                                  : 'bg-red-100/80 text-red-900 border border-red-200'
                              }`}
                            >
                              <span className="truncate">
                                {guideEval.status === 'FREE'
                                  ? stagingClassConflict
                                    ? `GV rảnh · ${activeStagingBlock?.centerClass} đã có ca`
                                    : `✓ ${activeGuideTeacher.shortName} rảnh`
                                  : `✕ ${guideEval.shortLabel}`}
                              </span>
                              {guideEval.status === 'FREE' && activeStagingBlock && !stagingClassConflict && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void placeStagingBlockAtCell(
                                      activeStagingBlock,
                                      day.code,
                                      row.period,
                                      row.shift,
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  Xếp vào đây
                                </button>
                              )}
                            </div>
                          )}

                          {reviewClassCounts.size > 0 && (
                            <button
                              type="button"
                              onClick={() => setActiveTab('REVIEW_GRID')}
                              title="Bấm để xem các nhóm Trả kiểm bài trên TKB Phụ"
                              className="w-full text-left px-1.5 py-1 rounded bg-teal-50/80 border border-teal-200/80 text-[10px] text-teal-900 hover:bg-teal-100/70 transition-colors cursor-pointer"
                            >
                              <span className="font-semibold">Bận TKB Phụ:</span>{' '}
                              {Array.from(reviewClassCounts.entries())
                                .map(([cls, cnt]) => `${cls} (${cnt} nhóm)`)
                                .join(', ')}
                            </button>
                          )}

                          {displayedSpecialBlocks.map((sb) => {
                            const vis = getSpecialBlockVisualStyle(sb);
                            const accent = sanitizeHexColor(
                              sb.accentColor,
                              vis.containerStyle.borderColor,
                            );
                            return (
                              <button
                                key={sb.id}
                                type="button"
                                onClick={() => {
                                  setEditingSpecialBlockId(sb.id);
                                  setActiveTab('SPECIAL_BLOCKS');
                                }}
                                style={vis.containerStyle}
                                title="Bấm để chỉnh sửa Block đặc biệt này"
                                className="w-full text-left p-2.5 rounded-lg transition-transform hover:scale-[1.01] cursor-pointer space-y-1"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span
                                    style={{ color: accent }}
                                    className="text-[10px] font-bold uppercase tracking-wider truncate"
                                  >
                                    {SPECIAL_BLOCK_TYPE_LABELS[sb.blockType]}
                                  </span>
                                  <span
                                    style={{ color: accent }}
                                    className="text-[10px] font-mono-num font-bold shrink-0"
                                  >
                                    P{sb.priority}
                                  </span>
                                </div>
                                <p className={`${vis.titleSizeClass} ${vis.weightClass} leading-snug`}>
                                  {sb.title}
                                </p>
                                {sb.subtitle && (
                                  <p className={`${vis.subtitleSizeClass} opacity-85 leading-snug`}>
                                    {sb.subtitle}
                                  </p>
                                )}
                                <p className="text-[10px] opacity-80 pt-0.5">
                                  {sb.targetClasses.length === 0
                                    ? 'Toàn trung tâm'
                                    : sb.targetClasses.join(', ')}
                                </p>
                              </button>
                            );
                          })}

                          {coveredCount > 0 && (
                            <p className="text-[10px] font-medium text-slate-500 px-1">
                              Ưu tiên cao nhất · Đang thay thế{' '}
                              <span className="font-mono-num font-bold">{coveredCount}</span> ca thường
                            </p>
                          )}

                          {uncoveredSlots.map((slot) => {
                            const matchedLeave = findTeacherLeave(
                              slot.teacherId,
                              slot.day,
                              slot.period,
                              slot.shift,
                              workspace.teacherLeaves,
                            );
                            const teacherObj = teacherMap.get(slot.teacherId);
                            const isDraggingThis = draggedSlotId === slot.id;
                            const isTargetHovered = hoverTargetSlotId === slot.id && draggedSlot && draggedSlot.id !== slot.id;

                            let swapPreview: MoveOrSwapEvaluation | null = null;
                            if (isTargetHovered && draggedSlot) {
                              swapPreview = evaluateMoveOrSwap(
                                draggedSlot,
                                { day: slot.day, period: slot.period, shift: slot.shift },
                                slot,
                                engineCtx,
                              );
                            }

                            const cardTone = matchedLeave || slot.status === 'TEACHER_ABSENT'
                              ? 'bg-red-50 border-red-300'
                              : slot.slotType === 'BU_THE_DUC'
                                ? 'bg-amber-50/70 border-amber-200'
                                : slot.status === 'SUBSTITUTED'
                                  ? 'bg-blue-50 border-blue-200'
                                  : 'bg-white border-slate-200 hover:border-blue-400';

                            return (
                              <div
                                key={slot.id}
                                draggable={canEdit}
                                onDragStart={(e) => {
                                  e.dataTransfer.effectAllowed = 'move';
                                  e.dataTransfer.setData('text/plain', slot.id);
                                  setDraggedSlotId(slot.id);
                                  setErrorMessage('');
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
                                onDrop={(e) => handleDropOnBlock(e, slot)}
                                onClick={() => openEditModal(slot)}
                                className={`p-2.5 rounded-lg border transition-all cursor-pointer select-none ${cardTone} ${
                                  isDraggingThis ? 'opacity-40' : ''
                                } ${
                                  isTargetHovered
                                    ? swapPreview?.valid
                                      ? 'ring-2 ring-amber-500 bg-amber-50'
                                      : 'ring-2 ring-red-500 bg-red-50'
                                    : ''
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <div className="flex items-center gap-1 min-w-0">
                                    <GripVertical className="w-3 h-3 text-slate-400 shrink-0 cursor-grab" />
                                    <span className="font-bold text-blue-950 truncate">
                                      {slot.centerClass}
                                      {slot.groupLabel ? ` · ${slot.groupLabel}` : ''}
                                    </span>
                                  </div>
                                  <span className="text-[11px] font-mono-num text-slate-500 shrink-0">
                                    {slot.room}
                                    {slot.campus ? ` (${slot.campus})` : ''}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between gap-1 mt-0.5">
                                  <p className="font-semibold text-slate-900 leading-snug truncate">{slot.subject}</p>
                                  {slot.slotType === 'MAIN' && teacherObj && isMultiSubjectSpecialist(teacherObj) && (
                                    <span
                                      title={`GV dạy nhiều môn (${getTeacherCoreSubjects(teacherObj).join(', ')}) — Ca này phân công dạy cụ thể môn ${slot.subject}`}
                                      className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 text-[9px] font-bold shrink-0"
                                    >
                                      Môn ca
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center justify-between gap-1 text-[11px] text-slate-600 mt-0.5">
                                  <span className="truncate">{slot.teacherName}</span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      title="Soi toàn bộ khung rảnh/bận của GV này trên TKB"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedStagingBlockId(null);
                                        setFocusedGridTeacherId((prev) =>
                                          prev === slot.teacherId ? null : slot.teacherId,
                                        );
                                      }}
                                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded cursor-pointer ${
                                        focusedGridTeacherId === slot.teacherId
                                          ? 'bg-emerald-700 text-white'
                                          : 'text-blue-900 hover:bg-blue-50'
                                      }`}
                                    >
                                      {focusedGridTeacherId === slot.teacherId ? 'Đang soi' : 'Lịch rảnh'}
                                    </button>
                                  </div>
                                </div>

                                {matchedLeave && (
                                  <div className="mt-1.5 pt-1.5 border-t border-red-200 text-[11px] font-semibold text-red-800 space-y-1">
                                    <p>
                                      {matchedLeave.status === 'PENDING'
                                        ? 'GV báo nghỉ (Chờ duyệt)'
                                        : 'GV đã duyệt nghỉ'}
                                      : {matchedLeave.reason}
                                    </p>
                                    <div className="flex items-center gap-2">
                                      {matchedLeave.status === 'PENDING' && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleReviewLeave(matchedLeave.id, 'APPROVED');
                                          }}
                                          className="text-[10px] font-bold text-white bg-red-700 hover:bg-red-800 px-2 py-0.5 rounded cursor-pointer"
                                        >
                                          Duyệt nghỉ
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleOpenSubstitute(slot);
                                        }}
                                        className="text-[10px] font-bold text-blue-900 hover:underline cursor-pointer"
                                      >
                                        Tìm GV thay
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {!matchedLeave && slot.note && (
                                  <p className="text-[10px] text-amber-800 mt-1 leading-snug">{slot.note}</p>
                                )}

                                {isTargetHovered && swapPreview && (
                                  <p
                                    className={`mt-1.5 text-[10px] font-bold ${
                                      swapPreview.valid ? 'text-amber-900' : 'text-red-800'
                                    }`}
                                  >
                                    {swapPreview.valid
                                      ? 'Thả để Hoán đổi 2 chiều'
                                      : swapPreview.reasons[0]}
                                  </p>
                                )}
                              </div>
                            );
                          })}

                          {cellSlots.length === 0 && displayedSpecialBlocks.length === 0 && !draggedSlot && !selectedClassBusyOnReview && (
                            <button
                              type="button"
                              onClick={() => openCreateModal({ day: day.code, period: row.period, shift: row.shift, slotType: 'MAIN' })}
                              className="w-full py-3 text-[11px] text-slate-400 hover:text-blue-900 hover:bg-blue-50/50 rounded-lg border border-dashed border-transparent hover:border-blue-300 transition-colors cursor-pointer"
                            >
                              {day.code === 'T3' ? 'Nghỉ T3 · + Thêm ca Chính' : '+ Thêm ca Bộ môn'}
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
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1B: TKB PHỤ — TRẢ KIỂM BÀI (SECONDARY REVIEW TIMETABLE)           */}
      {/* ===================================================================== */}
      {activeTab === 'REVIEW_GRID' && canEdit && (
        <ReviewTimetableBoard
          workspace={workspace}
          engineCtx={engineCtx}
          classOptions={CLASS_OPTIONS}
          classFilter={classFilter}
          setClassFilter={setClassFilter}
          campusFilter={campusFilter}
          setCampusFilter={setCampusFilter}
          teacherFilter={teacherFilter}
          setTeacherFilter={setTeacherFilter}
          showHiddenLevels={showHiddenLevels}
          setShowHiddenLevels={setShowHiddenLevels}
          canEdit={canEdit}
          draggedSlotId={draggedSlotId}
          setDraggedSlotId={setDraggedSlotId}
          hoverCellKey={hoverCellKey}
          setHoverCellKey={setHoverCellKey}
          hoverTargetSlotId={hoverTargetSlotId}
          setHoverTargetSlotId={setHoverTargetSlotId}
          onDropOnCell={handleDropOnCell}
          onDropOnBlock={handleDropOnBlock}
          onEditSlot={openEditModal}
          onCreateSingleReviewSlot={(preset) => openCreateModal({ ...preset, slotType: preset.slotType || 'TRA_BAI' })}
          onReviewLeave={handleReviewLeave}
          onOpenSubstitute={handleOpenSubstitute}
          onSwitchToMainGrid={() => setActiveTab('GRID')}
          onRefresh={onRefresh}
          onNotify={(msg) => setStatusMessage(msg)}
          onError={(msg) => setErrorMessage(msg)}
          openSplitModalSignal={reviewSplitModalSignal}
        />
      )}

      {/* ===================================================================== */}
      {/* TAB 2: DYNAMIC ROOMS CONFIGURATION (SUPER_ADMIN / ADMIN / MANAGER)    */}
      {/* ===================================================================== */}
      {activeTab === 'ROOMS' && canEdit && (
        <div className="space-y-6">
          <CampusManagerPanel
            campuses={workspace.campuses}
            rooms={workspace.rooms}
            onRefresh={onRefresh}
          />
          <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveRoom}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-950">
                {editingRoomId ? 'Chỉnh sửa phòng học' : 'Thêm phòng học mới'}
              </h2>
              {editingRoomId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingRoomId(null);
                    setRoomDraft({
                      code: '',
                      name: '',
                      campus: 'Cơ sở 1 (35 Lý Thường Kiệt)',
                      capacity: 18,
                      active: true,
                      note: '',
                    });
                  }}
                  className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Hủy sửa
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mã phòng *</label>
                <input
                  required
                  type="text"
                  value={roomDraft.code}
                  onChange={(e) => setRoomDraft({ ...roomDraft, code: e.target.value.toUpperCase() })}
                  placeholder="VD: P106"
                  className="w-full h-9 px-3 text-xs font-mono-num uppercase border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Sức chứa (HS)</label>
                <input
                  type="number"
                  min={1}
                  max={80}
                  value={roomDraft.capacity}
                  onChange={(e) => setRoomDraft({ ...roomDraft, capacity: Number(e.target.value) || 18 })}
                  className="w-full h-9 px-3 text-xs font-mono-num border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tên phòng học *</label>
              <input
                required
                type="text"
                value={roomDraft.name}
                onChange={(e) => setRoomDraft({ ...roomDraft, name: e.target.value })}
                placeholder="VD: Phòng 6 (Tầng 2 - Ôn thi 10)"
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Cơ sở</label>
              <select
                value={roomDraft.campus}
                onChange={(e) => setRoomDraft({ ...roomDraft, campus: e.target.value })}
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {getCampusCatalog(workspace.campuses).map((c) => {
                  const fullLabel = c.address ? `${c.name} (${c.address})` : `${c.name} (${c.code})`;
                  return (
                    <option key={c.code} value={fullLabel}>
                      {fullLabel} [{c.code}]{!c.active ? ' · Tạm ngưng' : ''}
                    </option>
                  );
                })}
                {roomDraft.campus &&
                  !getCampusCatalog(workspace.campuses).some(
                    (c) => (c.address ? `${c.name} (${c.address})` : `${c.name} (${c.code})`) === roomDraft.campus,
                  ) && (
                    <option value={roomDraft.campus}>{roomDraft.campus}</option>
                  )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ghi chú trang thiết bị</label>
              <input
                type="text"
                value={roomDraft.note}
                onChange={(e) => setRoomDraft({ ...roomDraft, note: e.target.value })}
                placeholder="VD: Máy lạnh, bảng từ, phòng trả bài..."
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{editingRoomId ? 'Lưu cập nhật phòng' : 'Thêm phòng vào hệ thống'}</span>
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-950">
                Danh mục Phòng học đang cấu hình ({workspace.rooms.length})
              </h2>
              <span className="text-xs text-slate-500">
                Tự động đồng bộ vào bộ chọn phòng &amp; kiểm tra chống trùng
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Mã &amp; Tên phòng</th>
                    <th className="py-2.5 px-4 font-medium">Cơ sở</th>
                    <th className="py-2.5 px-4 font-medium text-right">Sức chứa</th>
                    <th className="py-2.5 px-4 font-medium text-right">Số ca/tuần</th>
                    <th className="py-2.5 px-4 font-medium">Trạng thái</th>
                    <th className="py-2.5 px-4 font-medium text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workspace.rooms.map((room) => {
                    const usageCount = workspace.timetable.filter(
                      (s) => s.status !== 'OFF' && (s.roomId === room.id || s.room === room.name),
                    ).length;
                    return (
                      <tr key={room.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-950">
                            <span className="font-mono-num text-blue-900 mr-1.5">{room.code}</span>
                            {room.name}
                          </p>
                          {room.note && <p className="text-[11px] text-slate-500 mt-0.5">{room.note}</p>}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{room.campus}</td>
                        <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-800">
                          {room.capacity} HS
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num text-slate-700">{usageCount} ca</td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => handleToggleRoomActive(room)}
                            className={`text-xs font-semibold hover:underline cursor-pointer ${
                              room.active ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {room.active ? 'Đang hoạt động' : 'Tạm ngưng'}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRoomId(room.id);
                              setRoomDraft({
                                code: room.code,
                                name: room.name,
                                campus: room.campus,
                                capacity: room.capacity,
                                active: room.active,
                                note: room.note || '',
                              });
                            }}
                            className="text-blue-900 font-semibold hover:underline cursor-pointer"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            disabled={usageCount > 0 || busy}
                            onClick={() => handleDeleteRoom(room)}
                            className="text-red-700 font-semibold hover:underline disabled:opacity-40 cursor-pointer"
                            title={usageCount > 0 ? 'Phòng đang có lịch dạy' : 'Xóa phòng'}
                          >
                            Xóa
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: 2-GROUP TEACHERS DIRECTORY & 6x6 AVAILABILITY MATRIX           */}
      {/* ===================================================================== */}
      {activeTab === 'TEACHERS' && (canEdit || isTeacher) && (
        <div className="space-y-6">
          {canEdit && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'ALL', label: `Tất cả (${workspace.teachers.length})` },
                  {
                    id: 'SUBJECT',
                    label: `GV Bộ môn (${workspace.teachers.filter((t) => t.teacherGroup === 'SUBJECT').length})`,
                  },
                  {
                    id: 'TUTOR_REVIEW',
                    label: `GV Trả bài (${workspace.teachers.filter((t) => t.teacherGroup === 'TUTOR_REVIEW').length})`,
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTeacherGroupTab(opt.id as 'ALL' | TeacherGroup)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                      teacherGroupTab === opt.id
                        ? 'bg-blue-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSmartImportEntity('TEACHERS')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-950 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-blue-900" />
                  <span>Nhập GV đa chiều (Excel / Ảnh / AI)</span>
                </button>
                <button
                  type="button"
                  onClick={startNewTeacher}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm giáo viên mới</span>
                </button>
              </div>
            </div>
          )}

          {showTeacherForm && canEdit && (
            <form
              onSubmit={handleSaveTeacher}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-950">
                  {editingTeacherId ? 'Chỉnh sửa hồ sơ Giáo viên' : 'Thêm Giáo viên mới (Bộ môn / Trả bài)'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowTeacherForm(false)}
                  className="text-slate-400 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Họ và tên đầy đủ *</label>
                  <input
                    required
                    type="text"
                    value={teacherDraft.name}
                    onChange={(e) => setTeacherDraft({ ...teacherDraft, name: e.target.value })}
                    placeholder="VD: Thầy Phạm Minh Đức"
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tên hiển thị trên TKB</label>
                  <input
                    type="text"
                    value={teacherDraft.shortName}
                    onChange={(e) => setTeacherDraft({ ...teacherDraft, shortName: e.target.value })}
                    placeholder="VD: Thầy Đức"
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phân nhóm Giáo viên *</label>
                  <select
                    value={teacherDraft.teacherGroup}
                    onChange={(e) => {
                      const nextGroup = e.target.value as TeacherGroup;
                      setTeacherDraft((prev) => ({
                        ...prev,
                        teacherGroup: nextGroup,
                        subjects:
                          nextGroup === 'TUTOR_REVIEW'
                            ? ['Hỗ trợ nhiều môn']
                            : prev.subjects.filter((s) => s !== 'Hỗ trợ nhiều môn').length > 0
                              ? prev.subjects.filter((s) => s !== 'Hỗ trợ nhiều môn')
                              : ['Toán'],
                      }));
                    }}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="SUBJECT">Nhóm 1: Giáo viên Bộ môn (Toán, Lý, Hóa, Anh, Sinh, Văn...)</option>
                    <option value="TUTOR_REVIEW">Nhóm 2: Giáo viên Trả bài &amp; Kèm sát (Hỗ trợ nhiều môn)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {teacherDraft.teacherGroup === 'SUBJECT'
                      ? 'Môn học phụ trách (Bảng check & + Thêm môn) *'
                      : 'Chế độ hỗ trợ'}
                  </label>
                  {teacherDraft.teacherGroup === 'SUBJECT' ? (
                    <SubjectChecklistPicker
                      catalog={catalogSubjects}
                      value={teacherDraft.subjects}
                      onChange={(next) => setTeacherDraft((prev) => ({ ...prev, subjects: next }))}
                      teacherGroup={teacherDraft.teacherGroup}
                      onCatalogUpdated={() => {
                        void onRefresh();
                      }}
                      placeholder="Chọn các môn phụ trách..."
                    />
                  ) : (
                    <div className="h-9 px-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center text-xs font-medium">
                      Hỗ trợ nhiều môn (Trả bài · Kèm sát)
                    </div>
                  )}
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Số điện thoại</label>
                  <input
                    type="tel"
                    value={teacherDraft.phone}
                    onChange={(e) => setTeacherDraft({ ...teacherDraft, phone: e.target.value })}
                    placeholder="0918..."
                    className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Gmail đăng nhập bảo mật</label>
                  <input
                    type="email"
                    value={teacherDraft.email}
                    onChange={(e) => setTeacherDraft({ ...teacherDraft, email: e.target.value })}
                    placeholder="giaovien@gmail.com (tự nhận diện GV)"
                    className="w-full h-9 px-3 font-mono-num border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Bằng cấp / Chuyên môn</label>
                  <input
                    type="text"
                    value={teacherDraft.degree}
                    onChange={(e) => setTeacherDraft({ ...teacherDraft, degree: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phòng mặc định</label>
                  <select
                    value={teacherDraft.roomDefault}
                    onChange={(e) => setTeacherDraft({ ...teacherDraft, roomDefault: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg bg-white"
                  >
                    {workspace.rooms.map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.name} ({r.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTeacherForm(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  Lưu hồ sơ giáo viên
                </button>
              </div>
            </form>
          )}

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Teacher List */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 text-xs font-bold text-slate-900">
                Chọn giáo viên để cấu hình Khung giờ có thể dạy
              </div>
              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {displayedTeachers.map((t) => {
                  const selected = selectedTeacher?.id === t.id;
                  const teachingCount = workspace.timetable.filter(
                    (s) => s.teacherId === t.id && s.status !== 'OFF',
                  ).length;
                  return (
                    <div
                      key={t.id}
                      onClick={() => {
                        setSelectedTeacherId(t.id);
                        setAvailDraft(null);
                      }}
                      className={`p-4 cursor-pointer transition-colors ${
                        selected ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-950 truncate">{t.name}</p>
                          <p className="text-xs text-blue-900 font-medium mt-0.5">
                            {t.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả bài & Soạn bài' : 'GV Bộ môn'} ·{' '}
                            {t.subjects.join(', ')}
                          </p>
                          <div className="text-[11px] text-slate-500 mt-1 space-y-0.5 font-mono-num">
                            {t.phone && <p>SĐT: {t.phone}</p>}
                            {t.email && <p>Gmail: {t.email}</p>}
                            <p>
                              Rảnh: {(t.availability || []).length}/36 ca · Đang dạy: {teachingCount} ca
                            </p>
                          </div>
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditTeacher(t);
                            }}
                            className="p-1.5 text-slate-500 hover:text-blue-900 rounded cursor-pointer shrink-0"
                            title="Sửa hồ sơ giáo viên"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 6x6 Availability Matrix */}
            {selectedTeacher && (
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <p className="text-xs font-semibold text-blue-900">
                      Cấu hình lịch trống / giờ có thể đứng lớp
                    </p>
                    <h3 className="text-base font-bold text-slate-950 mt-0.5">
                      {selectedTeacher.name} ({selectedTeacher.shortName})
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Nhấn từng ô để đánh dấu ca rảnh (xanh) hoặc bận công tác trường (xám). TKB động sẽ chặn xếp lịch vào ô bận.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAvailDraft([...ALL_SHIFT_KEYS])}
                      className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      Chọn tất cả
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAvailDraft(
                          ALL_SHIFT_KEYS.filter((k) => k.includes('_CHIEU_') || k.includes('_TOI_')),
                        )
                      }
                      className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      Chỉ Chiều &amp; Tối
                    </button>
                    <button
                      type="button"
                      disabled={busy || availDraft === null}
                      onClick={handleSaveAvailability}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Lưu lịch rảnh</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-center text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <th className="py-2 px-3 text-left font-semibold border-r border-slate-200">Ca học</th>
                        {DAYS.map((d) => (
                          <th key={d.code} className="py-2 px-2 font-semibold border-r border-slate-200 last:border-r-0">
                            {d.code}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {SHIFT_ROWS.map((row) => (
                        <tr key={`${row.period}_${row.shift}`}>
                          <td className="py-2.5 px-3 text-left bg-slate-50/70 border-r border-slate-200 font-medium text-slate-800 whitespace-nowrap">
                            {row.label}
                            <span className="block font-mono-num text-[10px] text-slate-400">{row.time}</span>
                          </td>
                          {DAYS.map((day) => {
                            const key = makeShiftKey(day.code, row.period, row.shift);
                            const isAvail = activeAvailSet.has(key);
                            const assignedSlot = workspace.timetable.find(
                              (s) =>
                                s.teacherId === selectedTeacher.id &&
                                s.day === day.code &&
                                s.period === row.period &&
                                s.shift === row.shift &&
                                s.status !== 'OFF',
                            );
                            return (
                              <td key={day.code} className="p-1.5 border-r border-slate-200 last:border-r-0">
                                <button
                                  type="button"
                                  onClick={() => toggleAvailabilityCell(key)}
                                  className={`w-full py-2 px-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                                    isAvail
                                      ? assignedSlot
                                        ? 'bg-blue-900 text-white border-blue-900'
                                        : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                      : 'bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-200'
                                  }`}
                                >
                                  {assignedSlot
                                    ? assignedSlot.centerClass
                                    : isAvail
                                      ? 'Rảnh'
                                      : 'Bận'}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-[11px] text-slate-500">
                  Chú thích: <strong>Xanh dương</strong> = Đang có tiết xếp trên TKB · <strong>Xanh lá</strong> = Đăng ký rảnh có thể dạy · <strong>Xám</strong> = Bận (không xếp lịch).
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: EMERGENCY LEAVES & APPROVAL WORKFLOW                           */}
      {/* ===================================================================== */}
      {activeTab === 'LEAVES' && (canEdit || isTeacher) && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSubmitLeave}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit"
          >
            <div>
              <h2 className="text-sm font-bold text-slate-950">
                {canEdit ? 'Ghi nhận lịch nghỉ đột xuất của Giáo viên' : 'Gửi đơn báo nghỉ đột xuất'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Đơn sẽ báo đỏ trực tiếp các ca bị ảnh hưởng trên TKB động để Quản lý duyệt và chọn GV dạy thay.
              </p>
            </div>

            {canEdit && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Giáo viên</label>
                <select
                  value={leaveDraft.teacherId}
                  onChange={(e) => setLeaveDraft({ ...leaveDraft, teacherId: e.target.value })}
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {workspace.teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả bài' : t.subjects[0]})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Thứ trong tuần</label>
                <select
                  value={leaveDraft.day}
                  onChange={(e) => setLeaveDraft({ ...leaveDraft, day: e.target.value as DayOfWeek })}
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {DAYS.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.label} ({d.short})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ngày cụ thể</label>
                <input
                  type="date"
                  value={leaveDraft.dateLabel}
                  onChange={(e) => setLeaveDraft({ ...leaveDraft, dateLabel: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs font-mono-num border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Buổi nghỉ</label>
                <select
                  value={leaveDraft.period}
                  onChange={(e) =>
                    setLeaveDraft({ ...leaveDraft, period: e.target.value as TeacherLeave['period'] })
                  }
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Cả ngày</option>
                  <option value="SANG">Buổi Sáng</option>
                  <option value="CHIEU">Buổi Chiều</option>
                  <option value="TOI">Buổi Tối</option>
                </select>
              </div>
              {leaveDraft.period !== 'ALL' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Ca cụ thể</label>
                  <select
                    value={leaveDraft.shift}
                    onChange={(e) => setLeaveDraft({ ...leaveDraft, shift: e.target.value as ShiftCode })}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="CA_1">Ca 1</option>
                    <option value="CA_2">Ca 2</option>
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Lý do nghỉ *</label>
              <textarea
                required
                rows={3}
                value={leaveDraft.reason}
                onChange={(e) => setLeaveDraft({ ...leaveDraft, reason: e.target.value })}
                placeholder="VD: Bận họp chuyên môn ở trường, công việc gia đình..."
                className="w-full p-2.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            {canEdit && (
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={leaveDraft.autoApprove}
                  onChange={(e) => setLeaveDraft({ ...leaveDraft, autoApprove: e.target.checked })}
                />
                <span>Duyệt ngay và khóa lịch giáo viên trong ca này</span>
              </label>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              {canEdit ? 'Ghi nhận lịch nghỉ' : 'Gửi đơn báo nghỉ tới Quản lý'}
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-950">
                Danh sách đơn báo nghỉ ({workspace.teacherLeaves.length})
              </h2>
              <span className="text-xs text-slate-500">
                Tự động khóa không cho xếp lịch giáo viên vào ca đã nghỉ
              </span>
            </div>

            {workspace.teacherLeaves.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">Chưa có đơn báo nghỉ đột xuất nào.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {workspace.teacherLeaves.map((lv) => {
                  const affected = workspace.timetable.filter(
                    (sl) =>
                      sl.status !== 'OFF' &&
                      sl.teacherId === lv.teacherId &&
                      sl.day === lv.day &&
                      (lv.period === 'ALL' || (sl.period === lv.period && (!lv.shift || sl.shift === lv.shift))),
                  );
                  return (
                    <div key={lv.id} className="p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-slate-950">
                            {lv.teacherName}{' '}
                            <span className="font-normal text-slate-500">
                              · {dayLabel(lv.day)} ({lv.dateLabel}) ·{' '}
                              {lv.period === 'ALL'
                                ? 'Cả ngày'
                                : `${lv.period === 'SANG' ? 'Sáng' : lv.period === 'CHIEU' ? 'Chiều' : 'Tối'}${
                                    lv.shift ? ` ${lv.shift === 'CA_1' ? 'Ca 1' : 'Ca 2'}` : ''
                                  }`}
                            </span>
                          </p>
                          <p className="text-xs text-slate-700 mt-1">Lý do: {lv.reason}</p>
                          <p className="text-[11px] font-mono-num text-slate-400 mt-0.5">
                            Gửi lúc {lv.createdAt} bởi {lv.createdBy}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-xs font-bold ${
                              lv.status === 'PENDING'
                                ? 'text-red-700'
                                : lv.status === 'APPROVED'
                                  ? 'text-emerald-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            {lv.status === 'PENDING'
                              ? 'Chờ xử lý'
                              : lv.status === 'APPROVED'
                                ? lv.resolutionType === 'SUBSTITUTE_ASSIGNED' && lv.substituteTeacherName
                                  ? `Đã xếp thay: ${lv.substituteTeacherName}`
                                  : lv.resolutionType === 'CLASS_CANCELLED_NOTIFIED'
                                    ? 'Đã nghỉ & báo sớm PH'
                                    : 'Đã duyệt nghỉ'
                                : 'Đã từ chối'}
                          </span>

                          {canEdit && lv.status !== 'REJECTED' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleLoadLeaveResolution(lv.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-md cursor-pointer whitespace-nowrap"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                              <span>{resolvingLeaveId === lv.id ? 'Ẩn phương án' : 'Phương án xử lý'}</span>
                            </button>
                          )}

                          {canEdit && lv.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleReviewLeave(lv.id, 'APPROVED')}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                              >
                                Duyệt
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleReviewLeave(lv.id, 'REJECTED')}
                                className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                              >
                                Từ chối
                              </button>
                            </>
                          )}

                          {(canEdit || lv.status === 'PENDING') && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteLeave(lv.id)}
                              className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                            >
                              Xóa
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Smart Admin Resolution Drawer Inline (Auto Substitute Suggestions + 1-Click Parent Notice) */}
                      {canEdit && resolvingLeaveId === lv.id && (
                        <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-3">
                          {leavePlanLoading ? (
                            <p className="text-xs text-blue-900 font-medium">
                              Đang phân tích giáo viên rảnh cùng nhóm chuyên môn và danh sách phụ huynh chịu ảnh hưởng...
                            </p>
                          ) : leaveResolutionPlan && leaveResolutionPlan.leaveId === lv.id ? (
                            <>
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-blue-200">
                                <div>
                                  <p className="text-xs font-bold text-blue-950">
                                    Phương án 1 · Gán nhanh Giáo viên dạy thay ({leaveResolutionPlan.suggestions.length} đề xuất)
                                  </p>
                                  <p className="text-[11px] text-slate-600">
                                    Hệ thống tự chấm điểm theo cùng nhóm (Bộ môn / Trả bài), đúng môn, 0 xung đột và trạng thái Rảnh.
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleCancelAndNotifyParents(lv)}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  <span>Không có GV thay · Báo PH nghỉ buổi</span>
                                </button>
                              </div>

                              {leaveResolutionPlan.suggestions.length === 0 ? (
                                <p className="text-xs text-slate-700">
                                  Không có giáo viên nào khả dụng ở khung giờ này. Bấm nút <strong>“Báo PH nghỉ buổi”</strong> bên trên để gửi thông báo sớm cho phụ huynh khỏi đưa con đến lớp.
                                </p>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  {leaveResolutionPlan.suggestions.slice(0, 6).map((cand) => (
                                    <div
                                      key={cand.teacherId}
                                      className="bg-white border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-950 truncate">
                                          {cand.shortName}{' '}
                                          <span className="font-normal text-slate-500">({cand.teacherName})</span>
                                        </p>
                                        <p className="text-[11px] text-slate-600 truncate">
                                          Điểm phù hợp: <strong className="text-blue-900">{cand.score}/100</strong> ·{' '}
                                          {cand.reasons.slice(0, 2).join(' · ')}
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        disabled={busy || cand.conflictCount > 0}
                                        onClick={() =>
                                          handleAssignSubstituteForLeave(lv.id, cand.teacherId, cand.shortName)
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 disabled:bg-slate-300 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                                      >
                                        {cand.conflictCount > 0 ? 'Đang trùng ca' : 'Gán dạy thay'}
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </>
                          ) : null}
                        </div>
                      )}

                      {affected.length > 0 && (
                        <div className="p-3 bg-red-50/70 border border-red-200 rounded-lg space-y-1.5">
                          <p className="text-[11px] font-bold text-red-800">
                            Ảnh hưởng {affected.length} ca học đang xếp trên TKB:
                          </p>
                          {affected.map((sl) => (
                            <div
                              key={sl.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800"
                            >
                              <span>
                                <strong>{sl.centerClass}</strong> · {sl.subject} ({sl.timeRange} · {sl.room})
                              </span>
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenSubstitute(sl)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-900 hover:underline cursor-pointer"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Chọn GV dạy thay</span>
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Ready-to-Send Parent Cancellation Notice Box (Zalo + Email) */}
            {dispatchedCancelNotice && (
              <div className="m-4 p-4 bg-amber-50 border border-amber-300 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-amber-950">
                      Mẫu tin báo sớm Phụ huynh &amp; Học sinh nghỉ buổi ({dispatchedCancelNotice.affectedClasses.join(', ') || 'Lớp bị ảnh hưởng'})
                    </p>
                    <p className="text-[11px] text-amber-900">
                      SĐT Zalo phụ huynh ({dispatchedCancelNotice.parentPhones.length}):{' '}
                      <span className="font-mono-num">
                        {dispatchedCancelNotice.parentPhones.slice(0, 6).join(', ') || 'Chưa có SĐT'}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(dispatchedCancelNotice.zaloMessage);
                          setCopiedCancelZalo(true);
                          setTimeout(() => setCopiedCancelZalo(false), 2500);
                        } catch {
                          // ignore clipboard fallback
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {copiedCancelZalo ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCancelZalo ? 'Đã sao chép Zalo' : 'Sao chép gửi Zalo'}</span>
                    </button>
                    {dispatchedCancelNotice.parentEmails.length > 0 && (
                      <a
                        href={`mailto:${encodeURIComponent(dispatchedCancelNotice.parentEmails.join(','))}?subject=${encodeURIComponent(dispatchedCancelNotice.emailSubject)}&body=${encodeURIComponent(dispatchedCancelNotice.emailBody)}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-amber-400 text-amber-950 text-xs font-semibold whitespace-nowrap"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Mở Email ({dispatchedCancelNotice.parentEmails.length})</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setDispatchedCancelNotice(null)}
                      className="text-xs text-slate-600 hover:text-slate-950 px-2 py-1 cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
                <pre className="text-xs text-slate-800 bg-white border border-amber-200 rounded-lg p-3 whitespace-pre-wrap font-sans leading-relaxed">
                  {dispatchedCancelNotice.zaloMessage}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: PERSONAL TIMETABLE PROJECTION & PE MAKEUP                      */}
      {/* ===================================================================== */}
      {activeTab === 'PERSONAL' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="flex flex-wrap items-center gap-3">
                {canEdit && (
                  <div className="inline-flex p-1 bg-slate-100 rounded-lg text-xs">
                    <button
                      type="button"
                      onClick={() => setPersonalPerspective('STUDENT')}
                      className={`px-3 py-1.5 font-semibold rounded-md cursor-pointer ${
                        personalPerspective === 'STUDENT' ? 'bg-white text-blue-950 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      TKB theo Học sinh
                    </button>
                    <button
                      type="button"
                      onClick={() => setPersonalPerspective('TEACHER')}
                      className={`px-3 py-1.5 font-semibold rounded-md cursor-pointer ${
                        personalPerspective === 'TEACHER' ? 'bg-white text-blue-950 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      TKB theo Giáo viên
                    </button>
                  </div>
                )}

                {personalPerspective === 'STUDENT' && selectedStudent && (
                  <select
                    value={selectedStudent.id}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="h-9 px-3 text-xs font-semibold border border-slate-300 rounded-lg text-slate-950 bg-white"
                  >
                    {workspace.students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} — {st.centerClass} ({st.school})
                      </option>
                    ))}
                  </select>
                )}

                {personalPerspective === 'TEACHER' && (
                  canEdit ? (
                    <select
                      value={personalTeacherId}
                      onChange={(e) => setPersonalTeacherId(e.target.value)}
                      className="h-9 px-3 text-xs font-semibold border border-slate-300 rounded-lg text-slate-950 bg-white"
                    >
                      {workspace.teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả bài' : t.subjects.join(', ')})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-sm font-bold text-slate-950">
                      Lịch giảng dạy cá nhân: {workspace.user.name}
                    </p>
                  )
                )}
              </div>

              {personalPerspective === 'STUDENT' && selectedStudent && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportIcs}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span>Đồng bộ Google Calendar (.ics)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyPersonalZalo}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    {copiedZalo ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedZalo ? 'Đã sao chép Zalo' : 'Sao chép gửi Zalo'}</span>
                  </button>
                </div>
              )}
            </div>

            <ParentTimetableView
              slots={personalSlots}
              specialBlocks={workspace.timetableSpecialBlocks || []}
              student={personalPerspective === 'STUDENT' ? selectedStudent : undefined}
              scores={workspace.scores}
              title={
                personalPerspective === 'STUDENT' && selectedStudent
                  ? `Thời khóa biểu cá nhân — ${selectedStudent.fullName} (${selectedStudent.centerClass})`
                  : 'Lịch giảng dạy cá nhân theo tuần'
              }
              subtitle={
                personalPerspective === 'STUDENT' && selectedStudent
                  ? `${selectedStudent.school} · Phòng mặc định ${selectedStudent.room} · ${personalSlots.length} ca/tuần`
                  : `${personalSlots.length} ca giảng dạy/tuần`
              }
              siteConfig={siteConfig}
              emptyMessage="Chưa có ca học nào được phân công trong tuần này."
            />
          </div>

          {/* PE Makeup List */}
          {workspace.students.some((s) => Boolean(s.peConflictDay)) && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-950">
                Danh sách Học bù Thể dục &amp; Trả bài ca tối (17h30–19h00)
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-y border-slate-200">
                    <tr>
                      <th className="py-2 px-3 font-medium">Học sinh</th>
                      <th className="py-2 px-3 font-medium">Lớp · Trường</th>
                      <th className="py-2 px-3 font-medium">Tiết Thể dục trùng</th>
                      <th className="py-2 px-3 font-medium">Ca bù Trả bài tối</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {workspace.students
                      .filter((s) => Boolean(s.peConflictDay))
                      .map((s) => (
                        <tr key={s.id}>
                          <td className="py-2.5 px-3 font-semibold text-slate-950">{s.fullName}</td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {s.centerClass} · {s.school}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-red-700">
                            {s.peConflictDay} · {s.peConflictShift || 'Trùng giờ chính'}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-blue-900">{s.eveningMakeupSlot}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB: SPECIAL OVERRIDE BLOCKS STUDIO (NGHỈ / PHỤ ĐẠO / THI / SỰ KIỆN)  */}
      {/* ===================================================================== */}
      {activeTab === 'SPECIAL_BLOCKS' && canEdit && (
        <TimetableSpecialBlockStudio
          blocks={workspace.timetableSpecialBlocks || []}
          availableClasses={CLASS_OPTIONS.filter((c) => c !== 'Tất cả lớp')}
          initialEditBlockId={editingSpecialBlockId}
          onRefresh={onRefresh}
          onJumpToGrid={() => setActiveTab('GRID')}
        />
      )}

      {activeTab === 'SMART_ADVISOR' && canEdit && (
        <SmartTimetableAdvisorPanel
          workspace={workspace}
          engineCtx={engineCtx}
          classOptions={CLASS_OPTIONS.filter((c) => c !== 'Tất cả lớp')}
          onRefresh={onRefresh}
          onQuickAddSlot={(preset) => openCreateModal(preset)}
          onJumpToGrid={() => setActiveTab('GRID')}
        />
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: FULL BLOCK INSPECTOR / CREATE MODAL WITH 5-LAYER CHECK       */}
      {/* ===================================================================== */}
      {editorMode && canEdit && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto animate-fade-in">
          <form
            onSubmit={handleSaveSlot}
            className="bg-white border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-2xl max-w-2xl w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-safe space-y-4 sm:my-8 shadow-2xl animate-sheet-up sm:animate-fade-in"
          >
            <div className="sm:hidden flex justify-center -mt-1 pb-1" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
              <div>
                <p className="text-xs font-semibold text-blue-900">
                  {editorMode === 'CREATE' ? 'Thêm Block ca học mới' : 'Chỉnh sửa toàn bộ thông tin Block ca học'}
                </p>
                <h3 className="text-lg font-bold text-slate-950 mt-0.5">
                  {slotDraft.centerClass} · {slotDraft.subject || 'Chưa nhập môn'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditorMode(null)}
                className="text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Thứ trong tuần</label>
                <select
                  value={slotDraft.day}
                  onChange={(e) => setSlotDraft({ ...slotDraft, day: e.target.value as DayOfWeek })}
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
                >
                  {DAYS.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.label} ({d.short})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Buổi &amp; Ca học</label>
                <select
                  value={`${slotDraft.period}_${slotDraft.shift}`}
                  onChange={(e) => {
                    const [period, shift] = e.target.value.split('_') as [SessionPeriod, ShiftCode];
                    setSlotDraft({
                      ...slotDraft,
                      period,
                      shift,
                      timeRange: getTimeRangeForShift(period, shift),
                    });
                  }}
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
                >
                  {SHIFT_ROWS.map((r) => (
                    <option key={`${r.period}_${r.shift}`} value={`${r.period}_${r.shift}`}>
                      {r.label} ({r.time})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Khung giờ hiển thị</label>
                <input
                  type="text"
                  value={slotDraft.timeRange}
                  onChange={(e) => setSlotDraft({ ...slotDraft, timeRange: e.target.value })}
                  className="w-full h-9 px-2.5 font-mono-num border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Lớp trung tâm</label>
                <select
                  value={slotDraft.centerClass}
                  onChange={(e) => setSlotDraft({ ...slotDraft, centerClass: e.target.value })}
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
                >
                  {CLASS_OPTIONS.slice(1).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <label className="font-medium text-slate-700">Môn học / Nội dung *</label>
                  {slotDraft.slotType === 'MAIN' && canEdit && (
                    <button
                      type="button"
                      onClick={() => setShowInlineNewSubject((v) => !v)}
                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-800 hover:text-blue-950 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Thêm môn</span>
                    </button>
                  )}
                </div>
                <select
                  required
                  value={slotDraft.subject}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_NEW_SUBJECT__') {
                      setShowInlineNewSubject(true);
                      return;
                    }
                    setSlotDraft({ ...slotDraft, subject: e.target.value });
                  }}
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white font-medium text-slate-900"
                >
                  {slotDraft.subject &&
                    !catalogSubjects.includes(slotDraft.subject) &&
                    !TUTOR_ACTIVITY_PRESETS.includes(slotDraft.subject) && (
                      <option value={slotDraft.subject}>{slotDraft.subject}</option>
                    )}

                  {slotDraft.slotType === 'MAIN' && selectedTeacherCoreSubjects.length > 0 && (
                    <optgroup label={`★ Môn chuyên môn của ${selectedSlotTeacher?.shortName || 'GV'}`}>
                      {selectedTeacherCoreSubjects.map((sub) => (
                        <option key={`spec-${sub}`} value={sub}>
                          {sub} ({selectedTeacherSubjectLoads.get(sub) || 0} ca/tuần)
                        </option>
                      ))}
                    </optgroup>
                  )}

                  {slotDraft.slotType !== 'MAIN' && (
                    <optgroup label="Hoạt động Trả bài · Phụ đạo">
                      {TUTOR_ACTIVITY_PRESETS.map((act) => (
                        <option key={`act-${act}`} value={act}>
                          {act}
                        </option>
                      ))}
                    </optgroup>
                  )}

                  <optgroup label="Danh mục Môn học Trung tâm">
                    {catalogSubjects
                      .filter(
                        (sub) =>
                          slotDraft.slotType !== 'MAIN' ||
                          !selectedTeacherCoreSubjects.some((s) => subjectsAreEquivalent(s, sub)),
                      )
                      .map((sub) => (
                        <option key={`cat-${sub}`} value={sub}>
                          {sub}
                        </option>
                      ))}
                  </optgroup>
                  {canEdit && <option value="__ADD_NEW_SUBJECT__">+ Thêm môn học mới vào danh mục...</option>}
                </select>
                {showInlineNewSubject && canEdit && (
                  <div className="mt-1.5 flex items-center gap-1.5 p-1.5 rounded-lg bg-blue-50 border border-blue-200">
                    <input
                      type="text"
                      value={inlineNewSubject}
                      onChange={(e) => setInlineNewSubject(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddInlineSubject();
                        }
                      }}
                      placeholder="VD: Tiếng Anh IELTS, Tin học..."
                      className="flex-1 min-w-0 h-7 px-2 bg-white border border-blue-300 rounded text-xs"
                    />
                    <button
                      type="button"
                      disabled={addingInlineSubject || inlineNewSubject.trim().length < 2}
                      onClick={handleAddInlineSubject}
                      className="h-7 px-2.5 rounded bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      {addingInlineSubject ? '...' : 'Lưu'}
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Phòng học ({campusCatalog.map((c) => c.code).join(', ')})
                </label>
                <select
                  value={slotDraft.roomId || slotDraft.room}
                  onChange={(e) => {
                    const rm = workspace.rooms.find((r) => r.id === e.target.value || r.name === e.target.value);
                    setSlotDraft({
                      ...slotDraft,
                      roomId: rm?.id || '',
                      room: rm?.name || e.target.value,
                    });
                  }}
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
                >
                  {campusCatalog.map((camp) => {
                    const campRooms = workspace.rooms.filter(
                      (r) => resolveCampusFromRoom(r, undefined, workspace.campuses) === camp.code,
                    );
                    if (campRooms.length === 0) return null;
                    return (
                      <optgroup key={camp.code} label={`${formatCampusLabel(camp)} (${camp.code})`}>
                        {campRooms.map((r) => {
                          let tag = '';
                          if (selectedSlotTeacher) {
                            const hasMatrixOrChecklist =
                              (selectedSlotTeacher.teachingMatrix && selectedSlotTeacher.teachingMatrix.length > 0) ||
                              (selectedSlotTeacher.allowedRoomIds && selectedSlotTeacher.allowedRoomIds.length > 0);
                            if (hasMatrixOrChecklist) {
                              const match = evaluateTeacherCapabilityMatch(
                                selectedSlotTeacher,
                                {
                                  campus: camp.code,
                                  subject: slotDraft.subject,
                                  centerClass: slotDraft.centerClass,
                                  room: r,
                                  roomId: r.id,
                                  roomName: r.name,
                                  slotType: slotDraft.slotType,
                                },
                                workspace.rooms,
                                workspace.campuses,
                              );
                              tag = match.roomHardBlocked
                                ? ' · ✕ Ngoài checklist (Chặn cứng)'
                                : match.roomOk
                                  ? ' · ✓ Khớp checklist GV'
                                  : ' · ⚠ Ngoài checklist GV';
                            }
                          }
                          return (
                            <option key={r.id} value={r.id}>
                              {r.name} ({r.code}){tag}{!r.active ? ' · Tạm ngưng' : ''}
                            </option>
                          );
                        })}
                      </optgroup>
                    );
                  })}
                </select>
                {selectedSlotTeacher &&
                  ((selectedSlotTeacher.teachingMatrix && selectedSlotTeacher.teachingMatrix.length > 0) ||
                    (selectedSlotTeacher.allowedRoomIds && selectedSlotTeacher.allowedRoomIds.length > 0)) && (
                    <p className="text-[10px] text-blue-800 mt-1">
                      Đang đối chiếu checklist phòng &amp; ma trận năng lực của <strong>{selectedSlotTeacher.shortName}</strong>.
                    </p>
                  )}
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">
                  Giáo viên đứng lớp (Tự xếp hạng theo lịch rảnh, môn, khối &amp; cơ sở)
                </label>
                <select
                  value={slotDraft.teacherId}
                  onChange={(e) => handleDraftTeacherChange(e.target.value)}
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
                >
                  {rankedDraftTeachers.length > 0 ? (
                    rankedDraftTeachers.map((opt) => {
                      const t = opt.teacher;
                      const core = getTeacherCoreSubjects(t);
                      const roleTag =
                        t.teacherGroup === 'TUTOR_REVIEW'
                          ? teacherSupportsMultiSubject(t)
                            ? 'Nhóm 2 · GV Trả bài (Hỗ trợ nhiều môn)'
                            : 'Nhóm 2 · GV Trả bài'
                          : core.length > 1
                            ? `Nhóm 1 · GV Bộ môn · Đa môn (${core.join(', ')}) · ${formatTeachableGrades(t.teachableGrades)}`
                            : `Nhóm 1 · GV Bộ môn (${core[0] || t.subjects.join(', ')}) · ${formatTeachableGrades(t.teachableGrades)}`;
                      const statusTag = opt.canAssign
                        ? `✓ Rảnh (${opt.weeklyLoad} ca/tuần)`
                        : `✕ ${opt.blockReason}`;
                      return (
                        <option key={t.id} value={t.id}>
                          {t.shortName} — {statusTag} — {roleTag}
                        </option>
                      );
                    })
                  ) : (
                    workspace.teachers.map((t) => {
                      const core = getTeacherCoreSubjects(t);
                      return (
                        <option key={t.id} value={t.id}>
                          {t.shortName} —{' '}
                          {t.teacherGroup === 'TUTOR_REVIEW'
                            ? '[Nhóm 2 · GV Trả bài]'
                            : core.length > 1
                              ? `[Nhóm 1 · GV Bộ môn · Đa môn: ${core.join(', ')}]`
                              : `[Nhóm 1 · GV Bộ môn: ${core[0] || t.subjects.join(', ')}]`}
                        </option>
                      );
                    })
                  )}
                </select>
              </div>

              {/* Inline Teacher Free/Busy 36-Shift Availability Inspector right inside Add/Edit Slot Modal */}
              <TeacherAvailabilityInlinePanel
                teacher={selectedSlotTeacher}
                selectedDay={slotDraft.day}
                selectedPeriod={slotDraft.period}
                selectedShift={slotDraft.shift}
                timetable={workspace.timetable}
                teacherLeaves={workspace.teacherLeaves}
                excludeSlotId={editingSlotId}
                expanded={showModalTeacherAvail}
                onToggleExpanded={() => setShowModalTeacherAvail((v) => !v)}
                onPickSlot={(picked) =>
                  setSlotDraft((prev) => ({
                    ...prev,
                    day: picked.day,
                    period: picked.period,
                    shift: picked.shift,
                    timeRange: picked.timeRange,
                  }))
                }
              />

              <div>
                <label className="block font-medium text-slate-700 mb-1">Phân loại ca</label>
                <select
                  value={slotDraft.slotType}
                  onChange={(e) => {
                    const nextType = e.target.value as TimetableSlot['slotType'];
                    setSlotDraft((prev) => {
                      let nextSubject = prev.subject;
                      if (
                        nextType === 'MAIN' &&
                        selectedSlotTeacher?.teacherGroup === 'SUBJECT' &&
                        selectedTeacherCoreSubjects.length > 0 &&
                        !selectedTeacherCoreSubjects.some((s) => subjectsAreEquivalent(s, prev.subject))
                      ) {
                        nextSubject = selectedTeacherCoreSubjects[0];
                      }
                      return {
                        ...prev,
                        slotType: nextType,
                        subject: nextSubject,
                        groupLabel:
                          nextType === 'MAIN'
                            ? ''
                            : prev.groupLabel || (nextType === 'TRA_BAI' ? 'Nhóm 1' : ''),
                      };
                    });
                  }}
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="MAIN">Học chính môn (Nhóm 1: GV Bộ môn)</option>
                  <option value="TRA_BAI">Trả bài &amp; Kiểm tra (Nhóm 2: Nhóm nhỏ)</option>
                  <option value="PHU_DAO">Phụ đạo / Bổ túc (Nhóm nhỏ)</option>
                  <option value="BU_THE_DUC">Học bù Thể dục</option>
                </select>
              </div>

              {/* Dedicated 1-Click Specific-Subject Selector when a Multi-Subject GV Bộ môn teaches a MAIN slot */}
              {slotDraft.slotType === 'MAIN' && isSelectedTeacherMulti && selectedSlotTeacher && (
                <div
                  className={`sm:col-span-2 lg:col-span-3 rounded-xl border p-3.5 space-y-2.5 ${
                    slotSubjectValidation.ok
                      ? 'bg-indigo-50/70 border-indigo-200'
                      : 'bg-red-50 border-red-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                        <span>
                          {selectedSlotTeacher.shortName} phụ trách nhiều môn ({selectedTeacherCoreSubjects.length} môn) — Chọn đúng 1 môn cho ca này:
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Hiển thị số ca/tuần hiện tại của từng môn để bạn cân bằng khối lượng giảng dạy đồng đều.
                      </p>
                    </div>
                    {slotSubjectValidation.ok ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 text-[11px] font-bold">
                        <Check className="w-3.5 h-3.5" />
                        Ca này dạy: {slotDraft.subject}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-100 text-red-900 text-[11px] font-bold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Bắt buộc chọn 1 môn cụ thể
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {selectedTeacherCoreSubjects.map((sub) => {
                      const active = subjectsAreEquivalent(slotDraft.subject, sub);
                      const count = selectedTeacherSubjectLoads.get(sub) || 0;
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => setSlotDraft((prev) => ({ ...prev, subject: sub }))}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                            active
                              ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                              : 'bg-white text-slate-800 border-indigo-200 hover:border-blue-500 hover:bg-blue-50'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-full flex items-center justify-center border ${
                              active ? 'bg-white border-white text-blue-900' : 'border-slate-300'
                            }`}
                          >
                            {active && <Check className="w-2.5 h-2.5" />}
                          </span>
                          <span>{sub}</span>
                          <span
                            className={`text-[10px] font-mono-num px-1.5 py-0.5 rounded ${
                              active ? 'bg-blue-800 text-blue-100' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {count} ca/tuần
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Phân nhóm trong ca (để chia nhiều GV Trả bài song song)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={slotDraft.groupLabel}
                    onChange={(e) => setSlotDraft({ ...slotDraft, groupLabel: e.target.value })}
                    placeholder={slotDraft.slotType === 'MAIN' ? 'Cả lớp (để trống)' : 'VD: Nhóm 1, Nhóm 2...'}
                    list="nhantri-small-group-presets"
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                  />
                  <datalist id="nhantri-small-group-presets">
                    {SMALL_GROUP_PRESETS.map((g) => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Ghi chú ca học</label>
                <input
                  type="text"
                  value={slotDraft.note}
                  onChange={(e) => setSlotDraft({ ...slotDraft, note: e.target.value })}
                  placeholder="Ghi chú nội dung, lưu ý học sinh..."
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Trạng thái ca</label>
                <select
                  value={slotDraft.status}
                  onChange={(e) =>
                    setSlotDraft({ ...slotDraft, status: e.target.value as TimetableSlot['status'] })
                  }
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="SCHEDULED">Đang xếp lịch</option>
                  <option value="SUBSTITUTED">Đã bố trí dạy thay</option>
                  <option value="TEACHER_ABSENT">GV báo nghỉ</option>
                  <option value="OFF">Tạm nghỉ / Tắt</option>
                </select>
              </div>
            </div>

            {slotDraft.slotType !== 'MAIN' && Array.isArray(slotDraft.studentIds) && slotDraft.studentIds.length > 0 && (
              <div className="p-3 rounded-lg bg-teal-50/70 border border-teal-200 text-xs text-teal-950 space-y-1">
                <p className="font-bold">
                  Danh sách học sinh thuộc {slotDraft.groupLabel || 'nhóm này'} ({slotDraft.studentIds.length} HS):
                </p>
                <p className="text-slate-700 leading-relaxed">
                  {slotDraft.studentIds
                    .map((id, idx) => `${idx + 1}. ${workspace.students.find((s) => s.id === id)?.fullName || id}`)
                    .join('  ·  ')}
                </p>
              </div>
            )}

            {/* Live 6-Layer Conflict Result + Soft Warnings */}
            {!draftConstraintResult.valid ? (
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 space-y-2">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Phát hiện xung đột (Kiểm duyệt chéo TKB Chính ↔ TKB Phụ &amp; 6 lớp ràng buộc):
                </p>
                {draftConstraintResult.hardConflicts.map((msg, i) => (
                  <p key={i}>• {msg}</p>
                ))}
                {draftConstraintResult.roomOnlyConflict && draftConstraintResult.suggestedFreeRooms.length > 0 && (
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-800">Đổi nhanh sang phòng trống:</span>
                    {draftConstraintResult.suggestedFreeRooms.map((rm) => (
                      <button
                        key={rm.id}
                        type="button"
                        onClick={() => setSlotDraft({ ...slotDraft, roomId: rm.id, room: rm.name })}
                        className="px-2.5 py-1 bg-white border border-blue-300 text-blue-900 font-semibold rounded hover:bg-blue-50 cursor-pointer"
                      >
                        {rm.name} ({resolveCampusFromRoom(rm)})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-emerald-700 font-medium flex items-center gap-1.5">
                  <Check className="w-4 h-4" />
                  Hợp lệ cả 6 lớp: không trùng GV, phòng trống, khớp lịch rảnh &amp; đảm bảo loại trừ 2 chiều TKB Chính ↔ TKB Phụ.
                </p>
                {draftConstraintResult.warnings && draftConstraintResult.warnings.length > 0 && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                      Lưu ý tối ưu điều phối (vẫn cho phép lưu):
                    </p>
                    {draftConstraintResult.warnings.map((w, idx) => (
                      <p key={idx}>• {w}</p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 1-Click Clone Slot to Other Days (e.g. T2 -> T4, T6) */}
            {editorMode === 'EDIT' && editingSlotId && (
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                    <Copy className="w-3.5 h-3.5 text-blue-800" />
                    Nhân bản nhanh ca này sang Thứ khác (tự chọn phòng trống nếu trùng phòng):
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {DAYS.filter((d) => d.code !== slotDraft.day).map((d) => {
                    const active = cloneTargetDays.includes(d.code);
                    return (
                      <button
                        key={d.code}
                        type="button"
                        onClick={() =>
                          setCloneTargetDays((prev) =>
                            prev.includes(d.code) ? prev.filter((x) => x !== d.code) : [...prev, d.code],
                          )
                        }
                        className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-bold border cursor-pointer transition ${
                          active
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-blue-800'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    disabled={cloningSlot || cloneTargetDays.length === 0}
                    onClick={() => void handleCloneSlotToDays()}
                    className="ml-auto min-h-[34px] px-3 py-1 rounded-lg bg-blue-900 text-white text-xs font-bold hover:bg-blue-800 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                  >
                    {cloningSlot
                      ? 'Đang nhân bản...'
                      : `Nhân bản sang ${cloneTargetDays.length} Thứ`}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              {editorMode === 'EDIT' && editingSlotId ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = workspace.timetable.find((s) => s.id === editingSlotId);
                      setEditorMode(null);
                      if (target) handleOpenSubstitute(target);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>Tìm GV dạy thay</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteSlot(editingSlotId)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa ca</span>
                  </button>
                </div>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditorMode(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={busy || !draftConstraintResult.valid}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Đang lưu...' : editorMode === 'CREATE' ? 'Thêm vào TKB' : 'Lưu thay đổi'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: 2-WAY SWAP CONFIRMATION MODAL                                */}
      {/* ===================================================================== */}
      {swapConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
          <div className="bg-white border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-2xl max-w-lg w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-safe space-y-5 shadow-2xl animate-sheet-up sm:animate-fade-in">
            <div className="sm:hidden flex justify-center -mt-1 pb-1" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
                  <ArrowLeftRight className="w-4 h-4" />
                  <span>Xác nhận Hoán đổi 2 chiều (Atomic Swap)</span>
                </p>
                <h3 className="text-base font-bold text-slate-950 mt-1">
                  Đổi chéo lịch &amp; phòng học giữa 2 ca học
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSwapConfirm(null)}
                className="text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <p className="font-bold text-blue-950">
                  Ca A: {swapConfirm.source.centerClass} · {swapConfirm.source.subject} ({swapConfirm.source.teacherName})
                </p>
                <p className="text-slate-600">
                  Từ: <span className="font-mono-num">{dayLabel(swapConfirm.source.day)} · {shiftLabel(swapConfirm.source.period, swapConfirm.source.shift)} · {swapConfirm.source.room}</span>
                </p>
                <p className="text-emerald-800 font-semibold">
                  Sang: <span className="font-mono-num">{dayLabel(swapConfirm.target.day)} · {shiftLabel(swapConfirm.target.period, swapConfirm.target.shift)} · {swapConfirm.target.room}</span>
                </p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <p className="font-bold text-blue-950">
                  Ca B: {swapConfirm.target.centerClass} · {swapConfirm.target.subject} ({swapConfirm.target.teacherName})
                </p>
                <p className="text-slate-600">
                  Từ: <span className="font-mono-num">{dayLabel(swapConfirm.target.day)} · {shiftLabel(swapConfirm.target.period, swapConfirm.target.shift)} · {swapConfirm.target.room}</span>
                </p>
                <p className="text-emerald-800 font-semibold">
                  Sang: <span className="font-mono-num">{dayLabel(swapConfirm.source.day)} · {shiftLabel(swapConfirm.source.period, swapConfirm.source.shift)} · {swapConfirm.source.room}</span>
                </p>
              </div>
            </div>

            <p className="text-xs text-emerald-700 flex items-center gap-1.5 font-medium">
              <Check className="w-4 h-4 shrink-0" />
              Cả 2 vị trí mới đều hợp lệ: không trùng giáo viên, không trùng học sinh, khớp lịch rảnh &amp; không trùng ngày nghỉ.
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSwapConfirm(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  executeMoveOrSwap({
                    slotId: swapConfirm.source.id,
                    targetDay: swapConfirm.target.day,
                    targetPeriod: swapConfirm.target.period,
                    targetShift: swapConfirm.target.shift,
                    swapWithSlotId: swapConfirm.target.id,
                  })
                }
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Đang hoán đổi...' : 'Xác nhận Hoán đổi 2 chiều'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 3: SUBSTITUTE TEACHER PICKER (2-GROUP + AVAILABILITY AWARE)     */}
      {/* ===================================================================== */}
      {subModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
          <div className="bg-white border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-2xl max-w-lg w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-safe space-y-5 shadow-2xl animate-sheet-up sm:animate-fade-in">
            <div className="sm:hidden flex justify-center -mt-1 pb-1" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-red-700">Bố trí Giáo viên dạy thay (Lọc đủ 6 lớp)</p>
                <h3 className="text-lg font-bold text-slate-950 mt-0.5">
                  {subModal.slot.centerClass} · {subModal.slot.subject} ({dayLabel(subModal.slot.day)}{' '}
                  {subModal.slot.timeRange})
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Hiện tại: <strong>{subModal.slot.teacherName}</strong> · {subModal.slot.room}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubModal(null)}
                className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              <p className="text-xs font-semibold text-slate-700">
                Giáo viên đang rảnh, không trùng lịch và không xin nghỉ trong ca này:
              </p>
              {subModal.substituteTeachers.length === 0 ? (
                <p className="text-xs text-slate-500 p-3 bg-slate-50 rounded-lg">
                  Không có giáo viên nào đăng ký rảnh trong ca này. Bạn có thể chuyển sang Ca Tối Trả bài bên dưới.
                </p>
              ) : (
                subModal.substituteTeachers.map((t) => (
                  <div
                    key={t.teacherId}
                    className="p-3 border border-slate-200 rounded-lg flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-950">{t.fullName}</p>
                      <p className="text-xs text-slate-600">
                        {t.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả bài' : 'GV Bộ môn'} · {t.subjects.join(', ')}
                      </p>
                      <p className="text-[11px] text-emerald-700 font-medium mt-0.5">{t.matchScore}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleApplySubstitute({ newTeacherId: t.teacherId })}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Chọn dạy thay
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                <p className="font-semibold text-slate-900">Hoặc chuyển sang Ca Tối Trả bài / Học bù</p>
                <p>{subModal.eveningMakeupSuggestion.reason}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleApplySubstitute({ action: 'MOVE_TO_EVENING_MAKEUP' })}
                className="px-3 py-2 text-xs font-semibold text-amber-900 bg-amber-100 rounded-lg hover:bg-amber-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 inline mr-1" />
                Dời sang Tối 17h30
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin/Manager Student Official School Timetables & Conflict Inspector */}
      {activeTab === 'SCHOOL_SCHEDULES' && canEdit && (() => {
        const q = schoolScheduleSearch.trim().toLowerCase();
        const studentRows = workspace.students
          .filter((st) => {
            if (!q) return true;
            return (
              st.fullName.toLowerCase().includes(q) ||
              st.code.toLowerCase().includes(q) ||
              st.centerClass.toLowerCase().includes(q) ||
              (st.schoolClass || '').toLowerCase().includes(q)
            );
          })
          .map((st) => {
            const centerSlots = getPersonalSlotsForStudent(st, workspace.timetable);
            const rawSchool = (workspace.schoolSchedules || []).filter(
              (s) => s.studentId === st.id && s.kind !== 'EXAM',
            );
            const annotated = annotateSchoolScheduleConflicts(rawSchool, centerSlots);
            const conflicts = annotated.filter((it) => Boolean(it.conflictNote)).length;
            return { student: st, centerSlots, annotated, conflicts };
          })
          .sort((a, b) => b.conflicts - a.conflicts || b.annotated.length - a.annotated.length);

        const activeRow =
          studentRows.find((r) => r.student.id === selectedSchoolStudentId) || studentRows[0] || null;

        return (
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-4 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-200 space-y-2.5">
                <div>
                  <h2 className="text-sm font-bold text-slate-950">
                    TKB Chính khóa Học sinh ({studentRows.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Chọn học sinh để đối chiếu lịch trường với lịch trung tâm và xử lý ca trùng giờ.
                  </p>
                </div>
                <input
                  type="text"
                  value={schoolScheduleSearch}
                  onChange={(e) => setSchoolScheduleSearch(e.target.value)}
                  placeholder="Tìm tên HS, mã HS, lớp trường/TT..."
                  className="w-full min-h-[40px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
                {studentRows.length === 0 ? (
                  <p className="p-5 text-xs text-slate-500 text-center">
                    Chưa có học sinh nào trong danh sách.
                  </p>
                ) : (
                  studentRows.map((row) => {
                    const selected = activeRow?.student.id === row.student.id;
                    return (
                      <button
                        key={row.student.id}
                        type="button"
                        onClick={() => setSelectedSchoolStudentId(row.student.id)}
                        className={`w-full p-3.5 text-left flex items-center gap-3 transition cursor-pointer ${
                          selected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <StudentAvatarThumb student={row.student} size="sm" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-slate-950 truncate">
                            {row.student.fullName}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            Lớp trường: <strong className="text-[#0F766E]">{row.student.schoolClass || '—'}</strong> · TT:{' '}
                            <strong className="text-[#1E3A8A]">{row.student.centerClass}</strong>
                          </div>
                          <div className="text-[11px] font-mono-num mt-0.5 flex items-center gap-2">
                            <span className="text-slate-600">{row.annotated.length} tiết trường</span>
                            {row.conflicts > 0 && (
                              <span className="font-bold text-amber-800">· ⚠ {row.conflicts} trùng ca TT</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="xl:col-span-8 space-y-4">
              {activeRow ? (
                <>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <StudentAvatarThumb student={activeRow.student} size="md" />
                      <div className="min-w-0">
                        <h3 className="text-base font-extrabold text-slate-950 truncate">
                          {activeRow.student.fullName} ({activeRow.student.code})
                        </h3>
                        <p className="text-xs text-slate-600">
                          Lớp tại trường:{' '}
                          <strong className="text-[#0F766E]">{activeRow.student.schoolClass || 'Chưa nhập'}</strong> · Lớp TT:{' '}
                          <strong className="text-[#1E3A8A]">{activeRow.student.centerClass}</strong> ({activeRow.centerSlots.length} ca)
                        </p>
                      </div>
                    </div>
                    <PersonalTimetableActionBar
                      ownerTitle={`Thời khóa biểu · ${activeRow.student.fullName}`}
                      ownerSubtitle={`Lớp trường: ${activeRow.student.schoolClass || '—'} · Lớp TT: ${activeRow.student.centerClass}`}
                      roleLabel="Hồ sơ Học vụ Nhân Trí"
                      fileBaseName={`TKB_${activeRow.student.code}_${activeRow.student.fullName.replace(/\s+/g, '_')}`}
                      student={activeRow.student}
                      centerSlots={activeRow.centerSlots}
                      schoolItems={activeRow.annotated}
                      defaultScope="BOTH"
                      siteConfig={siteConfig}
                      onNotify={(msg) => setStatusMessage(msg)}
                    />
                  </div>

                  <OfficialSchoolTimetablePanel
                    student={activeRow.student}
                    schoolSchedules={workspace.schoolSchedules || []}
                    centerSlots={activeRow.centerSlots}
                    canEdit={canEdit}
                    onSaved={async () => {
                      await onRefresh();
                    }}
                    onNotify={(msg) => setStatusMessage(msg)}
                  />
                </>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                  Thêm học sinh để bắt đầu theo dõi Thời khóa biểu Chính khóa tại trường.
                </div>
              )}
            </div>
          </section>
        );
      })()}

      {/* Multi-Dimensional Smart Ingestion Studio (Timetable / Teachers) */}
      {smartImportEntity && (
        <UniversalSmartImportModal
          open={Boolean(smartImportEntity)}
          entityType={smartImportEntity}
          workspace={workspace}
          onClose={() => setSmartImportEntity(null)}
          onSuccess={async (msg) => {
            await onRefresh();
            setStatusMessage(msg);
          }}
        />
      )}

      {/* Personalized Branded A4 Timetable PDF & Batch Dispatch Hub */}
      <TimetablePdfDispatchModal
        open={pdfDispatchOpen}
        workspace={workspace}
        siteConfig={siteConfig}
        onClose={() => setPdfDispatchOpen(false)}
        onDispatched={async () => {
          await onRefresh();
          setStatusMessage('Đã ghi nhận gửi Thời khóa biểu cá nhân hóa tới Phụ huynh / Học sinh / Giáo viên.');
        }}
      />

      {/* 1-Click Conflict-Free Auto-Scheduler Modal */}
      <TimetableAutoSchedulerModal
        open={autoSchedulerOpen}
        workspace={workspace}
        defaultClass={classFilter !== 'Tất cả lớp' ? classFilter : undefined}
        onClose={() => setAutoSchedulerOpen(false)}
        onSuccess={async (msg) => {
          await onRefresh();
          setStatusMessage(msg);
        }}
      />
    </div>
  );
};
