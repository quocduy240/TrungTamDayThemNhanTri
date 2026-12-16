import React, { useMemo, useState } from 'react';
import { Award, BookOpen, LayoutGrid, Rows3, Users } from 'lucide-react';
import type { Teacher } from '../types';
import type { SeasonVisualTheme } from '../lib/seasonalThemeEngine';
import { resolveTeacherAvatarDisplay } from '../lib/teacherAvatarLibrary';

function formatRoomDisplay(roomDefault?: string | null): string {
  const raw = String(roomDefault || '').trim();
  if (!raw) return 'Cơ sở Long Xuyên';
  let cleaned = raw;
  while (/^(?:phòng|phong|p\.?)\s+/i.test(cleaned)) {
    cleaned = cleaned.replace(/^(?:phòng|phong|p\.?)\s+/i, '').trim();
  }
  return cleaned ? `Phòng ${cleaned}` : 'Cơ sở Long Xuyên';
}

interface FacultyDirectoryShowcaseProps {
  teachers: Teacher[];
  seasonTheme: SeasonVisualTheme;
  onSelectTrialWithTeacher?: (teacher: Teacher) => void;
}

type FacultyViewMode = 'VERTICAL_GRID' | 'HORIZONTAL_COMPACT';
type LevelFilterKey = 'ALL' | 'CAP_1' | 'CAP_2' | 'CAP_3';

const LEVEL_FILTERS: Array<{ key: LevelFilterKey; label: string }> = [
  { key: 'ALL', label: 'Tất cả cấp' },
  { key: 'CAP_1', label: 'Tiểu học (1–5)' },
  { key: 'CAP_2', label: 'THCS (6–9)' },
  { key: 'CAP_3', label: 'THPT (10–12)' },
];

const SUBJECT_FILTER_GROUPS = [
  'Tất cả',
  'Toán',
  'Ngữ văn',
  'Tiếng Anh',
  'Vật lý',
  'Hóa học',
  'Sinh học',
  'KHTN',
  'Tiểu học',
];

function formatTeachableGradesLabel(grades?: number[]): string {
  if (!grades || grades.length === 0) return 'Giảng dạy linh hoạt theo trình độ';
  const sorted = [...grades].sort((a, b) => a - b);
  if (sorted.length === 1) return `Phụ trách Khối ${sorted[0]}`;
  return `Phụ trách Khối ${sorted[0]} – ${sorted[sorted.length - 1]}`;
}

function getTeacherRoleText(t: Teacher): string {
  if (t.teacherGroup === 'TUTOR_REVIEW') {
    return t.multiSubjectSupport
      ? 'Giáo viên Quản nhiệm · Kiểm & trả bài đa môn'
      : 'Giáo viên Quản nhiệm · Kiểm & trả bài sát sao';
  }
  return 'Giáo viên Bộ môn chuyên trách';
}

function matchesLevelFilter(t: Teacher, level: LevelFilterKey): boolean {
  if (level === 'ALL') return true;
  const grades = t.teachableGrades || [];
  const subjText = (t.subjects || []).join(' ').toLowerCase();
  if (level === 'CAP_1') {
    return (
      grades.some((g) => g >= 1 && g <= 5) ||
      subjText.includes('tiểu học') ||
      subjText.includes('rèn chữ') ||
      subjText.includes('cấp 1')
    );
  }
  if (level === 'CAP_2') {
    return (
      grades.length === 0 ||
      grades.some((g) => g >= 6 && g <= 9) ||
      subjText.includes('thcs') ||
      subjText.includes('khtn')
    );
  }
  return (
    grades.some((g) => g >= 10 && g <= 12) ||
    subjText.includes('thpt') ||
    subjText.includes('đgnl')
  );
}

function matchesSubjectFilter(t: Teacher, subjectKey: string): boolean {
  if (subjectKey === 'Tất cả') return true;
  const normalized = subjectKey.toLowerCase();
  const hay = [
    ...(t.subjects || []),
    t.name,
    t.degree || '',
  ]
    .join(' ')
    .toLowerCase();

  if (normalized === 'ngữ văn') return hay.includes('văn');
  if (normalized === 'tiếng anh') return hay.includes('anh');
  if (normalized === 'vật lý') return hay.includes('lý') || hay.includes('lí');
  if (normalized === 'hóa học') return hay.includes('hóa') || hay.includes('hoá');
  if (normalized === 'sinh học') return hay.includes('sinh');
  if (normalized === 'tiểu học') {
    return (
      hay.includes('tiểu học') ||
      hay.includes('rèn chữ') ||
      (t.teachableGrades || []).some((g) => g >= 1 && g <= 5)
    );
  }
  return hay.includes(normalized);
}

function computeGroupSlotLabel(teacher: Teacher, idx: number): {
  label: string;
  isOpenTrial: boolean;
} {
  // Deterministic small-group indicator (6–7 students per group)
  const seed = (teacher.id.charCodeAt(teacher.id.length - 1) + idx) % 3;
  if (seed === 0) return { label: 'Nhóm 6–7 HS · Còn 2 chỗ', isOpenTrial: true };
  if (seed === 1) return { label: 'Nhóm 6–7 HS · Còn 1 chỗ', isOpenTrial: true };
  return { label: 'Đang nhận học thử tuần này', isOpenTrial: true };
}

export const FacultyDirectoryShowcase: React.FC<FacultyDirectoryShowcaseProps> = ({
  teachers,
  seasonTheme,
  onSelectTrialWithTeacher,
}) => {
  const [viewMode, setViewMode] = useState<FacultyViewMode>('HORIZONTAL_COMPACT');
  const [levelFilter, setLevelFilter] = useState<LevelFilterKey>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<string>('Tất cả');
  const [showAll, setShowAll] = useState(false);

  const filteredTeachers = useMemo(() => {
    return teachers.filter(
      (t) => matchesLevelFilter(t, levelFilter) && matchesSubjectFilter(t, subjectFilter),
    );
  }, [teachers, levelFilter, subjectFilter]);

  const displayedTeachers = showAll ? filteredTeachers : filteredTeachers.slice(0, 6);

  return (
    <section id="doi-ngu-gv" className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
      {/* Header + 2-Mode Layout Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p
            className="text-xs font-extrabold tracking-wide"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            Tốt nghiệp Thạc sĩ, Cử nhân · Kèm sát nhóm nhỏ 6–7 học sinh
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 mt-1">
            Đội ngũ Giáo viên đứng lớp
          </h2>
          <p className="text-sm text-slate-600 mt-1.5">
            {teachers.length} thầy cô phụ trách chuyên môn và trả bài 1-1 tại Cơ sở 1 (35 Lý Thường Kiệt) &amp; Cơ sở 2 (80B Lê Lợi).
          </p>
        </div>

        {/* Clean 2-Option Segmented View Switcher (Horizontal Default) */}
        <div
          role="group"
          aria-label="Chọn kiểu hiển thị đội ngũ giáo viên"
          className="inline-flex items-center p-1 bg-slate-100 border border-slate-200/90 rounded-xl self-start md:self-auto"
        >
          <button
            type="button"
            onClick={() => setViewMode('HORIZONTAL_COMPACT')}
            aria-pressed={viewMode === 'HORIZONTAL_COMPACT'}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'HORIZONTAL_COMPACT'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <Rows3 className="w-3.5 h-3.5" />
            <span>Thẻ ngang</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('VERTICAL_GRID')}
            aria-pressed={viewMode === 'VERTICAL_GRID'}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'VERTICAL_GRID'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Thẻ dọc</span>
          </button>
        </div>
      </div>

      {/* Quick Level & Subject Filter Bar */}
      <div className="mb-8 p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500 mr-1">Cấp học:</span>
            {LEVEL_FILTERS.map((lv) => {
              const active = levelFilter === lv.key;
              return (
                <button
                  key={lv.key}
                  type="button"
                  onClick={() => {
                    setLevelFilter(lv.key);
                    setShowAll(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-200 hover:border-slate-300'
                  }`}
                  style={active ? { backgroundColor: seasonTheme.accentPrimaryHex } : undefined}
                >
                  {lv.label}
                </button>
              );
            })}
          </div>
          <span className="text-xs font-mono-num text-slate-500">
            Hiển thị <strong className="text-slate-900">{filteredTeachers.length}</strong> / {teachers.length} giáo viên
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70">
          <span className="text-xs font-bold text-slate-500 mr-1">Môn học:</span>
          {SUBJECT_FILTER_GROUPS.map((subj) => {
            const active = subjectFilter === subj;
            return (
              <button
                key={subj}
                type="button"
                onClick={() => {
                  setSubjectFilter(subj);
                  setShowAll(false);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-950 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-950'
                }`}
              >
                {subj}
              </button>
            );
          })}
        </div>
      </div>

      {filteredTeachers.length === 0 ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
          <p className="text-sm font-bold text-slate-900">
            Chưa tìm thấy giáo viên khớp bộ lọc hiện tại
          </p>
          <button
            type="button"
            onClick={() => {
              setLevelFilter('ALL');
              setSubjectFilter('Tất cả');
            }}
            className="text-xs font-bold text-blue-900 hover:underline cursor-pointer"
          >
            Xem lại toàn bộ đội ngũ giáo viên
          </button>
        </div>
      ) : viewMode === 'VERTICAL_GRID' ? (
        /* Mode 1: Classic Vertical Large Portrait Cards */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {displayedTeachers.map((t, idx) => {
            const avatar = resolveTeacherAvatarDisplay(t);
            const roomLabel = formatRoomDisplay(t.roomDefault);
            const slotInfo = computeGroupSlotLabel(t, idx);
            return (
              <article
                key={t.id}
                className="group relative bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col transition-all duration-200 ease-out hover:-translate-y-1.5 hover:shadow-xl hover:shadow-slate-900/10 hover:border-slate-300"
              >
                <div
                  className="h-1 w-full opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                  style={{ backgroundColor: seasonTheme.accentPrimaryHex }}
                />

                {avatar.visible && avatar.src && (
                  <div className="aspect-square w-full bg-slate-100 border-b border-slate-100 overflow-hidden">
                    <img
                      src={avatar.src}
                      alt={`Giáo viên ${t.name}`}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const fallback = resolveTeacherAvatarDisplay({
                          ...t,
                          avatarMode: 'PRESET',
                          avatarUrl: undefined,
                        });
                        if (fallback.src && e.currentTarget.src !== fallback.src) {
                          e.currentTarget.src = fallback.src;
                        }
                      }}
                      className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                    />
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <p className="text-base font-extrabold text-slate-950 leading-snug transition-colors group-hover:text-blue-950">
                      {t.name}
                    </p>
                    <p
                      className="text-xs font-bold mt-1"
                      style={{ color: seasonTheme.accentPrimaryHex }}
                    >
                      {t.subjects.join(' · ')}
                    </p>
                    <p className="text-[11px] font-semibold text-emerald-700 mt-2 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>{slotInfo.label}</span>
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                    <p className="text-slate-700 font-semibold">{t.degree}</p>
                    <p className="font-mono-num text-slate-500">
                      {t.experienceYears} năm KN · {roomLabel}
                    </p>
                    {onSelectTrialWithTeacher && (
                      <button
                        type="button"
                        onClick={() => onSelectTrialWithTeacher(t)}
                        className="mt-2 text-xs font-bold text-blue-900 hover:underline cursor-pointer"
                      >
                        Đăng ký học thử lớp thầy/cô →
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Mode 2: Compact Horizontal Profile Cards (Default) */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {displayedTeachers.map((t, idx) => {
            const avatar = resolveTeacherAvatarDisplay(t);
            const roomLabel = formatRoomDisplay(t.roomDefault);
            const slotInfo = computeGroupSlotLabel(t, idx);
            return (
              <article
                key={t.id}
                className="group relative bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex items-start gap-4 sm:gap-5 transition-all duration-200 ease-out hover:-translate-y-1 hover:shadow-lg hover:shadow-slate-900/8 hover:border-slate-300"
              >
                {avatar.visible && avatar.src ? (
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0 transition-transform duration-200 ease-out group-hover:scale-[1.04]">
                    <img
                      src={avatar.src}
                      alt={`Giáo viên ${t.name}`}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const fallback = resolveTeacherAvatarDisplay({
                          ...t,
                          avatarMode: 'PRESET',
                          avatarUrl: undefined,
                        });
                        if (fallback.src && e.currentTarget.src !== fallback.src) {
                          e.currentTarget.src = fallback.src;
                        }
                      }}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                ) : (
                  <div
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl shrink-0 flex items-center justify-center text-white font-extrabold text-xl"
                    style={{ backgroundColor: seasonTheme.accentPrimaryHex }}
                  >
                    {t.shortName?.slice(0, 2) || t.name.slice(0, 2)}
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <h3 className="text-base sm:text-[17px] font-extrabold text-slate-950 leading-snug transition-colors group-hover:text-blue-950">
                      {t.name}
                    </h3>
                    <span className="font-mono-num text-xs font-bold text-slate-500 shrink-0">
                      {t.experienceYears} năm kinh nghiệm
                    </span>
                  </div>

                  <p
                    className="text-xs sm:text-[13px] font-bold"
                    style={{ color: seasonTheme.accentPrimaryHex }}
                  >
                    {t.subjects.join(' · ')}
                  </p>

                  <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                    {getTeacherRoleText(t)} · {formatTeachableGradesLabel(t.teachableGrades)}.
                  </p>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs text-slate-600">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                        <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>{t.degree}</span>
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="inline-flex items-center gap-1.5 font-mono-num text-slate-500">
                        <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{roomLabel}</span>
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>{slotInfo.label}</span>
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {filteredTeachers.length > 6 && (
        <div className="mt-7 text-center">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="min-h-[42px] px-5 py-2.5 text-xs font-bold text-blue-950 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
          >
            {showAll
              ? 'Thu gọn danh sách'
              : `Xem toàn bộ ${filteredTeachers.length} thầy cô`}
          </button>
        </div>
      )}
    </section>
  );
};
