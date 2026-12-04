import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  EducationLevel,
  EducationLevelVisibilityConfig,
  NationalExam,
  Student,
  TimetableSlot,
} from '../types';
import {
  EDUCATION_LEVELS,
  formatGradesShortRange,
  getPublishedGradesForLevel,
  gradeToLevel,
  inferLevelFromClassName,
  isGradePublished,
  isLevelPublished,
  LEVEL_GRADES_MAP,
  sanitizeLevelVisibility,
} from '../lib/gradeLevelConfig';

interface LevelVisibilityControlProps {
  visibility: EducationLevelVisibilityConfig;
  canEdit: boolean;
  busy?: boolean;
  variant?: 'compact' | 'panel';
  students?: Student[];
  timetable?: TimetableSlot[];
  exams?: NationalExam[];
  onChange: (next: EducationLevelVisibilityConfig) => Promise<void> | void;
  onOpenDetail?: () => void;
}

export const LevelVisibilityControl: React.FC<LevelVisibilityControlProps> = ({
  visibility,
  canEdit,
  busy = false,
  variant = 'panel',
  students = [],
  timetable = [],
  exams = [],
  onChange,
  onOpenDetail,
}) => {
  const cfg = useMemo(() => sanitizeLevelVisibility(visibility), [visibility]);
  const [localBusy, setLocalBusy] = useState(false);
  const isBusy = busy || localBusy;

  const statsByLevel = useMemo(() => {
    const out: Record<EducationLevel, { students: number; slots: number; exams: number }> = {
      CAP_1: { students: 0, slots: 0, exams: 0 },
      CAP_2: { students: 0, slots: 0, exams: 0 },
      CAP_3: { students: 0, slots: 0, exams: 0 },
    };
    students.forEach((s) => {
      const lv = s.level || gradeToLevel(s.grade || 6);
      if (out[lv]) out[lv].students += 1;
    });
    timetable.forEach((sl) => {
      const lv = inferLevelFromClassName(sl.centerClass);
      if (lv && out[lv]) out[lv].slots += 1;
    });
    exams.forEach((ex) => {
      const lv = ex.level || gradeToLevel(ex.grade || 6);
      if (out[lv]) out[lv].exams += 1;
    });
    return out;
  }, [students, timetable, exams]);

  async function commit(next: EducationLevelVisibilityConfig) {
    if (!canEdit || isBusy) return;
    setLocalBusy(true);
    try {
      await onChange(sanitizeLevelVisibility(next));
    } finally {
      setLocalBusy(false);
    }
  }

  function handleToggleLevel(level: EducationLevel) {
    const currentlyPublished = isLevelPublished(level, cfg);
    const levelGrades = LEVEL_GRADES_MAP[level];
    const hiddenSet = new Set(cfg.hiddenGrades || []);
    if (currentlyPublished) {
      // Turn OFF entire level (unpublic all grades in this level)
      void commit({
        ...cfg,
        [level]: false,
      });
    } else {
      // Turn ON entire level & unhide all grades inside it
      levelGrades.forEach((g) => hiddenSet.delete(g));
      void commit({
        ...cfg,
        [level]: true,
        hiddenGrades: Array.from(hiddenSet).sort((a, b) => a - b),
      });
    }
  }

  function handleToggleSingleGrade(grade: number) {
    const level = gradeToLevel(grade);
    const hiddenSet = new Set(cfg.hiddenGrades || []);
    const levelGrades = LEVEL_GRADES_MAP[level];

    if (!cfg[level]) {
      // Level was completely OFF -> turn level ON with only this grade enabled
      levelGrades.forEach((g) => {
        if (g !== grade) hiddenSet.add(g);
        else hiddenSet.delete(g);
      });
      void commit({
        ...cfg,
        [level]: true,
        hiddenGrades: Array.from(hiddenSet).sort((a, b) => a - b),
      });
      return;
    }

    if (hiddenSet.has(grade)) {
      hiddenSet.delete(grade);
    } else {
      hiddenSet.add(grade);
    }

    const remainingActiveInLevel = levelGrades.filter((g) => !hiddenSet.has(g));
    if (remainingActiveInLevel.length === 0) {
      // All grades in this level were unchecked -> toggle entire level OFF cleanly
      levelGrades.forEach((g) => hiddenSet.delete(g));
      void commit({
        ...cfg,
        [level]: false,
        hiddenGrades: Array.from(hiddenSet).sort((a, b) => a - b),
      });
      return;
    }

    void commit({
      ...cfg,
      [level]: true,
      hiddenGrades: Array.from(hiddenSet).sort((a, b) => a - b),
    });
  }

  const publishedLevelsCount = EDUCATION_LEVELS.filter((l) => isLevelPublished(l.code, cfg)).length;

  if (variant === 'compact') {
    return (
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Bật tắt hiển thị công khai theo cấp học"
      >
        <span className="text-[11px] font-semibold text-slate-500 hidden xl:inline mr-0.5">
          Hiển thị:
        </span>
        {EDUCATION_LEVELS.map((lv) => {
          const activeGrades = getPublishedGradesForLevel(lv.code, cfg);
          const isOn = activeGrades.length > 0;
          const isPartial = isOn && activeGrades.length < lv.grades.length;
          return (
            <button
              key={lv.code}
              type="button"
              disabled={!canEdit || isBusy}
              onClick={() => handleToggleLevel(lv.code)}
              title={
                isOn
                  ? `${lv.label} đang CÔNG KHAI (Khối ${formatGradesShortRange(activeGrades)}). Bấm để tạm ẩn toàn cấp.`
                  : `${lv.label} đang TẠM ẨN (Unpublic). Bấm để mở hiển thị lại toàn cấp.`
              }
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                canEdit ? 'cursor-pointer' : 'cursor-default opacity-80'
              } ${
                isOn
                  ? isPartial
                    ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                  : 'bg-slate-100 text-slate-500 border-slate-200 line-through hover:bg-slate-200'
              }`}
            >
              {isBusy ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : isOn ? (
                <Eye className="w-3 h-3 text-emerald-700" />
              ) : (
                <EyeOff className="w-3 h-3 text-slate-400" />
              )}
              <span>
                {lv.shortLabel} ({isOn ? formatGradesShortRange(activeGrades) : 'Ẩn'})
              </span>
            </button>
          );
        })}
        {onOpenDetail && canEdit && (
          <button
            type="button"
            onClick={onOpenDetail}
            title="Tùy chỉnh chi tiết từng khối lớp (Khối 1–12)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span className="hidden sm:inline">Chi tiết khối</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-900 shrink-0" />
            <h3 className="text-base font-bold text-slate-950">
              Quản lý Hiển thị Cấp học &amp; Khối lớp (Public / Tạm ẩn)
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Bật hoặc tắt hiển thị toàn bộ một cấp học (ví dụ tắt <strong>Cấp 1</strong> sẽ tự động tạm ẩn toàn bộ thông tin liên quan <strong>Khối 1, 2, 3, 4, 5</strong> trên trang chủ, biểu phí, đăng ký, ngân hàng đề, lịch học &amp; AI tư vấn — <strong>không xóa dữ liệu</strong>, bật lại là hiển thị ngay). Có thể bật/tắt riêng từng khối lẻ bên trong mỗi cấp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!canEdit || isBusy}
            onClick={() =>
              void commit({
                ...cfg,
                CAP_1: true,
                CAP_2: true,
                CAP_3: true,
                hiddenGrades: [],
              })
            }
            className="px-2.5 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer disabled:opacity-50"
          >
            Mở tất cả (1–12)
          </button>
          <button
            type="button"
            disabled={!canEdit || isBusy}
            onClick={() =>
              void commit({
                ...cfg,
                CAP_1: false,
                CAP_2: true,
                CAP_3: true,
                hiddenGrades: [],
              })
            }
            className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg cursor-pointer disabled:opacity-50"
          >
            Chỉ mở Cấp 2 &amp; 3
          </button>
        </div>
      </div>

      {publishedLevelsCount === 0 && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p>
            <strong>Lưu ý:</strong> Cả 3 cấp học hiện đang ở trạng thái <strong>Tạm ẩn (Unpublic)</strong>. Trang chủ công khai sẽ hiển thị thông báo đang cập nhật chương trình và nút liên hệ Zalo Cô Mẫn (0383 884 575) cho đến khi bạn mở lại ít nhất 1 cấp.
          </p>
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-4">
        {EDUCATION_LEVELS.map((lv) => {
          const activeGrades = getPublishedGradesForLevel(lv.code, cfg);
          const isOn = activeGrades.length > 0;
          const isPartial = isOn && activeGrades.length < lv.grades.length;
          const levelStats = statsByLevel[lv.code];

          return (
            <div
              key={lv.code}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                isOn
                  ? isPartial
                    ? 'bg-amber-50/40 border-amber-300'
                    : 'bg-white border-emerald-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-950">{lv.label}</h4>
                    </div>
                    <p className="text-[11px] font-semibold mt-0.5">
                      {isOn ? (
                        <span className={isPartial ? 'text-amber-700' : 'text-emerald-700'}>
                          {isPartial
                            ? `Công khai 1 phần · Khối ${formatGradesShortRange(activeGrades)}`
                            : `Đang công khai toàn cấp · Khối ${lv.defaultGradesRange}`}
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          Đang tạm ẩn toàn cấp (Unpublic · Khối {lv.defaultGradesRange})
                        </span>
                      )}
                    </p>
                  </div>

                  {/* Master ON/OFF Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isOn}
                    disabled={!canEdit || isBusy}
                    onClick={() => handleToggleLevel(lv.code)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                      isOn ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                    title={isOn ? `Tắt toàn bộ ${lv.label}` : `Mở toàn bộ ${lv.label}`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        isOn ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <p className="text-xs text-slate-600 leading-snug">{lv.description}</p>

                {/* Granular per-grade toggles */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Bật/tắt chi tiết từng khối lớp:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {lv.grades.map((g) => {
                      const gradeOn = isGradePublished(g, cfg);
                      return (
                        <button
                          key={g}
                          type="button"
                          disabled={!canEdit || isBusy}
                          onClick={() => handleToggleSingleGrade(g)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                            gradeOn
                              ? 'bg-blue-900 text-white border-blue-900 hover:bg-blue-800'
                              : 'bg-white text-slate-400 border-slate-200 line-through hover:text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {gradeOn ? <Check className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          <span>Khối {g}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500 font-mono-num">
                <span>{levelStats.students} HS</span>
                <span>{levelStats.slots} ca TKB</span>
                <span>{levelStats.exams} đề thi</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* CMS Sync Behavior Option */}
      <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            disabled={!canEdit || isBusy}
            checked={cfg.applyInCmsViews !== false}
            onChange={(e) =>
              void commit({
                ...cfg,
                applyInCmsViews: e.target.checked,
              })
            }
            className="mt-0.5 rounded accent-blue-900"
          />
          <span>
            <strong>Đồng bộ lọc trong các bảng quản trị CMS:</strong> Tự động tạm ẩn học sinh, thời khóa biểu và đề thi của các khối đang tắt ngay trong CMS (luôn có nút <em>&ldquo;Hiện cả khối đang tạm ẩn&rdquo;</em> để quản trị viên xem lại bất cứ lúc nào).
          </span>
        </label>

        {cfg.updatedAt && (
          <p className="text-[11px] text-slate-400 font-mono-num shrink-0">
            Cập nhật: {cfg.updatedAt.slice(0, 16).replace('T', ' ')}
            {cfg.updatedBy ? ` · ${cfg.updatedBy}` : ''}
          </p>
        )}
      </div>
    </section>
  );
};
