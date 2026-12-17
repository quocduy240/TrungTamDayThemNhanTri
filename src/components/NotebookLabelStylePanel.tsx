import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Printer, QrCode, RotateCcw, Save, SlidersHorizontal, Type } from 'lucide-react';
import {
  sanitizeOffsetMm,
  type LabelCutMode,
  type LabelFontStyle,
  type LabelGridPreset,
  type LabelTemplateId,
} from '../../worker/lib/notebookLabelCore';
import {
  LABEL_FONT_OPTIONS,
  LABEL_GRID_SPECS,
  LABEL_TEMPLATE_META,
  type LabelFieldToggles,
} from '../lib/notebookLabelEngine';

export interface NotebookLabelStylePanelProps {
  templateId: LabelTemplateId;
  gridPreset: LabelGridPreset;
  cutMode: LabelCutMode;
  fontStyle: LabelFontStyle;
  offsetXMm: number;
  offsetYMm: number;
  schoolYear: string;
  customBrandLine: string;
  toggles: LabelFieldToggles;
  canManagePresets: boolean;
  savingSettings: boolean;
  onChangeTemplateId: (id: LabelTemplateId) => void;
  onChangeGridPreset: (id: LabelGridPreset) => void;
  onChangeCutMode: (mode: LabelCutMode) => void;
  onChangeFontStyle: (style: LabelFontStyle) => void;
  onChangeOffsetX: (val: number) => void;
  onChangeOffsetY: (val: number) => void;
  onChangeSchoolYear: (val: string) => void;
  onChangeCustomBrandLine: (val: string) => void;
  onToggleField: (key: keyof LabelFieldToggles, val: boolean) => void;
  onPrintCalibrationPage: () => void;
  onSaveDefaultSettings: () => void;
}

export const NotebookLabelStylePanel: React.FC<NotebookLabelStylePanelProps> = ({
  templateId,
  gridPreset,
  cutMode,
  fontStyle,
  offsetXMm,
  offsetYMm,
  schoolYear,
  customBrandLine,
  toggles,
  canManagePresets,
  savingSettings,
  onChangeTemplateId,
  onChangeGridPreset,
  onChangeCutMode,
  onChangeFontStyle,
  onChangeOffsetX,
  onChangeOffsetY,
  onChangeSchoolYear,
  onChangeCustomBrandLine,
  onToggleField,
  onPrintCalibrationPage,
  onSaveDefaultSettings,
}) => {
  const [showCalibration, setShowCalibration] = useState(false);
  const activeFontMeta = LABEL_FONT_OPTIONS.find((f) => f.id === fontStyle) || LABEL_FONT_OPTIONS[0];
  const hasOffset = offsetXMm !== 0 || offsetYMm !== 0;

  return (
    <div className="space-y-3 pt-3 border-t border-slate-100">
      <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
        Bước 3 · Mẫu thiết kế, Phông chữ, QR &amp; Căn lề A4
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        {LABEL_TEMPLATE_META.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => onChangeTemplateId(tpl.id)}
            className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
              templateId === tpl.id
                ? 'border-blue-900 ring-2 ring-blue-900/20 bg-blue-50/40'
                : 'border-slate-200 hover:border-slate-300 bg-white'
            }`}
          >
            <div
              className="h-5 rounded mb-1.5 border flex items-center justify-between px-1.5"
              style={{ backgroundColor: tpl.swatchBg, borderColor: tpl.swatchBorder }}
            >
              <span className="w-6 h-1.5 rounded-full" style={{ backgroundColor: tpl.swatchAccent }} />
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tpl.swatchBorder }} />
            </div>
            <p className="text-[11px] font-extrabold text-slate-900 leading-tight">{tpl.name}</p>
            <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{tpl.tagline}</p>
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[11px] font-bold text-slate-700 inline-flex items-center gap-1">
            <Type className="w-3.5 h-3.5 text-blue-900" />
            <span>Kiểu phông chữ nội dung</span>
          </label>
          <span className="text-[10px] text-slate-500 truncate">{activeFontMeta.hint}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {LABEL_FONT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeFontStyle(opt.id)}
              className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                fontStyle === opt.id
                  ? 'bg-blue-900 text-white border-blue-900'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {opt.shortLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="text-[11px] font-bold text-slate-600 block mb-1">Niên khóa</label>
          <input
            type="text"
            value={schoolYear}
            onChange={(e) => onChangeSchoolYear(e.target.value)}
            className="w-full min-h-[38px] px-2.5 text-xs font-bold border border-slate-300 rounded-xl"
          />
        </div>
        <div>
          <label className="text-[11px] font-bold text-slate-600 block mb-1">Khổ lưới A4</label>
          <select
            value={gridPreset}
            onChange={(e) => onChangeGridPreset(e.target.value as LabelGridPreset)}
            className="w-full min-h-[38px] px-2 text-xs font-bold border border-slate-300 rounded-xl bg-white"
          >
            {(Object.keys(LABEL_GRID_SPECS) as LabelGridPreset[]).map((k) => (
              <option key={k} value={k}>{LABEL_GRID_SPECS[k].shortLabel}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[11px] font-bold text-slate-600 block mb-1">Đường cắt</label>
          <select
            value={cutMode}
            onChange={(e) => onChangeCutMode(e.target.value as LabelCutMode)}
            className="w-full min-h-[38px] px-2 text-xs font-bold border border-slate-300 rounded-xl bg-white"
          >
            <option value="DASHED_BOX">Nét đứt kéo</option>
            <option value="CROP_MARKS">Dấu góc (+)</option>
            <option value="NONE">Không viền</option>
          </select>
        </div>
      </div>

      <label
        className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
          toggles.showQrBadge
            ? 'bg-blue-50/80 border-blue-300'
            : 'bg-slate-50 border-slate-200 hover:border-slate-300'
        }`}
      >
        <input
          type="checkbox"
          checked={toggles.showQrBadge}
          onChange={(e) => onToggleField('showQrBadge', e.target.checked)}
          className="w-4 h-4 mt-0.5 text-blue-900 shrink-0"
        />
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
            <QrCode className="w-3.5 h-3.5 text-blue-900 shrink-0" />
            <span>Gắn mã QR quét bìa tập (vector SVG 10.5mm)</span>
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
            Giáo viên dùng Camera QR điểm danh ngay trên bìa vở hoặc mở nhanh hồ sơ học sinh khi thu bài.
          </p>
        </div>
      </label>

      <div className="grid grid-cols-2 gap-1.5 text-xs">
        {(
          [
            ['showSchool', 'Hiện Trường học'],
            ['showSchoolClass', 'Hiện Lớp trường'],
            ['showSchoolYear', 'Hiện Niên khóa'],
            ['showCenterClass', 'Hiện Lớp Trung tâm'],
            ['showStudentCode', 'Hiện Mã HS (NT26...)'],
            ['showCenterBrand', 'In dòng Nhân Trí'],
            ['autoFillLastPage', 'Lấp ô trống trang cuối'],
            ['pageBreakPerStudent', 'Ngắt tờ A4 từng HS'],
          ] as const
        ).map(([key, label]) => (
          <label
            key={key}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer"
          >
            <input
              type="checkbox"
              checked={toggles[key]}
              onChange={(e) => onToggleField(key, e.target.checked)}
              className="w-3.5 h-3.5 text-blue-900"
            />
            <span className="font-semibold text-slate-700 text-[11px]">{label}</span>
          </label>
        ))}
      </div>

      {toggles.showCenterBrand && (
        <input
          type="text"
          value={customBrandLine}
          onChange={(e) => onChangeCustomBrandLine(e.target.value)}
          placeholder="Dòng thương hiệu nhỏ cuối nhãn..."
          className="w-full min-h-[38px] px-3 text-xs border border-slate-300 rounded-xl"
        />
      )}

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowCalibration((v) => !v)}
          className="w-full min-h-[40px] px-3 flex items-center justify-between gap-2 text-xs font-bold text-slate-800 hover:bg-slate-100/80 cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-900" />
            <span>Căn lề máy in Decal (±mm)</span>
            {hasOffset && (
              <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 text-[10px] font-mono-num font-extrabold">
                X:{offsetXMm >= 0 ? '+' : ''}{offsetXMm} · Y:{offsetYMm >= 0 ? '+' : ''}{offsetYMm}
              </span>
            )}
          </span>
          {showCalibration ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
        </button>

        {showCalibration && (
          <div className="px-3 pb-3 pt-2 border-t border-slate-200 space-y-2.5 bg-white">
            <p className="text-[11px] text-slate-600 leading-snug">
              Dịch toàn bộ khung in theo trục ngang/dọc (-8mm đến +8mm, bước 0.5mm) để khớp khuôn giấy decal bế sẵn Tomy/A4.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-slate-200 p-2 bg-slate-50">
                <p className="text-[11px] font-bold text-slate-700 mb-1.5">Dịch Ngang X (Trái / Phải)</p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeOffsetX(sanitizeOffsetMm(offsetXMm - 0.5, 0))}
                    className="min-h-[34px] px-2 rounded-lg bg-white border border-slate-300 text-xs font-extrabold hover:bg-slate-100 cursor-pointer"
                  >
                    -0.5
                  </button>
                  <span className="flex-1 text-center font-mono-num text-xs font-extrabold text-blue-900">
                    {offsetXMm >= 0 ? '+' : ''}{offsetXMm.toFixed(1)}mm
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeOffsetX(sanitizeOffsetMm(offsetXMm + 0.5, 0))}
                    className="min-h-[34px] px-2 rounded-lg bg-white border border-slate-300 text-xs font-extrabold hover:bg-slate-100 cursor-pointer"
                  >
                    +0.5
                  </button>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-2 bg-slate-50">
                <p className="text-[11px] font-bold text-slate-700 mb-1.5">Dịch Dọc Y (Lên / Xuống)</p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeOffsetY(sanitizeOffsetMm(offsetYMm - 0.5, 0))}
                    className="min-h-[34px] px-2 rounded-lg bg-white border border-slate-300 text-xs font-extrabold hover:bg-slate-100 cursor-pointer"
                  >
                    -0.5
                  </button>
                  <span className="flex-1 text-center font-mono-num text-xs font-extrabold text-blue-900">
                    {offsetYMm >= 0 ? '+' : ''}{offsetYMm.toFixed(1)}mm
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeOffsetY(sanitizeOffsetMm(offsetYMm + 0.5, 0))}
                    className="min-h-[34px] px-2 rounded-lg bg-white border border-slate-300 text-xs font-extrabold hover:bg-slate-100 cursor-pointer"
                  >
                    +0.5
                  </button>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onPrintCalibrationPage}
                className="flex-1 min-h-[38px] px-3 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>In thử 1 tờ căn lề</span>
              </button>
              {hasOffset && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeOffsetX(0);
                    onChangeOffsetY(0);
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Về 0</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {canManagePresets && (
        <button
          type="button"
          disabled={savingSettings}
          onClick={onSaveDefaultSettings}
          className="w-full min-h-[40px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{savingSettings ? 'Đang lưu...' : 'Lưu làm cấu hình mặc định'}</span>
        </button>
      )}
    </div>
  );
};
