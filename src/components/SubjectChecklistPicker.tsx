import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, ChevronDown, Plus, Search, Sparkles, X } from 'lucide-react';
import type { TeacherGroup } from '../types';
import { apiRequest } from '../lib/api';
import {
  canonicalizeSubjectName,
  DEFAULT_SUBJECT_CATALOG,
  dedupeSubjectList,
  normalizeSubjectKey,
  sanitizeSubjectCatalog,
  SUBJECT_PRESET_COMBOS,
  subjectsAreEquivalent,
} from '../lib/subjectCatalog';

interface SubjectChecklistPickerProps {
  /** Selected concrete subject names */
  value: string[];
  onChange: (nextSubjects: string[]) => void;
  /** Live catalog from workspace.subjectCatalog */
  catalog?: string[];
  /** Called after successfully adding a new subject to backend catalog */
  onCatalogUpdated?: (nextCatalog: string[], addedSubject: string) => void;
  teacherGroup?: TeacherGroup;
  disabled?: boolean;
  compact?: boolean;
  placeholder?: string;
  label?: string;
}

export const SubjectChecklistPicker: React.FC<SubjectChecklistPickerProps> = ({
  value,
  onChange,
  catalog,
  onCatalogUpdated,
  teacherGroup = 'SUBJECT',
  disabled = false,
  compact = false,
  placeholder,
  label,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState('');
  const [localAdded, setLocalAdded] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const allCatalogSubjects = useMemo(
    () =>
      sanitizeSubjectCatalog(
        catalog && catalog.length > 0 ? catalog : DEFAULT_SUBJECT_CATALOG,
        [...localAdded, ...value],
      ),
    [catalog, localAdded, value],
  );

  const selectedClean = useMemo(() => dedupeSubjectList(value, true), [value]);

  const filteredCatalog = useMemo(() => {
    const q = normalizeSubjectKey(query);
    if (!q) return allCatalogSubjects;
    return allCatalogSubjects.filter((s) => normalizeSubjectKey(s).includes(q));
  }, [allCatalogSubjects, query]);

  const isSelected = (subj: string) => selectedClean.some((s) => subjectsAreEquivalent(s, subj));

  const toggleSubject = (subj: string) => {
    if (disabled) return;
    if (isSelected(subj)) {
      const remaining = selectedClean.filter((s) => !subjectsAreEquivalent(s, subj));
      onChange(remaining);
    } else {
      onChange(dedupeSubjectList([...selectedClean, subj], true));
    }
  };

  const applyPreset = (subjects: string[]) => {
    if (disabled) return;
    onChange(dedupeSubjectList([...selectedClean, ...subjects], true));
  };

  const handleAddNewSubject = async () => {
    const raw = newSubjectInput.trim();
    if (!raw) return;
    if (/[,;+]/.test(raw)) {
      setAddError('Nhập từng môn riêng lẻ (không dùng dấu phẩy hoặc dấu +).');
      return;
    }
    const canonical = canonicalizeSubjectName(raw);
    if (canonical.length < 2) {
      setAddError('Tên môn học cần ít nhất 2 ký tự.');
      return;
    }

    setAdding(true);
    setAddError('');
    try {
      const res = await apiRequest<{ subject: string; subjects: string[] }>('/api/v1/system/subjects', {
        method: 'POST',
        body: JSON.stringify({ name: canonical }),
      });
      const addedName = res.subject || canonical;
      setLocalAdded((prev) => dedupeSubjectList([...prev, addedName], true));
      onChange(dedupeSubjectList([...selectedClean, addedName], true));
      onCatalogUpdated?.(res.subjects, addedName);
      setNewSubjectInput('');
      setQuery('');
    } catch {
      // Fallback: still allow local selection so workflow is never blocked even offline/limited role
      setLocalAdded((prev) => dedupeSubjectList([...prev, canonical], true));
      onChange(dedupeSubjectList([...selectedClean, canonical], true));
      setNewSubjectInput('');
      setQuery('');
    } finally {
      setAdding(false);
    }
  };

  const isSubjectGroup = teacherGroup === 'SUBJECT';
  const multiCount = selectedClean.length;

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <div className="flex items-center justify-between gap-2 mb-1">
          <label className="block text-xs font-semibold text-slate-700">{label}</label>
          {isSubjectGroup && multiCount >= 2 && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-800">
              <Sparkles className="w-2.5 h-2.5" />
              Đa môn ({multiCount} môn)
            </span>
          )}
        </div>
      )}

      {/* Contextual Trigger Field */}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setOpen((v) => !v);
          }
        }}
        className={`w-full rounded-lg border bg-white text-left transition flex items-center justify-between gap-2 ${
          compact ? 'min-h-[40px] px-2.5 py-1' : 'min-h-[40px] px-3 py-1.5'
        } ${
          disabled
            ? 'bg-slate-100 border-slate-200 cursor-not-allowed'
            : open
              ? 'border-[#1E3A8A] ring-2 ring-[#1E3A8A]/15 cursor-pointer'
              : 'border-slate-300 hover:border-[#1E3A8A] cursor-pointer'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1 min-w-0 flex-1">
          {selectedClean.length === 0 ? (
            <span className="text-xs text-slate-400 truncate">
              {placeholder ||
                (isSubjectGroup
                  ? 'Chọn 1 hoặc nhiều môn học...'
                  : 'Hỗ trợ nhiều môn (chọn thêm môn thế mạnh nếu có)...')}
            </span>
          ) : compact && selectedClean.length > 2 ? (
            <>
              {selectedClean.slice(0, 2).map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[11px] font-semibold text-blue-950"
                >
                  {s}
                </span>
              ))}
              <span className="px-1.5 py-0.5 rounded-md bg-indigo-100 text-[11px] font-bold text-indigo-900">
                +{selectedClean.length - 2} môn
              </span>
            </>
          ) : (
            selectedClean.map((s) => (
              <span
                key={s}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                  isSubjectGroup
                    ? 'bg-blue-50 border-blue-200 text-blue-950'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                }`}
              >
                <span>{s}</span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSubject(s);
                    }}
                    aria-label={`Bỏ chọn ${s}`}
                    className="hover:text-red-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))
          )}
        </div>

        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180 text-[#1E3A8A]' : ''}`}
        />
      </div>

      {/* Contextual Dropdown Menu with Multi-Subject Checkbox Matrix + Add Subject Field */}
      {open && !disabled && (
        <div
          className={`absolute z-50 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl p-3 space-y-2.5 ${
            compact ? 'w-[340px] sm:w-[390px] right-0 sm:left-0' : 'w-full min-w-[300px] sm:min-w-[380px] left-0'
          }`}
        >
          {/* Header & Search */}
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <BookOpen className="w-3.5 h-3.5 text-[#1E3A8A]" />
              <span>
                {isSubjectGroup
                  ? 'Bảng check Môn giảng dạy (Chọn 1 hoặc nhiều môn)'
                  : 'Môn thế mạnh hỗ trợ thêm (GV Trả bài)'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[11px] font-semibold text-[#1E3A8A] hover:underline cursor-pointer"
            >
              Xong
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm nhanh môn (Toán, Lý, Hóa, Tiếng Anh...)"
              className="w-full h-8 pl-8 pr-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>

          {/* Quick Combo Presets for Subject Teachers */}
          {isSubjectGroup && !query && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] font-semibold text-slate-500 mr-0.5">Chọn nhanh tổ hợp:</span>
              {SUBJECT_PRESET_COMBOS.map((combo) => (
                <button
                  key={combo.id}
                  type="button"
                  onClick={() => applyPreset(combo.subjects)}
                  className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-blue-50 hover:text-blue-900 border border-slate-200 text-[10px] font-semibold text-slate-700 cursor-pointer transition"
                >
                  + {combo.label}
                </button>
              ))}
            </div>
          )}

          {/* Multi-Subject Checkbox Grid */}
          <div className="grid grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-0.5">
            {filteredCatalog.map((subj) => {
              const checked = isSelected(subj);
              return (
                <label
                  key={subj}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition select-none ${
                    checked
                      ? 'bg-blue-50/90 border-[#1E3A8A] text-blue-950 font-semibold'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSubject(subj)}
                    className="sr-only"
                  />
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition ${
                      checked
                        ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                  <span className="truncate">{subj}</span>
                </label>
              );
            })}
            {filteredCatalog.length === 0 && (
              <p className="col-span-2 text-center text-[11px] text-slate-500 py-2">
                Không tìm thấy "{query}" trong danh mục. Bạn có thể thêm ngay bên dưới.
              </p>
            )}
          </div>

          {/* Contextual Inline "+ Thêm môn học mới" Field */}
          <div className="pt-2 border-t border-slate-200 space-y-1.5">
            <label className="block text-[11px] font-bold text-slate-800">
              Thêm môn học mới vào danh mục Trung tâm
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newSubjectInput}
                onChange={(e) => {
                  setNewSubjectInput(e.target.value);
                  if (addError) setAddError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    void handleAddNewSubject();
                  }
                }}
                placeholder="VD: Tiếng Anh IELTS, Toán nâng cao..."
                className="flex-1 h-8 px-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E3A8A]"
              />
              <button
                type="button"
                disabled={adding || newSubjectInput.trim().length < 2}
                onClick={() => void handleAddNewSubject()}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-bold hover:bg-[#172e6e] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{adding ? 'Đang thêm...' : 'Thêm môn'}</span>
              </button>
            </div>
            {addError && <p className="text-[11px] text-red-600 font-medium">{addError}</p>}
          </div>

          {/* Footer helper */}
          {isSubjectGroup && selectedClean.length >= 2 && (
            <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1.5 text-[11px] text-indigo-900">
              GV dạy <strong>{selectedClean.length} môn</strong>: khi xếp ca học trên Thời khóa biểu, hệ thống sẽ tự mở tùy chọn chọn đúng <strong>1 môn cụ thể</strong> cho mỗi ca dạy.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
