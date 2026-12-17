import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Loader2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  fetchExamClassHeatmap,
  generateRemedialExam,
  type ClassHeatmapCell,
  type ExamClassHeatmapResponse,
} from '../services/nhantriExamApi';

interface NhanTriClassHeatmapModalProps {
  examId: string | null;
  examTitle?: string;
  onClose: () => void;
  onRemedialCreated?: (createdTitle: string) => void;
}

function getHeatBand(errorRate: number): {
  barClass: string;
  badgeClass: string;
  label: string;
} {
  if (errorRate > 60) {
    return {
      barClass: 'bg-rose-600',
      badgeClass: 'bg-rose-100 text-rose-900 border-rose-200',
      label: 'Báo động đỏ (>60%) · Chữa cả lớp',
    };
  }
  if (errorRate >= 30) {
    return {
      barClass: 'bg-amber-500',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
      label: 'Cảnh báo (30–60%) · Kèm theo nhóm',
    };
  }
  return {
    barClass: 'bg-emerald-600',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    label: 'Ổn định (<30%) · Nắm khá vững',
  };
}

export const NhanTriClassHeatmapModal: React.FC<NhanTriClassHeatmapModalProps> = ({
  examId,
  examTitle,
  onClose,
  onRemedialCreated,
}) => {
  const [data, setData] = useState<ExamClassHeatmapResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [creatingTopic, setCreatingTopic] = useState<string | null>(null);
  const [createdNotice, setCreatedNotice] = useState('');

  useEffect(() => {
    if (!examId) return;
    let cancelled = false;
    setLoading(true);
    setErrorMsg('');
    setCreatedNotice('');
    void fetchExamClassHeatmap(examId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải bản đồ nhiệt của đề thi.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [examId]);

  if (!examId) return null;

  async function handleGenerate10mRemedial(cell: ClassHeatmapCell) {
    if (!cell.sampleAttemptId || creatingTopic) return;
    setCreatingTopic(cell.topic);
    setErrorMsg('');
    setCreatedNotice('');
    try {
      const res = await generateRemedialExam({
        attemptId: cell.sampleAttemptId,
        targetCount: 10,
      });
      const msg = `Đã tạo đề chữa bài 10p "${res.title}" (${res.total_questions} câu · ${res.duration_minutes} phút) cho nhóm sai "${cell.topic}".`;
      setCreatedNotice(msg);
      onRemedialCreated?.(res.title);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Chưa thể tạo đề chữa bài 10 phút cho chuyên đề này.',
      );
    } finally {
      setCreatingTopic(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Bản đồ nhiệt lỗ hổng kiến thức lớp"
    >
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <header className="bg-slate-900 text-white px-5 py-4 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Bản Đồ Nhiệt Lỗ Hổng Kiến Thức Theo Lớp (Zero-LLM)</span>
            </p>
            <h3 className="text-base sm:text-lg font-extrabold truncate">
              {data?.examTitle || examTitle || examId}
            </h3>
            <p className="text-xs text-slate-300">
              Tổng hợp trực tiếp từ{' '}
              <strong className="font-mono-num text-white">{data?.totalAttempts ?? 0}</strong> bài nộp · Phân loại Đỏ (&gt;60%) / Vàng (30–60%) / Xanh (&lt;30%).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bản đồ nhiệt"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {createdNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
              <span>{createdNotice}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-blue-800" />
              <span>Đang tổng hợp tỷ lệ sai theo từng chuyên đề...</span>
            </div>
          ) : !data || data.totalAttempts === 0 ? (
            <div className="py-12 text-center space-y-2 bg-slate-50 rounded-2xl border border-slate-200">
              <p className="text-sm font-bold text-slate-800">Chưa có bài nộp nào cho đề này.</p>
              <p className="text-xs text-slate-500">
                Ngay khi học sinh hoàn thành bài làm, Bản đồ Nhiệt sẽ tự động thống kê chuyên đề cả lớp hay sai nhất.
              </p>
            </div>
          ) : data.topics.length === 0 ? (
            <div className="py-10 text-center space-y-2 bg-emerald-50 rounded-2xl border border-emerald-200">
              <CheckCircle2 className="w-7 h-7 text-emerald-700 mx-auto" />
              <p className="text-sm font-extrabold text-emerald-950">
                Cả lớp không ghi nhận chuyên đề sai lặp lại trong {data.totalAttempts} bài nộp!
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Biểu đồ tỷ lệ sai theo chuyên đề ({data.topics.length} chuyên đề)
                </h4>
                <div className="space-y-3">
                  {data.topics.map((cell) => {
                    const band = getHeatBand(cell.errorRate);
                    const isBusy = creatingTopic === cell.topic;
                    return (
                      <div
                        key={cell.topic}
                        className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h5 className="text-sm font-extrabold text-slate-950">{cell.topic}</h5>
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${band.badgeClass}`}
                              >
                                {band.label}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">
                              <strong className="font-mono-num text-slate-900">{cell.errorRate}%</strong> lượt nộp mắc lỗi · Tổng{' '}
                              <strong className="font-mono-num text-rose-700">{cell.wrongCount}</strong> câu sai ({cell.weakStudentNames.length} học sinh)
                            </p>
                          </div>
                          {cell.sampleAttemptId && (
                            <button
                              type="button"
                              disabled={Boolean(creatingTopic)}
                              onClick={() => void handleGenerate10mRemedial(cell)}
                              className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Zap className="w-3.5 h-3.5" />
                              )}
                              <span>Tạo đề chữa bài 10p</span>
                            </button>
                          )}
                        </div>

                        <div className="h-3 w-full bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${band.barClass}`}
                            style={{ width: `${Math.max(4, cell.errorRate)}%` }}
                          />
                        </div>

                        {cell.weakStudentNames.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[11px] font-bold text-slate-500 inline-flex items-center gap-1 mr-1">
                              <Users className="w-3.5 h-3.5" />
                              Cần gọi lên bảng / kèm thêm:
                            </span>
                            {cell.weakStudentNames.map((name) => (
                              <span
                                key={`${cell.topic}_${name}`}
                                className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-800"
                              >
                                {name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {data.weakStudentGroups.length > 0 && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-2.5">
                  <p className="text-xs font-extrabold text-indigo-950 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-indigo-700" />
                    <span>Gợi ý chia nhóm kèm buổi tối (17h30–19h00) theo lỗ hổng chung</span>
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {data.weakStudentGroups.map((grp) => (
                      <div
                        key={grp.topic}
                        className="bg-white rounded-xl border border-indigo-100 p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-extrabold text-slate-900 truncate">{grp.topic}</span>
                          <span className="font-mono-num font-extrabold text-rose-700 shrink-0">
                            {grp.errorRate}% sai
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          {grp.students.join(', ')}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <footer className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            Đóng bản đồ nhiệt
          </button>
        </footer>
      </div>
    </div>
  );
};
