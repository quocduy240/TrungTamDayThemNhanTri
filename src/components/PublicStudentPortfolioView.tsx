import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Loader2,
  QrCode,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import QRCode from 'qrcode';
import { apiRequest } from '../lib/api';
import { captureReferralFromUrl } from '../lib/referralAttribution';
import {
  buildPortfolioReferralUrl,
  renderPortfolioShareCardPng,
  type PortfolioShareRatio,
} from '../lib/portfolioShareCardRenderer';
import { resetHomeSeoMeta, syncPortfolioSeoMeta } from '../lib/seoMetaManager';
import { OneTapSocialShareBar } from './OneTapSocialShareBar';

interface PublicPortfolioResponse {
  ok: boolean;
  student: {
    code: string;
    displayName: string;
    initials: string;
    centerClass: string;
    grade: number;
    school: string;
    academicYear: string;
  };
  scoreTrend: Array<{ label: string; subject: string; score: number; date: string }>;
  latestAverageScore: number | null;
  attendance: {
    totalSessions: number;
    attendedSessions: number;
    attendanceRatePct: number;
  };
  stemProjects: Array<{
    id: string;
    projectTitle: string;
    stemTrack: string;
    summary: string;
    mediaUrl: string;
    demoUrl: string;
    teacherNote: string;
    publishedAt: string;
  }>;
  awards: Array<{
    id: string;
    awardCode: string;
    awardType: string;
    title: string;
    reasonText: string;
    subject: string;
    periodLabel: string;
    issuedDate: string;
  }>;
  verification: {
    portfolioUrl: string;
    referralCode: string;
    referralUrl: string;
    verifiedAt: string;
  };
}

interface PublicStudentPortfolioViewProps {
  studentCode: string;
  onExit: () => void;
}

export const PublicStudentPortfolioView: React.FC<PublicStudentPortfolioViewProps> = ({
  studentCode,
  onExit,
}) => {
  const [data, setData] = useState<PublicPortfolioResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [exportingRatio, setExportingRatio] = useState<PortfolioShareRatio | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    captureReferralFromUrl();
    let alive = true;
    const params = new URLSearchParams(window.location.search);
    const qs = new URLSearchParams();
    if (params.get('token')) qs.set('token', params.get('token')!);
    if (params.get('mask') === '1') qs.set('mask', '1');
    const querySuffix = qs.toString() ? `?${qs.toString()}` : '';

    setLoading(true);
    setError('');
    apiRequest<PublicPortfolioResponse>(
      `/api/v1/public/portfolio/${encodeURIComponent(studentCode)}${querySuffix}`,
    )
      .then((res) => {
        if (!alive) return;
        setData(res);
      })
      .catch((err) => {
        if (!alive) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Không tìm thấy Hồ sơ Năng lực Số cho mã học sinh này.',
        );
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [studentCode]);

  useEffect(() => {
    if (!data?.student.code) return;
    syncPortfolioSeoMeta({
      code: data.student.code,
      displayName: data.student.displayName,
      grade: data.student.grade,
      school: data.student.school,
      latestAverageScore: data.latestAverageScore,
      stemCount: data.stemProjects.length,
      awardsCount: data.awards.length,
    });
    const url = buildPortfolioReferralUrl(data.student.code);
    QRCode.toDataURL(url, {
      width: 220,
      margin: 1,
      color: { dark: '#0F2942', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
    return () => {
      resetHomeSeoMeta();
    };
  }, [data]);

  async function handleExportCard(ratio: PortfolioShareRatio) {
    if (!data) return;
    setExportingRatio(ratio);
    try {
      const pngUrl = await renderPortfolioShareCardPng(
        {
          studentCode: data.student.code,
          displayName: data.student.displayName,
          centerClass: data.student.centerClass,
          grade: data.student.grade,
          school: data.student.school,
          latestAverageScore: data.latestAverageScore,
          attendanceRatePct: data.attendance.attendanceRatePct,
          stemCount: data.stemProjects.length,
          awardsCount: data.awards.length,
          highlightProjectTitle: data.stemProjects[0]?.projectTitle,
          highlightAwardTitle: data.awards[0]?.title,
        },
        ratio,
      );
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `ho-so-${data.student.code.toLowerCase()}-${ratio === '9:16' ? 'zalo-story' : 'facebook-1x1'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setExportingRatio(null);
    }
  }

  async function handleCopyShareLink() {
    if (!data) return;
    try {
      await navigator.clipboard?.writeText(data.verification.referralUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-[#0F2942] text-white border-b border-blue-900/40">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 truncate">
                Trung Tâm Nhân Trí Long Xuyên · Xác thực công khai
              </p>
              <h1 className="text-sm sm:text-base font-extrabold truncate">
                Hồ sơ Năng lực Số &amp; STEM Digital Portfolio
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[38px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Trang chủ</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {loading ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
            <Loader2 className="w-7 h-7 text-[#0F2942] animate-spin mx-auto" />
            <p className="text-sm font-semibold text-slate-600">
              Đang xác thực Hồ sơ Năng lực Số mã {studentCode}...
            </p>
          </div>
        ) : error || !data ? (
          <div className="bg-white rounded-3xl border border-rose-200 p-8 text-center space-y-4">
            <p className="text-base font-extrabold text-rose-800">{error || 'Không tìm thấy hồ sơ.'}</p>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[42px] px-5 rounded-xl bg-[#0F2942] text-white text-xs font-extrabold cursor-pointer"
            >
              Quay về trang chủ Nhân Trí
            </button>
          </div>
        ) : (
          <>
            {/* Student Identity Banner */}
            <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-extrabold text-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Hồ sơ đã xác thực · Bảo vệ quyền riêng tư (Ẩn toàn bộ SĐT &amp; Học phí)</span>
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F2942] mt-2">
                    {data.student.displayName}
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Mã học sinh:{' '}
                    <span className="font-mono-num font-extrabold text-slate-900">
                      {data.student.code}
                    </span>{' '}
                    · {data.student.centerClass || `Khối ${data.student.grade}`} ·{' '}
                    {data.student.school} · Năm học {data.student.academicYear}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={exportingRatio !== null}
                    onClick={() => void handleExportCard('1:1')}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#0F2942] hover:bg-blue-950 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {exportingRatio === '1:1' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>Xuất ảnh 1:1 (Facebook)</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingRatio !== null}
                    onClick={() => void handleExportCard('9:16')}
                    className="min-h-[42px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {exportingRatio === '9:16' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>Xuất ảnh 9:16 (Zalo/Story)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-blue-50/70 border border-blue-100 p-4">
                  <p className="text-[11px] font-bold uppercase text-blue-900">Điểm TT22 TB</p>
                  <p className="text-2xl font-extrabold font-mono-num text-[#0F2942] mt-1">
                    {data.latestAverageScore !== null ? `${data.latestAverageScore}/10` : '—'}
                  </p>
                </div>
                <div className="rounded-2xl bg-emerald-50/70 border border-emerald-100 p-4">
                  <p className="text-[11px] font-bold uppercase text-emerald-900">Chuyên cần</p>
                  <p className="text-2xl font-extrabold font-mono-num text-emerald-800 mt-1">
                    {data.attendance.attendanceRatePct}%
                  </p>
                  <p className="text-[11px] text-emerald-700 mt-0.5">
                    {data.attendance.attendedSessions}/{data.attendance.totalSessions || 1} buổi
                  </p>
                </div>
                <div className="rounded-2xl bg-amber-50/70 border border-amber-100 p-4">
                  <p className="text-[11px] font-bold uppercase text-amber-900">Dự án STEM</p>
                  <p className="text-2xl font-extrabold font-mono-num text-amber-900 mt-1">
                    {data.stemProjects.length}
                  </p>
                </div>
                <div className="rounded-2xl bg-violet-50/70 border border-violet-100 p-4">
                  <p className="text-[11px] font-bold uppercase text-violet-900">Huy hiệu</p>
                  <p className="text-2xl font-extrabold font-mono-num text-violet-900 mt-1">
                    {data.awards.length}
                  </p>
                </div>
              </div>
            </section>

            {/* TT22 Progression Line Chart */}
            <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#0F2942] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-amber-600" />
                  <span>Biểu đồ tiến bộ học lực theo Thông tư 22</span>
                </h3>
                <span className="text-xs font-semibold text-slate-500">Thang điểm 0 – 10</span>
              </div>
              {data.scoreTrend.length === 0 ? (
                <p className="text-xs text-slate-500 border border-dashed border-slate-200 rounded-2xl p-6 text-center">
                  Biểu đồ tiến bộ sẽ tự động cập nhật ngay khi có dữ liệu điểm định kỳ trong học kỳ.
                </p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.scoreTrend} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="score"
                        name="Điểm số"
                        stroke="#0F2942"
                        strokeWidth={3}
                        dot={{ r: 5, fill: '#F59E0B', stroke: '#0F2942', strokeWidth: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* STEM Showcase Gallery */}
            <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
              <h3 className="text-base font-extrabold text-[#0F2942] flex items-center gap-2">
                <Cpu className="w-4 h-4 text-amber-600" />
                <span>Showcase Dự án STEM &amp; Công nghệ ({data.stemProjects.length})</span>
              </h3>
              {data.stemProjects.length === 0 ? (
                <p className="text-xs text-slate-500 border border-dashed border-slate-200 rounded-2xl p-6 text-center">
                  Học sinh chưa đăng dự án STEM công khai trong kỳ này.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.stemProjects.map((proj) => (
                    <article
                      key={proj.id}
                      className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50/60 flex flex-col"
                    >
                      {proj.mediaUrl && (
                        <img
                          src={proj.mediaUrl}
                          alt={proj.projectTitle}
                          loading="lazy"
                          className="w-full h-44 object-cover bg-slate-200"
                        />
                      )}
                      <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                        <div className="space-y-1.5">
                          <span className="inline-block px-2 py-0.5 rounded-md bg-[#0F2942] text-amber-300 text-[10px] font-extrabold">
                            {proj.stemTrack}
                          </span>
                          <h4 className="text-sm font-extrabold text-slate-950">
                            {proj.projectTitle}
                          </h4>
                          <p className="text-xs text-slate-600 leading-relaxed">{proj.summary}</p>
                          {proj.teacherNote && (
                            <p className="text-xs italic text-blue-900 bg-blue-50 rounded-lg p-2">
                              Nhận xét GV: &ldquo;{proj.teacherNote}&rdquo;
                            </p>
                          )}
                        </div>
                        {proj.demoUrl && (
                          <a
                            href={proj.demoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#0F2942] hover:underline pt-1"
                          >
                            <span>Xem bản chạy thử / sản phẩm</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Awards & Verifiable QR Referral Card */}
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <section className="lg:col-span-3 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
                <h3 className="text-base font-extrabold text-[#0F2942] flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-600" />
                  <span>Huy hiệu &amp; Khen thưởng ({data.awards.length})</span>
                </h3>
                {data.awards.length === 0 ? (
                  <p className="text-xs text-slate-500 border border-dashed border-slate-200 rounded-2xl p-6 text-center">
                    Huy hiệu khen thưởng theo tháng/học kỳ sẽ tự động hiển thị tại đây.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.awards.map((aw) => (
                      <div
                        key={aw.id}
                        className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 flex items-start gap-3"
                      >
                        <Sparkles className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-slate-950">{aw.title}</p>
                          <p className="text-xs text-slate-600 mt-0.5">{aw.reasonText}</p>
                          <p className="text-[11px] font-semibold text-amber-900 mt-1">
                            {aw.subject} · {aw.periodLabel || aw.issuedDate}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="lg:col-span-2 bg-[#0F2942] text-white rounded-3xl p-5 sm:p-6 space-y-4 flex flex-col justify-between">
                <div className="space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <QrCode className="w-4 h-4" />
                    <span>Mã QR Xác thực &amp; Giới thiệu Phụ huynh</span>
                  </p>
                  <p className="text-xs text-blue-100 leading-relaxed">
                    Quét QR để xác thực hồ sơ trực tiếp trên hệ thống Nhân Trí. Mọi lượt đăng ký
                    từ liên kết này tự động gắn mã giới thiệu{' '}
                    <span className="font-mono-num font-extrabold text-amber-300">
                      {data.verification.referralCode}
                    </span>
                    .
                  </p>
                </div>

                {qrDataUrl && (
                  <div className="bg-white rounded-2xl p-3 w-fit mx-auto">
                    <img
                      src={qrDataUrl}
                      alt={`QR xác thực hồ sơ ${data.student.code}`}
                      className="w-40 h-40"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleCopyShareLink()}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Đã chép link hồ sơ kèm mã giới thiệu!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Chép link hồ sơ kèm mã giới thiệu</span>
                    </>
                  )}
                </button>

                <OneTapSocialShareBar
                  title={`Hồ sơ Năng lực Số: ${data.student.displayName} (${data.student.code})`}
                  text={`Thành tích học tập GDPT 2018 & Dự án STEM của ${data.student.displayName} tại Trung Tâm Nhân Trí Long Xuyên.`}
                  url={data.verification.referralUrl || data.verification.portfolioUrl}
                  hashtags={['NhanTriLongXuyen', 'HoSoNangLucSo']}
                  heading="Chia sẻ hồ sơ 1 chạm:"
                  tone="dark"
                  compact
                  platforms={['zalo', 'facebook', 'messenger', 'threads', 'x']}
                />
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
};
