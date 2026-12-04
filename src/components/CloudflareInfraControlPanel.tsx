import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  fetchInfraStatus,
  purgeEdgeCache,
  triggerCloudflareHydrateAll,
  triggerD1Sync,
  triggerR2Offload,
  type InfraStatusResponse,
} from '../lib/api';

interface CloudflareInfraControlPanelProps {
  canManage: boolean;
  enableOptionalAiBoost: boolean;
  onToggleOptionalAiBoost?: (next: boolean) => Promise<void> | void;
  onRefreshWorkspace?: () => Promise<void>;
}

const DOMAIN_TAG_LABELS: Record<string, string> = {
  public: 'Trang công khai',
  bootstrap: 'Khởi tạo',
  timetable: 'Thời khóa biểu',
  courses: 'Khóa học',
  news: 'Tin tức',
  community: 'Cộng đồng',
  search: 'Tìm kiếm',
  scores: 'Bảng điểm',
  exams: 'Ngân hàng đề',
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const CloudflareInfraControlPanel: React.FC<CloudflareInfraControlPanelProps> = ({
  canManage,
  enableOptionalAiBoost,
  onToggleOptionalAiBoost,
  onRefreshWorkspace,
}) => {
  const [status, setStatus] = useState<InfraStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'hydrate' | 'sync' | 'purge' | 'offload' | 'toggle' | null>(null);
  const [purgingTag, setPurgingTag] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchInfraStatus();
      setStatus(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể tải trạng thái hạ tầng Cloudflare (D1 · KV · R2).',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleHydrateAll = async () => {
    setBusyAction('hydrate');
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const res = await triggerCloudflareHydrateAll();
      setActionMsg(
        `Đã nạp & đồng bộ toàn bộ dữ liệu chính thức lên Cloudflare D1 + KV + R2 (v${res.stateVersion} · tắt hoàn toàn Mockdata · chuyển ${res.r2OffloadedCount} ảnh sang R2 · ${res.elapsedMs}ms).`,
      );
      await onRefreshWorkspace?.();
      await loadStatus();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể nạp đồng bộ toàn bộ lên D1 + KV + R2.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncD1 = async () => {
    setBusyAction('sync');
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const res = await triggerD1Sync();
      setActionMsg(`Đã đồng bộ toàn bộ bảng chuẩn hóa Cloudflare D1 trong ${res.elapsedMs}ms.`);
      await loadStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đồng bộ D1 chưa thành công.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePurgeTags = async (tags?: string[]) => {
    setBusyAction('purge');
    setPurgingTag(tags && tags.length === 1 ? tags[0] : null);
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const res = await purgeEdgeCache(tags);
      setActionMsg(
        `Đã làm mới bộ nhớ đệm KV cho ${res.purgedTags.length} miền dữ liệu (${res.purgedTags.join(', ')}).`,
      );
      await loadStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Làm mới KV Cache chưa thành công.');
    } finally {
      setBusyAction(null);
      setPurgingTag(null);
    }
  };

  const handleOffloadR2 = async () => {
    setBusyAction('offload');
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const res = await triggerR2Offload();
      if (res.migratedCount > 0) {
        setActionMsg(
          `Đã chuyển ${res.migratedCount} ảnh minh chứng ra Cloudflare R2, giải phóng ~${res.savedKB} KB dung lượng D1.`,
        );
        await onRefreshWorkspace?.();
      } else {
        setActionMsg(
          res.reason ||
            'CSDL đã gọn sạch — không còn ảnh dạng mã hóa base64 nằm trong bản ghi D1.',
        );
      }
      await loadStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chuyển ảnh sang R2.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleAi = async (next: boolean) => {
    if (!onToggleOptionalAiBoost) return;
    setBusyAction('toggle');
    setErrorMsg(null);
    setActionMsg(null);
    try {
      await onToggleOptionalAiBoost(next);
      setActionMsg(
        next
          ? 'Đã bật chế độ Hỗ trợ AI Tùy chọn (chỉ gọi khi người dùng chủ động nhấn nút hỗ trợ chữ viết tay khó).'
          : 'Đã chuyển về chế độ 100% Thuần Logic (0đ chi phí API, < 10ms phản hồi).',
      );
      await loadStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật chế độ AI tùy chọn.');
    } finally {
      setBusyAction(null);
    }
  };

  const d1Rows = status?.d1Counts
    ? [
        { label: 'Học sinh', value: status.d1Counts.students },
        { label: 'Giáo viên', value: status.d1Counts.teachers },
        { label: 'Ca Thời khóa biểu', value: status.d1Counts.timetableSlots },
        { label: 'Bản ghi điểm', value: status.d1Counts.scoreRecords },
        { label: 'Điểm danh', value: status.d1Counts.attendanceRecords },
        { label: 'Học phí', value: status.d1Counts.tuitionPayments },
        { label: 'Tư vấn ghi danh', value: status.d1Counts.enrollmentLeads },
        { label: 'Bài giao lớp', value: status.d1Counts.classExamAssignments ?? 0 },
        { label: 'TKB trường HS', value: status.d1Counts.schoolSchedules ?? 0 },
        { label: 'Xác nhận đổi lịch', value: status.d1Counts.timetableChangeAcks ?? 0 },
        { label: 'Ảnh minh chứng R2', value: status.d1Counts.mediaAssets ?? 0 },
        { label: 'Nhật ký kiểm toán', value: status.d1Counts.auditLogs },
      ]
    : [];

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-blue-900 shrink-0" />
            <span>Hạ tầng Cloudflare (D1 · KV · R2) &amp; Kiến trúc Xử lý Thuần Logic</span>
          </h2>
          <p className="text-xs text-slate-500">
            Chế độ Chính thức (0 Mockdata · Full CRUD Frontend &amp; Backend) · Tách bảng D1 chuẩn hóa, Cache KV theo miền và lưu ảnh trực tiếp trên Cloudflare R2.
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadStatus()}
          className="min-h-[38px] px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {actionMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <span>{actionMsg}</span>
        </div>
      )}

      {loading && !status ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-blue-900" />
          <span>Đang kiểm tra thông số Cloudflare D1 · KV · R2...</span>
        </div>
      ) : status ? (
        <div className="space-y-5">
          {/* Row 1: 4 Single-Elevation Metric Columns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-blue-900" />
                  Cloudflare D1
                </span>
                <span className={status.d1Attached ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                  {status.d1Attached ? 'Đã gắn SQL' : 'Chế độ cục bộ'}
                </span>
              </div>
              <p className="text-xl font-bold font-mono-num text-slate-950">
                11 bảng + Audit
              </p>
              <p className="text-[11px] text-slate-500 font-mono-num">
                Phiên bản dữ liệu: v{status.stateVersion}
              </p>
            </div>

            <div className="p-4 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-blue-900" />
                  KV Cache Đa tầng
                </span>
                <span className={status.kvAttached ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                  {status.kvAttached ? 'Đang bật' : 'Bộ nhớ đệm RAM'}
                </span>
              </div>
              <p className="text-xl font-bold font-mono-num text-slate-950">
                {Object.keys(status.kvTagEpochs || {}).length} miền cache
              </p>
              <p className="text-[11px] text-slate-500">
                Xóa chọn lọc theo từng nhóm dữ liệu
              </p>
            </div>

            <div className="p-4 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-blue-900" />
                  Cloudflare R2
                </span>
                <span className={status.r2Attached ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                  {status.r2Attached ? 'Đã gắn R2' : 'Lưu cục bộ'}
                </span>
              </div>
              <p className="text-xl font-bold font-mono-num text-slate-950">
                {status.r2Stats.objectCount} tệp · {formatBytes(status.r2Stats.totalBytes)}
              </p>
              <p className="text-[11px] text-slate-500 font-mono-num">
                Ảnh base64 còn trong D1: {status.inlineBase64.count} (~{status.inlineBase64.estimatedKB} KB)
              </p>
            </div>

            <div className="p-4 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-900" />
                  Lõi Xử lý Hybrid
                </span>
                <span className="text-emerald-700 font-semibold">0đ API cốt lõi</span>
              </div>
              <p className="text-sm font-bold text-slate-950 pt-0.5">
                {enableOptionalAiBoost ? 'Thuần Logic + AI Tùy chọn' : '100% Thuần Logic & OCR'}
              </p>
              <p className="text-[11px] text-slate-500">
                {status.optionalAiConfigured
                  ? 'Máy chủ sẵn sàng AI bổ sung khi bật'
                  : 'Đang chạy độc lập không cần khóa AI'}
              </p>
            </div>
          </div>

          {/* Row 2: Optional AI Boost Toggle + Primary Infrastructure Actions */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <label className="flex items-start gap-3 cursor-pointer max-w-2xl">
              <input
                type="checkbox"
                disabled={!canManage || busyAction === 'toggle'}
                checked={enableOptionalAiBoost}
                onChange={(e) => void handleToggleAi(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-950 block">
                  Bật Hỗ trợ AI Tùy chọn (Opt-in) cho ảnh chữ viết tay khó đọc
                </strong>
                Mặc định tắt để đảm bảo chi phí 0đ và tốc độ &lt;10ms. Khi bật, màn hình Quét OCR sẽ hiển thị thêm nút phụ trợ tùy chọn cho giáo viên khi gặp chữ viết tay mờ.
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!canManage || busyAction !== null}
                onClick={() => void handleHydrateAll()}
                className="min-h-[40px] px-3.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {busyAction === 'hydrate' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>Nạp toàn bộ D1 + KV + R2</span>
              </button>

              <button
                type="button"
                disabled={!canManage || busyAction !== null}
                onClick={() => void handleSyncD1()}
                className="min-h-[40px] px-3.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {busyAction === 'sync' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Database className="w-3.5 h-3.5" />
                )}
                <span>Đồng bộ bảng D1</span>
              </button>

              <button
                type="button"
                disabled={!canManage || busyAction !== null}
                onClick={() => void handleOffloadR2()}
                className="min-h-[40px] px-3.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {busyAction === 'offload' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <HardDrive className="w-3.5 h-3.5" />
                )}
                <span>
                  Chuyển ảnh base64 sang R2 ({status.inlineBase64.count})
                </span>
              </button>

              <button
                type="button"
                disabled={!canManage || busyAction !== null}
                onClick={() => void handlePurgeTags()}
                className="min-h-[40px] px-3.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {busyAction === 'purge' && !purgingTag ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Làm mới toàn bộ KV</span>
              </button>
            </div>
          </div>

          {/* Row 3: D1 Normalized Table Counts + Selective KV Domain Tag Purge */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900">
                  Các bảng quan hệ chuẩn hóa trên Cloudflare D1
                </h3>
                <span className="text-[11px] text-slate-500 font-mono-num">
                  {d1Rows.length > 0 ? `${d1Rows.length} bảng SQL` : 'Chưa đồng bộ'}
                </span>
              </div>
              {d1Rows.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">
                  Nhấn &quot;Đồng bộ 11 bảng D1&quot; để khởi tạo và đồng bộ chỉ mục truy vấn nhanh.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 divide-y divide-slate-100">
                  {d1Rows.map((row) => (
                    <div
                      key={row.label}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs border-r border-slate-100 last:border-r-0"
                    >
                      <span className="text-slate-600 truncate">{row.label}</span>
                      <span className="font-bold font-mono-num text-slate-950 shrink-0">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900">
                  Xóa Cache KV chọn lọc theo miền
                </h3>
                <span className="text-[11px] text-slate-500">Bấm từng miền để làm mới</span>
              </div>
              <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {Object.entries(status.kvTagEpochs || {}).map(([tag, epoch]) => (
                  <button
                    key={tag}
                    type="button"
                    disabled={!canManage || busyAction !== null}
                    onClick={() => void handlePurgeTags([tag])}
                    className="min-h-[40px] px-2.5 py-1.5 text-left border border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <p className="text-[11px] font-semibold text-slate-900 truncate">
                      {DOMAIN_TAG_LABELS[tag] || tag}
                    </p>
                    <p className="text-[10px] font-mono-num text-slate-500">
                      {purgingTag === tag ? 'Đang xóa...' : `epoch #${epoch}`}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
};
