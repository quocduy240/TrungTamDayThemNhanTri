import React, { useEffect, useMemo, useState } from 'react';
import { neutralizeSpreadsheetCell } from '../lib/securityGuards';
import {
  BellRing,
  Calculator,
  CalendarPlus,
  Check,
  Cloud,
  Copy,
  CreditCard,
  Database,
  FileSpreadsheet,
  MessageSquare,
  Pencil,
  Percent,
  Plus,
  Printer,
  QrCode,
  Save,
  Send,
  Shield,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { BillingCycle, FamilyProfile, FeedbackTicket, SiteConfig, Student, TuitionRecord } from '../types';
import { apiRequest, formatVnd, type WorkspacePayload } from '../lib/api';
import { DEFAULT_SITE_CONFIG } from '../lib/siteConfigStore';
import type { MonthlyBillingResult, TeacherPayrollSummary } from '../lib/operationsEngine';
import { getStudentsInFamily } from '../lib/tuitionCalculator';
import { buildTuitionTransferMemo, buildVietQrUrl } from '../lib/vietqr';
import { buildTuitionReceiptDocumentHtml } from '../lib/brandedDocumentExporter';
import {
  buildBatchTuitionZaloMessage,
  findRenewalCandidates,
} from '../lib/smartAutomationEngine';
import { BrandedPrintModal } from './BrandedPrintModal';
import { CenterClassSelect } from './CenterClassManagerPanel';
import { DynamicPricingConfigPanel } from './DynamicPricingConfigPanel';
import type { QuickDrawerTarget } from './EntityQuickDrawer';

const TuitionZaloReminderDrawer = React.lazy(() =>
  import('./TuitionZaloReminderDrawer').then((m) => ({ default: m.TuitionZaloReminderDrawer })),
);

interface TuitionViewProps {
  workspace: WorkspacePayload;
  siteConfig?: SiteConfig;
  initialStudentId?: string;
  onRefresh: () => Promise<void>;
  onOpenDrawer?: (target: QuickDrawerTarget) => void;
}

export const TuitionModule: React.FC<TuitionViewProps> = ({
  workspace,
  siteConfig = DEFAULT_SITE_CONFIG,
  initialStudentId,
  onRefresh,
  onOpenDrawer,
}) => {
  const isAdmin = workspace.user.role === 'SUPER_ADMIN' || workspace.user.role === 'ADMIN';
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'DUE_SOON' | 'OVERDUE'>('ALL');
  const [studentFilterId, setStudentFilterId] = useState<string>(initialStudentId || '');
  const [payModal, setPayModal] = useState<TuitionRecord | null>(null);
  const [printTuitionRecord, setPrintTuitionRecord] = useState<TuitionRecord | null>(null);
  const [payMethod, setPayMethod] = useState<'VIETQR' | 'MOMO' | 'ZALOPAY'>('VIETQR');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string>('');
  const [notice, setNotice] = useState('');
  const [optimisticPaidMap, setOptimisticPaidMap] = useState<
    Record<string, { paymentMethod: string; paidAt: string }>
  >({});
  const [optimisticReminderDelta, setOptimisticReminderDelta] = useState<Record<string, number>>({});

  // Phase 4: Monthly Tuition Batch Generator
  const defaultMonthLabel = useMemo(() => {
    const now = new Date();
    return `Tháng ${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  }, []);
  const defaultDueDate = useMemo(() => {
    const now = new Date();
    return `10/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  }, []);
  const [showBillingModal, setShowBillingModal] = useState(false);
  const [billingMonth, setBillingMonth] = useState(defaultMonthLabel);
  const [billingDueDate, setBillingDueDate] = useState(defaultDueDate);
  const [billingClassFilter, setBillingClassFilter] = useState('ALL');
  const [generatingBilling, setGeneratingBilling] = useState(false);

  // Phase 4: Teacher Payroll & P&L Engine
  const [showPayrollPanel, setShowPayrollPanel] = useState(false);
  const [showBatchDispatch, setShowBatchDispatch] = useState(false);
  const [showZaloDrawer, setShowZaloDrawer] = useState(false);
  const [showPricingConfig, setShowPricingConfig] = useState(false);
  const [payrollMonth, setPayrollMonth] = useState(defaultMonthLabel);
  const [payrollWeeks, setPayrollWeeks] = useState(4);
  const [subjectRate, setSubjectRate] = useState(180000);
  const [tutorRate, setTutorRate] = useState(130000);
  const [customTeacherRates, setCustomTeacherRates] = useState<Record<string, number>>({});
  const [payrollSummary, setPayrollSummary] = useState<TeacherPayrollSummary | null>(null);
  const [payrollLoading, setPayrollLoading] = useState(false);
  const [postingExpense, setPostingExpense] = useState(false);

  const distinctClasses = useMemo(
    () => Array.from(new Set(workspace.students.map((s) => s.centerClass))).sort(),
    [workspace.students],
  );

  useEffect(() => {
    if (initialStudentId !== undefined) {
      setStudentFilterId(initialStudentId);
    }
  }, [initialStudentId]);

  // Family multi-child discount drafts (Admin/SuperAdmin only)
  const [familyDrafts, setFamilyDrafts] = useState<
    Record<string, { siblingDiscountPercent: number; defaultBillingCycle: BillingCycle }>
  >({});
  const [savingFamilyId, setSavingFamilyId] = useState<string | null>(null);
  const [showAddFamily, setShowAddFamily] = useState(false);
  const [newFamily, setNewFamily] = useState({
    parentName: '',
    parentPhone: '',
    parentEmail: '',
    siblingDiscountPercent: 5,
    defaultBillingCycle: 'MONTHLY' as BillingCycle,
    note: '',
  });

  function getFamilyDraft(fam: FamilyProfile) {
    return (
      familyDrafts[fam.id] || {
        siblingDiscountPercent: fam.siblingDiscountPercent,
        defaultBillingCycle: fam.defaultBillingCycle,
      }
    );
  }

  async function handleSaveFamilyDiscount(fam: FamilyProfile, recalculateInvoices: boolean) {
    const draft = getFamilyDraft(fam);
    setSavingFamilyId(fam.id);
    setNotice('');
    try {
      const res = await apiRequest<{ updatedInvoices: TuitionRecord[] }>(`/api/v1/families/${fam.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          siblingDiscountPercent: draft.siblingDiscountPercent,
          defaultBillingCycle: draft.defaultBillingCycle,
          recalculateInvoices,
          applyDefaultCycle: recalculateInvoices,
        }),
      });
      await onRefresh();
      const updatedCount = Array.isArray(res.updatedInvoices) ? res.updatedInvoices.length : 0;
      setNotice(
        `Đã lưu ưu đãi gia đình ${fam.parentName} (-${draft.siblingDiscountPercent}% nhiều con, kỳ ${
          draft.defaultBillingCycle === 'ANNUAL_12M' ? 'Nguyên năm 12 tháng' : 'Theo tháng'
        })${recalculateInvoices ? ` và tính lại ${updatedCount} phiếu chưa đóng.` : '.'}`,
      );
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Không thể cập nhật chính sách gia đình.');
    } finally {
      setSavingFamilyId(null);
    }
  }

  async function handleCreateFamily(e: React.FormEvent) {
    e.preventDefault();
    setSavingFamilyId('NEW');
    setNotice('');
    try {
      await apiRequest('/api/v1/families', {
        method: 'POST',
        body: JSON.stringify({
          parentName: newFamily.parentName,
          parentPhone: newFamily.parentPhone,
          parentEmails: newFamily.parentEmail ? [newFamily.parentEmail] : [],
          siblingDiscountPercent: newFamily.siblingDiscountPercent,
          defaultBillingCycle: newFamily.defaultBillingCycle,
          note: newFamily.note,
        }),
      });
      setNewFamily({
        parentName: '',
        parentPhone: '',
        parentEmail: '',
        siblingDiscountPercent: 5,
        defaultBillingCycle: 'MONTHLY',
        note: '',
      });
      setShowAddFamily(false);
      await onRefresh();
      setNotice('Đã tạo hồ sơ gia đình nhiều con mới.');
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Không thể tạo hồ sơ gia đình.');
    } finally {
      setSavingFamilyId(null);
    }
  }

  const summary = useMemo(() => {
    const totalExpected = workspace.tuition.reduce((a, b) => a + b.totalAmount, 0);
    const totalPaid = workspace.tuition.reduce((a, b) => a + b.paidAmount, 0);
    const totalDebt = totalExpected - totalPaid;
    const totalExpense = workspace.expenses.reduce((a, b) => a + b.amount, 0);
    return { totalExpected, totalPaid, totalDebt, totalExpense, netBalance: totalPaid - totalExpense };
  }, [workspace]);

  const filteredTuition = useMemo(
    () =>
      workspace.tuition.filter((t) => {
        if (studentFilterId && t.studentId !== studentFilterId) return false;
        return statusFilter === 'ALL' || t.status === statusFilter;
      }),
    [workspace.tuition, statusFilter, studentFilterId],
  );

  const filteredStudentObj = useMemo(
    () => (studentFilterId ? workspace.students.find((s) => s.id === studentFilterId) : undefined),
    [workspace.students, studentFilterId],
  );

  function copyText(label: string, text: string) {
    navigator.clipboard?.writeText(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(''), 2000);
  }

  async function handleConfirmPayment() {
    if (!payModal) return;
    const target = payModal;
    const methodUsed = payMethod;
    setBusyId(target.id);

    if (isAdmin) {
      // Optimistic UI: flip status immediately & close sheet for snappy UX
      const todayLabel = new Date().toLocaleDateString('vi-VN');
      setOptimisticPaidMap((prev) => ({
        ...prev,
        [target.id]: { paymentMethod: methodUsed, paidAt: todayLabel },
      }));
      setPayModal(null);
      try {
        await apiRequest(`/api/v1/tuition/${target.id}/pay`, {
          method: 'PATCH',
          body: JSON.stringify({ paymentMethod: methodUsed }),
        });
        await onRefresh();
        setNotice(
          `Admin đã xác nhận thu ${formatVnd(target.totalAmount)} cho em ${target.studentName} qua ${methodUsed}.`,
        );
      } catch (err: unknown) {
        setOptimisticPaidMap((prev) => {
          const next = { ...prev };
          delete next[target.id];
          return next;
        });
        setNotice(err instanceof Error ? err.message : 'Lỗi thanh toán — đã hoàn tác trạng thái.');
      } finally {
        setBusyId(null);
      }
      return;
    }

    try {
      const res = await apiRequest<{ message: string }>(
        `/api/v1/tuition/${target.id}/confirm-transfer`,
        {
          method: 'POST',
          body: JSON.stringify({ paymentMethod: methodUsed }),
        },
      );
      await onRefresh();
      setNotice(res.message);
      setPayModal(null);
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Lỗi thanh toán.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSendReminder(rec: TuitionRecord) {
    setBusyId(rec.id);
    setOptimisticReminderDelta((prev) => ({ ...prev, [rec.id]: (prev[rec.id] || 0) + 1 }));
    try {
      const res = await apiRequest<{ reminderMessage: string }>(`/api/v1/tuition/${rec.id}/remind`, {
        method: 'POST',
      });
      await onRefresh();
      setOptimisticReminderDelta((prev) => {
        const next = { ...prev };
        delete next[rec.id];
        return next;
      });
      setNotice(`Đã gửi nhắc học phí qua Zalo & App cho ${rec.studentName}: "${res.reminderMessage}"`);
    } catch (err: unknown) {
      setOptimisticReminderDelta((prev) => {
        const next = { ...prev };
        const dec = (next[rec.id] || 1) - 1;
        if (dec <= 0) delete next[rec.id];
        else next[rec.id] = dec;
        return next;
      });
      setNotice(err instanceof Error ? err.message : 'Không thể gửi tin nhắn nhắc nợ.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleGenerateMonthlyBilling(e: React.FormEvent) {
    e.preventDefault();
    setGeneratingBilling(true);
    try {
      const res = await apiRequest<MonthlyBillingResult>('/api/v1/tuition/generate-monthly', {
        method: 'POST',
        body: JSON.stringify({
          monthLabel: billingMonth,
          dueDate: billingDueDate,
          annualDiscountPercent: siteConfig.annualDiscountPercent ?? 10,
          classFilter: billingClassFilter === 'ALL' ? undefined : billingClassFilter,
        }),
      });
      await onRefresh();
      setShowBillingModal(false);
      setNotice(
        res.createdCount > 0
          ? `Đã sinh hàng loạt ${res.createdCount} phiếu học phí kỳ ${res.monthLabel} (tổng dự thu ${formatVnd(res.totalBilledAmount)}; bỏ qua ${res.skippedCount} HS đã có phiếu).`
          : `Tất cả học sinh trong phạm vi đã có phiếu học phí kỳ ${res.monthLabel} (bỏ qua ${res.skippedCount} hồ sơ, không tạo trùng).`,
      );
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Không thể sinh bảng học phí hàng tháng.');
    } finally {
      setGeneratingBilling(false);
    }
  }

  async function handleCalculatePayroll(overrideRates?: Record<string, number>) {
    setPayrollLoading(true);
    try {
      const res = await apiRequest<{ summary: TeacherPayrollSummary }>('/api/v1/payroll/calculate', {
        method: 'POST',
        body: JSON.stringify({
          monthLabel: payrollMonth,
          weeksInMonth: payrollWeeks,
          defaultSubjectRate: subjectRate,
          defaultTutorRate: tutorRate,
          customRates: overrideRates ?? customTeacherRates,
        }),
      });
      setPayrollSummary(res.summary);
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Không thể tổng hợp bảng thù lao giáo viên.');
    } finally {
      setPayrollLoading(false);
    }
  }

  async function handlePostPayrollToExpenses() {
    setPostingExpense(true);
    try {
      const res = await apiRequest<{ replacedExisting: boolean; summary: TeacherPayrollSummary }>(
        '/api/v1/payroll/post-expense',
        {
          method: 'POST',
          body: JSON.stringify({
            monthLabel: payrollMonth,
            weeksInMonth: payrollWeeks,
            defaultSubjectRate: subjectRate,
            defaultTutorRate: tutorRate,
            customRates: customTeacherRates,
          }),
        },
      );
      setPayrollSummary(res.summary);
      await onRefresh();
      setNotice(
        `${res.replacedExisting ? 'Đã cập nhật' : 'Đã chốt và đẩy'} bảng thù lao ${res.summary.monthLabel} (${formatVnd(res.summary.totalPayrollVnd)}) vào Sổ Chi vận hành.`,
      );
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Không thể đẩy bảng lương vào Sổ Chi.');
    } finally {
      setPostingExpense(false);
    }
  }

  async function handleExportPayrollExcel() {
    if (!payrollSummary || payrollSummary.rows.length === 0) return;
    const XLSX = await import('xlsx');
    const sheetRows = payrollSummary.rows.map((r, idx) => ({
      STT: idx + 1,
      'Họ tên Giáo viên': neutralizeSpreadsheetCell(r.teacherName),
      'Tên TKB': neutralizeSpreadsheetCell(r.shortName),
      'Phân nhóm': r.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả bài' : 'GV Bộ môn',
      'Ca chính/tuần': r.mainSlotsPerWeek,
      'Ca trả bài/tuần': r.tutorSlotsPerWeek,
      'Ca bù tối/tuần': r.makeupSlotsPerWeek,
      'Ca dạy thay': r.substitutedSlots,
      [`Tổng ca (${payrollSummary.weeksInMonth} tuần)`]: r.estimatedMonthlySlots,
      'Đơn giá/ca (VNĐ)': r.unitRateVnd,
      'Tổng thù lao (VNĐ)': r.grossPayVnd,
    }));
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ThuLaoGV');
    XLSX.writeFile(wb, `BangThuLaoGV_${payrollSummary.monthLabel.replace(/[^\w\d]+/g, '_')}.xlsx`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            Quản lý Học phí, Công nợ &amp; Đối soát Thu Chi
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Theo dõi đóng học phí, ưu đãi nhiều con &amp; đóng nguyên năm 12 tháng (-{siteConfig.annualDiscountPercent ?? 10}% cộng dồn trên học phí chính), thanh toán VietQR và đối soát thù lao giáo viên.
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowBillingModal(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer shadow-xs"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>Chốt Học phí Tháng</span>
            </button>
            <button
              type="button"
              onClick={() => setShowZaloDrawer(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border cursor-pointer whitespace-nowrap bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800 shadow-xs"
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>Nhắc phí Zalo &amp; Biên lai</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBatchDispatch((v) => !v)}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border cursor-pointer whitespace-nowrap ${
                showBatchDispatch
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>Gửi lô Zalo VietQR &amp; Tái tục</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !showPayrollPanel;
                setShowPayrollPanel(next);
                if (next && !payrollSummary) void handleCalculatePayroll();
              }}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border cursor-pointer whitespace-nowrap ${
                showPayrollPanel
                  ? 'bg-amber-900 text-white border-amber-900'
                  : 'bg-amber-50 text-amber-950 border-amber-200 hover:bg-amber-100'
              }`}
            >
              <Calculator className="w-4 h-4 shrink-0" />
              <span>Chấm công &amp; Thù lao GV</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPricingConfig((v) => !v)}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border cursor-pointer whitespace-nowrap ${
                showPricingConfig
                  ? 'bg-indigo-900 text-white border-indigo-900'
                  : 'bg-indigo-50 text-indigo-950 border-indigo-200 hover:bg-indigo-100'
              }`}
            >
              <Database className="w-4 h-4 shrink-0" />
              <span>Bảng giá 7 Khóa &amp; Biến số KV</span>
            </button>
          </div>
        )}
      </div>

      {isAdmin && showZaloDrawer && (
        <React.Suspense fallback={null}>
          <TuitionZaloReminderDrawer
            open={showZaloDrawer}
            onClose={() => setShowZaloDrawer(false)}
            tuitionRecords={workspace.tuition}
            students={workspace.students}
            siteConfig={siteConfig}
            onNotice={setNotice}
          />
        </React.Suspense>
      )}

      {/* Phase 5 Master Plan: Live Pricing & Dynamic Tokens KV Sync Panel */}
      {isAdmin && showPricingConfig && (
        <DynamicPricingConfigPanel
          courses={workspace.courses || []}
          pricingRules={workspace.pricingRules}
          dynamicTokens={workspace.dynamicTokens}
          onSaved={onRefresh}
          onNotice={setNotice}
        />
      )}

      {/* Giai đoạn 2: Gửi nhắc phí Zalo VietQR 1 chạm theo lô & Nhắc tái tục gói đóng trước */}
      {isAdmin && showBatchDispatch && (() => {
        const unpaidRecords = workspace.tuition.filter((t) => t.status !== 'PAID');
        const renewalList = findRenewalCandidates(workspace.students, workspace.tuition);
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        return (
          <div className="bg-white border border-emerald-200 rounded-xl p-4 sm:p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Gửi nhắc học phí Zalo + VietQR 1 chạm theo lô ({unpaidRecords.length} phiếu)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tự động ghép đúng số tiền còn lại, số tài khoản, nội dung chuyển khoản và hạn đóng cho từng phụ huynh.
                </p>
              </div>
              {unpaidRecords.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const allText = unpaidRecords
                      .map((r) => buildBatchTuitionZaloMessage(r, siteConfig, origin))
                      .join('\n\n----------------\n\n');
                    navigator.clipboard?.writeText(allText);
                    setNotice(`Đã sao chép toàn bộ ${unpaidRecords.length} tin nhắn Zalo nhắc học phí kèm thông tin VietQR.`);
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Chép cả {unpaidRecords.length} tin gửi lô</span>
                </button>
              )}
            </div>

            {unpaidRecords.length === 0 ? (
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                Tuyệt vời — Toàn bộ học phí hiện tại đã được thanh toán đủ!
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-72 overflow-y-auto scroll-touch">
                {unpaidRecords.map((rec) => {
                  const due = Math.max(0, rec.totalAmount - rec.paidAmount);
                  return (
                    <div
                      key={rec.id}
                      className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-950 truncate">
                          {rec.studentName}{' '}
                          <span className="font-normal text-slate-500">
                            · {rec.centerClass} · {rec.monthLabel}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Còn cần đóng:{' '}
                          <strong className="font-mono-num text-red-700">{formatVnd(due)}</strong> · Hạn{' '}
                          {rec.dueDate} · PH {rec.parentPhone}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const msg = buildBatchTuitionZaloMessage(rec, siteConfig, origin);
                          navigator.clipboard?.writeText(msg);
                          setNotice(`Đã chép tin Zalo nhắc phí VietQR cho em ${rec.studentName}.`);
                        }}
                        className="min-h-[36px] px-3 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Chép tin Zalo + VietQR</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {renewalList.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                <p className="text-xs font-bold text-slate-900">
                  Nhắc tái tục sớm gói đóng trước ({renewalList.length} hồ sơ ưu tiên)
                </p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {renewalList.slice(0, 6).map(({ student, lastRecord, reason }) => (
                    <div
                      key={student.id}
                      className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-950 truncate">
                          {student.fullName} · {student.centerClass}
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const txt = `Kính chào Quý Phụ huynh ${student.parentName} của em ${student.fullName} (${student.centerClass}),\nCảm ơn gia đình đã đồng hành cùng ${siteConfig.shortName || 'Trung Tâm Nhân Trí'} theo gói ${lastRecord.billingCycle === 'ANNUAL_12M' ? 'Đóng trước 12 tháng' : `Đóng gộp ${lastRecord.monthsCount || 3} tháng`}. Trung tâm xin gửi lời mời gia hạn sớm kỳ mới để giữ nguyên suất lớp và ưu đãi học phí -${siteConfig.annualDiscountPercent ?? 10}% dành riêng cho học viên gắn bó!`;
                          navigator.clipboard?.writeText(txt);
                          setNotice(`Đã chép lời mời tái tục cho phụ huynh em ${student.fullName}.`);
                        }}
                        className="min-h-[34px] px-2.5 text-[11px] font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Chép mời tái tục
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {filteredStudentObj && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
          <span>
            Đang lọc công nợ theo học sinh: <strong>{filteredStudentObj.fullName}</strong> ({filteredStudentObj.code} · {filteredStudentObj.centerClass})
          </span>
          <div className="flex items-center gap-2">
            {onOpenDrawer && (
              <button
                type="button"
                onClick={() => onOpenDrawer({ type: 'STUDENT', id: filteredStudentObj.id })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-white font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                Hồ sơ nhanh
              </button>
            )}
            <button
              type="button"
              onClick={() => setStudentFilterId('')}
              className="px-2.5 py-1 rounded-lg bg-amber-900 text-white font-semibold hover:bg-amber-800 cursor-pointer"
            >
              Xem tất cả học sinh
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-950 flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Financial Reconciliation Summary */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Tổng phải thu</p>
          <p className="font-mono-num text-xl font-bold text-slate-950 mt-1">
            {formatVnd(summary.totalExpected)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Đã thu thực tế</p>
          <p className="font-mono-num text-xl font-bold text-emerald-700 mt-1">
            {formatVnd(summary.totalPaid)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Công nợ còn thiếu</p>
          <p className="font-mono-num text-xl font-bold text-red-700 mt-1">
            {formatVnd(summary.totalDebt)}
          </p>
        </div>
        {isAdmin && (
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500">Chi vận hành &amp; Lãi ròng (P&amp;L)</p>
            <p className="font-mono-num text-xl font-bold text-slate-900 mt-1">
              {formatVnd(summary.totalExpense)}
            </p>
            <p
              className={`font-mono-num text-xs font-bold mt-1 ${
                summary.netBalance >= 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              Lãi/Lỗ: {summary.netBalance >= 0 ? '+' : ''}
              {formatVnd(summary.netBalance)}
            </p>
          </div>
        )}
      </div>

      {/* Phase 4: Teacher Payroll & Teaching Workload Panel (Admin) */}
      {isAdmin && showPayrollPanel && (
        <div className="bg-white border-2 border-amber-900/15 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-amber-700" />
                <span>Bảng Chấm công Ca dạy &amp; Tính Thù lao Giáo viên (Tự động từ TKB)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tự tổng hợp số ca GV Bộ môn, GV Trả bài nhóm nhỏ, ca dạy thay &amp; ca bù tối → xuất Excel kế toán hoặc đẩy thẳng sang Sổ Chi.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={payrollLoading}
                onClick={() => void handleCalculatePayroll()}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>{payrollLoading ? 'Đang tính...' : 'Tính lại thù lao'}</span>
              </button>
              {payrollSummary && payrollSummary.rows.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleExportPayrollExcel()}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 text-xs font-bold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Xuất Excel</span>
                  </button>
                  <button
                    type="button"
                    disabled={postingExpense}
                    onClick={() => void handlePostPayrollToExpenses()}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{postingExpense ? 'Đang ghi sổ...' : 'Đẩy vào Sổ Chi (P&L)'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Kỳ lương</label>
              <input
                type="text"
                value={payrollMonth}
                onChange={(e) => setPayrollMonth(e.target.value)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg font-medium"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Số tuần tính trong tháng</label>
              <input
                type="number"
                min={1}
                max={6}
                value={payrollWeeks}
                onChange={(e) => setPayrollWeeks(Number(e.target.value) || 4)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Đơn giá GV Bộ môn (đ/ca)</label>
              <input
                type="number"
                step={10000}
                min={0}
                value={subjectRate}
                onChange={(e) => setSubjectRate(Number(e.target.value) || 0)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Đơn giá GV Trả bài (đ/ca)</label>
              <input
                type="number"
                step={10000}
                min={0}
                value={tutorRate}
                onChange={(e) => setTutorRate(Number(e.target.value) || 0)}
                className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
          </div>

          {payrollSummary && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-xs">
                <span className="font-semibold text-amber-950">
                  Tổng hợp {payrollSummary.totalTeachers} giáo viên ·{' '}
                  <strong className="font-mono-num">{payrollSummary.totalMonthlySlots}</strong> ca/tháng ({payrollSummary.weeksInMonth} tuần)
                </span>
                <span className="font-mono-num text-sm font-extrabold text-blue-950">
                  Tổng quỹ thù lao: {formatVnd(payrollSummary.totalPayrollVnd)}
                </span>
              </div>

              {payrollSummary.rows.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">
                  Chưa có giáo viên hoặc ca dạy trong TKB để tính thù lao.
                </p>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Giáo viên</th>
                        <th className="py-2.5 px-3 font-semibold text-center">Bộ môn / Trả bài / Bù</th>
                        <th className="py-2.5 px-3 font-semibold text-center">Tổng ca/tháng</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Đơn giá/ca</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {payrollSummary.rows.map((row) => (
                        <tr key={row.teacherId} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3">
                            <p className="font-bold text-slate-900">{row.teacherName}</p>
                            <p className="text-[11px] text-slate-500">
                              {row.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả bài' : 'GV Bộ môn'} · Đã check-in: {row.checkedInCount}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono-num text-slate-700">
                            {row.mainSlotsPerWeek} / {row.tutorSlotsPerWeek} / {row.makeupSlotsPerWeek}
                            {row.substitutedSlots > 0 && (
                              <span className="text-amber-700 ml-1">(+{row.substitutedSlots} thay)</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono-num font-bold text-blue-950">
                            {row.estimatedMonthlySlots} ca
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <input
                              type="number"
                              step={10000}
                              min={0}
                              value={customTeacherRates[row.teacherId] ?? row.unitRateVnd}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                const nextRates = { ...customTeacherRates, [row.teacherId]: val };
                                setCustomTeacherRates(nextRates);
                              }}
                              className="w-28 h-8 px-2 text-right font-mono-num border border-slate-300 rounded-md"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num font-bold text-emerald-800">
                            {formatVnd(
                              row.estimatedMonthlySlots *
                                (customTeacherRates[row.teacherId] ?? row.unitRateVnd),
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Family Multi-Child & 12-Month Discount Management (Admin / SuperAdmin only) */}
      {isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-900" />
                <span>Hồ sơ Gia đình nhiều con &amp; Ưu đãi học phí ({workspace.families?.length || 0})</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Quy tắc chuẩn: Cộng dồn % nhiều con + % đóng nguyên năm 12 tháng (tối đa 40%),{' '}
                <strong className="text-slate-700">chỉ giảm trên học phí chính</strong> — không giảm tiền bán trú hoặc đưa rước.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddFamily((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddFamily ? 'Đóng biểu mẫu' : 'Thêm hồ sơ gia đình'}</span>
            </button>
          </div>

          {showAddFamily && (
            <form
              onSubmit={handleCreateFamily}
              className="p-4 bg-slate-50 border border-slate-200 rounded-lg grid sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end"
            >
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Tên phụ huynh *</label>
                <input
                  required
                  value={newFamily.parentName}
                  onChange={(e) => setNewFamily({ ...newFamily, parentName: e.target.value })}
                  placeholder="Nguyễn Văn A"
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">SĐT chung *</label>
                <input
                  required
                  value={newFamily.parentPhone}
                  onChange={(e) => setNewFamily({ ...newFamily, parentPhone: e.target.value })}
                  placeholder="0918..."
                  className="w-full h-9 px-2.5 text-xs font-mono-num bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Gmail phụ huynh</label>
                <input
                  type="email"
                  value={newFamily.parentEmail}
                  onChange={(e) => setNewFamily({ ...newFamily, parentEmail: e.target.value })}
                  placeholder="phuhuynh@gmail.com"
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Giảm nhiều con (%)</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={newFamily.siblingDiscountPercent}
                  onChange={(e) =>
                    setNewFamily({ ...newFamily, siblingDiscountPercent: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 text-xs font-mono-num bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Kỳ đóng mặc định</label>
                <select
                  value={newFamily.defaultBillingCycle}
                  onChange={(e) =>
                    setNewFamily({ ...newFamily, defaultBillingCycle: e.target.value as BillingCycle })
                  }
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="MONTHLY">Theo tháng (1T)</option>
                  <option value="ANNUAL_12M">Nguyên năm (12T · -10%)</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={savingFamilyId === 'NEW'}
                className="h-9 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg cursor-pointer whitespace-nowrap"
              >
                {savingFamilyId === 'NEW' ? 'Đang lưu...' : 'Tạo hồ sơ'}
              </button>
            </form>
          )}

          {(workspace.families || []).length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {(workspace.families || []).map((fam) => {
                const children = getStudentsInFamily(fam, workspace.students);
                const draft = getFamilyDraft(fam);
                const famInvoices = workspace.tuition.filter((t) =>
                  children.some((c) => c.id === t.studentId),
                );
                const famDebt = famInvoices.reduce(
                  (acc, t) => acc + Math.max(0, t.totalAmount - t.paidAmount),
                  0,
                );
                const annualPct = draft.defaultBillingCycle === 'ANNUAL_12M'
                  ? siteConfig.annualDiscountPercent ?? 10
                  : 0;
                const combinedPct = Math.min(40, draft.siblingDiscountPercent + annualPct);
                return (
                  <div
                    key={fam.id}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-slate-950">{fam.parentName}</span>
                        <span className="font-mono-num text-slate-600">{fam.parentPhone}</span>
                        {fam.parentEmails?.[0] && (
                          <span className="font-mono-num text-slate-500">· {fam.parentEmails[0]}</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        Học sinh liên kết ({children.length}):{' '}
                        <span className="font-semibold text-slate-900">
                          {children.length > 0
                            ? children.map((c) => `${c.fullName} (${c.centerClass})`).join(', ')
                            : 'Chưa có học sinh khớp SĐT/Email'}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Công nợ cả gia đình:{' '}
                        <span className={`font-mono-num font-bold ${famDebt > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                          {formatVnd(famDebt)}
                        </span>
                        {' · '}
                        Tổng % giảm dự kiến trên học phí chính:{' '}
                        <span className="font-mono-num font-bold text-blue-900">-{combinedPct}%</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                        <Percent className="w-3.5 h-3.5 text-blue-900" />
                        <span>Nhiều con:</span>
                        <input
                          type="number"
                          min={0}
                          max={30}
                          value={draft.siblingDiscountPercent}
                          onChange={(e) =>
                            setFamilyDrafts((prev) => ({
                              ...prev,
                              [fam.id]: {
                                ...draft,
                                siblingDiscountPercent: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                              },
                            }))
                          }
                          className="w-16 h-8 px-2 text-xs font-mono-num font-semibold border border-slate-300 rounded-lg bg-white text-right"
                        />
                        <span>%</span>
                      </label>

                      <select
                        value={draft.defaultBillingCycle}
                        onChange={(e) =>
                          setFamilyDrafts((prev) => ({
                            ...prev,
                            [fam.id]: {
                              ...draft,
                              defaultBillingCycle: e.target.value as BillingCycle,
                            },
                          }))
                        }
                        className="h-8 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="MONTHLY">Đóng tháng (1T)</option>
                        <option value="ANNUAL_12M">Nguyên năm (12T · -10%)</option>
                      </select>

                      <button
                        type="button"
                        disabled={savingFamilyId === fam.id}
                        onClick={() => handleSaveFamilyDiscount(fam, true)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>
                          {savingFamilyId === fam.id ? 'Đang tính...' : 'Lưu & Tính lại phiếu chưa đóng'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className="max-w-full overflow-x-auto no-scrollbar">
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'ALL', label: `Tất cả (${workspace.tuition.length})` },
            { id: 'OVERDUE', label: 'Quá hạn / Nợ' },
            { id: 'DUE_SOON', label: 'Sắp đến hạn' },
            { id: 'PAID', label: 'Đã hoàn tất' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as 'ALL' | 'PAID' | 'DUE_SOON' | 'OVERDUE')}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id ? 'bg-white text-blue-950 shadow-sm' : 'text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Smartphone Stacked Tuition Cards (< 768px) */}
      <div className="md:hidden space-y-3">
        {filteredTuition.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
            Không có khoản học phí nào trong mục lọc này.
          </div>
        ) : (
          filteredTuition.map((t) => {
            const optPaid = optimisticPaidMap[t.id];
            const effectiveStatus = optPaid ? 'PAID' : t.status;
            const effectivePaidAmount = optPaid ? t.totalAmount : t.paidAmount;
            const effectiveMethod = optPaid ? optPaid.paymentMethod : t.paymentMethod;
            const effectivePaidAt = optPaid ? optPaid.paidAt : t.paidAt;
            const effectiveReminders = t.remindersSent + (optimisticReminderDelta[t.id] || 0);
            const remaining = Math.max(0, t.totalAmount - effectivePaidAmount);
            return (
              <div
                key={`mob-fee-${t.id}`}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-950 truncate">
                      {t.studentName}{' '}
                      <span className="font-normal text-slate-500">· {t.centerClass}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono-num">
                      {t.monthLabel} · Hạn {t.dueDate}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-[11px] font-bold">
                    {effectiveStatus === 'PAID' && (
                      <span className="text-emerald-700">Đã đóng ({effectiveMethod})</span>
                    )}
                    {effectiveStatus === 'DUE_SOON' && <span className="text-amber-700">Sắp đến hạn</span>}
                    {effectiveStatus === 'OVERDUE' && (
                      <span className="text-red-700">Quá hạn ({effectiveReminders} lần)</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="bg-slate-50 rounded-lg p-2.5">
                    <p className="text-[10px] uppercase font-semibold text-slate-500">Tổng phải thu</p>
                    <p className="font-mono-num font-bold text-slate-900 mt-0.5">
                      {formatVnd(t.totalAmount)}
                    </p>
                  </div>
                  <div className="bg-emerald-50/70 rounded-lg p-2.5">
                    <p className="text-[10px] uppercase font-semibold text-emerald-700">Đã đóng</p>
                    <p className="font-mono-num font-bold text-emerald-800 mt-0.5">
                      {formatVnd(effectivePaidAmount)}
                    </p>
                  </div>
                  <div className="bg-red-50/70 rounded-lg p-2.5">
                    <p className="text-[10px] uppercase font-semibold text-red-700">Còn thiếu</p>
                    <p className="font-mono-num font-bold text-red-800 mt-0.5">
                      {formatVnd(remaining)}
                    </p>
                  </div>
                </div>

                {t.discountAmount > 0 && (
                  <p className="text-[11px] text-emerald-700 font-medium">
                    Ưu đãi đã áp dụng: -{formatVnd(t.discountAmount)}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPrintTuitionRecord(t)}
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{effectiveStatus === 'PAID' ? 'Biên nhận' : 'In phiếu'}</span>
                  </button>
                  {effectiveStatus !== 'PAID' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setPayModal(t)}
                        className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Thanh toán QR</span>
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => handleSendReminder(t)}
                          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer"
                        >
                          <BellRing className="w-3.5 h-3.5" />
                          <span>Nhắc Zalo</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="text-xs text-slate-400 px-1 font-mono-num">Xong {effectivePaidAt}</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Tuition Table (Desktop >= 768px) */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full min-w-[920px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
            <tr>
              <th className="py-3 px-4 font-medium">Học sinh &amp; Kỳ học phí</th>
              <th className="py-3 px-4 font-medium text-right">Học phí + Dịch vụ</th>
              <th className="py-3 px-4 font-medium text-right">Đã đóng</th>
              <th className="py-3 px-4 font-medium text-right">Còn thiếu</th>
              <th className="py-3 px-4 font-medium">Trạng thái</th>
              <th className="py-3 px-4 font-medium text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredTuition.map((t) => {
              const remaining = Math.max(0, t.totalAmount - t.paidAmount);
              return (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-950">
                      {t.studentName} <span className="font-normal text-slate-500">· {t.centerClass}</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {t.monthLabel} · Hạn {t.dueDate}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-xs space-y-0.5">
                    <p className="font-semibold text-slate-900">{formatVnd(t.totalAmount)}</p>
                    <p className="text-[11px] text-slate-500">
                      HP chính ({t.monthsCount || 1}T): {formatVnd(t.baseAmount)}
                      {t.boardingAmount + t.shuttleAmount > 0
                        ? ` + DV ${formatVnd(t.boardingAmount + t.shuttleAmount)}`
                        : ''}
                    </p>
                    {t.discountAmount > 0 && (
                      <p className="text-[11px] text-emerald-700">
                        Giảm{' '}
                        {[
                          t.siblingDiscountPercent ? `${t.siblingDiscountPercent}% nhiều con` : null,
                          t.annualDiscountPercent
                            ? `${t.annualDiscountPercent}% năm 12T`
                            : t.billingCycle === 'ANNUAL_12M'
                              ? '10% năm 12T'
                              : null,
                        ]
                          .filter(Boolean)
                          .join(' + ')}
                        : -{formatVnd(t.discountAmount)}
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-xs text-emerald-700 font-semibold">
                    {formatVnd(t.paidAmount)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-xs font-bold text-red-700">
                    {formatVnd(remaining)}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    {t.status === 'PAID' && (
                      <span className="text-emerald-700">Đã đóng ({t.paymentMethod})</span>
                    )}
                    {t.status === 'DUE_SOON' && <span className="text-amber-700">Sắp đến hạn</span>}
                    {t.status === 'OVERDUE' && (
                      <span className="text-red-700">Quá hạn · Đã nhắc {t.remindersSent} lần</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPrintTuitionRecord(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                        title="In / Tải Phiếu học phí có Logo & Watermark Nhân Trí"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{t.status === 'PAID' ? 'Biên nhận' : 'In phiếu'}</span>
                      </button>
                      {t.status !== 'PAID' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setPayModal(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Thanh toán QR</span>
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={busyId === t.id}
                              onClick={() => handleSendReminder(t)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                            >
                              <BellRing className="w-3.5 h-3.5" />
                              <span>Nhắc Zalo</span>
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-slate-400 pl-1">Xong {t.paidAt}</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Expense Ledger (Admin Only) */}
      {isAdmin && workspace.expenses.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-950">Sổ Chi vận hành &amp; Đối soát bếp ăn bán trú</h2>
          </div>
          {/* Mobile Stacked Expense Rows (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {workspace.expenses.map((ex) => (
              <div key={`mob-ex-${ex.id}`} className="p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-950">{ex.description}</p>
                  <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                    {ex.date} · {ex.category}
                  </p>
                </div>
                <span className="font-mono-num text-sm font-bold text-slate-950 shrink-0">
                  {formatVnd(ex.amount)}
                </span>
              </div>
            ))}
          </div>
          {/* Desktop Expense Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-5 font-medium">Ngày</th>
                  <th className="py-2.5 px-4 font-medium">Hạng mục</th>
                  <th className="py-2.5 px-4 font-medium">Nội dung chi</th>
                  <th className="py-2.5 px-5 font-medium text-right">Số tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workspace.expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="py-2.5 px-5 font-mono-num text-slate-500">{ex.date}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-700">{ex.category}</td>
                    <td className="py-2.5 px-4 text-slate-900">{ex.description}</td>
                    <td className="py-2.5 px-5 text-right font-mono-num font-semibold text-slate-900">
                      {formatVnd(ex.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Phase 4: Monthly Tuition Batch Billing Modal */}
      {showBillingModal && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
          <form
            onSubmit={handleGenerateMonthlyBilling}
            className="bg-white border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 pb-safe space-y-4 shadow-2xl animate-sheet-up sm:animate-fade-in"
          >
            <div className="sm:hidden flex justify-center -mt-1 pb-1" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-950 flex items-center gap-2">
                  <CalendarPlus className="w-4 h-4 text-blue-900" />
                  <span>Chốt &amp; Sinh Học phí Hàng tháng</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tự tính gói học + bán trú + đưa rước, tự trừ ưu đãi nhiều con &amp; đóng 12 tháng, chống tạo trùng kỳ.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBillingModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kỳ học phí *</label>
                <input
                  required
                  type="text"
                  value={billingMonth}
                  onChange={(e) => setBillingMonth(e.target.value)}
                  placeholder="VD: Tháng 12/2026"
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Hạn đóng học phí *</label>
                <input
                  required
                  type="text"
                  value={billingDueDate}
                  onChange={(e) => setBillingDueDate(e.target.value)}
                  placeholder="VD: 10/12/2026"
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phạm vi lớp áp dụng</label>
                <select
                  value={billingClassFilter}
                  onChange={(e) => setBillingClassFilter(e.target.value)}
                  className="w-full h-10 px-3 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Toàn trung tâm ({workspace.students.length} học sinh)</option>
                  {distinctClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      Chỉ lớp {cls}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowBillingModal(false)}
                className="min-h-[40px] px-4 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={generatingBilling || workspace.students.length === 0}
                className="min-h-[40px] px-4 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
              >
                {generatingBilling ? 'Đang chốt sổ...' : 'Sinh phiếu hàng loạt'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Online Payment Modal (Dynamic NAPAS VietQR / MoMo / ZaloPay) */}
      {payModal && (() => {
        const dueAmount = Math.max(0, payModal.totalAmount - payModal.paidAmount);
        const transferMemo = buildTuitionTransferMemo(payModal.centerClass, payModal.studentName);
        const qrUrl = buildVietQrUrl({
          bankName: siteConfig.bankName,
          accountNo: siteConfig.bankAccount,
          accountName: siteConfig.bankOwner,
          amount: dueAmount,
          memo: transferMemo,
        });
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
            <div className="bg-white border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-safe space-y-4 shadow-2xl animate-sheet-up sm:animate-fade-in">
              <div className="sm:hidden flex justify-center -mt-1 pb-1" aria-hidden="true">
                <span className="w-10 h-1 rounded-full bg-slate-300" />
              </div>
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold text-blue-900">
                    Cổng thanh toán học phí trực tuyến · {siteConfig.domain}
                  </p>
                  <h3 className="text-lg font-bold text-slate-950 mt-0.5">{payModal.studentName}</h3>
                  <p className="text-xs text-slate-500">
                    {payModal.centerClass} · {payModal.monthLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPayModal(null)}
                  className="cursor-pointer text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(['VIETQR', 'MOMO', 'ZALOPAY'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPayMethod(m)}
                    className={`py-2 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                      payMethod === m
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-2.5">
                {payMethod === 'VIETQR' ? (
                  <div className="mx-auto w-56 bg-white p-2 rounded-lg border border-slate-200">
                    <img
                      src={qrUrl}
                      alt={`Mã VietQR đóng học phí cho ${payModal.studentName}`}
                      loading="lazy"
                      className="w-full h-auto rounded"
                    />
                  </div>
                ) : (
                  <div className="py-4 space-y-1.5">
                    <div className="w-20 h-20 mx-auto bg-white border border-slate-300 rounded-lg flex items-center justify-center">
                      <QrCode className="w-12 h-12 text-blue-950" />
                    </div>
                    <p className="text-xs text-slate-700">
                      Chuyển qua ví <strong>{payMethod}</strong> tới số:{' '}
                      <strong className="font-mono-num text-blue-950">{siteConfig.momoPhone}</strong>
                    </p>
                  </div>
                )}

                <p className="font-mono-num text-xl font-extrabold text-blue-950">
                  {formatVnd(dueAmount)}
                </p>

                <div className="text-left bg-white border border-slate-200 rounded-lg p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">STK ({siteConfig.bankName}):</span>
                    <button
                      type="button"
                      onClick={() => copyText('acct', siteConfig.bankAccount)}
                      className="inline-flex items-center gap-1 font-mono-num font-bold text-slate-900 hover:text-blue-900 cursor-pointer"
                    >
                      <span>{siteConfig.bankAccount}</span>
                      {copiedField === 'acct' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Nội dung CK:</span>
                    <button
                      type="button"
                      onClick={() => copyText('memo', transferMemo)}
                      className="inline-flex items-center gap-1 font-mono-num font-bold text-blue-950 hover:underline cursor-pointer"
                    >
                      <span className="truncate max-w-[190px]">{transferMemo}</span>
                      {copiedField === 'memo' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={busyId === payModal.id}
                onClick={handleConfirmPayment}
                className={`w-full py-2.5 text-sm font-semibold text-white rounded-lg cursor-pointer disabled:opacity-60 ${
                  isAdmin ? 'bg-emerald-700 hover:bg-emerald-600' : 'bg-blue-900 hover:bg-blue-800'
                }`}
              >
                {busyId === payModal.id
                  ? 'Đang xử lý...'
                  : isAdmin
                    ? 'Xác nhận đã thu tiền (Admin)'
                    : 'Tôi đã chuyển khoản — Báo Ban Học vụ đối soát'}
              </button>
            </div>
          </div>
        );
      })()}

      {printTuitionRecord && (
        <BrandedPrintModal
          open={Boolean(printTuitionRecord)}
          title={
            printTuitionRecord.status === 'PAID'
              ? `Biên nhận Học phí — ${printTuitionRecord.studentName}`
              : `Phiếu Học phí — ${printTuitionRecord.studentName}`
          }
          fileName={`HocPhi_NhanTri_${printTuitionRecord.id.slice(0, 8)}.html`}
          htmlContent={buildTuitionReceiptDocumentHtml({
            record: printTuitionRecord,
            siteConfig,
          })}
          onClose={() => setPrintTuitionRecord(null)}
        />
      )}
    </div>
  );
};

interface SupportSystemModuleProps {
  workspace: WorkspacePayload;
  onRefresh: () => Promise<void>;
}

export const SupportSystemModule: React.FC<SupportSystemModuleProps> = ({
  workspace,
  onRefresh,
}) => {
  const isAdmin = workspace.user.role === 'SUPER_ADMIN' || workspace.user.role === 'ADMIN';
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiReply, setAiReply] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const [ticketForm, setTicketForm] = useState({
    subject: '',
    category: 'FEEDBACK' as 'CONSULTATION' | 'FEEDBACK' | 'SCHEDULE_CHANGE' | 'TUITION',
    message: '',
  });
  const [ticketSaving, setTicketSaving] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const [cfSql, setCfSql] = useState('');
  const [cfNotes, setCfNotes] = useState('');
  const [copiedSql, setCopiedSql] = useState(false);

  async function handleAskAi(e: React.FormEvent) {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiBusy(true);
    try {
      const res = await apiRequest<{ answer: string }>('/api/v1/ai/consult', {
        method: 'POST',
        body: JSON.stringify({ question: aiPrompt }),
      });
      setAiReply(res.answer);
    } catch (err: unknown) {
      setAiReply(err instanceof Error ? err.message : 'Lỗi kết nối trợ lý AI.');
    } finally {
      setAiBusy(false);
    }
  }

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    setTicketSaving(true);
    try {
      await apiRequest('/api/v1/tickets', {
        method: 'POST',
        body: JSON.stringify({
          authorName: workspace.user.name,
          category: ticketForm.category,
          subject: ticketForm.subject,
          message: ticketForm.message,
        }),
      });
      setTicketForm({ subject: '', category: 'FEEDBACK', message: '' });
      await onRefresh();
    } finally {
      setTicketSaving(false);
    }
  }

  async function handleReplyTicket(id: string) {
    const reply = replyDrafts[id]?.trim();
    if (!reply) return;
    await apiRequest(`/api/v1/tickets/${id}/reply`, {
      method: 'PATCH',
      body: JSON.stringify({ reply }),
    });
    setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
    await onRefresh();
  }

  const [convertingTicket, setConvertingTicket] = useState<FeedbackTicket | null>(null);
  const [convertBusy, setConvertBusy] = useState(false);
  const [convertNotice, setConvertNotice] = useState('');
  const [convertForm, setConvertForm] = useState({
    fullName: '',
    grade: 6,
    centerClass: 'Lớp 6A1',
    school: 'THCS Long Xuyên',
    schoolClass: '6A',
    parentName: '',
    parentPhone: '',
    parentEmail: '',
    studentEmail: '',
    packageType: 'ALL_IN_ONE' as Student['packageType'],
    hasBoarding: false,
    hasShuttle: false,
    annualPrepaid: false,
    createFirstTuition: true,
  });

  function openConvertModal(tk: FeedbackTicket) {
    const meta = tk.prospectMeta;
    const g = meta?.grade || 6;
    const defaultClass =
      meta?.convertedCenterClass ||
      (g <= 5 ? 'Lớp 4,5' : g <= 9 ? `Lớp ${g}A1` : `Lớp ${g}`);
    setConvertingTicket(tk);
    setConvertForm({
      fullName: meta?.studentName || tk.authorName || '',
      grade: g,
      centerClass: defaultClass,
      school: meta?.school || 'THCS/THPT Long Xuyên',
      schoolClass: `${g}A`,
      parentName: meta?.parentName || tk.authorName || '',
      parentPhone: meta?.parentPhone || tk.phone || '',
      parentEmail: meta?.email || '',
      studentEmail: meta?.studentEmail || '',
      packageType: g >= 10 ? 'PER_SUBJECT' : 'ALL_IN_ONE',
      hasBoarding: Boolean(meta?.hasBoarding),
      hasShuttle: Boolean(meta?.hasShuttle),
      annualPrepaid: Boolean(meta?.annualPrepaid),
      createFirstTuition: true,
    });
  }

  async function handleConfirmConvertLead(e: React.FormEvent) {
    e.preventDefault();
    if (!convertingTicket) return;
    setConvertBusy(true);
    try {
      const res = await apiRequest<{
        student: Student;
        tuitionRecord?: TuitionRecord;
        provisionedInvites?: Array<{ email: string; role: string }>;
      }>(`/api/v1/tickets/${convertingTicket.id}/convert-to-student`, {
        method: 'POST',
        body: JSON.stringify(convertForm),
      });
      setConvertingTicket(null);
      await onRefresh();
      const inviteCount = res.provisionedInvites?.length || 0;
      setConvertNotice(
        `Đã duyệt 1 chạm thành công: ${res.student.fullName} (Mã ${res.student.code} · ${res.student.centerClass} · PIN ${res.student.accessPin})${
          inviteCount > 0 ? ` · Đã cấp ${inviteCount} quyền Gmail` : ''
        }${res.tuitionRecord ? ` & phiếu học phí ${res.tuitionRecord.monthLabel}` : ''}.`,
      );
    } catch (err: unknown) {
      setConvertNotice(err instanceof Error ? err.message : 'Không thể chuyển đổi hồ sơ ghi danh.');
    } finally {
      setConvertBusy(false);
    }
  }

  async function handleLoadCloudflareSql() {
    const res = await apiRequest<{ sql: string; workerNotes: string }>(
      '/api/v1/system/cloudflare-schema',
    );
    setCfSql(res.sql);
    setCfNotes(res.workerNotes);
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">
          Chăm sóc 24/7, Cố vấn Tự động &amp; Phân quyền Hệ thống
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Tra cứu tức thì học phí, lịch học, quy định học bù, quản lý góp ý phụ huynh và cấu trúc cơ sở dữ liệu Cloudflare Workers + D1.
        </p>
      </div>

      {/* Row 1: Automated Advisor Q&A + Feedback Submission */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-blue-900 text-xs font-semibold">
            <Sparkles className="w-4 h-4" />
            <span>Cố vấn Giáo dục Tự động 24/7 (Tra cứu dữ liệu thực tức thì)</span>
          </div>
          <form onSubmit={handleAskAi} className="space-y-3">
            <textarea
              rows={3}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Hỏi nhanh biểu phí các lớp, lịch học bù, gói bán trú đưa rước hoặc thông tin giáo viên bộ môn..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
            />
            <button
              type="submit"
              disabled={aiBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{aiBusy ? 'Đang tra cứu...' : 'Gửi câu hỏi tra cứu'}</span>
            </button>
          </form>
          {aiReply && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 whitespace-pre-line max-h-60 overflow-y-auto">
              {aiReply}
            </div>
          )}
        </div>

        <form
          onSubmit={handleCreateTicket}
          className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
        >
          <div className="flex items-center gap-2 text-slate-900 text-sm font-bold">
            <MessageSquare className="w-4 h-4 text-blue-900" />
            <span>Gửi Góp ý / Yêu cầu đổi lịch / Tư vấn</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <select
              value={ticketForm.category}
              onChange={(e) =>
                setTicketForm({
                  ...ticketForm,
                  category: e.target.value as 'CONSULTATION' | 'FEEDBACK' | 'SCHEDULE_CHANGE' | 'TUITION',
                })
              }
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              <option value="FEEDBACK">Góp ý chất lượng giảng dạy</option>
              <option value="SCHEDULE_CHANGE">Xin đổi ca / Báo trùng Thể dục</option>
              <option value="TUITION">Thắc mắc học phí / Bán trú</option>
              <option value="CONSULTATION">Đăng ký thêm môn</option>
            </select>
            <input
              required
              placeholder="Tiêu đề ngắn gọn..."
              value={ticketForm.subject}
              onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <textarea
            required
            rows={3}
            placeholder="Nội dung chi tiết gửi Ban quản trị Trung Tâm Nhân Trí..."
            value={ticketForm.message}
            onChange={(e) => setTicketForm({ ...ticketForm, message: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <button
            type="submit"
            disabled={ticketSaving}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            {ticketSaving ? 'Đang gửi...' : 'Gửi yêu cầu'}
          </button>
        </form>
      </div>

      {/* Tickets List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-950">Hộp thư Phản hồi &amp; Tư vấn ({workspace.tickets.length})</h2>
          {convertNotice && (
            <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
              {convertNotice}
            </span>
          )}
        </div>
        <div className="divide-y divide-slate-100">
          {workspace.tickets.map((tk) => {
            const canConvertLead =
              (workspace.user.role === 'SUPER_ADMIN' ||
                workspace.user.role === 'ADMIN' ||
                workspace.user.role === 'MANAGER') &&
              tk.status !== 'RESOLVED';
            return (
              <div key={tk.id} className="p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <p className="font-bold text-slate-950">
                    {tk.subject} <span className="font-normal text-slate-500">· {tk.authorName}</span>
                    {tk.phone && (
                      <span className="font-mono-num text-slate-500 ml-1.5">({tk.phone})</span>
                    )}
                  </p>
                  <div className="flex items-center gap-2">
                    {canConvertLead && (
                      <button
                        type="button"
                        onClick={() => openConvertModal(tk)}
                        className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 text-[11px] font-bold text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5 text-emerald-700" />
                        <span>
                          {tk.prospectMeta
                            ? 'Phê duyệt 1 chạm → HS/PH chính thức'
                            : 'Duyệt nhập học 1 chạm'}
                        </span>
                      </button>
                    )}
                    <span className="font-mono-num text-slate-500">
                      {tk.createdAt} ·{' '}
                      <strong className={tk.status === 'RESOLVED' ? 'text-emerald-700' : 'text-amber-700'}>
                        {tk.status === 'RESOLVED' ? 'Đã xử lý' : 'Đang chờ'}
                      </strong>
                    </span>
                  </div>
                </div>
                {tk.prospectMeta && (
                  <div className="p-2.5 bg-blue-50/60 border border-blue-200 rounded-lg flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-700">
                    <span>
                      Mã ĐK:{' '}
                      <strong className="font-mono-num text-blue-950">
                        {tk.prospectMeta.trackingCode}
                      </strong>
                    </span>
                    <span>
                      Vai trò:{' '}
                      <strong className="text-slate-900">
                        {tk.prospectMeta.applicantRole === 'PARENT'
                          ? 'Phụ huynh mới'
                          : 'Học sinh mới'}
                      </strong>
                    </span>
                    <span>
                      Học sinh:{' '}
                      <strong className="text-slate-900">
                        {tk.prospectMeta.studentName} (Khối {tk.prospectMeta.grade})
                      </strong>
                    </span>
                    {tk.prospectMeta.courseTitle && (
                      <span>
                        Khóa: <strong className="text-slate-900">{tk.prospectMeta.courseTitle}</strong>
                      </span>
                    )}
                    {(tk.prospectMeta.email || tk.prospectMeta.studentEmail) && (
                      <span>
                        Gmail:{' '}
                        <strong className="text-slate-900">
                          {tk.prospectMeta.email || tk.prospectMeta.studentEmail}
                        </strong>
                      </span>
                    )}
                    {tk.prospectMeta.convertedStudentCode && (
                      <span>
                        Mã HS:{' '}
                        <strong className="font-mono-num text-emerald-800">
                          {tk.prospectMeta.convertedStudentCode}
                        </strong>
                      </span>
                    )}
                  </div>
                )}
                <p className="text-sm text-slate-700">{tk.message}</p>
                {tk.reply && (
                  <p className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-800">
                    <strong>Phản hồi Nhân Trí:</strong> {tk.reply}
                  </p>
                )}
                {(workspace.user.role === 'SUPER_ADMIN' ||
                  workspace.user.role === 'ADMIN' ||
                  workspace.user.role === 'MANAGER' ||
                  workspace.user.role === 'TEACHER') &&
                  !tk.reply && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Nhập câu trả lời tới phụ huynh/học sinh..."
                      value={replyDrafts[tk.id] || ''}
                      onChange={(e) => setReplyDrafts({ ...replyDrafts, [tk.id]: e.target.value })}
                      className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => handleReplyTicket(tk.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 rounded-lg cursor-pointer"
                    >
                      Phản hồi
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Phase 4: 1-Click Lead-to-Student Conversion Modal */}
      {convertingTicket && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in">
          <form
            onSubmit={handleConfirmConvertLead}
            className="bg-white border-t sm:border border-slate-200 rounded-t-3xl sm:rounded-2xl max-w-lg w-full max-h-[92dvh] overflow-y-auto p-5 pb-safe space-y-4 shadow-2xl animate-sheet-up sm:animate-fade-in"
          >
            <div className="sm:hidden flex justify-center -mt-1 pb-1" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-slate-300" />
            </div>
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-950 flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-700" />
                  <span>Duyệt Nhập học 1 Chạm (Lead → Học sinh)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tự sinh mã HS chuẩn NT26, mã QR động, PIN gia đình và tạo sẵn phiếu học phí kỳ đầu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConvertingTicket(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Họ và tên Học sinh *</label>
                <input
                  required
                  type="text"
                  value={convertForm.fullName}
                  onChange={(e) => setConvertForm({ ...convertForm, fullName: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Khối lớp (1–12)</label>
                <select
                  value={convertForm.grade}
                  onChange={(e) => {
                    const g = Number(e.target.value) || 6;
                    setConvertForm({
                      ...convertForm,
                      grade: g,
                      centerClass: `Lớp ${g}A1`,
                      schoolClass: `${g}A`,
                    });
                  }}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg bg-white"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((g) => (
                    <option key={g} value={g}>
                      Khối {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Lớp tại Trung tâm *</label>
                <CenterClassSelect
                  required
                  value={convertForm.centerClass}
                  centerClasses={workspace.centerClasses}
                  students={workspace.students}
                  timetable={workspace.timetable}
                  gradeFilter={Number(convertForm.grade) || null}
                  onChange={(nextClass) => setConvertForm({ ...convertForm, centerClass: nextClass })}
                  className="!min-h-[38px] !text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên Phụ huynh</label>
                <input
                  type="text"
                  value={convertForm.parentName}
                  onChange={(e) => setConvertForm({ ...convertForm, parentName: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">SĐT Zalo Phụ huynh *</label>
                <input
                  required
                  type="text"
                  value={convertForm.parentPhone}
                  onChange={(e) => setConvertForm({ ...convertForm, parentPhone: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Gmail Phụ huynh (tự cấp quyền đăng nhập)
                </label>
                <input
                  type="email"
                  value={convertForm.parentEmail}
                  onChange={(e) => setConvertForm({ ...convertForm, parentEmail: e.target.value })}
                  placeholder="phuhuynh@gmail.com"
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Gmail Học sinh (tự cấp quyền vào lớp)
                </label>
                <input
                  type="email"
                  value={convertForm.studentEmail}
                  onChange={(e) => setConvertForm({ ...convertForm, studentEmail: e.target.value })}
                  placeholder="hocsinh@gmail.com"
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Trường chính khóa</label>
                <input
                  type="text"
                  value={convertForm.school}
                  onChange={(e) => setConvertForm({ ...convertForm, school: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Gói học đăng ký</label>
                <select
                  value={convertForm.packageType}
                  onChange={(e) =>
                    setConvertForm({
                      ...convertForm,
                      packageType: e.target.value as Student['packageType'],
                    })
                  }
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL_IN_ONE">Trọn gói (Cấp 1–2)</option>
                  <option value="PER_SUBJECT">Theo môn (Cấp 3)</option>
                  <option value="TUTORING">Dạy kèm 1-1 / Nhóm nhỏ</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={convertForm.hasBoarding}
                  onChange={(e) => setConvertForm({ ...convertForm, hasBoarding: e.target.checked })}
                />
                <span>Đăng ký Bán trú</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={convertForm.hasShuttle}
                  onChange={(e) => setConvertForm({ ...convertForm, hasShuttle: e.target.checked })}
                />
                <span>Đăng ký Đưa rước</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={convertForm.annualPrepaid}
                  onChange={(e) => setConvertForm({ ...convertForm, annualPrepaid: e.target.checked })}
                />
                <span>Đóng trọn năm 12T (-10%)</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 border border-emerald-200 bg-emerald-50/60 rounded-lg cursor-pointer font-semibold text-emerald-950">
                <input
                  type="checkbox"
                  checked={convertForm.createFirstTuition}
                  onChange={(e) =>
                    setConvertForm({ ...convertForm, createFirstTuition: e.target.checked })
                  }
                />
                <span>Tạo phiếu học phí tháng đầu</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConvertingTicket(null)}
                className="min-h-[40px] px-4 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={convertBusy}
                className="min-h-[40px] px-4 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg cursor-pointer disabled:opacity-60"
              >
                {convertBusy ? 'Đang tạo hồ sơ...' : 'Xác nhận Nhập học'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RBAC Matrix & Cloudflare Workers D1 Blueprint */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-950">
            <Shield className="w-4 h-4 text-blue-900" />
            <span>Ma trận Phân quyền RBAC (6 vai trò chuẩn)</span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-y border-slate-200">
              <tr>
                <th className="py-2 px-3">Vai trò</th>
                <th className="py-2 px-3">Phạm vi quyền hạn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              <tr>
                <td className="py-2.5 px-3 font-bold text-blue-950">SuperAdmin</td>
                <td className="py-2.5 px-3">Toàn quyền CMS, chính sách định danh, TKB động, phòng học, học phí, thu chi &amp; phân quyền tất cả cấp.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-bold text-blue-900">Admin Vận hành</td>
                <td className="py-2.5 px-3">Điều phối TKB động, phòng học, giáo viên, đối soát học phí, ưu đãi nhiều con &amp; cấp/khóa tài khoản vận hành.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-bold text-slate-950">Người quản lý</td>
                <td className="py-2.5 px-3">Sửa TKB động (kéo-thả/hoán đổi), cấu hình phòng học, quản lý giáo viên, duyệt nghỉ đột xuất, điểm danh &amp; học sinh. Không xem tài chính.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-bold text-slate-900">Giáo viên (Bộ môn / Trả bài)</td>
                <td className="py-2.5 px-3">Xem TKB cá nhân, đăng ký lịch rảnh theo ca, gửi đơn xin nghỉ đột xuất (chờ duyệt), điểm danh &amp; chấm điểm.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-bold text-slate-900">Phụ huynh</td>
                <td className="py-2.5 px-3">Xem Học bạ, TKB cá nhân và tổng hợp học phí VietQR của tất cả các con trong gia đình (cô lập tuyệt đối dữ liệu HS khác).</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-bold text-slate-900">Học sinh</td>
                <td className="py-2.5 px-3">Xem TKB lớp mình, tự nhập điểm, quét OCR bài kiểm tra, luyện đề GDPT 2018 &amp; tra cứu Cố vấn Tự động 24/7.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-950">
              <Cloud className="w-4 h-4 text-blue-900" />
              <span>Kiến trúc REST API v1 &amp; Cloudflare D1 SQL</span>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={handleLoadCloudflareSql}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                <span>Xem Schema D1 SQL</span>
              </button>
            )}
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Toàn bộ nghiệp vụ sử dụng chuẩn RESTful JSON (`/api/v1/*`) kèm xác thực Bearer HMAC phi trạng thái, tương thích trực tiếp với Cloudflare Workers và cơ sở dữ liệu Cloudflare D1 SQLite.
          </p>
          {cfSql && (
            <div className="space-y-2">
              <p className="text-xs text-blue-900 font-medium">{cfNotes}</p>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(cfSql);
                    setCopiedSql(true);
                    setTimeout(() => setCopiedSql(false), 2000);
                  }}
                  className="absolute top-2 right-2 px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-md inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedSql ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedSql ? 'Đã chép' : 'Chép SQL'}</span>
                </button>
                <pre className="bg-slate-950 text-slate-100 p-3.5 rounded-lg text-[11px] font-mono overflow-x-auto max-h-52">
                  {cfSql}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
