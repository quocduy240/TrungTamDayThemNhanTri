import type { SchoolInfo, SchoolLevel } from '../types.ts';

export const DEFAULT_SCHOOLS: SchoolInfo[] = [
  // Cấp 1 (Tiểu học)
  {
    id: 'sch-th-nguyendu',
    name: 'Tiểu học Nguyễn Du',
    level: 'TIEU_HOC',
    district: 'TP. Long Xuyên',
    active: true,
  },
  {
    id: 'sch-th-nguyentrai',
    name: 'Tiểu học Nguyễn Trãi',
    level: 'TIEU_HOC',
    district: 'TP. Long Xuyên',
    active: true,
  },
  {
    id: 'sch-th-chauvanliem',
    name: 'Tiểu học Châu Văn Liêm',
    level: 'TIEU_HOC',
    district: 'TP. Long Xuyên',
    active: true,
  },
  {
    id: 'sch-th-leloi',
    name: 'Tiểu học Lê Lợi',
    level: 'TIEU_HOC',
    district: 'TP. Long Xuyên',
    active: true,
  },
  {
    id: 'sch-th-tranhungdao',
    name: 'Tiểu học Trần Hưng Đạo',
    level: 'TIEU_HOC',
    district: 'TP. Long Xuyên',
    active: true,
  },
  // Cấp 2 (THCS)
  {
    id: 'sch-thcs-lythuongkiet',
    name: 'THCS Lý Thường Kiệt',
    level: 'THCS',
    district: 'TP. Long Xuyên',
    active: true,
  },
  {
    id: 'sch-thcs-nguyentrai',
    name: 'THCS Nguyễn Trãi',
    level: 'THCS',
    district: 'TP. Long Xuyên',
    active: true,
  },
  {
    id: 'sch-thcs-hungvuong',
    name: 'THCS Hùng Vương',
    level: 'THCS',
    district: 'TP. Long Xuyên',
    active: true,
  },
  {
    id: 'sch-thcs-binhkhanh',
    name: 'THCS Bình Khánh',
    level: 'THCS',
    district: 'TP. Long Xuyên',
    active: true,
  },
  {
    id: 'sch-thcs-myxuyen',
    name: 'THCS Mỹ Xuyên',
    level: 'THCS',
    district: 'TP. Long Xuyên',
    active: true,
  },
  // Cấp 3 (THPT)
  {
    id: 'sch-thpt-longxuyen',
    name: 'THPT Long Xuyên',
    level: 'THPT',
    district: 'TP. Long Xuyên',
    active: true,
  },
  {
    id: 'sch-thpt-thoaingochaulx',
    name: 'THPT Chuyên Thoại Ngọc Hầu',
    level: 'THPT',
    district: 'TP. Long Xuyên',
    active: true,
  },
  {
    id: 'sch-thpt-nguyenhien',
    name: 'THPT Nguyễn Hiền',
    level: 'THPT',
    district: 'TP. Long Xuyên',
    active: true,
  },
  {
    id: 'sch-thpt-nguyencongtru',
    name: 'THPT Nguyễn Công Trứ',
    level: 'THPT',
    district: 'TP. Long Xuyên',
    active: true,
  },
];

export const SCHOOL_LEVEL_META: Record<
  SchoolLevel,
  { label: string; shortLabel: string; gradeRange: string }
> = {
  TIEU_HOC: { label: 'Cấp 1 (Tiểu học)', shortLabel: 'Cấp 1', gradeRange: 'Lớp 1 – 5' },
  THCS: { label: 'Cấp 2 (THCS)', shortLabel: 'Cấp 2', gradeRange: 'Lớp 6 – 9' },
  THPT: { label: 'Cấp 3 (THPT)', shortLabel: 'Cấp 3', gradeRange: 'Lớp 10 – 12' },
};

export function inferLevelFromGrade(grade: number): SchoolLevel {
  if (grade <= 5) return 'TIEU_HOC';
  if (grade <= 9) return 'THCS';
  return 'THPT';
}

export function sanitizeSchoolCatalog(raw?: SchoolInfo[] | null): SchoolInfo[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_SCHOOLS.map((s) => ({ ...s }));
  }
  const seen = new Set<string>();
  const list: SchoolInfo[] = [];
  for (const item of raw) {
    if (!item || typeof item.name !== 'string') continue;
    const name = item.name.trim().slice(0, 120);
    if (name.length < 2) continue;
    const level: SchoolLevel =
      item.level === 'TIEU_HOC' || item.level === 'THPT' ? item.level : 'THCS';
    const key = `${level}:${name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({
      id: item.id || `sch-${level.toLowerCase()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      level,
      district: typeof item.district === 'string' && item.district.trim() ? item.district.trim().slice(0, 80) : undefined,
      address: typeof item.address === 'string' && item.address.trim() ? item.address.trim().slice(0, 160) : undefined,
      active: item.active !== false,
      createdAt: item.createdAt,
    });
  }
  return list.length > 0 ? list : DEFAULT_SCHOOLS.map((s) => ({ ...s }));
}

export function getSchoolsByLevel(
  schools: SchoolInfo[] | undefined,
  level?: SchoolLevel,
  activeOnly = true,
): SchoolInfo[] {
  const catalog = sanitizeSchoolCatalog(schools);
  return catalog
    .filter((s) => (!level || s.level === level) && (!activeOnly || s.active))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

export function getDefaultSchoolForGrade(
  grade: number,
  schools?: SchoolInfo[],
): string {
  const level = inferLevelFromGrade(grade);
  const matching = getSchoolsByLevel(schools, level, true);
  if (matching.length > 0) return matching[0].name;
  if (level === 'TIEU_HOC') return 'Tiểu học Nguyễn Du';
  if (level === 'THPT') return 'THPT Long Xuyên';
  return 'THCS Lý Thường Kiệt';
}
