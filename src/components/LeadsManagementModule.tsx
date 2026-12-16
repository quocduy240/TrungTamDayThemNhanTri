import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Phone,
  Search,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { MakeupClassRequest, SiteConfig, TrialLeadRecord, TrialLeadStatus } from '../types';
import {
  formatVnd,
  updateMakeupClassRequest,
  updateTrialLeadStatus,
  type WorkspacePayload,
} from '../lib/api';
import {
  buildLeadZaloConsultText,
  formatRoomDisplay,
  TRIAL_LEAD_STATUS_LABELS,
} from '../lib/upgradeWorkflowEngine';

const CroFunnelAnalyticsPanel = React.lazy(() =>
  import('./CroFunnelAnalyticsPanel').then((m) => ({ default: m.CroFunnelAnalyticsPanel })),
);

interface LeadsManagementModuleProps {
  workspace: WorkspacePayload;
  siteConfig: SiteConfig;
  onRefresh: () => Promise<void>;
}

const PIPELINE_STATUSES: TrialLeadStatus[] = [
  'NEW',
  'CALLED_ZALO',
  'TEST_BOOKED',
  'ENROLLED',
  'ARCHIVED',
];

export const LeadsManagementModule: React.FC<LeadsManagementModuleProps> = ({
  workspace,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'LEADS' | 'ANALYTICS' | 'MAKEUP'>('LEADS');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TrialLeadStatus>('ALL');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const leads = workspace.trialLeads || [];
  const makeups = workspace.makeupRequests || [];

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        l.parentOrStudentName.toLowerCase().includes(q) ||
        l.phone.includes(q) ||
        l.school.toLowerCase().includes(q) ||
        l.trackingCode.toLowerCase().includes(q) ||
        l.levelLabel.toLowerCase().includes(q) ||
        (l.preferredTestSlot || '').toLowerCase().includes(q) ||
        (l.peConflictNote || '').toLowerCase().includes(q)
      );
    });
  }, [leads, statusFilter, search]);

  const counts = useMemo(() => {
    return {
      total: leads.length,
      newCount: leads.filter((l) => l.status === 'NEW').length,
      calledCount: leads.filter((l) => l.status === 'CALLED_ZALO').length,
      bookedCount: leads.filter((l) => l.status === 'TEST_BOOKED').length,
      enrolledCount: leads.filter((l) => l.status === 'ENROLLED').length,
      openMakeups: makeups.filter((m) => m.status === 'PENDING' || m.status === 'CONFIRMED').length,
    };
  }, [leads, makeups]);

  async function handleStatusChange(lead: TrialLeadRecord, nextStatus: TrialLeadStatus) {
    setBusyId(lead.id);
    setFeedback(null);
    try {
      await updateTrialLeadStatus(lead.id, {
        status: nextStatus,
        staffNote: noteDrafts[lead.id] ?? lead.staffNote,
      });
      setFeedback(
        `Đã cập nhật trạng thái hồ sơ ${lead.trackingCode} (${lead.parentOrStudentName}) → ${TRIAL_LEAD_STATUS_LABELS[nextStatus]}.`,
      );
      await onRefresh();
    } finally {
      setBusyId('');
    }
  }

  async function handleSaveNote(lead: TrialLeadRecord) {
    setBusyId(lead.id);
    try {
      await updateTrialLeadStatus(lead.id, {
        staffNote: (noteDrafts[lead.id] ?? lead.staffNote ?? '').trim(),
      });
      setFeedback(`Đã lưu ghi chú chăm sóc cho ${lead.parentOrStudentName}.`);
      await onRefresh();
    } finally {
      setBusyId('');
    }
  }

  async function handleConvertToStudent(lead: TrialLeadRecord) {
    setBusyId(lead.id);
    setFeedback(null);
    try {
      const res = await updateTrialLeadStatus(lead.id, {
        convertToStudent: true,
        staffNote: (noteDrafts[lead.id] ?? lead.staffNote ?? '').trim() || undefined,
      });
      const createdCode = res.student?.code || res.student?.id || '';
      setFeedback(
        createdCode
          ? `Đã chuyển hồ sơ ${lead.trackingCode} (${lead.parentOrStudentName}) thành Học sinh chính thức (${createdCode}).`
          : `Đã chuyển hồ sơ ${lead.trackingCode} thành Học sinh chính thức.`,
      );
      await onRefresh();
    } catch (err: unknown) {
      setFeedback(
        err instanceof Error
          ? err.message
          : 'Không thể chuyển hồ sơ sang Học sinh chính thức. Vui lòng thử lại.',
      );
    } finally {
      setBusyId('');
    }
  }

  async function handleUpdateMakeup(
    req: MakeupClassRequest,
    status: MakeupClassRequest['status'],
    room?: string,
  ) {
    setBusyId(req.id);
    setFeedback(null);
    try {
      await updateMakeupClassRequest(req.id, {
        status,
        assignedRoom: room || req.assignedRoom || workspace.rooms[0]?.name || 'Phòng 1',
      });
      setFeedback(`Đã cập nhật lịch học bù của em ${req.studentName}.`);
      await onRefresh();
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wide text-blue-900">
            Phễu Tuyển sinh &amp; Điều phối Ca bù
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 mt-0.5">
            Tuyển sinh Học thử (Leads) &amp; Lịch học bù 17h30–19h00
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Mọi đăng ký từ Dự toán học phí 30s và Form học thử đều tự động đính kèm cấu hình gói học &amp; trường học về đây.
          </p>
        </div>

        <div className="inline-flex p-1 bg-slate-100 border border-slate-200 rounded-xl self-start">
          <button
            type="button"
            onClick={() => setSubTab('LEADS')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
              subTab === 'LEADS' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Lead Học thử ({counts.total})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('ANALYTICS')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
              subTab === 'ANALYTICS' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Phễu CRO &amp; Referral</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('MAKEUP')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
              subTab === 'MAKEUP' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Lịch bù 17h30–19h00 ({counts.openMakeups})</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Lead mới chưa gọi</p>
          <p className="font-mono-num text-2xl font-bold text-rose-700 mt-1">{counts.newCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Đã gọi / nhắn Zalo</p>
          <p className="font-mono-num text-2xl font-bold text-blue-900 mt-1">{counts.calledCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Đã hẹn test đầu vào</p>
          <p className="font-mono-num text-2xl font-bold text-amber-700 mt-1">{counts.bookedCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Đã nhập học</p>
          <p className="font-mono-num text-2xl font-bold text-emerald-700 mt-1">{counts.enrolledCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-slate-500">Ca bù tối đang mở</p>
          <p className="font-mono-num text-2xl font-bold text-slate-950 mt-1">{counts.openMakeups}</p>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {subTab === 'ANALYTICS' ? (
        <React.Suspense
          fallback={
            <div className="p-6 bg-white border border-slate-200 rounded-xl text-xs text-slate-500">
              Đang tải bảng đo lường Phễu CRO &amp; Referral...
            </div>
          }
        >
          <CroFunnelAnalyticsPanel />
        </React.Suspense>
      ) : subTab === 'LEADS' ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {/* Search & Status Filter Bar */}
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo họ tên, SĐT Zalo, trường học, mã DK- / NT-TV..."
                className="w-full min-h-[40px] pl-9 pr-3 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  statusFilter === 'ALL'
                    ? 'bg-blue-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Tất cả ({leads.length})
              </button>
              {PIPELINE_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    statusFilter === st
                      ? 'bg-blue-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {TRIAL_LEAD_STATUS_LABELS[st]}
                </button>
              ))}
            </div>
          </div>

          {filteredLeads.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Sparkles className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-900">Chưa có Lead phù hợp bộ lọc</p>
              <p className="text-xs text-slate-500">
                Khi phụ huynh gửi đăng ký từ Dự toán học phí 30s ngoài trang chủ, thông tin sẽ hiển thị ngay lập tức tại đây.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredLeads.map((lead) => (
                <div key={lead.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/60">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="font-mono-num text-xs font-extrabold text-blue-900">
                          {lead.trackingCode}
                        </span>
                        {lead.isUnifiedD1 && (
                          <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                            D1 Trực tiếp
                          </span>
                        )}
                        {lead.convertedStudentId && (
                          <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-200">
                            Đã chuyển HS chính thức
                          </span>
                        )}
                        <span className="text-slate-300">·</span>
                        <span className="text-sm font-extrabold text-slate-950">
                          {lead.parentOrStudentName}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono-num text-sm font-bold text-slate-800">
                          {lead.phone}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600">
                        <strong>Trường:</strong> {lead.school} · <strong>Chương trình:</strong>{' '}
                        {lead.levelLabel}
                        {lead.subjectCount ? ` (${lead.subjectCount} môn)` : ''}
                        {lead.hasBoarding ? ' · Bán trú cơm nước' : ''}
                        {lead.hasShuttle ? ' · Đưa rước' : ''}
                        {lead.annualPrepaid ? ' · Đóng 12 tháng' : ''}
                        {lead.siblingCount && lead.siblingCount > 1
                          ? ` · ${lead.siblingCount} con`
                          : ''}
                      </p>

                      {((typeof lead.estimatedTotalFee === 'number' && lead.estimatedTotalFee > 0) ||
                        (typeof lead.estimatedMonthlyFee === 'number' &&
                          lead.estimatedMonthlyFee > 0)) && (
                        <p className="text-xs font-mono-num font-bold text-emerald-800">
                          Dự toán học phí:{' '}
                          {lead.estimatedMonthlyFee && lead.estimatedMonthlyFee > 0
                            ? `${formatVnd(lead.estimatedMonthlyFee)}/tháng`
                            : formatVnd(lead.estimatedTotalFee || 0)}
                          {lead.estimatedTotalFee &&
                          lead.estimatedMonthlyFee &&
                          lead.estimatedTotalFee > lead.estimatedMonthlyFee
                            ? ` · Tổng gói ${formatVnd(lead.estimatedTotalFee)}`
                            : ''}
                        </p>
                      )}

                      {(lead.preferredTestSlot || lead.peConflictNote) && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                          {lead.preferredTestSlot && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-900 font-semibold border border-blue-200/80">
                              <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                              <span>Hẹn test: {lead.preferredTestSlot}</span>
                            </span>
                          )}
                          {lead.peConflictNote && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 font-semibold border border-amber-200/80">
                              <span>Trùng Thể dục: {lead.peConflictNote}</span>
                            </span>
                          )}
                        </div>
                      )}

                      {lead.note && (
                        <p className="text-xs text-slate-600 italic">Ghi chú PH: “{lead.note}”</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={lead.status}
                        disabled={busyId === lead.id}
                        onChange={(e) =>
                          void handleStatusChange(lead, e.target.value as TrialLeadStatus)
                        }
                        className="min-h-[38px] px-3 text-xs font-bold bg-white border border-slate-300 rounded-lg cursor-pointer"
                      >
                        {PIPELINE_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {TRIAL_LEAD_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>

                      {!lead.convertedStudentId && (
                        <button
                          type="button"
                          disabled={busyId === lead.id}
                          onClick={() => void handleConvertToStudent(lead)}
                          className="min-h-[38px] px-3 text-xs font-bold text-emerald-950 bg-emerald-100 hover:bg-emerald-200 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Chuyển thành HS chính thức</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(buildLeadZaloConsultText(lead));
                          setCopiedId(lead.id);
                          setTimeout(() => setCopiedId(''), 2200);
                        }}
                        className="min-h-[38px] px-3 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === lead.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === lead.id ? 'Đã chép tin' : 'Chép tin Zalo'}</span>
                      </button>

                      <a
                        href={`https://zalo.me/${lead.phone.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] px-3 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Mở Zalo</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>

                  {/* Staff Care Note Row */}
                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      value={noteDrafts[lead.id] ?? lead.staffNote ?? ''}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [lead.id]: e.target.value }))
                      }
                      placeholder="Ghi chú tư vấn nội bộ (VD: Đã hẹn test đầu vào 17h30 thứ 5)..."
                      className="flex-1 h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={busyId === lead.id}
                      onClick={() => void handleSaveNote(lead)}
                      className="h-9 px-3.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Lưu ghi chú
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Evening PE / Absence Makeup Requests Queue */
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-950">
              Danh sách đăng ký học bù ca tối 17h30–19h00 từ Phụ huynh
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Xác nhận phòng học cho các em trùng tiết Thể dục hoặc xin nghỉ buổi chính.
            </p>
          </div>
          {makeups.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Hiện chưa có yêu cầu đăng ký học bù ca tối nào từ Phụ huynh.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {makeups.map((req) => (
                <div
                  key={req.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-extrabold text-slate-950">
                      {req.studentName}{' '}
                      <span className="font-mono-num text-xs font-semibold text-slate-500">
                        ({req.studentCode} · {req.centerClass})
                      </span>
                    </p>
                    <p className="text-slate-600">
                      Nghỉ ngày <strong>{req.absenceDate}</strong> → Học bù{' '}
                      <strong className="text-blue-900">
                        {req.makeupDate} ({req.makeupShift})
                      </strong>{' '}
                      · {formatRoomDisplay(req.assignedRoom)}
                    </p>
                    <p className="text-amber-800 font-semibold">
                      Lý do: {req.reasonLabel}
                      {req.note ? ` · ${req.note}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`font-bold ${
                        req.status === 'COMPLETED'
                          ? 'text-emerald-700'
                          : req.status === 'CONFIRMED'
                            ? 'text-blue-900'
                            : req.status === 'CANCELLED'
                              ? 'text-slate-400'
                              : 'text-amber-700'
                      }`}
                    >
                      {req.status === 'PENDING'
                        ? 'Chờ xếp phòng'
                        : req.status === 'CONFIRMED'
                          ? 'Đã xếp ca tối'
                          : req.status === 'COMPLETED'
                            ? 'Đã học bù xong'
                            : 'Đã hủy'}
                    </span>

                    {req.status === 'PENDING' && (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => void handleUpdateMakeup(req, 'CONFIRMED')}
                        className="px-3 min-h-[36px] text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                      >
                        Xác nhận ca bù
                      </button>
                    )}
                    {(req.status === 'PENDING' || req.status === 'CONFIRMED') && (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => void handleUpdateMakeup(req, 'COMPLETED')}
                        className="px-3 min-h-[36px] text-xs font-bold text-emerald-900 bg-emerald-100 hover:bg-emerald-200 rounded-lg cursor-pointer"
                      >
                        Đánh dấu xong
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
