import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Edit3,
  FolderCog,
  Loader2,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import type { CenterClassConfig, Student, Teacher, TimetableSlot } from '../types';
import { apiRequest } from '../lib/api';
import { inferGradeFromClassName, mergeCenterClassCatalog } from '../lib/schoolTimetableUtils';
import { ResponsiveSheet } from './ResponsiveUiKit';

interface CenterClassSelectProps {
  value: string;
  onChange: (nextName: string, selectedConfig?: CenterClassConfig) => void;
  centerClasses?: CenterClassConfig[];
  students?: Pick<Student, 'centerClass' | 'grade' | 'room' | 'homeroomTeacher' | 'homeroomTeacherId'>[];
  timetable?: Pick<TimetableSlot, 'centerClass' | 'room' | 'campus'>[];
  gradeFilter?: number | null;
  includeInactive?: boolean;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  onOpenManager?: () => void;
}

export const CenterClassSelect: React.FC<CenterClassSelectProps> = ({
  value,
  onChange,
  centerClasses,
  students = [],
  timetable = [],
  gradeFilter = null,
  includeInactive = false,
  placeholder = '-- Chọn lớp tại trung tâm --',
  required = false,
  disabled = false,
  className = '',
  onOpenManager,
}) => {
  const catalog = useMemo(() => {
    const merged = mergeCenterClassCatalog(centerClasses, students, timetable);
    return merged.filter((c) => {
      if (!includeInactive && c.active === false && c.name !== value) return false;
      return true;
    });
  }, [centerClasses, students, timetable, includeInactive, value]);

  const grouped = useMemo(() => {
    const map = new Map<number, CenterClassConfig[]>();
    for (const item of catalog) {
      if (gradeFilter && item.grade !== gradeFilter && item.name !== value) continue;
      const list = map.get(item.grade) || [];
      list.push(item);
      map.set(item.grade, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [catalog, gradeFilter, value]);

  const hasCurrentInOptions = useMemo(
    () => Boolean(value && catalog.some((c) => c.name === value)),
    [value, catalog],
  );

  return (
    <div className="flex items-center gap-2">
      <select
        value={value}
        required={required}
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.value;
          const found = catalog.find((c) => c.name === next);
          onChange(next, found);
        }}
        className={`w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 focus:border-[#1E3A8A] disabled:bg-slate-100 ${className}`}
      >
        <option value="">{placeholder}</option>
        {value && !hasCurrentInOptions && (
          <option value={value}>{value} (Lớp hiện tại)</option>
        )}
        {grouped.map(([grade, list]) => (
          <optgroup key={grade} label={`Khối ${grade}`}>
            {list.map((cls) => (
              <option key={cls.id} value={cls.name}>
                {cls.name}
                {cls.defaultRoom ? ` · ${cls.defaultRoom}` : ''}
                {cls.campus ? ` (${cls.campus})` : ''}
                {cls.active === false ? ' [Tạm ẩn]' : ''}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {onOpenManager && (
        <button
          type="button"
          onClick={onOpenManager}
          title="Quản lý danh mục Lớp tại trung tâm"
          className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#1E3A8A] hover:bg-blue-50 inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
        >
          <FolderCog className="w-4 h-4" />
          <span className="hidden sm:inline">Cấu hình lớp</span>
        </button>
      )}
    </div>
  );
};

interface CenterClassManagerModalProps {
  open: boolean;
  onClose: () => void;
  centerClasses?: CenterClassConfig[];
  students: Student[];
  teachers: Teacher[];
  timetable: TimetableSlot[];
  rooms?: string[];
  campuses?: { code: string; name?: string }[];
  onRefreshWorkspace: () => Promise<void>;
  onNotify?: (msg: string) => void;
}

interface DraftClassForm {
  id?: string;
  name: string;
  grade: number;
  campus: string;
  defaultRoom: string;
  homeroomTeacherId: string;
  capacity: number;
  active: boolean;
  note: string;
}

const EMPTY_FORM: DraftClassForm = {
  name: '',
  grade: 6,
  campus: 'CS1',
  defaultRoom: 'Phòng 1',
  homeroomTeacherId: '',
  capacity: 20,
  active: true,
  note: '',
};

export const CenterClassManagerModal: React.FC<CenterClassManagerModalProps> = ({
  open,
  onClose,
  centerClasses,
  students,
  teachers,
  timetable,
  rooms = ['Phòng 1', 'Phòng 2', 'Phòng 3', 'Phòng 4', 'Phòng 5', 'Phòng 6'],
  campuses = [],
  onRefreshWorkspace,
  onNotify,
}) => {
  const [form, setForm] = useState<DraftClassForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');

  const catalog = useMemo(
    () => mergeCenterClassCatalog(centerClasses, students, timetable),
    [centerClasses, students, timetable],
  );

  const studentCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      const k = String(s.centerClass || '').trim().toLowerCase();
      if (!k) continue;
      map.set(k, (map.get(k) || 0) + 1);
    }
    return map;
  }, [students]);

  const filteredCatalog = useMemo(() => {
    if (gradeFilter === 'ALL') return catalog;
    const g = Number(gradeFilter);
    return catalog.filter((c) => c.grade === g);
  }, [catalog, gradeFilter]);

  const campusOptions = useMemo(() => {
    if (campuses.length > 0) return campuses.map((c) => ({ code: c.code, label: `${c.code} · ${c.name}` }));
    return [
      { code: 'CS1', label: 'CS1 · Lý Thường Kiệt' },
      { code: 'CS2', label: 'CS2 · Mỹ Bình' },
    ];
  }, [campuses]);

  const startEdit = (cls: CenterClassConfig) => {
    setErrorMsg(null);
    setForm({
      id: cls.id,
      name: cls.name,
      grade: cls.grade,
      campus: cls.campus || 'CS1',
      defaultRoom: cls.defaultRoom || rooms[0] || 'Phòng 1',
      homeroomTeacherId: cls.homeroomTeacherId || '',
      capacity: cls.capacity || 20,
      active: cls.active !== false,
      note: cls.note || '',
    });
  };

  const resetForm = () => {
    setErrorMsg(null);
    setForm({ ...EMPTY_FORM, defaultRoom: rooms[0] || 'Phòng 1' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      setErrorMsg('Tên lớp tại trung tâm cần tối thiểu 2 ký tự (VD: Lớp 8A1 - Chiều, Toán 10 Nâng cao).');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload = {
        name: form.name.trim(),
        grade: Number(form.grade) || inferGradeFromClassName(form.name),
        campus: form.campus,
        defaultRoom: form.defaultRoom,
        homeroomTeacherId: form.homeroomTeacherId || '',
        capacity: Number(form.capacity) || 20,
        active: form.active,
        note: form.note.trim(),
      };
      if (form.id) {
        const res = await apiRequest<{ cascadedStudents?: number; cascadedSlots?: number }>(
          `/api/v1/center-classes/${encodeURIComponent(form.id)}`,
          {
            method: 'PATCH',
            body: JSON.stringify(payload),
          },
        );
        const cascadeInfo =
          (res.cascadedStudents || 0) > 0 || (res.cascadedSlots || 0) > 0
            ? ` (đã tự động đồng bộ ${res.cascadedStudents || 0} HS & ${res.cascadedSlots || 0} ca TKB)`
            : '';
        onNotify?.(`Đã cập nhật lớp trung tâm "${payload.name}"${cascadeInfo}.`);
      } else {
        await apiRequest('/api/v1/center-classes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify?.(`Đã tạo lớp tại trung tâm "${payload.name}" và đưa vào danh sách chọn.`);
      }
      resetForm();
      await onRefreshWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu cấu hình lớp tại trung tâm.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cls: CenterClassConfig) => {
    setDeletingId(cls.id);
    setErrorMsg(null);
    try {
      await apiRequest(`/api/v1/center-classes/${encodeURIComponent(cls.id)}`, {
        method: 'DELETE',
      });
      if (form.id === cls.id) resetForm();
      onNotify?.(`Đã xóa lớp trống "${cls.name}".`);
      await onRefreshWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa lớp này.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      maxWidthClass="sm:max-w-3xl"
      kicker="Danh mục Lớp tại Trung tâm · Dropdown đồng bộ toàn hệ thống"
      title="Quản lý & Cấu hình Lớp tại Trung tâm"
    >
      <div className="space-y-5">
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900">
              {form.id ? `Chỉnh sửa lớp "${form.name}"` : 'Tạo lớp học mới tại Trung tâm'}
            </h3>
            {form.id && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-blue-900 hover:underline cursor-pointer"
              >
                + Tạo lớp mới khác
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tên lớp tại trung tâm *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    name: nextName,
                    grade: prev.id ? prev.grade : inferGradeFromClassName(nextName),
                  }));
                }}
                placeholder="VD: 8A1, 9B - Luyện thi, 5A..."
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Khối lớp *</label>
              <select
                value={form.grade}
                onChange={(e) => setForm((p) => ({ ...p, grade: Number(e.target.value) }))}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {Array.from({ length: 12 }, (_, idx) => idx + 1).map((g) => (
                  <option key={g} value={g}>
                    Khối {g} ({g <= 5 ? 'Tiểu học' : g <= 9 ? 'THCS' : 'THPT'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cơ sở</label>
              <select
                value={form.campus}
                onChange={(e) => setForm((p) => ({ ...p, campus: e.target.value }))}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {campusOptions.map((cp) => (
                  <option key={cp.code} value={cp.code}>
                    {cp.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phòng học mặc định
              </label>
              <select
                value={form.defaultRoom}
                onChange={(e) => setForm((p) => ({ ...p, defaultRoom: e.target.value }))}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {Array.from(new Set([...rooms, form.defaultRoom].filter(Boolean))).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                GV phụ trách / Kiểm tra bài
              </label>
              <select
                value={form.homeroomTeacherId}
                onChange={(e) => setForm((p) => ({ ...p, homeroomTeacherId: e.target.value }))}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">-- Chưa phân công --</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.shortName} · {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sĩ số tối đa
              </label>
              <input
                type="number"
                min={2}
                max={60}
                value={form.capacity}
                onChange={(e) => setForm((p) => ({ ...p, capacity: Number(e.target.value) || 20 }))}
                className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono-num"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300"
              />
              <span>Hiển thị lớp này trong danh sách chọn khi thêm Học sinh mới</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-blue-900 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : form.id ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>{form.id ? 'Lưu & Đồng bộ tên lớp' : 'Thêm lớp trung tâm'}</span>
            </button>
          </div>

          {form.id && (
            <p className="text-[11px] text-slate-500">
              Khi đổi tên lớp, hệ thống tự động đồng bộ tên lớp mới trên toàn bộ hồ sơ Học sinh, Thời khóa biểu, Học phí và Bài tập liên quan.
            </p>
          )}
        </form>

        {errorMsg && (
          <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {errorMsg}
          </div>
        )}

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-900">
              Danh sách Lớp đang cấu hình ({filteredCatalog.length})
            </div>
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="min-h-[38px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
            >
              <option value="ALL">Tất cả Khối (1–12)</option>
              {Array.from(new Set(catalog.map((c) => c.grade)))
                .sort((a, b) => a - b)
                .map((g) => (
                  <option key={g} value={String(g)}>
                    Khối {g}
                  </option>
                ))}
            </select>
          </div>

          {filteredCatalog.length === 0 ? (
            <div className="p-6 text-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-500">
              Chưa có lớp trung tâm nào trong bộ lọc này. Hãy tạo lớp mới ở biểu mẫu phía trên.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white overflow-hidden">
              {filteredCatalog.map((cls) => {
                const count = studentCounts.get(cls.name.toLowerCase()) || 0;
                return (
                  <div
                    key={cls.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-950">{cls.name}</span>
                        <span className="text-xs font-semibold text-[#1E3A8A]">
                          Khối {cls.grade}
                        </span>
                        {cls.active === false && (
                          <span className="text-xs font-semibold text-slate-500">· Tạm ẩn</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          {cls.campus} · {cls.defaultRoom}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          {count}/{cls.capacity || 20} HS
                        </span>
                        {cls.homeroomTeacherName && (
                          <>
                            <span>·</span>
                            <span>GV: {cls.homeroomTeacherName}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(cls)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === cls.id || count > 0}
                        title={
                          count > 0
                            ? `Đang có ${count} học sinh, hãy chuyển lớp trước khi xóa`
                            : 'Xóa lớp trống'
                        }
                        onClick={() => void handleDelete(cls)}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 cursor-pointer"
                      >
                        {deletingId === cls.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">Xóa</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ResponsiveSheet>
  );
};
