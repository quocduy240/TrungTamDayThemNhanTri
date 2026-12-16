import React, { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Check,
  Copy,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiRequest, formatVnd } from '../lib/api';

interface CroFunnelStageStat {
  key: 'NEW' | 'CONTACTED' | 'TEST_SCHEDULED' | 'ENROLLED' | 'ARCHIVED';
  label: string;
  count: number;
  rateFromTotalPct: number;
}

interface CroSourcePerformanceRow {
  source: string;
  label: string;
  total: number;
  contacted: number;
  testScheduled: number;
  enrolled: number;
  enrollRatePct: number;
  estimatedMonthlyVnd: number;
}

interface CroReferralLeaderRow {
  referralCode: string;
  totalReferred: number;
  testScheduledCount: number;
  enrolledCount: number;
  latestAt: string;
}

interface CroAnalyticsResponse {
  ok: boolean;
  source: string;
  daysWindow: number;
  generatedAt: string;
  totals: {
    totalLeads: number;
    enrolledLeads: number;
    overallEnrollRatePct: number;
    totalReferredLeads: number;
    estimatedPipelineMonthlyVnd: number;
  };
  funnelStages: CroFunnelStageStat[];
  sourceBreakdown: CroSourcePerformanceRow[];
  topReferrals: CroReferralLeaderRow[];
}

export const CroFunnelAnalyticsPanel: React.FC = () => {
  const [daysWindow, setDaysWindow] = useState<number>(90);
  const [data, setData] = useState<CroAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedRef, setCopiedRef] = useState('');

  async function fetchAnalytics(days: number) {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<CroAnalyticsResponse>(
        `/api/v1/leads/analytics?days=${days}`,
      );
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tải thống kê phễu CRO tuyển sinh.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchAnalytics(daysWindow);
  }, [daysWindow]);

  const maxStageCount = Math.max(
    1,
    ...(data?.funnelStages || []).map((s) => s.count),
  );

  const bestChannel = (data?.sourceBreakdown || []).find((s) => s.total > 0);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-900 shrink-0" />
            <span>Phễu Chuyển đổi CRO &amp; Top Phụ huynh Giới thiệu</span>
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Đo lường chính xác tỷ lệ nhập học theo từng công cụ thu hút học viên và mã giới thiệu{' '}
            <code className="font-mono text-slate-800">?ref=</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { days: 30, label: '30 ngày' },
              { days: 90, label: '90 ngày' },
              { days: 0, label: 'Tất cả' },
            ].map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => setDaysWindow(opt.days)}
                className={`min-h-[34px] px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  daysWindow === opt.days
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void fetchAnalytics(daysWindow)}
            disabled={loading}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid sm:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-slate-100 animate-pulse border border-slate-200" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Tổng hồ sơ trong kỳ</p>
              <p className="font-mono text-2xl font-bold text-slate-950 mt-1 tabular-nums">
                {data.totals.totalLeads}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {daysWindow > 0 ? `${daysWindow} ngày gần nhất` : 'Toàn bộ lịch sử'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Tỷ lệ chốt nhập học</p>
              <p className="font-mono text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                {data.totals.overallEnrollRatePct}%
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {data.totals.enrolledLeads} HS đã nhập học
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Học phí dự kiến / tháng</p>
              <p className="font-mono text-xl font-bold text-blue-950 mt-1 tabular-nums">
                {formatVnd(data.totals.estimatedPipelineMonthlyVnd)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Từ các hồ sơ đang hoạt động
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Lead từ Giới thiệu (?ref=)</p>
              <p className="font-mono text-2xl font-bold text-amber-700 mt-1 tabular-nums">
                {data.totals.totalReferredLeads}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {data.topReferrals.length} mã phụ huynh hoạt động
              </p>
            </div>
          </div>

          {/* 5-Stage Conversion Funnel */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-950 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-900" />
                <span>Phễu trạng thái tuyển sinh (5 bước)</span>
              </h3>
              {bestChannel && (
                <span className="text-xs text-emerald-800 font-medium">
                  Kênh nổi bật: <strong>{bestChannel.label}</strong> ({bestChannel.enrolled}/
                  {bestChannel.total} nhập học)
                </span>
              )}
            </div>

            <div className="space-y-3">
              {data.funnelStages.map((stage) => {
                const widthPct = Math.max(4, Math.round((stage.count / maxStageCount) * 100));
                const barClass =
                  stage.key === 'ENROLLED'
                    ? 'bg-emerald-600'
                    : stage.key === 'TEST_SCHEDULED'
                      ? 'bg-amber-600'
                      : stage.key === 'CONTACTED'
                        ? 'bg-blue-700'
                        : stage.key === 'NEW'
                          ? 'bg-slate-800'
                          : 'bg-slate-400';
                return (
                  <div key={stage.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-semibold text-slate-800">{stage.label}</span>
                      <span className="font-mono text-slate-700">
                        <strong>{stage.count}</strong> hồ sơ ({stage.rateFromTotalPct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barClass}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Source Performance Table + Top Referrals Leaderboard */}
          <div className="grid lg:grid-cols-12 gap-5">
            {/* Source Performance */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-950">
                  Hiệu suất theo Nguồn Phễu CRO
                </h3>
                <span className="text-xs text-slate-500">Sắp xếp theo số HS nhập học</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Nguồn thu hút</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Tổng</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Hẹn test</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Nhập học</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Tỷ lệ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {data.sourceBreakdown.map((row) => (
                      <tr key={row.source} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{row.label}</p>
                          <p className="text-[11px] font-mono text-slate-500">{row.source}</p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-slate-800">
                          {row.total}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-amber-800">
                          {row.testScheduled}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700">
                          {row.enrolled}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900">
                          {row.enrollRatePct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Top Parent Referrals */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-950 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-600" />
                  <span>Top Phụ huynh Giới thiệu</span>
                </h3>
                <span className="text-xs text-slate-500 font-mono">?ref=</span>
              </div>

              {data.topReferrals.length === 0 ? (
                <div className="p-6 text-center space-y-2 flex-1 flex flex-col items-center justify-center">
                  <Users className="w-7 h-7 text-slate-300" />
                  <p className="text-xs font-semibold text-slate-700">
                    Chưa có lượt đăng ký nào gắn mã giới thiệu (?ref=)
                  </p>
                  <p className="text-[11px] text-slate-500 max-w-xs">
                    Gửi phụ huynh đường link dạng{' '}
                    <code className="font-mono text-slate-700">daythemnhantri.com/?ref=PH-TEN</code>{' '}
                    để hệ thống tự động thống kê và trao ưu đãi học phí minh bạch.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.topReferrals.map((refRow, idx) => (
                    <div
                      key={refRow.referralCode}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-950 flex items-center gap-1.5">
                          <span className="font-mono text-slate-400">#{idx + 1}</span>
                          <span className="font-mono truncate">{refRow.referralCode}</span>
                        </p>
                        <p className="text-[11px] text-slate-600 tabular-nums mt-0.5">
                          {refRow.totalReferred} giới thiệu · {refRow.testScheduledCount} hẹn test ·{' '}
                          <strong className="text-emerald-700">
                            {refRow.enrolledCount} nhập học
                          </strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const shareUrl = `https://daythemnhantri.com/?ref=${encodeURIComponent(
                            refRow.referralCode,
                          )}`;
                          navigator.clipboard?.writeText(shareUrl);
                          setCopiedRef(refRow.referralCode);
                          setTimeout(() => setCopiedRef(''), 2000);
                        }}
                        className="min-h-[34px] px-2.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedRef === refRow.referralCode ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedRef === refRow.referralCode ? 'Đã chép' : 'Link ref'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
