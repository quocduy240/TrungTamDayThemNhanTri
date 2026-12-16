import React, { useMemo, useState } from 'react';
import { CalendarCheck2, Clock3, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import {
  buildDeterministicScheduleMatch,
  LONG_XUYEN_MATCHER_SCHOOLS,
  type MainSchoolShift,
  type ScheduleMatcherPlan,
  type WeekdayCode,
} from '../lib/scheduleMatcherCore';

interface ScheduleMatcherWidgetProps {
  onReserveSchedule: (plan: ScheduleMatcherPlan) => void;
}

const PE_DAY_OPTIONS: Array<{ code: WeekdayCode; label: string }> = [
  { code: 'NONE', label: 'Không trùng' },
  { code: 'T2', label: 'Thứ 2' },
  { code: 'T3', label: 'Thứ 3' },
  { code: 'T4', label: 'Thứ 4' },
  { code: 'T5', label: 'Thứ 5' },
  { code: 'T6', label: 'Thứ 6' },
  { code: 'T7', label: 'Thứ 7' },
];

export const ScheduleMatcherWidget: React.FC<ScheduleMatcherWidgetProps> = ({
  onReserveSchedule,
}) => {
  const [schoolName, setSchoolName] = useState<string>(LONG_XUYEN_MATCHER_SCHOOLS[0].name);
  const [mainShift, setMainShift] = useState<MainSchoolShift>('MORNING');
  const [peDay, setPeDay] = useState<WeekdayCode>('T4');

  const plan = useMemo(
    () => buildDeterministicScheduleMatch({ schoolName, mainShift, peDay }),
    [schoolName, mainShift, peDay],
  );

  return (
    <div
      id="xep-lich-the-duc"
      className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
            <CalendarCheck2 className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Xếp lịch thông minh Long Xuyên · Tự động tránh trùng tiết Thể dục</span>
          </p>
          <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
            Ghép lịch học Nhân Trí khớp 100% với lịch trường
          </h3>
          <p className="text-xs sm:text-sm text-slate-600">
            Chọn trường, buổi học chính khóa và thứ có tiết Thể dục trái buổi — hệ thống tự xếp ngay ca bù <strong>17h30–19h00</strong> giữ nguyên tiến độ lớp.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onReserveSchedule(plan)}
          className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>Giữ suất lịch này</span>
        </button>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 bg-slate-50 border border-slate-200/80 rounded-xl p-4">
        <div className="lg:col-span-5">
          <label
            htmlFor="matcher-school-select"
            className="block text-xs font-bold text-slate-700 mb-1.5"
          >
            1. Trường đang học tại Long Xuyên
          </label>
          <select
            id="matcher-school-select"
            value={schoolName}
            onChange={(e) => setSchoolName(e.target.value)}
            className="w-full min-h-[42px] px-3 text-xs sm:text-sm font-semibold bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-900"
          >
            {LONG_XUYEN_MATCHER_SCHOOLS.map((sc) => (
              <option key={sc.id} value={sc.name}>
                {sc.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <span className="block text-xs font-bold text-slate-700 mb-1.5">
            2. Buổi chính khóa ở trường
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'MORNING', label: 'Học Sáng' },
                { id: 'AFTERNOON', label: 'Học Chiều' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMainShift(opt.id)}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  mainShift === opt.id
                    ? 'bg-slate-950 border-slate-950 text-white'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4">
          <span className="block text-xs font-bold text-slate-700 mb-1.5">
            3. Thứ có tiết Thể dục trái buổi
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PE_DAY_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setPeDay(opt.code)}
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  peDay === opt.code
                    ? opt.code === 'NONE'
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-amber-600 border-amber-600 text-white'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Campus Suggestion Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-950">
        <div className="flex items-center gap-2 font-semibold">
          <MapPin className="w-4 h-4 text-blue-800 shrink-0" />
          <span>
            Đề xuất: <strong>{plan.campusLabel}</strong> · {plan.distanceNote}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 font-bold text-emerald-800">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Không mất buổi · Có bán trú &amp; đưa rước</span>
        </span>
      </div>

      {/* 6-Day Visual Schedule Preview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        {plan.days.map((d) => (
          <div
            key={d.day}
            className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${
              d.isPeMakeup
                ? 'bg-amber-50 border-amber-400 shadow-xs'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-extrabold text-slate-950">{d.dayLabel}</span>
                {d.isPeMakeup && (
                  <span className="text-[10px] font-extrabold uppercase tracking-tight px-1.5 py-0.5 rounded bg-amber-600 text-white">
                    Ca bù TD
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 leading-snug">{d.mainSessionText}</p>
            </div>

            <div className="pt-2 border-t border-slate-200/70 space-y-1">
              <p
                className={`text-[11px] font-extrabold flex items-center gap-1 ${
                  d.isPeMakeup ? 'text-amber-900' : 'text-blue-900'
                }`}
              >
                <Clock3 className="w-3 h-3 shrink-0" />
                <span>{d.centerSlotTime}</span>
              </p>
              <p className="text-[11px] text-slate-700 leading-snug">{d.centerActivity}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
