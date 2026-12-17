import type { Student } from '../types';
import {
  sanitizeHexColor,
  sanitizeOffsetMm,
  type LabelBatchMode,
  type LabelCutMode,
  type LabelFontStyle,
  type LabelGridPreset,
  type LabelTemplateId,
  type NotebookFieldLabel,
  type NotebookLabelItemSpec,
} from '../../worker/lib/notebookLabelCore';
import { buildDeterministicQrToken, buildStudentQrUrl } from './smartCodeAndQr';
import { buildQrSvgDataUrl } from '../examStudio/utils/qrSvgGenerator';
import {
  buildCalibrationTestCss,
  buildLabelFontHeadLinks,
  buildNotebookLabelPrintCss,
  LABEL_FONT_OPTIONS,
  LABEL_GRID_SPECS,
  LABEL_TEMPLATE_META,
  type LabelGridSpec,
  type LabelTemplateMeta,
} from './notebookLabelTemplatesCss';

export {
  LABEL_FONT_OPTIONS,
  LABEL_GRID_SPECS,
  LABEL_TEMPLATE_META,
  type LabelGridSpec,
  type LabelTemplateMeta,
};

export interface LabelFieldToggles {
  showSchool: boolean;
  showSchoolClass: boolean;
  showCenterClass: boolean;
  showSchoolYear: boolean;
  showCenterBrand: boolean;
  showStudentCode: boolean;
  showQrBadge: boolean;
  autoFillLastPage: boolean;
  pageBreakPerStudent: boolean;
}

export interface LabelStudentOverride {
  school?: string;
  schoolClass?: string;
  fullName?: string;
  centerClass?: string;
}

export interface LabelBatchBuildInput {
  mode: LabelBatchMode;
  students: Student[];
  studentOverrides?: Record<string, LabelStudentOverride>;
  items: NotebookLabelItemSpec[];
  templateId: LabelTemplateId;
  gridPreset: LabelGridPreset;
  cutMode: LabelCutMode;
  fontStyle?: LabelFontStyle;
  offsetXMm?: number;
  offsetYMm?: number;
  schoolYear: string;
  customBrandLine: string;
  toggles: LabelFieldToggles;
  blankCopiesPerStudent?: number;
  blankFieldLabel?: NotebookFieldLabel;
  blankCustomTitle?: string;
  sharedDocumentTitle?: string;
  sharedCopiesPerStudent?: number;
}

export interface RenderedLabelCard {
  key: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  qrToken: string;
  school: string;
  schoolClass: string;
  centerClass: string;
  fieldLabel: NotebookFieldLabel;
  prefix: string;
  subject: string;
  suffix: string;
  accentHex: string;
  isFiller: boolean;
}

export interface NotebookLabelBuildResult {
  cards: RenderedLabelCard[];
  pages: RenderedLabelCard[][];
  totalStudents: number;
  totalLabels: number;
  totalPages: number;
  fillerCount: number;
  fullHtml: string;
}

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function computeAutoFontPt(text: string, basePt: number, threshold: number, minPt: number): number {
  const len = String(text || '').trim().length;
  if (len <= threshold) return basePt;
  const reduced = basePt - (len - threshold) * 0.24;
  return Number(Math.max(minPt, reduced).toFixed(2));
}

export function resolveSubjectAccentHex(subject: string, fallbackHex?: string): string {
  const upper = String(subject || '').toUpperCase();
  if (/TOÁN|ĐẠI SỐ|SỐ HỌC|HÌNH HỌC/.test(upper)) return '#1d4ed8';
  if (/VĂN|TIẾNG VIỆT|CHÍNH TẢ|LUYỆN CHỮ/.test(upper)) return '#be123c';
  if (/ANH|ENGLISH/.test(upper)) return '#6d28d9';
  if (/KHTN|VẬT LÍ|VẬT LÝ|HÓA|HOÁ|SINH|KHOA HỌC|TỰ NHIÊN/.test(upper)) return '#047857';
  if (/SỬ|ĐỊA|GDCD|GDKT|ĐẠO ĐỨC/.test(upper)) return '#b45309';
  if (/TIN|CÔNG NGHỆ/.test(upper)) return '#0f766e';
  return sanitizeHexColor(fallbackHex, '#334155');
}

function buildStudentCard(
  st: Student,
  overrides: Record<string, LabelStudentOverride> | undefined,
  item: { fieldLabel: NotebookFieldLabel; prefix: string; subject: string; suffix: string; accentHex?: string },
  key: string,
  isFiller = false,
): RenderedLabelCard {
  const ov = overrides?.[st.id];
  const school = (ov?.school !== undefined ? ov.school : st.school || '').trim();
  const schoolClass = (ov?.schoolClass !== undefined ? ov.schoolClass : st.schoolClass || '').trim() || `Khối ${st.grade}`;
  const fullName = (ov?.fullName !== undefined ? ov.fullName : st.fullName || '').trim();
  const centerClass = (ov?.centerClass !== undefined ? ov.centerClass : st.centerClass || '').trim();
  const qrToken = (st.qrToken || '').trim() || buildDeterministicQrToken(st.id, st.code || st.id);
  return {
    key,
    studentId: st.id,
    studentName: fullName,
    studentCode: st.code || '',
    qrToken,
    school,
    schoolClass,
    centerClass,
    fieldLabel: item.fieldLabel,
    prefix: item.prefix,
    subject: item.subject,
    suffix: item.suffix,
    accentHex: resolveSubjectAccentHex(item.subject, item.accentHex),
    isFiller,
  };
}

function paginateCards(
  studentGroups: { student: Student; cards: RenderedLabelCard[] }[],
  perPage: number,
  pageBreakPerStudent: boolean,
  autoFillLastPage: boolean,
  overrides: Record<string, LabelStudentOverride> | undefined,
): { pages: RenderedLabelCard[][]; fillerCount: number } {
  const pages: RenderedLabelCard[][] = [];
  let fillerCount = 0;

  const pushFillers = (sheet: RenderedLabelCard[], st: Student) => {
    while (sheet.length > 0 && sheet.length < perPage) {
      fillerCount += 1;
      sheet.push(
        buildStudentCard(st, overrides, { fieldLabel: 'Môn', prefix: '', subject: '', suffix: '', accentHex: '#334155' }, `filler_${st.id}_${fillerCount}`, true),
      );
    }
  };

  if (pageBreakPerStudent) {
    for (const grp of studentGroups) {
      if (grp.cards.length === 0) continue;
      for (let i = 0; i < grp.cards.length; i += perPage) {
        const chunk = grp.cards.slice(i, i + perPage);
        if (autoFillLastPage && i + perPage >= grp.cards.length) pushFillers(chunk, grp.student);
        pages.push(chunk);
      }
    }
  } else {
    const flat: RenderedLabelCard[] = [];
    for (const grp of studentGroups) flat.push(...grp.cards);
    const lastStudent = studentGroups[studentGroups.length - 1]?.student;
    for (let i = 0; i < flat.length; i += perPage) {
      const chunk = flat.slice(i, i + perPage);
      if (autoFillLastPage && lastStudent && i + perPage >= flat.length) pushFillers(chunk, lastStudent);
      pages.push(chunk);
    }
  }

  return { pages, fillerCount };
}

function getCachedQrSvg(card: RenderedLabelCard, qrCache: Map<string, string>, isBw: boolean): string {
  const cacheKey = `${card.studentId}|${isBw ? 'bw' : 'nt'}`;
  const hit = qrCache.get(cacheKey);
  if (hit) return hit;
  const qrUrl = buildStudentQrUrl(card.qrToken);
  const svgUrl = buildQrSvgDataUrl(qrUrl, isBw ? '#0F172A' : '#0F2D52', '#FFFFFF');
  qrCache.set(cacheKey, svgUrl);
  return svgUrl;
}

function renderCardHtml(
  card: RenderedLabelCard,
  input: LabelBatchBuildInput,
  grid: LabelGridSpec,
  qrCache: Map<string, string>,
): string {
  const is3Col = grid.cols === 3;
  const is8Row = grid.rows === 8;
  const showQr = Boolean(input.toggles.showQrBadge);
  const bullet = input.templateId === 'GRID_NOTEBOOK' ? '• ' : '';
  const scaleMod = is3Col ? 0.84 : is8Row ? 0.92 : 1;

  const schoolPt = Number((computeAutoFontPt(card.school, 9.6, is3Col ? 16 : 24, 7.2) * scaleMod).toFixed(2));
  const nameThreshold = showQr ? (is3Col ? 12 : 17) : is3Col ? 15 : 20;
  const namePt = Number((computeAutoFontPt(card.studentName, 10.8, nameThreshold, 7.6) * scaleMod).toFixed(2));
  const subjectCombined = [card.prefix, card.subject, card.suffix].filter(Boolean).join(' ');
  const subjectPt = Number((computeAutoFontPt(subjectCombined, 10.6, is3Col ? 14 : 21, 7.6) * scaleMod).toFixed(2));
  const classLine =
    is8Row && input.toggles.showSchoolYear && input.schoolYear
      ? `${card.schoolClass}  ·  NK: ${input.schoolYear}`
      : card.schoolClass;
  const classPt = Number((computeAutoFontPt(classLine, 9.4, is3Col ? 16 : 24, 7.4) * scaleMod).toFixed(2));

  const subjectInner = subjectCombined
    ? `${card.prefix ? `<span class="sub-prefix">${escapeHtml(card.prefix)}</span>` : ''}${escapeHtml(card.subject)}${card.suffix ? `<span class="sub-suffix">${escapeHtml(card.suffix)}</span>` : ''}`
    : '&nbsp;';

  const rows: string[] = [];
  if (input.toggles.showSchool) {
    rows.push(`<div class="lbl-row"><span class="lbl-key">${bullet}Trường:</span><span class="lbl-val" style="font-size:${schoolPt}pt">${escapeHtml(card.school) || '&nbsp;'}</span></div>`);
  }
  if (input.toggles.showSchoolClass) {
    rows.push(`<div class="lbl-row"><span class="lbl-key">${bullet}Lớp:</span><span class="lbl-val" style="font-size:${classPt}pt;font-weight:700">${escapeHtml(classLine)}</span></div>`);
  }
  rows.push(`<div class="lbl-row"><span class="lbl-key">${bullet}${escapeHtml(card.fieldLabel)}:</span><span class="lbl-val is-subject" style="font-size:${subjectPt}pt">${subjectInner}</span></div>`);
  rows.push(`<div class="lbl-row qr-safe"><span class="lbl-key">${bullet}Tên:</span><span class="lbl-val is-name" style="font-size:${namePt}pt">${escapeHtml(card.studentName)}</span></div>`);
  if (input.toggles.showSchoolYear && !is8Row) {
    rows.push(`<div class="lbl-row qr-safe"><span class="lbl-key">${bullet}Niên khóa:</span><span class="lbl-val" style="font-size:${(9.2 * scaleMod).toFixed(2)}pt;font-weight:600">${escapeHtml(input.schoolYear)}</span></div>`);
  }

  const footerParts: string[] = [];
  if (input.toggles.showCenterClass && card.centerClass) footerParts.push(`Lớp TT: ${card.centerClass}`);
  if (input.toggles.showStudentCode && card.studentCode) footerParts.push(`Mã: ${card.studentCode}`);
  const brandFoot = input.toggles.showCenterBrand ? input.customBrandLine : '';
  const hasFooter = footerParts.length > 0 || Boolean(brandFoot);

  const deco =
    input.templateId === 'NHANTRI_OFFICIAL'
      ? '<div class="navy-strip"></div><div class="nt-crest">NT</div>'
      : input.templateId === 'PASTEL_SUBJECT_COLOR'
        ? '<div class="pastel-top"></div>'
        : input.templateId === 'EXAM_SPECIAL_BADGE'
          ? '<div class="exam-ribbon">CHUYÊN ĐỀ · LUYỆN THI</div>'
          : input.templateId === 'CLASSIC_DOTS'
            ? '<div class="classic-dots-deco">• • •</div>'
            : '';

  const qrHtml = showQr
    ? `<div class="lbl-qr-box"><img src="${getCachedQrSvg(card, qrCache, input.templateId === 'LASER_BW_MINIMAL')}" alt="QR ${escapeHtml(card.studentCode)}" /></div>`
    : '';

  const cropMarks =
    input.cutMode === 'CROP_MARKS'
      ? '<span class="crop-mark cm-tl"></span><span class="crop-mark cm-tr"></span><span class="crop-mark cm-bl"></span><span class="crop-mark cm-br"></span>'
      : '';

  return `<div class="cut-cell">${cropMarks}<div class="lbl-card tpl-${input.templateId}${showQr ? ' has-qr' : ''}" style="--accent:${sanitizeHexColor(card.accentHex, '#b91c1c')}">${deco}<div class="lbl-rows">${rows.join('')}</div>${
    hasFooter
      ? `<div class="lbl-meta-foot"><span>${escapeHtml(brandFoot)}</span><span>${escapeHtml(footerParts.join(' · '))}</span></div>`
      : ''
  }${qrHtml}</div></div>`;
}

export function buildNotebookLabelDocumentHtml(
  pages: RenderedLabelCard[][],
  input: LabelBatchBuildInput,
  pageIndexOnly?: number,
): string {
  const grid = LABEL_GRID_SPECS[input.gridPreset] || LABEL_GRID_SPECS.GRID_2X7;
  const fontStyle: LabelFontStyle = input.fontStyle || 'STANDARD_SANS';
  const ox = sanitizeOffsetMm(input.offsetXMm, 0);
  const oy = sanitizeOffsetMm(input.offsetYMm, 0);
  const targetPages = pageIndexOnly !== undefined ? (pages[pageIndexOnly] ? [pages[pageIndexOnly]] : []) : pages;
  const css = buildNotebookLabelPrintCss(grid, input.templateId, input.cutMode, fontStyle);
  const fontLinks = buildLabelFontHeadLinks(fontStyle);
  const qrCache = new Map<string, string>();

  const sheetsHtml = targetPages
    .map((sheet, idx) => {
      const pageNum = pageIndexOnly !== undefined ? pageIndexOnly + 1 : idx + 1;
      const scissor =
        input.cutMode === 'DASHED_BOX'
          ? `<div class="cut-scissor">✂ Đường cắt A4 (${grid.shortLabel}) · Trang ${pageNum}/${pages.length}${ox || oy ? ` · Bù lề X:${ox >= 0 ? '+' : ''}${ox}mm Y:${oy >= 0 ? '+' : ''}${oy}mm` : ''}</div>`
          : '';
      return `<section class="a4-sheet">${scissor}<div class="a4-sheet-inner" style="--offset-x:${ox}mm;--offset-y:${oy}mm">${sheet.map((c) => renderCardHtml(c, input, grid, qrCache)).join('')}</div></section>`;
    })
    .join('\n');

  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8" /><title>Nhãn Tập & Sách A4 — Trung Tâm Nhân Trí</title>${fontLinks}<style>${css}</style></head><body>${sheetsHtml}</body></html>`;
}

export function buildCalibrationTestPageHtml(
  gridPreset: LabelGridPreset,
  offsetXMm = 0,
  offsetYMm = 0,
): string {
  const grid = LABEL_GRID_SPECS[gridPreset] || LABEL_GRID_SPECS.GRID_2X7;
  const ox = sanitizeOffsetMm(offsetXMm, 0);
  const oy = sanitizeOffsetMm(offsetYMm, 0);
  const css = buildCalibrationTestCss(grid);
  const cells = Array.from({ length: grid.perPage }, (_, idx) => {
    if (idx === 0) {
      return `<div class="cal-cell"><div class="cal-guide"><strong>TỜ IN THỬ CĂN LỀ DECAL (${escapeHtml(grid.shortLabel)})</strong><br/>Bù lề hiện tại: <strong>X = ${ox >= 0 ? '+' : ''}${ox}mm</strong> · <strong>Y = ${oy >= 0 ? '+' : ''}${oy}mm</strong>.<br/>Đặt tờ in thử này lên trên tờ decal A4, soi ngược sáng. Nếu khung bị lệch trái 2mm → nhập Ngang (X) = +2.0mm; lệch lên 1.5mm → nhập Dọc (Y) = +1.5mm.</div></div>`;
    }
    return `<div class="cal-cell"><span class="cal-idx">#${idx + 1}</span><span class="cal-cross">+</span></div>`;
  }).join('');

  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8" /><title>Tờ In Thử Căn Lề Decal A4</title><style>${css}</style></head><body><section class="a4-sheet"><div class="ruler-h ruler-top"></div><div class="ruler-h ruler-bottom"></div><div class="ruler-v ruler-left"></div><div class="ruler-v ruler-right"></div><div class="a4-sheet-inner" style="--offset-x:${ox}mm;--offset-y:${oy}mm">${cells}</div></section></body></html>`;
}

export function buildNotebookLabelBatch(input: LabelBatchBuildInput): NotebookLabelBuildResult {
  const grid = LABEL_GRID_SPECS[input.gridPreset] || LABEL_GRID_SPECS.GRID_2X7;
  const activeStudents = input.mode === 'SINGLE_STUDENT_FULL_SET' ? input.students.slice(0, 1) : input.students;
  const studentGroups: { student: Student; cards: RenderedLabelCard[] }[] = [];

  for (const st of activeStudents) {
    const cards: RenderedLabelCard[] = [];
    if (input.mode === 'BATCH_BLANK_BOOK_LABELS') {
      const count = Math.max(1, Math.min(42, Math.round(input.blankCopiesPerStudent || 14)));
      const customTitle = (input.blankCustomTitle || '').trim();
      const fieldLabel: NotebookFieldLabel = input.blankFieldLabel || 'Sách';
      for (let i = 0; i < count; i += 1) {
        cards.push(buildStudentCard(st, input.studentOverrides, { fieldLabel, prefix: '', subject: customTitle, suffix: '', accentHex: '#1e3a8a' }, `${st.id}_blank_${i}`));
      }
    } else if (input.mode === 'SHARED_EXAM_OUTLINE_BATCH') {
      const count = Math.max(1, Math.min(21, Math.round(input.sharedCopiesPerStudent || 2)));
      const docTitle = (input.sharedDocumentTitle || 'ĐỀ CƯƠNG ÔN TẬP').trim();
      for (let i = 0; i < count; i += 1) {
        cards.push(buildStudentCard(st, input.studentOverrides, { fieldLabel: 'Tài liệu', prefix: '', subject: docTitle, suffix: '', accentHex: '#991b1b' }, `${st.id}_shared_${i}`));
      }
    } else {
      for (const item of input.items) {
        const copies = Math.max(1, Math.min(40, Math.round(item.copies || 1)));
        for (let c = 0; c < copies; c += 1) {
          cards.push(buildStudentCard(st, input.studentOverrides, item, `${st.id}_${item.id}_${c}`));
        }
      }
    }
    studentGroups.push({ student: st, cards });
  }

  const { pages, fillerCount } = paginateCards(
    studentGroups,
    grid.perPage,
    input.toggles.pageBreakPerStudent,
    input.toggles.autoFillLastPage,
    input.studentOverrides,
  );
  const allCards = pages.flat();
  return {
    cards: allCards,
    pages,
    totalStudents: activeStudents.length,
    totalLabels: allCards.length,
    totalPages: pages.length,
    fillerCount,
    fullHtml: buildNotebookLabelDocumentHtml(pages, input),
  };
}
