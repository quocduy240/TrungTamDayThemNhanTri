import React, { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  DatabaseZap,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Save,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type {
  NhanTriCuratedExam,
  NhanTriExamAttemptRecord,
  NhanTriExamUsageMode,
  NhanTriExamVisibility,
} from '../services/nhantriExamApi';
import { formatTksSubjectLabel } from '../services/tksExamNormalizer';

export interface CuratorDraftState {
  customTitle: string;
  teacherNote: string;
  usageMode: NhanTriExamUsageMode;
  visibility: NhanTriExamVisibility;
  assignedClasses: string[];
  showAiSolution: boolean;
  durationMinutes: number;
  openAt: string;
  closeAt: string;
  maxAttempts: number;
  tabSwitchLimit: number;
}

function isoToDatetimeLocal(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function datetimeLocalToIso(localVal: string): string {
  const clean = localVal.trim();
  if (!clean) return '';
  const d = new Date(clean);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString();
}

function formatViDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface NhanTriExamCuratorCardProps {
  exam: NhanTriCuratedExam;
  classSuggestions: string[];
  isEditing: boolean;
  draft: CuratorDraftState | null;
  isBusy: boolean;
  isSyncingGradebook: boolean;
  attemptsOpen: boolean;
  attemptsLoading: boolean;
  attemptsList: NhanTriExamAttemptRecord[];
  onToggleEdit: () => void;
  onChangeDraft: (next: CuratorDraftState) => void;
  onSaveDraft: () => void;
  onCancelEdit: () => void;
  onQuickPatch: (
    patch: {
      usageMode?: NhanTriExamUsageMode;
      visibility?: NhanTriExamVisibility;
      showAiSolution?: boolean;
    },
    label: string,
  ) => void;
  onSyncToGradebook: () => void;
  onToggleAttempts: () => void;
  onOpenHeatmap: () => void;
}

export const NhanTriExamCuratorCard: React.FC<NhanTriExamCuratorCardProps> = ({
  exam,
  classSuggestions,
  isEditing,
  draft,
  isBusy,
  isSyncingGradebook,
  attemptsOpen,
  attemptsLoading,
  attemptsList,
  onToggleEdit,
  onChangeDraft,
  onSaveDraft,
  onCancelEdit,
  onQuickPatch,
  onSyncToGradebook,
  onToggleAttempts,
  onOpenHeatmap,
}) => {
  const [customClassInput, setCustomClassInput] = useState('');
  const unsyncedCount = exam.unsyncedAttemptsCount || 0;
  const maxAttempts = exam.maxAttempts || 1;
  const tabLimit = exam.tabSwitchLimit ?? 3;

  function toggleClassInDraft(cls: string) {
    if (!draft) return;
    const exists = draft.assignedClasses.some((c) => c.toLowerCase() === cls.toLowerCase());
    onChangeDraft({
      ...draft,
      assignedClasses: exists
        ? draft.assignedClasses.filter((c) => c.toLowerCase() !== cls.toLowerCase())
        : [...draft.assignedClasses, cls],
    });
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span
              className={`px-2 py-0.5 rounded-md ${
                exam.usageMode === 'test' ? 'bg-rose-100 text-rose-900' : 'bg-emerald-100 text-emerald-900'
              }`}
            >
              {exam.usageMode === 'test' ? 'KIỂM THỬ (TEST)' : 'THỰC HÀNH (PRACTICE)'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md ${
                exam.visibility === 'published'
                  ? 'bg-blue-100 text-blue-900'
                  : exam.visibility === 'archived'
                    ? 'bg-slate-200 text-slate-700'
                    : 'bg-amber-100 text-amber-900'
              }`}
            >
              {exam.visibility === 'published'
                ? 'Đã xuất bản'
                : exam.visibility === 'archived'
                  ? 'Lưu trữ'
                  : 'Nháp chờ duyệt'}
            </span>
            <span className="text-slate-600">
              {formatTksSubjectLabel(exam.subject)} · Khối {exam.grade} · {exam.durationMinutes} phút · {exam.totalQuestions} câu
            </span>
            <span className="font-mono-num text-slate-400">#{exam.accessCode}</span>
          </div>

          <h3 className="text-sm sm:text-base font-extrabold text-slate-950">
            {exam.customTitle || exam.title}
          </h3>
          {exam.customTitle && exam.customTitle !== exam.title && (
            <p className="text-[11px] text-slate-500">Tên gốc thuvientks: {exam.title}</p>
          )}
          {exam.teacherNote && (
            <p className="text-xs text-blue-950 bg-blue-50/70 border border-blue-100 rounded-lg px-2.5 py-1.5">
              <strong>Dặn dò GV:</strong> {exam.teacherNote}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-600 pt-0.5">
            <span className="inline-flex items-center gap-1">
              {exam.showAiSolution ? (
                <Eye className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-rose-600" />
              )}
              {exam.showAiSolution ? 'Hiện lời giải sau nộp' : 'Ẩn đáp án & lời giải'}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              Lớp giao:{' '}
              <strong>
                {exam.assignedClasses.length > 0 ? exam.assignedClasses.join(', ') : 'Chưa gắn lớp'}
              </strong>
            </span>
            {(exam.openAt || exam.closeAt) && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-indigo-800 font-semibold">
                  <CalendarClock className="w-3.5 h-3.5" />
                  {exam.openAt ? `Mở ${formatViDateTime(exam.openAt)}` : 'Mở ngay'}
                  {' → '}
                  {exam.closeAt ? `Đóng ${formatViDateTime(exam.closeAt)}` : 'Không hạn'}
                </span>
              </>
            )}
            {exam.usageMode === 'test' && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                  Tối đa {maxAttempts} lượt · Cảnh báo tab ≥ {tabLimit}
                </span>
              </>
            )}
            {exam.syncedToGradebookAt && (
              <>
                <span>·</span>
                <span className="text-emerald-700 font-semibold">
                  Đã chốt Học bạ lúc {formatViDateTime(exam.syncedToGradebookAt)}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              onQuickPatch(
                {
                  usageMode: exam.usageMode === 'practice' ? 'test' : 'practice',
                  showAiSolution: exam.usageMode === 'practice' ? false : true,
                },
                exam.usageMode === 'practice' ? 'Chuyển sang Kho Kiểm thử' : 'Chuyển sang Kho Thực hành',
              )
            }
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"
          >
            {exam.usageMode === 'practice' ? 'Đổi → Kiểm thử' : 'Đổi → Thực hành'}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              onQuickPatch(
                { showAiSolution: !exam.showAiSolution },
                exam.showAiSolution ? 'Đã ẩn lời giải' : 'Đã bật lời giải',
              )
            }
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            {exam.showAiSolution ? 'Ẩn lời giải' : 'Bật lời giải'}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              onQuickPatch(
                { visibility: exam.visibility === 'published' ? 'draft' : 'published' },
                exam.visibility === 'published' ? 'Đã đưa về Nháp' : 'Đã xuất bản cho học sinh',
              )
            }
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
              exam.visibility === 'published'
                ? 'bg-amber-100 hover:bg-amber-200 text-amber-950'
                : 'bg-blue-900 hover:bg-blue-800 text-white'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{exam.visibility === 'published' ? 'Gỡ về Nháp' : 'Xuất bản'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleEdit}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-950 cursor-pointer"
          >
            {isEditing ? 'Đóng sửa' : 'Cá nhân hóa'}
          </button>
          <button
            type="button"
            disabled={isSyncingGradebook}
            onClick={onSyncToGradebook}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
              unsyncedCount > 0
                ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                : 'border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900'
            }`}
          >
            {isSyncingGradebook ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <DatabaseZap className="w-3.5 h-3.5" />
            )}
            <span>Chốt điểm Học bạ &amp; Radar</span>
            {unsyncedCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-md bg-white/20 font-mono-num text-[10px]">
                {unsyncedCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenHeatmap}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-bold text-indigo-950 cursor-pointer inline-flex items-center gap-1"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Bản đồ Nhiệt</span>
          </button>
          <button
            type="button"
            onClick={onToggleAttempts}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer inline-flex items-center gap-1"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Bài nộp</span>
          </button>
        </div>
      </div>

      {isEditing && draft && (
        <div className="pt-4 border-t border-slate-200 bg-slate-50/80 -mx-4 sm:-mx-5 px-4 sm:px-5 pb-4 rounded-b-2xl space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-8 space-y-1">
              <label className="text-[11px] font-bold text-slate-700">
                Tên hiển thị riêng tại Nhân Trí (custom_title)
              </label>
              <input
                type="text"
                value={draft.customTitle}
                onChange={(e) => onChangeDraft({ ...draft, customTitle: e.target.value })}
                className="w-full min-h-[40px] px-3 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-blue-700"
              />
            </div>
            <div className="md:col-span-4 space-y-1">
              <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>Thời lượng làm bài (phút)</span>
              </label>
              <input
                type="number"
                min={5}
                max={240}
                value={draft.durationMinutes}
                onChange={(e) =>
                  onChangeDraft({ ...draft, durationMinutes: Math.max(5, Number(e.target.value) || 45) })
                }
                className="w-full min-h-[40px] px-3 text-xs font-mono-num bg-white border border-slate-300 rounded-xl"
              />
            </div>
          </div>

          {/* Phase 13 Operational Guardrails: Open/Close Schedule, Max Attempts, Tab Switch Limit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-xl p-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">Giờ mở đề (open_at)</label>
              <input
                type="datetime-local"
                value={isoToDatetimeLocal(draft.openAt)}
                onChange={(e) => onChangeDraft({ ...draft, openAt: datetimeLocalToIso(e.target.value) })}
                className="w-full min-h-[40px] px-2.5 text-xs bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">Giờ đóng đề (close_at)</label>
              <input
                type="datetime-local"
                value={isoToDatetimeLocal(draft.closeAt)}
                onChange={(e) => onChangeDraft({ ...draft, closeAt: datetimeLocalToIso(e.target.value) })}
                className="w-full min-h-[40px] px-2.5 text-xs bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">Số lượt làm tối đa</label>
              <input
                type="number"
                min={1}
                max={20}
                value={draft.maxAttempts}
                onChange={(e) =>
                  onChangeDraft({
                    ...draft,
                    maxAttempts: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                  })
                }
                className="w-full min-h-[40px] px-3 text-xs font-mono-num bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">Ngưỡng cảnh báo chuyển tab</label>
              <input
                type="number"
                min={0}
                max={50}
                value={draft.tabSwitchLimit}
                onChange={(e) =>
                  onChangeDraft({
                    ...draft,
                    tabSwitchLimit: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                  })
                }
                className="w-full min-h-[40px] px-3 text-xs font-mono-num bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-700">
              Ghi chú / dặn dò của giáo viên Nhân Trí (teacher_note)
            </label>
            <textarea
              rows={2}
              value={draft.teacherNote}
              onChange={(e) => onChangeDraft({ ...draft, teacherNote: e.target.value })}
              placeholder="VD: Ôn kỹ dạng khảo sát hàm số trước khi làm. Nộp trước 21h Chủ nhật..."
              className="w-full p-3 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-blue-700"
            />
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-bold text-slate-700">
              Chọn lớp được giao (assigned_classes_json — bắt buộc cho Kho Kiểm thử)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {classSuggestions.slice(0, 18).map((cls) => {
                const selected = draft.assignedClasses.some((c) => c.toLowerCase() === cls.toLowerCase());
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => toggleClassInDraft(cls)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition-colors ${
                      selected
                        ? 'bg-blue-900 border-blue-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {cls}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 max-w-sm">
              <input
                type="text"
                value={customClassInput}
                onChange={(e) => setCustomClassInput(e.target.value)}
                placeholder="Thêm tên lớp khác (vd: 12A3)..."
                className="flex-1 min-h-[38px] px-3 text-xs bg-white border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = customClassInput.trim();
                  if (!clean) return;
                  toggleClassInDraft(clean);
                  setCustomClassInput('');
                }}
                className="min-h-[38px] px-3 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm lớp</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showAiSolution}
                onChange={(e) => onChangeDraft({ ...draft, showAiSolution: e.target.checked })}
                className="w-4 h-4 accent-blue-900"
              />
              <span>Cho phép hiện Lời giải chi tiết sau khi học sinh nộp bài</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancelEdit}
                className="min-h-[40px] px-4 rounded-xl text-xs font-semibold bg-white border border-slate-300 text-slate-700 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={onSaveDraft}
                className="min-h-[40px] px-4 rounded-xl text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Lưu thay đổi</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {attemptsOpen && (
        <div className="pt-3 border-t border-slate-200 space-y-2">
          <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-blue-800" />
            <span>Lịch sử học sinh nộp bài ({attemptsList.length})</span>
          </p>
          {attemptsLoading ? (
            <p className="text-xs text-slate-500">Đang tải kết quả nộp bài...</p>
          ) : attemptsList.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có học sinh nào nộp bài cho đề này.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5 pr-3">Học sinh</th>
                    <th className="py-1.5 pr-3">Lớp</th>
                    <th className="py-1.5 pr-3">Điểm (/10)</th>
                    <th className="py-1.5 pr-3">Rời tab</th>
                    <th className="py-1.5 pr-3">Lỗ hổng kiến thức</th>
                    <th className="py-1.5 pr-3">Học bạ</th>
                    <th className="py-1.5">Nộp lúc</th>
                  </tr>
                </thead>
                <tbody>
                  {attemptsList.map((att) => {
                    const overTab = tabLimit > 0 && att.tabSwitchCount >= tabLimit;
                    return (
                      <tr key={att.id} className="border-b border-slate-100 align-top">
                        <td className="py-2 pr-3 font-semibold text-slate-900">{att.studentName}</td>
                        <td className="py-2 pr-3 text-slate-600">{att.className || '—'}</td>
                        <td
                          className={`py-2 pr-3 font-mono-num font-extrabold ${
                            att.autoScore < 5
                              ? 'text-rose-700'
                              : att.autoScore >= 8.5
                                ? 'text-emerald-700'
                                : 'text-blue-900'
                          }`}
                        >
                          {att.autoScore.toFixed(2)}
                        </td>
                        <td className="py-2 pr-3 font-mono-num">
                          {att.tabSwitchCount > 0 ? (
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-bold ${
                                overTab ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {overTab && <AlertTriangle className="w-3 h-3" />}
                              {att.tabSwitchCount} lần
                            </span>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </td>
                        <td className="py-2 pr-3">
                          {att.weakTopics && att.weakTopics.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {att.weakTopics.map((wt) => (
                                <span
                                  key={wt.topic}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold"
                                >
                                  {wt.topic} ({wt.wrongCount})
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-emerald-700 text-[11px] font-semibold">Vững</span>
                          )}
                        </td>
                        <td className="py-2 pr-3">
                          {att.gradebookSynced ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                              Đã chốt
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                              Chờ chốt
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-slate-500 font-mono-num whitespace-nowrap">
                          {new Date(att.submittedAt).toLocaleString('vi-VN')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
