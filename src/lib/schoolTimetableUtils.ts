import type {
  CenterClassConfig,
  DayOfWeek,
  EducationLevel,
  SchoolScheduleItem,
  Student,
  Teacher,
  TimetableSlot,
} from '../types';

export interface SchoolPeriodSlotMeta {
  session: 'SANG' | 'CHIEU';
  lessonPeriod: 1 | 2 | 3 | 4 | 5;
  label: string;
  startTime: string;
  endTime: string;
}

export const SCHOOL_DAYS: Array<{ dayOfWeek: number; code: DayOfWeek; label: string; short: string }> = [
  { dayOfWeek: 2, code: 'T2', label: 'Thứ 2', short: 'T2' },
  { dayOfWeek: 3, code: 'T3', label: 'Thứ 3', short: 'T3' },
  { dayOfWeek: 4, code: 'T4', label: 'Thứ 4', short: 'T4' },
  { dayOfWeek: 5, code: 'T5', label: 'Thứ 5', short: 'T5' },
  { dayOfWeek: 6, code: 'T6', label: 'Thứ 6', short: 'T6' },
  { dayOfWeek: 7, code: 'T7', label: 'Thứ 7', short: 'T7' },
];

export const SCHOOL_PERIOD_ROWS: SchoolPeriodSlotMeta[] = [
  { session: 'SANG', lessonPeriod: 1, label: 'Tiết 1', startTime: '07:00', endTime: '07:45' },
  { session: 'SANG', lessonPeriod: 2, label: 'Tiết 2', startTime: '07:50', endTime: '08:35' },
  { session: 'SANG', lessonPeriod: 3, label: 'Tiết 3', startTime: '08:50', endTime: '09:35' },
  { session: 'SANG', lessonPeriod: 4, label: 'Tiết 4', startTime: '09:40', endTime: '10:25' },
  { session: 'SANG', lessonPeriod: 5, label: 'Tiết 5', startTime: '10:30', endTime: '11:15' },
  { session: 'CHIEU', lessonPeriod: 1, label: 'Tiết 1', startTime: '13:15', endTime: '14:00' },
  { session: 'CHIEU', lessonPeriod: 2, label: 'Tiết 2', startTime: '14:05', endTime: '14:50' },
  { session: 'CHIEU', lessonPeriod: 3, label: 'Tiết 3', startTime: '15:05', endTime: '15:50' },
  { session: 'CHIEU', lessonPeriod: 4, label: 'Tiết 4', startTime: '15:55', endTime: '16:40' },
  { session: 'CHIEU', lessonPeriod: 5, label: 'Tiết 5', startTime: '16:45', endTime: '17:30' },
];

export const GDPT_SCHOOL_SUBJECT_SUGGESTIONS: string[] = [
  'Toán',
  'Ngữ Văn',
  'Tiếng Anh',
  'Khoa học tự nhiên',
  'Vật Lý',
  'Hóa Học',
  'Sinh Học',
  'Lịch sử & Địa lý',
  'Lịch Sử',
  'Địa Lý',
  'GDCD / GDKT&PL',
  'Tin học',
  'Công nghệ',
  'Thể dục / GDTC',
  'Âm nhạc / Mỹ thuật',
  'HĐTN & Sinh hoạt lớp',
  'Chào cờ',
  'Tiếng Việt',
  'Tự nhiên & Xã hội',
  'Đạo đức',
];

export function dayCodeToNumber(day: DayOfWeek): number {
  const map: Record<DayOfWeek, number> = { T2: 2, T3: 3, T4: 4, T5: 5, T6: 6, T7: 7 };
  return map[day] || 2;
}

export function dayNumberToCode(dayOfWeek: number): DayOfWeek {
  const map: Record<number, DayOfWeek> = { 2: 'T2', 3: 'T3', 4: 'T4', 5: 'T5', 6: 'T6', 7: 'T7' };
  return map[dayOfWeek] || 'T2';
}

export function parseTimeToMinutes(raw: string): number | null {
  const m = String(raw || '').match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (Number.isNaN(h) || Number.isNaN(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function parseCenterSlotMinutes(slot: Pick<TimetableSlot, 'period' | 'shift' | 'timeRange'>): {
  start: number;
  end: number;
} {
  const parts = String(slot.timeRange || '').split(/[-–—]/);
  if (parts.length >= 2) {
    const s = parseTimeToMinutes(parts[0]);
    const e = parseTimeToMinutes(parts[1]);
    if (s !== null && e !== null && e > s) {
      return { start: s, end: e };
    }
  }
  if (slot.period === 'SANG') {
    return slot.shift === 'CA_1' ? { start: 7 * 60 + 30, end: 9 * 60 + 30 } : { start: 9 * 60 + 30, end: 11 * 60 + 30 };
  }
  if (slot.period === 'CHIEU') {
    return slot.shift === 'CA_1' ? { start: 14 * 60, end: 15 * 60 + 30 } : { start: 15 * 60 + 30, end: 17 * 60 };
  }
  return slot.shift === 'CA_1' ? { start: 17 * 60 + 30, end: 19 * 60 } : { start: 19 * 60, end: 20 * 60 + 30 };
}

export function inferSessionAndPeriod(item: Pick<SchoolScheduleItem, 'session' | 'lessonPeriod' | 'startTime'>): {
  session: 'SANG' | 'CHIEU';
  lessonPeriod: 1 | 2 | 3 | 4 | 5;
} {
  if (
    (item.session === 'SANG' || item.session === 'CHIEU') &&
    item.lessonPeriod &&
    item.lessonPeriod >= 1 &&
    item.lessonPeriod <= 5
  ) {
    return { session: item.session, lessonPeriod: item.lessonPeriod };
  }
  const mins = parseTimeToMinutes(item.startTime);
  if (mins === null) return { session: 'SANG', lessonPeriod: 1 };
  const session: 'SANG' | 'CHIEU' = mins < 12 * 60 + 30 ? 'SANG' : 'CHIEU';
  const rows = SCHOOL_PERIOD_ROWS.filter((r) => r.session === session);
  let best = rows[0];
  let bestDiff = Infinity;
  for (const r of rows) {
    const rMin = parseTimeToMinutes(r.startTime) ?? 0;
    const diff = Math.abs(mins - rMin);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = r;
    }
  }
  return { session, lessonPeriod: best.lessonPeriod };
}

export function getPersonalSlotsForStudent(
  student: Pick<Student, 'id' | 'centerClass' | 'enrolledClasses'>,
  allSlots: TimetableSlot[],
): TimetableSlot[] {
  const targetClasses = new Set<string>(
    [student.centerClass, ...(student.enrolledClasses || [])]
      .map((c) => String(c || '').trim().toLowerCase())
      .filter(Boolean),
  );
  return allSlots.filter((sl) => {
    if (Array.isArray(sl.studentIds) && sl.studentIds.length > 0) {
      return sl.studentIds.includes(student.id);
    }
    return targetClasses.has(String(sl.centerClass || '').trim().toLowerCase());
  });
}

export function getPersonalSlotsForTeacher(
  teacher: Pick<Teacher, 'id' | 'name' | 'shortName'>,
  allSlots: TimetableSlot[],
): TimetableSlot[] {
  const normShort = String(teacher.shortName || '').trim().toLowerCase();
  const normFull = String(teacher.name || '').trim().toLowerCase();
  return allSlots.filter((sl) => {
    if (sl.teacherId && sl.teacherId === teacher.id) return true;
    const tn = String(sl.teacherName || '').trim().toLowerCase();
    return Boolean(tn && (tn === normShort || tn === normFull));
  });
}

/**
 * Deterministic overlap engine: compares a student's official school timetable items against
 * their Center Timetable slots and attaches clear conflict metadata to any overlapping item.
 */
export function annotateSchoolScheduleConflicts(
  schoolItems: SchoolScheduleItem[],
  studentCenterSlots: TimetableSlot[],
): SchoolScheduleItem[] {
  return schoolItems.map((item) => {
    const itemDay = dayNumberToCode(item.dayOfWeek);
    const sMin = parseTimeToMinutes(item.startTime);
    const eMin = parseTimeToMinutes(item.endTime);
    if (sMin === null || eMin === null) {
      return { ...item, conflictWithSlotId: undefined, conflictNote: undefined };
    }
    const matched = studentCenterSlots.find((sl) => {
      if (sl.status === 'OFF') return false;
      if (sl.day !== itemDay) return false;
      const centerRange = parseCenterSlotMinutes(sl);
      return sMin < centerRange.end && eMin > centerRange.start;
    });
    if (!matched) {
      return { ...item, conflictWithSlotId: undefined, conflictNote: undefined };
    }
    return {
      ...item,
      conflictWithSlotId: matched.id,
      conflictNote: `Trùng ca Trung tâm: ${matched.subject} (${matched.timeRange} · P.${matched.room})`,
    };
  });
}

export function inferGradeFromClassName(className: string): number {
  const m = String(className || '').match(/\b(1[0-2]|[1-9])\b/) || String(className || '').match(/(1[0-2]|[1-9])/);
  const g = m ? Number(m[1]) : 7;
  return g >= 1 && g <= 12 ? g : 7;
}

export function gradeToEducationLevel(grade: number): EducationLevel {
  if (grade <= 5) return 'CAP_1';
  if (grade <= 9) return 'CAP_2';
  return 'CAP_3';
}

/**
 * Merges explicitly configured CenterClassConfig records with any legacy class names
 * present on existing Students or TimetableSlots so dropdowns always stay complete & sorted.
 */
export function mergeCenterClassCatalog(
  configured: CenterClassConfig[] | undefined,
  students: Pick<Student, 'centerClass' | 'grade' | 'room' | 'homeroomTeacher' | 'homeroomTeacherId'>[] = [],
  timetable: Pick<TimetableSlot, 'centerClass' | 'room' | 'campus'>[] = [],
): CenterClassConfig[] {
  const byName = new Map<string, CenterClassConfig>();

  for (const cfg of configured || []) {
    const name = String(cfg.name || '').trim();
    if (!name) continue;
    byName.set(name.toLowerCase(), {
      ...cfg,
      name,
      grade: cfg.grade || inferGradeFromClassName(name),
      level: cfg.level || gradeToEducationLevel(cfg.grade || inferGradeFromClassName(name)),
      campus: cfg.campus || 'CS1',
      defaultRoom: cfg.defaultRoom || 'Phòng 1',
      capacity: cfg.capacity || 20,
      active: cfg.active !== false,
    });
  }

  for (const st of students) {
    const name = String(st.centerClass || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (!byName.has(key)) {
      const g = st.grade || inferGradeFromClassName(name);
      byName.set(key, {
        id: `cls_auto_${key.replace(/[^a-z0-9]+/g, '_')}`,
        name,
        grade: g,
        level: gradeToEducationLevel(g),
        campus: 'CS1',
        defaultRoom: st.room || 'Phòng 1',
        homeroomTeacherId: st.homeroomTeacherId,
        homeroomTeacherName: st.homeroomTeacher,
        capacity: 20,
        active: true,
      });
    }
  }

  for (const sl of timetable) {
    const name = String(sl.centerClass || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (!byName.has(key)) {
      const g = inferGradeFromClassName(name);
      byName.set(key, {
        id: `cls_auto_${key.replace(/[^a-z0-9]+/g, '_')}`,
        name,
        grade: g,
        level: gradeToEducationLevel(g),
        campus: sl.campus || 'CS1',
        defaultRoom: sl.room || 'Phòng 1',
        capacity: 20,
        active: true,
      });
    }
  }

  return Array.from(byName.values()).sort((a, b) => {
    if (a.grade !== b.grade) return a.grade - b.grade;
    return a.name.localeCompare(b.name, 'vi');
  });
}
