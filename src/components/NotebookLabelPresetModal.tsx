import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { DEFAULT_SUBJECT_CATALOG } from '../lib/subjectCatalog';
import type {
  NotebookEducationLevel,
  NotebookFieldLabel,
  NotebookLabelItemSpec,
  NotebookLabelPreset,
  NotebookPresetCategory,
} from '../../worker/lib/notebookLabelCore';

export interface NotebookLabelPresetModalProps {
  open: boolean;
  presets: NotebookLabelPreset[];
  initialPresetId?: string;
  onClose: () => void;
  onPresetsUpdated: (nextPresets: NotebookLabelPreset[], selectId?: string) => void;
}

const LEVEL_TABS: { id: 'ALL_FILTER' | NotebookEducationLevel; label: string }[] = [
  { id: 'ALL_FILTER', label: 'Tất cả' },
  { id: 'CAP_1', label: 'Cấp 1' },
  { id: 'CAP_2', label: 'Cấp 2' },
  { id: 'CAP_3', label: 'Cấp 3' },
  { id: 'ALL', label: 'Dùng chung' },
];

const PREFIX_OPTIONS = ['', 'Bài học', 'Bài tập', 'Bài soạn', 'Chuyên đề', 'Học thêm', 'Tập', 'Sách', 'Đề cương', 'Tuyển sinh 10', 'Sổ'];
const FIELD_LABEL_OPTIONS: NotebookFieldLabel[] = ['Tập', 'Môn', 'Sách', 'Tài liệu'];

export const NotebookLabelPresetModal: React.FC<NotebookLabelPresetModalProps> = ({
  open,
  presets,
  initialPresetId,
  onClose,
  onPresetsUpdated,
}) => {
  const [levelFilter, setLevelFilter] = useState<'ALL_FILTER' | NotebookEducationLevel>('ALL_FILTER');
  const [editingId, setEditingId] = useState<string>('');
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<NotebookPresetCategory>('SCHOOL_SET');
  const [educationLevel, setEducationLevel] = useState<NotebookEducationLevel>('CAP_2');
  const [grades, setGrades] = useState<number[]>([6, 7, 8, 9]);
  const [description, setDescription] = useState('');
  const [items, setItems] = useState<NotebookLabelItemSpec[]>([]);

  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function loadPresetIntoForm(p: NotebookLabelPreset) {
    setIsCreatingNew(false);
    setEditingId(p.id);
    setName(p.name);
    setCategory(p.category);
    setEducationLevel(p.educationLevel);
    setGrades(p.grades);
    setDescription(p.description);
    setItems(p.items.map((it) => ({ ...it })));
    setConfirmDeleteId(null);
    setMsg(null);
  }

  useEffect(() => {
    if (!open) return;
    const found = presets.find((p) => p.id === initialPresetId) || presets[0];
    if (found) loadPresetIntoForm(found);
  }, [open, initialPresetId, presets]);

  if (!open) return null;

  const visiblePresets =
    levelFilter === 'ALL_FILTER' ? presets : presets.filter((p) => p.educationLevel === levelFilter);
  const activePreset = presets.find((p) => p.id === editingId) || null;

  function startCreateNew() {
    setIsCreatingNew(true);
    setEditingId('');
    setName('Bộ nhãn mới');
    setCategory('SCHOOL_SET');
    setEducationLevel('CAP_2');
    setGrades([6, 7, 8, 9]);
    setDescription('');
    setItems([
      { id: `it_${Date.now()}`, prefix: 'Bài học', subject: 'TOÁN', suffix: '', fieldLabel: 'Tập', copies: 1, accentHex: '#1d4ed8' },
    ]);
    setMsg(null);
  }

  function startDuplicate(p: NotebookLabelPreset) {
    setIsCreatingNew(true);
    setEditingId('');
    setName(`${p.name} (Bản sao)`);
    setCategory(p.category);
    setEducationLevel(p.educationLevel);
    setGrades([...p.grades]);
    setDescription(p.description);
    setItems(p.items.map((it, i) => ({ ...it, id: `dup_${Date.now()}_${i}` })));
    setMsg({ ok: true, text: 'Đã nhân bản bộ nhãn. Chỉnh sửa rồi bấm Lưu bộ mới.' });
  }

  function toggleGrade(g: number) {
    setGrades((prev) =>
      prev.includes(g) ? (prev.length > 1 ? prev.filter((x) => x !== g) : prev) : [...prev, g].sort((a, b) => a - b),
    );
  }

  function updateItem(idx: number, patch: Partial<NotebookLabelItemSpec>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function moveItem(idx: number, dir: -1 | 1) {
    const next = idx + dir;
    if (next < 0 || next >= items.length) return;
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(next, 0, moved);
      return copy;
    });
  }

  function addRow() {
    setItems((prev) => [
      ...prev,
      { id: `row_${Date.now()}_${prev.length}`, prefix: 'Bài học', subject: '', suffix: '', fieldLabel: 'Tập', copies: 1, accentHex: '#1d4ed8' },
    ]);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || items.length === 0) {
      setMsg({ ok: false, text: 'Cần nhập tên bộ nhãn và ít nhất 1 dòng tập/môn.' });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const payload = { name: name.trim(), category, educationLevel, grades, description: description.trim(), items };
      if (isCreatingNew || !editingId) {
        const res = await apiRequest<{ ok: boolean; preset: NotebookLabelPreset; presets: NotebookLabelPreset[] }>(
          '/api/v1/notebook-labels/presets',
          { method: 'POST', body: JSON.stringify(payload) },
        );
        onPresetsUpdated(res.presets, res.preset.id);
        loadPresetIntoForm(res.preset);
        setMsg({ ok: true, text: `Đã tạo bộ nhãn "${res.preset.name}".` });
      } else {
        const res = await apiRequest<{ ok: boolean; preset: NotebookLabelPreset; presets: NotebookLabelPreset[] }>(
          `/api/v1/notebook-labels/presets/${encodeURIComponent(editingId)}`,
          { method: 'PATCH', body: JSON.stringify(payload) },
        );
        onPresetsUpdated(res.presets, res.preset.id);
        loadPresetIntoForm(res.preset);
        setMsg({ ok: true, text: 'Đã lưu cập nhật bộ nhãn vào CSDL.' });
      }
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Không thể lưu bộ nhãn.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setSaving(true);
    try {
      const res = await apiRequest<{ ok: boolean; presets: NotebookLabelPreset[] }>(
        `/api/v1/notebook-labels/presets/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      onPresetsUpdated(res.presets, res.presets[0]?.id);
      if (res.presets[0]) loadPresetIntoForm(res.presets[0]);
      setMsg({ ok: true, text: 'Đã xóa bộ nhãn tự tạo.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Không thể xóa bộ nhãn.' });
    } finally {
      setSaving(false);
      setConfirmDeleteId(null);
    }
  }

  async function handleResetSystem() {
    setSaving(true);
    try {
      const res = await apiRequest<{ ok: boolean; presets: NotebookLabelPreset[] }>(
        '/api/v1/notebook-labels/presets/reset-system',
        { method: 'POST' },
      );
      onPresetsUpdated(res.presets, res.presets[0]?.id);
      if (res.presets[0]) loadPresetIntoForm(res.presets[0]);
      setMsg({ ok: true, text: 'Đã khôi phục toàn bộ 7 bộ nhãn mặc định chuẩn GDPT 2018.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Khôi phục thất bại.' });
    } finally {
      setSaving(false);
      setConfirmReset(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Quản lý Bộ Môn Tham Chiếu Nhãn Tập"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-6 py-3.5 bg-slate-950 text-white flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold">Quản lý Bộ Môn &amp; Loại Tập/Sách Tham Chiếu</h3>
            <p className="text-[11px] text-slate-300">Tùy biến danh mục môn theo khối lớp · Lưu trực tiếp trên Cloudflare D1</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng quản lý bộ môn"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50 p-3.5 flex flex-col gap-3 overflow-y-auto max-h-60 lg:max-h-none">
            <div className="flex flex-wrap gap-1.5">
              {LEVEL_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLevelFilter(t.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    levelFilter === t.id ? 'bg-blue-900 text-white' : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={startCreateNew}
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tạo bộ mới</span>
              </button>
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[40px] px-3 rounded-xl bg-white hover:bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  title="Khôi phục 7 bộ nhãn mặc định"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Khôi phục</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleResetSystem()}
                  className="min-h-[40px] px-2.5 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  Xác nhận?
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {visiblePresets.map((p) => (
                <div
                  key={p.id}
                  className={`rounded-xl p-2.5 border transition-colors ${
                    !isCreatingNew && editingId === p.id
                      ? 'bg-blue-50 border-blue-800'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => loadPresetIntoForm(p)}
                    className="w-full text-left cursor-pointer"
                  >
                    <p className="text-xs font-extrabold text-slate-900 line-clamp-2">{p.name}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Khối {p.grades.join(', ')} · {p.items.reduce((acc, it) => acc + it.copies, 0)} nhãn/em
                      {p.isSystem ? ' · Mặc định' : ' · Tự tạo'}
                    </p>
                  </button>
                  <div className="flex items-center gap-1.5 mt-2">
                    <button
                      type="button"
                      onClick={() => startDuplicate(p)}
                      className="px-2 py-1 rounded-md bg-slate-100 hover:bg-blue-100 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Nhân bản</span>
                    </button>
                    {!p.isSystem && (
                      confirmDeleteId === p.id ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDelete(p.id)}
                          className="px-2 py-1 rounded-md bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Xác nhận xóa
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(p.id)}
                          className="px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-[11px] font-bold text-rose-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Xóa</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleSave} className="lg:col-span-8 p-4 sm:p-5 overflow-y-auto space-y-4">
            {msg && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs font-bold ${
                  msg.ok ? 'bg-emerald-50 border border-emerald-200 text-emerald-900' : 'bg-rose-50 border border-rose-200 text-rose-800'
                }`}
              >
                {msg.text}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Tên bộ nhãn tham chiếu</label>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[42px] px-3 text-xs font-bold border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Phân loại</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as NotebookPresetCategory)}
                  className="w-full min-h-[42px] px-3 text-xs font-semibold border border-slate-300 rounded-xl bg-white"
                >
                  <option value="SCHOOL_SET">Bộ tập chính khóa</option>
                  <option value="CENTER_EXTRA">Tập học thêm / Chuyên đề</option>
                  <option value="BOOK_BLANK">Nhãn dán Sách giáo khoa</option>
                  <option value="EXAM_OUTLINE">Đề cương / Luyện thi</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Cấp học</label>
                <select
                  value={educationLevel}
                  onChange={(e) => setEducationLevel(e.target.value as NotebookEducationLevel)}
                  className="w-full min-h-[42px] px-3 text-xs font-semibold border border-slate-300 rounded-xl bg-white"
                >
                  <option value="CAP_1">Cấp 1 (Tiểu học)</option>
                  <option value="CAP_2">Cấp 2 (THCS)</option>
                  <option value="CAP_3">Cấp 3 (THPT)</option>
                  <option value="ALL">Dùng chung mọi cấp</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1.5">Khối lớp gợi ý tự động</label>
              <div className="flex flex-wrap gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => toggleGrade(g)}
                    className={`min-h-[34px] min-w-[38px] px-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      grades.includes(g)
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    K{g}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-slate-900">
                  Danh sách dòng tập/sách ({items.length} mục · {items.reduce((a, b) => a + b.copies, 0)} nhãn/em)
                </p>
                <button
                  type="button"
                  onClick={addRow}
                  className="min-h-[36px] px-3 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm dòng</span>
                </button>
              </div>

              <datalist id="nhantri-subject-suggestions">
                {DEFAULT_SUBJECT_CATALOG.map((s) => (
                  <option key={s} value={s.toUpperCase()} />
                ))}
              </datalist>

              <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
                {items.map((it, idx) => (
                  <div
                    key={it.id}
                    className="grid grid-cols-12 gap-1.5 items-center bg-slate-50 border border-slate-200 rounded-xl p-2"
                  >
                    <select
                      value={it.fieldLabel}
                      onChange={(e) => updateItem(idx, { fieldLabel: e.target.value as NotebookFieldLabel })}
                      aria-label="Nhãn dòng"
                      className="col-span-2 min-h-[36px] px-1.5 text-[11px] font-bold border border-slate-300 rounded-lg bg-white"
                    >
                      {FIELD_LABEL_OPTIONS.map((fl) => (
                        <option key={fl} value={fl}>{fl}</option>
                      ))}
                    </select>
                    <select
                      value={PREFIX_OPTIONS.includes(it.prefix) ? it.prefix : ''}
                      onChange={(e) => updateItem(idx, { prefix: e.target.value })}
                      aria-label="Tiền tố loại tập"
                      className="col-span-2 min-h-[36px] px-1.5 text-[11px] border border-slate-300 rounded-lg bg-white"
                    >
                      {PREFIX_OPTIONS.map((pf) => (
                        <option key={pf || 'none'} value={pf}>{pf || '(Trống)'}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      list="nhantri-subject-suggestions"
                      value={it.subject}
                      onChange={(e) => updateItem(idx, { subject: e.target.value })}
                      placeholder="Tên môn (để trống = viết tay)"
                      className="col-span-3 min-h-[36px] px-2 text-xs font-bold border border-slate-300 rounded-lg bg-white"
                    />
                    <input
                      type="text"
                      value={it.suffix}
                      onChange={(e) => updateItem(idx, { suffix: e.target.value })}
                      placeholder="(1)"
                      className="col-span-1 min-h-[36px] px-1.5 text-xs text-center border border-slate-300 rounded-lg bg-white"
                    />
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={it.copies}
                      onChange={(e) => updateItem(idx, { copies: Math.max(1, Math.min(40, Number(e.target.value) || 1)) })}
                      aria-label="Số bản sao"
                      className="col-span-1 min-h-[36px] px-1 text-xs font-bold text-center border border-slate-300 rounded-lg bg-white"
                    />
                    <input
                      type="color"
                      value={it.accentHex || '#1d4ed8'}
                      onChange={(e) => updateItem(idx, { accentHex: e.target.value })}
                      aria-label="Màu nhấn"
                      className="col-span-1 h-9 w-full rounded-lg border border-slate-300 cursor-pointer"
                    />
                    <div className="col-span-2 flex items-center justify-end gap-0.5">
                      <button
                        type="button"
                        onClick={() => moveItem(idx, -1)}
                        disabled={idx === 0}
                        className="p-1.5 rounded bg-white border border-slate-200 disabled:opacity-30 cursor-pointer"
                        aria-label="Lên"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, 1)}
                        disabled={idx === items.length - 1}
                        className="p-1.5 rounded bg-white border border-slate-200 disabled:opacity-30 cursor-pointer"
                        aria-label="Xuống"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 rounded bg-rose-50 text-rose-700 border border-rose-200 cursor-pointer"
                        aria-label="Xóa dòng"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
              <p className="text-[11px] text-slate-500">
                {activePreset?.isSystem && !isCreatingNew
                  ? 'Đang chỉnh sửa bộ chuẩn mặc định (có thể Khôi phục bất kỳ lúc nào).'
                  : isCreatingNew
                    ? 'Đang tạo bộ nhãn mới.'
                    : 'Đang sửa bộ nhãn tự tạo.'}
              </p>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Đang lưu...' : isCreatingNew ? 'Lưu bộ mới' : 'Lưu thay đổi'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
