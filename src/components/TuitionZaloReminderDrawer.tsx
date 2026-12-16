import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  MessageSquare,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { SiteConfig, Student, TuitionRecord } from '../types';
import { apiRequest, formatVnd } from '../lib/api';
import { buildTuitionTransferMemo, buildVietQrUrl } from '../lib/vietqr';
import { buildBatchTuitionZaloMessage } from '../lib/smartAutomationEngine';

interface BankTxLogItem {
  id: string;
  bankTxId: string;
  studentId: string;
  studentCode: string;
  invoiceId: string;
  amount: number;
  transferContent: string;
  bankAccount: string;
  matchedStatus: 'MATCHED' | 'PARTIAL' | 'UNMATCHED';
  paidAt: string;
  createdAt: string;
}

interface TuitionZaloReminderDrawerProps {
  open: boolean;
  onClose: () => void;
  tuitionRecords: TuitionRecord[];
  students: Student[];
  siteConfig: SiteConfig;
  onNotice?: (message: string) => void;
}

type DrawerTab = 'REMINDERS' | 'RECEIPTS' | 'WEBHOOK_LOGS';

export const TuitionZaloReminderDrawer: React.FC<TuitionZaloReminderDrawerProps> = ({
  open,
  onClose,
  tuitionRecords,
  students,
  siteConfig,
  onNotice,
}) => {
  const [activeTab, setActiveTab] = useState<DrawerTab>('REMINDERS');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OVERDUE' | 'DUE_SOON'>('ALL');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string>('');
  const [bankLogs, setBankLogs] = useState<BankTxLogItem[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState('');

  const studentById = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students],
  );

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    tuitionRecords.forEach((t) => {
      if (t.centerClass) set.add(t.centerClass);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [tuitionRecords]);

  const unpaidList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tuitionRecords
      .filter((t) => t.status !== 'PAID')
      .filter((t) => classFilter === 'ALL' || t.centerClass === classFilter)
      .filter((t) => statusFilter === 'ALL' || t.status === statusFilter)
      .filter((t) => {
        if (!q) return true;
        const st = studentById.get(t.studentId);
        return (
          t.studentName.toLowerCase().includes(q) ||
          (t.centerClass || '').toLowerCase().includes(q) ||
          (t.parentPhone || '').includes(q) ||
          (st?.code || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status === 'OVERDUE' && b.status !== 'OVERDUE') return -1;
        if (b.status === 'OVERDUE' && a.status !== 'OVERDUE') return 1;
        return a.centerClass.localeCompare(b.centerClass, 'vi');
      });
  }, [tuitionRecords, classFilter, statusFilter, query, studentById]);

  const paidReceipts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tuitionRecords
      .filter((t) => t.status === 'PAID')
      .filter((t) => classFilter === 'ALL' || t.centerClass === classFilter)
      .filter((t) => {
        if (!q) return true;
        const st = studentById.get(t.studentId);
        return (
          t.studentName.toLowerCase().includes(q) ||
          (t.receiptCode || '').toLowerCase().includes(q) ||
          (st?.code || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.paidAt || '').localeCompare(a.paidAt || ''));
  }, [tuitionRecords, classFilter, query, studentById]);

  async function loadBankLogs() {
    setLogsLoading(true);
    setLogsError('');
    try {
      const res = await apiRequest<{ transactions: BankTxLogItem[] }>(
        '/api/v1/tuition/bank-transactions?limit=50',
      );
      setBankLogs(Array.isArray(res.transactions) ? res.transactions : []);
    } catch (err) {
      setLogsError(
        err instanceof Error ? err.message : 'Không thể tải nhật ký giao dịch VietQR.',
      );
    } finally {
      setLogsLoading(false);
    }
  }

  useEffect(() => {
    if (open && activeTab === 'WEBHOOK_LOGS') {
      void loadBankLogs();
    }
  }, [open, activeTab]);

  if (!open) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://daythemnhantri.com';

  function handleCopy(id: string, text: string, noticeMsg: string) {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    onNotice?.(noticeMsg);
    setTimeout(() => {
      setCopiedId((curr) => (curr === id ? '' : curr));
    }, 2200);
  }

  function buildReminderWithQrLink(rec: TuitionRecord): string {
    const base = buildBatchTuitionZaloMessage(rec, siteConfig, origin);
    const st = studentById.get(rec.studentId);
    const due = Math.max(0, rec.totalAmount - rec.paidAmount);
    const memo = buildTuitionTransferMemo(st?.code || rec.studentName, rec.monthLabel);
    const qrUrl =
      siteConfig.bankAccount && due > 0
        ? buildVietQrUrl({
            bankName: siteConfig.bankName || 'Vietcombank',
            accountNo: siteConfig.bankAccount,
            accountName: siteConfig.bankOwner || siteConfig.shortName || 'TRUNG TAM NHAN TRI',
            amount: due,
            memo,
          })
        : '';
    return qrUrl ? `${base}\n- Mở mã VietQR nhanh: ${qrUrl}` : base;
  }

  function buildReceiptText(rec: TuitionRecord): string {
    const lines = [
      `Kính chào Quý Phụ huynh của em ${rec.studentName} (${rec.centerClass}),`,
      `${siteConfig.shortName || 'Trung Tâm Nhân Trí'} xác nhận đã nhận đủ học phí kỳ ${rec.monthLabel}:`,
      `- Số tiền đã thu: ${formatVnd(rec.paidAmount)} (${rec.paymentMethod || 'VIETQR'})`,
      `- Mã biên lai: ${rec.receiptCode || 'BL-NHANTRI'} · Ngày: ${rec.paidAt || 'Hôm nay'}`,
    ];
    if (rec.receiptVerifyToken) {
      lines.push(
        `- Xem biên lai điện tử xác thực: ${origin}/?receipt=${encodeURIComponent(rec.receiptVerifyToken)}`,
      );
    }
    lines.push('Trân trọng cảm ơn Quý Phụ huynh đã đồng hành cùng Trung tâm Nhân Trí!');
    return lines.join('\n');
  }

  const overdueCount = unpaidList.filter((t) => t.status === 'OVERDUE').length;
  const dueSoonCount = unpaidList.filter((t) => t.status === 'DUE_SOON').length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Nhắc học phí Zalo & Biên lai VietQR"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 w-full max-w-2xl bg-white h-full flex flex-col border-l border-slate-200 shadow-2xl">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/70">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-950 tracking-tight">
              Nhắc học phí Zalo 1 chạm &amp; Đối soát VietQR
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              {unpaidList.length} phiếu chưa đóng ({overdueCount} quá hạn · {dueSoonCount} sắp đến hạn) ·{' '}
              {paidReceipts.length} biên lai đã xác thực
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-950 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Đóng ngăn nhắc học phí"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-200 bg-white space-y-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('REMINDERS')}
              className={`flex-1 min-h-[38px] px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'REMINDERS'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Nhắc phí theo lớp ({unpaidList.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('RECEIPTS')}
              className={`flex-1 min-h-[38px] px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'RECEIPTS'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Biên lai đã đóng ({paidReceipts.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('WEBHOOK_LOGS')}
              className={`flex-1 min-h-[38px] px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'WEBHOOK_LOGS'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Webhook VietQR
            </button>
          </div>

          {activeTab !== 'WEBHOOK_LOGS' && (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm tên HS, mã NT, SĐT..."
                  className="w-full min-h-[40px] pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="sm:col-span-4 min-h-[40px] px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
              >
                <option value="ALL">Tất cả lớp ({classOptions.length})</option>
                {classOptions.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
              {activeTab === 'REMINDERS' ? (
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'OVERDUE' | 'DUE_SOON')}
                  className="sm:col-span-3 min-h-[40px] px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                >
                  <option value="ALL">Mọi hạn</option>
                  <option value="OVERDUE">Quá hạn</option>
                  <option value="DUE_SOON">Sắp đến hạn</option>
                </select>
              ) : (
                <div className="sm:col-span-3 flex items-center justify-end text-xs text-slate-500 tabular-nums">
                  {paidReceipts.length} phiếu
                </div>
              )}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {activeTab === 'REMINDERS' && (
            <>
              {unpaidList.length > 0 && (
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <span className="text-xs text-slate-600 tabular-nums">
                    Tổng công nợ đang lọc:{' '}
                    <strong className="text-slate-950 font-mono">
                      {formatVnd(
                        unpaidList.reduce(
                          (sum, r) => sum + Math.max(0, r.totalAmount - r.paidAmount),
                          0,
                        ),
                      )}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const batch = unpaidList
                        .map((rec) => buildReminderWithQrLink(rec))
                        .join('\n\n----------------\n\n');
                      handleCopy(
                        'BATCH_ALL',
                        batch,
                        `Đã chép ${unpaidList.length} tin nhắc học phí kèm link VietQR.`,
                      );
                    }}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-blue-950 hover:bg-blue-900 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === 'BATCH_ALL' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Chép cả {unpaidList.length} tin</span>
                  </button>
                </div>
              )}

              {unpaidList.length === 0 ? (
                <div className="py-12 text-center space-y-2 border border-slate-200 rounded-xl bg-slate-50/50">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900">
                    Không còn phiếu học phí chưa đóng trong bộ lọc hiện tại
                  </p>
                  <p className="text-xs text-slate-500">
                    Chuyển sang tab Biên lai đã đóng để gửi xác nhận điện tử cho phụ huynh.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
                  {unpaidList.map((rec) => {
                    const st = studentById.get(rec.studentId);
                    const remaining = Math.max(0, rec.totalAmount - rec.paidAmount);
                    const isOverdue = rec.status === 'OVERDUE';
                    const memo = buildTuitionTransferMemo(
                      st?.code || rec.studentName,
                      rec.monthLabel,
                    );
                    const cleanPhone = (rec.parentPhone || '').replace(/\D/g, '');
                    return (
                      <div
                        key={rec.id}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-sm font-bold text-slate-950">
                            <span className="truncate">{rec.studentName}</span>
                            <span className="text-xs font-normal text-slate-500 shrink-0">
                              {st?.code || ''}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                            <span>{rec.centerClass}</span>
                            <span aria-hidden="true">·</span>
                            <span>{rec.monthLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className={isOverdue ? 'font-semibold text-red-700' : 'text-amber-700 font-medium'}>
                              {isOverdue ? 'Quá hạn' : 'Sắp đến hạn'} ({rec.dueDate})
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 tabular-nums">
                            Cần thu:{' '}
                            <strong className="font-mono text-slate-950">
                              {formatVnd(remaining)}
                            </strong>{' '}
                            · CK: <code className="font-mono text-[11px] text-slate-700">{memo}</code>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(
                                `rem_${rec.id}`,
                                buildReminderWithQrLink(rec),
                                `Đã chép tin nhắc phí + link VietQR cho em ${rec.studentName}.`,
                              )
                            }
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            {copiedId === `rem_${rec.id}` ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <QrCode className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {copiedId === `rem_${rec.id}`
                                ? 'Đã chép'
                                : 'Chép tin nhắc + link VietQR'}
                            </span>
                          </button>
                          {cleanPhone.length >= 9 && (
                            <a
                              href={`https://zalo.me/${cleanPhone}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[40px] px-2.5 inline-flex items-center justify-center text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap"
                              title={`Mở Zalo phụ huynh ${rec.parentPhone}`}
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'RECEIPTS' && (
            <>
              {paidReceipts.length === 0 ? (
                <div className="py-12 text-center space-y-2 border border-slate-200 rounded-xl bg-slate-50/50">
                  <Receipt className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900">
                    Chưa có biên lai đã thanh toán phù hợp bộ lọc
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
                  {paidReceipts.map((rec) => {
                    const st = studentById.get(rec.studentId);
                    const verifyPath = rec.receiptVerifyToken
                      ? `/?receipt=${encodeURIComponent(rec.receiptVerifyToken)}`
                      : '';
                    return (
                      <div
                        key={rec.id}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-sm font-bold text-slate-950">
                            <span className="truncate">{rec.studentName}</span>
                            <span className="text-xs font-mono font-normal text-emerald-700 shrink-0">
                              {rec.receiptCode || 'BL-NHANTRI'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                            <span>{rec.centerClass}</span>
                            <span aria-hidden="true">·</span>
                            <span>{rec.monthLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span>Đã thu {formatVnd(rec.paidAmount)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{rec.paidAt || 'Hôm nay'}</span>
                          </div>
                          {verifyPath && (
                            <div className="text-[11px] text-slate-500 truncate font-mono">
                              {st?.code ? `${st.code} · ` : ''}
                              {origin}
                              {verifyPath}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              `rcp_${rec.id}`,
                              buildReceiptText(rec),
                              `Đã chép biên lai điện tử cho em ${rec.studentName}.`,
                            )
                          }
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {copiedId === `rcp_${rec.id}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {copiedId === `rcp_${rec.id}`
                              ? 'Đã chép biên lai'
                              : 'Chép biên lai đã đóng'}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'WEBHOOK_LOGS' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-slate-600">
                  Endpoint đối soát tự động:{' '}
                  <code className="font-mono text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded">
                    POST /api/v1/webhooks/bank-transfer
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => void loadBankLogs()}
                  disabled={logsLoading}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
                  <span>Làm mới</span>
                </button>
              </div>

              {logsError && (
                <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
                  {logsError}
                </div>
              )}

              {logsLoading && bankLogs.length === 0 ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-16 rounded-xl bg-slate-100 animate-pulse border border-slate-200"
                    />
                  ))}
                </div>
              ) : bankLogs.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2 border border-slate-200 rounded-xl bg-slate-50/50">
                  <ShieldCheck className="w-8 h-8 text-blue-900 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900">
                    Chưa có giao dịch chuyển khoản tự động nào được ghi nhận
                  </p>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">
                    Cấu hình SePay hoặc Casso trỏ về endpoint trên kèm Bearer/Apikey trùng{' '}
                    <code className="font-mono">BANK_WEBHOOK_SECRET</code> để hệ thống tự gạch nợ và
                    cấp biên lai điện tử.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
                  {bankLogs.map((tx) => (
                    <div key={tx.id} className="p-3.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-slate-950">{tx.bankTxId}</span>
                        <span
                          className={`font-semibold tabular-nums ${
                            tx.matchedStatus === 'MATCHED'
                              ? 'text-emerald-700'
                              : tx.matchedStatus === 'PARTIAL'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {tx.matchedStatus === 'MATCHED'
                            ? 'Đã gạch nợ đủ'
                            : tx.matchedStatus === 'PARTIAL'
                              ? 'Thu một phần'
                              : 'Chưa khớp HS'}{' '}
                          · {formatVnd(tx.amount)}
                        </span>
                      </div>
                      <p className="text-slate-600 break-words">{tx.transferContent || '—'}</p>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {tx.studentCode ? `Mã HS: ${tx.studentCode} · ` : ''}
                        Ngày GD: {tx.paidAt || tx.createdAt.slice(0, 10)}
                        {tx.bankAccount ? ` · TK: ${tx.bankAccount}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
