import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Phone,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { AttendanceRecord, Student, TimetableSlot } from '../types';
import { submitClassClosingSession } from '../lib/api';
import { CLASS_CLOSING_BEHAVIOR_TAGS } from '../lib/smartAutomationEngine';
import { studentBelongsToClass } from '../lib/timetableEngine';

interface TeacherClassClosingPanelProps {
  teacherSlots: TimetableSlot[];
  students: Student[];
  onRefresh: () => Promise<void>;
}

type ClosingStatus = AttendanceRecord['status'];

const STATUS_OPTIONS: { value: ClosingStatus; label: string; activeCls: string }[] = [
  { value: 'PRESENT', label: 'Có mặt', activeCls: 'bg-emerald-700 text-white border-emerald-700' },
  { value: 'LATE', label: 'Trễ', activeCls: 'bg-amber-600 text-white border-amber-600' },
  { value: 'ABSENT', label: 'Vắng KP', activeCls: 'bg-red-700 text-white border-red-700' },
  { value: 'EXCUSED', label: 'Có phép', activeCls: 'bg-slate-700 text-white border-slate-700' },
];

export const TeacherClassClosingPanel: React.FC<TeacherClassClosingPanelProps> = ({
  teacherSlots,
  students,
  onRefresh,
}) => {
  const classOptions = useMemo(() => {
    const map = new Map<string, { centerClass: string; shiftLabel: string; subject: string }>();
    for (const sl of teacherSlots) {
      const key = `${sl.centerClass}__${sl.day}__${sl.timeRange}`;
      if (!map.has(key)) {
        map.set(key, {
          centerClass: sl.centerClass,
          shiftLabel: `${sl.day} · ${sl.timeRange}`,
          subject: sl.subject,
        });
      }
    }
    if (map.size === 0) {
      const distinct = Array.from(
        new Set(students.filter((s) => s.status === 'ACTIVE').map((s) => s.centerClass)),
      ).sort();
      for (const cls of distinct) {
        map.set(cls, { centerClass: cls, shiftLabel: 'Ca học chính', subject: 'Tổng hợp' });
      }
    }
    return Array.from(map.entries()).map(([key, val]) => ({ key, ...val }));
  }, [teacherSlots, students]);

  const [selectedKey, setSelectedKey] = useState<string>(classOptions[0]?.key || '');
  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [statusMap, setStatusMap] = useState<Record<string, ClosingStatus>>({});
  const [tagsMap, setTagsMap] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    savedAttendanceCount: number;
    presentCount: number;
    lateCount: number;
    excusedCount: number;
    unexcusedAbsentCount: number;
    unexcusedStudents: { id: string; name: string; code: string; parentPhone: string }[];
    createdNotesCount: number;
    parentSummaryText: string;
  } | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    if (!selectedKey && classOptions.length > 0) {
      setSelectedKey(classOptions[0].key);
    }
  }, [classOptions, selectedKey]);

  const selectedOption = useMemo(
    () => classOptions.find((o) => o.key === selectedKey) || classOptions[0] || null,
    [classOptions, selectedKey],
  );

  const classStudents = useMemo(() => {
    if (!selectedOption) return [];
    return students
      .filter((s) => s.status === 'ACTIVE' && studentBelongsToClass(s, selectedOption.centerClass))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  }, [students, selectedOption]);

  // Reset quick selections when switching class/shift
  useEffect(() => {
    setStatusMap({});
    setTagsMap({});
    setResult(null);
    setError('');
  }, [selectedKey, date]);

  const counts = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    let excused = 0;
    for (const st of classStudents) {
      const s = statusMap[st.id] || 'PRESENT';
      if (s === 'PRESENT' || s === 'MAKEUP_EVENING') present += 1;
      else if (s === 'LATE') late += 1;
      else if (s === 'ABSENT') absent += 1;
      else if (s === 'EXCUSED') excused += 1;
    }
    return { present, late, absent, excused };
  }, [classStudents, statusMap]);

  const toggleTag = (studentId: string, label: string) => {
    setTagsMap((prev) => {
      const cur = prev[studentId] || [];
      const next = cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label].slice(0, 3);
      return { ...prev, [studentId]: next };
    });
  };

  const handleCloseSession = async () => {
    if (!selectedOption || classStudents.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const entries = classStudents.map((st) => ({
        studentId: st.id,
        status: statusMap[st.id] || 'PRESENT',
        tags: tagsMap[st.id] || [],
      }));
      const res = await submitClassClosingSession({
        centerClass: selectedOption.centerClass,
        shiftLabel: selectedOption.shiftLabel,
        date,
        subject: selectedOption.subject,
        entries,
      });
      setResult(res.result);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể chốt ca học. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopySummary = () => {
    if (!result?.parentSummaryText) return;
    navigator.clipboard?.writeText(result.parentSummaryText);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
              <Zap className="w-4 h-4 text-blue-900 shrink-0" />
              <span>Chế độ Đóng ca 30 giây (Điểm danh ngược &amp; Nhận xét 1 chạm)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mặc định tất cả học sinh <strong>Có mặt</strong> — thầy cô chỉ chạm vào em trễ/vắng và chọn nhanh thẻ nhận xét, không cần gõ tay.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono-num shrink-0">
            <span className="text-emerald-700 font-bold">{counts.present} có mặt</span>
            <span className="text-slate-300">·</span>
            <span className="text-amber-700 font-bold">{counts.late} trễ</span>
            <span className="text-slate-300">·</span>
            <span className="text-red-700 font-bold">{counts.absent} vắng KP</span>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Chọn Lớp &amp; Ca dạy cần chốt
            </label>
            <select
              value={selectedKey}
              onChange={(e) => setSelectedKey(e.target.value)}
              className="w-full min-h-[44px] px-3 text-sm sm:text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
            >
              {classOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.centerClass} · {opt.shiftLabel} ({opt.subject})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Ngày học</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[44px] px-3 text-sm sm:text-xs font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
            />
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
            {error}
          </div>
        )}

        {classStudents.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg">
            Chưa có học sinh đang học trong lớp này.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {classStudents.map((st) => {
              const status = statusMap[st.id] || 'PRESENT';
              const pickedTags = tagsMap[st.id] || [];
              return (
                <div key={st.id} className="p-3.5 sm:p-4 bg-white space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-950 truncate">
                        {st.fullName}{' '}
                        <span className="text-xs font-mono-num font-normal text-slate-500">
                          ({st.code})
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        PH: {st.parentName} · {st.parentPhone}
                      </p>
                    </div>
                    <div className="grid grid-cols-4 sm:flex items-center gap-1.5 shrink-0">
                      {STATUS_OPTIONS.map((opt) => {
                        const active = status === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setStatusMap((prev) => ({ ...prev, [st.id]: opt.value }))
                            }
                            className={`min-h-[40px] sm:min-h-[34px] px-2.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? opt.activeCls
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick-Tap Behavior Chips (Zero typing) */}
                  {status !== 'ABSENT' && status !== 'EXCUSED' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {CLASS_CLOSING_BEHAVIOR_TAGS.map((tag) => {
                        const isPicked = pickedTags.includes(tag.label);
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            onClick={() => toggleTag(st.id, tag.label)}
                            className={`min-h-[32px] px-2.5 text-[11px] font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                              isPicked
                                ? tag.tone === 'POSITIVE'
                                  ? 'bg-blue-900 text-white border-blue-900'
                                  : 'bg-amber-600 text-white border-amber-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {isPicked ? '✓ ' : '+ '}
                            {tag.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              Tự động lưu điểm danh, đồng bộ nhận xét cho GV Trả bài và gửi cảnh báo ngay nếu có em vắng không phép.
            </span>
          </p>
          <button
            type="button"
            disabled={busy || classStudents.length === 0}
            onClick={() => void handleCloseSession()}
            className="min-h-[44px] px-5 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{busy ? 'Đang chốt ca...' : `Chốt ca ngay (${classStudents.length} HS)`}</span>
          </button>
        </div>
      </div>

      {/* Instant Post-Close Output: Unexcused Absence Alert + Ready-to-Copy Zalo Summary */}
      {result && (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                Đã chốt ca thành công: {result.presentCount} có mặt · {result.lateCount} trễ ·{' '}
                {result.unexcusedAbsentCount} vắng KP · {result.createdNotesCount} nhận xét mới
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopySummary}
              className="min-h-[38px] px-3.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copiedSummary ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSummary ? 'Đã chép báo cáo Zalo' : 'Chép báo cáo Zalo lớp'}</span>
            </button>
          </div>

          {result.unexcusedStudents.length > 0 && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg space-y-2">
              <p className="text-xs font-bold text-red-800 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Đã gửi cảnh báo khẩn cho Ban Quản trị — Gọi kiểm tra an toàn phụ huynh:</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {result.unexcusedStudents.map((u) => (
                  <a
                    key={u.id}
                    href={u.parentPhone ? `tel:${u.parentPhone.replace(/\D/g, '')}` : undefined}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-semibold text-red-900 bg-white border border-red-200 hover:bg-red-100 rounded-lg"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {u.name} ({u.parentPhone || 'Chưa có SĐT'})
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}

          <pre className="p-3 bg-white border border-emerald-200 rounded-lg text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
            {result.parentSummaryText}
          </pre>
        </div>
      )}
    </div>
  );
};
