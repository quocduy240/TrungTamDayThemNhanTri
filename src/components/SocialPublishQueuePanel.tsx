import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import {
  formatVietnamScheduledLabel,
  SOCIAL_CHANNEL_META,
  type SocialPublishChannel,
  type SocialPublishQueueItem,
  type SocialQueueStatus,
} from '../lib/socialPostFormatter';

export interface SocialPublishQueuePanelProps {
  posts: SocialPublishQueueItem[];
  loading: boolean;
  busyPostId: string | null;
  onRefresh: () => void;
  onPublishNow: (postId: string) => Promise<void>;
  onMarkOrganicPublished: (postId: string) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onLoadIntoEditor: (post: SocialPublishQueueItem) => void;
}

const STATUS_BADGE: Record<SocialQueueStatus, { label: string; cls: string }> = {
  READY_TO_COPY: {
    label: 'Đến giờ Copy đăng',
    cls: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  SCHEDULED: {
    label: 'Đã hẹn lịch',
    cls: 'bg-blue-50 text-blue-900 border-blue-200',
  },
  PUBLISHED: {
    label: 'Đã xuất bản',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  FAILED: {
    label: 'Lỗi API — Cần thử lại',
    cls: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  DRAFT: {
    label: 'Bản nháp',
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export const SocialPublishQueuePanel: React.FC<SocialPublishQueuePanelProps> = ({
  posts,
  loading,
  busyPostId,
  onRefresh,
  onPublishNow,
  onMarkOrganicPublished,
  onDeletePost,
  onLoadIntoEditor,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | SocialQueueStatus>('ALL');
  const [channelFilter, setChannelFilter] = useState<'ALL' | SocialPublishChannel>('ALL');
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = posts.filter((p) => {
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    if (channelFilter !== 'ALL' && p.channel !== channelFilter) return false;
    return true;
  });

  function copyText(key: string, value: string) {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(''), 2000);
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-950">
            Hàng đợi xuất bản &amp; Lịch sử đăng MXH ({filtered.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Cron Edge tự động kiểm tra mỗi 10 phút: tự đăng API (Fanpage/Zalo OA) hoặc chuyển bài hữu cơ sang trạng thái Đến giờ Copy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | SocialQueueStatus)}
            aria-label="Lọc trạng thái hàng đợi"
            className="min-h-[40px] px-3 text-xs font-semibold border border-slate-300 rounded-xl bg-white"
          >
            <option value="ALL">Mọi trạng thái</option>
            <option value="READY_TO_COPY">Đến giờ Copy</option>
            <option value="SCHEDULED">Đã hẹn lịch</option>
            <option value="PUBLISHED">Đã xuất bản</option>
            <option value="FAILED">Lỗi API</option>
            <option value="DRAFT">Bản nháp</option>
          </select>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'ALL' | SocialPublishChannel)}
            aria-label="Lọc kênh đăng"
            className="min-h-[40px] px-3 text-xs font-semibold border border-slate-300 rounded-xl bg-white"
          >
            <option value="ALL">Mọi kênh</option>
            <option value="FB_FANPAGE">FB Fanpage</option>
            <option value="FB_PERSONAL">FB Cá nhân</option>
            <option value="ZALO_OA">Zalo OA</option>
            <option value="ZALO_PERSONAL">Zalo Cá nhân</option>
          </select>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl text-xs text-slate-500">
          Chưa có bài đăng nào khớp bộ lọc. Chọn 1 trong 60 bài viết SEO phía trên để tạo bài đăng đầu tiên.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const badge = STATUS_BADGE[item.status] || STATUS_BADGE.DRAFT;
            const chMeta = SOCIAL_CHANNEL_META[item.channel];
            const isBusy = busyPostId === item.id;
            return (
              <div
                key={item.id}
                className="border border-slate-200 rounded-xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:border-blue-300 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  {item.imageUrl && (
                    <img
                      src={item.imageUrl}
                      alt={item.headline || 'Ảnh bài đăng'}
                      loading="lazy"
                      className="w-20 h-20 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className={`px-2 py-0.5 rounded-full font-bold border ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-full font-bold bg-blue-950 text-white">
                        {chMeta.shortLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded-full font-semibold bg-slate-100 text-slate-700">
                        {item.publishMode === 'AUTO_API' ? 'Auto API' : 'Hữu cơ 1-chạm'}
                      </span>
                      <span className="text-slate-500 inline-flex items-center gap-1 font-mono-num">
                        <Clock className="w-3 h-3" />
                        {item.publishedAt
                          ? `Đăng lúc ${formatVietnamScheduledLabel(item.publishedAt)}`
                          : item.scheduledAt
                            ? `Hẹn ${formatVietnamScheduledLabel(item.scheduledAt)}`
                            : 'Chưa hẹn giờ'}
                      </span>
                    </div>

                    <p className="text-sm font-extrabold text-slate-950 line-clamp-1">
                      {item.headline || '(Chưa đặt tiêu đề)'}
                    </p>
                    <p className="text-xs text-slate-600 line-clamp-2 whitespace-pre-line">
                      {item.postBody}
                    </p>

                    {item.lastError && (
                      <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{item.lastError}</span>
                      </p>
                    )}

                    {item.externalPostUrl && (
                      <a
                        href={item.externalPostUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-blue-900 hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Mở bài đã đăng trên {chMeta.shortLabel}</span>
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText(`body_${item.id}`, item.postBody)}
                    className="min-h-[40px] px-3 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === `body_${item.id}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === `body_${item.id}` ? 'Đã chép' : 'Copy bài'}</span>
                  </button>

                  {item.firstComment && (
                    <button
                      type="button"
                      onClick={() => copyText(`cmt_${item.id}`, item.firstComment)}
                      className="min-h-[40px] px-3 rounded-xl text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-950 border border-blue-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === `cmt_${item.id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === `cmt_${item.id}` ? 'Đã chép' : 'Comment 1'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onLoadIntoEditor(item)}
                    className="min-h-[40px] px-3 rounded-xl text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 cursor-pointer"
                  >
                    Nạp sửa
                  </button>

                  {chMeta.supportsAutoApi && item.status !== 'PUBLISHED' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onPublishNow(item.id)}
                      className="min-h-[40px] px-3 rounded-xl text-xs font-bold bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>{item.status === 'FAILED' ? 'Thử đăng lại' : 'Đăng API ngay'}</span>
                    </button>
                  )}

                  {item.status !== 'PUBLISHED' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onMarkOrganicPublished(item.id)}
                      className="min-h-[40px] px-3 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Đã đăng hữu cơ</span>
                    </button>
                  )}

                  {confirmDeleteId === item.id ? (
                    <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-xl p-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          await onDeletePost(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                      >
                        Xác nhận xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[34px] px-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-white cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label="Xóa bài khỏi hàng đợi"
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
