import type { Teacher, TimetableSlot } from '../types.ts';

export const MULTI_SUBJECT_TUTOR_LABEL = 'Hỗ trợ nhiều môn';

export const DEFAULT_SUBJECT_CATALOG: string[] = [
  'Toán',
  'Vật Lý',
  'Hóa Học',
  'Tiếng Anh',
  'Ngữ Văn',
  'Sinh Học',
  'Khoa học Tự nhiên (KHTN)',
  'Tiếng Việt',
  'Tin học',
  'Lịch sử',
  'Địa lý',
  'GDCD / KTXH',
  'Luyện thi ĐGNL',
  'Luyện chữ & Toán Tư duy',
];

export const SUBJECT_PRESET_COMBOS: { id: string; label: string; subjects: string[] }[] = [
  { id: 'TU_NHIEN', label: 'Toán · Lý · Hóa', subjects: ['Toán', 'Vật Lý', 'Hóa Học'] },
  { id: 'KHTN', label: 'KHTN (Lý · Hóa · Sinh)', subjects: ['Vật Lý', 'Hóa Học', 'Sinh Học', 'Khoa học Tự nhiên (KHTN)'] },
  { id: 'TIEU_HOC', label: 'Tiểu học (Toán · TV · Anh)', subjects: ['Toán', 'Tiếng Việt', 'Tiếng Anh'] },
  { id: 'XA_HOI', label: 'Văn · Sử · Địa', subjects: ['Ngữ Văn', 'Lịch sử', 'Địa lý'] },
];

export const TUTOR_ACTIVITY_PRESETS: string[] = [
  'Trả bài & Kiểm tra soạn bài',
  'Phụ đạo nhóm nhỏ',
  'Ôn tập & Bổ túc kiến thức',
  'Kèm bài tập về nhà',
];

const SUBJECT_ALIAS_MAP: Record<string, string> = {
  toan: 'Toán',
  'toan hoc': 'Toán',
  ly: 'Vật Lý',
  'vat ly': 'Vật Lý',
  'vat li': 'Vật Lý',
  hoa: 'Hóa Học',
  'hoa hoc': 'Hóa Học',
  anh: 'Tiếng Anh',
  'anh van': 'Tiếng Anh',
  'tieng anh': 'Tiếng Anh',
  english: 'Tiếng Anh',
  van: 'Ngữ Văn',
  'ngu van': 'Ngữ Văn',
  sinh: 'Sinh Học',
  'sinh hoc': 'Sinh Học',
  khtn: 'Khoa học Tự nhiên (KHTN)',
  'khoa hoc tu nhien': 'Khoa học Tự nhiên (KHTN)',
  'khoa hoc tu nhien (khtn)': 'Khoa học Tự nhiên (KHTN)',
  tv: 'Tiếng Việt',
  'tieng viet': 'Tiếng Việt',
  tin: 'Tin học',
  'tin hoc': 'Tin học',
  su: 'Lịch sử',
  'lich su': 'Lịch sử',
  dia: 'Địa lý',
  'dia ly': 'Địa lý',
  'dia li': 'Địa lý',
  gdcd: 'GDCD / KTXH',
  'gdcd / ktxh': 'GDCD / KTXH',
  dgnl: 'Luyện thi ĐGNL',
  'luyen thi dgnl': 'Luyện thi ĐGNL',
};

const NON_CORE_TUTOR_TOKENS = new Set([
  'ho tro nhieu mon',
  'tra bai',
  'soan bai',
  'tra bai & kiem tra soan bai',
  'kiem tra soan bai',
  'phu dao',
  'phu dao nhom nho',
  'bo tuc',
  'kem bai tap ve nha',
]);

export function normalizeSubjectKey(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function canonicalizeSubjectName(input: string): string {
  const cleaned = String(input || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const key = normalizeSubjectKey(cleaned);
  return SUBJECT_ALIAS_MAP[key] || cleaned;
}

export function subjectsAreEquivalent(a: string, b: string): boolean {
  const ca = canonicalizeSubjectName(a);
  const cb = canonicalizeSubjectName(b);
  if (!ca || !cb) return false;
  return normalizeSubjectKey(ca) === normalizeSubjectKey(cb);
}

export function dedupeSubjectList(subjects: string[], canonicalize = true): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of subjects) {
    const val = canonicalize ? canonicalizeSubjectName(raw) : String(raw || '').replace(/\s+/g, ' ').trim();
    if (!val) continue;
    const key = normalizeSubjectKey(val);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(val);
    }
  }
  return out;
}

export function sanitizeSubjectCatalog(input: unknown, extraSubjects: string[] = []): string[] {
  const fromInput = Array.isArray(input)
    ? input.map((x) => String(x || '').trim()).filter(Boolean)
    : [];
  const filteredExtras = extraSubjects
    .map((x) => String(x || '').trim())
    .filter((x) => {
      const k = normalizeSubjectKey(x);
      if (!k || NON_CORE_TUTOR_TOKENS.has(k)) return false;
      if (/[,;+]/.test(x)) return false;
      return true;
    });
  return dedupeSubjectList([...DEFAULT_SUBJECT_CATALOG, ...fromInput, ...filteredExtras], true);
}

/**
 * Returns concrete academic subjects taught by a teacher (filtering out generic tutor tags).
 */
export function getTeacherCoreSubjects(
  teacher?: Pick<Teacher, 'teacherGroup' | 'subjects'> | null,
): string[] {
  if (!teacher || !Array.isArray(teacher.subjects)) return [];
  const concrete = teacher.subjects
    .map((s) => canonicalizeSubjectName(s))
    .filter((s) => {
      const k = normalizeSubjectKey(s);
      return Boolean(k) && !NON_CORE_TUTOR_TOKENS.has(k);
    });
  return dedupeSubjectList(concrete, true);
}

/**
 * True when a Subject Teacher (GV Bộ môn) is qualified to teach 2 or more distinct subjects.
 */
export function isMultiSubjectSpecialist(
  teacher?: Pick<Teacher, 'teacherGroup' | 'subjects'> | null,
): boolean {
  if (!teacher || teacher.teacherGroup !== 'SUBJECT') return false;
  return getTeacherCoreSubjects(teacher).length >= 2;
}

/**
 * Detects ambiguous combined subject labels (e.g. "Toán, Lý", "Toán + Hóa", "Hỗ trợ nhiều môn")
 * that must be resolved into ONE concrete subject when scheduling a MAIN class slot.
 */
export function isAmbiguousMultiSubjectLabel(subject: string): boolean {
  const cleaned = String(subject || '').trim();
  if (!cleaned) return true;
  const key = normalizeSubjectKey(cleaned);
  if (key === normalizeSubjectKey(MULTI_SUBJECT_TUTOR_LABEL) || key.includes('nhieu mon') || key.includes('da mon')) {
    return true;
  }
  if (/[,;+]/.test(cleaned)) {
    return true;
  }
  return false;
}

export interface TeacherSlotSubjectCheck {
  ok: boolean;
  requiresSpecificChoice: boolean;
  isMultiSubjectTeacher: boolean;
  availableSubjects: string[];
  matchedSubject?: string;
  reason?: string;
}

/**
 * Validates that when a multi-subject GV Bộ môn participates in a MAIN timetable slot,
 * a specific concrete subject is selected (not empty or merged multi-subject text).
 */
export function validateTeacherSlotSubject(
  teacher: Pick<Teacher, 'teacherGroup' | 'subjects' | 'shortName' | 'name'> | undefined,
  subject: string,
  slotType: TimetableSlot['slotType'] = 'MAIN',
): TeacherSlotSubjectCheck {
  const availableSubjects = getTeacherCoreSubjects(teacher);
  const isMulti = isMultiSubjectSpecialist(teacher);

  if (!teacher || teacher.teacherGroup !== 'SUBJECT' || slotType !== 'MAIN') {
    return {
      ok: true,
      requiresSpecificChoice: false,
      isMultiSubjectTeacher: isMulti,
      availableSubjects,
      matchedSubject: subject,
    };
  }

  const cleaned = String(subject || '').trim();
  if (!cleaned || isAmbiguousMultiSubjectLabel(cleaned)) {
    return {
      ok: false,
      requiresSpecificChoice: true,
      isMultiSubjectTeacher: isMulti,
      availableSubjects,
      reason: isMulti
        ? `${teacher.shortName || teacher.name} là GV Bộ môn dạy nhiều môn (${availableSubjects.join(', ')}). Vui lòng chọn đúng 1 môn cụ thể cho ca học này.`
        : `Vui lòng chọn đúng 1 môn học cụ thể cho ca chính môn.`,
    };
  }

  const exactMatch = availableSubjects.find((s) => subjectsAreEquivalent(s, cleaned));
  if (isMulti && !exactMatch) {
    return {
      ok: false,
      requiresSpecificChoice: true,
      isMultiSubjectTeacher: true,
      availableSubjects,
      reason: `${teacher.shortName || teacher.name} dạy các môn: ${availableSubjects.join(', ')}. Vui lòng chọn đúng 1 trong các môn chuyên môn của GV cho ca học này (đang nhập: "${cleaned}").`,
    };
  }

  return {
    ok: true,
    requiresSpecificChoice: false,
    isMultiSubjectTeacher: isMulti,
    availableSubjects,
    matchedSubject: exactMatch || canonicalizeSubjectName(cleaned),
  };
}

/**
 * Computes per-subject slot counts for a teacher (helpful for multi-subject GV Bộ môn load balance).
 */
export function getTeacherSubjectWorkloadBreakdown(
  teacherId: string,
  timetable: TimetableSlot[],
): { subject: string; count: number }[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const slot of timetable) {
    if (slot.teacherId !== teacherId || slot.status === 'OFF') continue;
    const label = canonicalizeSubjectName(slot.subject) || slot.subject;
    const key = normalizeSubjectKey(label);
    const cur = counts.get(key);
    if (cur) {
      cur.count += 1;
    } else {
      counts.set(key, { label, count: 1 });
    }
  }
  return Array.from(counts.values())
    .map((x) => ({ subject: x.label, count: x.count }))
    .sort((a, b) => b.count - a.count || a.subject.localeCompare(b.subject, 'vi'));
}
