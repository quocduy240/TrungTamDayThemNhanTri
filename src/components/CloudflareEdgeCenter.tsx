import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  FileText,
  Layers,
  Mail,
  Play,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { Student } from '../types';
import {
  broadcastRealtimeNotification,
  enqueueBackgroundJob,
  fetchEdgeJobs,
  fetchEdgeTelemetry,
  formatVnd,
  generateEdgeAiStudentEvaluation,
  openOfficialA4PdfReport,
  purgeCloudflareEdgeCache,
  queryD1AuditLogsPage,
  queryD1StudentsPage,
  queryD1TuitionPage,
  runEdgeAiSemanticSearch,
  runPendingBackgroundJobs,
  sendTransactionalCenterEmail,
  type D1PaginatedResponse,
  type EdgeJobItem,
  type EdgeSemanticSearchResult,
  type EdgeTelemetryPayload,
} from '../lib/api';

interface CloudflareEdgeCenterProps {
  students: Student[];
  isAdmin: boolean;
}

type EdgeTab = 'd1-shield' | 'jobs-email-pdf' | 'realtime-ai';

export const CloudflareEdgeCenter: React.FC<CloudflareEdgeCenterProps> = ({
  students,
  isAdmin,
}) => {
  const [activeTab, setActiveTab] = useState<EdgeTab>('d1-shield');
  const [telemetry, setTelemetry] = useState<EdgeTelemetryPayload | null>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Phase 1: D1 Direct SQL Explorer
  const [sqlEntity, setSqlEntity] = useState<'students' | 'tuition' | 'audit'>('students');
  const [sqlSearch, setSqlSearch] = useState('');
  const [sqlPage, setSqlPage] = useState(1);
  const [sqlResult, setSqlResult] = useState<D1PaginatedResponse<Record<string, unknown>> | null>(null);
  const [sqlLoading, setSqlLoading] = useState(false);
  const [purgingCache, setPurgingCache] = useState(false);

  // Phase 2: Jobs, Email & A4 PDF
  const [jobs, setJobs] = useState<EdgeJobItem[]>([]);
  const [jobsBusy, setJobsBusy] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || '');
  const [emailTo, setEmailTo] = useState('');
  const [emailKind, setEmailKind] = useState<'SCORE_REPORT' | 'TUITION_RECEIPT' | 'ATTENDANCE_ALERT'>('SCORE_REPORT');
  const [emailNote, setEmailNote] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailPreviewHtml, setEmailPreviewHtml] = useState<string | null>(null);
  const [pdfPreviewHtml, setPdfPreviewHtml] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  // Phase 3: Durable Objects Realtime & Workers AI
  const [broadcastChannel, setBroadcastChannel] = useState<'notifications' | 'attendance' | 'tuition' | 'community'>('notifications');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastDetail, setBroadcastDetail] = useState('');
  const [broadcastBusy, setBroadcastBusy] = useState(false);

  const [aiQuery, setAiQuery] = useState('');
  const [aiSearchResult, setAiSearchResult] = useState<EdgeSemanticSearchResult | null>(null);
  const [aiSearchBusy, setAiSearchBusy] = useState(false);
  const [aiEvalResult, setAiEvalResult] = useState<{
    studentName: string;
    studentCode: string;
    avgScore: number | null;
    attendanceRate: number;
    evaluation: string;
    engine: string;
  } | null>(null);
  const [aiEvalBusy, setAiEvalBusy] = useState(false);

  useEffect(() => {
    if (!selectedStudentId && students.length > 0) {
      setSelectedStudentId(students[0].id);
    }
  }, [students, selectedStudentId]);

  const loadTelemetry = async () => {
    setLoadingTelemetry(true);
    try {
      const data = await fetchEdgeTelemetry();
      setTelemetry(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải trạng thái Cloudflare Edge.');
    } finally {
      setLoadingTelemetry(false);
    }
  };

  const loadD1Page = async (entity = sqlEntity, search = sqlSearch, page = sqlPage) => {
    setSqlLoading(true);
    setError('');
    try {
      const res =
        entity === 'students'
          ? await queryD1StudentsPage({ search, page, pageSize: 8 })
          : entity === 'tuition'
            ? await queryD1TuitionPage({ search, page, pageSize: 8 })
            : await queryD1AuditLogsPage({ search, page, pageSize: 8 });
      setSqlResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể truy vấn D1 SQL.');
    } finally {
      setSqlLoading(false);
    }
  };

  const loadJobs = async () => {
    if (!isAdmin) return;
    try {
      const res = await fetchEdgeJobs();
      setJobs(res.jobs || []);
    } catch {
      // ignore if non-admin
    }
  };

  useEffect(() => {
    void loadTelemetry();
    void loadD1Page('students', '', 1);
    if (isAdmin) void loadJobs();
  }, []);

  const handlePurgeCache = async () => {
    setPurgingCache(true);
    setError('');
    setNotice('');
    try {
      const res = await purgeCloudflareEdgeCache();
      setNotice(res.message);
      await loadTelemetry();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa Edge Cache.');
    } finally {
      setPurgingCache(false);
    }
  };

  const handleEnqueueJob = async (type: EdgeJobItem['type']) => {
    setJobsBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await enqueueBackgroundJob(type);
      setNotice(res.message);
      await loadJobs();
      await loadTelemetry();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đưa tác vụ vào hàng đợi.');
    } finally {
      setJobsBusy(false);
    }
  };

  const handleRunJobs = async () => {
    setJobsBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await runPendingBackgroundJobs();
      setNotice(res.message);
      await loadJobs();
      await loadTelemetry();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể chạy hàng đợi tác vụ nền.');
    } finally {
      setJobsBusy(false);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !emailTo.trim()) {
      setError('Vui lòng chọn học viên và nhập email phụ huynh.');
      return;
    }
    setEmailBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await sendTransactionalCenterEmail({
        studentId: selectedStudentId,
        toEmail: emailTo.trim(),
        kind: emailKind,
        note: emailNote.trim(),
      });
      setNotice(res.message);
      setEmailPreviewHtml(res.previewHtml);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi email.');
    } finally {
      setEmailBusy(false);
    }
  };

  const handleGeneratePdf = async (type: 'GRADE_REPORT' | 'TUITION_RECEIPT' | 'CERTIFICATE') => {
    if (!selectedStudentId) {
      setError('Vui lòng chọn học viên để xuất chứng từ A4.');
      return;
    }
    setPdfBusy(true);
    setError('');
    try {
      const html = await openOfficialA4PdfReport(type, selectedStudentId);
      setPdfPreviewHtml(html);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể kết xuất chứng từ A4.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim()) return;
    setBroadcastBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await broadcastRealtimeNotification({
        channel: broadcastChannel,
        title: broadcastTitle.trim(),
        detail: broadcastDetail.trim(),
      });
      setNotice(res.message);
      setBroadcastTitle('');
      setBroadcastDetail('');
      await loadTelemetry();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể phát tín hiệu trực tuyến.');
    } finally {
      setBroadcastBusy(false);
    }
  };

  const handleSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuery.trim()) return;
    setAiSearchBusy(true);
    setError('');
    try {
      const res = await runEdgeAiSemanticSearch(aiQuery.trim(), true);
      setAiSearchResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thực hiện tìm kiếm ngữ nghĩa Edge AI.');
    } finally {
      setAiSearchBusy(false);
    }
  };

  const handleGenerateAiEvaluation = async () => {
    if (!selectedStudentId) return;
    setAiEvalBusy(true);
    setError('');
    try {
      const res = await generateEdgeAiStudentEvaluation(selectedStudentId);
      setAiEvalResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo nhận xét học viên.');
    } finally {
      setAiEvalBusy(false);
    }
  };

  const bindings = telemetry?.bindings;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
        <div className="flex items-center gap-2.5 min-w-0">
          <Cpu className="w-5 h-5 text-blue-900 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-950">
              Trung tâm Điều hành Hạ tầng &amp; AI
            </h3>
            <p className="text-xs text-slate-500">
              Truy vấn SQL · Bộ nhớ đệm · Lưu trữ bảo mật · Tác vụ nền · Email/PDF A4 · Realtime &amp; AI
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadTelemetry()}
          disabled={loadingTelemetry}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingTelemetry ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Sub-navigation: Single-row horizontal scroll on smartphones */}
      <div className="px-4 sm:px-5 pt-2 border-b border-slate-200 flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar flex-nowrap bg-white">
        {[
          { id: 'd1-shield' as const, label: 'Dữ liệu SQL & Cache', icon: Database },
          { id: 'jobs-email-pdf' as const, label: 'Tác vụ nền, Email & PDF A4', icon: Mail },
          { id: 'realtime-ai' as const, label: 'Realtime & Tìm kiếm Thông minh', icon: Sparkles },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'border-blue-900 text-blue-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {notice && (
          <div className="px-3.5 py-2.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="px-3.5 py-2.5 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        {/* PHASE 1: D1 DIRECT SQL + EDGE CACHE + TURNSTILE */}
        {activeTab === 'd1-shield' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
              {[
                { label: 'D1 SQL Database', ok: Boolean(bindings?.d1), desc: 'Truy vấn & Index' },
                { label: 'KV Edge Cache', ok: Boolean(bindings?.kv), desc: 'Tag Invalidation' },
                { label: 'R2 Signed Vault', ok: Boolean(bindings?.r2 || bindings?.signedR2), desc: 'HMAC-SHA256 URL' },
                { label: 'Durable Objects', ok: Boolean(bindings?.durableObjects), desc: 'WS Hibernation' },
                { label: 'Workers AI', ok: Boolean(bindings?.workersAi), desc: 'Llama 3.1 Edge' },
              ].map((item) => (
                <div key={item.label} className="p-3 border border-slate-200 rounded-lg bg-slate-50/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{item.label}</span>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                        item.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {item.ok ? 'ACTIVE' : 'EDGE'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{item.desc}</p>
                </div>
              ))}
            </div>

            {isAdmin && (
              <div className="p-4 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3 bg-blue-50/40">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-blue-900 shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Cloudflare Edge Cache Tag &amp; Bảo mật Turnstile
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Turnstile Anti-Bot: {bindings?.turnstile ? 'Đang kích hoạt' : 'Sẵn sàng (gắn TURNSTILE_SITE_KEY & SECRET trên Cloudflare)'} · Cache Tag tự xóa mỗi khi lưu dữ liệu.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handlePurgeCache()}
                  disabled={purgingCache}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{purgingCache ? 'Đang xóa cache...' : 'Xóa Edge Cache toàn cầu'}</span>
                </button>
              </div>
            )}

            {/* Direct D1 SQL Paginated Explorer */}
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-900" />
                  <span className="text-xs font-bold text-slate-900">Truy vấn trực tiếp Cloudflare D1 SQL (Phân trang)</span>
                  {sqlResult && (
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                      [{sqlResult.source} · {sqlResult.queryMs}ms · {sqlResult.total} bản ghi]
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(['students', 'tuition', 'audit'] as const).map((ent) => (
                    <button
                      key={ent}
                      type="button"
                      onClick={() => {
                        setSqlEntity(ent);
                        setSqlPage(1);
                        void loadD1Page(ent, sqlSearch, 1);
                      }}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                        sqlEntity === ent
                          ? 'bg-blue-900 text-white'
                          : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {ent === 'students' ? 'Học viên' : ent === 'tuition' ? 'Học phí' : 'Audit Log'}
                    </button>
                  ))}
                  <div className="flex items-center border border-slate-300 rounded-md bg-white overflow-hidden">
                    <input
                      type="text"
                      value={sqlSearch}
                      onChange={(e) => setSqlSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          setSqlPage(1);
                          void loadD1Page(sqlEntity, sqlSearch, 1);
                        }
                      }}
                      placeholder="Lọc SQL..."
                      className="px-2.5 py-1 text-xs outline-none w-36"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSqlPage(1);
                        void loadD1Page(sqlEntity, sqlSearch, 1);
                      }}
                      className="px-2 py-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {sqlEntity === 'tuition' && sqlResult?.summary && (
                <div className="px-4 py-2.5 bg-emerald-50/60 border-b border-slate-200 flex flex-wrap gap-6 text-xs">
                  <span>
                    Tổng phải thu: <strong className="tabular-nums">{formatVnd(sqlResult.summary.totalExpected || 0)}</strong>
                  </span>
                  <span>
                    Đã thu: <strong className="text-emerald-800 tabular-nums">{formatVnd(sqlResult.summary.totalCollected || 0)}</strong>
                  </span>
                  <span>
                    Còn lại: <strong className="text-amber-800 tabular-nums">{formatVnd(sqlResult.summary.totalOutstanding || 0)}</strong>
                  </span>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    {sqlEntity === 'students' ? (
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">Mã HS</th>
                        <th className="text-left px-3 py-2 font-semibold">Họ và tên</th>
                        <th className="text-left px-3 py-2 font-semibold">Lớp</th>
                        <th className="text-left px-3 py-2 font-semibold">Trường</th>
                        <th className="text-left px-3 py-2 font-semibold">Phụ huynh</th>
                        <th className="text-left px-3 py-2 font-semibold">Trạng thái</th>
                      </tr>
                    ) : sqlEntity === 'tuition' ? (
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">Học viên</th>
                        <th className="text-left px-3 py-2 font-semibold">Kỳ</th>
                        <th className="text-right px-3 py-2 font-semibold">Tổng thu</th>
                        <th className="text-right px-3 py-2 font-semibold">Đã đóng</th>
                        <th className="text-left px-3 py-2 font-semibold">Trạng thái</th>
                      </tr>
                    ) : (
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">Thời gian</th>
                        <th className="text-left px-3 py-2 font-semibold">Người thực hiện</th>
                        <th className="text-left px-3 py-2 font-semibold">Hành động</th>
                        <th className="text-left px-3 py-2 font-semibold">Chi tiết</th>
                      </tr>
                    )}
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sqlLoading ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                          Đang thực thi truy vấn D1 SQL...
                        </td>
                      </tr>
                    ) : !sqlResult || sqlResult.items.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                          Chưa có dữ liệu phù hợp.
                        </td>
                      </tr>
                    ) : (
                      sqlResult.items.map((row, idx) => (
                        <tr key={String(row.id || idx)} className="hover:bg-slate-50">
                          {sqlEntity === 'students' ? (
                            <>
                              <td className="px-3 py-2 font-mono text-blue-900">{String(row.code || '')}</td>
                              <td className="px-3 py-2 font-semibold text-slate-900">{String(row.fullName || '')}</td>
                              <td className="px-3 py-2">{String(row.centerClass || '')}</td>
                              <td className="px-3 py-2 text-slate-600">{String(row.school || '—')}</td>
                              <td className="px-3 py-2 text-slate-600">{String(row.parentPhone || '—')}</td>
                              <td className="px-3 py-2">{String(row.status || 'ACTIVE')}</td>
                            </>
                          ) : sqlEntity === 'tuition' ? (
                            <>
                              <td className="px-3 py-2 font-semibold text-slate-900">
                                {String(row.studentName || '')} <span className="font-mono text-slate-500">({String(row.studentCode || '')})</span>
                              </td>
                              <td className="px-3 py-2">{String(row.monthLabel || '')}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{formatVnd(Number(row.totalAmount || 0))}</td>
                              <td className="px-3 py-2 text-right tabular-nums text-emerald-700 font-semibold">
                                {formatVnd(Number(row.paidAmount || 0))}
                              </td>
                              <td className="px-3 py-2">{String(row.status || '')}</td>
                            </>
                          ) : (
                            <>
                              <td className="px-3 py-2 font-mono text-slate-500">{String(row.createdAt || '').slice(0, 19).replace('T', ' ')}</td>
                              <td className="px-3 py-2 font-semibold">{String(row.actorName || '')}</td>
                              <td className="px-3 py-2 font-mono text-blue-900">{String(row.action || '')}</td>
                              <td className="px-3 py-2 text-slate-600">{String(row.detail || '')}</td>
                            </>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {sqlResult && sqlResult.totalPages > 1 && (
                <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                  <span className="text-slate-600 tabular-nums">
                    Trang {sqlResult.page} / {sqlResult.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={sqlResult.page <= 1}
                      onClick={() => {
                        const next = Math.max(1, sqlResult.page - 1);
                        setSqlPage(next);
                        void loadD1Page(sqlEntity, sqlSearch, next);
                      }}
                      className="px-2.5 py-1 border border-slate-300 bg-white rounded disabled:opacity-50 cursor-pointer"
                    >
                      Trước
                    </button>
                    <button
                      type="button"
                      disabled={sqlResult.page >= sqlResult.totalPages}
                      onClick={() => {
                        const next = Math.min(sqlResult.totalPages, sqlResult.page + 1);
                        setSqlPage(next);
                        void loadD1Page(sqlEntity, sqlSearch, next);
                      }}
                      className="px-2.5 py-1 border border-slate-300 bg-white rounded disabled:opacity-50 cursor-pointer"
                    >
                      Sau
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PHASE 2: BACKGROUND QUEUES + EMAIL WORKERS + OFFICIAL A4 PDF */}
        {activeTab === 'jobs-email-pdf' && (
          <div className="space-y-5">
            {isAdmin && (
              <div className="border border-slate-200 rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">
                      Hàng đợi Tác vụ nền (D1 Persistent Queue + Cloudflare Cron/Queues)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Tự động chạy định kỳ mỗi 10 phút hoặc kích hoạt xử lý ngay lập tức với cơ chế tự retry khi lỗi.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={jobsBusy}
                      onClick={() => void handleEnqueueJob('TUITION_REMINDER_BATCH')}
                      className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      + Quét nhắc học phí
                    </button>
                    <button
                      type="button"
                      disabled={jobsBusy}
                      onClick={() => void handleEnqueueJob('D1_RELATIONAL_SYNC')}
                      className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      + Đồng bộ SQL D1
                    </button>
                    <button
                      type="button"
                      disabled={jobsBusy}
                      onClick={() => void handleEnqueueJob('R2_SNAPSHOT_BACKUP')}
                      className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      + Sao lưu R2
                    </button>
                    <button
                      type="button"
                      disabled={jobsBusy}
                      onClick={() => void handleRunJobs()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Chạy hàng đợi ngay</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">Mã Job</th>
                        <th className="text-left px-3 py-2 font-semibold">Loại tác vụ</th>
                        <th className="text-left px-3 py-2 font-semibold">Trạng thái</th>
                        <th className="text-left px-3 py-2 font-semibold">Kết quả / Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {jobs.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                            Chưa có tác vụ nền nào trong hàng đợi.
                          </td>
                        </tr>
                      ) : (
                        jobs.slice(0, 8).map((j) => (
                          <tr key={j.id}>
                            <td className="px-3 py-2 font-mono text-slate-600">{j.id}</td>
                            <td className="px-3 py-2 font-semibold text-slate-900">{j.type}</td>
                            <td className="px-3 py-2">
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-bold rounded ${
                                  j.status === 'COMPLETED'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : j.status === 'FAILED'
                                      ? 'bg-red-100 text-red-800'
                                      : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {j.status} ({j.attempts}/{j.maxAttempts})
                              </span>
                            </td>
                            <td className="px-3 py-2 text-slate-600">{j.resultSummary || j.lastError || 'Đang chờ xử lý'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Official A4 PDF Document Studio */}
              <div className="border border-slate-200 rounded-lg p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-900" />
                  <h4 className="text-xs font-bold text-slate-900">Xuất Chứng từ &amp; Phiếu chuẩn A4 (Edge PDF)</h4>
                </div>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.code} · {st.fullName} ({st.centerClass})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={pdfBusy || !selectedStudentId}
                    onClick={() => void handleGeneratePdf('GRADE_REPORT')}
                    className="px-3 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    Phiếu báo điểm
                  </button>
                  <button
                    type="button"
                    disabled={pdfBusy || !selectedStudentId}
                    onClick={() => void handleGeneratePdf('TUITION_RECEIPT')}
                    className="px-3 py-2 text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
                  >
                    Biên lai VietQR
                  </button>
                  <button
                    type="button"
                    disabled={pdfBusy || !selectedStudentId}
                    onClick={() => void handleGeneratePdf('CERTIFICATE')}
                    className="px-3 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg cursor-pointer"
                  >
                    Giấy chứng nhận
                  </button>
                </div>
                {pdfPreviewHtml && (
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">Xem trước bản in chuẩn A4</span>
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([pdfPreviewHtml], { type: 'text/html;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `nhantri-chungtu-${selectedStudentId}.html`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="text-blue-900 font-semibold hover:underline cursor-pointer"
                      >
                        Tải bản in A4 (.html)
                      </button>
                    </div>
                    <iframe
                      title="A4 Preview"
                      srcDoc={pdfPreviewHtml}
                      className="w-full h-80 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                )}
              </div>

              {/* Transactional Vietnamese Email Composer */}
              <form onSubmit={handleSendEmail} className="border border-slate-200 rounded-lg p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-blue-900" />
                  <h4 className="text-xs font-bold text-slate-900">Gửi Email Học vụ (@daythemnhantri.com)</h4>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="email"
                    required
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    placeholder="Email phụ huynh (vd: phuhuynh@gmail.com)"
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <select
                    value={emailKind}
                    onChange={(e) => setEmailKind(e.target.value as typeof emailKind)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="SCORE_REPORT">Phiếu báo điểm GDPT 2018</option>
                    <option value="TUITION_RECEIPT">Biên lai học phí VietQR</option>
                    <option value="ATTENDANCE_ALERT">Báo cáo chuyên cần</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={emailNote}
                  onChange={(e) => setEmailNote(e.target.value)}
                  placeholder="Lời nhắn thêm của giáo viên / giáo vụ (tùy chọn)..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={emailBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{emailBusy ? 'Đang gửi email...' : 'Gửi & xem trước Email'}</span>
                </button>
                {emailPreviewHtml && (
                  <iframe
                    title="Email Preview"
                    srcDoc={emailPreviewHtml}
                    className="w-full h-64 border border-slate-200 rounded-lg bg-white"
                  />
                )}
              </form>
            </div>
          </div>
        )}

        {/* PHASE 3: DURABLE OBJECT REALTIME HUB + WORKERS AI */}
        {activeTab === 'realtime-ai' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Durable Object Realtime Broadcast */}
            <div className="border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 text-emerald-700" />
                  <h4 className="text-xs font-bold text-slate-900">Durable Objects WebSocket Realtime Hub</h4>
                </div>
                <span className="text-[11px] font-mono text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  {telemetry?.realtime?.activeConnections ?? 0} kết nối · {telemetry?.realtime?.activeInvoiceLocks ?? 0} khóa VietQR
                </span>
              </div>

              <form onSubmit={handleBroadcast} className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={broadcastChannel}
                    onChange={(e) => setBroadcastChannel(e.target.value as typeof broadcastChannel)}
                    className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="notifications">Thông báo chung</option>
                    <option value="attendance">Điểm danh</option>
                    <option value="tuition">Học phí</option>
                    <option value="community">Cộng đồng</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    placeholder="Tiêu đề thông báo đẩy tức thời..."
                    className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <input
                  type="text"
                  value={broadcastDetail}
                  onChange={(e) => setBroadcastDetail(e.target.value)}
                  placeholder="Nội dung chi tiết (gửi ngay tới mọi thiết bị đang mở)..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={broadcastBusy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>{broadcastBusy ? 'Đang phát...' : 'Phát thông báo Realtime'}</span>
                </button>
              </form>

              {telemetry?.realtime?.recentEvents && telemetry.realtime.recentEvents.length > 0 && (
                <div className="border-t border-slate-200 pt-3 space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-500">Sự kiện Realtime gần nhất</p>
                  {telemetry.realtime.recentEvents.slice(0, 5).map((ev) => (
                    <div key={ev.id} className="text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded">
                      <span className="font-semibold text-slate-900">{ev.title}</span>
                      {ev.detail && <p className="text-[11px] text-slate-600">{ev.detail}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Cloudflare Workers AI Semantic Search + GDPT 2018 Evaluation */}
            <div className="border border-slate-200 rounded-lg p-4 space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-blue-900" />
                  <h4 className="text-xs font-bold text-slate-900">
                    Tìm kiếm Thông minh Tiếng Việt (BM25 Không Dấu · &lt;5ms)
                  </h4>
                </div>
                <form onSubmit={handleSemanticSearch} className="flex gap-2">
                  <input
                    type="text"
                    value={aiQuery}
                    onChange={(e) => setAiQuery(e.target.value)}
                    placeholder="Hỏi nhanh: lịch học lớp 9, giáo viên Toán, học phí..."
                    className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={aiSearchBusy}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    {aiSearchBusy ? 'Đang tìm...' : 'Tìm ngay'}
                  </button>
                </form>
                {aiSearchResult && (
                  <div className="space-y-2">
                    {aiSearchResult.aiSummary && (
                      <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-slate-800 leading-relaxed">
                        <p className="text-[10px] font-bold text-blue-900 mb-1 font-mono-num">
                          Kết quả tóm tắt tự động ({aiSearchResult.engine} · {aiSearchResult.latencyMs}ms)
                        </p>
                        {aiSearchResult.aiSummary}
                      </div>
                    )}
                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                      {aiSearchResult.hits.map((hit) => (
                        <div key={hit.id} className="px-3 py-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">{hit.title}</span>
                            <span className="text-[10px] font-mono text-slate-500">{hit.category}</span>
                          </div>
                          <p className="text-[11px] text-slate-600 line-clamp-2">{hit.snippet}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900">
                    Gợi ý Nhận xét Học tập GDPT 2018 (Workers AI)
                  </h4>
                  <button
                    type="button"
                    disabled={aiEvalBusy || !selectedStudentId}
                    onClick={() => void handleGenerateAiEvaluation()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{aiEvalBusy ? 'Đang phân tích...' : 'Tạo nhận xét'}</span>
                  </button>
                </div>
                {aiEvalResult && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        <strong>{aiEvalResult.studentName}</strong> ({aiEvalResult.studentCode}) · TB:{' '}
                        {aiEvalResult.avgScore ?? '—'}/10 · Chuyên cần: {aiEvalResult.attendanceRate}%
                      </span>
                      <span className="font-mono">{aiEvalResult.engine}</span>
                    </div>
                    <p className="text-slate-800 leading-relaxed">{aiEvalResult.evaluation}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
