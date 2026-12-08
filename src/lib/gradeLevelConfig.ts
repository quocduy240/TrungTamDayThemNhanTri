import type {
  CoursePackage,
  EducationLevel,
  EducationLevelVisibilityConfig,
  Student,
  Teacher,
  TimetableSlot,
} from '../types.ts';

export interface EducationLevelMeta {
  code: EducationLevel;
  label: string;
  shortLabel: string;
  compactCode: string;
  grades: number[];
  defaultGradesRange: string;
  description: string;
}

export const ALL_GRADES_1_TO_12: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export const EDUCATION_LEVELS: EducationLevelMeta[] = [
  {
    code: 'CAP_1',
    label: 'Cấp 1 (Tiểu học)',
    shortLabel: 'Cấp 1',
    compactCode: 'C1',
    grades: [1, 2, 3, 4, 5],
    defaultGradesRange: '1–5',
    description: 'Tiểu học (Khối 1, 2, 3, 4, 5) — Nền tảng Toán, Tiếng Việt, Tiếng Anh & Rèn nề nếp',
  },
  {
    code: 'CAP_2',
    label: 'Cấp 2 (THCS)',
    shortLabel: 'Cấp 2',
    compactCode: 'C2',
    grades: [6, 7, 8, 9],
    defaultGradesRange: '6–9',
    description: 'THCS (Khối 6, 7, 8, 9) — Trọn gói toàn diện, Trả bài & Luyện thi vào Lớp 10',
  },
  {
    code: 'CAP_3',
    label: 'Cấp 3 (THPT)',
    shortLabel: 'Cấp 3',
    compactCode: 'C3',
    grades: [10, 11, 12],
    defaultGradesRange: '10–12',
    description: 'THPT (Khối 10, 11, 12) — Chuyên sâu từng môn & Luyện thi Tốt nghiệp, ĐGNL',
  },
];

export const LEVEL_GRADES_MAP: Record<EducationLevel, number[]> = {
  CAP_1: [1, 2, 3, 4, 5],
  CAP_2: [6, 7, 8, 9],
  CAP_3: [10, 11, 12],
};

export const DEFAULT_LEVEL_VISIBILITY: EducationLevelVisibilityConfig = {
  CAP_1: true,
  CAP_2: true,
  CAP_3: true,
  hiddenGrades: [],
  applyInCmsViews: true,
};

export function sanitizeLevelVisibility(
  input?: Partial<EducationLevelVisibilityConfig> | null,
  base: EducationLevelVisibilityConfig = DEFAULT_LEVEL_VISIBILITY,
): EducationLevelVisibilityConfig {
  const src = input && typeof input === 'object' ? input : {};
  const rawHidden = Array.isArray(src.hiddenGrades)
    ? src.hiddenGrades
    : Array.isArray(base.hiddenGrades)
      ? base.hiddenGrades
      : [];
  const hiddenSet = new Set<number>();
  for (const item of rawHidden) {
    const n = Number(item);
    if (Number.isInteger(n) && n >= 1 && n <= 12) {
      hiddenSet.add(n);
    }
  }
  return {
    CAP_1: typeof src.CAP_1 === 'boolean' ? src.CAP_1 : base.CAP_1 !== false,
    CAP_2: typeof src.CAP_2 === 'boolean' ? src.CAP_2 : base.CAP_2 !== false,
    CAP_3: typeof src.CAP_3 === 'boolean' ? src.CAP_3 : base.CAP_3 !== false,
    hiddenGrades: Array.from(hiddenSet).sort((a, b) => a - b),
    applyInCmsViews:
      typeof src.applyInCmsViews === 'boolean'
        ? src.applyInCmsViews
        : base.applyInCmsViews !== false,
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : base.updatedAt,
    updatedBy: typeof src.updatedBy === 'string' ? src.updatedBy : base.updatedBy,
  };
}

export function gradeToLevel(grade: number): EducationLevel {
  if (grade <= 5) return 'CAP_1';
  if (grade <= 9) return 'CAP_2';
  return 'CAP_3';
}

export function getLevelMeta(level: EducationLevel): EducationLevelMeta {
  return EDUCATION_LEVELS.find((l) => l.code === level) || EDUCATION_LEVELS[0];
}

export function isGradePublished(
  grade: number,
  vis?: EducationLevelVisibilityConfig | null,
): boolean {
  if (!Number.isInteger(grade) || grade < 1 || grade > 12) return true;
  const cfg = vis ? sanitizeLevelVisibility(vis) : DEFAULT_LEVEL_VISIBILITY;
  const level = gradeToLevel(grade);
  if (!cfg[level]) return false;
  if ((cfg.hiddenGrades || []).includes(grade)) return false;
  return true;
}

export function getPublishedGradesForLevel(
  level: EducationLevel,
  vis?: EducationLevelVisibilityConfig | null,
): number[] {
  const cfg = vis ? sanitizeLevelVisibility(vis) : DEFAULT_LEVEL_VISIBILITY;
  if (!cfg[level]) return [];
  const hidden = new Set(cfg.hiddenGrades || []);
  return LEVEL_GRADES_MAP[level].filter((g) => !hidden.has(g));
}

export function isLevelPublished(
  level: EducationLevel,
  vis?: EducationLevelVisibilityConfig | null,
): boolean {
  return getPublishedGradesForLevel(level, vis).length > 0;
}

export function getPublishedGrades(
  vis?: EducationLevelVisibilityConfig | null,
): number[] {
  return ALL_GRADES_1_TO_12.filter((g) => isGradePublished(g, vis));
}

export function getPublishedLevels(
  vis?: EducationLevelVisibilityConfig | null,
): EducationLevel[] {
  return EDUCATION_LEVELS.filter((l) => isLevelPublished(l.code, vis)).map((l) => l.code);
}

export function getUnpublishedLevels(
  vis?: EducationLevelVisibilityConfig | null,
): EducationLevel[] {
  return EDUCATION_LEVELS.filter((l) => !isLevelPublished(l.code, vis)).map((l) => l.code);
}

export function hasAnyHiddenGradeOrLevel(
  vis?: EducationLevelVisibilityConfig | null,
): boolean {
  return getPublishedGrades(vis).length < ALL_GRADES_1_TO_12.length;
}

export function inferGradesFromClassName(className?: string): number[] {
  const text = String(className || '').trim();
  if (!text) return [];
  const found = new Set<number>();
  const matches = text.match(
    /\b(1[0-2]|[1-9])\b|(?:lớp|lop|khối|khoi)\s*(1[0-2]|[1-9])|(1[0-2]|[1-9])(?=[a-zA-Z])/gi,
  );
  if (matches) {
    for (const m of matches) {
      const numMatch = m.match(/1[0-2]|[1-9]/);
      if (numMatch) {
        const n = Number(numMatch[0]);
        if (n >= 1 && n <= 12) found.add(n);
      }
    }
  }
  if (found.size === 0) {
    const lower = text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (lower.includes('tieu hoc') || lower.includes('cap 1')) {
      [1, 2, 3, 4, 5].forEach((g) => found.add(g));
    } else if (lower.includes('thcs') || lower.includes('cap 2')) {
      [6, 7, 8, 9].forEach((g) => found.add(g));
    } else if (lower.includes('thpt') || lower.includes('cap 3')) {
      [10, 11, 12].forEach((g) => found.add(g));
    }
  }
  return Array.from(found).sort((a, b) => a - b);
}

export function inferLevelFromClassName(
  className?: string,
  fallbackGrade?: number,
): EducationLevel | null {
  const grades = inferGradesFromClassName(className);
  if (grades.length > 0) return gradeToLevel(grades[0]);
  if (typeof fallbackGrade === 'number' && fallbackGrade >= 1 && fallbackGrade <= 12) {
    return gradeToLevel(fallbackGrade);
  }
  return null;
}

export function isClassNamePublished(
  centerClass: string,
  vis?: EducationLevelVisibilityConfig | null,
  fallbackGrade?: number,
): boolean {
  const grades = inferGradesFromClassName(centerClass);
  if (grades.length > 0) {
    return grades.some((g) => isGradePublished(g, vis));
  }
  if (typeof fallbackGrade === 'number' && fallbackGrade >= 1 && fallbackGrade <= 12) {
    return isGradePublished(fallbackGrade, vis);
  }
  return getPublishedLevels(vis).length > 0;
}

export function isStudentPublished(
  student: Pick<Student, 'grade' | 'level' | 'centerClass'>,
  vis?: EducationLevelVisibilityConfig | null,
): boolean {
  if (typeof student.grade === 'number' && student.grade >= 1 && student.grade <= 12) {
    return isGradePublished(student.grade, vis);
  }
  if (student.level) {
    return isLevelPublished(student.level, vis);
  }
  return isClassNamePublished(student.centerClass, vis);
}

export function isTimetableSlotPublished(
  slot: Pick<TimetableSlot, 'centerClass'>,
  vis?: EducationLevelVisibilityConfig | null,
): boolean {
  return isClassNamePublished(slot.centerClass, vis);
}

export function isTeacherPublishedForLevels(
  teacher: Pick<Teacher, 'teachableGrades'>,
  vis?: EducationLevelVisibilityConfig | null,
): boolean {
  const publishedGrades = getPublishedGrades(vis);
  if (publishedGrades.length === 0) return false;
  if (!Array.isArray(teacher.teachableGrades) || teacher.teachableGrades.length === 0) {
    return true;
  }
  const pubSet = new Set(publishedGrades);
  return teacher.teachableGrades.some((g) => pubSet.has(g));
}

export function formatGradesShortRange(grades: number[]): string {
  if (grades.length === 0) return 'Tạm ẩn';
  const sorted = [...grades].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      parts.push(start === prev ? `${start}` : `${start}–${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  parts.push(start === prev ? `${start}` : `${start}–${prev}`);
  return parts.join(', ');
}

export function getLevelGradesLabel(
  level: EducationLevel,
  vis?: EducationLevelVisibilityConfig | null,
): string {
  const activeGrades = getPublishedGradesForLevel(level, vis);
  if (activeGrades.length === 0) return 'Đang tạm ẩn';
  return activeGrades.map((g) => `Lớp ${g}`).join(' · ');
}

export function getPublishedLevelsHeadline(
  vis?: EducationLevelVisibilityConfig | null,
): string {
  const parts: string[] = [];
  const cap1 = getPublishedGradesForLevel('CAP_1', vis);
  const cap2 = getPublishedGradesForLevel('CAP_2', vis);
  const cap3 = getPublishedGradesForLevel('CAP_3', vis);
  if (cap1.length > 0) parts.push(`Tiểu học (${formatGradesShortRange(cap1)})`);
  if (cap2.length > 0) parts.push(`THCS (${formatGradesShortRange(cap2)})`);
  if (cap3.length > 0) parts.push(`THPT (${formatGradesShortRange(cap3)})`);
  return parts.length > 0 ? parts.join(' · ') : 'Đang cập nhật chương trình chiêu sinh';
}

export function formatLevelVisibilitySummary(
  vis?: EducationLevelVisibilityConfig | null,
): string {
  const cfg = sanitizeLevelVisibility(vis);
  return EDUCATION_LEVELS.map((l) => {
    const active = getPublishedGradesForLevel(l.code, cfg);
    if (active.length === 0) return `${l.shortLabel}: Tạm ẩn`;
    if (active.length === l.grades.length) return `${l.shortLabel} (${l.defaultGradesRange}): Công khai`;
    return `${l.shortLabel} (Khối ${formatGradesShortRange(active)}): Công khai 1 phần`;
  }).join(' · ');
}

export function applyVisibilityToCourse(
  course: CoursePackage,
  vis?: EducationLevelVisibilityConfig | null,
): CoursePackage | null {
  if (course.isActive === false) return null;
  if (course.category === 'STEM_DOC_BAN') {
    return course;
  }
  if (!isLevelPublished(course.level, vis)) return null;
  const activeGrades = getPublishedGradesForLevel(course.level, vis);
  const fullGrades = LEVEL_GRADES_MAP[course.level];
  if (activeGrades.length === fullGrades.length) {
    return {
      ...course,
      grades: course.grades?.trim() || fullGrades.map((g) => `Lớp ${g}`).join(' · '),
    };
  }
  return {
    ...course,
    grades: activeGrades.map((g) => `Lớp ${g}`).join(' · '),
  };
}
