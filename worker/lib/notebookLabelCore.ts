import type { UserRole } from '../../src/types.ts';

export type NotebookPresetCategory = 'SCHOOL_SET' | 'CENTER_EXTRA' | 'BOOK_BLANK' | 'EXAM_OUTLINE';
export type NotebookEducationLevel = 'CAP_1' | 'CAP_2' | 'CAP_3' | 'ALL';
export type NotebookFieldLabel = 'Tập' | 'Môn' | 'Sách' | 'Tài liệu';
export type LabelTemplateId =
  | 'CLASSIC_DOTS'
  | 'GRID_NOTEBOOK'
  | 'NHANTRI_OFFICIAL'
  | 'LASER_BW_MINIMAL'
  | 'PASTEL_SUBJECT_COLOR'
  | 'EXAM_SPECIAL_BADGE';
export type LabelGridPreset = 'GRID_2X7' | 'GRID_2X8' | 'GRID_3X7';
export type LabelCutMode = 'DASHED_BOX' | 'CROP_MARKS' | 'NONE';
export type LabelFontStyle = 'STANDARD_SANS' | 'HANDWRITING_CLASSIC' | 'SERIF_FORMAL';
export type LabelBatchMode =
  | 'SINGLE_STUDENT_FULL_SET'
  | 'CLASS_BATCH_FULL_SET'
  | 'BATCH_BLANK_BOOK_LABELS'
  | 'SHARED_EXAM_OUTLINE_BATCH';

export interface NotebookLabelItemSpec {
  id: string;
  prefix: string;
  subject: string;
  suffix: string;
  fieldLabel: NotebookFieldLabel;
  copies: number;
  accentHex?: string;
}

export interface NotebookLabelPreset {
  id: string;
  name: string;
  category: NotebookPresetCategory;
  educationLevel: NotebookEducationLevel;
  grades: number[];
  description: string;
  items: NotebookLabelItemSpec[];
  isSystem: boolean;
  sortOrder: number;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotebookLabelSettings {
  id: string;
  schoolYear: string;
  defaultTemplateId: LabelTemplateId;
  defaultGridPreset: LabelGridPreset;
  defaultCutMode: LabelCutMode;
  defaultFontStyle: LabelFontStyle;
  showCenterBrand: boolean;
  showStudentCode: boolean;
  showQrBadge: boolean;
  autoFillLastPage: boolean;
  offsetXMm: number;
  offsetYMm: number;
  customBrandLine: string;
  updatedBy: string;
  updatedAt: string;
}

export const NOTEBOOK_LABEL_READ_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER', 'PARENT', 'STUDENT'];
export const NOTEBOOK_LABEL_WRITE_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER'];

const VALID_CATEGORIES: NotebookPresetCategory[] = ['SCHOOL_SET', 'CENTER_EXTRA', 'BOOK_BLANK', 'EXAM_OUTLINE'];
const VALID_LEVELS: NotebookEducationLevel[] = ['CAP_1', 'CAP_2', 'CAP_3', 'ALL'];
const VALID_FIELD_LABELS: NotebookFieldLabel[] = ['Tập', 'Môn', 'Sách', 'Tài liệu'];
const VALID_TEMPLATES: LabelTemplateId[] = ['CLASSIC_DOTS', 'GRID_NOTEBOOK', 'NHANTRI_OFFICIAL', 'LASER_BW_MINIMAL', 'PASTEL_SUBJECT_COLOR', 'EXAM_SPECIAL_BADGE'];
const VALID_GRIDS: LabelGridPreset[] = ['GRID_2X7', 'GRID_2X8', 'GRID_3X7'];
const VALID_CUTS: LabelCutMode[] = ['DASHED_BOX', 'CROP_MARKS', 'NONE'];
const VALID_FONTS: LabelFontStyle[] = ['STANDARD_SANS', 'HANDWRITING_CLASSIC', 'SERIF_FORMAL'];

export function computeDefaultSchoolYear(now: Date = new Date()): string {
  const year = now.getFullYear();
  return now.getMonth() + 1 >= 6 ? `${year} - ${year + 1}` : `${year - 1} - ${year}`;
}

export function buildDefaultNotebookLabelSettings(): NotebookLabelSettings {
  return {
    id: 'default',
    schoolYear: computeDefaultSchoolYear(),
    defaultTemplateId: 'CLASSIC_DOTS',
    defaultGridPreset: 'GRID_2X7',
    defaultCutMode: 'DASHED_BOX',
    defaultFontStyle: 'STANDARD_SANS',
    showCenterBrand: false,
    showStudentCode: false,
    showQrBadge: false,
    autoFillLastPage: true,
    offsetXMm: 0,
    offsetYMm: 0,
    customBrandLine: 'Trung Tâm Nhân Trí · Long Xuyên',
    updatedBy: 'system',
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeLabelText(value: unknown, maxLen: number): string {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function sanitizeHexColor(value: unknown, fallback = '#b91c1c'): string {
  const raw = String(value ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : fallback;
}

export function sanitizeCategory(value: unknown): NotebookPresetCategory {
  const up = String(value ?? '').trim().toUpperCase() as NotebookPresetCategory;
  return VALID_CATEGORIES.includes(up) ? up : 'SCHOOL_SET';
}

export function sanitizeEducationLevel(value: unknown): NotebookEducationLevel {
  const up = String(value ?? '').trim().toUpperCase() as NotebookEducationLevel;
  return VALID_LEVELS.includes(up) ? up : 'CAP_2';
}

export function sanitizeTemplateId(value: unknown): LabelTemplateId {
  const up = String(value ?? '').trim().toUpperCase() as LabelTemplateId;
  return VALID_TEMPLATES.includes(up) ? up : 'CLASSIC_DOTS';
}

export function sanitizeGridPreset(value: unknown): LabelGridPreset {
  const up = String(value ?? '').trim().toUpperCase() as LabelGridPreset;
  return VALID_GRIDS.includes(up) ? up : 'GRID_2X7';
}

export function sanitizeCutMode(value: unknown): LabelCutMode {
  const up = String(value ?? '').trim().toUpperCase() as LabelCutMode;
  return VALID_CUTS.includes(up) ? up : 'DASHED_BOX';
}

export function sanitizeFontStyle(value: unknown): LabelFontStyle {
  const up = String(value ?? '').trim().toUpperCase() as LabelFontStyle;
  return VALID_FONTS.includes(up) ? up : 'STANDARD_SANS';
}

export function sanitizeOffsetMm(value: unknown, fallback = 0): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(-8, Math.min(8, n));
  return Math.round(clamped * 2) / 2;
}

export function sanitizeGradesArray(raw: unknown): number[] {
  const arr = Array.isArray(raw) ? raw : [];
  const clean = Array.from(new Set(arr.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 12))).sort((a, b) => a - b);
  return clean.length > 0 ? clean : [6, 7, 8, 9];
}

export function sanitizeLabelItems(raw: unknown): NotebookLabelItemSpec[] {
  const arr = Array.isArray(raw) ? raw : [];
  const out: NotebookLabelItemSpec[] = [];
  for (let i = 0; i < Math.min(arr.length, 60); i += 1) {
    const it = (arr[i] || {}) as Record<string, unknown>;
    const rawLabel = sanitizeLabelText(it.fieldLabel, 20) as NotebookFieldLabel;
    const fieldLabel: NotebookFieldLabel = VALID_FIELD_LABELS.includes(rawLabel) ? rawLabel : 'Tập';
    const rawCopies = Number(it.copies);
    const copies = Number.isFinite(rawCopies) ? Math.max(1, Math.min(40, Math.round(rawCopies))) : 1;
    const rawId = sanitizeLabelText(it.id, 48).replace(/[^a-zA-Z0-9_-]/g, '');
    out.push({
      id: rawId || `item_${i + 1}`,
      prefix: sanitizeLabelText(it.prefix, 40),
      subject: sanitizeLabelText(it.subject, 80),
      suffix: sanitizeLabelText(it.suffix, 32),
      fieldLabel,
      copies,
      accentHex: it.accentHex ? sanitizeHexColor(it.accentHex, '#b91c1c') : undefined,
    });
  }
  return out;
}

export function sanitizePresetInput(
  raw: Record<string, unknown>,
  fallback?: Partial<NotebookLabelPreset>,
): Omit<NotebookLabelPreset, 'id' | 'isSystem' | 'createdAt' | 'updatedAt' | 'updatedBy'> {
  const name = sanitizeLabelText(raw.name ?? fallback?.name, 120);
  const category = raw.category !== undefined ? sanitizeCategory(raw.category) : fallback?.category || 'SCHOOL_SET';
  const educationLevel = raw.educationLevel !== undefined ? sanitizeEducationLevel(raw.educationLevel) : fallback?.educationLevel || 'CAP_2';
  const grades = raw.grades !== undefined ? sanitizeGradesArray(raw.grades) : fallback?.grades || [6, 7, 8, 9];
  const description = sanitizeLabelText(raw.description ?? fallback?.description ?? '', 260);
  const items = raw.items !== undefined ? sanitizeLabelItems(raw.items) : fallback?.items || [];
  const rawSort = Number(raw.sortOrder ?? fallback?.sortOrder ?? 100);
  const sortOrder = Number.isFinite(rawSort) ? Math.max(1, Math.min(9999, Math.round(rawSort))) : 100;
  return { name, category, educationLevel, grades, description, items, sortOrder };
}

export function sanitizeSettingsInput(
  raw: Record<string, unknown>,
  current: NotebookLabelSettings,
): Omit<NotebookLabelSettings, 'id' | 'updatedBy' | 'updatedAt'> {
  return {
    schoolYear: sanitizeLabelText(raw.schoolYear ?? current.schoolYear, 32) || computeDefaultSchoolYear(),
    defaultTemplateId: raw.defaultTemplateId !== undefined ? sanitizeTemplateId(raw.defaultTemplateId) : current.defaultTemplateId,
    defaultGridPreset: raw.defaultGridPreset !== undefined ? sanitizeGridPreset(raw.defaultGridPreset) : current.defaultGridPreset,
    defaultCutMode: raw.defaultCutMode !== undefined ? sanitizeCutMode(raw.defaultCutMode) : current.defaultCutMode,
    defaultFontStyle: raw.defaultFontStyle !== undefined ? sanitizeFontStyle(raw.defaultFontStyle) : current.defaultFontStyle,
    showCenterBrand: raw.showCenterBrand !== undefined ? Boolean(raw.showCenterBrand) : current.showCenterBrand,
    showStudentCode: raw.showStudentCode !== undefined ? Boolean(raw.showStudentCode) : current.showStudentCode,
    showQrBadge: raw.showQrBadge !== undefined ? Boolean(raw.showQrBadge) : current.showQrBadge,
    autoFillLastPage: raw.autoFillLastPage !== undefined ? Boolean(raw.autoFillLastPage) : current.autoFillLastPage,
    offsetXMm: raw.offsetXMm !== undefined ? sanitizeOffsetMm(raw.offsetXMm, current.offsetXMm) : current.offsetXMm,
    offsetYMm: raw.offsetYMm !== undefined ? sanitizeOffsetMm(raw.offsetYMm, current.offsetYMm) : current.offsetYMm,
    customBrandLine: sanitizeLabelText(raw.customBrandLine ?? current.customBrandLine, 120) || 'Trung Tâm Nhân Trí · Long Xuyên',
  };
}

function mkItem(
  id: string,
  prefix: string,
  subject: string,
  suffix = '',
  fieldLabel: NotebookFieldLabel = 'Tập',
  copies = 1,
  accentHex?: string,
): NotebookLabelItemSpec {
  return { id, prefix, subject, suffix, fieldLabel, copies, accentHex };
}

function buildThcsItems(mathMain: string): NotebookLabelItemSpec[] {
  return [
    mkItem('math-bh-1', 'Bài học', mathMain, '(1)', 'Tập', 1, '#1d4ed8'),
    mkItem('math-bh-2', 'Bài học', mathMain, '(2)', 'Tập', 1, '#1d4ed8'),
    mkItem('math-bt-1', 'Bài tập', mathMain, '(1)', 'Tập', 1, '#1d4ed8'),
    mkItem('math-bt-2', 'Bài tập', mathMain, '(2)', 'Tập', 1, '#1d4ed8'),
    mkItem('geom-bh-1', 'Bài học', 'HÌNH HỌC', '(1)', 'Tập', 1, '#0369a1'),
    mkItem('geom-bh-2', 'Bài học', 'HÌNH HỌC', '(2)', 'Tập', 1, '#0369a1'),
    mkItem('geom-bt-1', 'Bài tập', 'HÌNH HỌC', '(1)', 'Tập', 1, '#0369a1'),
    mkItem('van-bh-1', 'Bài học', 'NGỮ VĂN', '(1)', 'Tập', 1, '#be123c'),
    mkItem('van-bh-2', 'Bài học', 'NGỮ VĂN', '(2)', 'Tập', 1, '#be123c'),
    mkItem('van-bs', 'Bài soạn', 'NGỮ VĂN', '', 'Tập', 1, '#be123c'),
    mkItem('eng-bh-1', 'Bài học', 'ANH VĂN', '(1)', 'Tập', 1, '#6d28d9'),
    mkItem('eng-bt-1', 'Bài tập', 'ANH VĂN', '(1)', 'Tập', 1, '#6d28d9'),
    mkItem('khtn-1', 'Bài học', 'KHTN (Lí - Hóa - Sinh)', '(1)', 'Tập', 1, '#047857'),
    mkItem('khtn-2', 'Bài học', 'KHTN (Lí - Hóa - Sinh)', '(2)', 'Tập', 1, '#047857'),
    mkItem('lsdl', 'Bài học', 'LỊCH SỬ & ĐỊA LÍ', '', 'Tập', 1, '#b45309'),
    mkItem('gdcd', 'Bài học', 'GDCD', '', 'Tập', 1, '#b45309'),
    mkItem('tinhoc', 'Bài học', 'TIN HỌC', '', 'Tập', 1, '#0f766e'),
    mkItem('congnghe', 'Bài học', 'CÔNG NGHỆ', '', 'Tập', 1, '#475569'),
    mkItem('amnhac', 'Bài học', 'ÂM NHẠC', '', 'Tập', 1, '#c026d3'),
    mkItem('mithuat', 'Bài học', 'MĨ THUẬT', '', 'Tập', 1, '#ea580c'),
    mkItem('shcn', 'Sinh hoạt', 'CHỦ NHIỆM', '', 'Tập', 1, '#334155'),
  ];
}

export function buildDefaultNotebookLabelPresets(): NotebookLabelPreset[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'sys-thcs-school-full',
      name: 'Trọn bộ Tập Chính khóa THCS (Lý Thường Kiệt / GDPT 2018)',
      category: 'SCHOOL_SET',
      educationLevel: 'CAP_2',
      grades: [6, 7, 8, 9],
      description: 'Đầy đủ 21 nhãn tập chính khóa THCS (khớp 1,5 trang 2×7 hoặc 1 trang 3×7).',
      items: buildThcsItems('ĐẠI SỐ'),
      isSystem: true,
      sortOrder: 10,
      updatedBy: 'system',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sys-thcs-school-k6',
      name: 'Tập Chính khóa Khối 6 (Số học + Hình học)',
      category: 'SCHOOL_SET',
      educationLevel: 'CAP_2',
      grades: [6],
      description: 'Chuẩn thực tế Khối 6 (thay Đại số bằng Số học theo chuẩn THCS Lý Thường Kiệt).',
      items: buildThcsItems('SỐ HỌC'),
      isSystem: true,
      sortOrder: 20,
      updatedBy: 'system',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sys-center-extra-thcs',
      name: 'Bộ Tập Học Thêm & Chuyên Đề Nhân Trí (THCS)',
      category: 'CENTER_EXTRA',
      educationLevel: 'CAP_2',
      grades: [6, 7, 8, 9],
      description: '9 nhãn tập học thêm & chuyên đề Toán, Văn, Anh, KHTN và Sổ Dò bài Nhân Trí.',
      items: [
        mkItem('nt-ds', 'Học thêm', 'ĐẠI SỐ', '', 'Tập', 1, '#1e3a8a'),
        mkItem('nt-hh', 'Học thêm', 'HÌNH HỌC', '', 'Tập', 1, '#0369a1'),
        mkItem('nt-cdds', 'Chuyên đề', 'ĐẠI SỐ', '', 'Tập', 1, '#1d4ed8'),
        mkItem('nt-cdhh', 'Chuyên đề', 'HÌNH HỌC', '', 'Tập', 1, '#0284c7'),
        mkItem('nt-van', 'Học thêm', 'NGỮ VĂN', '', 'Tập', 1, '#be123c'),
        mkItem('nt-anh', 'Học thêm', 'ANH VĂN', '', 'Tập', 1, '#6d28d9'),
        mkItem('nt-cdanh', 'Chuyên đề', 'ANH VĂN', '', 'Tập', 1, '#7c3aed'),
        mkItem('nt-khtn', 'Học thêm', 'KHTN (Lý - Hóa - Sinh)', '', 'Tập', 1, '#047857'),
        mkItem('nt-dobai', 'Sổ', 'DÒ BÀI & SOẠN BÀI NHÂN TRÍ', '', 'Tập', 1, '#b45309'),
      ],
      isSystem: true,
      sortOrder: 30,
      updatedBy: 'system',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sys-thpt-school-full',
      name: 'Trọn bộ Tập Chính khóa & Chuyên đề THPT',
      category: 'SCHOOL_SET',
      educationLevel: 'CAP_3',
      grades: [10, 11, 12],
      description: 'Tròn đúng 14 nhãn/em (1 tờ A4 chuẩn 2×7) cho học sinh Khối 10–12.',
      items: [
        mkItem('thpt-toan-bh', 'Bài học', 'TOÁN (Đại số & Giải tích)', '', 'Tập', 1, '#1d4ed8'),
        mkItem('thpt-toan-bt', 'Bài tập', 'TOÁN', '', 'Tập', 1, '#1d4ed8'),
        mkItem('thpt-hh', 'Bài học', 'HÌNH HỌC', '', 'Tập', 1, '#0369a1'),
        mkItem('thpt-van', 'Bài học', 'NGỮ VĂN', '', 'Tập', 1, '#be123c'),
        mkItem('thpt-anh', 'Bài học', 'TIẾNG ANH', '', 'Tập', 1, '#6d28d9'),
        mkItem('thpt-cdanh', 'Chuyên đề', 'TIẾNG ANH', '', 'Tập', 1, '#7c3aed'),
        mkItem('thpt-ly', 'Bài học', 'VẬT LÍ', '', 'Tập', 1, '#047857'),
        mkItem('thpt-hoa', 'Bài học', 'HÓA HỌC', '', 'Tập', 1, '#059669'),
        mkItem('thpt-sinh', 'Bài học', 'SINH HỌC', '', 'Tập', 1, '#15803d'),
        mkItem('thpt-su', 'Bài học', 'LỊCH SỬ', '', 'Tập', 1, '#b45309'),
        mkItem('thpt-dia', 'Bài học', 'ĐỊA LÍ', '', 'Tập', 1, '#d97706'),
        mkItem('thpt-gdktpl', 'Bài học', 'GDKT & PL', '', 'Tập', 1, '#92400e'),
        mkItem('thpt-tin', 'Bài học', 'TIN HỌC', '', 'Tập', 1, '#0f766e'),
        mkItem('thpt-onthi', 'Tập Ôn thi', 'TN THPT / ĐGNL', '', 'Tập', 1, '#991b1b'),
      ],
      isSystem: true,
      sortOrder: 40,
      updatedBy: 'system',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sys-tieu-hoc-full',
      name: 'Trọn bộ Tập Tiểu học (Khối 1–5)',
      category: 'SCHOOL_SET',
      educationLevel: 'CAP_1',
      grades: [1, 2, 3, 4, 5],
      description: '12 nhãn tập Tiểu học: Toán, Tiếng Việt, Chính tả, Luyện chữ, Tiếng Anh, Sổ báo bài.',
      items: [
        mkItem('th-toan-1', 'Tập', 'TOÁN', '(1)', 'Tập', 1, '#1d4ed8'),
        mkItem('th-toan-2', 'Tập', 'TOÁN', '(2)', 'Tập', 1, '#1d4ed8'),
        mkItem('th-tv-1', 'Tập', 'TIẾNG VIỆT', '(1)', 'Tập', 1, '#be123c'),
        mkItem('th-tv-2', 'Tập', 'TIẾNG VIỆT', '(2)', 'Tập', 1, '#be123c'),
        mkItem('th-ct', 'Tập', 'CHÍNH TẢ', '', 'Tập', 1, '#db2777'),
        mkItem('th-tlv', 'Tập', 'TẬP LÀM VĂN', '', 'Tập', 1, '#e11d48'),
        mkItem('th-lc', 'Tập', 'LUYỆN CHỮ', '', 'Tập', 1, '#9333ea'),
        mkItem('th-ta', 'Tập', 'TIẾNG ANH', '', 'Tập', 1, '#6d28d9'),
        mkItem('th-tnxh', 'Tập', 'TỰ NHIÊN & XÃ HỘI / KHOA HỌC', '', 'Tập', 1, '#047857'),
        mkItem('th-tin', 'Tập', 'TIN HỌC', '', 'Tập', 1, '#0f766e'),
        mkItem('th-dd', 'Tập', 'ĐẠO ĐỨC', '', 'Tập', 1, '#b45309'),
        mkItem('th-sbb', 'Tập', 'SỔ BÁO BÀI', '', 'Tập', 1, '#1e3a8a'),
      ],
      isSystem: true,
      sortOrder: 50,
      updatedBy: 'system',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sys-book-blank-14',
      name: 'Bộ Nhãn Dán Sách Giáo Khoa (Để trống môn — 14 nhãn/em)',
      category: 'BOOK_BLANK',
      educationLevel: 'ALL',
      grades: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      description: 'In tròn 1 tờ A4 (14 nhãn) dán sách giáo khoa/bài tập, để trống dòng Sách viết tay.',
      items: [mkItem('book-blank', '', '', '', 'Sách', 14, '#1e3a8a')],
      isSystem: true,
      sortOrder: 60,
      updatedBy: 'system',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sys-exam-outline-ts10',
      name: 'Nhãn Đề Cương & Luyện Thi Tuyển Sinh 10',
      category: 'EXAM_OUTLINE',
      educationLevel: 'CAP_2',
      grades: [9],
      description: '7 nhãn đề cương HK1/HK2 & luyện thi Tuyển sinh 10 Toán - Văn - Anh.',
      items: [
        mkItem('dc-toan-1', 'Đề cương', 'TOÁN HK1', '', 'Tài liệu', 1, '#1d4ed8'),
        mkItem('dc-toan-2', 'Đề cương', 'TOÁN HK2', '', 'Tài liệu', 1, '#1d4ed8'),
        mkItem('dc-van', 'Đề cương', 'NGỮ VĂN', '', 'Tài liệu', 1, '#be123c'),
        mkItem('dc-anh', 'Đề cương', 'ANH VĂN', '', 'Tài liệu', 1, '#6d28d9'),
        mkItem('ts10-toan', 'Tuyển sinh 10', 'TOÁN', '', 'Tài liệu', 1, '#b91c1c'),
        mkItem('ts10-van', 'Tuyển sinh 10', 'NGỮ VĂN', '', 'Tài liệu', 1, '#b91c1c'),
        mkItem('ts10-anh', 'Tuyển sinh 10', 'ANH VĂN', '', 'Tài liệu', 1, '#b91c1c'),
      ],
      isSystem: true,
      sortOrder: 70,
      updatedBy: 'system',
      createdAt: now,
      updatedAt: now,
    },
  ];
}
