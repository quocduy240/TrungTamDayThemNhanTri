import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';

export interface MicroRemedialTaskClient {
  id: string;
  studentId: string;
  subject: string;
  topic: string;
  triggerSource: string;
  sourceRefId: string;
  questionIds: string[];
  status: 'OPEN' | 'DONE';
  assignedSessionDate: string;
}

export interface StudentBriefingMistakeClient {
  questionId: string;
  topic: string;
  stemPreview: string;
  wrongCount: number;
  boxLevel: number;
  isDueToday: boolean;
}

export interface StudentClassBriefingClient {
  studentId: string;
  studentCode: string;
  fullName: string;
  centerClass: string;
  openTasks: MicroRemedialTaskClient[];
  srsDueTodayCount: number;
  srsTotalActiveCount: number;
  topMistakes: StudentBriefingMistakeClient[];
  recentResolvedCount: number;
  progressCardReady: boolean;
  progressZaloText: string;
}

interface TeacherClassBriefingDrawerProps {
  student: StudentClassBriefingClient | null;
  onClose: () => void;
  onTaskCompleted: (studentId: string, taskId: string, zaloText: string) => void;
}

export const TeacherClassBriefingDrawer: React.FC<TeacherClassBriefingDrawerProps> = ({
  student,
  onClose,
  onTaskCompleted,
}) => {
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [latestZaloText, setLatestZaloText] = useState<string>('');
  const [copiedZalo, setCopiedZalo] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!student) return null;
  const currentStudent = student;

  const activeZaloText = latestZaloText || currentStudent.progressZaloText;

  async function handleCompleteTask(task: MicroRemedialTaskClient) {
    setBusyTaskId(task.id);
    setErrorMsg('');
    try {
      const res = await apiRequest<{
        ok: boolean;
        progressCardReady: boolean;
        zaloText: string;
      }>(`/api/v1/pedagogy/remedial-tasks/${encodeURIComponent(task.id)}/complete`, {
        method: 'POST',
        body: JSON.stringify({
          studentId: currentStudent.studentId,
          studentName: currentStudent.fullName,
          centerClass: currentStudent.centerClass,
          resolutionNote: `GV chốt bù lỗ hổng 5 phút đầu giờ (${task.topic})`,
        }),
      });
      if (res.zaloText) setLatestZaloText(res.zaloText);
      onTaskCompleted(currentStudent.studentId, task.id, res.zaloText || '');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Chưa cập nhật được trạng thái hoàn thành.',
      );
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleCopyZalo() {
    if (!activeZaloText) return;
    try {
      await navigator.clipboard?.writeText(activeZaloText);
      setCopiedZalo(true);
      window.setTimeout(() => setCopiedZalo(false), 2500);
    } catch {
      setErrorMsg('Không thể sao chép tự động, thầy cô vui lòng bôi đen đoạn tin bên dưới.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Hồ sơ bù lỗ hổng đầu giờ của ${student.fullName}`}
    >
      <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="px-5 py-4 bg-[#0F2942] text-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <BookOpenCheck className="w-3.5 h-3.5" />
              <span>Chốt lỗ hổng 5 phút đầu giờ · Zero-LLM</span>
            </p>
            <h4 className="text-base font-extrabold truncate mt-0.5">{student.fullName}</h4>
            <p className="text-xs text-blue-100/90 mt-0.5">
              <span className="font-mono-num font-bold">{student.studentCode}</span> ·{' '}
              {student.centerClass} · SRS đến hạn hôm nay:{' '}
              <span className="font-extrabold text-amber-300">{student.srsDueTodayCount}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng nhắc đầu giờ"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          {/* Section 1: Open Micro-Remedial Packs (max 2) */}
          <div className="space-y-2.5">
            <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              <span>Gói bù lỗ hổng 5 câu đang mở ({student.openTasks.length})</span>
            </h5>
            {student.openTasks.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-medium">
                Em {student.fullName} hiện không còn gói bù lỗ hổng tồn đọng.
              </div>
            ) : (
              student.openTasks.map((task) => {
                const isBusy = busyTaskId === task.id;
                return (
                  <div
                    key={task.id}
                    className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-[#0F2942] text-white">
                          {task.subject}
                        </span>
                        <span className="ml-1.5 text-[10px] font-bold text-amber-900">
                          {task.triggerSource === 'SRS_MISTAKE'
                            ? 'Lặp lỗi SRS ≥ 2 lần'
                            : 'Điểm TT22 < 6.5'}
                        </span>
                        <p className="text-sm font-extrabold text-slate-900 mt-1">{task.topic}</p>
                      </div>
                      <span className="text-[11px] font-mono-num font-bold text-slate-600 shrink-0">
                        {task.questionIds.length} câu
                      </span>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-2">
                      <img
                        src={`/api/v1/diagrams/${
                          /hình|tam giác|góc|đường tròn/i.test(`${task.subject} ${task.topic}`)
                            ? 'so-do-hinh-hoc'
                            : /đại số|phương trình|hàm số|toán/i.test(`${task.subject} ${task.topic}`)
                              ? 'so-do-dai-so'
                              : 'bu-lo-hong-kien-thuc'
                        }.svg`}
                        alt={`Sơ đồ bù lỗ hổng ${task.topic}`}
                        loading="lazy"
                        className="w-full h-auto rounded"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleCompleteTask(task)}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Hoàn thành bù bài &amp; Đóng cảnh báo Radar</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Section 2: Top 3 concrete SRS mistakes */}
          <div className="space-y-2.5">
            <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              3 lỗi sai cụ thể cần chốt nhanh đầu giờ ({student.topMistakes.length})
            </h5>
            {student.topMistakes.length === 0 ? (
              <p className="text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl p-3.5">
                Chưa ghi nhận câu sai SRS nào đang chờ ôn cho em {student.fullName}.
              </p>
            ) : (
              <div className="space-y-2">
                {student.topMistakes.map((m, idx) => (
                  <div
                    key={`${m.questionId}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-extrabold text-[#0F2942] truncate">
                        #{idx + 1} · {m.topic}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-bold shrink-0">
                        Sai {m.wrongCount} lần · Hộp {m.boxLevel}/4
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{m.stemPreview}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 3: Progress Card Zalo CTA */}
          {activeZaloText && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2.5">
              <p className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-700" />
                <span>Thẻ tiến bộ sẵn sàng gửi Zalo phụ huynh</span>
              </p>
              <pre className="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-800 bg-white border border-emerald-200 rounded-lg p-2.5 font-sans">
                {activeZaloText}
              </pre>
              <button
                type="button"
                onClick={() => void handleCopyZalo()}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#0F2942] hover:bg-blue-950 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedZalo ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Đã chép Thẻ tiến bộ — Dán ngay vào Zalo!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Gửi thẻ tiến bộ Zalo cho phụ huynh (Chép 1 chạm)</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
