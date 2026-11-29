import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CampusCode,
  DayOfWeek,
  SessionPeriod,
  TimetableSlot,
} from '../types';
import { apiRequest, type WorkspacePayload } from '../lib/api';
import { DAYS, dayLabel, isSmallGroupSlotType, shiftLabel } from '../lib/timetableEngine';
import {
  sanitizeSubjectCatalog,
  TUTOR_ACTIVITY_PRESETS,
} from '../lib/subjectCatalog';
import type {
  AutoScheduleDraftResult,
  AutoScheduleSubjectRequest,
} from '../lib/smartBatchEngine';

interface TimetableAutoSchedulerModalProps {
  open: boolean;
  workspace: WorkspacePayload;
  defaultClass?: string;
  onClose: () => void;
  onSuccess: (summaryMessage: string) => Promise<void> | void;
}

const PERIOD_OPTIONS: { code: SessionPeriod; label: string }[] = [
  { code: 'SANG', label: 'Sáng' },
  { code: 'CHIEU', label: 'Chiều' },
  { code: 'TOI', label: 'Tối' },
];

const SUBJECT_PRESETS: {
  id: string;
  label: string;
  items: AutoScheduleSubjectRequest[];
}[] = [
  {
    id: 'THCS',
    label: 'Combo THCS (Toán·Văn·Anh + Trả bài 3 nhóm)',
    items: [
      { subject: 'Toán', slotsPerWeek: 2, slotType: 'MAIN' },
      { subject: 'Ngữ Văn', slotsPerWeek: 2, slotType: 'MAIN' },
      { subject: 'Tiếng Anh', slotsPerWeek: 2, slotType: 'MAIN' },
      { subject: 'Trả bài & Kiểm tra soạn bài', slotsPerWeek: 2, slotType: 'TRA_BAI', tutorGroupsCount: 3 },
    ],
  },
  {
    id: 'CAP1',
    label: 'Combo Tiểu học (Khối 1–5 · Toán·TV·Anh + Trả bài 3 nhóm)',
    items: [
      { subject: 'Toán', slotsPerWeek: 2, slotType: 'MAIN' },
      { subject: 'Tiếng Việt', slotsPerWeek: 2, slotType: 'MAIN' },
      { subject: 'Tiếng Anh', slotsPerWeek: 1, slotType: 'MAIN' },
      { subject: 'Trả bài & Kiểm tra soạn bài', slotsPerWeek: 2, slotType: 'TRA_BAI', tutorGroupsCount: 3 },
    ],
  },
  {
    id: 'THPT',
    label: 'Combo THPT (Toán·Vật Lý·Tiếng Anh)',
    items: [
      { subject: 'Toán', slotsPerWeek: 2, slotType: 'MAIN' },
      { subject: 'Vật Lý', slotsPerWeek: 2, slotType: 'MAIN' },
      { subject: 'Tiếng Anh', slotsPerWeek: 2, slotType: 'MAIN' },
    ],
  },
];

export const TimetableAutoSchedulerModal: React.FC<TimetableAutoSchedulerModalProps> = ({
  open,
  workspace,
  defaultClass,
  onClose,
  onSuccess,
}) => {
  const existingClasses = useMemo(() => {
    const set = new Set<string>();
    workspace.students.forEach((s) => s.centerClass && set.add(s.centerClass));
    workspace.timetable.forEach((t) => t.centerClass && set.add(t.centerClass));
    return Array.from(set).sort();
  }, [workspace.students, workspace.timetable]);

  const catalogSubjects = useMemo(
    () =>
      sanitizeSubjectCatalog(
        workspace.subjectCatalog,
        workspace.teachers.flatMap((t) => (t.teacherGroup === 'SUBJECT' ? t.subjects : [])),
      ),
    [workspace.subjectCatalog, workspace.teachers],
  );

  const [centerClass, setCenterClass] = useState(defaultClass || existingClasses[0] || 'Lớp 7A1');
  const [campus, setCampus] = useState<CampusCode | 'ANY'>('ANY');
  const [preferredPeriods, setPreferredPeriods] = useState<SessionPeriod[]>(['CHIEU', 'TOI']);
  const [preferredDays, setPreferredDays] = useState<DayOfWeek[]>(['T2', 'T3', 'T4', 'T5', 'T6', 'T7']);
  const [avoidSameDaySameSubject, setAvoidSameDaySameSubject] = useState(true);
  const [subjects, setSubjects] = useState<AutoScheduleSubjectRequest[]>(SUBJECT_PRESETS[0].items);

  const [preview, setPreview] = useState<AutoScheduleDraftResult | null>(null);
  const [runningPreview, setRunningPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const togglePeriod = (p: SessionPeriod) => {
    setPreferredPeriods((prev) => {
      const next = prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p];
      return next.length > 0 ? next : [p];
    });
    setPreview(null);
  };

  const toggleDay = (d: DayOfWeek) => {
    setPreferredDays((prev) => {
      const next = prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d];
      return next.length > 0 ? next : [d];
    });
    setPreview(null);
  };

  const updateSubjectRow = (index: number, patch: Partial<AutoScheduleSubjectRequest>) => {
    setSubjects((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
    setPreview(null);
  };

  const addSubjectRow = () => {
    setSubjects((prev) => [...prev, { subject: 'Toán', slotsPerWeek: 1, slotType: 'MAIN' }]);
    setPreview(null);
  };

  const removeSubjectRow = (index: number) => {
    setSubjects((prev) => prev.filter((_, i) => i !== index));
    setPreview(null);
  };

  async function handleRunPreview() {
    setErrorMsg('');
    if (!centerClass.trim()) {
      setErrorMsg('Vui lòng nhập hoặc chọn Lớp Trung tâm.');
      return;
    }
    const validSubjects = subjects.filter((s) => s.subject.trim().length > 0);
    if (validSubjects.length === 0) {
      setErrorMsg('Vui lòng thêm ít nhất 1 môn học hoặc ca Trả bài.');
      return;
    }
    setRunningPreview(true);
    try {
      const res = await apiRequest<AutoScheduleDraftResult>('/api/v1/timetable/auto-schedule', {
        method: 'POST',
        body: JSON.stringify({
          centerClass: centerClass.trim(),
          campus,
          preferredPeriods,
          preferredDays,
          avoidSameDaySameSubject,
          subjects: validSubjects,
          dryRun: true,
        }),
      });
      setPreview(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chạy xếp lịch tự động.');
    } finally {
      setRunningPreview(false);
    }
  }

  async function handleCommitSchedule() {
    if (!preview || preview.proposedSlots.length === 0) return;
    setCommitting(true);
    setErrorMsg('');
    try {
      const validSubjects = subjects.filter((s) => s.subject.trim().length > 0);
      const res = await apiRequest<AutoScheduleDraftResult & { committed: boolean }>(
        '/api/v1/timetable/auto-schedule',
        {
          method: 'POST',
          body: JSON.stringify({
            centerClass: centerClass.trim(),
            campus,
            preferredPeriods,
            preferredDays,
            avoidSameDaySameSubject,
            subjects: validSubjects,
            dryRun: false,
          }),
        },
      );
      await onSuccess(
        `Đã xếp TKB tự động cho ${centerClass.trim()}: +${res.summary.placedCount} ca học không xung đột${
          res.summary.unplacedCount > 0 ? ` (${res.summary.unplacedCount} ca chưa đủ GV/phòng trống)` : ''
        }.`,
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu Thời khóa biểu tự động.');
    } finally {
      setCommitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[94dvh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
              <Wand2 className="w-3.5 h-3.5 text-amber-600" />
              Trợ lý Xếp Thời khóa biểu Tự động Thông minh (6 lớp chống trùng)
            </div>
            <h2 className="text-lg font-bold text-slate-950 mt-0.5">
              Tự động ghép Lịch học, Giáo viên, Phòng trống &amp; Nhóm Trả bài song song
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Tự động kiểm tra lịch rảnh/đơn nghỉ GV, khối lớp dạy được, cơ sở CS1/CS2 và dàn đều các môn trong tuần (T2–T4–T6).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer shrink-0"
            aria-label="Đóng trợ lý xếp lịch"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Step 1: Class, Campus, Periods & Days */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <label className="block text-xs">
              <span className="font-bold text-slate-800">Lớp Trung tâm *</span>
              <input
                type="text"
                list="auto-sched-classes"
                value={centerClass}
                onChange={(e) => {
                  setCenterClass(e.target.value);
                  setPreview(null);
                }}
                placeholder="VD: Lớp 7A1"
                className="mt-1 w-full min-h-[38px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold"
              />
              <datalist id="auto-sched-classes">
                {existingClasses.map((cls) => (
                  <option key={cls} value={cls} />
                ))}
              </datalist>
            </label>

            <label className="block text-xs">
              <span className="font-bold text-slate-800">Ưu tiên Cơ sở</span>
              <select
                value={campus}
                onChange={(e) => {
                  setCampus(e.target.value as CampusCode | 'ANY');
                  setPreview(null);
                }}
                className="mt-1 w-full min-h-[38px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold"
              >
                <option value="ANY">Linh hoạt cả CS1 &amp; CS2</option>
                <option value="CS1">Ưu tiên Cơ sở 1 (CS1)</option>
                <option value="CS2">Ưu tiên Cơ sở 2 (CS2)</option>
              </select>
            </label>

            <div className="text-xs">
              <span className="font-bold text-slate-800 block mb-1.5">Buổi học ưu tiên</span>
              <div className="flex flex-wrap gap-1.5">
                {PERIOD_OPTIONS.map((p) => {
                  const active = preferredPeriods.includes(p.code);
                  return (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => togglePeriod(p.code)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer transition ${
                        active
                          ? 'bg-blue-900 text-white border-blue-900'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="text-xs">
              <span className="font-bold text-slate-800 block mb-1.5">Các Thứ cho phép xếp</span>
              <div className="flex flex-wrap gap-1">
                {DAYS.map((d) => {
                  const active = preferredDays.includes(d.code);
                  return (
                    <button
                      key={d.code}
                      type="button"
                      onClick={() => toggleDay(d.code)}
                      className={`min-w-[34px] min-h-[34px] px-1.5 py-1 rounded-lg text-xs font-bold border cursor-pointer transition ${
                        active
                          ? 'bg-blue-900 text-white border-blue-900'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      {d.short}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Step 2: Subjects & Weekly Quotas */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-slate-950">
                  Cấu trúc môn học &amp; Nhóm Trả bài cần xếp trong tuần
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 mt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={avoidSameDaySameSubject}
                    onChange={(e) => {
                      setAvoidSameDaySameSubject(e.target.checked);
                      setPreview(null);
                    }}
                    className="rounded border-slate-300 text-blue-900"
                  />
                  <span>Ưu tiên giãn cách cùng 1 môn sang các ngày khác nhau (tránh học trùng môn trong 1 ngày)</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {SUBJECT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSubjects(preset.items.map((x) => ({ ...x })));
                      setPreview(null);
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 text-blue-900 text-[11px] font-semibold hover:bg-blue-100 whitespace-nowrap cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {subjects.map((item, idx) => {
                const smallGrp = isSmallGroupSlotType(item.slotType);
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                  >
                    <input
                      type="text"
                      list={smallGrp ? 'auto-sched-tutor-presets' : 'auto-sched-subjects'}
                      value={item.subject}
                      onChange={(e) => updateSubjectRow(idx, { subject: e.target.value })}
                      placeholder={
                        smallGrp
                          ? 'VD: Trả bài & Kiểm tra soạn bài'
                          : 'Chọn hoặc nhập môn học (Toán, Vật Lý...)'
                      }
                      className="sm:col-span-3 min-h-[36px] px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold"
                    />
                    <select
                      value={item.slotType}
                      onChange={(e) =>
                        updateSubjectRow(idx, {
                          slotType: e.target.value as TimetableSlot['slotType'],
                          tutorGroupsCount:
                            e.target.value === 'TRA_BAI' || e.target.value === 'PHU_DAO'
                              ? item.tutorGroupsCount || 2
                              : 1,
                        })
                      }
                      className="sm:col-span-2 min-h-[36px] px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs"
                    >
                      <option value="MAIN">Chính khóa</option>
                      <option value="TRA_BAI">Trả bài / Kèm</option>
                      <option value="PHU_DAO">Phụ đạo</option>
                    </select>
                    <label className="sm:col-span-2 flex items-center gap-1.5 text-xs">
                      <span className="text-slate-600 whitespace-nowrap">Số ca/tuần:</span>
                      <input
                        type="number"
                        min={1}
                        max={6}
                        value={item.slotsPerWeek}
                        onChange={(e) =>
                          updateSubjectRow(idx, { slotsPerWeek: Math.max(1, Math.min(6, Number(e.target.value) || 1)) })
                        }
                        className="w-14 min-h-[36px] px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold tabular-nums text-center"
                      />
                    </label>
                    <div className="sm:col-span-2">
                      {smallGrp ? (
                        <label className="flex items-center gap-1.5 text-xs">
                          <span className="text-emerald-800 font-semibold whitespace-nowrap">Tách nhóm:</span>
                          <select
                            value={item.tutorGroupsCount || 1}
                            onChange={(e) =>
                              updateSubjectRow(idx, { tutorGroupsCount: Number(e.target.value) || 1 })
                            }
                            className="min-h-[36px] px-2 py-1 bg-white border border-emerald-300 rounded-lg text-xs font-bold text-emerald-900"
                          >
                            <option value={1}>1 nhóm</option>
                            <option value={2}>2 nhóm song song</option>
                            <option value={3}>3 nhóm song song</option>
                            <option value={4}>4 nhóm song song</option>
                          </select>
                        </label>
                      ) : (
                        <select
                          value={item.preferredTeacherId || ''}
                          onChange={(e) =>
                            updateSubjectRow(idx, { preferredTeacherId: e.target.value || undefined })
                          }
                          className="w-full min-h-[36px] px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs"
                        >
                          <option value="">Tự chọn GV tối ưu</option>
                          {workspace.teachers
                            .filter((t) => t.status === 'ACTIVE')
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                Ưu tiên: {t.shortName}
                              </option>
                            ))}
                        </select>
                      )}
                    </div>
                    <div className="sm:col-span-2 text-[11px] text-slate-500 tabular-nums">
                      Tổng: <strong>{item.slotsPerWeek * (smallGrp ? item.tutorGroupsCount || 1 : 1)}</strong> ca
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeSubjectRow(idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label="Xóa môn này"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
              <datalist id="auto-sched-subjects">
                {catalogSubjects.map((sub) => (
                  <option key={sub} value={sub} />
                ))}
              </datalist>
              <datalist id="auto-sched-tutor-presets">
                {TUTOR_ACTIVITY_PRESETS.map((sub) => (
                  <option key={sub} value={sub} />
                ))}
              </datalist>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={addSubjectRow}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:border-blue-800 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm môn / ca Trả bài
              </button>

              <button
                type="button"
                disabled={runningPreview}
                onClick={() => void handleRunPreview()}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-900 text-white text-xs font-bold hover:bg-blue-800 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {runningPreview ? 'Đang tính phương án tối ưu...' : '1. Chạy xếp lịch thử (Xem trước không trùng)'}
              </button>
            </div>
          </div>

          {/* Step 3: Preview Result */}
          {preview && (
            <div className="border border-emerald-200 rounded-xl overflow-hidden bg-white">
              <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-950">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span className="tabular-nums">
                    Đã xếp được {preview.summary.placedCount} / {preview.summary.requestedCount} ca không xung đột cho {centerClass}
                  </span>
                </div>
                {preview.summary.unplacedCount > 0 && (
                  <span className="text-xs font-semibold text-amber-800">
                    Chưa xếp được {preview.summary.unplacedCount} ca (xem chi tiết bên dưới)
                  </span>
                )}
              </div>

              {preview.proposedSlots.length > 0 && (
                <div className="overflow-x-auto max-h-[260px]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Thứ · Buổi · Ca</th>
                        <th className="py-2 px-3">Môn học / Nhóm nhỏ</th>
                        <th className="py-2 px-3">Giáo viên được ghép</th>
                        <th className="py-2 px-3">Phòng &amp; Cơ sở</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.proposedSlots.map((sl) => (
                        <tr key={sl.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                            {dayLabel(sl.day)} · {shiftLabel(sl.period, sl.shift)}
                          </td>
                          <td className="py-2 px-3">
                            <span className="font-bold text-blue-950">{sl.subject}</span>
                            {sl.groupLabel && (
                              <span className="ml-1.5 text-emerald-700 font-semibold">· {sl.groupLabel}</span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-800">{sl.teacherName}</td>
                          <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                            {sl.room} {sl.campus ? `(${sl.campus})` : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {preview.unplaced.length > 0 && (
                <div className="p-3 bg-amber-50 border-t border-amber-200 text-xs text-amber-900 space-y-1">
                  <div className="font-bold">Các ca chưa đủ GV rảnh hoặc phòng trống:</div>
                  {preview.unplaced.map((u, i) => (
                    <div key={i}>
                      • <strong>{u.subject}</strong>: {u.reason}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            Mọi ca xếp tự động đều qua kiểm duyệt 6 lớp chống trùng (gồm loại trừ 2 chiều TKB Chính ↔ TKB Phụ) trước khi lưu.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={committing || !preview || preview.proposedSlots.length === 0}
              onClick={() => void handleCommitSchedule()}
              className="min-h-[40px] px-5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {committing
                ? 'Đang ghi TKB...'
                : `2. Chốt & Ghi ${preview?.proposedSlots.length || 0} ca vào TKB chính thức`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
