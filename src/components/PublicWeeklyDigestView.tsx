import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookCheck,
  CalendarCheck,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  GraduationCap,
  MessageCircle,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { formatVnd } from '../lib/api';

interface WeeklyDigestPayload {
  ok: boolean;
  generatedAt: string;
  expiresAt: string;
  center: {
    brandName: string;
    hotline: string;
    zaloUrl: string;
    address: string;
  };
  student: {
    code: string;
    fullName: string;
    grade: number;
    centerClass: string;
    school: string;
    parentName?: string;
  };
  attendanceSummary: {
    totalRecent: number;
    present: number;
    late: number;
    absent: number;
    items: Array<{
      date: string;
      shiftLabel: string;
      status: string;
      note: string;
    }>;
  };
  recitations: Array<{
    id: string;
    sessionDate: string;
    teacherName: string;
    status: 'GOOD' | 'NEED_HELP' | 'MISSING_HW';
    tags: string[];
    note: string;
  }>;
  latestScores: Array<{
    id: string;
    subject: string;
    examType: string;
    score: number;
    maxScore: number;
    examDate: string;
    verified: boolean;
  }>;
  tuitionCard: {
    monthLabel: string;
    remainingAmount: number;
    dueDate: string;
    status: string;
    bankName: string;
    bankAccount: string;
    bankOwner: string;
    transferMemo: string;
    vietQrUrl: string;
  } | null;
  practiceSummary?: {
    daysWindow: number;
    attemptCount: number;
    avgScore10: number;
    totalQuestions: number;
    totalCorrect: number;
    weakTags: string[];
    recentTopics: Array<{
      topicSlug: string;
      subject: string;
      score10: number;
      createdAt: string;
    }>;
  };
}

interface PublicWeeklyDigestViewProps {
  token: string;
  onExit: () => void;
}

export const PublicWeeklyDigestView: React.FC<PublicWeeklyDigestViewProps> = ({
  token,
  onExit,
}) => {
  const [data, setData] = useState<WeeklyDigestPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedMemo, setCopiedMemo] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetch(`/api/v1/public/digest/${encodeURIComponent(token)}`, {
      headers: { Accept: 'application/json' },
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as { error?: string } & WeeklyDigestPayload;
        if (!res.ok) {
          throw new Error(body.error || 'Liên kết Sổ liên lạc không hợp lệ hoặc đã hết hạn.');
        }
        if (active) setData(body);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Không thể tải Sổ liên lạc tuần. Quý phụ huynh vui lòng thử lại.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-12">
      {/* Top Header */}
      <header className="bg-slate-950 text-white border-b border-slate-800">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Sổ Liên Lạc Tuần 1-Chạm · Chỉ đọc bảo mật</span>
            </p>
            <h1 className="text-base sm:text-lg font-extrabold mt-0.5">
              Trung Tâm Dạy Thêm Học Thêm Nhân Trí
            </h1>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Trang chủ</span>
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3 animate-pulse">
            <div className="h-5 w-1/2 bg-slate-200 rounded" />
            <div className="h-4 w-3/4 bg-slate-100 rounded" />
            <div className="h-24 w-full bg-slate-100 rounded-xl" />
          </div>
        ) : error || !data ? (
          <div className="bg-white border border-rose-200 rounded-2xl p-6 space-y-4 text-center">
            <p className="text-sm font-extrabold text-rose-900">
              {error || 'Không tìm thấy dữ liệu Sổ liên lạc.'}
            </p>
            <p className="text-xs text-slate-600">
              Quý phụ huynh vui lòng liên hệ Zalo Cô Mẫn (0383.884.575) để nhận đường link mới nhất.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <a
                href="https://zalo.me/0383884575"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-4 rounded-xl bg-blue-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Nhắn Zalo Cô Mẫn</span>
              </a>
              <button
                type="button"
                onClick={onExit}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
              >
                Về trang chủ Nhân Trí
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Student Identity Card */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-blue-900 bg-blue-50 px-2.5 py-1 rounded-lg">
                    Mã HS: {data.student.code} · {data.student.centerClass}
                  </span>
                  <h2 className="text-xl font-extrabold text-slate-950 mt-2">
                    {data.student.fullName}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Khối {data.student.grade} · {data.student.school}
                    {data.student.parentName ? ` · PH: ${data.student.parentName}` : ''}
                  </p>
                </div>
                <GraduationCap className="w-8 h-8 text-blue-900 shrink-0" />
              </div>

              {/* Attendance KPI */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5">
                  <p className="text-[11px] text-emerald-700 font-semibold">Có mặt</p>
                  <p className="text-lg font-extrabold font-mono-num text-emerald-950">
                    {data.attendanceSummary.present}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5">
                  <p className="text-[11px] text-amber-800 font-semibold">Đi trễ</p>
                  <p className="text-lg font-extrabold font-mono-num text-amber-950">
                    {data.attendanceSummary.late}
                  </p>
                </div>
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5">
                  <p className="text-[11px] text-rose-700 font-semibold">Vắng</p>
                  <p className="text-lg font-extrabold font-mono-num text-rose-950">
                    {data.attendanceSummary.absent}
                  </p>
                </div>
              </div>

              {data.practiceSummary && data.practiceSummary.attemptCount > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-950 space-y-1">
                    <p className="font-bold">
                      Tuần này con đã tự luyện{' '}
                      <span className="font-mono-num">{data.practiceSummary.attemptCount} chuyên đề</span>
                      , đạt trung bình{' '}
                      <span className="font-mono-num">{data.practiceSummary.avgScore10}/10 điểm</span>{' '}
                      ({data.practiceSummary.totalCorrect}/{data.practiceSummary.totalQuestions} câu đúng).
                    </p>
                    {data.practiceSummary.weakTags.length > 0 && (
                      <p className="text-[11px] text-blue-900">
                        Mảng cần ôn kỹ hơn: {data.practiceSummary.weakTags.slice(0, 3).join(' · ')}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Recitation Logs (Tổ GV Trả kiểm bài) */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-extrabold text-slate-950 flex items-center gap-2">
                <BookCheck className="w-4 h-4 text-blue-900" />
                <span>Nhật ký Ca Trả kiểm bài (14 ngày gần nhất)</span>
              </h3>
              {data.recitations.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Chưa có ghi nhận trả bài mới trong 14 ngày qua.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.recitations.map((r) => {
                    const statusStyle =
                      r.status === 'GOOD'
                        ? {
                            bg: 'bg-emerald-50 border-emerald-200 text-emerald-900',
                            label: 'Thuộc bài tốt',
                            icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />,
                          }
                        : r.status === 'NEED_HELP'
                          ? {
                              bg: 'bg-amber-50 border-amber-200 text-amber-950',
                              label: 'Cần kèm thêm',
                              icon: <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />,
                            }
                          : {
                              bg: 'bg-rose-50 border-rose-200 text-rose-900',
                              label: 'Chưa hoàn thành BT',
                              icon: <XCircle className="w-4 h-4 text-rose-600 shrink-0" />,
                            };
                    return (
                      <div
                        key={r.id}
                        className={`rounded-xl border p-3 space-y-1.5 ${statusStyle.bg}`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                          <span className="inline-flex items-center gap-1.5">
                            {statusStyle.icon}
                            <span>{statusStyle.label}</span>
                          </span>
                          <span className="font-mono-num opacity-80">{r.sessionDate}</span>
                        </div>
                        {r.tags.length > 0 && (
                          <p className="text-xs font-semibold">Nhận xét: {r.tags.join(' · ')}</p>
                        )}
                        {r.note && <p className="text-xs opacity-90">{r.note}</p>}
                        {r.teacherName && (
                          <p className="text-[11px] opacity-75">GV ghi nhận: {r.teacherName}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Latest Circular 22 Scores */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-extrabold text-slate-950 flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-blue-900" />
                <span>Điểm kiểm tra mới nhất (Chuẩn Thông tư 22)</span>
              </h3>
              {data.latestScores.length === 0 ? (
                <p className="text-xs text-slate-500">Chưa có cột điểm mới được cập nhật.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.latestScores.map((sc) => (
                    <div
                      key={sc.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">
                          {sc.subject} · {sc.examType}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono-num">{sc.examDate}</p>
                      </div>
                      <span className="text-base font-extrabold font-mono-num text-blue-900 px-2.5 py-1 rounded-lg bg-blue-50">
                        {sc.score}/{sc.maxScore}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Tuition VietQR Card (if unpaid) */}
            {data.tuitionCard && data.tuitionCard.remainingAmount > 0 && (
              <section className="bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-950 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-blue-900" />
                    <span>Học phí {data.tuitionCard.monthLabel}</span>
                  </h3>
                  <span className="text-sm font-extrabold font-mono-num text-blue-900">
                    {formatVnd(data.tuitionCard.remainingAmount)}
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Hạn đóng: <strong className="font-mono-num">{data.tuitionCard.dueDate}</strong> ·{' '}
                  {data.tuitionCard.bankName} — STK{' '}
                  <strong className="font-mono-num">{data.tuitionCard.bankAccount}</strong> ({data.tuitionCard.bankOwner})
                </p>
                {data.tuitionCard.vietQrUrl && (
                  <div className="flex justify-center py-2">
                    <img
                      src={data.tuitionCard.vietQrUrl}
                      alt={`Mã VietQR học phí ${data.student.fullName}`}
                      className="w-56 h-auto rounded-xl border border-slate-200"
                    />
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                  <span className="text-xs font-mono-num text-slate-800 truncate">
                    {data.tuitionCard.transferMemo}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(data.tuitionCard!.transferMemo);
                      setCopiedMemo(true);
                      window.setTimeout(() => setCopiedMemo(false), 2200);
                    }}
                    className="min-h-[36px] px-3 rounded-lg bg-blue-900 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedMemo ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedMemo ? 'Đã chép' : 'Chép nội dung CK'}</span>
                  </button>
                </div>
              </section>
            )}

            {/* Footer Zalo Support */}
            <div className="text-center space-y-2.5 pt-2">
              <a
                href={data.center.zaloUrl || 'https://zalo.me/0383884575'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[46px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Nhắn Zalo Cô Mẫn ({data.center.hotline})</span>
              </a>
              <p className="text-[11px] text-slate-500">
                {data.center.address} · Liên kết bảo mật có hiệu lực tới{' '}
                {new Date(data.expiresAt).toLocaleDateString('vi-VN')}.
              </p>
            </div>
          </>
        )}
      </main>
    </div>
  );
};
