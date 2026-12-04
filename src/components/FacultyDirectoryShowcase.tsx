import React, { useState } from 'react';
import { Award, BookOpen, LayoutGrid, Rows3 } from 'lucide-react';
import type { Teacher } from '../types';
import type { SeasonVisualTheme } from '../lib/seasonalThemeEngine';
import { resolveTeacherAvatarDisplay } from '../lib/teacherAvatarLibrary';

interface FacultyDirectoryShowcaseProps {
  teachers: Teacher[];
  seasonTheme: SeasonVisualTheme;
}

type FacultyViewMode = 'VERTICAL_GRID' | 'HORIZONTAL_COMPACT';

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

export const FacultyDirectoryShowcase: React.FC<FacultyDirectoryShowcaseProps> = ({
  teachers,
  seasonTheme,
}) => {
  const [viewMode, setViewMode] = useState<FacultyViewMode>('HORIZONTAL_COMPACT');
  const displayedTeachers = teachers.slice(0, 8);

  return (
    <section id="doi-ngu-gv" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
      {/* Header + 2-Mode Layout Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-9">
        <div>
          <p
            className="text-xs font-extrabold tracking-wide"
            style={{ color: seasonTheme.accentPrimaryHex }}
          >
            Tốt nghiệp Thạc sĩ, Cử nhân · Tận tâm, tận lực
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 mt-1">
            Đội ngũ Giáo viên đứng lớp
          </h2>
          <p className="text-sm text-slate-600 mt-1.5">
            {teachers.length} thầy cô phụ trách chuyên môn và trả bài tại Cơ sở 1 &amp; Cơ sở 2.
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

      {/* Mode 1: Classic Vertical Large Portrait Cards with Enhanced Hover Feedback */}
      {viewMode === 'VERTICAL_GRID' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {displayedTeachers.map((t) => {
            const avatar = resolveTeacherAvatarDisplay(t);
            return (
              <article
                key={t.id}
                className="group relative bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col transition-all duration-200 ease-out hover:-translate-y-1.5 hover:shadow-xl hover:shadow-slate-900/10 hover:border-slate-300"
              >
                {/* Top subtle seasonal accent line animating cleanly on hover */}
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

                <div className="p-5 flex-1 flex flex-col justify-between">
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
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                    <p className="text-slate-700 font-semibold">{t.degree}</p>
                    <p className="font-mono-num text-slate-500">
                      {t.experienceYears} năm kinh nghiệm · {t.roomDefault}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Mode 2: Compact Horizontal Profile Cards (Smaller Portrait Left + Rich Biography Right) */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {displayedTeachers.map((t) => {
            const avatar = resolveTeacherAvatarDisplay(t);
            return (
              <article
                key={t.id}
                className="group relative bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex items-start gap-4 sm:gap-5 transition-all duration-200 ease-out hover:-translate-y-1 hover:shadow-lg hover:shadow-slate-900/8 hover:border-slate-300"
              >
                {/* Compact Portrait Frame */}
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

                {/* Right Text Biography & Teaching Info */}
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

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                      <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>{t.degree}</span>
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="inline-flex items-center gap-1.5 font-mono-num text-slate-500">
                      <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Phòng {t.roomDefault}</span>
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
