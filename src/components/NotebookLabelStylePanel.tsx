import React from 'react';
import { Save } from 'lucide-react';
import type {
  LabelCutMode,
  LabelGridPreset,
  LabelTemplateId,
} from '../../worker/lib/notebookLabelCore';
import {
  LABEL_GRID_SPECS,
  LABEL_TEMPLATE_META,
  type LabelFieldToggles,
} from '../lib/notebookLabelEngine';

export interface NotebookLabelStylePanelProps {
  templateId: LabelTemplateId;
  gridPreset: LabelGridPreset;
  cutMode: LabelCutMode;
  schoolYear: string;
  customBrandLine: string;
  toggles: LabelFieldToggles;
  canManagePresets: boolean;
  savingSettings: boolean;
  onChangeTemplateId: (id: LabelTemplateId) => void;
  onChangeGridPreset: (id: LabelGridPreset) => void;
  onChangeCutMode: (mode: LabelCutMode) => void;
  onChangeSchoolYear: (val: string) => void;
  onChangeCustomBrandLine: (val: string) => void;
  onToggleField: (key: keyof LabelFieldToggles, val: boolean) => void;
  onSaveDefaultSettings: () => void;
}

export const NotebookLabelStylePanel: React.FC<NotebookLabelStylePanelProps> = ({
  templateId,
  gridPreset,
  cutMode,
  schoolYear,
  customBrandLine,
  toggles,
  canManagePresets,
  savingSettings,
  onChangeTemplateId,
  onChangeGridPreset,
  onChangeCutMode,
  onChangeSchoolYear,
  onChangeCustomBrandLine,
  onToggleField,
  onSaveDefaultSettings,
}) => {
  return (
    <div className="space-y-3 pt-3 border-t border-slate-100">
      <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
        Bước 3 · Mẫu thiết kế, Khổ lưới A4 &amp; Niên khóa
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
