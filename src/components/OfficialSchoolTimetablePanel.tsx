import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Eraser,
  GraduationCap,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import type { SchoolScheduleItem, Student, TimetableSlot } from '../types';
import { apiRequest } from '../lib/api';
import {
  annotateSchoolScheduleConflicts,
  GDPT_SCHOOL_SUBJECT_SUGGESTIONS,
  inferSessionAndPeriod,
  SCHOOL_DAYS,
  SCHOOL_PERIOD_ROWS,
} from '../lib/schoolTimetableUtils';
import { ResponsiveSheet } from './ResponsiveUiKit';

interface OfficialSchoolTimetablePanelProps {
  student: Student;
  schoolSchedules: SchoolScheduleItem[];
  centerSlots: TimetableSlot[];
  canEdit?: boolean;
  compact?: boolean;
  onSaved?: (payload: {
    items: SchoolScheduleItem[];
    conflictCount: number;
    student: Student;
  }) => Promise<void> | void;
  onNotify?: (msg: string) => void;
}

interface CellDraft {
  dayOfWeek: number;
  session: 'SANG' | 'CHIEU';
  lessonPeriod: 1 | 2 | 3 | 4 | 5;
  subject: string;
  note?: string;
  startTime: string;
  endTime: string;
}

function makeCellKey(dayOfWeek: number, session: 'SANG' | 'CHIEU', lessonPeriod: number): string {
  return `${dayOfWeek}_${session}_${lessonPeriod}`;
}

function hydrateDraftMap(items: SchoolScheduleItem[], studentId: string): Map<string, CellDraft> {
  const map = new Map<string, CellDraft>();
  for (const item of items) {
    if (item.studentId !== studentId) continue;
    if (item.kind === 'EXAM') continue;
    const inferred = inferSessionAndPeriod(item);
    const meta = SCHOOL_PERIOD_ROWS.find(
      (r) => r.session === inferred.session && r.lessonPeriod === inferred.lessonPeriod,
    );
    const key = makeCellKey(item.dayOfWeek, inferred.session, inferred.lessonPeriod);
    map.set(key, {
      dayOfWeek: item.dayOfWeek,
      session: inferred.session,
      lessonPeriod: inferred.lessonPeriod,
      subject: item.subject,
      note: item.note,
      startTime: item.startTime || meta?.startTime || '07:00',
      endTime: item.endTime || meta?.endTime || '07:45',
    });
  }
  return map;
}

export const OfficialSchoolTimetablePanel: React.FC<OfficialSchoolTimetablePanelProps> = ({
  student,
  schoolSchedules,
  centerSlots,
  canEdit = true,
  compact = false,
  onSaved,
  onNotify,
}) => {
  const [cellMap, setCellMap] = useState<Map<string, CellDraft>>(() =>
    hydrateDraftMap(schoolSchedules, student.id),
  );
  const [schoolClass, setSchoolClass] = useState(student.schoolClass || '');
  const [schoolName, setSchoolName] = useState(student.school || '');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeDay, setActiveDay] = useState<number>(2);
  const [editingCell, setEditingCell] = useState<{
    dayOfWeek: number;
    session: 'SANG' | 'CHIEU';
    lessonPeriod: 1 | 2 | 3 | 4 | 5;
  } | null>(null);
  const [pickerSubject, setPickerSubject] = useState('');
  const [pickerNote, setPickerNote] = useState('');

  useEffect(() => {
    setCellMap(hydrateDraftMap(schoolSchedules, student.id));
    setSchoolClass(student.schoolClass || '');
    setSchoolName(student.school || '');
    setDirty(false);
    setErrorMsg(null);
  }, [student.id, student.schoolClass, student.school, schoolSchedules]);

  const annotatedList = useMemo<SchoolScheduleItem[]>(() => {
    const raw: SchoolScheduleItem[] = Array.from(cellMap.values()).map((c) => ({
      id: `draft_${student.id}_${makeCellKey(c.dayOfWeek, c.session, c.lessonPeriod)}`,
      studentId: student.id,
      studentName: student.fullName,
      dayOfWeek: c.dayOfWeek,
      session: c.session,
      lessonPeriod: c.lessonPeriod,
      startTime: c.startTime,
      endTime: c.endTime,
      subject: c.subject,
      kind: 'CLASS',
      note: c.note,
      createdAt: '',
    }));
    return annotateSchoolScheduleConflicts(raw, centerSlots);
  }, [cellMap, student.id, student.fullName, centerSlots]);

  const annotatedByKey = useMemo(() => {
    const m = new Map<string, SchoolScheduleItem>();
    for (const item of annotatedList) {
      const inf = inferSessionAndPeriod(item);
      m.set(makeCellKey(item.dayOfWeek, inf.session, inf.lessonPeriod), item);
    }
    return m;
  }, [annotatedList]);

  const conflictItems = useMemo(
    () => annotatedList.filter((it) => Boolean(it.conflictNote)),
    [annotatedList],
  );

  const openCellEditor = (
    dayOfWeek: number,
    session: 'SANG' | 'CHIEU',
    lessonPeriod: 1 | 2 | 3 | 4 | 5,
  ) => {
    if (!canEdit) return;
    const key = makeCellKey(dayOfWeek, session, lessonPeriod);
    const existing = cellMap.get(key);
    setPickerSubject(existing?.subject || '');
    setPickerNote(existing?.note || '');
    setEditingCell({ dayOfWeek, session, lessonPeriod });
  };

  const applyCellChange = (subjectValue: string, noteValue?: string) => {
    if (!editingCell) return;
    const key = makeCellKey(editingCell.dayOfWeek, editingCell.session, editingCell.lessonPeriod);
    const meta = SCHOOL_PERIOD_ROWS.find(
      (r) => r.session === editingCell.session && r.lessonPeriod === editingCell.lessonPeriod,
    );
    const trimmed = subjectValue.trim();
    setCellMap((prev) => {
      const next = new Map(prev);
      if (!trimmed) {
        next.delete(key);
      } else {
        next.set(key, {
          dayOfWeek: editingCell.dayOfWeek,
          session: editingCell.session,
          lessonPeriod: editingCell.lessonPeriod,
          subject: trimmed.slice(0, 60),
          note: (noteValue ?? pickerNote).trim().slice(0, 140) || undefined,
          startTime: meta?.startTime || '07:00',
          endTime: meta?.endTime || '07:45',
        });
      }
      return next;
    });
    setDirty(true);
    setEditingCell(null);
  };

  const handleClearAll = () => {
    if (!canEdit || cellMap.size === 0) return;
    setCellMap(new Map());
    setDirty(true);
  };

  const handleReset = () => {
    setCellMap(hydrateDraftMap(schoolSchedules, student.id));
    setSchoolClass(student.schoolClass || '');
    setSchoolName(student.school || '');
    setDirty(false);
    setErrorMsg(null);
  };

  const handleSave = async () => {
    if (!canEdit) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const entries = Array.from(cellMap.values()).map((c) => ({
        dayOfWeek: c.dayOfWeek,
        session: c.session,
        lessonPeriod: c.lessonPeriod,
        startTime: c.startTime,
        endTime: c.endTime,
        subject: c.subject,
        note: c.note || '',
      }));
      const res = await apiRequest<{
        items: SchoolScheduleItem[];
        conflictCount: number;
        student: Student;
      }>(`/api/v1/students/${encodeURIComponent(student.id)}/school-timetable`, {
        method: 'PUT',
        body: JSON.stringify({
          schoolClass: schoolClass.trim(),
          school: schoolName.trim(),
          entries,
        }),
      });
      setDirty(false);
      onNotify?.(
        res.conflictCount > 0
          ? `Đã lưu ${res.items.length} tiết TKB Chính khóa (phát hiện ${res.conflictCount} tiết trùng giờ trung tâm để Quản lý cân đối).`
          : `Đã lưu ${res.items.length} tiết Thời khóa biểu Chính khóa tại trường.`,
      );
      await onSaved?.(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu Thời khóa biểu Chính khóa.');
    } finally {
      setSaving(false);
    }
  };

  const morningRows = SCHOOL_PERIOD_ROWS.filter((r) => r.session === 'SANG');
  const afternoonRows = SCHOOL_PERIOD_ROWS.filter((r) => r.session === 'CHIEU');

  const renderDesktopSection = (title: string, rows: typeof SCHOOL_PERIOD_ROWS) => (
    <>
      <tr className="bg-teal-50/70">
        <td
          colSpan={7}
          className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0F766E] border-b border-teal-200"
        >
          {title}
        </td>
      </tr>
      {rows.map((row) => (
        <tr key={`${row.session}_${row.lessonPeriod}`} className="border-b border-slate-200 last:border-b-0">
          <td className="px-2.5 py-2 bg-slate-50/70 border-r border-slate-200 w-28 align-top">
            <div className="text-xs font-bold text-[#0F766E]">{row.label}</div>
            <div className="text-[10px] font-mono-num text-slate-500">
              {row.startTime}–{row.endTime}
            </div>
          </td>
          {SCHOOL_DAYS.map((day) => {
            const key = makeCellKey(day.dayOfWeek, row.session, row.lessonPeriod);
            const item = annotatedByKey.get(key);
            const hasConflict = Boolean(item?.conflictNote);
            return (
              <td
                key={key}
                className="p-1.5 border-r border-slate-200 last:border-r-0 align-top min-w-[110px]"
              >
                {item ? (
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => openCellEditor(day.dayOfWeek, row.session, row.lessonPeriod)}
                    className={`w-full text-left rounded-lg border px-2 py-1.5 transition min-h-[48px] ${
                      hasConflict
                        ? 'bg-amber-50 border-amber-400 text-amber-950 hover:bg-amber-100/70'
                        : 'bg-teal-50/80 border-teal-200 text-teal-950 hover:border-[#0F766E]'
                    } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    <div className="text-xs font-bold leading-snug line-clamp-2">{item.subject}</div>
                    {item.note && (
                      <div className="text-[10px] text-slate-600 truncate mt-0.5">{item.note}</div>
                    )}
                    {hasConflict && (
                      <div className="text-[10px] font-semibold text-amber-800 mt-1 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span className="truncate">Trùng ca TT</span>
                      </div>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => openCellEditor(day.dayOfWeek, row.session, row.lessonPeriod)}
                    aria-label={`Thêm môn ${day.label} ${row.session === 'SANG' ? 'Sáng' : 'Chiều'} ${row.label}`}
                    className={`w-full min-h-[48px] rounded-lg border border-dashed flex items-center justify-center transition ${
                      canEdit
                        ? 'border-slate-200 text-slate-300 hover:border-[#0F766E] hover:text-[#0F766E] hover:bg-teal-50/40 cursor-pointer'
                        : 'border-transparent text-slate-300 cursor-default'
                    }`}
                  >
                    {canEdit ? <Plus className="w-3.5 h-3.5" /> : <span className="text-xs">—</span>}
                  </button>
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );

  const editingDayLabel =
    SCHOOL_DAYS.find((d) => d.dayOfWeek === editingCell?.dayOfWeek)?.label || 'Thứ 2';

  return (
    <div className="space-y-4">
      {/* Header & School Class Controls (Distinct Emerald #0F766E theme) */}
      <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F766E]">
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>Thời khóa biểu Chính khóa tại Trường</span>
            </div>
            <p className="text-xs text-slate-600">
              {annotatedList.length} tiết/tuần ·{' '}
              {conflictItems.length > 0 ? (
                <span className="font-semibold text-amber-800">
                  {conflictItems.length} tiết trùng giờ ca học tại Trung tâm
                </span>
              ) : (
                <span className="text-teal-800 font-medium">Không trùng giờ với TKB Trung tâm</span>
              )}
            </p>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              {dirty && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleReset}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Hoàn tác
                </button>
              )}
              {cellMap.size > 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleClearAll}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:text-rose-700 hover:border-rose-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Xóa trống
                </button>
              )}
              <button
                type="button"
                disabled={saving || !dirty}
                onClick={() => void handleSave()}
                className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{dirty ? 'Lưu TKB Chính khóa' : 'Đã lưu'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Editable School Class & School Name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-semibold text-teal-900 mb-1">
              Lớp tại trường (VD: 8A2, 10A1)
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={schoolClass}
              onChange={(e) => {
                setSchoolClass(e.target.value);
                setDirty(true);
              }}
              placeholder="Nhập tên lớp tại trường..."
              className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-teal-200 rounded-lg bg-white text-slate-900 disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-teal-900 mb-1">
              Trường đang theo học
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={schoolName}
              onChange={(e) => {
                setSchoolName(e.target.value);
                setDirty(true);
              }}
              placeholder="VD: THCS Nguyễn Trãi, THPT Thoại Ngọc Hầu..."
              className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-teal-200 rounded-lg bg-white text-slate-900 disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
            />
          </div>
        </div>
      </div>

      {/* Live Conflict Summary Banner */}
      {conflictItems.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>Phát hiện {conflictItems.length} tiết Chính khóa trùng khung giờ học tại Trung tâm</span>
          </div>
          <ul className="space-y-1 text-xs text-amber-900 pl-6 list-disc">
            {conflictItems.slice(0, 6).map((c) => {
              const dayObj = SCHOOL_DAYS.find((d) => d.dayOfWeek === c.dayOfWeek);
              const inf = inferSessionAndPeriod(c);
              return (
                <li key={c.id}>
                  <strong>
                    {dayObj?.label} ({inf.session === 'SANG' ? 'Sáng' : 'Chiều'} · Tiết {inf.lessonPeriod} · {c.subject})
                  </strong>
                  : {c.conflictNote}
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] text-amber-800 pl-6">
            Trung tâm sẽ nhận tự động thông tin này sau khi bấm Lưu để hỗ trợ chuyển ca học phù hợp.
          </p>
        </div>
      )}

      {errorMsg && (
        <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          {errorMsg}
        </div>
      )}

      {/* Desktop Matrix (>= md) */}
      <div className={`${compact ? 'hidden lg:block' : 'hidden md:block'} rounded-xl border border-slate-200 bg-white overflow-x-auto`}>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[#0F766E] text-white">
              <th className="px-2.5 py-2.5 text-xs font-bold border-r border-teal-700 w-28">
                Buổi · Tiết
              </th>
              {SCHOOL_DAYS.map((day) => (
                <th
                  key={day.dayOfWeek}
                  className="px-2.5 py-2.5 text-xs font-bold text-center border-r border-teal-700 last:border-r-0"
                >
                  {day.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {renderDesktopSection('Buổi Sáng (Tiết 1 – Tiết 5)', morningRows)}
            {renderDesktopSection('Buổi Chiều (Tiết 1 – Tiết 5)', afternoonRows)}
          </tbody>
        </table>
      </div>

      {/* Mobile / Compact Day-by-Day Tabs (< md) */}
      <div className={`${compact ? 'lg:hidden' : 'md:hidden'} space-y-3`}>
        <div className="grid grid-cols-6 gap-1 bg-slate-100 p-1 rounded-xl">
          {SCHOOL_DAYS.map((day) => {
            const count = annotatedList.filter((it) => it.dayOfWeek === day.dayOfWeek).length;
            const hasDayConflict = annotatedList.some(
              (it) => it.dayOfWeek === day.dayOfWeek && Boolean(it.conflictNote),
            );
            const active = activeDay === day.dayOfWeek;
            return (
              <button
                key={day.dayOfWeek}
                type="button"
                onClick={() => setActiveDay(day.dayOfWeek)}
                className={`min-h-[48px] rounded-lg flex flex-col items-center justify-center transition cursor-pointer ${
                  active ? 'bg-[#0F766E] text-white' : 'text-slate-700 hover:bg-white'
                }`}
              >
                <span className="text-xs font-bold">{day.short}</span>
                <span
                  className={`text-[10px] font-mono-num ${
                    active ? 'text-teal-100' : hasDayConflict ? 'text-amber-700 font-bold' : 'text-slate-500'
                  }`}
                >
                  {count}t
                </span>
              </button>
            );
          })}
        </div>

        {(['SANG', 'CHIEU'] as const).map((sess) => {
          const rows = sess === 'SANG' ? morningRows : afternoonRows;
          return (
            <div key={sess} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-3.5 py-2 bg-teal-50/70 border-b border-teal-200 text-xs font-bold text-[#0F766E]">
                {sess === 'SANG' ? 'Buổi Sáng (Tiết 1–5)' : 'Buổi Chiều (Tiết 1–5)'}
              </div>
              <div className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const key = makeCellKey(activeDay, row.session, row.lessonPeriod);
                  const item = annotatedByKey.get(key);
                  const hasConflict = Boolean(item?.conflictNote);
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => openCellEditor(activeDay, row.session, row.lessonPeriod)}
                      className={`w-full min-h-[52px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition ${
                        hasConflict ? 'bg-amber-50/80' : 'hover:bg-slate-50'
                      } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      <div className="w-24 shrink-0">
                        <div className="text-xs font-bold text-[#0F766E]">{row.label}</div>
                        <div className="text-[10px] font-mono-num text-slate-500">
                          {row.startTime}–{row.endTime}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        {item ? (
                          <>
                            <div className="text-sm font-bold text-slate-900 truncate">{item.subject}</div>
                            {item.note && (
                              <div className="text-[11px] text-slate-500 truncate">{item.note}</div>
                            )}
                            {hasConflict && (
                              <div className="text-[11px] font-semibold text-amber-800 flex items-center gap-1 mt-0.5">
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                <span className="truncate">{item.conflictNote}</span>
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {canEdit ? '+ Bấm để thêm môn học' : 'Trống'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Fast Subject Picker Sheet */}
      <ResponsiveSheet
        open={Boolean(editingCell)}
        onClose={() => setEditingCell(null)}
        maxWidthClass="sm:max-w-lg"
        kicker={`${editingDayLabel} · ${editingCell?.session === 'SANG' ? 'Buổi Sáng' : 'Buổi Chiều'} · Tiết ${editingCell?.lessonPeriod || 1}`}
        title="Chọn môn học Chính khóa"
        footer={
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => applyCellChange('')}
              className="min-h-[44px] px-3 py-2 rounded-lg border border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa tiết này
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => applyCellChange(pickerSubject, pickerNote)}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-teal-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Áp dụng
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Tên môn học (hoặc chọn nhanh bên dưới)
            </label>
            <input
              type="text"
              autoFocus
              value={pickerSubject}
              onChange={(e) => setPickerSubject(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyCellChange(pickerSubject, pickerNote);
                }
              }}
              placeholder="VD: Toán, Ngữ Văn, Tiếng Anh, Thể dục..."
              className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Chọn nhanh môn học theo chương trình GDPT 2018</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {GDPT_SCHOOL_SUBJECT_SUGGESTIONS.map((subj) => {
                const selected = pickerSubject.trim().toLowerCase() === subj.toLowerCase();
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => applyCellChange(subj, pickerNote)}
                    className={`min-h-[40px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold text-left truncate transition cursor-pointer ${
                      selected
                        ? 'bg-[#0F766E] border-[#0F766E] text-white'
                        : 'bg-white border-slate-200 text-slate-800 hover:border-[#0F766E] hover:bg-teal-50/50'
                    }`}
                  >
                    {subj}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Ghi chú nhỏ (tùy chọn — VD: Phòng Lab, Mang đồ thể dục)
            </label>
            <input
              type="text"
              value={pickerNote}
              onChange={(e) => setPickerNote(e.target.value)}
              placeholder="Ghi chú thêm cho tiết học..."
              className="w-full min-h-[40px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E]"
            />
          </div>
        </div>
      </ResponsiveSheet>
    </div>
  );
};
