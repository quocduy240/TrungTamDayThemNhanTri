import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Copy,
  Image as ImageIcon,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { EditorialArticle } from '../types';
import {
  fetchBrandGalleryInventory,
  uploadBrandGalleryImage,
  type BrandGalleryInventoryItem,
} from '../lib/api';
import {
  BRAND_PILLAR_LIST,
  getBrandPillarSpec,
  pillarIdToSet,
  type BrandPillarSet,
} from '../lib/brandGalleryConfig';
import {
  processAndWatermarkBrandImage,
  type ProcessedBrandImageResult,
} from '../lib/brandWatermarkCanvas';

interface BrandGalleryR2UploaderProps {
  articles: EditorialArticle[];
  onUploaded?: () => Promise<void>;
  onNotice?: (type: 'ok' | 'err', msg: string) => void;
}

export const BrandGalleryR2Uploader: React.FC<BrandGalleryR2UploaderProps> = ({
  articles,
  onUploaded,
  onNotice,
}) => {
  const [inventory, setInventory] = useState<BrandGalleryInventoryItem[]>([]);
  const [storageMode, setStorageMode] = useState<'R2' | 'LOCAL' | 'NONE'>('R2');
  const [loadingInv, setLoadingInv] = useState(false);

  // Watermark processor options
  const [includeCenterWatermark, setIncludeCenterWatermark] = useState(true);
  const [includeSafeBottomBar, setIncludeSafeBottomBar] = useState(false);

  // Active upload staging (either a Pillar Master A..F or a specific article A-01..F-60)
  const [activeTarget, setActiveTarget] = useState<{
    kind: 'PILLAR' | 'ARTICLE';
    r2Key: string;
    label: string;
    badgeCode: string;
    articleId?: string;
  } | null>(null);
  const [processedPreview, setProcessedPreview] = useState<ProcessedBrandImageResult | null>(null);
  const [processingFile, setProcessingFile] = useState(false);
  const [uploadingR2, setUploadingR2] = useState(false);
  const [cacheBust, setCacheBust] = useState<number>(() => Date.now());
  const [articleSearch, setArticleSearch] = useState('');
  const [pillarFilter, setPillarFilter] = useState<'ALL' | BrandPillarSet>('ALL');
  const [copiedCmd, setCopiedCmd] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const masterUploadedCount = useMemo(
    () => BRAND_PILLAR_LIST.filter((p) => inventoryMap.has(p.masterR2Key)).length,
    [inventoryMap],
  );

  const filteredArticles = useMemo(() => {
    const q = articleSearch.trim().toLowerCase();
    return articles.filter((a) => {
      const setLetter = pillarIdToSet(a.pillar);
      if (pillarFilter !== 'ALL' && setLetter !== pillarFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        (a.brandCoverCode || '').toLowerCase().includes(q) ||
        (a.coverR2Key || '').toLowerCase().includes(q)
      );
    });
  }, [articles, articleSearch, pillarFilter]);

  const triggerFilePickerForTarget = (target: {
    kind: 'PILLAR' | 'ARTICLE';
    r2Key: string;
    label: string;
    badgeCode: string;
    articleId?: string;
  }) => {
    setActiveTarget(target);
    setProcessedPreview(null);
    window.setTimeout(() => {
      fileInputRef.current?.click();
    }, 30);
  };

  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeTarget) return;
    setProcessingFile(true);
    try {
      const result = await processAndWatermarkBrandImage(file, {
        maxWidth: 1600,
        quality: 0.85,
        includeCenterWatermark,
        includeSafeBottomBar,
        badgeCode: activeTarget.badgeCode,
      });
      setProcessedPreview(result);
    } catch (err) {
      onNotice?.('err', err instanceof Error ? err.message : 'Không xử lý được ảnh.');
    } finally {
      setProcessingFile(false);
    }
  };

  const handleConfirmUploadToR2 = async () => {
    if (!activeTarget || !processedPreview) return;
    setUploadingR2(true);
    try {
      const res = await uploadBrandGalleryImage({
        r2Key: activeTarget.r2Key,
        imageBase64: processedPreview.dataUrl,
        mimeType: processedPreview.mimeType,
        articleId: activeTarget.articleId,
      });
      setCacheBust(Date.now());
      setProcessedPreview(null);
      setActiveTarget(null);
      await loadInventory();
      await onUploaded?.();
      onNotice?.(
        'ok',
        `Đã đóng logo chìm WebP (${Math.round(res.sizeBytes / 1024)} KB) và lưu trực tiếp vào ${res.storage}: ${res.key}`,
      );
    } catch (err) {
      onNotice?.('err', err instanceof Error ? err.message : 'Không thể tải ảnh lên Cloudflare R2.');
    } finally {
      setUploadingR2(false);
    }
  };

  const wranglerCommands = BRAND_PILLAR_LIST.map(
    (p) =>
      `wrangler r2 object put trungtamnhantri-media/${p.masterR2Key} --file=./pillar-${p.set.toLowerCase()}.webp --content-type=image/webp`,
  ).join('\n');

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChosen}
        className="hidden"
      />

      {/* Top Control Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0F2942] flex items-center gap-1.5">
              <CloudUpload className="h-3.5 w-3.5" />
              <span>Kho Hình Ảnh Minh Họa Độc Bản Cloudflare R2 · 6 Trụ Cột A–F &amp; 60 Bài Viết</span>
            </p>
            <h3 className="text-lg font-extrabold text-slate-950 mt-1">
              Tự động Resize 16:9 (1600×900) · Đóng Logo Chìm Nhận Dạng · Nén WebP 85% lên R2
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Mỗi ảnh tải lên được trình duyệt tự động đóng dấu chìm <strong>NHÂN TRÍ · daythemnhantri.com</strong> bằng HTML5 Canvas, nén chuẩn WebP siêu nhẹ rồi gửi thẳng vào <code className="font-mono text-[#0F2942]">R2_MEDIA</code>. Bài chưa có ảnh riêng sẽ tự động dùng ảnh Chủ lực của đúng Trụ cột (A–F).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#0F2942] font-mono-num">
              Bộ Chủ lực A–F: {masterUploadedCount}/6 · Tổng tệp: {inventory.length} ({storageMode})
            </span>
            <button
              type="button"
              disabled={loadingInv}
              onClick={() => void loadInventory()}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingInv ? 'animate-spin' : ''}`} />
              <span>Làm mới R2</span>
            </button>
          </div>
        </div>

        {/* Watermark Options */}
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-blue-200/80 bg-blue-50/50 px-4 py-3 text-xs">
          <span className="font-extrabold text-[#0F2942] flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-blue-900" />
            <span>Tùy chọn đóng logo chìm vĩnh viễn vào tệp WebP:</span>
          </span>
          <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={includeCenterWatermark}
              onChange={(e) => setIncludeCenterWatermark(e.target.checked)}
              className="h-4 w-4 accent-[#0F2942] rounded"
            />
            <span>Watermark chìm trung tâm (12% opacity)</span>
          </label>
          <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={includeSafeBottomBar}
              onChange={(e) => setIncludeSafeBottomBar(e.target.checked)}
              className="h-4 w-4 accent-[#0F2942] rounded"
            />
            <span>Đóng sẵn dải chân thương hiệu (#0F2942) vào file ảnh</span>
          </label>
        </div>

        {/* Staging Preview Box (shown right after selecting a file) */}
        {(processingFile || processedPreview) && activeTarget && (
          <div className="rounded-2xl border-2 border-[#0F2942] bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F2942]">
                  Xem trước tệp WebP đã đóng Logo Chìm · Đích R2: {activeTarget.r2Key}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">{activeTarget.label}</p>
              </div>
              {processedPreview && (
                <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold font-mono-num text-emerald-900">
                  {processedPreview.width}×{processedPreview.height}px · {Math.round(processedPreview.sizeBytes / 1024)} KB · {processedPreview.mimeType}
                </span>
              )}
            </div>

            {processingFile ? (
              <div className="flex items-center justify-center gap-2 py-12 text-xs font-bold text-[#0F2942]">
                <RefreshCw className="h-4 w-4 animate-spin" />
                <span>Đang căn chỉnh 16:9, đóng logo chìm NHÂN TRÍ và nén WebP 85%...</span>
              </div>
            ) : (
              processedPreview && (
                <>
                  <div className="overflow-hidden rounded-xl border border-slate-300 bg-slate-900 max-w-2xl mx-auto">
                    <img
                      src={processedPreview.dataUrl}
                      alt="Xem trước ảnh đóng logo chìm"
                      className="w-full aspect-video object-cover"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => triggerFilePickerForTarget(activeTarget)}
                      className="min-h-[38px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      Chọn ảnh khác
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTarget(null);
                        setProcessedPreview(null);
                      }}
                      className="min-h-[38px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={uploadingR2}
                      onClick={() => void handleConfirmUploadToR2()}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F2942] hover:bg-blue-900 px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
                    >
                      {uploadingR2 ? (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CloudUpload className="h-3.5 w-3.5" />
                      )}
                      <span>{uploadingR2 ? 'Đang đẩy lên R2...' : 'Xác nhận Tải lên Cloudflare R2'}</span>
                    </button>
                  </div>
                </>
              )
            )}
          </div>
        )}
      </div>

      {/* Section 1: 6 Master Pillar Cards (Sets A..F) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h4 className="text-sm font-extrabold text-slate-950 uppercase tracking-wide">
            1. Bộ 6 Ảnh Minh Họa Độc Bản Chủ Lực (Trụ cột A – F)
          </h4>
          <p className="text-xs text-slate-600 mt-0.5">
            Tải lên 6 ảnh chủ lực tại đây sẽ tự động phủ cho toàn bộ 60 bài viết (cả ảnh bìa mặc định và ảnh minh họa chèn chéo giữa Mục 2–3).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {BRAND_PILLAR_LIST.map((spec) => {
            const uploadedItem = inventoryMap.get(spec.masterR2Key);
            const previewUrl = `${spec.publicMasterUrl}?v=${cacheBust}`;

            return (
              <div
                key={spec.set}
                className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-video bg-[#0F2942] overflow-hidden border-b border-slate-200">
                    <img
                      src={previewUrl}
                      alt={spec.shortName}
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.src = spec.localFallbackUrl;
                      }}
                    />
                    <span className="absolute left-2 top-2 rounded-md bg-[#0F2942]/92 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      BỘ {spec.set} · {spec.articleRange}
                    </span>
                    <span
                      className={`absolute right-2 top-2 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        uploadedItem
                          ? 'bg-emerald-700 text-white'
                          : 'bg-amber-100 text-amber-950'
                      }`}
                    >
                      {uploadedItem ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Đã lên R2 ({Math.round(uploadedItem.sizeBytes / 1024)} KB)</span>
                        </>
                      ) : (
                        <span>Đang dùng ảnh dự phòng</span>
                      )}
                    </span>
                  </div>

                  <div className="p-3.5 space-y-1.5">
                    <h5 className="text-xs font-extrabold text-slate-950">{spec.shortName}</h5>
                    <p className="text-[11px] font-mono text-blue-900 break-all">{spec.masterR2Key}</p>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{spec.croRole}</p>
                  </div>
                </div>

                <div className="px-3.5 pb-3.5">
                  <button
                    type="button"
                    onClick={() =>
                      triggerFilePickerForTarget({
                        kind: 'PILLAR',
                        r2Key: spec.masterR2Key,
                        label: `Ảnh Chủ Lực Bộ ${spec.set} — ${spec.shortName}`,
                        badgeCode: `BỘ ${spec.set}`,
                      })
                    }
                    className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F2942] hover:bg-blue-900 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadedItem ? 'Thay ảnh Chủ lực mới (WebP)' : 'Tải ảnh Chủ lực lên R2'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 2: Per-Article Custom Override Upload (A-01 .. F-60) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-extrabold text-slate-950 uppercase tracking-wide flex items-center gap-1.5">
              <ImageIcon className="h-4 w-4 text-[#0F2942]" />
              <span>2. Tải Ảnh Riêng Cho Từng Bài Viết ({articles.length} bài · A-01 → F-60)</span>
            </h4>
            <p className="text-xs text-slate-600 mt-0.5">
              Tùy chọn ghi đè ảnh riêng cho bất kỳ bài nào — nếu chưa tải riêng, Worker tự động fallback mượt về ảnh Chủ lực Bộ A–F.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={articleSearch}
              onChange={(e) => setArticleSearch(e.target.value)}
              placeholder="Tìm mã A-01..F-60 hoặc tiêu đề..."
              className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPillarFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              pillarFilter === 'ALL'
                ? 'bg-[#0F2942] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Tất cả ({articles.length})
          </button>
          {BRAND_PILLAR_LIST.map((spec) => (
            <button
              key={spec.set}
              type="button"
              onClick={() => setPillarFilter(spec.set)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                pillarFilter === spec.set
                  ? 'bg-[#0F2942] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Bộ {spec.set} ({spec.articleRange})
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto pr-1">
          {filteredArticles.map((art) => {
            const setLetter = pillarIdToSet(art.pillar);
            const code = art.brandCoverCode || `${setLetter}-${String(art.orderNum || 1).padStart(2, '0')}`;
            const targetKey = art.coverR2Key || `public/brand-gallery/${setLetter}/${code}.webp`;
            const hasCustom = inventoryMap.has(targetKey);
            const spec = getBrandPillarSpec(setLetter);

            return (
              <div
                key={art.id}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
              >
                <div className="w-24 aspect-video rounded-lg overflow-hidden bg-[#0F2942] shrink-0 border border-slate-200">
                  <img
                    src={`/api/media/brand-gallery/${setLetter}/${code}.webp?v=${cacheBust}`}
                    alt={art.title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.src = spec.localFallbackUrl;
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold">
                    <span className="font-mono text-[#0F2942]">{code}</span>
                    <span className="text-slate-300">·</span>
                    <span className={hasCustom ? 'text-emerald-700' : 'text-slate-500'}>
                      {hasCustom ? 'Ảnh riêng trên R2' : `Fallback Bộ ${setLetter}`}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 line-clamp-1 mt-0.5">{art.title}</p>
                  <p className="text-[10px] font-mono text-slate-500 truncate">{targetKey}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    triggerFilePickerForTarget({
                      kind: 'ARTICLE',
                      r2Key: targetKey,
                      label: `${code} — ${art.title}`,
                      badgeCode: code,
                      articleId: art.id,
                    })
                  }
                  className="shrink-0 min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-[#0F2942]/25 bg-white hover:bg-blue-50 px-2.5 py-1.5 text-[11px] font-bold text-[#0F2942] cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Tải ảnh</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Wrangler CLI Quick Copy Helper */}
      <details className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
        <summary className="cursor-pointer font-bold text-[#0F2942] flex items-center justify-between">
          <span>Lệnh Wrangler CLI Upload Hàng Loạt 6 Ảnh Chủ Lực lên Cloudflare R2 (Tùy chọn cho Kỹ thuật)</span>
        </summary>
        <div className="mt-3 space-y-2">
          <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 text-[11px] text-sky-100 font-mono">
            {wranglerCommands}
          </pre>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(wranglerCommands);
              setCopiedCmd(true);
              window.setTimeout(() => setCopiedCmd(false), 2000);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{copiedCmd ? 'Đã sao chép lệnh Wrangler' : 'Sao chép 6 lệnh Wrangler'}</span>
          </button>
        </div>
      </details>
    </div>
  );
};
