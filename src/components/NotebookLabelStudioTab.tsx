import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Plus, Settings2, Sparkles } from 'lucide-react';
import type { Student } from '../types';
import { apiRequest } from '../lib/api';
import {
  buildDefaultNotebookLabelPresets,
  buildDefaultNotebookLabelSettings,
  type LabelBatchMode,
  type LabelCutMode,
  type LabelFontStyle,
  type LabelGridPreset,
  type LabelTemplateId,
  type NotebookFieldLabel,
  type NotebookLabelItemSpec,
  type NotebookLabelPreset,
  type NotebookLabelSettings,
} from '../../worker/lib/notebookLabelCore';
import {
  buildCalibrationTestPageHtml,
  buildNotebookLabelBatch,
  buildNotebookLabelDocumentHtml,
  LABEL_GRID_SPECS,
  type LabelFieldToggles,
  type LabelStudentOverride,
} from '../lib/notebookLabelEngine';
import { BrandedPrintModal } from './BrandedPrintModal';
import { NotebookLabelPresetModal } from './NotebookLabelPresetModal';
import { NotebookLabelPreviewColumn } from './NotebookLabelPreviewColumn';
import { NotebookLabelStudentPicker } from './NotebookLabelStudentPicker';
import { NotebookLabelStylePanel } from './NotebookLabelStylePanel';

export interface NotebookLabelStudioTabProps {
  students: Student[];
  canManagePresets: boolean;
  preselectedStudentIds?: string[];
  onRefreshWorkspace?: () => Promise<void>;
}

interface EditableItemState extends NotebookLabelItemSpec {
  enabled: boolean;
}

function suggestPresetForGrade(presets: NotebookLabelPreset[], grade?: number): NotebookLabelPreset | undefined {
  if (!presets.length) return undefined;
  if (grade === 6) {
    const k6 = presets.find((p) => p.id === 'sys-thcs-school-k6' || (p.grades.length === 1 && p.grades[0] === 6));
    if (k6) return k6;
  }
  if (grade) {
    const exact = presets.find((p) => p.category === 'SCHOOL_SET' && p.grades.includes(grade));
    if (exact) return exact;
  }
  return presets[0];
}

export const NotebookLabelStudioTab: React.FC<NotebookLabelStudioTabProps> = ({
  students,
  canManagePresets,
  preselectedStudentIds = [],
  onRefreshWorkspace,
}) => {
  const [presets, setPresets] = useState<NotebookLabelPreset[]>(() => buildDefaultNotebookLabelPresets());
  const [settings, setSettings] = useState<NotebookLabelSettings>(() => buildDefaultNotebookLabelSettings());
  const [selectedPresetId, setSelectedPresetId] = useState<string>('sys-thcs-school-full');
  const [activeItems, setActiveItems] = useState<EditableItemState[]>([]);

  const [mode, setMode] = useState<LabelBatchMode>(() =>
    preselectedStudentIds.length > 1 ? 'CLASS_BATCH_FULL_SET' : 'SINGLE_STUDENT_FULL_SET',
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    preselectedStudentIds.length > 0 ? preselectedStudentIds : students[0] ? [students[0].id] : [],
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [centerClassFilter, setCenterClassFilter] = useState('ALL');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [gradeFilter, setGradeFilter] = useState('ALL');

  const [templateId, setTemplateId] = useState<LabelTemplateId>('CLASSIC_DOTS');
  const [gridPreset, setGridPreset] = useState<LabelGridPreset>('GRID_2X7');
  const [cutMode, setCutMode] = useState<LabelCutMode>('DASHED_BOX');
  const [fontStyle, setFontStyle] = useState<LabelFontStyle>(settings.defaultFontStyle);
  const [offsetXMm, setOffsetXMm] = useState<number>(settings.offsetXMm);
  const [offsetYMm, setOffsetYMm] = useState<number>(settings.offsetYMm);
  const [schoolYear, setSchoolYear] = useState<string>(settings.schoolYear);
  const [customBrandLine, setCustomBrandLine] = useState<string>(settings.customBrandLine);
  const [toggles, setToggles] = useState<LabelFieldToggles>({
    showSchool: true,
    showSchoolClass: true,
    showCenterClass: false,
    showSchoolYear: true,
    showCenterBrand: false,
    showStudentCode: false,
    showQrBadge: settings.showQrBadge,
    autoFillLastPage: true,
    pageBreakPerStudent: false,
  });

  const [blankCopies, setBlankCopies] = useState(14);
  const [blankFieldLabel, setBlankFieldLabel] = useState<NotebookFieldLabel>('Sách');
  const [blankCustomTitle, setBlankCustomTitle] = useState('');
  const [sharedDocTitle, setSharedDocTitle] = useState('ĐỀ CƯƠNG ÔN TẬP HK2');
  const [sharedCopies, setSharedCopies] = useState(2);
  const [quickPrefix, setQuickPrefix] = useState('Bài tập');
  const [quickSubject, setQuickSubject] = useState('');

  const [studentOverrides, setStudentOverrides] = useState<Record<string, LabelStudentOverride>>({});
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [showPresetModal, setShowPresetModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showCalibrationModal, setShowCalibrationModal] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const showToast = useCallback((ok: boolean, text: string) => {
    setToast({ ok, text });
    window.setTimeout(() => setToast(null), 4500);
  }, []);

  const syncPresetItems = useCallback((preset: NotebookLabelPreset | undefined) => {
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setActiveItems(preset.items.map((it) => ({ ...it, enabled: true })));
  }, []);

  useEffect(() => {
    let active = true;
    void apiRequest<{ ok: boolean; presets: NotebookLabelPreset[]; settings: NotebookLabelSettings }>(
      '/api/v1/notebook-labels/presets',
    )
      .then((res) => {
        if (!active) return;
        const list = res.presets?.length ? res.presets : buildDefaultNotebookLabelPresets();
        setPresets(list);
        if (res.settings) {
          setSettings(res.settings);
          setTemplateId(res.settings.defaultTemplateId);
          setGridPreset(res.settings.defaultGridPreset);
          setCutMode(res.settings.defaultCutMode);
          setFontStyle(res.settings.defaultFontStyle || 'STANDARD_SANS');
          setOffsetXMm(res.settings.offsetXMm ?? 0);
          setOffsetYMm(res.settings.offsetYMm ?? 0);
          setSchoolYear(res.settings.schoolYear);
          setCustomBrandLine(res.settings.customBrandLine);
          setToggles((prev) => ({
            ...prev,
            showCenterBrand: res.settings.showCenterBrand,
            showStudentCode: res.settings.showStudentCode,
            showQrBadge: Boolean(res.settings.showQrBadge),
            autoFillLastPage: res.settings.autoFillLastPage,
          }));
        }
        const firstSt = students.find((s) => preselectedStudentIds.includes(s.id)) || students[0];
        syncPresetItems(suggestPresetForGrade(list, firstSt?.grade));
      })
      .catch(() => {
        if (!active) return;
        syncPresetItems(suggestPresetForGrade(buildDefaultNotebookLabelPresets(), students[0]?.grade));
      });
    return () => {
      active = false;
    };
  }, [preselectedStudentIds, students, syncPresetItems]);

  useEffect(() => {
    if (preselectedStudentIds.length > 0) {
      setSelectedIds(preselectedStudentIds);
      setMode(preselectedStudentIds.length > 1 ? 'CLASS_BATCH_FULL_SET' : 'SINGLE_STUDENT_FULL_SET');
      const firstSt = students.find((s) => s.id === preselectedStudentIds[0]);
      if (firstSt && presets.length > 0) syncPresetItems(suggestPresetForGrade(presets, firstSt.grade));
    }
  }, [preselectedStudentIds, presets, students, syncPresetItems]);

  const uniqueCenterClasses = useMemo(
    () => Array.from(new Set(students.map((s) => s.centerClass).filter(Boolean))).sort(),
    [students],
  );
  const uniqueSchools = useMemo(
    () => Array.from(new Set(students.map((s) => s.school).filter(Boolean))).sort(),
    [students],
  );
  const uniqueGrades = useMemo(
    () => Array.from(new Set(students.map((s) => s.grade).filter((g) => g >= 1))).sort((a, b) => a - b),
    [students],
  );

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter((st) => {
      if (centerClassFilter !== 'ALL' && st.centerClass !== centerClassFilter) return false;
      if (schoolFilter !== 'ALL' && st.school !== schoolFilter) return false;
      if (gradeFilter !== 'ALL' && String(st.grade) !== gradeFilter) return false;
      if (!q) return true;
      return (
        st.fullName.toLowerCase().includes(q) ||
        st.code.toLowerCase().includes(q) ||
        (st.schoolClass || '').toLowerCase().includes(q) ||
        (st.school || '').toLowerCase().includes(q)
      );
    });
  }, [students, centerClassFilter, schoolFilter, gradeFilter, searchTerm]);

  const selectedStudents = useMemo(
    () => students.filter((s) => selectedIds.includes(s.id)),
    [students, selectedIds],
  );

  const missingDataStudents = useMemo(
    () =>
      selectedStudents.filter((st) => {
        const ov = studentOverrides[st.id];
        const effSchool = (ov?.school !== undefined ? ov.school : st.school || '').trim();
        const effClass = (ov?.schoolClass !== undefined ? ov.schoolClass : st.schoolClass || '').trim();
        return !effSchool || !effClass;
      }),
    [selectedStudents, studentOverrides],
  );

  const buildInput = useMemo(
    () => ({
      mode,
      students: selectedStudents,
      studentOverrides,
      items: activeItems.filter((it) => it.enabled),
      templateId,
      gridPreset,
      cutMode,
      fontStyle,
      offsetXMm,
      offsetYMm,
      schoolYear,
      customBrandLine,
      toggles,
      blankCopiesPerStudent: blankCopies,
      blankFieldLabel,
      blankCustomTitle,
      sharedDocumentTitle: sharedDocTitle,
      sharedCopiesPerStudent: sharedCopies,
    }),
    [
      mode,
      selectedStudents,
      studentOverrides,
      activeItems,
      templateId,
      gridPreset,
      cutMode,
      fontStyle,
      offsetXMm,
      offsetYMm,
      schoolYear,
      customBrandLine,
      toggles,
      blankCopies,
      blankFieldLabel,
      blankCustomTitle,
      sharedDocTitle,
      sharedCopies,
    ],
  );

  const batchResult = useMemo(() => buildNotebookLabelBatch(buildInput), [buildInput]);

  useEffect(() => {
    setPageIndex((prev) => (batchResult.totalPages === 0 ? 0 : Math.min(prev, batchResult.totalPages - 1)));
  }, [batchResult.totalPages]);

  const singlePageHtml = useMemo(
    () => buildNotebookLabelDocumentHtml(batchResult.pages, buildInput, pageIndex),
    [batchResult.pages, buildInput, pageIndex],
  );
  const calibrationHtml = useMemo(
    () => (showCalibrationModal ? buildCalibrationTestPageHtml(gridPreset, offsetXMm, offsetYMm) : ''),
    [showCalibrationModal, gridPreset, offsetXMm, offsetYMm],
  );

  function toggleStudentPick(id: string) {
    if (mode === 'SINGLE_STUDENT_FULL_SET') {
      setSelectedIds([id]);
      const st = students.find((s) => s.id === id);
      if (st) syncPresetItems(suggestPresetForGrade(presets, st.grade));
      return;
    }
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handleAddQuickItem() {
    if (!quickSubject.trim()) return;
    setActiveItems((prev) => [
      ...prev,
      {
        id: `custom_${Date.now()}`,
        prefix: quickPrefix.trim(),
        subject: quickSubject.trim().toUpperCase(),
        suffix: '',
        fieldLabel: 'Tập',
        copies: 1,
        accentHex: '#1e3a8a',
        enabled: true,
      },
    ]);
    setQuickSubject('');
  }

  async function handlePersistStudentFix(st: Student) {
    const ov = studentOverrides[st.id];
    const nextSchool = (ov?.school !== undefined ? ov.school : st.school || '').trim();
    const nextSchoolClass = (ov?.schoolClass !== undefined ? ov.schoolClass : st.schoolClass || '').trim();
    if (!nextSchool && !nextSchoolClass) return;
    setSavingStudentId(st.id);
    try {
      await apiRequest(`/api/v1/students/${encodeURIComponent(st.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ school: nextSchool, schoolClass: nextSchoolClass }),
      });
      showToast(true, `Đã lưu Trường/Lớp cho ${st.fullName} vào hồ sơ CSDL.`);
      if (onRefreshWorkspace) await onRefreshWorkspace();
    } catch (err) {
      showToast(false, err instanceof Error ? err.message : 'Không thể lưu hồ sơ học sinh.');
    } finally {
      setSavingStudentId(null);
    }
  }

  async function handleSaveDefaultSettings() {
    setSavingSettings(true);
    try {
      const res = await apiRequest<{ ok: boolean; settings: NotebookLabelSettings }>(
        '/api/v1/notebook-labels/settings',
        {
          method: 'PUT',
          body: JSON.stringify({
            schoolYear,
            defaultTemplateId: templateId,
            defaultGridPreset: gridPreset,
            defaultCutMode: cutMode,
            defaultFontStyle: fontStyle,
            showCenterBrand: toggles.showCenterBrand,
            showStudentCode: toggles.showStudentCode,
            showQrBadge: toggles.showQrBadge,
            offsetXMm,
            offsetYMm,
            autoFillLastPage: toggles.autoFillLastPage,
            customBrandLine,
          }),
        },
      );
      setSettings(res.settings);
      showToast(true, 'Đã lưu cấu hình nhãn A4 mặc định vào CSDL.');
    } catch (err) {
      showToast(false, err instanceof Error ? err.message : 'Không thể lưu cấu hình mặc định.');
    } finally {
      setSavingSettings(false);
    }
  }

  function triggerBlobDownload(content: string, mime: string, ext: string, withBom = false) {
    const blob = new Blob(withBom ? ['\uFEFF', content] : [content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const base =
      selectedStudents.length === 1
        ? `NhanTapA4_${selectedStudents[0].code || 'HS'}`
        : `NhanTapA4_${selectedStudents.length}HS_${schoolYear.replace(/\s+/g, '')}`;
    link.download = `${base}.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-4">
      <div className="bg-slate-950 text-white rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Smart Notebook &amp; Book Label Studio · Chuẩn A4 210×297mm · Zero-LLM</span>
          </p>
          <h2 className="text-base sm:text-lg font-extrabold">
            Tạo &amp; In Nhãn Tập, Nhãn Sách, Đề Cương A4 Hàng Loạt Từ CSDL Học Sinh
          </h2>
        </div>
        {canManagePresets && (
          <button
            type="button"
            onClick={() => setShowPresetModal(true)}
            className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Settings2 className="w-4 h-4 text-amber-300" />
            <span>Quản lý / Sửa bộ môn ({presets.length})</span>
          </button>
        )}
      </div>

      {toast && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold flex items-center gap-2 ${
            toast.ok ? 'bg-emerald-50 border border-emerald-200 text-emerald-900' : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-5">
          <NotebookLabelStudentPicker
            mode={mode}
            selectedIds={selectedIds}
            filteredStudents={filteredStudents}
            selectedStudentsCount={selectedStudents.length}
            missingDataStudents={missingDataStudents}
            studentOverrides={studentOverrides}
            savingStudentId={savingStudentId}
            searchTerm={searchTerm}
            centerClassFilter={centerClassFilter}
            schoolFilter={schoolFilter}
            gradeFilter={gradeFilter}
            uniqueCenterClasses={uniqueCenterClasses}
            uniqueSchools={uniqueSchools}
            uniqueGrades={uniqueGrades}
            onChangeMode={(next) => {
              setMode(next);
              if (next === 'SINGLE_STUDENT_FULL_SET' && selectedIds.length > 1) setSelectedIds([selectedIds[0]]);
            }}
            onChangeSearch={setSearchTerm}
            onChangeCenterClass={setCenterClassFilter}
            onChangeSchool={setSchoolFilter}
            onChangeGrade={setGradeFilter}
            onTogglePickFiltered={() => {
              const fIds = filteredStudents.map((s) => s.id);
              const allPicked = fIds.length > 0 && fIds.every((id) => selectedIds.includes(id));
              setSelectedIds(
                allPicked
                  ? selectedIds.filter((id) => !fIds.includes(id))
                  : Array.from(new Set([...selectedIds, ...fIds])),
              );
            }}
            onToggleStudent={toggleStudentPick}
            onChangeOverride={(id, patch) =>
              setStudentOverrides((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))
            }
            onPersistStudentFix={(st) => void handlePersistStudentFix(st)}
          />

          <div className="space-y-2.5 pt-3 border-t border-slate-100">
            <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
              Bước 2 · Nội dung nhãn ({mode === 'BATCH_BLANK_BOOK_LABELS' ? 'Nhãn sách trống' : mode === 'SHARED_EXAM_OUTLINE_BATCH' ? 'Đề cương chung' : 'Bộ môn tham chiếu'})
            </p>
            {mode === 'BATCH_BLANK_BOOK_LABELS' ? (
              <div className="grid sm:grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Số nhãn / HS</label>
                  <select value={blankCopies} onChange={(e) => setBlankCopies(Number(e.target.value))} className="w-full min-h-[40px] px-2.5 text-xs font-bold border border-slate-300 rounded-xl bg-white">
                    {[7, 8, 10, 14, 16, 21].map((n) => (
                      <option key={n} value={n}>{n} nhãn / em</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Tên dòng 3</label>
                  <select value={blankFieldLabel} onChange={(e) => setBlankFieldLabel(e.target.value as NotebookFieldLabel)} className="w-full min-h-[40px] px-2.5 text-xs font-bold border border-slate-300 rounded-xl bg-white">
                    <option value="Sách">Sách:</option>
                    <option value="Tập">Tập:</option>
                    <option value="Môn">Môn:</option>
                    <option value="Tài liệu">Tài liệu:</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Điền sẵn (tùy chọn)</label>
                  <input type="text" value={blankCustomTitle} onChange={(e) => setBlankCustomTitle(e.target.value)} placeholder="Để trống = viết tay" className="w-full min-h-[40px] px-2.5 text-xs border border-slate-300 rounded-xl" />
                </div>
              </div>
            ) : mode === 'SHARED_EXAM_OUTLINE_BATCH' ? (
              <div className="grid sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Tiêu đề Đề cương / Chuyên đề</label>
                  <input type="text" value={sharedDocTitle} onChange={(e) => setSharedDocTitle(e.target.value)} placeholder="VD: ĐỀ CƯƠNG TOÁN HK2 · TUYỂN SINH 10" className="w-full min-h-[40px] px-3 text-xs font-bold border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Số nhãn / HS</label>
                  <input type="number" min={1} max={21} value={sharedCopies} onChange={(e) => setSharedCopies(Math.max(1, Math.min(21, Number(e.target.value) || 1)))} className="w-full min-h-[40px] px-3 text-xs font-bold border border-slate-300 rounded-xl" />
                </div>
              </div>
            ) : (
              <>
                <select value={selectedPresetId} onChange={(e) => syncPresetItems(presets.find((p) => p.id === e.target.value))} aria-label="Chọn bộ môn tham chiếu" className="w-full min-h-[42px] px-3 text-xs font-bold border border-slate-300 rounded-xl bg-slate-50">
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.items.reduce((acc, it) => acc + it.copies, 0)} nhãn)
                    </option>
                  ))}
                </select>
                <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1 bg-slate-50/60">
                  {activeItems.map((it, idx) => (
                    <div key={it.id} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs">
                      <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={it.enabled}
                          onChange={() => setActiveItems((prev) => prev.map((x, i) => (i === idx ? { ...x, enabled: !x.enabled } : x)))}
                          className="w-3.5 h-3.5 text-blue-900"
                        />
                        <span className={`truncate ${it.enabled ? 'font-bold text-slate-900' : 'line-through text-slate-400'}`}>
                          {[it.prefix, it.subject || '(Trống viết tay)', it.suffix].filter(Boolean).join(' ')}
                        </span>
                      </label>
                      <div className="inline-flex items-center gap-1 shrink-0">
                        <button type="button" onClick={() => setActiveItems((prev) => prev.map((x, i) => (i === idx ? { ...x, copies: Math.max(1, x.copies - 1) } : x)))} className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer">-</button>
                        <span className="w-5 text-center font-mono-num font-bold">{it.copies}</span>
                        <button type="button" onClick={() => setActiveItems((prev) => prev.map((x, i) => (i === idx ? { ...x, copies: Math.min(40, x.copies + 1) } : x)))} className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer">+</button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <input type="text" value={quickPrefix} onChange={(e) => setQuickPrefix(e.target.value)} placeholder="Loại (Bài tập...)" className="w-28 min-h-[38px] px-2.5 text-xs border border-slate-300 rounded-xl" />
                  <input type="text" value={quickSubject} onChange={(e) => setQuickSubject(e.target.value)} placeholder="Thêm nhanh 1 môn tùy biến đợt này..." className="flex-1 min-h-[38px] px-2.5 text-xs border border-slate-300 rounded-xl" />
                  <button type="button" onClick={handleAddQuickItem} className="min-h-[38px] px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold border border-blue-200 inline-flex items-center gap-1 cursor-pointer">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <NotebookLabelStylePanel
            templateId={templateId}
            gridPreset={gridPreset}
            cutMode={cutMode}
            fontStyle={fontStyle}
            offsetXMm={offsetXMm}
            offsetYMm={offsetYMm}
            schoolYear={schoolYear}
            customBrandLine={customBrandLine}
            toggles={toggles}
            canManagePresets={canManagePresets}
            savingSettings={savingSettings}
            onChangeTemplateId={setTemplateId}
            onChangeGridPreset={setGridPreset}
            onChangeCutMode={setCutMode}
            onChangeFontStyle={setFontStyle}
            onChangeOffsetX={setOffsetXMm}
            onChangeOffsetY={setOffsetYMm}
            onChangeSchoolYear={setSchoolYear}
            onChangeCustomBrandLine={setCustomBrandLine}
            onToggleField={(k, v) => setToggles((prev) => ({ ...prev, [k]: v }))}
            onPrintCalibrationPage={() => setShowCalibrationModal(true)}
            onSaveDefaultSettings={() => void handleSaveDefaultSettings()}
          />
        </div>

        <NotebookLabelPreviewColumn
          result={batchResult}
          pageIndex={pageIndex}
          singlePageHtml={singlePageHtml}
          onChangePageIndex={setPageIndex}
          onOpenPrintModal={() => setShowPrintModal(true)}
          onDownloadWord={() => triggerBlobDownload(batchResult.fullHtml, 'application/msword;charset=utf-8', 'doc', true)}
          onDownloadHtml={() => triggerBlobDownload(batchResult.fullHtml, 'text/html;charset=utf-8', 'html', false)}
        />
      </div>

      <NotebookLabelPresetModal
        open={showPresetModal}
        presets={presets}
        initialPresetId={selectedPresetId}
        onClose={() => setShowPresetModal(false)}
        onPresetsUpdated={(next, selectId) => {
          setPresets(next);
          if (selectId) syncPresetItems(next.find((p) => p.id === selectId));
        }}
      />

      <BrandedPrintModal
        open={showPrintModal}
        title={`Nhãn Tập & Sách A4 (${batchResult.totalLabels} nhãn · ${batchResult.totalPages} trang)`}
        subtitle={`${LABEL_GRID_SPECS[gridPreset].label} · Niên khóa ${schoolYear}`}
        fileName={`NhanTapA4_${schoolYear.replace(/\s+/g, '')}`}
        htmlContent={batchResult.fullHtml}
        hideBrandBanner={true}
        onClose={() => setShowPrintModal(false)}
      />

      <BrandedPrintModal
        open={showCalibrationModal}
        title={`Tờ In Thử Căn Lề Decal (${LABEL_GRID_SPECS[gridPreset].shortLabel})`}
        subtitle={`Bù lề X: ${offsetXMm >= 0 ? '+' : ''}${offsetXMm}mm · Y: ${offsetYMm >= 0 ? '+' : ''}${offsetYMm}mm · In Scale 100%`}
        fileName={`CanLeDecalA4_${gridPreset}`}
        htmlContent={calibrationHtml}
        hideBrandBanner={true}
        onClose={() => setShowCalibrationModal(false)}
      />
    </div>
  );
};
