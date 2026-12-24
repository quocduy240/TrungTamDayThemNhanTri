import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudUpload,
  FolderUp,
  Image as ImageIcon,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { EditorialArticle } from '../types';
import {
  fetchBrandGalleryInventory,
  uploadBrandGalleryImage,
  type BrandGalleryInventoryItem,
} from '../lib/api';
import {
  ARTICLE_MEDIA_SLOTS_60,
  PILLAR_PALETTES,
  type ArticleMediaSlot,
  type ArticlePhotoType,
  type ArticlePillarCode,
} from '../lib/articleMediaRegistry';
import {
  PHASE5_DEFAULT_WIDTH,
  PHASE5_TARGET_MAX_BYTES,
  processAndWatermarkBrandImage,
  type ProcessedBrandImageResult,
} from '../lib/brandWatermarkCanvas';

import {
  BatchUploadQueuePanel,
  BrandGallerySlotCard,
  PHOTO_TYPE_LABEL,
  SingleSlotPreviewPanel,
  type BatchUploadItem,
} from './BrandGalleryBatchPanels';

interface BrandGalleryR2UploaderProps {
  articles: EditorialArticle[];
  onUploaded?: () => Promise<void>;
  onNotice?: (type: 'ok' | 'err', msg: string) => void;
  focusArticleCode?: string | null;
}

const PILLAR_CODES: readonly ArticlePillarCode[] = ['A', 'B', 'C', 'D', 'E', 'F'];

export const BrandGalleryR2Uploader: React.FC<BrandGalleryR2UploaderProps> = ({
  articles,
  onUploaded,
  onNotice,
  focusArticleCode,
}) => {
  const [inventory, setInventory] = useState<BrandGalleryInventoryItem[]>([]);
  const [storageMode, setStorageMode] = useState<'R2' | 'LOCAL' | 'NONE'>('R2');
  const [loadingInv, setLoadingInv] = useState(false);

  // Watermark defaults aligned with Phase 5 standard
  const [includeCenterWatermark, setIncludeCenterWatermark] = useState(true);
  const [includeSafeBottomBar, setIncludeSafeBottomBar] = useState(true);

  // Single-slot staging
  const [activeSlot, setActiveSlot] = useState<ArticleMediaSlot | null>(null);
  const [processedPreview, setProcessedPreview] = useState<ProcessedBrandImageResult | null>(null);
  const [processingFile, setProcessingFile] = useState(false);
  const [uploadingR2, setUploadingR2] = useState(false);

  // Batch multi-file queue
  const [batchQueue, setBatchQueue] = useState<BatchUploadItem[]>([]);
  const [processingBatch, setProcessingBatch] = useState(false);
  const [uploadingBatch, setUploadingBatch] = useState(false);

  // Filters
  const [cacheBust, setCacheBust] = useState<number>(() => Date.now());
  const [searchQuery, setSearchQuery] = useState(focusArticleCode || '');
  const [pillarFilter, setPillarFilter] = useState<'ALL' | ArticlePillarCode>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'MISSING' | 'UPLOADED'>('ALL');
  const [photoTypeFilter, setPhotoTypeFilter] = useState<'ALL' | ArticlePhotoType>('ALL');
  const [isDraggingBatch, setIsDraggingBatch] = useState(false);

  const singleFileInputRef = useRef<HTMLInputElement | null>(null);
  const batchFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (focusArticleCode) {
      setSearchQuery(focusArticleCode);
      setStatusFilter('ALL');
    }
  }, [focusArticleCode]);

  const loadInventory = async () => {
    setLoadingInv(true);
    try {
      const res = await fetchBrandGalleryInventory();
      setInventory(res.items || []);
      setStorageMode(res.storage);
    } catch (err) {
      onNotice?.('err', err instanceof Error ? err.message : 'Không tải được trạng thái kho ảnh R2.');
    } finally {
      setLoadingInv(false);
    }
  };

  useEffect(() => {
    void loadInventory();
  }, []);

  const inventoryMap = useMemo(() => {
    const map = new Map<string, BrandGalleryInventoryItem>();
    for (const item of inventory) {
      map.set(item.key, item);
    }
    return map;
  }, [inventory]);

  const articlesById = useMemo(() => {
    const map = new Map<string, EditorialArticle>();
    for (const a of articles) map.set(a.id, a);
    return map;
  }, [articles]);

  const realPhotoCount = useMemo(
    () => ARTICLE_MEDIA_SLOTS_60.filter((slot) => inventoryMap.has(slot.r2Key)).length,
    [inventoryMap],
  );

  const totalR2Bytes = useMemo(
    () =>
      ARTICLE_MEDIA_SLOTS_60.reduce(
        (sum, slot) => sum + (inventoryMap.get(slot.r2Key)?.sizeBytes || 0),
        0,
      ),
    [inventoryMap],
  );

  const pillarStats = useMemo(() => {
    const stats: Record<ArticlePillarCode, { total: number; uploaded: number }> = {
      A: { total: 10, uploaded: 0 },
      B: { total: 10, uploaded: 0 },
      C: { total: 10, uploaded: 0 },
      D: { total: 10, uploaded: 0 },
      E: { total: 10, uploaded: 0 },
      F: { total: 10, uploaded: 0 },
    };
    for (const slot of ARTICLE_MEDIA_SLOTS_60) {
      if (inventoryMap.has(slot.r2Key)) {
        stats[slot.pillarCode].uploaded += 1;
      }
    }
    return stats;
  }, [inventoryMap]);

  const filteredSlots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ARTICLE_MEDIA_SLOTS_60.filter((slot) => {
      if (pillarFilter !== 'ALL' && slot.pillarCode !== pillarFilter) return false;
      const hasReal = inventoryMap.has(slot.r2Key);
      if (statusFilter === 'MISSING' && hasReal) return false;
      if (statusFilter === 'UPLOADED' && !hasReal) return false;
      if (photoTypeFilter !== 'ALL' && slot.photoType !== photoTypeFilter) return false;
      if (!q) return true;
      return (
        slot.articleCode.toLowerCase().includes(q) ||
        slot.title.toLowerCase().includes(q) ||
        slot.slug.toLowerCase().includes(q) ||
        slot.shotPrompt.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, pillarFilter, statusFilter, photoTypeFilter, inventoryMap]);

  const triggerSinglePicker = (slot: ArticleMediaSlot) => {
    setActiveSlot(slot);
    setProcessedPreview(null);
    window.setTimeout(() => {
      singleFileInputRef.current?.click();
    }, 25);
  };

  const handleSingleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeSlot) return;
    setProcessingFile(true);
    try {
      const result = await processAndWatermarkBrandImage(file, {
        maxWidth: PHASE5_DEFAULT_WIDTH,
        quality: 0.82,
        targetMaxBytes: PHASE5_TARGET_MAX_BYTES,
        includeCenterWatermark,
        includeSafeBottomBar,
        badgeCode: activeSlot.articleCode,
      });
      setProcessedPreview(result);
    } catch (err) {
      onNotice?.('err', err instanceof Error ? err.message : 'Không xử lý được ảnh.');
    } finally {
      setProcessingFile(false);
    }
  };

  const handleConfirmSingleUpload = async () => {
    if (!activeSlot || !processedPreview) return;
    setUploadingR2(true);
    try {
      const linkedArticle = articlesById.get(activeSlot.articleId);
      const res = await uploadBrandGalleryImage({
        r2Key: activeSlot.r2Key,
        imageBase64: processedPreview.dataUrl,
        mimeType: processedPreview.mimeType,
        articleId: linkedArticle?.id || activeSlot.articleId,
      });
      setCacheBust(Date.now());
      setProcessedPreview(null);
      setActiveSlot(null);
      await loadInventory();
      await onUploaded?.();
      onNotice?.(
        'ok',
        `Đã đóng dấu ${activeSlot.articleCode} (${Math.round(res.sizeBytes / 1024)} KB WebP) và đẩy lên R2 thành công.`,
      );
    } catch (err) {
      onNotice?.('err', err instanceof Error ? err.message : 'Không thể tải ảnh lên Cloudflare R2.');
    } finally {
      setUploadingR2(false);
    }
  };

  const enqueueBatchFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      onNotice?.('err', 'Vui lòng chọn ít nhất 1 tệp ảnh JPG, PNG hoặc WebP.');
      return;
    }
    setProcessingBatch(true);
    try {
      const usedCodes = new Set<string>(batchQueue.map((item) => item.slot.articleCode));
      const fallbackPool = filteredSlots.filter(
        (s) => !inventoryMap.has(s.r2Key) && !usedCodes.has(s.articleCode),
      );
      let poolCursor = 0;

      const built: BatchUploadItem[] = [];
      for (const file of files.slice(0, 20)) {
        const codeMatch = file.name.toUpperCase().match(/\b([A-F])[-_ ]?(0[1-9]|10)\b/);
        let matchedSlot: ArticleMediaSlot | undefined;
        if (codeMatch) {
          const code = `${codeMatch[1]}-${codeMatch[2]}`;
          matchedSlot = ARTICLE_MEDIA_SLOTS_60.find((s) => s.articleCode === code);
        }
        if (!matchedSlot && poolCursor < fallbackPool.length) {
          matchedSlot = fallbackPool[poolCursor++];
        }
        if (!matchedSlot) continue;
        usedCodes.add(matchedSlot.articleCode);

        const result = await processAndWatermarkBrandImage(file, {
          maxWidth: PHASE5_DEFAULT_WIDTH,
          quality: 0.82,
          targetMaxBytes: PHASE5_TARGET_MAX_BYTES,
          includeCenterWatermark,
          includeSafeBottomBar,
          badgeCode: matchedSlot.articleCode,
        });
        built.push({
          slot: matchedSlot,
          fileName: file.name,
          result,
          status: 'READY',
        });
      }

      if (built.length === 0) {
        onNotice?.('err', 'Không tìm thấy slot trống phù hợp để ghép tệp (hãy đặt tên tệp theo mã A-01..F-10).');
      } else {
        setBatchQueue((prev) => [...built, ...prev].slice(0, 30));
        onNotice?.(
          'ok',
          `Đã tự động crop 1200×675 & nén WebP ${built.length} ảnh sẵn sàng đẩy hàng loạt lên R2.`,
        );
      }
    } catch (err) {
      onNotice?.('err', err instanceof Error ? err.message : 'Lỗi khi nén hàng loạt ảnh.');
    } finally {
      setProcessingBatch(false);
    }
  };

  const handleUploadBatchToR2 = async () => {
    const pending = batchQueue.filter((item) => item.status === 'READY' || item.status === 'ERROR');
    if (pending.length === 0) return;
    setUploadingBatch(true);
    let okCount = 0;
    for (const item of pending) {
      setBatchQueue((prev) =>
        prev.map((q) =>
          q.slot.articleCode === item.slot.articleCode ? { ...q, status: 'UPLOADING', errorMsg: undefined } : q,
        ),
      );
      try {
        await uploadBrandGalleryImage({
          r2Key: item.slot.r2Key,
          imageBase64: item.result.dataUrl,
          mimeType: item.result.mimeType,
          articleId: item.slot.articleId,
        });
        okCount += 1;
        setBatchQueue((prev) =>
          prev.map((q) =>
            q.slot.articleCode === item.slot.articleCode ? { ...q, status: 'DONE' } : q,
          ),
        );
      } catch (err) {
        setBatchQueue((prev) =>
          prev.map((q) =>
            q.slot.articleCode === item.slot.articleCode
              ? { ...q, status: 'ERROR', errorMsg: err instanceof Error ? err.message : 'Lỗi tải lên' }
              : q,
          ),
        );
      }
    }
    setUploadingBatch(false);
    setCacheBust(Date.now());
    await loadInventory();
    await onUploaded?.();
    if (okCount > 0) {
      onNotice?.('ok', `Đã tải thành công ${okCount}/${pending.length} ảnh độc bản lên Cloudflare R2.`);
    }
  };

  const progressPct = Math.round((realPhotoCount / 60) * 100);

  return (
    <div className="space-y-6">
      <input
        ref={singleFileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleSingleFileChosen}
        className="hidden"
      />
      <input
        ref={batchFileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          if (e.target.files) void enqueueBatchFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Header & Progress Bar (0/60 -> 60/60) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0F2942] flex items-center gap-1.5">
              <CloudUpload className="h-3.5 w-3.5" />
              <span>Batch 60-Slot Media Studio · Ánh xạ 1-1 Độc bản (A-01 → F-10)</span>
            </p>
            <h3 className="text-lg font-extrabold text-slate-950 mt-1">
              Tự động Crop 16:9 (1200×675) · Nén WebP ≤ 85 KB · Đóng Watermark Nhân Trí lên R2
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              60/60 bài viết có 60 ảnh bìa riêng biệt (không trùng lặp). Slot chưa có ảnh chụp thật tự động hiển thị{' '}
              <strong>Bìa Tạp chí SVG độc bản &lt; 10 KB</strong> theo màu Trụ cột; khi upload ảnh thật vào đúng slot, bìa tự cập nhật ngay lập tức.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#0F2942] tabular-nums">
              Ảnh thật R2: {realPhotoCount}/60 ({progressPct}%) · {(totalR2Bytes / (1024 * 1024)).toFixed(2)} MB ({storageMode})
            </span>
            <button
              type="button"
              disabled={loadingInv}
              onClick={() => void loadInventory()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingInv ? 'animate-spin' : ''}`} />
              <span>Làm mới R2</span>
            </button>
          </div>
        </div>

        {/* Visual Progress Meter across 6 Pillars */}
        <div className="space-y-2">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 border border-slate-200">
            <div
              className="h-full bg-gradient-to-r from-[#0F2942] via-blue-700 to-emerald-600 transition-all duration-300"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {PILLAR_CODES.map((code) => {
              const stat = pillarStats[code];
              const pal = PILLAR_PALETTES[code];
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setPillarFilter(pillarFilter === code ? 'ALL' : code)}
                  className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                    pillarFilter === code
                      ? 'border-[#0F2942] bg-blue-50/80'
                      : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-900">
                    <span>Trụ cột {code}</span>
                    <span className="tabular-nums text-blue-900">
                      {stat.uploaded}/{stat.total}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 truncate mt-0.5">{pal.label}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Watermark Options & Batch Dropzone */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 rounded-xl border border-blue-200/80 bg-blue-50/50 px-4 py-3 text-xs space-y-2">
            <p className="font-extrabold text-[#0F2942] flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-blue-900" />
              <span>Chuẩn Watermark v2-navy-bar (1200×675 · WebP ≤ 85 KB)</span>
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSafeBottomBar}
                  onChange={(e) => setIncludeSafeBottomBar(e.target.checked)}
                  className="h-4 w-4 accent-[#0F2942] rounded"
                />
                <span>Thanh đáy #0F2942 (48px · 0383.88.45.75)</span>
              </label>
              <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCenterWatermark}
                  onChange={(e) => setIncludeCenterWatermark(e.target.checked)}
                  className="h-4 w-4 accent-[#0F2942] rounded"
                />
                <span>Dấu chìm giữa ảnh (8% opacity)</span>
              </label>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingBatch(true);
            }}
            onDragLeave={() => setIsDraggingBatch(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingBatch(false);
              if (e.dataTransfer.files?.length) {
                void enqueueBatchFiles(e.dataTransfer.files);
              }
            }}
            className={`lg:col-span-6 rounded-xl border-2 border-dashed px-4 py-3 flex items-center justify-between gap-3 transition ${
              isDraggingBatch
                ? 'border-blue-700 bg-blue-50'
                : 'border-slate-300 bg-slate-50/80 hover:border-[#0F2942]'
            }`}
          >
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <FolderUp className="h-4 w-4 text-[#0F2942]" />
                <span>Kéo thả hàng loạt (tối đa 20 ảnh)</span>
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Đặt tên file có mã <code className="font-mono text-[#0F2942]">A-01.jpg</code> để tự khớp đúng slot, hoặc hệ thống tự điền vào slot trống.
              </p>
            </div>
            <button
              type="button"
              disabled={processingBatch}
              onClick={() => batchFileInputRef.current?.click()}
              className="shrink-0 min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F2942] hover:bg-blue-900 px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {processingBatch ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              <span>Chọn nhiều ảnh</span>
            </button>
          </div>
        </div>

        {/* Batch Upload Queue Preview */}
        <BatchUploadQueuePanel
          batchQueue={batchQueue}
          uploadingBatch={uploadingBatch}
          onClearQueue={() => setBatchQueue([])}
          onUploadBatch={() => void handleUploadBatchToR2()}
        />

        {/* Single-Slot Staging Preview */}
        <SingleSlotPreviewPanel
          activeSlot={activeSlot}
          processingFile={processingFile}
          processedPreview={processedPreview}
          uploadingR2={uploadingR2}
          onRepick={triggerSinglePicker}
          onCancel={() => {
            setActiveSlot(null);
            setProcessedPreview(null);
          }}
          onConfirmUpload={() => void handleConfirmSingleUpload()}
        />
      </div>

      {/* 60-Slot Production Matrix Grid */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-extrabold text-slate-950 uppercase tracking-wide flex items-center gap-1.5">
              <ImageIcon className="h-4 w-4 text-[#0F2942]" />
              <span>Ma trận 60 Slot Ảnh Độc Bản (A-01 → F-10) · Đang lọc: {filteredSlots.length}/60</span>
            </h4>
            <p className="text-xs text-slate-600 mt-0.5">
              Mỗi slot hiển thị sẵn gợi ý góc chụp / thiết kế chống trùng góc chụp. Ảnh chưa tải sẽ dùng bìa SVG tạp chí độc bản.
            </p>
          </div>
          <div className="relative w-full lg:w-72">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã A-01..F-10, tiêu đề, góc chụp..."
              className="w-full h-10 pl-8 pr-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
            />
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'MISSING', 'UPLOADED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                statusFilter === st ? 'bg-[#0F2942] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL'
                ? 'Tất cả trạng thái'
                : st === 'MISSING'
                  ? `Chưa có ảnh R2 thật (${60 - realPhotoCount})`
                  : `Đã có ảnh R2 thật (${realPhotoCount})`}
            </button>
          ))}
          <span className="text-slate-300">|</span>
          {(['ALL', 'REAL_PHOTO', 'INFOGRAPHIC', 'STEM_SHOWCASE'] as const).map((pt) => (
            <button
              key={pt}
              type="button"
              onClick={() => setPhotoTypeFilter(pt)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                photoTypeFilter === pt ? 'bg-blue-800 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {pt === 'ALL' ? 'Mọi loại ảnh' : PHOTO_TYPE_LABEL[pt]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[580px] overflow-y-auto pr-1">
          {filteredSlots.map((slot) => (
            <BrandGallerySlotCard
              key={slot.articleCode}
              slot={slot}
              sizeBytes={inventoryMap.get(slot.r2Key)?.sizeBytes}
              cacheBust={cacheBust}
              onPickSlot={triggerSinglePicker}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
