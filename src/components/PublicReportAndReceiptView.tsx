import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Printer, ShieldCheck } from 'lucide-react';
import { formatVnd } from '../lib/api';

interface PublicReportData {
  id: string;
  studentName: string;
  studentCode: string;
  centerClass: string;
  periodLabel: string;
  attendancePresent: number;
  attendanceLate: number;
  attendanceAbsent: number;
  avgScore: number | null;
  scoreTrendDelta: number | null;
  quickTags: string[];
  teacherComment: string;
  homeworkSummary: string;
  tuitionStatusLabel: string;
  createdAt: string;
  parentViewedAt?: string;
  parentViewCount: number;
}

interface PublicReceiptData {
  receiptCode: string;
  studentCode: string;
  studentName: string;
  centerClass: string;
  monthLabel: string;
  totalAmount: number;
  paidAmount: number;
  paymentMethod: string;
  paidAt: string;
  status: string;
  verified: boolean;
}

export const PublicProgressReportView: React.FC<{
  token: string;
  onExit: () => void;
}> = ({ token, onExit }) => {
  const [report, setReport] = useState<PublicReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetch(`/api/v1/public/report/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Không thể tải Sổ Liên Lạc.');
        return data.report as PublicReportData;
      })
      .then((r) => {
        if (active) setReport(r);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Lỗi tải Sổ Liên Lạc.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-slate-50 py-6 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Trang chủ Nhân Trí</span>
          </button>
          {report && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In / Lưu PDF</span>
            </button>
          )}
        </div>

        {loading && (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            Đang tải Sổ Liên Lạc Điện Tử...
          </div>
        )}

        {error && !loading && (
          <div className="bg-white border border-red-200 rounded-xl p-8 text-center space-y-2">
            <p className="text-sm font-bold text-red-700">{error}</p>
            <p className="text-xs text-slate-500">
              Vui lòng liên hệ giáo viên phụ trách để nhận liên kết Sổ Liên Lạc mới nhất.
            </p>
          </div>
        )}

        {report && !loading && (
          <article className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-200 bg-slate-50">
              <p className="text-xs font-semibold text-blue-900">
                Trung Tâm Dạy Thêm Học Thêm Nhân Trí · daythemnhantri.com
              </p>
              <h1 className="text-xl font-bold text-slate-950 mt-1">
                Sổ Liên Lạc Điện Tử — {report.periodLabel}
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                {report.studentName} · Mã {report.studentCode} · {report.centerClass}
              </p>
            </div>

            <div className="p-5 sm:p-6 space-y-6">
              {/* 15-Second Visual Attendance & Milestone Summary */}
              {(() => {
                const total = report.attendancePresent + report.attendanceLate + report.attendanceAbsent;
                const rate = total > 0 ? Math.round(((report.attendancePresent + report.attendanceLate) / total) * 100) : 100;
                return (
                  <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-blue-950">
                        Tóm tắt nhanh 15 giây · Chuyên cần {rate}%
                      </span>
                      <span className="font-mono-num text-blue-900 font-semibold">
                        {report.attendancePresent}/{total || report.attendancePresent} buổi đúng giờ
                      </span>
                    </div>
                    <div className="w-full h-2 bg-white border border-blue-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all"
                        style={{ width: `${rate}%` }}
                      />
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-lg border border-slate-200">
                  <div className="text-slate-500">Đi học đầy đủ</div>
                  <div className="font-mono-num text-xl font-bold text-emerald-700 mt-1">
                    {report.attendancePresent} buổi
                  </div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200">
                  <div className="text-slate-500">Đi trễ / Nghỉ phép</div>
                  <div className="font-mono-num text-xl font-bold text-slate-900 mt-1">
                    {report.attendanceLate} / {report.attendanceAbsent}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200">
                  <div className="text-slate-500">Điểm TB gần nhất</div>
                  <div className="font-mono-num text-xl font-bold text-blue-950 mt-1">
                    {report.avgScore !== null ? `${report.avgScore.toFixed(2)}/10` : 'Chưa có'}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200">
                  <div className="text-slate-500">Xu hướng điểm</div>
                  <div
                    className={`font-mono-num text-xl font-bold mt-1 ${
                      report.scoreTrendDelta === null
                        ? 'text-slate-500'
                        : report.scoreTrendDelta >= 0
                          ? 'text-emerald-700'
                          : 'text-red-700'
                    }`}
                  >
                    {report.scoreTrendDelta === null
                      ? 'Ổn định'
                      : `${report.scoreTrendDelta >= 0 ? '+' : ''}${report.scoreTrendDelta.toFixed(1)}đ`}
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-4">
                <h2 className="text-sm font-bold text-slate-950">Nhận xét của Giáo viên</h2>
                {report.quickTags.length > 0 && (
                  <p className="text-xs text-slate-600">
                    Ghi nhận nổi bật: {report.quickTags.join(' · ')}
                  </p>
                )}
                <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                  {report.teacherComment}
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-xs">
                <div>
                  <p className="font-bold text-slate-900">Tiến độ bài tập &amp; Trả bài</p>
                  <p className="text-slate-600 mt-1">{report.homeworkSummary}</p>
                </div>
                <div>
                  <p className="font-bold text-slate-900">Tình trạng học phí</p>
                  <p className="text-slate-600 mt-1">{report.tuitionStatusLabel}</p>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500">
                <span>Trao tri thức – Gửi yêu thương</span>
                <div className="flex items-center gap-3">
                  <span className="font-mono-num">Lượt phụ huynh xem: {report.parentViewCount}</span>
                  <a
                    href="https://zalo.me/0383884575"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="print:hidden inline-flex items-center min-h-[34px] px-3 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg"
                  >
                    Nhắn Zalo Cô Mẫn (0383 884 575)
                  </a>
                </div>
              </div>
            </div>
          </article>
        )}
      </div>
    </div>
  );
};

export const PublicReceiptVerifyView: React.FC<{
  token: string;
  onExit: () => void;
}> = ({ token, onExit }) => {
  const [receipt, setReceipt] = useState<PublicReceiptData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetch(`/api/v1/public/receipt/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Không tìm thấy biên lai điện tử.');
        return data.receipt as PublicReceiptData;
      })
      .then((r) => {
        if (active) setReceipt(r);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Lỗi xác thực biên lai.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-slate-50 py-6 px-4 sm:px-6">
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Trang chủ Nhân Trí</span>
          </button>
          {receipt && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In biên lai</span>
            </button>
          )}
        </div>

        {loading && (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            Đang xác thực Biên lai Điện tử...
          </div>
        )}

        {error && !loading && (
          <div className="bg-white border border-red-200 rounded-xl p-8 text-center text-sm font-semibold text-red-700">
            {error}
          </div>
        )}

        {receipt && !loading && (
          <article className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-blue-900">Trung Tâm Nhân Trí · Biên lai Điện tử</p>
                <h1 className="text-lg font-bold text-slate-950 font-mono-num mt-0.5">
                  {receipt.receiptCode}
                </h1>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                {receipt.verified ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Đã xác thực thu đủ</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-amber-700" />
                    <span className="text-amber-700">Đang đối soát</span>
                  </>
                )}
              </div>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-y-3 text-xs border-b border-slate-100 pb-4">
                <span className="text-slate-500">Học sinh</span>
                <span className="font-bold text-slate-950 text-right">{receipt.studentName}</span>
                <span className="text-slate-500">Mã học sinh / Lớp</span>
                <span className="font-mono-num text-slate-800 text-right">
                  {receipt.studentCode} · {receipt.centerClass}
                </span>
                <span className="text-slate-500">Kỳ học phí</span>
                <span className="text-slate-800 text-right">{receipt.monthLabel}</span>
                <span className="text-slate-500">Phương thức</span>
                <span className="font-mono-num text-slate-800 text-right">{receipt.paymentMethod}</span>
                <span className="text-slate-500">Ngày ghi nhận</span>
                <span className="font-mono-num text-slate-800 text-right">{receipt.paidAt}</span>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-semibold text-slate-600">Số tiền đã thanh toán</span>
                <span className="font-mono-num text-xl font-extrabold text-emerald-700">
                  {formatVnd(receipt.paidAmount)}
                </span>
              </div>
            </div>
          </article>
        )}
      </div>
    </div>
  );
};
