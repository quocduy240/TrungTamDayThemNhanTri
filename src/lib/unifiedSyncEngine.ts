// Shared Pure 360° Sync Engine (runs identically in Vite Frontend, Express, and Cloudflare Worker)
import type {
  AppNotification,
  ClassExamAssignment,
  DatabaseState,
  NationalExam,
  SchoolScheduleItem,
  Student,
  Timeline360Item,
  TimetableSlot,
  UserRole,
} from '../types.ts';

function parseMinutes(hhmm: string): number {
  const m = String(hhmm || '').match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
  if (!m) return -1;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return -1;
  return h * 60 + min;
}

function parseSlotTimeRange(timeRange: string): { start: number; end: number } | null {
  const parts = String(timeRange || '').split(/[-–—]/);
  if (parts.length < 2) return null;
  const start = parseMinutes(parts[0]);
  const end = parseMinutes(parts[1]);
  if (start < 0 || end <= start) return null;
  return { start, end };
}

export function normalizeDayOfWeekNumber(raw: number | string): number {
  if (typeof raw === 'number' && raw >= 2 && raw <= 8) return raw;
  const s = String(raw || '').toLowerCase();
  if (s.includes('chủ nhật') || s.includes('cn') || s === '8' || s === '0' || s === 'sun') return 8;
  const digit = s.match(/[2-7]/);
  if (digit) return Number(digit[0]);
  return 2;
}

export function formatDayOfWeekVn(day: number): string {
  if (day === 8) return 'Chủ nhật';
  if (day >= 2 && day <= 7) return `Thứ ${day}`;
  return `Thứ ${day}`;
}

export interface ScheduleConflictResult {
  item: SchoolScheduleItem;
  conflictSlot?: TimetableSlot;
  conflictNote?: string;
  daysUntilExam?: number;
}

/**
 * Checks a student's photographed school timetable / exam schedule against Nhân Trí center slots
 * to surface exact overlap warnings and upcoming 7-day school exam alerts for teachers.
 */
export function detectTimetableConflicts(
  schoolItems: SchoolScheduleItem[],
  centerSlots: TimetableSlot[],
  studentCenterClass: string,
): ScheduleConflictResult[] {
  const targetNorm = String(studentCenterClass || '').trim().toLowerCase();
  const classSlots = (centerSlots || []).filter(
    (s) => String(s.centerClass || '').trim().toLowerCase() === targetNorm,
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return (schoolItems || []).map((item) => {
    const startA = parseMinutes(item.startTime);
    const endA = parseMinutes(item.endTime);
    let conflictSlot: TimetableSlot | undefined;
    let conflictNote: string | undefined;

    if (startA >= 0 && endA > startA) {
      for (const slot of classSlots) {
        const slotDay = normalizeDayOfWeekNumber(slot.day);
        if (slotDay !== item.dayOfWeek) continue;
        const range = parseSlotTimeRange(slot.timeRange);
        if (!range) continue;
        // Overlap check
        if (startA < range.end && endA > range.start) {
          conflictSlot = slot;
          conflictNote = `Trùng giờ học ${slot.subject} tại Nhân Trí (${formatDayOfWeekVn(slotDay)} · ${slot.timeRange} · ${slot.room})`;
          break;
        }
      }
    }

    let daysUntilExam: number | undefined;
    if (item.kind === 'EXAM' && item.examDate) {
      const exDate = new Date(`${item.examDate}T00:00:00`);
      if (!Number.isNaN(exDate.getTime())) {
        daysUntilExam = Math.round((exDate.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
      }
    }

    return {
      item: {
        ...item,
        conflictWithSlotId: conflictSlot?.id || item.conflictWithSlotId,
        conflictNote: conflictNote || item.conflictNote,
      },
      conflictSlot,
      conflictNote,
      daysUntilExam,
    };
  });
}

function escapeIcsText(input: string): string {
  return String(input || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .slice(0, 300);
}

const ICS_DAY_MAP: Record<number, string> = {
  2: 'MO',
  3: 'TU',
  4: 'WE',
  5: 'TH',
  6: 'FR',
  7: 'SA',
  8: 'SU',
};

function nextOccurrenceDateYmd(dayOfWeek: number): string {
  // JS getDay(): 0=Sun, 1=Mon..6=Sat. Our dayOfWeek: 2=Mon..7=Sat, 8=Sun.
  const targetJsDay = dayOfWeek === 8 ? 0 : dayOfWeek - 1;
  const d = new Date();
  const diff = (targetJsDay - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function formatIcsTimeHHMM(hhmm: string, fallback = '173000'): string {
  const m = String(hhmm || '').match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
  if (!m) return fallback;
  return `${String(Number(m[1])).padStart(2, '0')}${m[2]}00`;
}

/**
 * Generates an RFC 5545 compliant .ics calendar feed for Google Calendar / Apple Calendar live sync.
 */
export function buildPersonalIcsCalendar(params: {
  calendarTitle: string;
  centerName: string;
  slots: TimetableSlot[];
  schoolExams?: SchoolScheduleItem[];
  assignments?: ClassExamAssignment[];
}): string {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Trung Tam Nhan Tri//Live Timetable Sync 360//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(params.calendarTitle)}`,
    'X-WR-TIMEZONE:Asia/Ho_Chi_Minh',
  ];

  for (const slot of params.slots || []) {
    const dayNum = normalizeDayOfWeekNumber(slot.day);
    const byDay = ICS_DAY_MAP[dayNum] || 'MO';
    const baseDate = nextOccurrenceDateYmd(dayNum);
    const parts = String(slot.timeRange || '17:30 - 19:00').split(/[-–—]/);
    const dtStart = `${baseDate}T${formatIcsTimeHHMM(parts[0] || '17:30', '173000')}`;
    const dtEnd = `${baseDate}T${formatIcsTimeHHMM(parts[1] || '19:00', '190000')}`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:slot-${escapeIcsText(slot.id)}@daythemnhantri.com`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;TZID=Asia/Ho_Chi_Minh:${dtStart}`,
      `DTEND;TZID=Asia/Ho_Chi_Minh:${dtEnd}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
      `SUMMARY:${escapeIcsText(`[Nhân Trí] ${slot.subject} · ${slot.centerClass}`)}`,
      `LOCATION:${escapeIcsText(`${slot.room} · ${params.centerName}`)}`,
      `DESCRIPTION:${escapeIcsText(`GV: ${slot.teacherName} | Lớp: ${slot.centerClass} | Phòng: ${slot.room}`)}`,
      'END:VEVENT',
    );
  }

  for (const ex of params.schoolExams || []) {
    if (ex.kind !== 'EXAM' || !ex.examDate) continue;
    const ymd = ex.examDate.replace(/[^0-9]/g, '').slice(0, 8);
    if (ymd.length !== 8) continue;
    lines.push(
      'BEGIN:VEVENT',
      `UID:schoolexam-${escapeIcsText(ex.id)}@daythemnhantri.com`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${ymd}`,
      `SUMMARY:${escapeIcsText(`[Lịch thi trường] ${ex.subject} · ${ex.studentName}`)}`,
      `DESCRIPTION:${escapeIcsText(ex.note || 'Lịch kiểm tra ở trường đồng bộ từ ảnh chụp.')}`,
      'END:VEVENT',
    );
  }

  for (const asg of params.assignments || []) {
    const ymd = String(asg.dueDate || '').replace(/[^0-9]/g, '').slice(0, 8);
    if (ymd.length !== 8) continue;
    lines.push(
      'BEGIN:VEVENT',
      `UID:examdue-${escapeIcsText(asg.id)}@daythemnhantri.com`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${ymd}`,
      `SUMMARY:${escapeIcsText(`[Hạn nộp đề] ${asg.examTitle} (${asg.targetClass})`)}`,
      `DESCRIPTION:${escapeIcsText(`Môn ${asg.subject} · Giao bởi ${asg.assignedBy}`)}`,
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export interface MissedQuestionHotspot {
  questionId: string;
  questionIndex: number;
  prompt: string;
  missCount: number;
  missRatePercent: number;
  missedStudentNames: string[];
}

export interface ClassExamAnalytics {
  assignmentId: string;
  examTitle: string;
  subject: string;
  targetClass: string;
  dueDate: string;
  totalClassStudents: number;
  submittedCount: number;
  averageScore: number | null;
  topMissedQuestions: MissedQuestionHotspot[];
}

/**
 * Computes per-class submission coverage and Top Most-Missed Questions for teachers
 * before the next class session.
 */
export function computeExamClassAnalytics(
  assignment: ClassExamAssignment,
  exam: NationalExam | undefined,
  studentsInClass: Student[],
): ClassExamAnalytics {
  const subs = assignment.submissions || [];
  const submittedCount = subs.length;
  const averageScore =
    submittedCount > 0
      ? Math.round((subs.reduce((acc, s) => acc + s.score, 0) / submittedCount) * 10) / 10
      : null;

  const missMap = new Map<string, string[]>();
  for (const sub of subs) {
    for (const qId of sub.missedQuestionIds || []) {
      const list = missMap.get(qId) || [];
      if (!list.includes(sub.studentName)) list.push(sub.studentName);
      missMap.set(qId, list);
    }
  }

  const questions = exam?.questions || [];
  const hotspots: MissedQuestionHotspot[] = [];
  for (const [qId, names] of missMap.entries()) {
    const qIdx = questions.findIndex((q) => q.id === qId);
    const qObj = qIdx >= 0 ? questions[qIdx] : undefined;
    hotspots.push({
      questionId: qId,
      questionIndex: qIdx >= 0 ? qIdx + 1 : 0,
      prompt: qObj?.prompt || `Câu hỏi mã ${qId}`,
      missCount: names.length,
      missRatePercent: submittedCount > 0 ? Math.round((names.length / submittedCount) * 100) : 0,
      missedStudentNames: names,
    });
  }

  hotspots.sort((a, b) => b.missCount - a.missCount);

  return {
    assignmentId: assignment.id,
    examTitle: assignment.examTitle,
    subject: assignment.subject,
    targetClass: assignment.targetClass,
    dueDate: assignment.dueDate,
    totalClassStudents: Math.max(studentsInClass.length, submittedCount),
    submittedCount,
    averageScore,
    topMissedQuestions: hotspots.slice(0, 5),
  };
}

/**
 * Classifies notifications into URGENT (immediate push) vs DIGEST (evening/weekend batch)
 * to eliminate alert fatigue while never missing safety or schedule emergencies.
 */
export function classifyNotificationPriority(n: Pick<AppNotification, 'title' | 'body'>): 'URGENT' | 'DIGEST' {
  const hay = `${n.title || ''} ${n.body || ''}`.toLowerCase();
  if (
    hay.includes('vắng không phép') ||
    hay.includes('khẩn') ||
    hay.includes('đổi phòng') ||
    hay.includes('đổi giờ') ||
    hay.includes('nghỉ đột xuất') ||
    hay.includes('trùng lịch') ||
    hay.includes('bất thường') ||
    hay.includes('cảnh báo') ||
    hay.includes('lịch thi')
  ) {
    return 'URGENT';
  }
  return 'DIGEST';
}

/**
 * Unified 360° Single-Source-of-Truth Timeline for a Student (shared by Student, Parent, Teacher & Admin).
 */
export function buildStudent360Timeline(
  db: Pick<
    DatabaseState,
    | 'students'
    | 'scores'
    | 'attendance'
    | 'timetableChanges'
    | 'schoolSchedules'
    | 'classExamAssignments'
    | 'pedagogicalNotes'
  >,
  studentId: string,
): Timeline360Item[] {
  const student = (db.students || []).find((s) => s.id === studentId);
  if (!student) return [];
  const items: Timeline360Item[] = [];

  // 1. Scores (including photo-captured & verified)
  for (const sc of db.scores || []) {
    if (sc.studentId !== student.id) continue;
    const statusLabel =
      sc.verificationStatus === 'PENDING_VERIFY'
        ? 'Chờ GV duyệt'
        : sc.verificationStatus === 'FLAGGED'
          ? 'Cần kiểm tra lại'
          : 'Đã xác thực';
    items.push({
      id: `tl-score-${sc.id}`,
      timestamp: sc.date || new Date().toISOString(),
      category: 'SCORE',
      priority: sc.score < 6.5 || sc.verificationStatus === 'FLAGGED' ? 'URGENT' : 'NORMAL',
      title: `Điểm ${sc.subject}: ${sc.score.toFixed(1)}/10 (${statusLabel})`,
      detail: sc.aiSummary || `Bài kiểm tra ${sc.examType} · Ghi nhận vào sổ điểm GDPT 2018.`,
      actor: sc.submittedByName || sc.verifiedBy || 'Giáo viên bộ môn',
      badgeText: `${sc.score.toFixed(1)} đ`,
      mediaUrl: sc.imageUrl,
    });
  }

  // 2. Class Exam Assignments & submissions
  for (const asg of db.classExamAssignments || []) {
    if (String(asg.targetClass).toLowerCase() !== String(student.centerClass).toLowerCase()) continue;
    const sub = (asg.submissions || []).find((s) => s.studentId === student.id);
    items.push({
      id: `tl-exam-${asg.id}`,
      timestamp: sub?.submittedAt || asg.assignedAt,
      category: 'EXAM',
      priority: !sub ? 'URGENT' : 'NORMAL',
      title: sub
        ? `Đã nộp đề ${asg.examTitle}: ${sub.score.toFixed(1)}/10`
        : `Đề cần làm: ${asg.examTitle} (Hạn ${asg.dueDate})`,
      detail: sub
        ? `Đúng ${sub.correctCount}/${sub.totalQuestions} câu · ${sub.missedQuestionIds.length} câu đã đưa vào Thử thách sửa sai 5 phút.`
        : `Giáo viên ${asg.assignedBy} giao cho lớp ${asg.targetClass}.`,
      actor: asg.assignedBy,
      badgeText: sub ? `${sub.score.toFixed(1)} đ` : `Hạn ${asg.dueDate}`,
    });
  }

  // 3. School Exams & Timetable Conflicts
  for (const sch of db.schoolSchedules || []) {
    if (sch.studentId !== student.id) continue;
    if (sch.kind === 'EXAM' || sch.conflictNote) {
      items.push({
        id: `tl-school-${sch.id}`,
        timestamp: sch.examDate || sch.createdAt,
        category: sch.kind === 'EXAM' ? 'SCHOOL_EXAM' : 'TIMETABLE',
        priority: 'URGENT',
        title:
          sch.kind === 'EXAM'
            ? `Lịch thi ở trường: ${sch.subject}${sch.examDate ? ` (${sch.examDate})` : ''}`
            : `Cảnh báo trùng lịch môn ${sch.subject}`,
        detail:
          sch.conflictNote ||
          `${formatDayOfWeekVn(sch.dayOfWeek)} · ${sch.startTime}–${sch.endTime}${sch.note ? ` · ${sch.note}` : ''}`,
        badgeText: sch.kind === 'EXAM' ? 'Thi ở trường' : 'Trùng lịch',
        mediaUrl: sch.sourcePhotoUrl,
      });
    }
  }

  // 4. Center Timetable Changes impacting student's class
  for (const ev of (db.timetableChanges || []).slice(0, 12)) {
    const classHit =
      String(ev.after?.centerClass || ev.before?.centerClass || '').toLowerCase() ===
      String(student.centerClass).toLowerCase();
    if (!classHit) continue;
    items.push({
      id: `tl-tt-${ev.id}`,
      timestamp: ev.createdAt,
      category: 'TIMETABLE',
      priority: 'URGENT',
      title: `Cập nhật TKB lớp ${student.centerClass}: ${ev.summary}`,
      detail: ev.after
        ? `Lịch mới: ${ev.after.day} · ${ev.after.timeRange} · ${ev.after.room} (GV ${ev.after.teacherName})`
        : 'Vui lòng xem chi tiết Thời khóa biểu lớp.',
      actor: ev.updatedBy,
      badgeText: 'Đổi lịch',
    });
  }

  // 5. Recent Attendance
  for (const att of (db.attendance || []).filter((a) => a.studentId === student.id).slice(0, 12)) {
    const statusLabel =
      att.status === 'ABSENT'
        ? 'Vắng không phép'
        : att.status === 'LATE'
          ? 'Đi học trễ'
          : att.status === 'EXCUSED'
            ? 'Nghỉ có phép'
            : att.status === 'MAKEUP_EVENING'
              ? 'Học bù ca tối'
              : 'Có mặt đúng giờ';
    items.push({
      id: `tl-att-${att.id}`,
      timestamp: att.date,
      category: 'ATTENDANCE',
      priority: att.status === 'ABSENT' || att.status === 'LATE' ? 'URGENT' : 'NORMAL',
      title: `Điểm danh ${att.shiftLabel}: ${statusLabel}`,
      detail: att.note || `Lớp ${att.centerClass}`,
      badgeText: statusLabel,
    });
  }

  // 6. Pedagogical & Care Notes
  for (const note of (db.pedagogicalNotes || []).filter((n) => n.studentId === student.id).slice(0, 12)) {
    items.push({
      id: `tl-note-${note.id}`,
      timestamp: note.createdAt,
      category: 'NOTE',
      priority: note.priority === 'HIGH' ? 'URGENT' : 'NORMAL',
      title: `Ghi chú ${note.subject} · ${note.authorName}`,
      detail: note.content,
      actor: note.authorName,
      badgeText: note.type === 'PRAISE' ? 'Khen ngợi' : note.type === 'REMEDIAL' ? 'Cần kèm riêng' : 'Nhận xét',
    });
  }

  items.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  return items.slice(0, 40);
}

export function canUserAccessStudent(
  user: { role: UserRole; linkedStudentId?: string; linkedStudentIds?: string[] },
  studentId: string,
): boolean {
  if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'MANAGER' || user.role === 'TEACHER') {
    return true;
  }
  if (user.linkedStudentId && user.linkedStudentId === studentId) return true;
  if (Array.isArray(user.linkedStudentIds) && user.linkedStudentIds.includes(studentId)) return true;
  return false;
}
