import React from 'react';
import {
  CalendarClock,
  Check,
  CloudUpload,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  QrCode,
  Send,
  Upload,
} from 'lucide-react';
import type { MediaVaultItem } from '../lib/api';
import { ACTIVITY_PRESET_GALLERY } from '../lib/activityImageGallery';
import {
  SOCIAL_CHANNEL_META,
  type SocialImageRatio,
  type SocialPublishChannel,
} from '../lib/socialPostFormatter';
import {
  SOCIAL_CARD_DIMENSIONS,
  type RenderedSocialCardResult,
} from '../lib/socialCardRenderer';

export interface SocialCardPreviewColumnProps {
  channel: SocialPublishChannel;
  imageRatio: SocialImageRatio;
  showQr: boolean;
  bgImageUrl: string;
  vaultImages: MediaVaultItem[];
  renderedCard: RenderedSocialCardResult | null;
  renderingCard: boolean;
  postBody: string;
  firstComment: string;
  copiedField: 'BODY' | 'COMMENT' | null;
  savingAction: boolean;
  canAutoPublishNow: boolean;
  onChangeRatio: (r: SocialImageRatio) => void;
  onChangeShowQr: (v: boolean) => void;
  onSelectBgUrl: (url: string) => void;
  onLocalBgUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onCopyBody: () => void;
  onCopyFirstComment: () => void;
  onDownloadImage: (fmt: 'image/png' | 'image/webp') => void;
  onSaveQueuePost: (mode: 'DRAFT' | 'SCHEDULED' | 'PUBLISH_NOW') => void;
}

export const SocialCardPreviewColumn: React.FC<SocialCardPreviewColumnProps> = ({
  channel,
  imageRatio,
  showQr,
  bgImageUrl,
  vaultImages,
  renderedCard,
  renderingCard,
  firstComment,
  copiedField,
  savingAction,
  canAutoPublishNow,
  onChangeRatio,
  onChangeShowQr,
  onSelectBgUrl,
  onLocalBgUpload,
  onCopyBody,
  onCopyFirstComment,
  onDownloadImage,
  onSaveQueuePost,
}) => {
  const channelMeta = SOCIAL_CHANNEL_META[channel];

  return (
    <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-extrabold text-slate-950 flex items-center gap-1.5">
          <ImageIcon className="w-4 h-4 text-blue-900" />
          <span>Xem trước Ảnh Thương hiệu Nhân Trí</span>
        </h4>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={showQr}
            onChange={(e) => onChangeShowQr(e.target.checked)}
            className="rounded border-slate-300"
          />
          <QrCode className="w-3.5 h-3.5 text-blue-900" />
          <span>Mã QR UTM</span>
        </label>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {(['1:1', '4:5', '16:9'] as SocialImageRatio[]).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => onChangeRatio(r)}
            className={`min-h-[40px] px-2 rounded-xl text-xs font-bold border cursor-pointer ${
              imageRatio === r
                ? 'bg-blue-900 text-white border-blue-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
            }`}
          >
            {r} · {SOCIAL_CARD_DIMENSIONS[r].width}×{SOCIAL_CARD_DIMENSIONS[r].height}
          </button>
        ))}
      </div>

      <div className="relative bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 flex items-center justify-center min-h-[260px]">
        {renderedCard ? (
          <img
            src={renderedCard.dataUrl}
            alt="Xem trước ảnh bài đăng Nhân Trí"
            className="w-full h-auto max-h-[460px] object-contain"
          />
        ) : (
          <div className="p-8 text-xs text-slate-300">Đang dựng khung ảnh thương hiệu...</div>
        )}
        {renderingCard && (
          <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-slate-950/80 text-white text-[11px] font-semibold inline-flex items-center gap-1.5">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>Đang cập nhật</span>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-600">
            Chọn ảnh nền lớp học (hoặc tải từ máy)
          </span>
          <label className="min-h-[34px] px-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer">
            <Upload className="w-3 h-3" />
            <span>Chọn ảnh máy</span>
            <input type="file" accept="image/*" onChange={onLocalBgUpload} className="hidden" />
          </label>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {[
            ...vaultImages
              .slice(0, 8)
              .map((v) => ({ url: v.url, label: v.originalName || v.fileName })),
            ...ACTIVITY_PRESET_GALLERY.slice(0, 10).map((p) => ({ url: p.url, label: p.label })),
          ].map((img, i) => (
            <button
              key={`${img.url}_${i}`}
              type="button"
              onClick={() => onSelectBgUrl(img.url)}
              title={img.label}
              className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
                bgImageUrl === img.url ? 'border-blue-900 ring-2 ring-blue-300' : 'border-slate-200'
              }`}
            >
              <img src={img.url} alt={img.label} loading="lazy" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={onCopyBody}
          className="min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {copiedField === 'BODY' ? (
            <Check className="w-4 h-4 text-emerald-700" />
          ) : (
            <Copy className="w-4 h-4" />
          )}
          <span>{copiedField === 'BODY' ? 'Đã chép bài!' : 'Copy bài đăng'}</span>
        </button>

        <button
          type="button"
          disabled={!firstComment}
          onClick={onCopyFirstComment}
          className="min-h-[44px] px-3 rounded-xl bg-amber-50 hover:bg-amber-100 disabled:opacity-45 text-amber-950 border border-amber-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {copiedField === 'COMMENT' ? (
            <Check className="w-4 h-4 text-emerald-700" />
          ) : (
            <Copy className="w-4 h-4" />
          )}
          <span>{copiedField === 'COMMENT' ? 'Đã chép link!' : 'Copy Comment 1'}</span>
        </button>

        <button
          type="button"
          onClick={() => onDownloadImage('image/png')}
          className="min-h-[44px] px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Download className="w-4 h-4 text-blue-900" />
          <span>Tải ảnh PNG</span>
        </button>

        <button
          type="button"
          onClick={() => onDownloadImage('image/webp')}
          className="min-h-[44px] px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Download className="w-4 h-4 text-emerald-700" />
          <span>Tải ảnh WebP</span>
        </button>
      </div>

      <div className="space-y-2 pt-2 border-t border-slate-100">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={savingAction}
            onClick={() => onSaveQueuePost('DRAFT')}
            className="min-h-[44px] px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-950 border border-blue-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {savingAction ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
            <span>Lưu R2 &amp; Nháp</span>
          </button>

          <button
            type="button"
            disabled={savingAction}
            onClick={() => onSaveQueuePost('SCHEDULED')}
            className="min-h-[44px] px-3 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {savingAction ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CalendarClock className="w-4 h-4" />
            )}
            <span>Lưu R2 &amp; Lên lịch</span>
          </button>
        </div>

        {channelMeta.supportsAutoApi && (
          <button
            type="button"
            disabled={savingAction}
            onClick={() => onSaveQueuePost('PUBLISH_NOW')}
            className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {savingAction ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>
              {canAutoPublishNow
                ? `Lưu ảnh R2 & Đăng ngay lên ${channelMeta.shortLabel}`
                : `Lưu ảnh R2 & Thử đăng API (${channelMeta.shortLabel})`}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
