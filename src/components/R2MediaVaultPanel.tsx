import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  HardDrive,
  Image as ImageIcon,
  Lock,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  createSignedMediaLink,
  deleteMediaVaultFile,
  listMediaVault,
  uploadMediaImage,
  type MediaVaultItem,
} from '../lib/api';

interface R2MediaVaultPanelProps {
  canDelete: boolean;
  onSelectUrl?: (url: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const R2MediaVaultPanel: React.FC<R2MediaVaultPanelProps> = ({ canDelete, onSelectUrl }) => {
  const [items, setItems] = useState<MediaVaultItem[]>([]);
  const [storageMode, setStorageMode] = useState<'R2' | 'LOCAL' | 'NONE'>('R2');
  const [totalBytes, setTotalBytes] = useState(0);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadVault = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listMediaVault(120);
      setItems(res.items || []);
      setStorageMode(res.storage);
      setTotalBytes(res.totalBytes || 0);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể tải danh sách tệp media.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVault();
  }, [loadVault]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const isPdf = file.type === 'application/pdf';
    const maxMb = isPdf ? 8 : 5;
    if (file.size > maxMb * 1024 * 1024) {
      setFeedback({
        type: 'err',
        text: `Tệp "${file.name}" vượt quá giới hạn ${maxMb} MB.`,
      });
      return;
    }

    setUploading(true);
    setFeedback(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Không thể đọc tệp từ máy của bạn.'));
        reader.readAsDataURL(file);
      });
      const res = await uploadMediaImage(dataUrl, file.type, file.name);
      setFeedback({
        type: 'ok',
        text: `Đã tải "${file.name}" (${formatBytes(res.sizeBytes)}) lên kho ${res.storage === 'R2' ? 'Cloudflare R2' : 'lưu trữ nội bộ'}.`,
      });
      await loadVault();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể tải tệp lên kho R2.',
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleCopyUrl(url: string) {
    try {
      const fullUrl = url.startsWith('http') ? url : `${window.location.origin}${url}`;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl((prev) => (prev === url ? null : prev)), 2000);
    } catch {
      setFeedback({ type: 'err', text: 'Không thể sao chép tự động — hãy chọn trực tiếp đường dẫn.' });
    }
  }

  async function handleCopySignedUrl(item: MediaVaultItem) {
    try {
      const res = await createSignedMediaLink({
        year: item.year,
        month: item.month,
        fileName: item.fileName,
        ttlSeconds: 900,
      });
      const fullUrl = `${window.location.origin}${res.signedUrl}`;
      await navigator.clipboard.writeText(fullUrl);
      setFeedback({
        type: 'ok',
        text: `Đã sao chép liên kết R2 bảo mật có chữ ký HMAC (hết hạn sau 15 phút).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể tạo liên kết R2 bảo mật.',
      });
    }
  }

  async function handleDelete(item: MediaVaultItem) {
    setDeletingKey(item.key);
    setFeedback(null);
    try {
      await deleteMediaVaultFile(item.year, item.month, item.fileName);
      setConfirmDeleteKey(null);
      setItems((prev) => prev.filter((x) => x.key !== item.key));
      setTotalBytes((prev) => Math.max(0, prev - item.sizeBytes));
      setFeedback({ type: 'ok', text: `Đã xóa tệp ${item.originalName || item.fileName} khỏi kho lưu trữ.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể xóa tệp media.',
      });
    } finally {
      setDeletingKey(null);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h2 className="text-sm font-bold text-slate-950 flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-blue-900" />
            <span>Kho Media &amp; Tài liệu Cloudflare R2</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Lưu trữ ảnh lớp học, ảnh bài kiểm tra, banner và phiếu PDF trực tiếp trên Cloudflare R2 (hỗ trợ JPEG, PNG, WebP ≤ 5 MB · PDF ≤ 8 MB).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadVault()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Tải lại</span>
          </button>
          <label className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Đang tải lên R2...' : 'Tải ảnh / PDF lên R2'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              disabled={uploading}
              onChange={(e) => void handleFileSelect(e)}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Summary metrics strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-num">
          <span>
            Kho lưu trữ:{' '}
            <strong className="text-slate-900">
              {storageMode === 'R2' ? 'Cloudflare R2 (nhantri-media)' : 'Local Dev Storage'}
            </strong>
          </span>
          <span>
            Tổng tệp: <strong className="text-slate-900">{items.length}</strong>
          </span>
          <span>
            Dung lượng: <strong className="text-slate-900">{formatBytes(totalBytes)}</strong>
          </span>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg text-xs border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500">Đang tải danh sách tệp media...</div>
      ) : items.length === 0 ? (
        <div className="py-10 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50/70 space-y-1.5">
          <ImageIcon className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-xs font-semibold text-slate-700">Chưa có tệp nào được tải lên kho R2</p>
          <p className="text-[11px] text-slate-500">
            Nhấn &ldquo;Tải ảnh / PDF lên R2&rdquo; để lưu ảnh hoạt động trung tâm, ảnh bài thi hoặc phiếu bài tập PDF.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {items.map((item) => {
            const isPdf = item.mimeType === 'application/pdf';
            const isConfirming = confirmDeleteKey === item.key;
            return (
              <div
                key={item.key}
                className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50/50 flex flex-col"
              >
                <div className="aspect-[16/10] bg-slate-100 relative overflow-hidden flex items-center justify-center">
                  {isPdf ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex flex-col items-center justify-center gap-1 text-blue-900 hover:text-blue-700 p-2 text-center"
                    >
                      <FileText className="w-7 h-7" />
                      <span className="text-[11px] font-bold">Tài liệu PDF</span>
                    </a>
                  ) : (
                    <img
                      src={item.url}
                      alt={item.originalName || item.fileName}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="p-2.5 flex-1 flex flex-col justify-between gap-2 text-[11px]">
                  <div className="min-w-0">
                    <p
                      className="font-semibold text-slate-900 truncate"
                      title={item.originalName || item.fileName}
                    >
                      {item.originalName || item.fileName}
                    </p>
                    <p className="text-slate-500 font-mono-num mt-0.5">
                      {formatBytes(item.sizeBytes)} · {item.year}/{item.month}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-slate-200/80">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleCopyUrl(item.url)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
                      >
                        {copiedUrl === item.url ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-700" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Link</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopySignedUrl(item)}
                        title="Tạo liên kết R2 bảo mật có thời hạn 15 phút"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 hover:bg-emerald-100 font-semibold cursor-pointer"
                      >
                        <Lock className="w-3 h-3" />
                        <span>Ký 15p</span>
                      </button>
                      {onSelectUrl && !isPdf && (
                        <button
                          type="button"
                          onClick={() => onSelectUrl(item.url)}
                          className="px-2 py-1 rounded bg-blue-50 text-blue-900 hover:bg-blue-100 font-semibold cursor-pointer"
                        >
                          Dùng
                        </button>
                      )}
                    </div>
                    {canDelete && (
                      isConfirming ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingKey === item.key}
                            onClick={() => void handleDelete(item)}
                            className="px-1.5 py-1 rounded bg-red-700 text-white font-bold cursor-pointer disabled:opacity-50"
                          >
                            Xóa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-1.5 py-1 rounded bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(item.key)}
                          aria-label="Xóa tệp media"
                          className="p-1 rounded text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
