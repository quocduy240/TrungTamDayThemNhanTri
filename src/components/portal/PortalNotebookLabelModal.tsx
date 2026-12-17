import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileDown, Printer, QrCode, Sparkles, Tag, Type, X } from 'lucide-react';
import type { Student } from '../../types';
import { apiRequest } from '../../lib/api';
import {
  buildDefaultNotebookLabelPresets,
  buildDefaultNotebookLabelSettings,
  type LabelFontStyle,
  type LabelGridPreset,
  type LabelTemplateId,
  type NotebookLabelItemSpec,
  type NotebookLabelPreset,
  type NotebookLabelSettings,
} from '../../../worker/lib/notebookLabelCore';
import {
  buildNotebookLabelBatch,
  buildNotebookLabelDocumentHtml,
  LABEL_FONT_OPTIONS,
  LABEL_GRID_SPECS,
  LABEL_TEMPLATE_META,
  type LabelBatchBuildInput,
  type LabelStudentOverride,
} from '../../lib/notebookLabelEngine';
import { BrandedPrintModal } from '../BrandedPrintModal';

export interface PortalNotebookLabelModalProps {
  open: boolean;
  students: Student[];
  initialStudentId?: string;
  onClose: () => void;
}

type PortalQuickMode = 'FULL_SET' | 'BLANK_BOOKS' | 'OUTLINE_BATCH';
interface PortalEditableItem extends NotebookLabelItemSpec { enabled: boolean; }

function suggestPortalPreset(presets: NotebookLabelPreset[], grade?: number): NotebookLabelPreset | undefined {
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

export const PortalNotebookLabelModal: React.FC<PortalNotebookLabelModalProps> = ({
  open,
  students,
  initialStudentId,
  onClose,
}) => {
  const defaultSettings = useMemo(() => buildDefaultNotebookLabelSettings(), []);
  const [presets, setPresets] = useState<NotebookLabelPreset[]>(() => buildDefaultNotebookLabelPresets());
  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => initialStudentId || students[0]?.id || '');
  const [quickMode, setQuickMode] = useState<PortalQuickMode>('FULL_SET');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('sys-thcs-school-full');
  const [activeItems, setActiveItems] = useState<PortalEditableItem[]>([]);
  const [templateId, setTemplateId] = useState<LabelTemplateId>(defaultSettings.defaultTemplateId);
  const [fontStyle, setFontStyle] = useState<LabelFontStyle>(defaultSettings.defaultFontStyle);
  const [gridPreset, setGridPreset] = useState<LabelGridPreset>('GRID_2X7');
  const [schoolYear, setSchoolYear] = useState<string>(defaultSettings.schoolYear);
  const [customBrandLine, setCustomBrandLine] = useState<string>(defaultSettings.customBrandLine);
  const [showQrBadge, setShowQrBadge] = useState<boolean>(defaultSettings.showQrBadge);
  const [showCenterBrand, setShowCenterBrand] = useState<boolean>(false);
  const [autoFillLastPage, setAutoFillLastPage] = useState<boolean>(true);
  const [blankCopies, setBlankCopies] = useState<number>(14);
  const [outlineTitle, setOutlineTitle] = useState<string>('ĐỀ CƯƠNG ÔN TẬP');
  const [outlineCopies, setOutlineCopies] = useState<number>(4);
  const [tempOverrides, setTempOverrides] = useState<Record<string, LabelStudentOverride>>({});
  const [pageIndex, setPageIndex] = useState(0);
  const [showPrintModal, setShowPrintModal] = useState(false);

  const activeStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || students[0] || null,
    [students, selectedStudentId],
  );

  useEffect(() => {
    if (!open) return;
    const nextId =
      initialStudentId && students.some((s) => s.id === initialStudentId)
        ? initialStudentId
        : students[0]?.id || '';
    if (nextId) setSelectedStudentId(nextId);
  }, [open, initialStudentId, students]);

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    const applyLoaded = (list: NotebookLabelPreset[], st?: NotebookLabelSettings) => {
      setPresets(list);
      if (st) {
        setSchoolYear(st.schoolYear || defaultSettings.schoolYear);
        setCustomBrandLine(st.customBrandLine || defaultSettings.customBrandLine);
        setTemplateId(st.defaultTemplateId || 'CLASSIC_DOTS');
        setFontStyle(st.defaultFontStyle || 'STANDARD_SANS');
        setShowQrBadge(Boolean(st.showQrBadge));
      }
      const suggested = suggestPortalPreset(list, activeStudent?.grade);
      if (suggested) {
        setSelectedPresetId(suggested.id);
        setActiveItems(suggested.items.map((it) => ({ ...it, enabled: true })));
      }
    };
    void apiRequest<{ ok: boolean; presets?: NotebookLabelPreset[]; settings?: NotebookLabelSettings }>(
      '/api/v1/notebook-labels/presets',
    )
      .then((res) => {
        if (!mounted) return;
        applyLoaded(res.presets?.length ? res.presets : buildDefaultNotebookLabelPresets(), res.settings);
      })
      .catch(() => {
        if (!mounted) return;
        applyLoaded(buildDefaultNotebookLabelPresets());
      });
    return () => {
      mounted = false;
    };
  }, [open, activeStudent?.grade, defaultSettings]);

  const currentOverride = activeStudent ? tempOverrides[activeStudent.id] : undefined;
  const effSchool = activeStudent ? (currentOverride?.school ?? activeStudent.school ?? '') : '';
  const effSchoolClass = activeStudent ? (currentOverride?.schoolClass ?? activeStudent.schoolClass ?? '') : '';

  function selectPreset(presetId: string) {
    const found = presets.find((p) => p.id === presetId);
    if (!found) return;
    setSelectedPresetId(found.id);
    setActiveItems(found.items.map((it) => ({ ...it, enabled: true })));
  }

  function patchTempOverride(patch: LabelStudentOverride) {
    if (!activeStudent) return;
    setTempOverrides((prev) => ({ ...prev, [activeStudent.id]: { ...prev[activeStudent.id], ...patch } }));
  }

  const buildInput = useMemo<LabelBatchBuildInput>(
    () => ({
      mode:
        quickMode === 'BLANK_BOOKS'
          ? 'BATCH_BLANK_BOOK_LABELS'
          : quickMode === 'OUTLINE_BATCH'
            ? 'SHARED_EXAM_OUTLINE_BATCH'
            : 'SINGLE_STUDENT_FULL_SET',
      students: activeStudent ? [activeStudent] : [],
      studentOverrides: tempOverrides,
      items: activeItems.filter((it) => it.enabled),
      templateId,
      gridPreset,
      cutMode: 'DASHED_BOX',
      fontStyle,
      offsetXMm: 0,
      offsetYMm: 0,
      schoolYear,
      customBrandLine,
      toggles: {
        showSchool: true,
        showSchoolClass: true,
        showCenterClass: false,
        showSchoolYear: true,
        showCenterBrand,
        showStudentCode: false,
        showQrBadge,
        autoFillLastPage,
        pageBreakPerStudent: false,
      },
      blankCopiesPerStudent: blankCopies,
      blankFieldLabel: 'Sách',
      blankCustomTitle: '',
      sharedDocumentTitle: outlineTitle,
      sharedCopiesPerStudent: outlineCopies,
    }),
    [
      quickMode, activeStudent, tempOverrides, activeItems, templateId, gridPreset, fontStyle,
      schoolYear, customBrandLine, showCenterBrand, showQrBadge, autoFillLastPage,
      blankCopies, outlineTitle, outlineCopies,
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

  function handleDownloadWord() {
    if (!activeStudent || batchResult.totalPages === 0) return;
    const blob = new Blob(['\uFEFF', batchResult.fullHtml], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `NhanTapA4_${activeStudent.code || 'HS'}_${schoolYear.replace(/\s+/g, '')}.doc`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (!open || !activeStudent) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-[75] bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Tự tạo và in nhãn tập A4"
      >
        <div className="w-full max-w-5xl max-h-[94dvh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
          <div className="bg-slate-950 text-white px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Tiện ích Phụ huynh &amp; Học sinh · Tự in nhãn A4 miễn phí</span>
              </p>
              <h3 className="text-base sm:text-lg font-extrabold truncate flex items-center gap-2 mt-0.5">
                <Tag className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Tạo &amp; In Nhãn Tập, Nhãn Sách A4 ({activeStudent.fullName})</span>
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ in nhãn tập"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-6 space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                  <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                    Bước 1 · Thông tin in trên nhãn
                  </p>
                  {students.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {students.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setSelectedStudentId(st.id);
                            const suggested = suggestPortalPreset(presets, st.grade);
                            if (suggested) selectPreset(suggested.id);
                          }}
                          className={`min-h-[42px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                            st.id === activeStudent.id
                              ? 'bg-blue-900 text-white border-blue-900'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {st.fullName} (Khối {st.grade})
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">Trường học (chỉnh tạm khi in)</label>
                      <input
                        type="text"
                        value={effSchool}
                        onChange={(e) => patchTempOverride({ school: e.target.value })}
                        placeholder="VD: THCS Nguyễn Trãi"
                        className="w-full min-h-[42px] px-3 text-xs font-bold bg-white border border-slate-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 block mb-1">Lớp trường</label>
                      <input
                        type="text"
                        value={effSchoolClass}
                        onChange={(e) => patchTempOverride({ schoolClass: e.target.value })}
                        placeholder="VD: 7A3"
                        className="w-full min-h-[42px] px-3 text-xs font-bold bg-white border border-slate-300 rounded-xl"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>Chỉnh sửa tạm chỉ áp dụng cho bản in này, không đổi hồ sơ gốc.</span>
                    <input
                      type="text"
                      value={schoolYear}
                      onChange={(e) => setSchoolYear(e.target.value)}
                      aria-label="Niên khóa"
                      className="w-28 min-h-[34px] px-2 text-xs font-bold bg-white border border-slate-300 rounded-lg text-center shrink-0"
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
                  <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                    Bước 2 · Chọn loại nhãn, mẫu &amp; phông chữ
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([['FULL_SET', 'Bộ tập đủ môn'], ['BLANK_BOOKS', 'Nhãn sách trống'], ['OUTLINE_BATCH', 'Đề cương / TL']] as const).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setQuickMode(id)}
                        className={`min-h-[44px] px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                          quickMode === id ? 'bg-blue-900 text-white border-blue-900' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {quickMode === 'FULL_SET' && (
                    <div className="space-y-2">
                      <select
                        value={selectedPresetId}
                        onChange={(e) => selectPreset(e.target.value)}
                        aria-label="Chọn bộ môn theo khối"
                        className="w-full min-h-[42px] px-3 text-xs font-bold border border-slate-300 rounded-xl bg-slate-50"
                      >
                        {presets.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.items.reduce((acc, it) => acc + it.copies, 0)} nhãn)
                          </option>
                        ))}
                      </select>
                      <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1">
                        {activeItems.map((it, idx) => (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => setActiveItems((prev) => prev.map((x, i) => (i === idx ? { ...x, enabled: !x.enabled } : x)))}
                            className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              it.enabled ? 'bg-blue-50 text-blue-950 border-blue-300' : 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                            }`}
                          >
                            {[it.prefix, it.subject || 'Trống', it.suffix].filter(Boolean).join(' ')} ×{it.copies}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {quickMode === 'BLANK_BOOKS' && (
                    <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <span className="text-xs font-bold text-slate-700">Số lượng nhãn sách (để trống viết tay):</span>
                      <select value={blankCopies} onChange={(e) => setBlankCopies(Number(e.target.value))} className="min-h-[40px] px-3 text-xs font-bold bg-white border border-slate-300 rounded-xl">
                        {[7, 14, 21, 28].map((n) => <option key={n} value={n}>{n} nhãn</option>)}
                      </select>
                    </div>
                  )}

                  {quickMode === 'OUTLINE_BATCH' && (
                    <div className="grid grid-cols-3 gap-2">
                      <input type="text" value={outlineTitle} onChange={(e) => setOutlineTitle(e.target.value)} placeholder="VD: ĐỀ CƯƠNG HK2" className="col-span-2 min-h-[42px] px-3 text-xs font-bold border border-slate-300 rounded-xl" />
                      <input type="number" min={1} max={21} value={outlineCopies} onChange={(e) => setOutlineCopies(Math.max(1, Math.min(21, Number(e.target.value) || 1)))} className="min-h-[42px] px-3 text-xs font-bold border border-slate-300 rounded-xl" />
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {LABEL_TEMPLATE_META.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setTemplateId(tpl.id)}
                        className={`p-2 rounded-xl border text-left cursor-pointer ${
                          templateId === tpl.id ? 'border-blue-900 ring-2 ring-blue-900/20 bg-blue-50/40' : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="h-4 rounded mb-1 border flex items-center justify-between px-1.5" style={{ backgroundColor: tpl.swatchBg, borderColor: tpl.swatchBorder }}>
                          <span className="w-5 h-1 rounded-full" style={{ backgroundColor: tpl.swatchAccent }} />
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: tpl.swatchBorder }} />
                        </div>
                        <p className="text-[11px] font-extrabold text-slate-900 leading-tight">{tpl.name}</p>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {LABEL_FONT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFontStyle(opt.id)}
                        className={`min-h-[40px] px-2 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                          fontStyle === opt.id ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <Type className="w-3 h-3 shrink-0" />
                        <span>{opt.shortLabel}</span>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {(['GRID_2X7', 'GRID_3X7'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGridPreset(g)}
                        className={`min-h-[40px] px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer ${
                          gridPreset === g ? 'bg-blue-50 text-blue-950 border-blue-400' : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {LABEL_GRID_SPECS[g].shortLabel}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs">
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-blue-50/70 border border-blue-200 cursor-pointer">
                      <input type="checkbox" checked={showQrBadge} onChange={(e) => setShowQrBadge(e.target.checked)} className="w-3.5 h-3.5 text-blue-900" />
                      <QrCode className="w-3.5 h-3.5 text-blue-900" />
                      <span className="font-bold text-slate-800 text-[11px]">Gắn mã QR bìa tập</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                      <input type="checkbox" checked={autoFillLastPage} onChange={(e) => setAutoFillLastPage(e.target.checked)} className="w-3.5 h-3.5 text-blue-900" />
                      <span className="font-semibold text-slate-700 text-[11px]">Lấp ô trống tờ cuối</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                      <input type="checkbox" checked={showCenterBrand} onChange={(e) => setShowCenterBrand(e.target.checked)} className="w-3.5 h-3.5 text-blue-900" />
                      <span className="font-semibold text-slate-700 text-[11px]">In dòng Nhân Trí</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-slate-100/90 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">Bước 3 · Xem trước bản in A4</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {batchResult.totalLabels} nhãn · {batchResult.totalPages} tờ A4 ({LABEL_GRID_SPECS[gridPreset].shortLabel})
                    </p>
                  </div>
                  {batchResult.totalPages > 1 && (
                    <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
                      <button type="button" disabled={pageIndex <= 0} onClick={() => setPageIndex((p) => Math.max(0, p - 1))} aria-label="Trang trước" className="min-w-[34px] min-h-[34px] rounded-lg hover:bg-slate-100 disabled:opacity-40 inline-flex items-center justify-center cursor-pointer">
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="px-2 text-xs font-mono-num font-bold text-slate-800">{pageIndex + 1}/{batchResult.totalPages}</span>
                      <button type="button" disabled={pageIndex >= batchResult.totalPages - 1} onClick={() => setPageIndex((p) => Math.min(batchResult.totalPages - 1, p + 1))} aria-label="Trang sau" className="min-w-[34px] min-h-[34px] rounded-lg hover:bg-slate-100 disabled:opacity-40 inline-flex items-center justify-center cursor-pointer">
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {batchResult.totalPages === 0 ? (
                  <div className="min-h-[300px] rounded-xl bg-white border border-dashed border-slate-300 flex items-center justify-center p-6 text-center text-xs text-slate-500">
                    Hãy chọn ít nhất 1 môn học ở Bước 2 để xem trước tờ nhãn A4.
                  </div>
                ) : (
                  <div className="w-full overflow-x-auto bg-slate-200/80 rounded-xl p-2 flex justify-center">
                    <div className="w-[330px] sm:w-[410px] aspect-[210/297] bg-white shadow-md rounded-lg overflow-hidden relative shrink-0">
                      <iframe
                        title="Xem trước nhãn tập A4"
                        srcDoc={singlePageHtml}
                        className="w-[794px] h-[1123px] border-0 origin-top-left scale-[0.415] sm:scale-[0.516] pointer-events-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <p className="text-[11px] text-slate-600 hidden sm:block">
              Mẹo in đẹp: Chọn khổ giấy <strong>A4</strong>, tỷ lệ <strong>100% (Actual size)</strong> trên máy in gia đình hoặc tiệm photocopy.
            </p>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
              <button type="button" disabled={batchResult.totalPages === 0} onClick={handleDownloadWord} className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40">
                <FileDown className="w-4 h-4 text-blue-900" />
                <span>Tải Word (.doc)</span>
              </button>
              <button type="button" disabled={batchResult.totalPages === 0} onClick={() => setShowPrintModal(true)} className="flex-1 sm:flex-initial min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40">
                <Printer className="w-4 h-4" />
                <span>Xem &amp; In / Lưu PDF (A4)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <BrandedPrintModal
        open={showPrintModal}
        title={`Nhãn Tập A4 · ${activeStudent.fullName} (${batchResult.totalLabels} nhãn)`}
        subtitle={`${LABEL_GRID_SPECS[gridPreset].label} · Niên khóa ${schoolYear}`}
        fileName={`NhanTapA4_${activeStudent.code || 'HS'}_${schoolYear.replace(/\s+/g, '')}`}
        htmlContent={batchResult.fullHtml}
        hideBrandBanner={true}
        onClose={() => setShowPrintModal(false)}
      />
    </>
  );
};
