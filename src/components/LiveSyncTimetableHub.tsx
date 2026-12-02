import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import {
  acknowledgeTimetableChange,
  fetchPersonalCalendarLinks,
} from '../lib/api';
import { formatDayOfWeekVn } from '../lib/unifiedSyncEngine';
import type {
  AuthUser,
  SchoolScheduleItem,
  TimetableChangeAck,
  TimetableChangeEvent,
} from '../types';

interface LiveSyncTimetableHubProps {
  currentUser: AuthUser;
  timetableChanges: TimetableChangeEvent[];
  timetableChangeAcks: TimetableChangeAck[];
  schoolSchedules: SchoolScheduleItem[];
  onRefresh?: () => Promise<void> | void;
  onOpenCameraForTimetable?: () => void;
}

export const LiveSyncTimetableHub: React.FC<LiveSyncTimetableHubProps> = ({
  currentUser,
  timetableChanges,
  timetableChangeAcks,
  schoolSchedules,
  onRefresh,
  onOpenCameraForTimetable,
}) => {
  const isStaff =
    currentUser.role === 'SUPER_ADMIN' ||
    currentUser.role === 'ADMIN' ||
    currentUser.role === 'MANAGER' ||
    currentUser.role === 'TEACHER';

  const [ackingId, setAckingId] = useState<string | null>(null);
  const [localAckedIds, setLocalAckedIds] = useState<Record<string, boolean>>({});
  const [calLoading, setCalLoading] = useState(false);
  const [calLinks, setCalLinks] = useState<{ icsUrl: string; webcalUrl: string } | null>(null);
  const [copiedCal, setCopiedCal] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const recentChanges = useMemo(() => (timetableChanges || []).slice(0, 5), [timetableChanges]);
  const conflicts = useMemo(
    () => (schoolSchedules || []).filter((s) => Boolean(s.conflictNote)),
    [schoolSchedules],
  );
  const upcomingSchoolExams = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return (schoolSchedules || [])
      .filter((s) => s.kind === 'EXAM' && (!s.examDate || s.examDate >= today))
      .slice(0, 6);
  }, [schoolSchedules]);

  const handleAck = async (eventId: string) => {
    setAckingId(eventId);
    setStatusNotice(null);
    try {
      await acknowledgeTimetableChange({
        eventId,
        studentId: currentUser.linkedStudentId,
      });
      setLocalAckedIds((prev) => ({ ...prev, [eventId]: true }));
      setStatusNotice('Đã gửi xác nhận đã xem lịch học mới tới Trung tâm.');
      await onRefresh?.();
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Chưa thể gửi xác nhận lúc này.');
    } finally {
      setAckingId(null);
    }
  };

  const handleLoadCalendarLinks = async () => {
    setCalLoading(true);
    setStatusNotice(null);
    try {
      const res = await fetchPersonalCalendarLinks();
      setCalLinks({ icsUrl: res.icsUrl, webcalUrl: res.webcalUrl });
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Không thể tạo liên kết đồng bộ Lịch.');
    } finally {
      setCalLoading(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-5">
      {/* Top Row: Title + Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-950">
            Đồng bộ Thời khóa biểu 2 chiều &amp; Lịch điện thoại (.ics)
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Theo dõi thay đổi phòng/ca học (Trước -&gt; Sau), xác nhận đã đọc và đồng bộ tự động vào Google/Apple Calendar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenCameraForTimetable && (
            <button
              type="button"
              onClick={onOpenCameraForTimetable}
              className="min-h-[40px] px-3.5 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              <span>Chụp TKB / Lịch thi trường</span>
            </button>
          )}
          <button
            type="button"
            disabled={calLoading}
            onClick={handleLoadCalendarLinks}
            className="min-h-[40px] px-3.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {calLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
            <span>Đồng bộ Google / Apple Calendar</span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-950">
          {statusNotice}
        </div>
      )}

      {/* Signed .ics Calendar Subscription Box */}
      {calLinks && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-950">
                Liên kết lịch cá nhân bảo mật (.ics tự động cập nhật)
              </p>
              <p className="text-[11px] text-slate-600">
                Khi Trung tâm đổi phòng hoặc giờ học, lịch trên điện thoại của bạn sẽ tự động nhảy theo.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(calLinks.icsUrl);
                  setCopiedCal(true);
                  window.setTimeout(() => setCopiedCal(false), 2500);
                }}
                className="min-h-[36px] px-3 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedCal ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCal ? 'Đã sao chép' : 'Chép link Google Calendar'}</span>
              </button>
              <a
                href={calLinks.webcalUrl}
                className="min-h-[36px] px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Mở Lịch iPhone / Mac</span>
              </a>
            </div>
          </div>
          <p className="text-[11px] font-mono text-slate-500 truncate select-all bg-white px-2.5 py-1.5 rounded border border-slate-200">
            {calLinks.icsUrl}
          </p>
        </div>
      )}

      {/* Conflicts & Upcoming School Exams */}
      {(conflicts.length > 0 || upcomingSchoolExams.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {conflicts.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2">
              <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Cảnh báo trùng lịch chính khóa ({conflicts.length})</span>
              </p>
              <div className="space-y-1.5">
                {conflicts.slice(0, 4).map((c) => (
                  <div key={c.id} className="text-xs text-amber-900 border-t border-amber-200/70 pt-1.5 first:border-0 first:pt-0">
                    <p className="font-semibold">
                      {c.studentName} · {c.subject} ({formatDayOfWeekVn(c.dayOfWeek)} {c.startTime}–{c.endTime})
                    </p>
                    <p className="text-[11px] text-amber-800">{c.conflictNote}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {upcomingSchoolExams.length > 0 && (
            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
              <p className="text-xs font-bold text-blue-950">
                Lịch thi ở trường sắp tới ({upcomingSchoolExams.length} môn) — Giáo viên ưu tiên ôn trúng tủ
              </p>
              <div className="space-y-1.5">
                {upcomingSchoolExams.map((ex) => (
                  <div key={ex.id} className="text-xs text-slate-800 border-t border-blue-200/60 pt-1.5 first:border-0 first:pt-0 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-blue-950">{ex.subject}</span>
                      <span className="text-slate-500"> · {ex.studentName}</span>
                      {ex.note && <span className="text-slate-600"> · {ex.note}</span>}
                    </div>
                    <span className="text-[11px] font-mono-num font-bold text-blue-900 shrink-0">
                      {ex.examDate || formatDayOfWeekVn(ex.dayOfWeek)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Timetable Changes Diff + Read Receipts */}
      <div className="space-y-2.5">
        <p className="text-xs font-bold text-slate-900">
          Biến động Thời khóa biểu gần nhất (So sánh Trước -&gt; Sau &amp; Xác nhận đã xem)
        </p>
        {recentChanges.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            Thời khóa biểu hiện đang ổn định, chưa có thay đổi đột xuất nào cần xác nhận.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {recentChanges.map((ev) => {
              const eventAcks = (timetableChangeAcks || []).filter((a) => a.eventId === ev.id);
              const myAcked =
                Boolean(localAckedIds[ev.id]) || eventAcks.some((a) => a.userId === currentUser.id);
              return (
                <div
                  key={ev.id}
                  className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-bold text-slate-950">{ev.summary}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 font-mono-num">
                        {String(ev.createdAt || '').slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                    {(ev.before || ev.after) && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {ev.before && (
                          <span className="text-red-700 line-through">
                            {ev.before.day} · {ev.before.timeRange} · {ev.before.room}
                          </span>
                        )}
                        {ev.before && ev.after && (
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        {ev.after && (
                          <span className="font-semibold text-emerald-800">
                            {ev.after.day} · {ev.after.timeRange} · {ev.after.room} ({ev.after.teacherName})
                          </span>
                        )}
                      </div>
                    )}
                    {isStaff && (
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        Đã xác nhận đọc: {eventAcks.length} người
                        {eventAcks.length > 0
                          ? ` (${eventAcks.slice(0, 4).map((a) => a.userName).join(', ')})`
                          : ' · Chưa có xác nhận mới'}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0">
                    {myAcked ? (
                      <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Đã xác nhận</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={ackingId === ev.id}
                        onClick={() => handleAck(ev.id)}
                        className="min-h-[38px] px-3.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        {ackingId === ev.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>Đã xem &amp; Xác nhận</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
