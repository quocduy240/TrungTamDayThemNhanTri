import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FileDown,
  FolderOpen,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import type { SiteConfig, Student, TimetableSlot, TuitionRecord, UserRole } from '../types';
import { apiRequest } from '../lib/api';
import {
  buildDefaultNotebookLabelPresets,
  buildDefaultNotebookLabelSettings,
  type LabelFontStyle,
  type LabelTemplateId,
  type NotebookLabelPreset,
  type NotebookLabelSettings,
} from '../../worker/lib/notebookLabelCore';
import { LABEL_FONT_OPTIONS, LABEL_TEMPLATE_META } from '../lib/notebookLabelEngine';
import {
  buildOnboardingZaloWelcomeText,
  buildStudentOnboardingKitDocument,
  suggestOnboardingLabelPreset,
  type OnboardingKitSections,
} from '../lib/onboardingKitBuilder';
import { BrandedPrintModal } from './BrandedPrintModal';

export interface StudentOnboardingKitModalProps {
  open: boolean;
  student: Student | null;
  timetable: TimetableSlot[];
  tuitionRecords: TuitionRecord[];
  siteConfig?: SiteConfig | null;
  viewerRole: UserRole;
  onClose: () => void;
}

export const StudentOnboardingKitModal: React.FC<StudentOnboardingKitModalProps> = ({
  open,
  student,
  timetable,
  tuitionRecords,
  siteConfig,
  viewerRole,
  onClose,
}) => {
  const canViewPin = ['SUPER_ADMIN', 'ADMIN', 'MANAGER'].includes(viewerRole);
  const [presets, setPresets] = useState<NotebookLabelPreset[]>(() => buildDefaultNotebookLabelPresets());
  const [labelSettings, setLabelSettings] = useState<NotebookLabelSettings>(() =>
    buildDefaultNotebookLabelSettings(),
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [templateId, setTemplateId] = useState<LabelTemplateId>('CLASSIC_DOTS');
  const [fontStyle, setFontStyle] = useState<LabelFontStyle>('STANDARD_SANS');
  const [sections, setSections] = useState<OnboardingKitSections>({
    welcomeLetter: true,
    qrCard: true,
    timetable: true,
    notebookLabels: true,
  });
  const [includePinOnLetter, setIncludePinOnLetter] = useState<boolean>(canViewPin);
  const [includeVietQrOnLetter, setIncludeVietQrOnLetter] = useState<boolean>(true);
  const [customWelcomeNote, setCustomWelcomeNote] = useState<string>('');
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);
  const [copiedZalo, setCopiedZalo] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string>('');

  const latestUnpaidTuition = useMemo(() => {
    if (!student) return null;
    return (
      (tuitionRecords || [])
        .filter((t) => t.studentId === student.id && t.status !== 'PAID')
        .sort((a, b) => String(b.monthLabel || '').localeCompare(String(a.monthLabel || '')))[0] || null
    );
  }, [student, tuitionRecords]);

  useEffect(() => {
    if (!open || !student) return;
    setIncludePinOnLetter(canViewPin);
    setIncludeVietQrOnLetter(Boolean(latestUnpaidTuition));
    setToastMsg('');
    setCopiedZalo(false);

    let alive = true;
    const applyLoaded = (list: NotebookLabelPreset[], settings?: NotebookLabelSettings) => {
      setPresets(list);
      const nextSettings = settings || buildDefaultNotebookLabelSettings();
      setLabelSettings(nextSettings);
      setTemplateId(nextSettings.defaultTemplateId || 'CLASSIC_DOTS');
      setFontStyle(nextSettings.defaultFontStyle || 'STANDARD_SANS');
      const suggested = suggestOnboardingLabelPreset(list, student.grade);
      setSelectedPresetId(suggested.id);
    };

    void apiRequest<{ ok: boolean; presets?: NotebookLabelPreset[]; settings?: NotebookLabelSettings }>(
      '/api/v1/notebook-labels/presets',
    )
      .then((res) => {
        if (!alive) return;
        applyLoaded(res.presets?.length ? res.presets : buildDefaultNotebookLabelPresets(), res.settings);
      })
      .catch(() => {
        if (!alive) return;
        applyLoaded(buildDefaultNotebookLabelPresets());
      });

    return () => {
      alive = false;
    };
  }, [open, student, canViewPin, latestUnpaidTuition]);

  const activePreset = useMemo(() => {
    if (!student) return buildDefaultNotebookLabelPresets()[0];
    return (
      presets.find((p) => p.id === selectedPresetId) || suggestOnboardingLabelPreset(presets, student.grade)
    );
  }, [presets, selectedPresetId, student]);

  const kitResult = useMemo(() => {
    if (!open || !student) return null;
    return buildStudentOnboardingKitDocument({
      student,
      timetableSlots: timetable,
      latestUnpaidTuition,
      siteConfig,
      labelPreset: activePreset,
      labelSettings,
      labelTemplateId: templateId,
      labelFontStyle: fontStyle,
      includePinOnLetter: canViewPin && includePinOnLetter,
      includeVietQrOnLetter,
      sections,
      customWelcomeNote,
    });
  }, [
    open,
    student,
    timetable,
    latestUnpaidTuition,
    siteConfig,
    activePreset,
    labelSettings,
    templateId,
    fontStyle,
    canViewPin,
    includePinOnLetter,
    includeVietQrOnLetter,
    sections,
    customWelcomeNote,
  ]);

  const zaloWelcomeText = useMemo(() => {
    if (!student) return '';
    return buildOnboardingZaloWelcomeText({
      student,
      timetableSlots: timetable,
      siteConfig,
      customWelcomeNote,
    });
  }, [student, timetable, siteConfig, customWelcomeNote]);

  if (!open || !student || !kitResult) return null;

  async function handleCopyZalo() {
    if (!zaloWelcomeText) return;
    try {
      await navigator.clipboard.writeText(zaloWelcomeText);
      setCopiedZalo(true);
      setToastMsg('Đã copy lời nhắn chào mừng Zalo!');
      window.setTimeout(() => setCopiedZalo(false), 2400);
    } catch {
      setToastMsg('Không thể copy tự động trên trình duyệt này.');
    }
  }

  function handleDownloadWord() {
    if (!student || !kitResult || kitResult.totalPages === 0) return;
    const blob = new Blob(['\uFEFF', kitResult.html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `HoSoNhapHocA4_${student.code || 'HS'}.doc`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setToastMsg('Đã tải xuống Bộ Hồ Sơ Nhập Học (.doc).');
  }

  const toggleSection = (key: keyof OnboardingKitSections) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[75] bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Bộ Hồ Sơ Nhập Học A4 (4 trong 1)"
      >
        <div className="w-full max-w-3xl max-h-[94dvh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
          <div className="bg-slate-950 text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Bộ Hồ Sơ Nhập Học A4 (4 trong 1) · Chuẩn 210×297mm · Zero-LLM</span>
              </p>
              <h3 className="text-base sm:text-lg font-extrabold truncate flex items-center gap-2 mt-0.5">
                <FolderOpen className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  {student.fullName} · {student.code} ({student.centerClass})
                </span>
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ Bộ hồ sơ nhập học"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50 border border-blue-200 rounded-2xl px-4 py-3 text-xs">
              <div className="text-blue-950">
                <strong>{student.school || 'Chưa ghi trường'}</strong> · Lớp{' '}
                <strong>{student.schoolClass || `Khối ${student.grade}`}</strong> · PH:{' '}
                <strong>{student.parentName || 'Đang cập nhật'}</strong>
              </div>
              <span className="px-3 py-1 rounded-xl bg-blue-900 text-white font-extrabold font-mono-num">
                Tổng: {kitResult.totalPages} trang A4
              </span>
            </div>

            {toastMsg && (
              <div className="rounded-xl px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{toastMsg}</span>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                Chọn các trang cần in trong bộ hồ sơ
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    [
                      'welcomeLetter',
                      'Trang 1 · Thư chào mừng & Cẩm nang Portal',
                      latestUnpaidTuition ? '1 trang · Kèm VietQR học phí' : '1 trang · Kèm QR mở Cổng PH/HS',
                    ],
                    [
                      'qrCard',
                      'Trang 2 · Thẻ học sinh QR CR80 + Thẻ bàn',
                      '1 trang · 2 thẻ gấp ATM + 2 thẻ dán bàn',
                    ],
                    [
                      'timetable',
                      'Trang 3 · Thời khóa biểu cá nhân',
                      `1 trang · ${kitResult.matchedSlotsCount} ca học/tuần`,
                    ],
                    [
                      'notebookLabels',
                      'Trang 4+ · Bộ nhãn tập & sách A4',
                      `${kitResult.labelPagesCount} trang · ${kitResult.labelCardsCount} nhãn (${activePreset.name})`,
                    ],
                  ] as const
                ).map(([key, title, desc]) => (
                  <label
                    key={key}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                      sections[key]
                        ? 'bg-blue-50/70 border-blue-300'
                        : 'bg-slate-50 border-slate-200 opacity-75'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={sections[key]}
                      onChange={() => toggleSection(key)}
                      className="w-4 h-4 mt-0.5 text-blue-900 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 leading-snug">{title}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5">{desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {sections.notebookLabels && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Bộ môn nhãn tập</label>
                  <select
                    value={activePreset.id}
                    onChange={(e) => setSelectedPresetId(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 text-xs font-bold border border-slate-300 rounded-xl bg-white"
                  >
                    {presets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Mẫu khung nhãn</label>
                  <select
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value as LabelTemplateId)}
                    className="w-full min-h-[42px] px-2.5 text-xs font-bold border border-slate-300 rounded-xl bg-white"
                  >
                    {LABEL_TEMPLATE_META.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Kiểu phông chữ</label>
                  <select
                    value={fontStyle}
                    onChange={(e) => setFontStyle(e.target.value as LabelFontStyle)}
                    className="w-full min-h-[42px] px-2.5 text-xs font-bold border border-slate-300 rounded-xl bg-white"
                  >
                    {LABEL_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {sections.welcomeLetter && (
              <div className="flex flex-wrap gap-2">
                {canViewPin && (
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includePinOnLetter}
                      onChange={(e) => setIncludePinOnLetter(e.target.checked)}
                      className="w-4 h-4 text-blue-900"
                    />
                    <span>Kèm Mã PIN đăng nhập trên Trang 1</span>
                  </label>
                )}
                {latestUnpaidTuition && (
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeVietQrOnLetter}
                      onChange={(e) => setIncludeVietQrOnLetter(e.target.checked)}
                      className="w-4 h-4 text-emerald-700"
                    />
                    <span>Kèm VietQR học phí ({latestUnpaidTuition.monthLabel})</span>
                  </label>
                )}
              </div>
            )}

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">
                Ghi chú chào mừng nhanh (in trên Trang 1 &amp; kèm lời nhắn Zalo)
              </label>
              <input
                type="text"
                maxLength={240}
                value={customWelcomeNote}
                onChange={(e) => setCustomWelcomeNote(e.target.value)}
                placeholder="VD: Buổi học đầu tiên lúc 17h30 Thứ Hai tại Phòng 201, em mang sẵn 2 quyển tập nhé!"
                className="w-full min-h-[42px] px-3 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
              />
            </div>
          </div>

          <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyZalo()}
              className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiedZalo ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
              <span>{copiedZalo ? 'Đã Copy Zalo' : 'Copy Lời Nhắn Zalo'}</span>
            </button>
            <button
              type="button"
              disabled={kitResult.totalPages === 0}
              onClick={handleDownloadWord}
              className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <FileDown className="w-4 h-4 text-blue-900" />
              <span>Tải Word (.doc)</span>
            </button>
            <button
              type="button"
              disabled={kitResult.totalPages === 0}
              onClick={() => setShowPrintModal(true)}
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Printer className="w-4 h-4" />
              <span>Xuất &amp; In Trọn Bộ A4 ({kitResult.totalPages} trang)</span>
            </button>
          </div>
        </div>
      </div>

      <BrandedPrintModal
        open={showPrintModal}
        title={`Bộ Hồ Sơ Nhập Học A4 · ${student.fullName} (${kitResult.totalPages} trang)`}
        subtitle={`${student.code} · Lớp ${student.centerClass} · Khổ A4 210×297mm`}
        fileName={`HoSoNhapHocA4_${student.code || 'HS'}`}
        htmlContent={kitResult.html}
        hideBrandBanner={true}
        onClose={() => setShowPrintModal(false)}
      />
    </>
  );
};
