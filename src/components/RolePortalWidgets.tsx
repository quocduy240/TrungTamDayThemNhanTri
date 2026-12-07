import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  BookOpenCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Code2,
  Cpu,
  Download,
  FileCheck2,
  Film,
  Laptop,
  Play,
  Send,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  AttendanceRecord,
  DailyStudyChecklistItem,
  LessonPrepRecord,
  MakeupClassRequest,
  NationalExam,
  QuickReviewMark,
  ScoreRecord,
  Student,
  StudentPedagogicalNote,
  TuitionRecord,
} from '../types';
import {
  createMakeupClassRequest,
  downloadProtectedLibraryItem,
  formatVnd,
  submitTeacherQuickReviewBatch,
  toggleDailyStudyChecklist,
  updateMakeupClassRequest,
} from '../lib/api';
import {
  formatRoomDisplay,
  getTodayIsoDate,
  MAKEUP_REASON_LABELS,
} from '../lib/upgradeWorkflowEngine';

// ============================================================
// 1. PARENT PORTAL: "HÔM NAY CON THẾ NÀO?" + 1-TOUCH EVENING MAKEUP
// ============================================================

interface ParentTodayStatusDashboardProps {
  student: Student;
  attendance: AttendanceRecord[];
  scores: ScoreRecord[];
  pedagogicalNotes: StudentPedagogicalNote[];
  makeupRequests: MakeupClassRequest[];
  studyChecklists: DailyStudyChecklistItem[];
  tuition: TuitionRecord[];
  onRefresh?: () => Promise<void>;
}

export const ParentTodayStatusDashboard: React.FC<ParentTodayStatusDashboardProps> = ({
  student,
  attendance,
  scores,
  pedagogicalNotes,
  makeupRequests,
  studyChecklists,
  tuition,
  onRefresh,
}) => {
  const todayIso = getTodayIsoDate();
  const [showMakeupForm, setShowMakeupForm] = useState(false);
  const [absenceDate, setAbsenceDate] = useState(todayIso);
  const [makeupDate, setMakeupDate] = useState(todayIso);
  const [reason, setReason] = useState<MakeupClassRequest['reason']>('TRUNG_THE_DUC');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const studentAttendance = useMemo(
    () => attendance.filter((a) => a.studentId === student.id),
    [attendance, student.id],
  );
  const todayAtt = useMemo(
    () => studentAttendance.find((a) => a.date === todayIso) || studentAttendance[0],
    [studentAttendance, todayIso],
  );

  const latestReviewNote = useMemo(
    () => pedagogicalNotes.find((n) => n.studentId === student.id),
    [pedagogicalNotes, student.id],
  );

  const todayChecklists = useMemo(
    () => studyChecklists.filter((c) => c.studentId === student.id && c.date === todayIso),
    [studyChecklists, student.id, todayIso],
  );

  const latestScore = useMemo(
    () => scores.find((sc) => sc.studentId === student.id),
    [scores, student.id],
  );

  const studentMakeups = useMemo(
    () => makeupRequests.filter((m) => m.studentId === student.id),
    [makeupRequests, student.id],
  );

  const studentTuition = useMemo(
    () => tuition.filter((t) => t.studentId === student.id),
    [tuition, student.id],
  );
  const totalUnpaid = useMemo(
    () => studentTuition.reduce((acc, t) => acc + Math.max(0, t.totalAmount - t.paidAmount), 0),
    [studentTuition],
  );

  async function handleSubmitMakeup(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await createMakeupClassRequest({
        studentId: student.id,
        absenceDate,
        makeupDate,
        makeupShift: 'Ca tối 17h30–19h00',
        reason,
        note: note.trim() || undefined,
      });
      setFeedback(
        `Đã xếp lịch học bù ${res.request.makeupShift} ngày ${res.request.makeupDate} (${formatRoomDisplay(res.request.assignedRoom)}). Giáo viên đã nhận thông báo.`,
      );
      setNote('');
      setShowMakeupForm(false);
      await onRefresh?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Chưa thể đăng ký học bù.');
    } finally {
      setSubmitting(false);
    }
  }

  const attendanceStatusLabel = (status?: AttendanceRecord['status']) => {
    if (status === 'PRESENT') return { text: 'Đã vào lớp đúng giờ', tone: 'text-emerald-700' };
    if (status === 'LATE') return { text: 'Vào lớp trễ giờ', tone: 'text-amber-700' };
    if (status === 'MAKEUP_EVENING')
      return { text: 'Đã xếp học bù ca tối 17h30–19h00', tone: 'text-blue-900' };
    if (status === 'EXCUSED') return { text: 'Nghỉ có phép', tone: 'text-slate-700' };
    if (status === 'ABSENT') return { text: 'Vắng buổi học', tone: 'text-rose-700' };
    return { text: 'Đang chờ ca học hôm nay', tone: 'text-slate-600' };
  };

  const attSummary = attendanceStatusLabel(todayAtt?.status);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wide text-blue-900">
            An tâm trong 10 giây · Cập nhật ngày {todayIso}
          </p>
          <h3 className="text-lg sm:text-xl font-extrabold text-slate-950 mt-0.5">
            Hôm nay con {student.fullName} thế nào?
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setShowMakeupForm((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[42px] text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <CalendarClock className="w-4 h-4 shrink-0" />
          <span>Báo nghỉ &amp; Đăng ký học bù 17h30–19h00</span>
        </button>
      </div>

      {/* 3-Card Daily Status Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Attendance */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-bold text-slate-700">1. Chuyên cần hôm nay</span>
            <UserCheck className="w-4 h-4 text-blue-900 shrink-0" />
          </div>
          <p className={`text-sm font-extrabold ${attSummary.tone}`}>{attSummary.text}</p>
          <p className="text-xs text-slate-600 leading-relaxed">
            {todayAtt
              ? `${todayAtt.date} · ${todayAtt.shiftLabel}${todayAtt.note ? ` — ${todayAtt.note}` : ''}`
              : `Lớp ${student.centerClass} · Tự động báo ngay khi thầy cô điểm danh.`}
          </p>
        </div>

        {/* Card 2: Daily 1-1 Review Session */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-bold text-slate-700">2. Ca Trả bài &amp; Soạn bài 1-1</span>
            <BookOpenCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          {latestReviewNote ? (
            <>
              <p
                className={`text-sm font-extrabold ${
                  latestReviewNote.type === 'REMEDIAL'
                    ? 'text-amber-800'
                    : 'text-emerald-700'
                }`}
              >
                {latestReviewNote.type === 'REMEDIAL'
                  ? 'GV đề xuất kèm thêm 1-1'
                  : 'Đã thuộc bài & làm đủ bài tập'}
              </p>
              <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                <strong>{latestReviewNote.authorName}:</strong> {latestReviewNote.content}
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-extrabold text-slate-800">
                {todayChecklists.length > 0
                  ? `Hoàn thành ${todayChecklists.filter((c) => c.studentDone).length}/${todayChecklists.length} mục bài tập`
                  : 'Đang theo dõi lịch trả bài tuần'}
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Tổ GV Quản nhiệm sẽ cập nhật nhận xét sau khi kết thúc ca trả bài.
              </p>
            </>
          )}
        </div>

        {/* Card 3: Latest Test Score & Tuition Transparency */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-bold text-slate-700">3. Bài kiểm tra gần nhất</span>
            <FileCheck2 className="w-4 h-4 text-blue-900 shrink-0" />
          </div>
          {latestScore ? (
            <>
              <p className="font-mono-num text-base font-extrabold text-slate-950">
                {latestScore.subject}: {latestScore.score} / 10
              </p>
              <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                {latestScore.aiSummary || `Ghi nhận ngày ${latestScore.date}`}
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-extrabold text-slate-800">Chưa có bài kiểm tra mới</p>
              <p className="text-xs text-slate-600">
                Học phí kỳ hiện tại:{' '}
                <strong className="font-mono-num text-slate-900">
                  {totalUnpaid === 0 ? 'Đã hoàn tất' : `Còn ${formatVnd(totalUnpaid)}`}
                </strong>
              </p>
            </>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* 1-Touch Absence & Auto Evening PE Makeup Booking Form */}
      {showMakeupForm && (
        <form
          onSubmit={handleSubmitMakeup}
          className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-blue-950">
                Báo nghỉ &amp; Tự động xếp học bù ca tối 17h30–19h00
              </h4>
              <p className="text-xs text-slate-600 mt-0.5">
                Đặc biệt hỗ trợ học sinh trùng tiết Thể dục tại trường: hệ thống tự động xếp chỗ ca tối miễn phí.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Ngày nghỉ buổi chính</label>
              <input
                type="date"
                required
                value={absenceDate}
                onChange={(e) => {
                  setAbsenceDate(e.target.value);
                  if (!makeupDate) setMakeupDate(e.target.value);
                }}
                className="w-full min-h-[40px] px-3 text-xs font-mono-num bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ngày học bù ca tối (17h30–19h00)
              </label>
              <input
                type="date"
                required
                value={makeupDate}
                onChange={(e) => setMakeupDate(e.target.value)}
                className="w-full min-h-[40px] px-3 text-xs font-mono-num bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Lý do báo nghỉ</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as MakeupClassRequest['reason'])}
                className="w-full min-h-[40px] px-3 text-xs bg-white border border-slate-300 rounded-lg"
              >
                {(Object.keys(MAKEUP_REASON_LABELS) as Array<MakeupClassRequest['reason']>).map((k) => (
                  <option key={k} value={k}>
                    {MAKEUP_REASON_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú thêm cho thầy cô (VD: Con cần ôn thêm bài Hình học)..."
              className="flex-1 min-h-[40px] px-3 text-xs bg-white border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Đang xếp ca bù...' : 'Xác nhận đăng ký ca bù'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Upcoming Makeup Confirmations */}
      {studentMakeups.length > 0 && (
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <p className="text-xs font-bold text-slate-700">Lịch học bù ca tối đã đăng ký:</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {studentMakeups.slice(0, 4).map((mk) => (
              <div
                key={mk.id}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900">
                    {mk.makeupDate} · {mk.makeupShift}
                  </p>
                  <p className="text-slate-600 truncate">
                    {mk.reasonLabel} · {formatRoomDisplay(mk.assignedRoom)}
                  </p>
                </div>
                <span
                  className={`font-bold shrink-0 ${
                    mk.status === 'CONFIRMED' || mk.status === 'COMPLETED'
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}
                >
                  {mk.status === 'CONFIRMED'
                    ? 'Đã xếp phòng'
                    : mk.status === 'COMPLETED'
                      ? 'Đã học bù'
                      : 'Chờ duyệt'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================
// 2. STUDENT PORTAL: DAILY STUDY & REVIEW CHECKLIST + BADGES
// ============================================================

interface StudentDailyChecklistCardProps {
  student: Student;
  checklists: DailyStudyChecklistItem[];
  attendance: AttendanceRecord[];
  pedagogicalNotes: StudentPedagogicalNote[];
  lessonPreps?: LessonPrepRecord[];
  exams?: NationalExam[];
  onStartExam?: (exam: NationalExam) => void;
  onRefresh?: () => Promise<void>;
}

export const StudentDailyChecklistCard: React.FC<StudentDailyChecklistCardProps> = ({
  student,
  checklists,
  attendance,
  pedagogicalNotes,
  lessonPreps = [],
  exams = [],
  onStartExam,
  onRefresh,
}) => {
  const todayIso = getTodayIsoDate();
  const [busyId, setBusyId] = useState<string>('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [downloadingPrepId, setDownloadingPrepId] = useState<string | null>(null);

  const items = useMemo(
    () => checklists.filter((c) => c.studentId === student.id && c.date === todayIso),
    [checklists, student.id, todayIso],
  );

  const presentStreak = useMemo(
    () => attendance.filter((a) => a.studentId === student.id && a.status === 'PRESENT').length,
    [attendance, student.id],
  );
  const praiseCount = useMemo(
    () => pedagogicalNotes.filter((n) => n.studentId === student.id && n.type === 'PRAISE').length,
    [pedagogicalNotes, student.id],
  );

  const matchedPreps = useMemo(() => {
    const exact = lessonPreps.filter((p) => p.grade === student.grade);
    return (exact.length > 0 ? exact : lessonPreps).slice(0, 3);
  }, [lessonPreps, student.grade]);

  const matchedExams = useMemo(() => {
    const exact = exams.filter((ex) => ex.grade === student.grade);
    return (exact.length > 0 ? exact : exams).slice(0, 2);
  }, [exams, student.grade]);

  async function handleToggle(item: DailyStudyChecklistItem) {
    setBusyId(item.id);
    try {
      await toggleDailyStudyChecklist({
        id: item.id,
        studentId: student.id,
        date: todayIso,
        studentDone: !item.studentDone,
      });
      await onRefresh?.();
    } finally {
      setBusyId('');
    }
  }

  async function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setAdding(true);
    try {
      await toggleDailyStudyChecklist({
        studentId: student.id,
        date: todayIso,
        subject: student.enrolledSubjects?.[0] || 'Tự học',
        taskTitle: newTaskTitle.trim(),
        studentDone: false,
      });
      setNewTaskTitle('');
      await onRefresh?.();
    } finally {
      setAdding(false);
    }
  }

  const completedCount = items.filter((i) => i.studentDone).length;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wide text-blue-900 flex items-center gap-1.5">
            <ClipboardCheck className="w-4 h-4 shrink-0" />
            <span>Soạn bài &amp; Trả bài hằng ngày · {todayIso}</span>
          </p>
          <h3 className="text-lg font-extrabold text-slate-950 mt-0.5">
            Checklist học tập của {student.fullName} ({student.centerClass})
          </h3>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-mono-num">{presentStreak} buổi chuyên cần</span>
          </div>
          <div className="flex items-center gap-1.5 text-amber-700 font-bold">
            <Award className="w-4 h-4 shrink-0" />
            <span className="font-mono-num">{praiseCount} lời khen GV</span>
          </div>
        </div>
      </div>

      {/* Checklist Items */}
      <div className="space-y-2.5">
        {items.map((item) => (
          <div
            key={item.id}
            className={`p-3.5 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
              item.teacherVerified
                ? 'border-emerald-200 bg-emerald-50/50'
                : item.studentDone
                  ? 'border-blue-200 bg-blue-50/40'
                  : 'border-slate-200 bg-white'
            }`}
          >
            <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
              <input
                type="checkbox"
                checked={item.studentDone}
                disabled={busyId === item.id}
                onChange={() => void handleToggle(item)}
                className="mt-1 w-4 h-4 rounded accent-blue-900 cursor-pointer shrink-0"
              />
              <div className="min-w-0">
                <p
                  className={`text-sm font-semibold ${
                    item.studentDone ? 'line-through text-slate-500' : 'text-slate-900'
                  }`}
                >
                  {item.taskTitle}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Môn {item.subject}
                  {item.teacherNote ? ` · GV nhắn: ${item.teacherNote}` : ''}
                </p>
              </div>
            </label>

            <div className="shrink-0 pl-7 sm:pl-0 text-xs font-bold">
              {item.teacherVerified ? (
                <span className="text-emerald-700 inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  GV đã duyệt Đạt
                </span>
              ) : item.studentDone ? (
                <span className="text-blue-900">Đã xong · Chờ GV trả bài</span>
              ) : (
                <span className="text-slate-400">Chưa đánh dấu</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Direct Links to Kho Bài soạn riêng & Kho Đề thi chuẩn */}
      {(matchedPreps.length > 0 || matchedExams.length > 0) && (
        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-3">
          {matchedPreps.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
              <p className="text-xs font-extrabold text-blue-900 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Kho Bài soạn riêng cho Khối {student.grade}</span>
              </p>
              <div className="space-y-1.5">
                {matchedPreps.map((prep) => (
                  <div
                    key={prep.id}
                    className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{prep.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {prep.subject} · Tuần {prep.weekNumber} · {prep.schoolTag}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingPrepId === prep.id}
                      onClick={async () => {
                        setDownloadingPrepId(prep.id);
                        try {
                          await downloadProtectedLibraryItem('lesson-preps', prep.id, `${prep.id}.txt`);
                        } finally {
                          setDownloadingPrepId(null);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>{downloadingPrepId === prep.id ? '...' : 'Tải'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {matchedExams.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
              <p className="text-xs font-extrabold text-emerald-800 flex items-center gap-1.5">
                <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                <span>Đề thi chuẩn GDPT 2018 Khối {student.grade}</span>
              </p>
              <div className="space-y-1.5">
                {matchedExams.map((ex) => (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{ex.title}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {ex.subject} · {ex.durationMinutes} phút · {ex.questions?.length || 0} câu
                      </p>
                    </div>
                    {onStartExam && (
                      <button
                        type="button"
                        onClick={() => onStartExam(ex)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>Làm ngay</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick Add Own Study Goal */}
      <form onSubmit={handleAddTask} className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
        <input
          type="text"
          value={newTaskTitle}
          onChange={(e) => setNewTaskTitle(e.target.value)}
          placeholder="Thêm việc cần soạn / ôn hôm nay (VD: Ôn 10 từ vựng Unit 5)..."
          className="flex-1 min-h-[40px] px-3.5 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
        />
        <button
          type="submit"
          disabled={adding || !newTaskTitle.trim()}
          className="px-4 min-h-[40px] text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-xl cursor-pointer whitespace-nowrap"
        >
          {adding ? 'Đang thêm...' : `Thêm mục (${completedCount}/${items.length})`}
        </button>
      </form>
    </div>
  );
};

// ============================================================
// 2B. STUDENT DIGITAL PORTFOLIO STEM (HỒ SƠ NĂNG LỰC SỐ)
// ============================================================

interface StudentDigitalPortfolioCardProps {
  student: Student;
  attendance: AttendanceRecord[];
  pedagogicalNotes: StudentPedagogicalNote[];
}

const STEM_PORTFOLIO_TRACKS = [
  {
    id: 'software_coding',
    title: 'Lập trình Phần mềm (Scratch · Python · Web)',
    projectLabel: 'Ứng dụng Ôn tập Công thức Toán – Trò chơi Tư duy',
    status: 'Đang rèn luyện',
    icon: Code2,
  },
  {
    id: 'arduino_robotics',
    title: 'Arduino & Robotics Tự động hóa',
    projectLabel: 'Mô hình Xe tránh vật cản siêu âm & Đèn thông minh',
    status: 'Sẵn sàng thực hành Lab',
    icon: Cpu,
  },
  {
    id: 'video_creator',
    title: 'Sáng tạo Nội dung & Sản xuất Video Số',
    projectLabel: 'Video Thuyết trình Dự án Học tập 2 phút',
    status: 'Sẵn sàng ghi hình Studio',
    icon: Film,
  },
  {
    id: 'advanced_it',
    title: 'Tin học Nâng cao (IC3 · MOS · AI Học tập)',
    projectLabel: 'Báo cáo Khoa học chuẩn Word/Excel & Slide thuyết trình',
    status: 'Đạt chuẩn cơ bản',
    icon: Laptop,
  },
];

export const StudentDigitalPortfolioCard: React.FC<StudentDigitalPortfolioCardProps> = ({
  student,
  attendance,
  pedagogicalNotes,
}) => {
  const praiseCount = pedagogicalNotes.filter((n) => n.studentId === student.id && n.type === 'PRAISE').length;
  const presentCount = attendance.filter((a) => a.studentId === student.id && a.status === 'PRESENT').length;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wide text-blue-900">
            Hồ sơ Năng lực Số (Digital Portfolio STEM) · Nhân Trí Long Xuyên
          </p>
          <h3 className="text-lg font-extrabold text-slate-950 mt-0.5">
            Sản phẩm Công nghệ &amp; Thành tích của {student.fullName}
          </h3>
        </div>
        <div className="text-xs text-slate-600 font-mono-num">
          Mã HS: <strong className="text-slate-950">{student.code}</strong> · {presentCount} buổi chuyên cần ·{' '}
          {praiseCount} ghi nhận khen ngợi
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {STEM_PORTFOLIO_TRACKS.map((track) => {
          const Icon = track.icon;
          return (
            <div
              key={track.id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Icon className="w-4 h-4 text-blue-900 shrink-0" />
                  <span className="text-[11px] font-bold text-blue-800">{track.status}</span>
                </div>
                <h4 className="text-xs font-extrabold text-slate-950 leading-snug">{track.title}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">{track.projectLabel}</p>
              </div>
              <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-200/80">
                Lưu trữ vĩnh viễn trên cổng Học sinh Nhân Trí
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================
// 3. TEACHER MOBILE-FIRST PANEL: 1-TOUCH GROUP REVIEW + TODAY MAKEUP LIST
// ============================================================

interface TeacherQuickGroupReviewPanelProps {
  students: Student[];
  makeupRequests: MakeupClassRequest[];
  onRefresh?: () => Promise<void>;
}

const QUICK_COMMENT_CHIPS = [
  'Tiến bộ rõ rệt',
  'Làm bài tập đầy đủ',
  'Cần ôn lại công thức',
  'Cần kèm thêm trình bày',
];

export const TeacherQuickGroupReviewPanel: React.FC<TeacherQuickGroupReviewPanelProps> = ({
  students,
  makeupRequests,
  onRefresh,
}) => {
  const todayIso = getTodayIsoDate();
  const classOptions = useMemo(
    () => Array.from(new Set(students.map((s) => s.centerClass).filter(Boolean))).sort(),
    [students],
  );
  const [selectedClass, setSelectedClass] = useState<string>(classOptions[0] || '');
  const [marks, setMarks] = useState<Record<string, QuickReviewMark>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [makeupBusyId, setMakeupBusyId] = useState<string>('');

  const groupStudents = useMemo(
    () =>
      students
        .filter((s) => (!selectedClass || s.centerClass === selectedClass) && s.status === 'ACTIVE')
        .slice(0, 12),
    [students, selectedClass],
  );

  const upcomingMakeups = useMemo(
    () =>
      makeupRequests.filter(
        (m) => m.status === 'PENDING' || m.status === 'CONFIRMED',
      ),
    [makeupRequests],
  );

  async function handleSaveBatch() {
    if (groupStudents.length === 0) return;
    setSaving(true);
    setSaveNotice(null);
    try {
      const entries = groupStudents.map((st) => ({
        studentId: st.id,
        mark: marks[st.id] || 'THUOC_BAI',
        note: notes[st.id] || undefined,
      }));
      const res = await submitTeacherQuickReviewBatch({
        date: todayIso,
        shiftLabel: 'Ca Trả bài & Soạn bài 1-1',
        subject: 'Trả bài 1-1',
        entries,
      });
      setSaveNotice(
        `Đã lưu điểm danh & kết quả trả bài cho ${res.savedCount} học sinh (${res.date}). Cổng Phụ huynh đã đồng bộ ngay!`,
      );
      await onRefresh?.();
    } catch (err) {
      setSaveNotice(err instanceof Error ? err.message : 'Chưa lưu được kết quả ca trả bài.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCompleteMakeup(req: MakeupClassRequest) {
    setMakeupBusyId(req.id);
    try {
      await updateMakeupClassRequest(req.id, { status: 'COMPLETED' });
      await onRefresh?.();
    } finally {
      setMakeupBusyId('');
    }
  }

  return (
    <div className="space-y-5">
      {/* Today's Evening PE / Absence Makeup Students Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wide text-amber-800 flex items-center gap-1.5">
              <Clock className="w-4 h-4 shrink-0" />
              <span>Lịch học bù ca tối 17h30–19h00 cần chuẩn bị tài liệu</span>
            </p>
            <h3 className="text-base font-extrabold text-slate-950 mt-0.5">
              {upcomingMakeups.length} học sinh đăng ký học bù đang mở
            </h3>
          </div>
        </div>

        {upcomingMakeups.length === 0 ? (
          <p className="text-xs text-slate-500">
            Hiện chưa có học sinh nào đăng ký học bù ca tối 17h30–19h00 hôm nay.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {upcomingMakeups.slice(0, 6).map((mk) => (
              <div
                key={mk.id}
                className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-extrabold text-slate-950">
                    {mk.studentName} · {mk.centerClass}
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    Ngày bù {mk.makeupDate} ({mk.makeupShift}) · {formatRoomDisplay(mk.assignedRoom)}
                  </p>
                  <p className="text-amber-900 font-medium mt-0.5">{mk.reasonLabel}</p>
                </div>
                <button
                  type="button"
                  disabled={makeupBusyId === mk.id}
                  onClick={() => void handleCompleteMakeup(mk)}
                  className="px-3 min-h-[36px] text-xs font-bold text-emerald-900 bg-emerald-100 hover:bg-emerald-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  {makeupBusyId === mk.id ? '...' : 'Xong ca bù'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 1-Touch Mobile-First Group Attendance & Review Grading */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wide text-blue-900 flex items-center gap-1.5">
              <Users className="w-4 h-4 shrink-0" />
              <span>Điểm danh &amp; Trả bài 1 chạm (Tối ưu điện thoại)</span>
            </p>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-950 mt-0.5">
              Đánh giá nhanh nhóm lớp · {todayIso}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="min-h-[40px] px-3 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl"
            >
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  Lớp {cls}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={saving || groupStudents.length === 0}
              onClick={() => void handleSaveBatch()}
              className="inline-flex items-center gap-1.5 px-4 min-h-[40px] text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Đang lưu...' : 'Lưu cả nhóm'}</span>
            </button>
          </div>
        </div>

        {saveNotice && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
            {saveNotice}
          </div>
        )}

        <div className="space-y-3">
          {groupStudents.map((st) => {
            const currentMark = marks[st.id] || 'THUOC_BAI';
            return (
              <div
                key={st.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-slate-950">
                      {st.fullName}{' '}
                      <span className="font-mono-num text-xs font-medium text-slate-500">
                        ({st.code})
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">{st.school}</p>
                  </div>

                  {/* 3 Big Touch-Friendly Buttons */}
                  <div className="grid grid-cols-3 gap-1.5 sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setMarks((prev) => ({ ...prev, [st.id]: 'THUOC_BAI' }))}
                      className={`min-h-[38px] px-2.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                        currentMark === 'THUOC_BAI'
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                      }`}
                    >
                      Thuộc bài
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarks((prev) => ({ ...prev, [st.id]: 'CAN_KEM_THEM' }))}
                      className={`min-h-[38px] px-2.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                        currentMark === 'CAN_KEM_THEM'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                      }`}
                    >
                      Cần kèm thêm
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarks((prev) => ({ ...prev, [st.id]: 'VANG' }))}
                      className={`min-h-[38px] px-2.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                        currentMark === 'VANG'
                          ? 'bg-rose-700 text-white border-rose-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                      }`}
                    >
                      Vắng
                    </button>
                  </div>
                </div>

                {/* Quick Comment Chips + Input */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_COMMENT_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setNotes((prev) => ({ ...prev, [st.id]: chip }))}
                      className="px-2 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 hover:border-blue-400 rounded-md cursor-pointer"
                    >
                      + {chip}
                    </button>
                  ))}
                  <input
                    type="text"
                    value={notes[st.id] || ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [st.id]: e.target.value }))}
                    placeholder="Ghi chú nhanh gửi Phụ huynh..."
                    className="flex-1 min-w-[160px] h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-md"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
