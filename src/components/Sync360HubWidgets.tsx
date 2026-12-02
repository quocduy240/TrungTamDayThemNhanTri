import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { verifyStudentScore } from '../lib/api';
import {
  buildStudent360Timeline,
  classifyNotificationPriority,
  computeExamClassAnalytics,
} from '../lib/unifiedSyncEngine';
import type {
  AppNotification,
  AttendanceRecord,
  ClassExamAssignment,
  NationalExam,
  SchoolScheduleItem,
  ScoreRecord,
  Student,
  StudentPedagogicalNote,
  TimetableChangeEvent,
} from '../types';

// ============================================================
// 1. TEACHER / ADMIN 1-CLICK SCORE APPROVAL QUEUE + CLASS EXAM PULSE
// ============================================================
interface TeacherScoreApprovalAndExamPulseProps {
  students: Student[];
  scores: ScoreRecord[];
  exams: NationalExam[];
  classExamAssignments: ClassExamAssignment[];
  onRefresh?: () => Promise<void> | void;
  onOpenCameraExamDigitize?: () => void;
}

export const TeacherScoreApprovalAndExamPulse: React.FC<TeacherScoreApprovalAndExamPulseProps> = ({
  students,
  scores,
  exams,
  classExamAssignments,
  onRefresh,
  onOpenCameraExamDigitize,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const pendingScores = useMemo(
    () =>
      (scores || []).filter(
        (s) => s.verificationStatus === 'PENDING_VERIFY' || s.verificationStatus === 'FLAGGED',
      ),
    [scores],
  );

  const studentAvgMap = useMemo(() => {
    const sums = new Map<string, { total: number; count: number }>();
    for (const s of scores || []) {
      if (s.verificationStatus === 'PENDING_VERIFY' || s.verificationStatus === 'REJECTED') continue;
      const cur = sums.get(s.studentId) || { total: 0, count: 0 };
      cur.total += s.score;
      cur.count += 1;
      sums.set(s.studentId, cur);
    }
    const out = new Map<string, number>();
    for (const [sid, val] of sums.entries()) {
      if (val.count > 0) out.set(sid, val.total / val.count);
    }
    return out;
  }, [scores]);

  const examAnalyticsList = useMemo(() => {
    return (classExamAssignments || []).slice(0, 6).map((asg) => {
      const exam = (exams || []).find((e) => e.id === asg.examId);
      const classStudents = (students || []).filter(
        (st) =>
          st.status === 'ACTIVE' &&
          String(st.centerClass).toLowerCase() === String(asg.targetClass).toLowerCase(),
      );
      return computeExamClassAnalytics(asg, exam, classStudents);
    });
  }, [classExamAssignments, exams, students]);

  const handleVerify = async (scoreId: string, status: 'VERIFIED' | 'FLAGGED') => {
    setBusyId(scoreId);
    setNotice(null);
    try {
      await verifyStudentScore({ scoreId, status });
      setNotice(
        status === 'VERIFIED'
          ? 'Đã duyệt điểm thành công — Sổ điểm GDPT 2018 & thông báo Phụ huynh đã đồng bộ tức thời!'
          : 'Đã đánh dấu bài cần kiểm tra lại và gửi phản hồi tới học sinh/phụ huynh.',
      );
      await onRefresh?.();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái duyệt điểm.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          {notice}
        </div>
      )}

      {/* 1A. 1-Click Score Approval Queue */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-950">
              Hàng đợi duyệt điểm chụp ảnh 1 chạm ({pendingScores.length})
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Học sinh/Phụ huynh chụp bài kiểm tra ở trường sẽ đổ thẳng về đây — duyệt 1 chạm để đồng bộ Sổ điểm &amp; báo Phụ huynh.
            </p>
          </div>
        </div>

        {pendingScores.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            Hiện không có bài kiểm tra chụp ảnh nào đang chờ duyệt. Mọi điểm số đã đồng bộ chuẩn xác.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {pendingScores.map((sc) => {
              const prevAvg = studentAvgMap.get(sc.studentId);
              const isAnomaly = prevAvg !== undefined && Math.abs(sc.score - prevAvg) >= 2.5;
              return (
                <div
                  key={sc.id}
                  className="p-3.5 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-bold text-slate-950">{sc.studentName}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-blue-900">{sc.subject}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono-num font-bold text-slate-950">
                        {sc.score.toFixed(1)}/10
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 font-mono-num">{sc.date}</span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {sc.aiSummary || `Bài kiểm tra ${sc.examType}`}
                    </p>
                    {isAnomaly && (
                      <p className="text-[11px] font-semibold text-amber-800 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Chênh lệch bất thường so với TB gần nhất ({prevAvg!.toFixed(1)}/10) — nên soi lại ảnh gốc.
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {sc.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewUrl(sc.imageUrl!)}
                        className="min-h-[38px] px-3 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Soi ảnh gốc</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === sc.id}
                      onClick={() => handleVerify(sc.id, 'FLAGGED')}
                      className="min-h-[38px] px-3 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Cần kiểm tra lại</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === sc.id}
                      onClick={() => handleVerify(sc.id, 'VERIFIED')}
                      className="min-h-[38px] px-3.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      {busyId === sc.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Duyệt &amp; Báo Phụ huynh</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 1B. Class Exam Pulse & Top Missed Questions Heatmap */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-950">
              Tiến độ Đề đã phát &amp; Top câu cả lớp sai nhiều nhất
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Biết ngay câu nào học sinh hay nhầm trước khi bước vào buổi dạy kế tiếp để chữa tập trung đúng chỗ hổng.
            </p>
          </div>
          {onOpenCameraExamDigitize && (
            <button
              type="button"
              onClick={onOpenCameraExamDigitize}
              className="min-h-[40px] px-3.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Camera className="w-4 h-4" />
              <span>Chụp đề giấy -&gt; Phát cho lớp</span>
            </button>
          )}
        </div>

        {examAnalyticsList.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            Chưa có đề nào được phát trực tiếp cho lớp. Bấm &quot;Chụp đề giấy -&gt; Phát cho lớp&quot; để số hóa đề thi trong 15 giây.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {examAnalyticsList.map((an) => (
              <div key={an.assignmentId} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-blue-900">
                      Lớp {an.targetClass} · {an.subject} · Hạn {an.dueDate}
                    </p>
                    <h4 className="text-sm font-bold text-slate-950 mt-0.5 truncate">
                      {an.examTitle}
                    </h4>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono-num font-bold text-slate-950">
                      {an.submittedCount}/{an.totalClassStudents} HS nộp
                    </p>
                    <p className="text-[11px] font-mono-num text-slate-500">
                      TB: {an.averageScore !== null ? `${an.averageScore.toFixed(1)}/10` : 'Chưa có'}
                    </p>
                  </div>
                </div>

                {an.topMissedQuestions.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Chưa ghi nhận câu sai tập trung nào (đang chờ học sinh nộp bài).
                  </p>
                ) : (
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <p className="text-[11px] font-bold text-red-800">
                      Top câu sai nhiều nhất cần giảng lại trên lớp:
                    </p>
                    {an.topMissedQuestions.slice(0, 3).map((q) => (
                      <div key={q.questionId} className="text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 truncate">
                            Câu {q.questionIndex || '?'}: {q.prompt}
                          </span>
                          <span className="font-mono-num font-bold text-red-700 shrink-0">
                            {q.missCount} HS sai ({q.missRatePercent}%)
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          HS nhầm: {q.missedStudentNames.join(', ')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Simple Safe Image Lightbox */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full overflow-hidden border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">Ảnh bài kiểm tra gốc lưu trên kho R2</span>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="text-xs font-semibold text-blue-900 cursor-pointer"
              >
                Đóng
              </button>
            </div>
            <div className="p-3 max-h-[80vh] overflow-auto bg-slate-50">
              <img
                src={previewUrl}
                alt="Ảnh bài kiểm tra gốc"
                referrerPolicy="no-referrer"
                className="w-full h-auto rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================
// 2. STUDENT / PARENT ASSIGNED EXAMS CARD ("ĐỀ GIÁO VIÊN VỪA GIAO")
// ============================================================
interface StudentAssignedExamsAndSyncCardProps {
  student: Student;
  assignments: ClassExamAssignment[];
  exams: NationalExam[];
  onStartExam?: (exam: NationalExam, assignmentId: string) => void;
  onOpenCameraIntake?: () => void;
}

export const StudentAssignedExamsAndSyncCard: React.FC<StudentAssignedExamsAndSyncCardProps> = ({
  student,
  assignments,
  exams,
  onStartExam,
  onOpenCameraIntake,
}) => {
  const myAssignments = useMemo(
    () =>
      (assignments || []).filter(
        (a) => String(a.targetClass).toLowerCase() === String(student.centerClass).toLowerCase(),
      ),
    [assignments, student.centerClass],
  );

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-950">
            Đề luyện tập giáo viên vừa giao · Lớp {student.centerClass}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Làm trực tuyến — kết quả chấm và các câu cần sửa sai 5 phút tự động đồng bộ về Giáo viên &amp; Phụ huynh.
          </p>
        </div>
        {onOpenCameraIntake && (
          <button
            type="button"
            onClick={onOpenCameraIntake}
            className="min-h-[38px] px-3.5 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span>Chụp bài điểm / TKB trường</span>
          </button>
        )}
      </div>

      {myAssignments.length === 0 ? (
        <p className="text-xs text-slate-500 py-1">
          Chưa có đề luyện tập bắt buộc mới nào cho lớp {student.centerClass}. Em có thể tự luyện thêm trong Ngân hàng đề GDPT 2018 bên dưới.
        </p>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {myAssignments.map((asg) => {
            const mySub = (asg.submissions || []).find((s) => s.studentId === student.id);
            const matchedExam = (exams || []).find((e) => e.id === asg.examId);
            return (
              <div
                key={asg.id}
                className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span className="font-semibold text-blue-900">{asg.subject}</span>
                    <span>·</span>
                    <span>Giao bởi {asg.assignedBy}</span>
                    <span>·</span>
                    <span className="font-mono-num">Hạn {asg.dueDate}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-950">{asg.examTitle}</p>
                  {mySub && (
                    <p className="text-xs text-emerald-800 font-mono-num">
                      Đã hoàn thành: {mySub.score.toFixed(1)}/10 (Đúng {mySub.correctCount}/{mySub.totalQuestions} câu)
                    </p>
                  )}
                </div>
                {matchedExam && onStartExam && (
                  <button
                    type="button"
                    onClick={() => onStartExam(matchedExam, asg.id)}
                    className={`min-h-[40px] px-4 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                      mySub
                        ? 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                        : 'text-white bg-blue-900 hover:bg-blue-800'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>{mySub ? 'Làm lại đề' : 'Làm đề ngay'}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ============================================================
// 3. UNIFIED 360° STUDENT TIMELINE + SMART NOTIFICATION PRIORITY FILTER
// ============================================================
interface UnifiedStudent360TimelineProps {
  student: Student;
  scores: ScoreRecord[];
  attendance: AttendanceRecord[];
  timetableChanges: TimetableChangeEvent[];
  schoolSchedules: SchoolScheduleItem[];
  classExamAssignments: ClassExamAssignment[];
  pedagogicalNotes: StudentPedagogicalNote[];
  notifications?: AppNotification[];
}

export const UnifiedStudent360Timeline: React.FC<UnifiedStudent360TimelineProps> = ({
  student,
  scores,
  attendance,
  timetableChanges,
  schoolSchedules,
  classExamAssignments,
  pedagogicalNotes,
  notifications = [],
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'SCORE' | 'EXAM' | 'TIMETABLE' | 'ATTENDANCE'>('ALL');
  const [urgentOnly, setUrgentOnly] = useState(false);

  const items = useMemo(
    () =>
      buildStudent360Timeline(
        {
          students: [student],
          scores,
          attendance,
          timetableChanges,
          schoolSchedules,
          classExamAssignments,
          pedagogicalNotes,
        },
        student.id,
      ),
    [student, scores, attendance, timetableChanges, schoolSchedules, classExamAssignments, pedagogicalNotes],
  );

  const filtered = useMemo(() => {
    return items.filter((it) => {
      if (urgentOnly && it.priority !== 'URGENT') return false;
      if (categoryFilter === 'ALL') return true;
      if (categoryFilter === 'TIMETABLE') {
        return it.category === 'TIMETABLE' || it.category === 'SCHOOL_EXAM';
      }
      return it.category === categoryFilter;
    });
  }, [items, categoryFilter, urgentOnly]);

  const urgentNotifCount = useMemo(
    () => notifications.filter((n) => classifyNotificationPriority(n) === 'URGENT').length,
    [notifications],
  );

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-950">
            Nhật ký Học tập Hợp nhất 360° · {student.fullName}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Cùng một nguồn dữ liệu thời gian thực cho Học sinh, Phụ huynh và Giáo viên ({items.length} sự kiện gần nhất
            {urgentNotifCount > 0 ? ` · ${urgentNotifCount} tin ưu tiên cao` : ''}).
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                ['ALL', 'Tất cả'],
                ['SCORE', 'Điểm số'],
                ['EXAM', 'Đề thi'],
                ['TIMETABLE', 'Lịch học'],
                ['ATTENDANCE', 'Điểm danh'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setCategoryFilter(val)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  categoryFilter === val
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setUrgentOnly((u) => !u)}
            className={`min-h-[34px] px-3 text-xs font-semibold rounded-lg border cursor-pointer whitespace-nowrap ${
              urgentOnly
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            Chỉ hiện tin khẩn
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-xs text-slate-500 py-3">
          Chưa có sự kiện nào khớp bộ lọc hiện tại.
        </p>
      ) : (
        <div className="divide-y divide-slate-100">
          {filtered.slice(0, 15).map((item) => (
            <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                  <span
                    className={`font-semibold ${
                      item.priority === 'URGENT' ? 'text-amber-800' : 'text-blue-900'
                    }`}
                  >
                    {item.badgeText || item.category}
                  </span>
                  <span>·</span>
                  <span className="font-mono-num">
                    {String(item.timestamp || '').slice(0, 16).replace('T', ' ')}
                  </span>
                  {item.actor && (
                    <>
                      <span>·</span>
                      <span>{item.actor}</span>
                    </>
                  )}
                </div>
                <p className="text-xs sm:text-sm font-bold text-slate-950">{item.title}</p>
                <p className="text-xs text-slate-600">{item.detail}</p>
              </div>
              {item.mediaUrl && (
                <a
                  href={item.mediaUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-blue-900 hover:underline inline-flex items-center gap-1 shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Xem ảnh gốc</span>
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
