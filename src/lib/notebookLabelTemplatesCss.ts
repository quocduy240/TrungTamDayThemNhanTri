import type {
  LabelCutMode,
  LabelFontStyle,
  LabelGridPreset,
  LabelTemplateId,
} from '../../worker/lib/notebookLabelCore';

export interface LabelGridSpec {
  id: LabelGridPreset;
  label: string;
  shortLabel: string;
  cols: number;
  rows: number;
  perPage: number;
  cellDesc: string;
}

export const LABEL_GRID_SPECS: Record<LabelGridPreset, LabelGridSpec> = {
  GRID_2X7: { id: 'GRID_2X7', label: '2 × 7 (14 nhãn / A4 · Chuẩn thoáng đẹp)', shortLabel: '2×7 (14/tờ)', cols: 2, rows: 7, perPage: 14, cellDesc: '~95 × 38.5 mm' },
  GRID_2X8: { id: 'GRID_2X8', label: '2 × 8 (16 nhãn / A4 · Gọn 4 dòng)', shortLabel: '2×8 (16/tờ)', cols: 2, rows: 8, perPage: 16, cellDesc: '~95 × 33.5 mm' },
  GRID_3X7: { id: 'GRID_3X7', label: '3 × 7 (21 nhãn / A4 · Nhãn sách / Tiết kiệm)', shortLabel: '3×7 (21/tờ)', cols: 3, rows: 7, perPage: 21, cellDesc: '~63 × 38.5 mm' },
};

export interface LabelTemplateMeta {
  id: LabelTemplateId;
  name: string;
  tagline: string;
  swatchBg: string;
  swatchBorder: string;
  swatchAccent: string;
}

export const LABEL_TEMPLATE_META: LabelTemplateMeta[] = [
  { id: 'CLASSIC_DOTS', name: 'Kẻ Chấm Cổ Điển', tagline: 'Khung cổ điển · 5 dòng chấm kẻ · Môn tô đậm', swatchBg: '#fffbeb', swatchBorder: '#92400e', swatchAccent: '#b91c1c' },
  { id: 'GRID_NOTEBOOK', name: 'Ô Ly Vở Học Sinh', tagline: 'Nền ô ly 5mm · Gạch đầu dòng chấm tròn', swatchBg: '#f0f9ff', swatchBorder: '#0284c7', swatchAccent: '#0369a1' },
  { id: 'NHANTRI_OFFICIAL', name: 'Nhân Trí Official', tagline: 'Dải navy + Huy hiệu NT · Hiện mã HS & Lớp TT', swatchBg: '#eff6ff', swatchBorder: '#1e3a8a', swatchAccent: '#1e3a8a' },
  { id: 'LASER_BW_MINIMAL', name: 'In Laser Đen Trắng', tagline: '100% đơn sắc tương phản cao · Tiết kiệm mực', swatchBg: '#ffffff', swatchBorder: '#0f172a', swatchAccent: '#0f172a' },
  { id: 'PASTEL_SUBJECT_COLOR', name: 'Phân Màu Theo Môn', tagline: 'Tự đổi màu viền theo nhóm môn học trong cặp', swatchBg: '#fdf2f8', swatchBorder: '#be123c', swatchAccent: '#6d28d9' },
  { id: 'EXAM_SPECIAL_BADGE', name: 'Chuyên Đề & Luyện Thi', tagline: 'Dải ribbon góc trên · Dành cho đề cương & TS10', swatchBg: '#fef2f2', swatchBorder: '#991b1b', swatchAccent: '#b91c1c' },
];

export const LABEL_FONT_OPTIONS: { id: LabelFontStyle; label: string; shortLabel: string; hint: string }[] = [
  { id: 'STANDARD_SANS', label: 'Chữ in chuẩn', shortLabel: 'Chữ in chuẩn', hint: 'Sắc nét, dễ đọc trên mọi máy in' },
  { id: 'HANDWRITING_CLASSIC', label: 'Chữ viết tay', shortLabel: 'Chữ viết tay', hint: 'Font Mali mềm mại giống nhãn tập học sinh' },
  { id: 'SERIF_FORMAL', label: 'Trang trọng (Serif)', shortLabel: 'Trang trọng', hint: 'Font Merriweather cổ điển, nghiêm túc' },
];

export function buildLabelFontHeadLinks(fontStyle: LabelFontStyle): string {
  if (fontStyle === 'HANDWRITING_CLASSIC') {
    return '<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Mali:wght@500;600;700&display=swap" />';
  }
  if (fontStyle === 'SERIF_FORMAL') {
    return '<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700;900&display=swap" />';
  }
  return '';
}

export function buildNotebookLabelPrintCss(
  grid: LabelGridSpec,
  templateId: LabelTemplateId,
  cutMode: LabelCutMode,
  fontStyle: LabelFontStyle = 'STANDARD_SANS',
): string {
  const isCompact3Col = grid.cols === 3;
  const isCompact8Row = grid.rows === 8;
  const gapMm = cutMode === 'NONE' ? 1.5 : 2;
  const cellPad = isCompact3Col ? '2.2mm 2.6mm' : isCompact8Row ? '2mm 3.4mm' : '2.6mm 4mm';
  const rowGap = isCompact8Row ? '1.2px' : '2.2px';
  const lineH = isCompact8Row ? '1.16' : '1.24';
  const labelW = isCompact3Col ? '11.5mm' : '15.5mm';
  const qrSizeMm = isCompact3Col ? '9mm' : '10.5mm';
  const qrPadRightMm = isCompact3Col ? '10.5mm' : '13mm';
  const isBw = templateId === 'LASER_BW_MINIMAL';
  const isGridBg = templateId === 'GRID_NOTEBOOK';
  const isOfficial = templateId === 'NHANTRI_OFFICIAL';
  const valFontFamily =
    fontStyle === 'HANDWRITING_CLASSIC'
      ? "'Mali', 'Segoe Print', cursive"
      : fontStyle === 'SERIF_FORMAL'
        ? "'Merriweather', 'Times New Roman', Georgia, serif"
        : '"Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';

  return `
@page { size: A4 portrait; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; background: #e2e8f0; font-family: "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif; color: #0f172a; }
@media print { html, body { background: #ffffff; } .a4-sheet { margin: 0 !important; box-shadow: none !important; } }
.a4-sheet {
  width: 210mm;
  height: 297mm;
  padding: 8mm;
  margin: 0 auto 6mm auto;
  background: #ffffff;
  page-break-after: always;
  break-after: page;
  overflow: hidden;
  position: relative;
}
.a4-sheet:last-child { page-break-after: auto; break-after: auto; margin-bottom: 0; }
.a4-sheet-inner {
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: repeat(${grid.cols}, minmax(0, 1fr));
  grid-template-rows: repeat(${grid.rows}, minmax(0, 1fr));
  gap: ${gapMm}mm;
  transform: translate(var(--offset-x, 0mm), var(--offset-y, 0mm));
}
.cut-scissor { position: absolute; top: 2.2mm; left: 8mm; font-size: 8pt; color: #64748b; letter-spacing: 0.4px; z-index: 3; }
.cut-cell { position: relative; min-width: 0; min-height: 0; padding: ${cutMode === 'DASHED_BOX' ? '1.1mm' : '0.4mm'}; ${cutMode === 'DASHED_BOX' ? 'border: 0.35mm dashed #94a3b8; border-radius: 1.5mm;' : ''} }
.crop-mark { position: absolute; width: 2.2mm; height: 2.2mm; pointer-events: none; }
.cm-tl { top: 0; left: 0; border-top: 0.25mm solid #64748b; border-left: 0.25mm solid #64748b; }
.cm-tr { top: 0; right: 0; border-top: 0.25mm solid #64748b; border-right: 0.25mm solid #64748b; }
.cm-bl { bottom: 0; left: 0; border-bottom: 0.25mm solid #64748b; border-left: 0.25mm solid #64748b; }
.cm-br { bottom: 0; right: 0; border-bottom: 0.25mm solid #64748b; border-right: 0.25mm solid #64748b; }
.lbl-card {
  width: 100%; height: 100%; position: relative; overflow: hidden;
  display: flex; flex-direction: column; justify-content: center;
  padding: ${cellPad};
  ${isOfficial ? 'padding-left: 5.5mm;' : ''}
  border-radius: ${isBw ? '1.5mm' : '3mm'};
  background: #ffffff;
  ${isGridBg ? 'background-image: linear-gradient(to right, rgba(14,165,233,0.13) 0.25mm, transparent 0.25mm), linear-gradient(to bottom, rgba(14,165,233,0.13) 0.25mm, transparent 0.25mm); background-size: 4.5mm 4.5mm;' : ''}
}
.tpl-CLASSIC_DOTS { border: 0.55mm solid #92400e; box-shadow: inset 0 0 0 0.7mm #ffffff, inset 0 0 0 1mm rgba(146,64,14,0.35); }
.tpl-GRID_NOTEBOOK { border: 0.55mm solid #0284c7; border-radius: 3.5mm; }
.tpl-NHANTRI_OFFICIAL { border: 0.45mm solid #1e3a8a; border-radius: 2.5mm; }
.tpl-LASER_BW_MINIMAL { border: 0.45mm solid #0f172a; box-shadow: inset 0 0 0 0.7mm #ffffff, inset 0 0 0 1mm #0f172a; }
.tpl-PASTEL_SUBJECT_COLOR { border: 0.6mm solid var(--accent, #1d4ed8); border-radius: 3mm; }
.tpl-EXAM_SPECIAL_BADGE { border: 0.55mm solid #991b1b; border-radius: 2.5mm; }
.navy-strip { position: absolute; left: 0; top: 0; bottom: 0; width: 3.2mm; background: #1e3a8a; }
.pastel-top { position: absolute; left: 0; right: 0; top: 0; height: 1.8mm; background: var(--accent, #1d4ed8); }
.nt-crest { position: absolute; top: 1.4mm; right: 1.8mm; background: #1e3a8a; color: #ffffff; font-size: 6.5pt; font-weight: 800; padding: 0.4mm 1.3mm; border-radius: 1mm; letter-spacing: 0.3px; }
.exam-ribbon { position: absolute; top: 0; right: 0; background: #991b1b; color: #fef3c7; font-size: 5.8pt; font-weight: 800; padding: 0.5mm 2.2mm; border-bottom-left-radius: 2mm; letter-spacing: 0.4px; }
.classic-dots-deco { position: absolute; top: 1.2mm; right: 2mm; font-size: 7pt; color: #b45309; letter-spacing: 1.2px; opacity: 0.75; }
.lbl-rows { display: flex; flex-direction: column; gap: ${rowGap}; width: 100%; }
.lbl-row { display: flex; align-items: baseline; gap: 1.5mm; line-height: ${lineH}; min-width: 0; }
.has-qr .lbl-row.qr-safe, .has-qr .lbl-meta-foot { padding-right: ${qrPadRightMm}; }
.lbl-key { flex: 0 0 auto; min-width: ${labelW}; font-family: "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif; font-size: ${isCompact3Col ? '7.5pt' : '8.8pt'}; font-weight: 700; color: ${isBw ? '#0f172a' : '#334155'}; white-space: nowrap; }
.lbl-val { flex: 1 1 auto; min-width: 0; font-family: ${valFontFamily}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-bottom: 0.25mm dotted ${isBw ? '#475569' : '#94a3b8'}; padding-bottom: 0.2mm; color: #0f172a; }
.lbl-val.is-name { font-weight: 700; color: #0f172a; }
.lbl-val.is-subject { font-weight: 700; color: ${isBw ? '#0f172a' : 'var(--accent, #b91c1c)'}; }
.lbl-val .sub-prefix { font-weight: 600; color: ${isBw ? '#0f172a' : '#1e293b'}; margin-right: 1mm; }
.lbl-val .sub-suffix { font-weight: 700; color: ${isBw ? '#0f172a' : '#475569'}; margin-left: 1mm; }
.lbl-meta-foot { display: flex; justify-content: space-between; align-items: center; gap: 2mm; margin-top: 0.6mm; font-size: 6.2pt; color: ${isBw ? '#334155' : '#475569'}; font-weight: 600; white-space: nowrap; overflow: hidden; }
.lbl-meta-foot span { overflow: hidden; text-overflow: ellipsis; }
.lbl-qr-box { position: absolute; right: 2.2mm; bottom: 2mm; width: ${qrSizeMm}; height: ${qrSizeMm}; padding: 0.6mm; background: #ffffff; border: 0.2mm solid rgba(15,23,42,0.18); border-radius: 1.5mm; display: flex; align-items: center; justify-content: center; z-index: 2; }
.lbl-qr-box img { width: 100%; height: 100%; display: block; image-rendering: pixelated; }
`;
}

export function buildCalibrationTestCss(grid: LabelGridSpec): string {
  return `
@page { size: A4 portrait; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; background: #e2e8f0; font-family: "Plus Jakarta Sans", Arial, sans-serif; color: #334155; }
@media print { html, body { background: #ffffff; } .a4-sheet { margin: 0 !important; } }
.a4-sheet { width: 210mm; height: 297mm; padding: 8mm; margin: 0 auto; background: #ffffff; position: relative; overflow: hidden; }
.a4-sheet-inner { width: 100%; height: 100%; display: grid; grid-template-columns: repeat(${grid.cols}, minmax(0, 1fr)); grid-template-rows: repeat(${grid.rows}, minmax(0, 1fr)); gap: 2mm; transform: translate(var(--offset-x, 0mm), var(--offset-y, 0mm)); }
.cal-cell { border: 0.3mm solid #94a3b8; border-radius: 2mm; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 2.5mm; }
.cal-cross { font-size: 13pt; line-height: 1; color: #64748b; font-weight: 400; }
.cal-idx { position: absolute; top: 1.2mm; left: 2mm; font-size: 6.5pt; color: #94a3b8; font-weight: 700; }
.cal-guide { font-size: 7.4pt; line-height: 1.32; color: #0f172a; text-align: left; width: 100%; }
.cal-guide strong { color: #1e3a8a; }
.ruler-h { position: absolute; left: 8mm; right: 8mm; height: 3.5mm; background-image: repeating-linear-gradient(to right, #64748b 0, #64748b 0.2mm, transparent 0.2mm, transparent 1mm); opacity: 0.55; }
.ruler-top { top: 1.5mm; }
.ruler-bottom { bottom: 1.5mm; }
.ruler-v { position: absolute; top: 8mm; bottom: 8mm; width: 3.5mm; background-image: repeating-linear-gradient(to bottom, #64748b 0, #64748b 0.2mm, transparent 0.2mm, transparent 1mm); opacity: 0.55; }
.ruler-left { left: 1.5mm; }
.ruler-right { right: 1.5mm; }
`;
}
