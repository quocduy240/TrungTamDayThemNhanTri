import React, { useMemo } from 'react';
import { Building2, CheckSquare, Layers, Plus, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import type {
  CampusCode,
  CampusInfo,
  Room,
  TeacherGroup,
  TeacherTeachingRule,
} from '../types';
import {
  ALL_GRADES,
  formatCampusLabel,
  formatTeachableGrades,
  getCampusCatalog,
  resolveCampusFromRoom,
} from '../lib/timetableEngine';

interface TeacherCapabilityMatrixEditorProps {
  teacherGroup: TeacherGroup;
  subjects: string[];
  subjectCatalog: string[];
  campuses: CampusCode[];
  teachableGrades: number[];
  allowedRoomIds: string[];
  teachingMatrix: TeacherTeachingRule[];
  allCampuses?: CampusInfo[];
  rooms: Room[];
  disabled?: boolean;
  onChangeCampuses: (next: CampusCode[]) => void;
  onChangeGrades: (next: number[]) => void;
  onChangeAllowedRoomIds: (next: string[]) => void;
  onChangeTeachingMatrix: (next: TeacherTeachingRule[]) => void;
}

export const TeacherCapabilityMatrixEditor: React.FC<TeacherCapabilityMatrixEditorProps> = ({
  teacherGroup,
  subjects,
  subjectCatalog,
  campuses,
  teachableGrades,
  allowedRoomIds,
  teachingMatrix,
  allCampuses,
  rooms,
  disabled = false,
  onChangeCampuses,
  onChangeGrades,
  onChangeAllowedRoomIds,
  onChangeTeachingMatrix,
}) => {
  const campusCatalog = useMemo(() => getCampusCatalog(allCampuses, false), [allCampuses]);

  const roomsByCampus = useMemo(() => {
    const map = new Map<CampusCode, Room[]>();
    for (const c of campusCatalog) map.set(c.code, []);
    for (const r of rooms) {
      const code = resolveCampusFromRoom(r, undefined, campusCatalog);
      if (!map.has(code)) map.set(code, []);
      map.get(code)!.push(r);
    }
    return map;
  }, [rooms, campusCatalog]);

  const availableSubjects = useMemo(() => {
    const set = new Set<string>([...subjects, ...subjectCatalog].filter(Boolean));
    return Array.from(set);
  }, [subjects, subjectCatalog]);

  const toggleCampus = (code: CampusCode) => {
    if (disabled) return;
    const exists = campuses.includes(code);
    const next = exists ? campuses.filter((c) => c !== code) : [...campuses, code];
    onChangeCampuses(next.length > 0 ? next : [code]);
  };

  const toggleGlobalRoom = (roomId: string) => {
    if (disabled) return;
    const exists = allowedRoomIds.includes(roomId);
    onChangeAllowedRoomIds(
      exists ? allowedRoomIds.filter((id) => id !== roomId) : [...allowedRoomIds, roomId],
    );
  };

  const toggleAllRoomsInCampus = (code: CampusCode) => {
    if (disabled) return;
    const campusRooms = (roomsByCampus.get(code) || []).filter((r) => r.active);
    const ids = campusRooms.map((r) => r.id);
    if (ids.length === 0) return;
    const allChecked = ids.every((id) => allowedRoomIds.includes(id));
    if (allChecked) {
      onChangeAllowedRoomIds(allowedRoomIds.filter((id) => !ids.includes(id)));
    } else {
      onChangeAllowedRoomIds(Array.from(new Set([...allowedRoomIds, ...ids])));
    }
  };

  const handleAutoBuildMatrix = () => {
    if (disabled) return;
    const targetCampuses = campuses.length > 0 ? campuses : [campusCatalog[0]?.code || 'CS1'];
    const targetSubjects =
      subjects.length > 0 ? subjects.filter((s) => !s.toLowerCase().includes('nhiều môn')) : ['Toán'];
    const existingKeys = new Set(
      teachingMatrix.map((r) => `${r.campus}::${r.subject.toLowerCase()}`),
    );
    const next = [...teachingMatrix];
    for (const cCode of targetCampuses) {
      const cRooms = (roomsByCampus.get(cCode) || []).map((r) => r.id);
      const inheritedRooms = allowedRoomIds.filter((id) => cRooms.includes(id));
      for (const subj of targetSubjects) {
        const key = `${cCode}::${subj.toLowerCase()}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        next.push({
          id: `rule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          campus: cCode,
          subject: subj,
          grades: [...teachableGrades],
          allowedRoomIds: inheritedRooms,
          roomConstraintMode: inheritedRooms.length > 0 ? 'STRICT' : 'PREFERRED',
        });
      }
    }
    onChangeTeachingMatrix(next);
  };

  const handleAddBlankRule = () => {
    if (disabled) return;
    const defaultCampus = campuses[0] || campusCatalog[0]?.code || 'CS1';
    const defaultSubj =
      subjects.find((s) => !s.toLowerCase().includes('nhiều môn')) ||
      availableSubjects[0] ||
      'Toán';
    onChangeTeachingMatrix([
      ...teachingMatrix,
      {
        id: `rule-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        campus: defaultCampus,
        subject: defaultSubj,
        grades: [...teachableGrades],
        allowedRoomIds: [],
        roomConstraintMode: 'STRICT',
      },
    ]);
  };

  const updateRule = (id: string, patch: Partial<TeacherTeachingRule>) => {
    if (disabled) return;
    onChangeTeachingMatrix(
      teachingMatrix.map((r) => {
        if (r.id !== id) return r;
        const merged = { ...r, ...patch };
        if (patch.campus && patch.campus !== r.campus) {
          const validIds = new Set((roomsByCampus.get(patch.campus) || []).map((rm) => rm.id));
          merged.allowedRoomIds = merged.allowedRoomIds.filter((rid) => validIds.has(rid));
        }
        return merged;
      }),
    );
  };

  const removeRule = (id: string) => {
    if (disabled) return;
    onChangeTeachingMatrix(teachingMatrix.filter((r) => r.id !== id));
  };

  const toggleRuleGrade = (ruleId: string, grade: number) => {
    if (disabled) return;
    const rule = teachingMatrix.find((r) => r.id === ruleId);
    if (!rule) return;
    const nextGrades = rule.grades.includes(grade)
      ? rule.grades.filter((g) => g !== grade)
      : [...rule.grades, grade].sort((a, b) => a - b);
    updateRule(ruleId, { grades: nextGrades });
  };

  const toggleRuleRoom = (ruleId: string, roomId: string) => {
    if (disabled) return;
    const rule = teachingMatrix.find((r) => r.id === ruleId);
    if (!rule) return;
    const nextRooms = rule.allowedRoomIds.includes(roomId)
      ? rule.allowedRoomIds.filter((id) => id !== roomId)
      : [...rule.allowedRoomIds, roomId];
    updateRule(ruleId, { allowedRoomIds: nextRooms });
  };

  return (
    <div className="space-y-3">
      {/* Row 1: Dynamic Campuses & Quick Teacher-Level Room Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Campuses */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#1E3A8A]" />
              Cơ sở nhận lớp ({campuses.length}/{campusCatalog.length})
            </span>
            {!disabled && campusCatalog.length > 1 && (
              <button
                type="button"
                onClick={() => onChangeCampuses(campusCatalog.map((c) => c.code))}
                className="text-[11px] font-semibold text-[#1E3A8A] hover:underline cursor-pointer"
              >
                Chọn tất cả
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {campusCatalog.map((c) => {
              const checked = campuses.includes(c.code);
              const countRooms = (roomsByCampus.get(c.code) || []).filter((r) => r.active).length;
              return (
                <label
                  key={c.code}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition ${
                    checked
                      ? 'bg-white border-[#1E3A8A] text-[#1E3A8A]'
                      : 'bg-white/60 border-slate-200 text-slate-600'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      disabled={disabled}
                      checked={checked}
                      onChange={() => toggleCampus(c.code)}
                      className="rounded border-slate-300 text-[#1E3A8A]"
                    />
                    <span className="truncate">{formatCampusLabel(c)}</span>
                  </span>
                  <span className="text-[10px] font-mono-num text-slate-500 shrink-0">
                    {countRooms} phòng
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Teacher-Level Room Checklist grouped by Campus */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <CheckSquare className="w-3.5 h-3.5 text-emerald-700" />
              Bảng Checklist Phòng dạy của Giáo viên
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600">
                {allowedRoomIds.length === 0
                  ? 'Linh hoạt mọi phòng thuộc cơ sở đã chọn'
                  : `Đã tích ${allowedRoomIds.length} phòng`}
              </span>
              {!disabled && allowedRoomIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeAllowedRoomIds([])}
                  className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                >
                  Đặt lại linh hoạt
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
            {campusCatalog
              .filter((c) => campuses.includes(c.code))
              .map((c) => {
                const cRooms = (roomsByCampus.get(c.code) || []).filter((r) => r.active);
                return (
                  <div key={c.code} className="bg-white rounded-lg border border-slate-200 p-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-blue-950">
                        {c.name} ({c.code})
                      </span>
                      {!disabled && cRooms.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleAllRoomsInCampus(c.code)}
                          className="text-[10px] font-semibold text-[#1E3A8A] hover:underline cursor-pointer"
                        >
                          Chọn / Bỏ tất cả {c.code}
                        </button>
                      )}
                    </div>
                    {cRooms.length === 0 ? (
                      <p className="text-[11px] text-slate-400">
                        Chưa có phòng học nào hoạt động tại {c.code}. Hãy thêm phòng trong mục Phòng học &amp; Cơ sở.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {cRooms.map((rm) => {
                          const checked = allowedRoomIds.includes(rm.id);
                          return (
                            <label
                              key={rm.id}
                              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition ${
                                checked
                                  ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-blue-400'
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={disabled}
                                checked={checked}
                                onChange={() => toggleGlobalRoom(rm.id)}
                                className="rounded border-slate-300 text-emerald-700"
                              />
                              <span>{rm.name}</span>
                              <span className="text-[10px] text-slate-400 font-mono-num">
                                ({rm.code})
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
          <p className="text-[11px] text-slate-500">
            Tích nhiều phòng nếu GV dạy 1 lớp ở các phòng khác nhau trong cùng cơ sở, hoặc bỏ trống để AI xếp linh hoạt mọi phòng trống.
          </p>
        </div>
      </div>

      {/* Row 2: 4D Subject × Campus → Grades + Per-Rule Room Checklist Matrix (for Subject Teachers) */}
      {teacherGroup === 'SUBJECT' && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-700" />
                Ma trận Năng lực 4 chiều: Cơ sở × Môn học → Khối lớp + Checklist Phòng dạy
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Cấu hình chi tiết từng môn dạy tại từng cơ sở (VD: tại CS1 dạy Toán khối 6–9 ở Phòng 1, 2; dạy Tin học khối 10–12 bắt buộc ở Phòng Tin). AI xếp TKB tự động &amp; bộ chọn phòng sẽ tự động áp dụng ràng buộc này.
              </p>
            </div>
            {!disabled && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAutoBuildMatrix}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-700 text-white text-[11px] font-bold hover:bg-indigo-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3" />
                  Tự sinh từ Môn × Cơ sở
                </button>
                <button
                  type="button"
                  onClick={handleAddBlankRule}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-indigo-300 text-indigo-900 text-[11px] font-bold hover:bg-indigo-50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  Thêm quy tắc
                </button>
              </div>
            )}
          </div>

          {teachingMatrix.length === 0 ? (
            <div className="rounded-lg border border-dashed border-indigo-300 bg-white/80 p-3 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
              <span>
                Chưa tách quy tắc riêng theo từng cơ sở — hệ thống đang dùng chung danh sách Môn, Khối ({formatTeachableGrades(teachableGrades)}) &amp; Checklist phòng ở trên.
              </span>
              {!disabled && (
                <button
                  type="button"
                  onClick={handleAutoBuildMatrix}
                  className="text-xs font-bold text-indigo-800 hover:underline cursor-pointer"
                >
                  + Tạo ma trận chi tiết ngay
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {teachingMatrix.map((rule) => {
                const campusRooms = (roomsByCampus.get(rule.campus) || []).filter((r) => r.active);
                return (
                  <div
                    key={rule.id}
                    className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        disabled={disabled}
                        value={rule.campus}
                        onChange={(e) => updateRule(rule.id, { campus: e.target.value })}
                        className="h-8 px-2.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-blue-950"
                      >
                        {campusCatalog.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.name} ({c.code})
                          </option>
                        ))}
                      </select>

                      <select
                        disabled={disabled}
                        value={rule.subject}
                        onChange={(e) => updateRule(rule.id, { subject: e.target.value })}
                        className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                      >
                        {availableSubjects.map((sub) => (
                          <option key={sub} value={sub}>
                            Môn: {sub}
                          </option>
                        ))}
                        {!availableSubjects.includes(rule.subject) && (
                          <option value={rule.subject}>Môn: {rule.subject}</option>
                        )}
                      </select>

                      <select
                        disabled={disabled}
                        value={rule.roomConstraintMode || 'PREFERRED'}
                        onChange={(e) =>
                          updateRule(rule.id, {
                            roomConstraintMode: e.target.value as 'STRICT' | 'PREFERRED',
                          })
                        }
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold ${
                          rule.roomConstraintMode === 'STRICT'
                            ? 'bg-amber-50 border-amber-300 text-amber-900'
                            : 'bg-slate-50 border-slate-300 text-slate-700'
                        }`}
                      >
                        <option value="STRICT">Ràng buộc phòng: Bắt buộc theo checklist</option>
                        <option value="PREFERRED">Ràng buộc phòng: Ưu tiên theo checklist</option>
                      </select>

                      <div className="flex-1" />

                      {!disabled && (
                        <button
                          type="button"
                          onClick={() => removeRule(rule.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          aria-label="Xóa quy tắc ma trận"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Grades for this Campus × Subject */}
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-700">
                          Khối lớp dạy môn <strong>{rule.subject}</strong> tại <strong>{rule.campus}</strong>:{' '}
                          <span className="text-indigo-800 font-bold">{formatTeachableGrades(rule.grades)}</span>
                        </span>
                        {!disabled && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateRule(rule.id, { grades: [] })}
                              className="text-[10px] font-semibold text-blue-900 hover:underline cursor-pointer"
                            >
                              Mọi khối
                            </button>
                            <span className="text-slate-300">·</span>
                            <button
                              type="button"
                              onClick={() => updateRule(rule.id, { grades: [1, 2, 3, 4, 5] })}
                              className="text-[10px] font-semibold text-slate-600 hover:text-blue-900 cursor-pointer"
                            >
                              Cấp 1
                            </button>
                            <span className="text-slate-300">·</span>
                            <button
                              type="button"
                              onClick={() => updateRule(rule.id, { grades: [6, 7, 8, 9] })}
                              className="text-[10px] font-semibold text-slate-600 hover:text-blue-900 cursor-pointer"
                            >
                              Cấp 2
                            </button>
                            <span className="text-slate-300">·</span>
                            <button
                              type="button"
                              onClick={() => updateRule(rule.id, { grades: [10, 11, 12] })}
                              className="text-[10px] font-semibold text-slate-600 hover:text-blue-900 cursor-pointer"
                            >
                              Cấp 3
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {ALL_GRADES.map((g) => {
                          const active = rule.grades.includes(g);
                          return (
                            <button
                              key={g}
                              type="button"
                              disabled={disabled}
                              onClick={() => toggleRuleGrade(rule.id, g)}
                              className={`min-w-[30px] px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums border cursor-pointer transition ${
                                active
                                  ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-[#1E3A8A]'
                              }`}
                            >
                              K{g}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Room checklist for this Campus × Subject */}
                    <div className="space-y-1 pt-1 border-t border-slate-100">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-700 flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                          Checklist phòng tại {rule.campus} cho môn {rule.subject}:
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {rule.allowedRoomIds.length === 0
                            ? `Mọi phòng tại ${rule.campus}`
                            : `${rule.allowedRoomIds.length} phòng được phép`}
                        </span>
                      </div>
                      {campusRooms.length === 0 ? (
                        <p className="text-[11px] text-amber-700">
                          Chưa có phòng học nào tại {rule.campus}.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {campusRooms.map((rm) => {
                            const checked = rule.allowedRoomIds.includes(rm.id);
                            return (
                              <label
                                key={rm.id}
                                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                                  checked
                                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-indigo-400'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={disabled}
                                  checked={checked}
                                  onChange={() => toggleRuleRoom(rule.id, rm.id)}
                                  className="rounded border-slate-300 text-emerald-700"
                                />
                                <span>{rm.name}</span>
                                <span className="text-[10px] text-slate-400 font-mono-num">
                                  ({rm.code})
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
