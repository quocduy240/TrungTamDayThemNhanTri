import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Loader2,
  RefreshCw,
  Share2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { BRIGHT_TAG_OPTIONS } from '../lib/learningRadarCatalog';
import {
  TeacherClassBriefingDrawer,
  type StudentClassBriefingClient,
} from './TeacherClassBriefingDrawer';

type RecitationStatus = 'GOOD' | 'NEED_HELP' | 'MISSING_HW';

interface OpenInterventionHint {
  count: number;
  weakTopic: string;
  status: string;
  slaDueAt: string;
  overdue: boolean;
}

interface PocketStudent {
  id: string;
  code: string;
  fullName: string;
  centerClass: string;
  grade: number;
  school: string;
  parentName?: string;
}

interface PocketLogRecord {
  id: string;
  studentId: string;
  studentCode: string;
  centerClass: string;
  sessionDate: string;
  teacherName: string;
  status: RecitationStatus;
  tags: string[];
  note: string;
  updatedAt: string;
}

interface PocketCheckinResponse {
  ok: boolean;
  sessionDate: string;
  selectedClass: string;
  classes: string[];
  students: PocketStudent[];
  logs: PocketLogRecord[];
}

const PRESET_TAGS = [
  'Chữ đẹp, làm nhanh',
  'Thuộc kỹ công thức',
  'Cần ôn lại công thức',
  'Đã bù bài đầy đủ',
  'Cần luyện thêm đề trường',
  'Tập trung tốt',
] as const;

export const TeacherPocketCheckin: React.FC = () => {
  const [sessionDate, setSessionDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [classes, setClasses] = useState<string[]>([]);
  const [students, setStudents] = useState<PocketStudent[]>([]);
  const [logsByStudent, setLogsByStudent] = useState<Record<string, PocketLogRecord>>({});
  const [loading, setLoading] = useState(false);
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [digestBusyId, setDigestBusyId] = useState<string | null>(null);
  const [copiedStudentId, setCopiedStudentId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [openInterventionsByStudent, setOpenInterventionsByStudent] = useState<
    Record<string, OpenInterventionHint>
  >({});
  const [briefingByStudent, setBriefingByStudent] = useState<
    Record<string, StudentClassBriefingClient>
  >({});
  const [activeBriefingStudentId, setActiveBriefingStudentId] = useState<string | null>(null);

  const loadData = useCallback(
    async (cls?: string, dateStr?: string) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (cls) params.set('centerClass', cls);
        if (dateStr) params.set('date', dateStr);
        const res = await apiRequest<PocketCheckinResponse>(
          `/api/v1/pocket-checkin?${params.toString()}`,
        );
        setClasses(res.classes || []);
        if (!cls && res.selectedClass) {
          setSelectedClass(res.selectedClass);
        }
        setStudents(res.students || []);
        const map: Record<string, PocketLogRecord> = {};
        for (const l of res.logs || []) {
          map[l.studentId] = l;
        }
        setLogsByStudent(map);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách nhóm trả bài lúc này.',
        );
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadData(selectedClass || undefined, sessionDate);
  }, [selectedClass, sessionDate, loadData]);

  useEffect(() => {
    apiRequest<{ openByStudent?: Record<string, OpenInterventionHint> }>(
      '/api/v1/learning-radar/summary-badges',
    )
      .then((res) => setOpenInterventionsByStudent(res.openByStudent || {}))
      .catch(() => {
        // non-blocking
      });
  }, []);

  useEffect(() => {
    if (!selectedClass) return;
    const params = new URLSearchParams({ centerClass: selectedClass, date: sessionDate });
    apiRequest<{ ok?: boolean; students?: StudentClassBriefingClient[] }>(
      `/api/v1/pedagogy/class-briefing?${params.toString()}`,
    )
      .then((res) => {
        const next: Record<string, StudentClassBriefingClient> = {};
        for (const item of res.students || []) next[item.studentId] = item;
        setBriefingByStudent(next);
      })
      .catch(() => {
        // non-blocking
      });
  }, [selectedClass, sessionDate]);

  const summary = useMemo(() => {
    let good = 0;
    let needHelp = 0;
    let missing = 0;
    for (const s of students) {
      const log = logsByStudent[s.id];
      if (!log) continue;
      if (log.status === 'GOOD') good++;
      else if (log.status === 'NEED_HELP') needHelp++;
      else if (log.status === 'MISSING_HW') missing++;
    }
    return { good, needHelp, missing, checked: good + needHelp + missing, total: students.length };
  }, [students, logsByStudent]);

  async function saveRecitation(
    student: PocketStudent,
    nextStatus: RecitationStatus,
    nextTags: string[],
  ) {
    setSavingStudentId(student.id);
    setError('');
    try {
      const res = await apiRequest<{ ok: boolean; log: PocketLogRecord }>(
        '/api/v1/pocket-checkin',
        {
          method: 'POST',
          body: JSON.stringify({
            studentId: student.id,
            sessionDate,
            status: nextStatus,
            tags: nextTags,
          }),
        },
      );
      setLogsByStudent((prev) => ({ ...prev, [student.id]: res.log }));
      setFeedback(`Đã lưu trả bài em ${student.fullName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa lưu được trạng thái trả bài.');
    } finally {
      setSavingStudentId(null);
    }
  }

  function handleToggleTag(student: PocketStudent, tag: string) {
    const existing = logsByStudent[student.id];
    const currentStatus: RecitationStatus = existing?.status || 'GOOD';
    const currentTags = existing?.tags || [];
    const nextTags = currentTags.includes(tag)
      ? currentTags.filter((t) => t !== tag)
      : [...currentTags, tag].slice(0, 6);
    void saveRecitation(student, currentStatus, nextTags);
  }

  async function handleCopyWeeklyDigestZalo(student: PocketStudent) {
    setDigestBusyId(student.id);
    setError('');
    try {
      const res = await apiRequest<{
        ok: boolean;
        url: string;
        zaloText: string;
      }>('/api/v1/digest/issue', {
        method: 'POST',
        body: JSON.stringify({ studentId: student.id }),
      });
      await navigator.clipboard?.writeText(res.zaloText);
      setCopiedStudentId(student.id);
      setFeedback(`Đã chép tin nhắn Sổ liên lạc tuần kèm link bảo mật cho em ${student.fullName} — Dán thẳng vào Zalo phụ huynh!`);
      window.setTimeout(() => {
        setCopiedStudentId((cur) => (cur === student.id ? null : cur));
      }, 3000);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Chưa tạo được link Sổ liên lạc tuần lúc này.',
      );
    } finally {
      setDigestBusyId(null);
    }
  }

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
            <ClipboardCheck className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Teacher Pocket Mode · Tổ Giáo viên Trả kiểm bài 1-chạm</span>
          </p>
          <h3 className="text-base sm:text-lg font-extrabold text-slate-950 mt-0.5">
            Chấm trả bài nhóm nhỏ 6–7 em &amp; Gửi Sổ liên lạc Zalo
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Chọn lớp trả bài"
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900"
          >
            {classes.length === 0 ? (
              <option value="">Đang tải lớp...</option>
            ) : (
              classes.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))
            )}
          </select>

          <input
            type="date"
            aria-label="Chọn ngày trả bài"
            value={sessionDate}
            onChange={(e) => setSessionDate(e.target.value)}
            className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-slate-50 text-xs font-mono-num font-bold text-slate-900"
          />

          <button
            type="button"
            onClick={() => void loadData(selectedClass || undefined, sessionDate)}
            className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Live Counter Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
          <p className="text-[11px] text-slate-500">Đã chấm hôm nay</p>
          <p className="text-sm font-extrabold font-mono-num text-slate-950">
            {summary.checked} / {summary.total} em
          </p>
        </div>
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2">
          <p className="text-[11px] text-emerald-700">Thuộc bài tốt</p>
          <p className="text-sm font-extrabold font-mono-num text-emerald-900">{summary.good}</p>
        </div>
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
          <p className="text-[11px] text-amber-800">Cần kèm thêm</p>
          <p className="text-sm font-extrabold font-mono-num text-amber-950">{summary.needHelp}</p>
        </div>
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2">
          <p className="text-[11px] text-rose-700">Chưa làm BT</p>
          <p className="text-sm font-extrabold font-mono-num text-rose-900">{summary.missing}</p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}
      {feedback && !error && (
        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
          {feedback}
        </div>
      )}

      {loading && students.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500">Đang tải danh sách học sinh...</div>
      ) : students.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
          Chưa có học sinh hoạt động trong lớp {selectedClass || 'đang chọn'}.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {students.map((st) => {
            const log = logsByStudent[st.id];
            const isSaving = savingStudentId === st.id;
            const isDigestBusy = digestBusyId === st.id;
            const isCopied = copiedStudentId === st.id;
            return (
              <div
                key={st.id}
                className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-extrabold text-slate-950 truncate">{st.fullName}</p>
                      {openInterventionsByStudent[st.id] && (
                        <span
                          title={openInterventionsByStudent[st.id].weakTopic}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                            openInterventionsByStudent[st.id].overdue
                              ? 'bg-rose-600 text-white'
                              : 'bg-amber-200 text-amber-950'
                          }`}
                        >
                          Cần kèm ({openInterventionsByStudent[st.id].count})
                        </span>
                      )}
                      {(briefingByStudent[st.id]?.openTasks.length ||
                        briefingByStudent[st.id]?.srsDueTodayCount ||
                        briefingByStudent[st.id]?.progressCardReady) ? (
                        <button
                          type="button"
                          onClick={() => setActiveBriefingStudentId(st.id)}
                          className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#0F2942] text-amber-300 hover:bg-blue-950 shrink-0 cursor-pointer"
                        >
                          {briefingByStudent[st.id].openTasks.length > 0
                            ? `Bù hổng (${briefingByStudent[st.id].openTasks.length}) · SRS ${briefingByStudent[st.id].srsDueTodayCount}`
                            : briefingByStudent[st.id].progressCardReady
                              ? 'Thẻ tiến bộ Zalo ★'
                              : `SRS hôm nay (${briefingByStudent[st.id].srsDueTodayCount})`}
                        </button>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      <span className="font-mono-num font-bold text-slate-700">{st.code}</span> ·{' '}
                      {st.centerClass} · {st.school}
                    </p>
                    {openInterventionsByStudent[st.id]?.weakTopic && (
                      <p className="text-[11px] font-semibold text-rose-800 truncate mt-0.5">
                        Gỡ nút thắt: {openInterventionsByStudent[st.id].weakTopic}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isDigestBusy}
                    onClick={() => void handleCopyWeeklyDigestZalo(st)}
                    className="min-h-[36px] px-2.5 rounded-lg bg-white border border-blue-200 hover:bg-blue-50 text-blue-900 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {isDigestBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isCopied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                    <span>{isCopied ? 'Đã chép Zalo!' : 'Chép Zalo tuần'}</span>
                  </button>
                </div>

                {/* 1-Tap 3-State Action Row */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void saveRecitation(st, 'GOOD', log?.tags || [])}
                    className={`min-h-[44px] px-2 rounded-xl text-xs font-extrabold border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      log?.status === 'GOOD'
                        ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                        : 'bg-white border-emerald-200 text-emerald-800 hover:bg-emerald-50'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Thuộc tốt</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void saveRecitation(st, 'NEED_HELP', log?.tags || [])}
                    className={`min-h-[44px] px-2 rounded-xl text-xs font-extrabold border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      log?.status === 'NEED_HELP'
                        ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-xs'
                        : 'bg-white border-amber-200 text-amber-800 hover:bg-amber-50'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Cần kèm</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void saveRecitation(st, 'MISSING_HW', log?.tags || [])}
                    className={`min-h-[44px] px-2 rounded-xl text-xs font-extrabold border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      log?.status === 'MISSING_HW'
                        ? 'bg-rose-600 border-rose-600 text-white shadow-xs'
                        : 'bg-white border-rose-200 text-rose-800 hover:bg-rose-50'
                    }`}
                  >
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Chưa BT</span>
                  </button>
                </div>

                {/* 2-Second BRIGHT:* Recognition Chips (stored in tags_json) */}
                <div className="space-y-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    <span>Điểm sáng (tùy chọn · 1 chạm)</span>
                  </p>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {BRIGHT_TAG_OPTIONS.map((opt) => {
                      const active = (log?.tags || []).includes(opt.code);
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          disabled={isSaving}
                          title={opt.description}
                          onClick={() => handleToggleTag(st, opt.code)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            active
                              ? 'bg-amber-500 border-amber-600 text-slate-950 shadow-2xs'
                              : 'bg-amber-50/70 border-amber-200 text-amber-950 hover:bg-amber-100'
                          }`}
                        >
                          {active ? '★ ' : '+ '}
                          {opt.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Preset Tags */}
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_TAGS.map((tag) => {
                    const active = (log?.tags || []).includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleToggleTag(st, tag)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-blue-900 border-blue-900 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>

                {log && (
                  <p className="text-[11px] text-slate-500 flex items-center justify-between">
                    <span>Cập nhật bởi: {log.teacherName || 'GV Trả bài'}</span>
                    <span className="font-mono-num">
                      {new Date(log.updatedAt).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
      <TeacherClassBriefingDrawer
        student={activeBriefingStudentId ? briefingByStudent[activeBriefingStudentId] || null : null}
        onClose={() => setActiveBriefingStudentId(null)}
        onTaskCompleted={(sid, taskId, zaloText) => {
          setBriefingByStudent((prev) => {
            const cur = prev[sid];
            if (!cur) return prev;
            const remaining = cur.openTasks.filter((t) => t.id !== taskId);
            return {
              ...prev,
              [sid]: {
                ...cur,
                openTasks: remaining,
                progressCardReady: true,
                progressZaloText: zaloText || cur.progressZaloText,
              },
            };
          });
          setFeedback('Đã đóng cảnh báo Learning Radar và tạo Thẻ tiến bộ Zalo!');
        }}
      />
    </section>
  );
};
