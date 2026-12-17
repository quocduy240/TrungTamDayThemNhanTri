import React, { useEffect, useState } from 'react';
import { AlertTriangle, Calendar, GraduationCap, PhoneCall, Wallet } from 'lucide-react';
import { apiRequest } from '../lib/api';

export interface CmsDailyQuickActionsBarProps {
  newLeadsCount: number;
  unpaidTuitionCount: number;
  overdueTuitionCount: number;
  activeStudentsCount: number;
  todayAttendanceCount: number;
  activeMakeupsCount: number;
  canSeeFinance: boolean;
  onNavigate: (tab: string) => void;
}

export const CmsDailyQuickActionsBar: React.FC<CmsDailyQuickActionsBarProps> = ({
  newLeadsCount,
  unpaidTuitionCount,
  overdueTuitionCount,
  activeStudentsCount,
  todayAttendanceCount,
  activeMakeupsCount,
  canSeeFinance,
  onNavigate,
}) => {
  const [radarBadge, setRadarBadge] = useState<{
    under5Count: number;
    openInterventionsCount: number;
    overdueSlaCount: number;
  }>({ under5Count: 0, openInterventionsCount: 0, overdueSlaCount: 0 });

  useEffect(() => {
    let mounted = true;
    apiRequest<{
      under5Count?: number;
      openInterventionsCount?: number;
      overdueSlaCount?: number;
    }>('/api/v1/learning-radar/summary-badges')
      .then((res) => {
        if (!mounted) return;
        setRadarBadge({
          under5Count: Number(res.under5Count || 0),
          openInterventionsCount: Number(res.openInterventionsCount || 0),
          overdueSlaCount: Number(res.overdueSlaCount || 0),
        });
      })
      .catch(() => {
        // non-blocking badge
      });
    return () => {
      mounted = false;
    };
  }, []);

  function openRadarTab() {
    try {
      sessionStorage.setItem('nhantri_scores_tab', 'RADAR');
    } catch {
      // ignore storage error
    }
    onNavigate('scores');
  }

  const alertTotal = radarBadge.under5Count + radarBadge.openInterventionsCount;

  return (
    <section
      aria-label="Việc cần làm hôm nay"
      className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-2.5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
          Việc cần làm hôm nay (1 chạm)
        </h2>
        <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
          Điều hành nhanh trên điện thoại &amp; máy tính
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('leads')}
          className="min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-200 hover:border-rose-300 bg-rose-50/50 hover:bg-rose-50 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <PhoneCall className="w-4 h-4 text-rose-700 shrink-0" />
            <span className="text-xs font-bold text-slate-900 truncate">Gọi Lead mới</span>
          </span>
          <span
            className={`font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
              newLeadsCount > 0 ? 'bg-rose-600 text-white' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {newLeadsCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(canSeeFinance ? 'tuition' : 'scores')}
          className="min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-200 hover:border-amber-300 bg-amber-50/50 hover:bg-amber-50 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Wallet className="w-4 h-4 text-amber-800 shrink-0" />
            <span className="text-xs font-bold text-slate-900 truncate">
              {canSeeFinance ? 'Nhắc học phí VietQR' : 'Cập nhật điểm'}
            </span>
          </span>
          <span
            className={`font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
              overdueTuitionCount > 0
                ? 'bg-red-600 text-white'
                : unpaidTuitionCount > 0
                  ? 'bg-amber-200 text-amber-950'
                  : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {unpaidTuitionCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('students')}
          className="min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-200 hover:border-blue-300 bg-blue-50/50 hover:bg-blue-50 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <GraduationCap className="w-4 h-4 text-blue-900 shrink-0" />
            <span className="text-xs font-bold text-slate-900 truncate">Điểm danh hôm nay</span>
          </span>
          <span className="font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-full bg-blue-100 text-blue-950 shrink-0">
            {todayAttendanceCount > 0 ? `${todayAttendanceCount}/${activeStudentsCount}` : activeStudentsCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('timetable')}
          className="min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-200 hover:border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Calendar className="w-4 h-4 text-emerald-800 shrink-0" />
            <span className="text-xs font-bold text-slate-900 truncate">TKB &amp; Học bù</span>
          </span>
          <span
            className={`font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
              activeMakeupsCount > 0 ? 'bg-amber-200 text-amber-950' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {activeMakeupsCount}
          </span>
        </button>

        <button
          type="button"
          onClick={openRadarTab}
          className="col-span-2 lg:col-span-1 min-h-[44px] px-3 py-2.5 rounded-xl border border-rose-200 hover:border-rose-400 bg-gradient-to-r from-rose-50 to-amber-50 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
            <span className="text-xs font-bold text-slate-900 truncate">HS dưới 5.0 / SLA</span>
          </span>
          <span
            className={`font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
              radarBadge.overdueSlaCount > 0 || radarBadge.under5Count > 0
                ? 'bg-rose-600 text-white'
                : alertTotal > 0
                  ? 'bg-amber-200 text-amber-950'
                  : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {radarBadge.under5Count}/{radarBadge.openInterventionsCount}
          </span>
        </button>
      </div>
    </section>
  );
};
