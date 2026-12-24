import React from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  CloudUpload,
  Layers,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { ArticleMediaSlot, ArticlePhotoType } from '../lib/articleMediaRegistry';
import {
  PHASE5_TARGET_MAX_BYTES,
  PHASE5_WARNING_BYTES,
  type ProcessedBrandImageResult,
} from '../lib/brandWatermarkCanvas';

export const PHOTO_TYPE_LABEL: Record<ArticlePhotoType, string> = {
  REAL_PHOTO: 'Ảnh thật',
  INFOGRAPHIC: 'Infographic',
  STEM_SHOWCASE: 'STEM Lab',
};

export interface BatchUploadItem {
  slot: ArticleMediaSlot;
  fileName: string;
  result: ProcessedBrandImageResult;
  status: 'READY' | 'UPLOADING' | 'DONE' | 'ERROR';
  errorMsg?: string;
}

interface BatchUploadQueuePanelProps {
  batchQueue: BatchUploadItem[];
  uploadingBatch: boolean;
  onClearQueue: () => void;
  onUploadBatch: () => void;
}

export const BatchUploadQueuePanel: React.FC<BatchUploadQueuePanelProps> = ({
  batchQueue,
  uploadingBatch,
  onClearQueue,
  onUploadBatch,
}) => {
  if (batchQueue.length === 0) return null;
  const hasUploadable = batchQueue.some((i) => i.status === 'READY' || i.status === 'ERROR');

  return (
    <div className="rounded-2xl border-2 border-blue-900/20 bg-slate-50 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F2942]">
          Hàng đợi Upload Hàng loạt ({batchQueue.length} ảnh đã nén WebP 1200×675)
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={uploadingBatch}
            onClick={onClearQueue}
            className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Xóa hàng đợi
          </button>
          <button
            type="button"
            disabled={uploadingBatch || !hasUploadable}
            onClick={onUploadBatch}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] hover:bg-blue-900 px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
          >
            {uploadingBatch ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CloudUpload className="h-3.5 w-3.5" />
            )}
            <span>{uploadingBatch ? 'Đang đẩy lên R2...' : 'Đẩy tất cả lên R2'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
        {batchQueue.map((item) => {
          const kb = Math.round(item.result.sizeBytes / 1024);
          const overWarn = item.result.sizeBytes > PHASE5_WARNING_BYTES;
          return (
            <div
              key={item.slot.articleCode}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2"
            >
              <img
                src={item.result.dataUrl}
                alt={item.slot.articleCode}
                className="w-20 aspect-video rounded-md object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[10px] font-bold">
                  <span className="font-mono text-[#0F2942]">{item.slot.articleCode}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 tabular-nums ${
                      overWarn
                        ? 'bg-rose-100 text-rose-800'
                        : kb <= 85
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {kb} KB (q={Math.round(item.result.finalQuality * 100)}%)
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-slate-800 truncate">{item.fileName}</p>
                <p className="text-[10px] font-bold mt-0.5 text-slate-500">
                  {item.status === 'DONE'
                    ? 'Đã lưu R2 thành công'
                    : item.status === 'UPLOADING'
                      ? 'Đang tải...'
                      : item.status === 'ERROR'
                        ? item.errorMsg || 'Lỗi tải lên'
                        : 'Sẵn sàng đẩy R2'}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface SingleSlotPreviewPanelProps {
  activeSlot: ArticleMediaSlot | null;
  processingFile: boolean;
  processedPreview: ProcessedBrandImageResult | null;
  uploadingR2: boolean;
  onRepick: (slot: ArticleMediaSlot) => void;
  onCancel: () => void;
  onConfirmUpload: () => void;
}

export const SingleSlotPreviewPanel: React.FC<SingleSlotPreviewPanelProps> = ({
  activeSlot,
  processingFile,
  processedPreview,
  uploadingR2,
  onRepick,
  onCancel,
  onConfirmUpload,
}) => {
  if (!activeSlot || (!processingFile && !processedPreview)) return null;

  return (
    <div className="rounded-2xl border-2 border-[#0F2942] bg-slate-50 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F2942]">
            Xem trước Slot {activeSlot.articleCode} · Đích R2: {activeSlot.r2Key}
          </p>
          <p className="text-xs text-slate-600 mt-0.5">{activeSlot.title}</p>
        </div>
        {processedPreview && (
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums ${
              processedPreview.overBudgetWarning
                ? 'bg-rose-100 text-rose-900'
                : processedPreview.sizeBytes <= PHASE5_TARGET_MAX_BYTES
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'bg-amber-100 text-amber-900'
            }`}
          >
            {processedPreview.overBudgetWarning && <AlertTriangle className="h-3.5 w-3.5" />}
            {processedPreview.width}×{processedPreview.height}px ·{' '}
            {Math.round(processedPreview.sizeBytes / 1024)} KB · q=
            {Math.round(processedPreview.finalQuality * 100)}%
          </span>
        )}
      </div>

      {processingFile ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs font-bold text-[#0F2942]">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>Đang crop 1200×675, đóng watermark Nhân Trí và nén WebP ≤ 85 KB...</span>
        </div>
      ) : (
        processedPreview && (
          <>
            <div className="overflow-hidden rounded-xl border border-slate-300 bg-slate-900 max-w-2xl mx-auto">
              <img
                src={processedPreview.dataUrl}
                alt={`Xem trước ${activeSlot.articleCode}`}
                className="w-full aspect-video object-cover"
              />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => onRepick(activeSlot)}
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Chọn ảnh khác
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={uploadingR2}
                onClick={onConfirmUpload}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F2942] hover:bg-blue-900 px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
              >
                {uploadingR2 ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="h-3.5 w-3.5" />
                )}
                <span>
                  {uploadingR2 ? 'Đang đẩy lên R2...' : `Lưu Slot ${activeSlot.articleCode} lên R2`}
                </span>
              </button>
            </div>
          </>
        )
      )}
    </div>
  );
};

export const BrandGallerySlotCard: React.FC<{
  slot: ArticleMediaSlot;
  sizeBytes?: number;
  cacheBust: number;
  onPickSlot: (slot: ArticleMediaSlot) => void;
}> = ({ slot, sizeBytes, cacheBust, onPickSlot }) => {
  const hasReal = sizeBytes !== undefined;
  const sizeKb = hasReal ? Math.round((sizeBytes || 0) / 1024) : 0;
  const isOverWarn = hasReal && (sizeBytes || 0) > PHASE5_WARNING_BYTES;
  const previewSrc = hasReal ? `${slot.publicUrl}?v=${cacheBust}` : slot.svgFallbackUrl;

  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="relative w-full sm:w-32 aspect-video rounded-lg overflow-hidden bg-[#0F2942] shrink-0 border border-slate-200">
        <img
          src={previewSrc}
          alt={slot.altText}
          loading="lazy"
          className="w-full h-full object-cover"
          onError={(e) => {
            if (e.currentTarget.src !== slot.svgFallbackUrl) {
              e.currentTarget.src = slot.svgFallbackUrl;
            }
          }}
        />
        <span className="absolute left-1.5 top-1.5 rounded bg-[#0F2942]/92 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300 font-mono">
          {slot.articleCode}
        </span>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
          <span
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 ${
              hasReal
                ? isOverWarn
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-emerald-100 text-emerald-900'
                : 'bg-sky-100 text-sky-900'
            }`}
          >
            {hasReal ? (
              <>
                <CheckCircle2 className="h-3 w-3" />
                <span>R2 thật · {sizeKb} KB</span>
              </>
            ) : (
              <>
                <Layers className="h-3 w-3" />
                <span>Bìa SVG Độc bản</span>
              </>
            )}
          </span>
          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-slate-700">
            {PHOTO_TYPE_LABEL[slot.photoType]}
          </span>
        </div>
        <p className="text-xs font-extrabold text-slate-900 line-clamp-1">{slot.title}</p>
        <p className="text-[11px] text-slate-600 line-clamp-2 flex items-start gap-1">
          <Camera className="h-3 w-3 shrink-0 mt-0.5 text-slate-400" />
          <span>{slot.shotPrompt}</span>
        </p>
      </div>

      <button
        type="button"
        onClick={() => onPickSlot(slot)}
        className="shrink-0 min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-[#0F2942]/25 bg-white hover:bg-blue-50 px-3 py-1.5 text-[11px] font-bold text-[#0F2942] cursor-pointer"
      >
        <Sparkles className="h-3 w-3" />
        <span>{hasReal ? 'Thay ảnh' : 'Tải ảnh'}</span>
      </button>
    </div>
  );
};
