import React from 'react';
import { AlertTriangle, Search, Tag } from 'lucide-react';
import type { Student } from '../types';
import type { LabelBatchMode } from '../../worker/lib/notebookLabelCore';
import type { LabelStudentOverride } from '../lib/notebookLabelEngine';

export interface NotebookLabelStudentPickerProps {
  mode: LabelBatchMode;
  selectedIds: string[];
  filteredStudents: Student[];
  selectedStudentsCount: number;
  missingDataStudents: Student[];
  studentOverrides: Record<string, LabelStudentOverride>;
  savingStudentId: string | null;
  searchTerm: string;
  centerClassFilter: string;
  schoolFilter: string;
  gradeFilter: string;
  uniqueCenterClasses: string[];
  uniqueSchools: string[];
  uniqueGrades: number[];
  onChangeMode: (next: LabelBatchMode) => void;
  onChangeSearch: (val: string) => void;
  onChangeCenterClass: (val: string) => void;
  onChangeSchool: (val: string) => void;
  onChangeGrade: (val: string) => void;
  onTogglePickFiltered: () => void;
  onToggleStudent: (id: string) => void;
  onChangeOverride: (studentId: string, patch: Partial<LabelStudentOverride>) => void;
  onPersistStudentFix: (st: Student) => void;
}

const BATCH_MODE_OPTIONS: { id: LabelBatchMode; label: string; desc: string }[] = [
  { id: 'SINGLE_STUDENT_FULL_SET', label: '1 HS · Trọn bộ môn', desc: 'In đầy đủ các môn theo khối cho 1 em' },
  { id: 'CLASS_BATCH_FULL_SET', label: 'Cả lớp · Hàng loạt', desc: 'In nối tiếp hoặc tách tờ A4 cho nhiều em' },
  { id: 'BATCH_BLANK_BOOK_LABELS', label: 'Nhãn Sách để trống', desc: 'In sẵn Trường/Lớp/Tên, chừa trống dòng Sách' },
  { id: 'SHARED_EXAM_OUTLINE_BATCH', label: 'Đề cương / Chuyên đề', desc: '1 tiêu đề tài liệu chung cho nhiều HS' },
];

export const NotebookLabelStudentPicker: React.FC<NotebookLabelStudentPickerProps> = ({
  mode,
  selectedIds,
  filteredStudents,
  selectedStudentsCount,
  missingDataStudents,
  studentOverrides,
  savingStudentId,
  searchTerm,
  centerClassFilter,
  schoolFilter,
  gradeFilter,
  uniqueCenterClasses,
  uniqueSchools,
  uniqueGrades,
  onChangeMode,
  onChangeSearch,
  onChangeCenterClass,
  onChangeSchool,
  onChangeGrade,
  onTogglePickFiltered,
  onToggleStudent,
  onChangeOverride,
  onPersistStudentFix,
}) => {
  return (
    <div className="space-y-2.5">
      <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
        <Tag className="w-3.5 h-3.5 text-blue-900" />
        <span>Bước 1 · Chế độ in &amp; Chọn học sinh ({selectedStudentsCount} em)</span>
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {BATCH_MODE_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChangeMode(opt.id)}
            className={`p-2 rounded-xl border text-left transition-colors cursor-pointer ${
              mode === opt.id
                ? 'bg-blue-900 text-white border-blue-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
            }`}
          >
            <p className="text-xs font-extrabold leading-tight">{opt.label}</p>
            <p className={`text-[10px] mt-0.5 ${mode === opt.id ? 'text-blue-100' : 'text-slate-500'}`}>
              {opt.desc}
            </p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        <div className="relative col-span-2 sm:col-span-4">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Tìm tên HS, mã NT26, lớp trường..."
            className="w-full min-h-[40px] pl-8 pr-3 text-xs border border-slate-300 rounded-xl"
          />
        </div>
        <select
          value={centerClassFilter}
          onChange={(e) => onChangeCenterClass(e.target.value)}
          aria-label="Lọc Lớp TT"
          className="min-h-[38px] px-2 text-xs border border-slate-300 rounded-xl bg-white"
        >
          <option value="ALL">Mọi lớp TT</option>
          {uniqueCenterClasses.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={schoolFilter}
          onChange={(e) => onChangeSchool(e.target.value)}
          aria-label="Lọc Trường"
          className="min-h-[38px] px-2 text-xs border border-slate-300 rounded-xl bg-white"
        >
          <option value="ALL">Mọi trường</option>
          {uniqueSchools.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={gradeFilter}
          onChange={(e) => onChangeGrade(e.target.value)}
          aria-label="Lọc Khối"
          className="min-h-[38px] px-2 text-xs border border-slate-300 rounded-xl bg-white"
        >
          <option value="ALL">Mọi khối</option>
          {uniqueGrades.map((g) => (
            <option key={g} value={String(g)}>Khối {g}</option>
          ))}
        </select>
        {mode !== 'SINGLE_STUDENT_FULL_SET' && (
          <button
            type="button"
            onClick={onTogglePickFiltered}
            className="min-h-[38px] px-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold border border-blue-200 cursor-pointer"
          >
            Chọn lọc ({filteredStudents.length})
          </button>
        )}
      </div>

      <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
        {filteredStudents.slice(0, 120).map((st) => {
          const checked = selectedIds.includes(st.id);
          return (
            <label
              key={st.id}
              className={`flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer ${
                checked ? 'bg-blue-50/80' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <input
                  type={mode === 'SINGLE_STUDENT_FULL_SET' ? 'radio' : 'checkbox'}
                  checked={checked}
                  onChange={() => onToggleStudent(st.id)}
                  className="w-4 h-4 text-blue-900"
                />
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">{st.fullName}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {st.schoolClass || 'Chưa có lớp'} · {st.school || 'Chưa có trường'} · {st.centerClass}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-mono-num text-slate-500 shrink-0">{st.code}</span>
            </label>
          );
        })}
      </div>

      {missingDataStudents.length > 0 && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 space-y-2">
          <p className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>Cảnh báo thiếu Trường hoặc Lớp ({missingDataStudents.length} HS) — Nhập nhanh tại chỗ:</span>
          </p>
          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {missingDataStudents.map((st) => {
              const ov = studentOverrides[st.id] || {};
              const schoolVal = ov.school !== undefined ? ov.school : st.school || '';
              const classVal = ov.schoolClass !== undefined ? ov.schoolClass : st.schoolClass || '';
              return (
                <div key={st.id} className="grid grid-cols-12 gap-1.5 items-center bg-white p-1.5 rounded-lg border border-amber-200">
                  <span className="col-span-4 text-[11px] font-bold text-slate-900 truncate">{st.fullName}</span>
                  <input
                    type="text"
                    value={schoolVal}
                    onChange={(e) => onChangeOverride(st.id, { school: e.target.value })}
                    placeholder="Tên trường..."
                    className="col-span-4 px-2 py-1 text-[11px] border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={classVal}
                    onChange={(e) => onChangeOverride(st.id, { schoolClass: e.target.value })}
                    placeholder="Lớp (VD 6A10)"
                    className="col-span-2 px-1.5 py-1 text-[11px] border border-slate-300 rounded"
                  />
                  <button
                    type="button"
                    disabled={savingStudentId === st.id}
                    onClick={() => onPersistStudentFix(st)}
                    className="col-span-2 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold cursor-pointer"
                  >
                    {savingStudentId === st.id ? '...' : 'Lưu HS'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
