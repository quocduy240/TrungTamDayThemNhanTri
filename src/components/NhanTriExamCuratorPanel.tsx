import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, FileJson, Loader2, RefreshCw, Search, ShieldAlert, Sparkles } from 'lucide-react';
import {
  fetchCuratedExamsForTeacher,
  fetchExamAttemptsForTeacher,
  syncExamToGradebook,
  syncTksExamsIntoNhanTri,
  updateCuratedExam,
  type NhanTriCuratedExam,
  type NhanTriExamAttemptRecord,
  type NhanTriExamUsageMode,
  type NhanTriExamVisibility,
  type NhanTriSyncGradebookResponse,
} from '../services/nhantriExamApi';
import { NhanTriExamCuratorCard, type CuratorDraftState } from './NhanTriExamCuratorCard';

const NhanTriClassHeatmapModal = lazy(() =>
  import('./NhanTriClassHeatmapModal').then((m) => ({ default: m.NhanTriClassHeatmapModal })),
);

interface NhanTriExamCuratorPanelProps {
  availableClasses: string[];
}

const SUBJECT_FILTER_OPTIONS = [
  { id: 'all', label: 'Tất cả môn' },
  { id: 'toan', label: 'Toán học' },
  { id: 'anh', label: 'Tiếng Anh' },
  { id: 'van', label: 'Ngữ văn' },
  { id: 'ly', label: 'Vật lí' },
  { id: 'hoa', label: 'Hóa học' },
  { id: 'sinh', label: 'Sinh học' },
  { id: 'khtn', label: 'KHTN' },
];

export const NhanTriExamCuratorPanel: React.FC<NhanTriExamCuratorPanelProps> = ({ availableClasses }) => {
  const [exams, setExams] = useState<NhanTriCuratedExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [syncingGradebookId, setSyncingGradebookId] = useState<string | null>(null);
  const [syncSummary, setSyncSummary] = useState<{
    examTitle: string;
    result: NhanTriSyncGradebookResponse;
  } | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [visibilityFilter, setVisibilityFilter] = useState<'all' | NhanTriExamVisibility>('all');
  const [modeFilter, setModeFilter] = useState<'all' | NhanTriExamUsageMode>('all');
  const [gradeFilter, setGradeFilter] = useState<number | ''>('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CuratorDraftState | null>(null);

  const [attemptsExamId, setAttemptsExamId] = useState<string | null>(null);
  const [attemptsList, setAttemptsList] = useState<NhanTriExamAttemptRecord[]>([]);
  const [attemptsLoading, setAttemptsLoading] = useState(false);
  const [heatmapExam, setHeatmapExam] = useState<{ id: string; title: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const classSuggestions = useMemo(() => {
    const merged = new Set<string>(['12A1', '12A2', '9A1', '9A2', ...availableClasses]);
    return Array.from(merged)
      .map((c) => c.trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'vi'));
  }, [availableClasses]);

  const loadExams = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchCuratedExamsForTeacher({
        visibility: visibilityFilter,
        usageMode: modeFilter,
        grade: gradeFilter,
        subject: subjectFilter,
        q: searchQuery,
      });
      setExams(res.exams || []);
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Không thể tải danh sách kho đề cá nhân hóa.',
      });
    } finally {
      setLoading(false);
    }
  }, [visibilityFilter, modeFilter, gradeFilter, subjectFilter, searchQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadExams();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadExams]);

  const kpi = useMemo(() => {
    const draftCount = exams.filter((e) => e.visibility === 'draft').length;
    const practicePub = exams.filter((e) => e.visibility === 'published' && e.usageMode === 'practice').length;
    const testPub = exams.filter((e) => e.visibility === 'published' && e.usageMode === 'test').length;
    return { total: exams.length, draftCount, practicePub, testPub };
  }, [exams]);

  function openEditor(exam: NhanTriCuratedExam) {
    if (editingId === exam.id) {
      setEditingId(null);
      setDraft(null);
      return;
    }
    setEditingId(exam.id);
    setDraft({
      customTitle: exam.customTitle || exam.title,
      teacherNote: exam.teacherNote || '',
      usageMode: exam.usageMode,
      visibility: exam.visibility,
      assignedClasses: [...exam.assignedClasses],
      showAiSolution: exam.showAiSolution,
      durationMinutes: exam.durationMinutes,
      openAt: exam.openAt || '',
      closeAt: exam.closeAt || '',
      maxAttempts: exam.maxAttempts || 1,
      tabSwitchLimit: exam.tabSwitchLimit ?? 3,
    });
  }

  async function handleSaveDraft(examId: string) {
    if (!draft) return;
    setSavingId(examId);
    setNotice(null);
    try {
      const res = await updateCuratedExam(examId, draft);
      setExams((prev) => prev.map((ex) => (ex.id === examId ? res.exam : ex)));
      setEditingId(null);
      setDraft(null);
      setNotice({ tone: 'ok', text: `Đã lưu cấu hình cá nhân hóa cho "${res.exam.customTitle || res.exam.title}".` });
    } catch (err) {
      setNotice({ tone: 'err', text: err instanceof Error ? err.message : 'Lưu thất bại.' });
    } finally {
      setSavingId(null);
    }
  }

  async function handleQuickPatch(
    exam: NhanTriCuratedExam,
    patch: Parameters<typeof updateCuratedExam>[1],
    label: string,
  ) {
    setSavingId(exam.id);
    setNotice(null);
    try {
      const res = await updateCuratedExam(exam.id, patch);
      setExams((prev) => prev.map((ex) => (ex.id === exam.id ? res.exam : ex)));
      setNotice({ tone: 'ok', text: `${label}: "${res.exam.customTitle || res.exam.title}".` });
    } catch (err) {
      setNotice({ tone: 'err', text: err instanceof Error ? err.message : 'Cập nhật nhanh thất bại.' });
    } finally {
      setSavingId(null);
    }
  }

  async function handleSyncFromTks() {
    setSyncing(true);
    setNotice(null);
    try {
      const res = await syncTksExamsIntoNhanTri();
      setNotice({
        tone: 'ok',
        text: `Đã đồng bộ bổ sung vào Kho Đề Nhân Trí: thêm mới ${res.inserted} đề (bỏ qua ${res.skipped} đề trùng).`,
      });
      await loadExams();
    } catch (err) {
      setNotice({
        tone: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Chưa thể đồng bộ trực tuyến lúc này. Bạn có thể bấm Nhập JSON để nạp đề trực tiếp vào Kho Đề Nhân Trí.',
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handleImportJsonFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setSyncing(true);
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object'
          ? ((parsed as Record<string, unknown>).exams as unknown[]) || []
          : [];
      if (!Array.isArray(list) || list.length === 0) {
        throw new Error('File JSON không chứa danh sách đề thi hợp lệ.');
      }
      const res = await syncTksExamsIntoNhanTri({ exams: list });
      setNotice({
        tone: 'ok',
        text: `Đã nhập từ file "${file.name}": thêm mới ${res.inserted} đề, bỏ trùng ${res.skipped} đề.`,
      });
      await loadExams();
    } catch (err) {
      setNotice({ tone: 'err', text: err instanceof Error ? err.message : 'Đọc file JSON thất bại.' });
    } finally {
      setSyncing(false);
    }
  }

  async function handleToggleAttempts(examId: string) {
    if (attemptsExamId === examId) {
      setAttemptsExamId(null);
      setAttemptsList([]);
      return;
    }
    setAttemptsExamId(examId);
    setAttemptsLoading(true);
    try {
      const res = await fetchExamAttemptsForTeacher(examId);
      setAttemptsList(res.attempts || []);
    } catch {
      setAttemptsList([]);
    } finally {
      setAttemptsLoading(false);
    }
  }

  async function handleSyncToGradebook(exam: NhanTriCuratedExam) {
    setSyncingGradebookId(exam.id);
    setNotice(null);
    setSyncSummary(null);
    try {
      const res = await syncExamToGradebook(exam.id);
      setSyncSummary({ examTitle: exam.customTitle || exam.title, result: res });
      setNotice({
        tone: 'ok',
        text:
          res.syncedCount > 0
            ? `Đã chốt ${res.syncedCount} điểm vào Học bạ TT22 · Mở ${res.interventionCount} phiếu SLA 48h (< 5.0) · ${res.brightCandidates.length} ứng viên khen thưởng (>= 8.5).`
            : 'Không có bài nộp mới nào chưa chốt cho đề này.',
      });
      await loadExams();
      if (attemptsExamId === exam.id) {
        const refreshed = await fetchExamAttemptsForTeacher(exam.id);
        setAttemptsList(refreshed.attempts || []);
      }
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Không thể chốt điểm vào Học bạ & Radar lúc này.',
      });
    } finally {
      setSyncingGradebookId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Kho Đề Cá Nhân Hóa Nhân Trí (Thực Hành &amp; Kiểm Thử)</span>
            </p>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
              Quản trị Kho Đề Riêng Nhân Trí · Đổi tên · Gắn lớp &amp; Kiểm soát Lời giải
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl">
              Toàn bộ đề thi được lưu trữ độc lập trên CSDL D1 của Nhân Trí. Giáo viên đặt tên riêng, thêm dặn dò, phân tách rõ <strong>Kho Thực Hành</strong> và <strong>Kho Kiểm Thử theo lớp</strong> rồi bấm Xuất bản.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncFromTks}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              <span>Đồng bộ bổ sung kho đề</span>
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <FileJson className="w-4 h-4" />
              <span>Nhập JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportJsonFile}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="bg-white/10 border border-white/10 rounded-xl px-3.5 py-2.5">
            <p className="text-[11px] text-slate-300">Tổng đề đang lọc</p>
            <p className="text-lg font-extrabold font-mono-num">{kpi.total}</p>
          </div>
          <div className="bg-white/10 border border-white/10 rounded-xl px-3.5 py-2.5">
            <p className="text-[11px] text-amber-200">Nháp chờ duyệt</p>
            <p className="text-lg font-extrabold font-mono-num">{kpi.draftCount}</p>
          </div>
          <div className="bg-white/10 border border-white/10 rounded-xl px-3.5 py-2.5">
            <p className="text-[11px] text-emerald-200">Thực hành (Đã mở)</p>
            <p className="text-lg font-extrabold font-mono-num">{kpi.practicePub}</p>
          </div>
          <div className="bg-white/10 border border-white/10 rounded-xl px-3.5 py-2.5">
            <p className="text-[11px] text-sky-200">Kiểm thử (Đã giao)</p>
            <p className="text-lg font-extrabold font-mono-num">{kpi.testPub}</p>
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-semibold border ${
            notice.tone === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {notice.text}
        </div>
      )}

      {syncSummary && (
        <div className="bg-white border border-emerald-200 rounded-2xl p-4 space-y-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-emerald-900">
              Kết quả chốt điểm Học bạ &amp; Radar — {syncSummary.examTitle}
            </p>
            <button
              type="button"
              onClick={() => setSyncSummary(null)}
              className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Ẩn tóm tắt
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="bg-blue-50 border border-blue-100 rounded-xl px-3 py-2">
              <p className="text-[11px] text-blue-700 font-semibold">Điểm đã ghi Học bạ TT22</p>
              <p className="text-base font-extrabold font-mono-num text-blue-950">
                {syncSummary.result.syncedCount} học sinh
              </p>
            </div>
            <div className="bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
              <p className="text-[11px] text-rose-700 font-semibold flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Phiếu bổ túc SLA 48h (&lt; 5.0)</span>
              </p>
              <p className="text-base font-extrabold font-mono-num text-rose-900">
                {syncSummary.result.interventionCount} phiếu mới
              </p>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              <p className="text-[11px] text-amber-800 font-semibold flex items-center gap-1">
                <Award className="w-3.5 h-3.5" />
                <span>Đề xuất Thước Đôi BRIGHT (≥ 8.5)</span>
              </p>
              <p className="text-base font-extrabold font-mono-num text-amber-950">
                {syncSummary.result.brightCandidates.length} học sinh
              </p>
            </div>
          </div>
          {syncSummary.result.brightCandidates.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {syncSummary.result.brightCandidates.map((cand) => (
                <span
                  key={cand.attemptId}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100/80 border border-amber-200 text-[11px] font-bold text-amber-950"
                >
                  <span>{cand.studentName}</span>
                  {cand.className && <span className="text-amber-700">({cand.className})</span>}
                  <span className="font-mono-num text-emerald-800">{cand.autoScore.toFixed(2)}đ</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white text-amber-900">
                    {cand.suggestedTag}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-4 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên đề, mã đề, ghi chú..."
            className="w-full min-h-[42px] pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-700"
          />
        </div>
        <select
          value={visibilityFilter}
          onChange={(e) => setVisibilityFilter(e.target.value as 'all' | NhanTriExamVisibility)}
          aria-label="Lọc trạng thái xuất bản"
          className="lg:col-span-2 min-h-[42px] px-3 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
        >
          <option value="all">Mọi trạng thái</option>
          <option value="draft">Nháp (Draft)</option>
          <option value="published">Đã xuất bản</option>
          <option value="archived">Lưu trữ</option>
        </select>
        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value as 'all' | NhanTriExamUsageMode)}
          aria-label="Lọc kho Thực hành / Kiểm thử"
          className="lg:col-span-2 min-h-[42px] px-3 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
        >
          <option value="all">Cả 2 kho</option>
          <option value="practice">Kho Thực hành</option>
          <option value="test">Kho Kiểm thử</option>
        </select>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          aria-label="Lọc theo môn học"
          className="lg:col-span-2 min-h-[42px] px-3 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
        >
          {SUBJECT_FILTER_OPTIONS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value ? Number(e.target.value) : '')}
          aria-label="Lọc theo khối lớp"
          className="lg:col-span-2 min-h-[42px] px-3 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl"
        >
          <option value="">Tất cả khối</option>
          {[12, 11, 10, 9, 8, 7, 6, 5].map((g) => (
            <option key={g} value={g}>
              Khối {g}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-800" />
          <span>Đang tải kho đề cá nhân hóa...</span>
        </div>
      ) : exams.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-bold text-slate-800">Chưa có đề nào khớp bộ lọc hiện tại.</p>
          <p className="text-xs text-slate-500">
            Bấm <strong>Nhập JSON</strong> hoặc <strong>Đồng bộ bổ sung kho đề</strong> để thêm đề vào Kho Đề Nhân Trí.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {exams.map((exam) => (
            <NhanTriExamCuratorCard
              key={exam.id}
              exam={exam}
              classSuggestions={classSuggestions}
              isEditing={editingId === exam.id}
              draft={editingId === exam.id ? draft : null}
              isBusy={savingId === exam.id}
              isSyncingGradebook={syncingGradebookId === exam.id}
              attemptsOpen={attemptsExamId === exam.id}
              attemptsLoading={attemptsLoading}
              attemptsList={attemptsExamId === exam.id ? attemptsList : []}
              onToggleEdit={() => openEditor(exam)}
              onChangeDraft={setDraft}
              onSaveDraft={() => handleSaveDraft(exam.id)}
              onCancelEdit={() => {
                setEditingId(null);
                setDraft(null);
              }}
              onQuickPatch={(patch, label) => handleQuickPatch(exam, patch, label)}
              onSyncToGradebook={() => handleSyncToGradebook(exam)}
              onToggleAttempts={() => handleToggleAttempts(exam.id)}
              onOpenHeatmap={() => setHeatmapExam({ id: exam.id, title: exam.customTitle || exam.title })}
            />
          ))}
        </div>
      )}

      {heatmapExam && (
        <Suspense fallback={null}>
          <NhanTriClassHeatmapModal
            examId={heatmapExam.id}
            examTitle={heatmapExam.title}
            onClose={() => setHeatmapExam(null)}
            onRemedialCreated={(title) => {
              setNotice({ tone: 'ok', text: `Đã tạo đề chữa bài 10p: "${title}" trong Kho Thực hành.` });
              void loadExams();
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
