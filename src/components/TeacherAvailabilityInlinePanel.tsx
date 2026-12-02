import React from 'react';
import { Calendar, CheckCircle2, ChevronDown, ChevronUp, Clock, XCircle } from 'lucide-react';
import type { DayOfWeek, SessionPeriod, ShiftCode, Teacher, TeacherLeave, TimetableSlot } from '../types';
import {
  DAYS,
  SHIFT_ROWS,
  findTeacherLeave,
  getTimeRangeForShift,
  makeShiftKey,
} from '../lib/timetableEngine';

export type TeacherCellAvailabilityStatus = 'FREE' | 'TEACHING' | 'LEAVE' | 'UNAVAILABLE';

export interface TeacherCellAvailability {
  status: TeacherCellAvailabilityStatus;
  shortLabel: string;
  detail: string;
  teachingSlot?: TimetableSlot;
  leave?: TeacherLeave;
}

export function evaluateTeacherCellAvailability(params: {
  teacher: Teacher;
  day: DayOfWeek;
  period: SessionPeriod;
  shift: ShiftCode;
  timetable: TimetableSlot[];
  teacherLeaves: TeacherLeave[];
  excludeSlotId?: string | null;
}): TeacherCellAvailability {
  const { teacher, day, period, shift, timetable, teacherLeaves, excludeSlotId } = params;
  const cellKey = makeShiftKey(day, period, shift);

  const leave = findTeacherLeave(teacher.id, day, period, shift, teacherLeaves);
  if (leave) {
    return {
      status: 'LEAVE',
      shortLabel: 'Báo nghỉ',
      detail: `GV báo nghỉ: ${leave.reason || 'Có phép'}`,
      leave,
    };
  }

  const teachingSlot = timetable.find(
    (s) =>
      s.teacherId === teacher.id &&
      s.status !== 'OFF' &&
      s.day === day &&
      s.period === period &&
      s.shift === shift &&
      (!excludeSlotId || s.id !== excludeSlotId),
  );
  if (teachingSlot) {
    return {
      status: 'TEACHING',
      shortLabel: `Dạy ${teachingSlot.centerClass}`,
      detail: `Đang dạy ${teachingSlot.centerClass} · ${teachingSlot.subject} (${teachingSlot.room})`,
      teachingSlot,
    };
  }

  const availabilityList = Array.isArray(teacher.availability) ? teacher.availability : [];
  const hasExplicitAvailability = availabilityList.length > 0;
  const isRegisteredFree = !hasExplicitAvailability || availabilityList.includes(cellKey);
  if (!isRegisteredFree) {
    return {
      status: 'UNAVAILABLE',
      shortLabel: 'GV bận',
      detail: 'Ngoài khung lịch rảnh giáo viên đã đăng ký',
    };
  }

  return {
    status: 'FREE',
    shortLabel: 'Rảnh',
    detail: 'Giáo viên rảnh — có thể xếp lịch',
  };
}

interface TeacherAvailabilityInlinePanelProps {
  teacher: Teacher | null;
  selectedDay: DayOfWeek;
  selectedPeriod: SessionPeriod;
  selectedShift: ShiftCode;
  timetable: TimetableSlot[];
  teacherLeaves: TeacherLeave[];
  excludeSlotId?: string | null;
  expanded: boolean;
  onToggleExpanded: () => void;
  onPickSlot: (next: { day: DayOfWeek; period: SessionPeriod; shift: ShiftCode; timeRange: string }) => void;
}

export const TeacherAvailabilityInlinePanel: React.FC<TeacherAvailabilityInlinePanelProps> = ({
  teacher,
  selectedDay,
  selectedPeriod,
  selectedShift,
  timetable,
  teacherLeaves,
  excludeSlotId,
  expanded,
  onToggleExpanded,
  onPickSlot,
}) => {
  if (!teacher) return null;

  const currentEval = evaluateTeacherCellAvailability({
    teacher,
    day: selectedDay,
    period: selectedPeriod,
    shift: selectedShift,
    timetable,
    teacherLeaves,
    excludeSlotId,
  });

  let freeCount = 0;
  let teachingCount = 0;
  let leaveCount = 0;
  for (const row of SHIFT_ROWS) {
    for (const day of DAYS) {
      const ev = evaluateTeacherCellAvailability({
        teacher,
        day: day.code,
        period: row.period,
        shift: row.shift,
        timetable,
        teacherLeaves,
        excludeSlotId,
      });
      if (ev.status === 'FREE') freeCount += 1;
      else if (ev.status === 'TEACHING') teachingCount += 1;
      else if (ev.status === 'LEAVE') leaveCount += 1;
    }
  }

  const currentShiftRow = SHIFT_ROWS.find((r) => r.period === selectedPeriod && r.shift === selectedShift);
  const currentDayLabel = DAYS.find((d) => d.code === selectedDay)?.label || selectedDay;

  return (
    <div className="sm:col-span-2 lg:col-span-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span className="font-bold text-slate-950 inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-blue-900 shrink-0" />
              <span>Lịch rảnh / bận của {teacher.shortName}</span>
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono-num text-emerald-800 font-semibold">
              Còn trống: {freeCount}/36 ca
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono-num text-blue-900">Đang dạy: {teachingCount} ca</span>
            {leaveCount > 0 && (
              <>
                <span className="text-slate-400">·</span>
                <span className="font-mono-num text-red-700">Báo nghỉ: {leaveCount} ca</span>
              </>
            )}
          </div>
          <p
            className={`text-[11px] flex items-center gap-1 ${
              currentEval.status === 'FREE' ? 'text-emerald-800 font-medium' : 'text-red-800 font-semibold'
            }`}
          >
            {currentEval.status === 'FREE' ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            ) : (
              <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0" />
            )}
            <span>
              Ca đang chọn ({currentDayLabel} · {currentShiftRow?.label || selectedShift}): {currentEval.detail}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleExpanded}
          className="min-h-[34px] px-3 text-xs font-semibold text-blue-950 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>{expanded ? 'Thu gọn lịch GV' : 'Xem bảng lịch rảnh / bận'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="space-y-2 pt-2 border-t border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <span>Bấm trực tiếp vào một ô màu xanh (Rảnh) để tự động chọn Thứ &amp; Ca học cho form này.</span>
            <div className="flex items-center gap-3 font-medium">
              <span className="text-emerald-800">■ Xanh: Rảnh (chọn ngay)</span>
              <span className="text-blue-800">■ Xanh dương: Đang dạy</span>
              <span className="text-red-700">■ Đỏ: Báo nghỉ</span>
              <span className="text-slate-500">■ Xám: Bận cá nhân</span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full min-w-[580px] text-[11px] border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-1.5 px-2 text-left font-semibold border-r border-slate-200 w-32">Ca học</th>
                  {DAYS.map((d) => (
                    <th key={d.code} className="py-1.5 px-1.5 text-center font-semibold border-r border-slate-200 last:border-r-0">
                      {d.short}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {SHIFT_ROWS.map((row) => (
                  <tr key={`${row.period}_${row.shift}`}>
                    <td className="py-1.5 px-2 bg-slate-50/70 border-r border-slate-200">
                      <p className="font-semibold text-slate-800 leading-tight">{row.label}</p>
                      <p className="text-[10px] font-mono-num text-slate-500">{row.time}</p>
                    </td>
                    {DAYS.map((day) => {
                      const ev = evaluateTeacherCellAvailability({
                        teacher,
                        day: day.code,
                        period: row.period,
                        shift: row.shift,
                        timetable,
                        teacherLeaves,
                        excludeSlotId,
                      });
                      const isPicked =
                        selectedDay === day.code &&
                        selectedPeriod === row.period &&
                        selectedShift === row.shift;

                      const tone =
                        ev.status === 'FREE'
                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 cursor-pointer'
                          : ev.status === 'TEACHING'
                            ? 'bg-blue-50 text-blue-900'
                            : ev.status === 'LEAVE'
                              ? 'bg-red-50 text-red-800'
                              : 'bg-slate-100/80 text-slate-400';

                      return (
                        <td
                          key={day.code}
                          className="p-1 border-r border-slate-200 last:border-r-0 text-center align-middle"
                        >
                          <button
                            type="button"
                            title={ev.detail}
                            onClick={() => {
                              onPickSlot({
                                day: day.code,
                                period: row.period,
                                shift: row.shift,
                                timeRange: getTimeRangeForShift(row.period, row.shift),
                              });
                            }}
                            className={`w-full min-h-[34px] px-1 py-1 rounded transition-all text-[10px] font-semibold leading-tight cursor-pointer ${tone} ${
                              isPicked ? 'ring-2 ring-blue-800 ring-offset-1' : ''
                            }`}
                          >
                            <span className="block truncate">{ev.shortLabel}</span>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
