import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookCheck,
  Check,
  ClipboardCheck,
  Copy,
  FileSpreadsheet,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  MessageSquareText,
  Receipt,
  RefreshCw,
  Upload,
  Wallet,
} from 'lucide-react';
import type { HomeworkAssignment, ProgressReport } from '../types';
import { apiRequest, canManageFinance, formatVnd, type WorkspacePayload } from '../lib/api';
import {
  QUICK_COMMENT_TAGS,
  type BankReconciliationResult,
  type BankTransactionInput,
  type RolloverResult,
  type TutorPrepStudentItem,
} from '../lib/lifecycleEngine';

interface OperationsHubModuleProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
}

const ZaloProgressCardStudio = lazy(() =>
  import('./ZaloProgressCardStudio').then((m) => ({ default: m.ZaloProgressCardStudio })),
);

type HubSection = 'REPORTS' | 'ZALO_CARDS' | 'HOMEWORK' | 'RECONCILE' | 'LIFECYCLE';

export const OperationsHubModule: React.FC<OperationsHubModuleProps> = ({
  workspace,
  onRefresh,
}) => {
  const isFinanceAdmin = canManageFinance(workspace.user.role);
  const isStaff = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(workspace.user.role);

  const [section, setSection] = useState<HubSection>('REPORTS');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const allClasses = useMemo(
    () => Array.from(new Set(workspace.students.map((s) => s.centerClass).filter(Boolean))).sort(),
    [workspace.students],
  );

  // --- TAB 1: SỔ LIÊN LẠC ĐIỆN TỬ ---
  const [reportPeriod, setReportPeriod] = useState(() => {
    const now = new Date();
    return `Tháng ${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  });
  const [reportClassFilter, setReportClassFilter] = useState('all');
  const [reportDefaultTags, setReportDefaultTags] = useState<string[]>([QUICK_COMMENT_TAGS[0]]);
  const [reportBusy, setReportBusy] = useState(false);
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [editCommentText, setEditCommentText] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const reports = workspace.progressReports || [];

  const handleGenerateReports = async () => {
    setReportBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ createdCount: number; updatedCount: number }>(
        '/api/v1/reports/generate-batch',
        {
          method: 'POST',
          body: JSON.stringify({
            periodLabel: reportPeriod,
            classFilter: reportClassFilter,
            defaultQuickTags: reportDefaultTags,
          }),
        },
      );
      setNotice(
        `Đã chốt Sổ Liên Lạc kỳ ${reportPeriod}: tạo mới ${res.createdCount}, cập nhật ${res.updatedCount} phiếu.`,
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo Sổ Liên Lạc.');
    } finally {
      setReportBusy(false);
    }
  };

  const handleSaveReportEdit = async (rpt: ProgressReport) => {
    setReportBusy(true);
    setError('');
    try {
      await apiRequest(`/api/v1/reports/${rpt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          quickTags: editTags,
          teacherComment: editCommentText,
        }),
      });
      setEditingReportId(null);
      setNotice(`Đã lưu nhận xét Sổ Liên Lạc cho em ${rpt.studentName}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu nhận xét.');
    } finally {
      setReportBusy(false);
    }
  };

  const copyShareMessage = async (rpt: ProgressReport) => {
    const shareUrl = `${window.location.origin}/?report=${encodeURIComponent(rpt.shareToken)}`;
    const text = [
      `TRUNG TÂM NHÂN TRÍ — SỔ LIÊN LẠC ${rpt.periodLabel.toUpperCase()}`,
      `Học sinh: ${rpt.studentName} (${rpt.studentCode} · ${rpt.centerClass})`,
      `Chuyên cần: ${rpt.attendancePresent} buổi có mặt · ${rpt.attendanceLate} trễ · ${rpt.attendanceAbsent} nghỉ phép`,
      `Điểm TB gần nhất: ${rpt.avgScore !== null ? `${rpt.avgScore}/10` : 'Đang cập nhật'}`,
      `Nhận xét GV: ${rpt.teacherComment}`,
      `Xem bản đầy đủ & in PDF: ${shareUrl}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(rpt.id);
      window.setTimeout(() => setCopiedId(null), 2200);
    } catch {
      setNotice(`Liên kết Sổ Liên Lạc: ${shareUrl}`);
    }
  };

  // --- TAB 2: GIAO BÀI TẬP & CHUẨN BỊ CA TRẢ BÀI ---
  const [hwTitle, setHwTitle] = useState('');
  const [hwClass, setHwClass] = useState(allClasses[0] || '');
  const [hwSubject, setHwSubject] = useState('Toán');
  const [hwDueDate, setHwDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [hwExamId, setHwExamId] = useState('');
  const [hwDesc, setHwDesc] = useState('');
  const [hwBusy, setHwBusy] = useState(false);
  const [tutorQueue, setTutorQueue] = useState<TutorPrepStudentItem[] | null>(null);
  const [loadingQueue, setLoadingQueue] = useState(false);

  const homeworkList = workspace.homeworkAssignments || [];

  const handleCreateHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    setHwBusy(true);
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/v1/homework', {
        method: 'POST',
        body: JSON.stringify({
          title: hwTitle,
          centerClass: hwClass || allClasses[0],
          subject: hwSubject,
          dueDate: hwDueDate,
          examId: hwExamId || undefined,
          description: hwDesc,
        }),
      });
      setHwTitle('');
      setHwDesc('');
      setNotice('Đã giao bài tập về nhà và tự động đồng bộ danh sách theo dõi cho GV Trả bài.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể giao bài tập.');
    } finally {
      setHwBusy(false);
    }
  };

  const handleUpdateSubmission = async (
    hw: HomeworkAssignment,
    studentId: string,
    patch: { status?: string; score?: number; tutorNote?: string },
  ) => {
    setError('');
    try {
      await apiRequest(`/api/v1/homework/${hw.id}/submission`, {
        method: 'PATCH',
        body: JSON.stringify({ studentId, ...patch }),
      });
      await onRefresh();
      if (tutorQueue !== null) {
        await handleLoadTutorQueue();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái bài làm.');
    }
  };

  const handleLoadTutorQueue = async () => {
    setLoadingQueue(true);
    try {
      const res = await apiRequest<{ queue: TutorPrepStudentItem[] }>('/api/v1/homework/tutor-prep');
      setTutorQueue(res.queue);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách chuẩn bị trả bài.');
    } finally {
      setLoadingQueue(false);
    }
  };

  // --- TAB 3: ĐỐI SOÁT SAO KÊ NGÂN HÀNG & BIÊN LAI ĐIỆN TỬ ---
  const [rawStatementText, setRawStatementText] = useState('');
  const [parsedTx, setParsedTx] = useState<BankTransactionInput[]>([]);
  const [reconcileResult, setReconcileResult] = useState<BankReconciliationResult | null>(null);
  const [reconcileBusy, setReconcileBusy] = useState(false);

  const parseStatementLines = (text: string): BankTransactionInput[] => {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const parts = line.split(/[|;\t,]+/).map((p) => p.trim());
        if (parts.length >= 3) {
          const amount = Number(parts[2].replace(/[^\d]/g, ''));
          return { reference: parts[0], description: parts[1], amount };
        }
        if (parts.length === 2) {
          const amount = Number(parts[1].replace(/[^\d]/g, ''));
          return { reference: `STMT-${Date.now()}-${idx}`, description: parts[0], amount };
        }
        return { reference: `STMT-${idx}`, description: line, amount: 0 };
      })
      .filter((tx) => tx.amount > 0 && tx.description.length > 0);
  };

  const handleUploadStatementFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      if (file.size > 10 * 1024 * 1024) {
        setError('Tệp sao kê vượt quá giới hạn an toàn 10 MB.');
        return;
      }
      const XLSX = await import('xlsx');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, {
        type: 'array',
        sheetRows: 1000,
        cellFormula: false,
        cellHTML: false,
        cellStyles: false,
      });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' }).slice(0, 600);
      const extracted: BankTransactionInput[] = rows
        .map((row, idx) => {
          const keys = Object.keys(row).filter(
            (k) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype',
          );
          const findVal = (re: RegExp) => {
            const k = keys.find((name) => re.test(name.toLowerCase()));
            return k ? row[k] : '';
          };
          const ref = String(findVal(/ref|mã gd|ma gd|tid|so but toan|doc/i) || `FILE-${idx + 1}`)
            .replace(/[\u0000-\u001f\u007f]/g, '')
            .trim()
            .slice(0, 80);
          const desc = String(findVal(/desc|nội dung|noi dung|content|diễn giải|dien giai|memo/i) || '')
            .replace(/[\u0000-\u001f\u007f]/g, '')
            .trim()
            .slice(0, 240);
          const amtRaw = String(findVal(/amount|số tiền|so tien|credit|ghi có|ghi co|phát sinh có/i) || '0');
          const amount = Number(amtRaw.replace(/[^\d]/g, ''));
          return { reference: ref, description: desc, amount };
        })
        .filter((tx) => tx.amount > 0 && tx.description.length > 0);
      setParsedTx(extracted);
      setNotice(`Đã đọc ${extracted.length} giao dịch có số tiền từ tệp ${file.name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đọc tệp sao kê Excel/CSV.');
    }
  };

  const handleRunReconcile = async () => {
    const txs = parsedTx.length > 0 ? parsedTx : parseStatementLines(rawStatementText);
    if (txs.length === 0) {
      setError('Vui lòng tải tệp sao kê Excel/CSV hoặc dán tối thiểu 1 dòng giao dịch hợp lệ.');
      return;
    }
    setReconcileBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<BankReconciliationResult>('/api/v1/tuition/reconcile-statement', {
        method: 'POST',
        body: JSON.stringify({ transactions: txs }),
      });
      setReconcileResult(res);
      setNotice(
        `Đối soát hoàn tất: khớp tự động ${res.matchedCount} phiếu (${formatVnd(res.totalMatchedAmount)}), bỏ qua ${res.skippedDuplicateCount} trùng lặp.`,
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đối soát sao kê.');
    } finally {
      setReconcileBusy(false);
    }
  };

  // --- TAB 4: LÊN LỚP CUỐI NĂM & VÍ BUỔI BÙ / BẢO LƯU ---
  const [targetYear, setTargetYear] = useState('2027-2028');
  const [pauseGrade12, setPauseGrade12] = useState(true);
  const [rolloverPreview, setRolloverPreview] = useState<RolloverResult | null>(null);
  const [rolloverPhrase, setRolloverPhrase] = useState('');
  const [rolloverBusy, setRolloverBusy] = useState(false);

  const [creditStudentId, setCreditStudentId] = useState(workspace.students[0]?.id || '');
  const [makeupDelta, setMakeupDelta] = useState(1);
  const [tuitionCreditDelta, setTuitionCreditDelta] = useState(0);
  const [creditReason, setCreditReason] = useState('Nghỉ ốm có phép — cộng 1 buổi học bù');
  const [creditBusy, setCreditBusy] = useState(false);

  const handleRolloverPreview = async () => {
    setRolloverBusy(true);
    setError('');
    try {
      const res = await apiRequest<RolloverResult>('/api/v1/academic/rollover', {
        method: 'POST',
        body: JSON.stringify({
          targetAcademicYear: targetYear,
          dryRun: true,
          pauseGraduatingGrade12: pauseGrade12,
        }),
      });
      setRolloverPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xem trước danh sách lên lớp.');
    } finally {
      setRolloverBusy(false);
    }
  };

  const handleExecuteRollover = async () => {
    setRolloverBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<RolloverResult>('/api/v1/academic/rollover', {
        method: 'POST',
        body: JSON.stringify({
          targetAcademicYear: targetYear,
          dryRun: false,
          pauseGraduatingGrade12: pauseGrade12,
          confirmPhrase: rolloverPhrase,
        }),
      });
      setRolloverPreview(null);
      setRolloverPhrase('');
      setNotice(
        `Đã hoàn tất chuyển năm học ${res.targetAcademicYear}: lên lớp ${res.promotedCount} HS, tốt nghiệp khối 12: ${res.graduatedCount} HS.`,
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thực thi lên lớp hàng loạt.');
    } finally {
      setRolloverBusy(false);
    }
  };

  const handleAdjustCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditStudentId) return;
    setCreditBusy(true);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/v1/students/${creditStudentId}/credits`, {
        method: 'POST',
        body: JSON.stringify({
          makeupDelta,
          tuitionCreditDelta: isFinanceAdmin ? tuitionCreditDelta : 0,
          reason: creditReason,
        }),
      });
      setNotice('Đã cập nhật ví buổi học bù / bảo lưu học phí cho học sinh.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể điều chỉnh ví học vụ.');
    } finally {
      setCreditBusy(false);
    }
  };

  const paidWithReceipts = useMemo(
    () => workspace.tuition.filter((t) => t.status === 'PAID' && Boolean(t.receiptVerifyToken)),
    [workspace.tuition],
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            Trung tâm Học vụ Thông minh &amp; Tự động hóa
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Sổ liên lạc điện tử · Giao bài tập cho GV Trả bài · Đối soát sao kê &amp; Biên lai QR · Lên lớp &amp; Ví buổi bù
          </p>
        </div>
      </div>

      {/* Segmented Navigation */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto scroll-touch">
        <button
          type="button"
          onClick={() => setSection('REPORTS')}
          className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            section === 'REPORTS'
              ? 'bg-white text-blue-950 shadow-sm'
              : 'text-slate-600 hover:text-slate-950'
          }`}
        >
          <MessageSquareText className="w-3.5 h-3.5" />
          <span>Sổ Liên Lạc ({reports.length})</span>
        </button>
        {isStaff && (
          <button
            type="button"
            onClick={() => setSection('ZALO_CARDS')}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              section === 'ZALO_CARDS'
                ? 'bg-white text-blue-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Thẻ ảnh gửi Zalo</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setSection('HOMEWORK')}
          className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            section === 'HOMEWORK'
              ? 'bg-white text-blue-950 shadow-sm'
              : 'text-slate-600 hover:text-slate-950'
          }`}
        >
          <BookCheck className="w-3.5 h-3.5" />
          <span>Bài tập &amp; Trả bài ({homeworkList.length})</span>
        </button>
        {isFinanceAdmin && (
          <button
            type="button"
            onClick={() => setSection('RECONCILE')}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              section === 'RECONCILE'
                ? 'bg-white text-blue-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Đối soát Sao kê &amp; Biên lai</span>
          </button>
        )}
        {isStaff && (
          <button
            type="button"
            onClick={() => setSection('LIFECYCLE')}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              section === 'LIFECYCLE'
                ? 'bg-white text-blue-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Lên lớp &amp; Ví Buổi bù</span>
          </button>
        )}
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
          {error}
        </div>
      )}

      {/* SECTION 1B: THẺ ẢNH BÁO CÁO GỬI ZALO */}
      {section === 'ZALO_CARDS' && isStaff && (
        <Suspense
          fallback={
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs font-semibold text-slate-500">
              Đang nạp xưởng tạo Thẻ Ảnh Báo Cáo Zalo...
            </div>
          }
        >
          <ZaloProgressCardStudio students={workspace.students} />
        </Suspense>
      )}

      {/* SECTION 1: SỔ LIÊN LẠC ĐIỆN TỬ */}
      {section === 'REPORTS' && (
        <div className="space-y-6">
          {isStaff && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-950">
                    Chốt &amp; Xuất Sổ Liên Lạc Định Kỳ Hàng Loạt
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tự động tổng hợp chuyên cần, điểm trung bình, xu hướng điểm, bài tập và tình trạng học phí cho từng học sinh.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={reportBusy}
                  onClick={() => void handleGenerateReports()}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span>{reportBusy ? 'Đang tạo...' : 'Tạo Sổ Liên Lạc Kỳ Này'}</span>
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <label className="block">
                  <span className="font-semibold text-slate-700">Kỳ báo cáo (Tuần / Tháng)</span>
                  <input
                    type="text"
                    value={reportPeriod}
                    onChange={(e) => setReportPeriod(e.target.value)}
                    placeholder="VD: Tuần 48/2026 hoặc Tháng 11/2026"
                    className="mt-1 w-full h-10 px-3 bg-white border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Phạm vi lớp</span>
                  <select
                    value={reportClassFilter}
                    onChange={(e) => setReportClassFilter(e.target.value)}
                    className="mt-1 w-full h-10 px-3 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="all">Tất cả các lớp đang học</option>
                    {allClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">Thẻ nhận xét nhanh mặc định:</p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_COMMENT_TAGS.map((tag) => {
                    const active = reportDefaultTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setReportDefaultTags((prev) =>
                            prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag],
                          )
                        }
                        className={`px-2.5 py-1.5 text-xs rounded-lg border cursor-pointer transition-colors ${
                          active
                            ? 'bg-blue-900 text-white border-blue-900 font-semibold'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-950">Danh sách Sổ Liên Lạc đã phát hành</h3>
              <span className="font-mono-num text-xs text-slate-500">{reports.length} phiếu</span>
            </div>
            {reports.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Chưa có Sổ Liên Lạc nào được tạo. Bấm &ldquo;Tạo Sổ Liên Lạc Kỳ Này&rdquo; ở trên để khởi tạo cho cả lớp.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reports.map((rpt) => {
                  const isEditing = editingReportId === rpt.id;
                  const shareUrl = `${window.location.origin}/?report=${encodeURIComponent(rpt.shareToken)}`;
                  return (
                    <div key={rpt.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                            <span className="font-bold text-slate-950">{rpt.studentName}</span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono-num text-xs text-slate-600">{rpt.studentCode}</span>
                            <span className="text-slate-400">·</span>
                            <span className="text-xs text-slate-600">{rpt.centerClass}</span>
                            <span className="text-slate-400">·</span>
                            <span className="text-xs font-semibold text-blue-900">{rpt.periodLabel}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 font-mono-num">
                            <span>Có mặt: {rpt.attendancePresent}</span>
                            <span>Trễ/Nghỉ: {rpt.attendanceLate}/{rpt.attendanceAbsent}</span>
                            <span>
                              TB: {rpt.avgScore !== null ? `${rpt.avgScore.toFixed(2)}/10` : 'Chưa có'}
                            </span>
                            <span className={rpt.parentViewCount > 0 ? 'text-emerald-700 font-semibold' : ''}>
                              {rpt.parentViewCount > 0
                                ? `Phụ huynh đã xem (${rpt.parentViewCount} lượt)`
                                : 'Phụ huynh chưa mở link'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void copyShareMessage(rpt)}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            {copiedId === rpt.id ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedId === rpt.id ? 'Đã chép tin Zalo' : 'Chép tin gửi Zalo'}</span>
                          </button>
                          <a
                            href={shareUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 min-h-[38px] px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                          >
                            <span>Mở phiếu</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </a>
                          {isStaff && !isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingReportId(rpt.id);
                                setEditCommentText(rpt.teacherComment);
                                setEditTags(rpt.quickTags || []);
                              }}
                              className="min-h-[38px] px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Sửa nhận xét
                            </button>
                          )}
                        </div>
                      </div>

                      {!isEditing ? (
                        <div className="text-xs text-slate-700 space-y-1">
                          {rpt.quickTags.length > 0 && (
                            <p className="text-slate-500">Điểm nhấn: {rpt.quickTags.join(' · ')}</p>
                          )}
                          <p>{rpt.teacherComment}</p>
                        </div>
                      ) : (
                        <div className="space-y-3 pt-2 border-t border-slate-100">
                          <div className="flex flex-wrap gap-1.5">
                            {QUICK_COMMENT_TAGS.map((tag) => {
                              const active = editTags.includes(tag);
                              return (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() =>
                                    setEditTags((prev) =>
                                      prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag],
                                    )
                                  }
                                  className={`px-2.5 py-1 text-xs rounded-lg border cursor-pointer ${
                                    active
                                      ? 'bg-blue-900 text-white border-blue-900 font-semibold'
                                      : 'bg-white text-slate-700 border-slate-300'
                                  }`}
                                >
                                  {tag}
                                </button>
                              );
                            })}
                          </div>
                          <textarea
                            rows={2}
                            value={editCommentText}
                            onChange={(e) => setEditCommentText(e.target.value)}
                            className="w-full p-2.5 text-xs border border-slate-300 rounded-lg"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={reportBusy}
                              onClick={() => void handleSaveReportEdit(rpt)}
                              className="min-h-[38px] px-3.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg cursor-pointer"
                            >
                              Lưu nhận xét
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingReportId(null)}
                              className="min-h-[38px] px-3 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: GIAO BÀI TẬP & BẢNG CHUẨN BỊ CA TRẢ BÀI */}
      {section === 'HOMEWORK' && (
        <div className="space-y-6">
          {isStaff && (
            <form
              onSubmit={handleCreateHomework}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-950">
                    Giao Bài Tập Về Nhà / Đề Luyện cho Lớp
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hệ thống tự lập danh sách học sinh chưa hoàn thành hoặc điểm dưới 6.5 gửi sang GV Trả bài trước giờ vào ca.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLoadTutorQueue()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingQueue ? 'animate-spin' : ''}`} />
                  <span>Tải Bảng Chuẩn Bị Trả Bài</span>
                </button>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <label className="block sm:col-span-2">
                  <span className="font-semibold text-slate-700">Tiêu đề bài tập</span>
                  <input
                    type="text"
                    required
                    value={hwTitle}
                    onChange={(e) => setHwTitle(e.target.value)}
                    placeholder="VD: Phiếu ôn tập Phương trình bậc hai — Tuần 12"
                    className="mt-1 w-full h-10 px-3 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Lớp áp dụng</span>
                  <select
                    value={hwClass}
                    onChange={(e) => setHwClass(e.target.value)}
                    className="mt-1 w-full h-10 px-3 border border-slate-300 rounded-lg bg-white"
                  >
                    {allClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Môn học / Hạn nộp</span>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={hwSubject}
                      onChange={(e) => setHwSubject(e.target.value)}
                      className="h-10 px-2.5 border border-slate-300 rounded-lg"
                    />
                    <input
                      type="date"
                      value={hwDueDate}
                      onChange={(e) => setHwDueDate(e.target.value)}
                      className="h-10 px-2 border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <label className="block">
                  <span className="font-semibold text-slate-700">Gắn đề trắc nghiệm chuẩn (tùy chọn)</span>
                  <select
                    value={hwExamId}
                    onChange={(e) => setHwExamId(e.target.value)}
                    className="mt-1 w-full h-10 px-3 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Không gắn đề trắc nghiệm --</option>
                    {workspace.exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title} (Khối {ex.grade} · {ex.subject})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Hướng dẫn cho học sinh &amp; GV Trả bài</span>
                  <input
                    type="text"
                    value={hwDesc}
                    onChange={(e) => setHwDesc(e.target.value)}
                    placeholder="VD: Tập trung câu 3-5, kiểm tra kỹ bước biến đổi dấu"
                    className="mt-1 w-full h-10 px-3 border border-slate-300 rounded-lg"
                  />
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={hwBusy}
                  className="min-h-[40px] px-4 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {hwBusy ? 'Đang giao bài...' : 'Giao bài tập cho cả lớp'}
                </button>
              </div>
            </form>
          )}

          {/* Bảng chuẩn bị ca trả bài */}
          {tutorQueue !== null && (
            <div className="bg-white border border-amber-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-amber-950">
                  Danh sách Học sinh cần GV Trả bài kèm sát trước giờ vào ca ({tutorQueue.length})
                </h3>
              </div>
              {tutorQueue.length === 0 ? (
                <p className="text-xs text-emerald-700 font-semibold">
                  Tất cả học sinh đều đã hoàn thành tốt bài tập được giao.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {tutorQueue.slice(0, 25).map((item) => (
                    <div
                      key={`${item.assignmentId}-${item.studentId}`}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-slate-950">{item.studentName}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-slate-600">{item.centerClass}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-blue-900 font-medium">{item.assignmentTitle}</span>
                      </div>
                      <div className="font-mono-num text-amber-800 font-semibold">
                        {item.status === 'NOT_STARTED'
                          ? 'Chưa nộp bài'
                          : item.status === 'NEEDS_REVIEW'
                            ? 'Cần kèm lại'
                            : `Điểm thấp (${item.score}/10)`}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Danh sách bài tập & chấm nhanh */}
          <div className="space-y-4">
            {homeworkList.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                Chưa có bài tập về nhà nào được giao.
              </div>
            ) : (
              homeworkList.map((hw) => {
                const doneCount = hw.submissions.filter(
                  (s) => s.status === 'COMPLETED' || s.status === 'SUBMITTED',
                ).length;
                return (
                  <div key={hw.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-950">{hw.title}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {hw.centerClass} · {hw.subject} · Hạn {hw.dueDate} · Đã hoàn thành{' '}
                          <span className="font-mono-num font-semibold text-slate-800">
                            {doneCount}/{hw.submissions.length}
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {hw.submissions.map((sub) => (
                        <div
                          key={sub.studentId}
                          className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-slate-900">{sub.studentName}</span>
                            {sub.studentCode && (
                              <span className="font-mono-num text-slate-400 ml-2">{sub.studentCode}</span>
                            )}
                            {sub.tutorNote && (
                              <p className="text-[11px] text-slate-500 mt-0.5">{sub.tutorNote}</p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {isStaff ? (
                              <>
                                <select
                                  value={sub.status}
                                  onChange={(e) =>
                                    void handleUpdateSubmission(hw, sub.studentId, {
                                      status: e.target.value,
                                    })
                                  }
                                  className="h-8 px-2 border border-slate-300 rounded-md bg-white text-xs"
                                >
                                  <option value="NOT_STARTED">Chưa làm</option>
                                  <option value="SUBMITTED">Đã nộp</option>
                                  <option value="NEEDS_REVIEW">Cần GV Trả bài kèm</option>
                                  <option value="COMPLETED">Đạt yêu cầu</option>
                                </select>
                                <input
                                  type="number"
                                  min={0}
                                  max={10}
                                  step={0.5}
                                  defaultValue={sub.score ?? ''}
                                  placeholder="Điểm"
                                  onBlur={(e) => {
                                    const v = e.target.value;
                                    if (v !== '' && Number.isFinite(Number(v))) {
                                      void handleUpdateSubmission(hw, sub.studentId, {
                                        score: Number(v),
                                      });
                                    }
                                  }}
                                  className="w-16 h-8 px-2 border border-slate-300 rounded-md font-mono-num text-xs"
                                />
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleUpdateSubmission(hw, sub.studentId, {
                                    status: 'SUBMITTED',
                                  })
                                }
                                className="min-h-[34px] px-3 text-xs font-semibold text-white bg-blue-900 rounded-lg cursor-pointer"
                              >
                                {sub.status === 'NOT_STARTED' ? 'Đánh dấu đã nộp bài' : 'Đã nộp'}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: ĐỐI SOÁT SAO KÊ NGÂN HÀNG & BIÊN LAI ĐIỆN TỬ */}
      {section === 'RECONCILE' && isFinanceAdmin && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-950">
                  Đối soát Chuyển khoản Tự động (Sao kê Ngân hàng / Webhook SePay · Casso)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tự động nhận diện mã học sinh (NT26-...) hoặc SĐT phụ huynh, gạch nợ phiếu học phí, chống trùng giao dịch và phát hành Biên lai Điện tử có mã xác thực.
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                <span>Tải file Sao kê Excel / CSV</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => void handleUploadStatementFile(e)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-semibold text-slate-700">
                Hoặc dán nhanh các dòng sao kê (Mỗi dòng: Mã GD | Nội dung CK | Số tiền)
              </label>
              <textarea
                rows={4}
                value={rawStatementText}
                onChange={(e) => {
                  setRawStatementText(e.target.value);
                  setParsedTx([]);
                }}
                placeholder="VD: FT261129001 | NT26-7A1-001 dong hoc phi thang 11 | 1500000"
                className="w-full p-3 font-mono-num text-xs border border-slate-300 rounded-lg"
              />
              {parsedTx.length > 0 && (
                <p className="text-emerald-700 font-semibold">
                  Sẵn sàng đối soát {parsedTx.length} dòng từ tệp sao kê đã tải lên.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-500 font-mono-num">
                Webhook SePay/Casso: POST /api/v1/webhooks/bank-transfer (Header Authorization: Bearer &lt;BANK_WEBHOOK_SECRET&gt;)
              </p>
              <button
                type="button"
                disabled={reconcileBusy}
                onClick={() => void handleRunReconcile()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{reconcileBusy ? 'Đang đối soát...' : 'Chạy Đối soát & Gạch nợ Tự động'}</span>
              </button>
            </div>

            {reconcileResult && (
              <div className="border-t border-slate-100 pt-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-num">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Đã khớp tự động</span>
                    <strong className="text-lg text-emerald-700">{reconcileResult.matchedCount}</strong>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Tổng tiền gạch nợ</span>
                    <strong className="text-base text-blue-950">
                      {formatVnd(reconcileResult.totalMatchedAmount)}
                    </strong>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Trùng bỏ qua</span>
                    <strong className="text-lg text-slate-700">
                      {reconcileResult.skippedDuplicateCount}
                    </strong>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="text-slate-500 block">Chưa khớp</span>
                    <strong className="text-lg text-amber-700">{reconcileResult.unmatchedCount}</strong>
                  </div>
                </div>
                {reconcileResult.unmatched.length > 0 && (
                  <div className="space-y-1 text-[11px] text-amber-900">
                    <p className="font-bold">Giao dịch cần kiểm tra thủ công:</p>
                    {reconcileResult.unmatched.slice(0, 10).map((u) => (
                      <p key={u.reference}>
                        {u.reference} ({formatVnd(u.amount)}): {u.description} — {u.reason}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Biên lai điện tử đã phát hành */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-950">Biên lai Điện tử đã phát hành</h3>
              <span className="font-mono-num text-xs text-slate-500">{paidWithReceipts.length} biên lai</span>
            </div>
            {paidWithReceipts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Các phiếu học phí khi được xác nhận thu tiền hoặc đối soát sao kê sẽ tự động sinh Biên lai Điện tử tại đây.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {paidWithReceipts.slice(0, 20).map((rec) => {
                  const verifyUrl = `${window.location.origin}/?receipt=${encodeURIComponent(rec.receiptVerifyToken!)}`;
                  return (
                    <div
                      key={rec.id}
                      className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-mono-num font-bold text-blue-950">{rec.receiptCode}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="font-semibold text-slate-900">{rec.studentName}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-slate-600">{rec.monthLabel}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num font-bold text-emerald-700">
                          {formatVnd(rec.paidAmount)}
                        </span>
                        <a
                          href={verifyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-900 font-semibold hover:underline"
                        >
                          <span>Mở biên lai</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: LÊN LỚP CUỐI NĂM & VÍ BUỔI BÙ / BẢO LƯU */}
      {section === 'LIFECYCLE' && isStaff && (
        <div className="space-y-6">
          {isFinanceAdmin && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-900" />
                    <span>Lên lớp Hàng loạt Cuối năm học (Academic Year Rollover)</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Nâng khối tự động toàn bộ học sinh đang học (VD: 6A1 → 7A1), bảo toàn toàn bộ bảng điểm cũ, mã QR động và liên kết gia đình.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={rolloverBusy}
                  onClick={() => void handleRolloverPreview()}
                  className="min-h-[40px] px-4 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {rolloverBusy ? 'Đang mô phỏng...' : 'Xem trước danh sách lên lớp'}
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <label className="block">
                  <span className="font-semibold text-slate-700">Năm học mới</span>
                  <input
                    type="text"
                    value={targetYear}
                    onChange={(e) => setTargetYear(e.target.value)}
                    placeholder="2027-2028"
                    className="mt-1 w-full h-10 px-3 border border-slate-300 rounded-lg font-mono-num"
                  />
                </label>
                <label className="flex items-center gap-2 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pauseGrade12}
                    onChange={(e) => setPauseGrade12(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span className="text-slate-700 font-medium">
                    Chuyển học sinh Khối 12 sang trạng thái Đã tốt nghiệp (Lưu hồ sơ)
                  </span>
                </label>
              </div>

              {rolloverPreview && (
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-300 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-amber-950">
                      Mô phỏng năm học {rolloverPreview.targetAcademicYear}: Lên lớp{' '}
                      {rolloverPreview.promotedCount} HS · Tốt nghiệp khối 12: {rolloverPreview.graduatedCount} HS
                    </p>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-amber-200/70 bg-white rounded-lg border border-amber-200">
                    {rolloverPreview.rows.slice(0, 30).map((row) => (
                      <div key={row.studentId} className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {row.fullName} <span className="font-mono-num text-slate-400">({row.code})</span>
                        </span>
                        <span className="font-mono-num text-blue-950">
                          {row.fromClass} → <strong>{row.toClass}</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={rolloverPhrase}
                      onChange={(e) => setRolloverPhrase(e.target.value)}
                      placeholder='Nhập chính xác: LEN LOP NHAN TRI'
                      className="flex-1 min-w-[220px] h-10 px-3 bg-white border border-amber-300 rounded-lg font-mono-num text-xs"
                    />
                    <button
                      type="button"
                      disabled={
                        rolloverBusy || rolloverPhrase.trim().toUpperCase() !== 'LEN LOP NHAN TRI'
                      }
                      onClick={() => void handleExecuteRollover()}
                      className="min-h-[40px] px-4 rounded-lg bg-red-700 hover:bg-red-800 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      Xác nhận Lên lớp Hàng loạt
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Ví Buổi Bù & Bảo Lưu Học Phí */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-blue-900" />
                <span>Ví Buổi Học Bù &amp; Bảo Lưu Học Phí</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Cộng/trừ số buổi học bù (nghỉ phép, trùng lịch thể dục) và ghi nhận số dư học phí bảo lưu chuyển sang kỳ sau.
              </p>
            </div>

            <form onSubmit={handleAdjustCredits} className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <label className="block lg:col-span-2">
                <span className="font-semibold text-slate-700">Học sinh</span>
                <select
                  value={creditStudentId}
                  onChange={(e) => setCreditStudentId(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-slate-300 rounded-lg bg-white"
                >
                  {workspace.students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.centerClass}) · Bù: {st.makeupCredits || 0} · Bảo lưu:{' '}
                      {formatVnd(st.tuitionCreditBalance || 0)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">Điều chỉnh buổi bù (+/-)</span>
                <input
                  type="number"
                  value={makeupDelta}
                  onChange={(e) => setMakeupDelta(Number(e.target.value))}
                  className="mt-1 w-full h-10 px-3 border border-slate-300 rounded-lg font-mono-num"
                />
              </label>
              {isFinanceAdmin && (
                <label className="block">
                  <span className="font-semibold text-slate-700">Bảo lưu HP (VNĐ +/-)</span>
                  <input
                    type="number"
                    step={50000}
                    value={tuitionCreditDelta}
                    onChange={(e) => setTuitionCreditDelta(Number(e.target.value))}
                    className="mt-1 w-full h-10 px-3 border border-slate-300 rounded-lg font-mono-num"
                  />
                </label>
              )}
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={creditBusy}
                  className="w-full min-h-[40px] px-4 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {creditBusy ? 'Đang lưu...' : 'Cập nhật ví'}
                </button>
              </div>
              <label className="block sm:col-span-2 lg:col-span-5">
                <span className="font-semibold text-slate-700">Lý do điều chỉnh (lưu nhật ký đối soát)</span>
                <input
                  type="text"
                  value={creditReason}
                  onChange={(e) => setCreditReason(e.target.value)}
                  className="mt-1 w-full h-10 px-3 border border-slate-300 rounded-lg"
                />
              </label>
            </form>

            <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
              {workspace.students
                .filter((s) => (s.makeupCredits || 0) > 0 || (s.tuitionCreditBalance || 0) > 0)
                .map((st) => (
                  <div key={st.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{st.fullName}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-600">{st.centerClass}</span>
                    </div>
                    <div className="font-mono-num flex items-center gap-4">
                      <span className="text-blue-900 font-semibold">
                        Quỹ bù: {st.makeupCredits || 0} buổi
                      </span>
                      <span className="text-emerald-700 font-semibold">
                        Bảo lưu: {formatVnd(st.tuitionCreditBalance || 0)}
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
