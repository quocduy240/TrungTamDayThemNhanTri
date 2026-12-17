import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, X, ZoomIn } from 'lucide-react';
import type { ActivityPresetImage } from '../lib/activityImageGallery';
import {
  extractYouTubeVideoId,
  isInternalR2MediaVideoUrl,
} from '../lib/articleEmbedParser';

export const LiteVideoEmbedCard: React.FC<{ url: string; title?: string }> = ({ url, title }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const ytId = extractYouTubeVideoId(url);
  const isR2Media = !ytId && isInternalR2MediaVideoUrl(url);

  if (!ytId && !isR2Media) return null;

  const displayTitle = title || 'Video thực tế lớp học Trung Tâm Nhân Trí';

  if (isR2Media) {
    return (
      <figure className="my-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-sm">
        <video
          controls
          preload="metadata"
          playsInline
          src={url}
          className="aspect-video w-full bg-slate-950"
        />
        <figcaption className="flex items-center justify-between gap-2 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200">
          <span className="truncate">{displayTitle}</span>
          <span className="shrink-0 text-[11px] text-sky-300">Video nội bộ Nhân Trí</span>
        </figcaption>
      </figure>
    );
  }

  return (
    <figure className="my-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-sm">
      <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
        {isPlaying ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId!)}?autoplay=1&rel=0`}
            title={displayTitle}
            className="h-full w-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            type="button"
            onClick={() => setIsPlaying(true)}
            aria-label={`Phát video: ${displayTitle}`}
            className="group relative flex h-full w-full items-center justify-center text-left cursor-pointer"
          >
            <img
              src={`https://i.ytimg.com/vi/${encodeURIComponent(ytId!)}/hqdefault.jpg`}
              alt={displayTitle}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-blue-950/45 to-slate-950/25" />
            <span className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-blue-950 shadow-xl transition-transform duration-200 group-hover:scale-110">
              <Play className="ml-1 h-7 w-7 fill-blue-950 text-blue-950" />
            </span>
            <div className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-3 p-4">
              <div className="min-w-0">
                <span className="inline-block rounded-md bg-blue-600/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                  Video thực tế · Bấm để phát
                </span>
                <p className="mt-1.5 line-clamp-2 text-sm font-extrabold text-white sm:text-base">
                  {displayTitle}
                </p>
              </div>
            </div>
          </button>
        )}
      </div>
    </figure>
  );
};

export const GalleryEmbedGrid: React.FC<{
  items: ActivityPresetImage[];
  caption?: string;
  onOpenLightbox: (images: ActivityPresetImage[], index: number) => void;
}> = ({ items, caption, onOpenLightbox }) => {
  if (items.length === 0) return null;
  const colsClass =
    items.length === 1
      ? 'grid-cols-1'
      : items.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <aside className="my-5 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-extrabold uppercase tracking-wider text-blue-900">
          {caption || 'Khoảnh khắc thực tế tại Trung Tâm Nhân Trí'}
        </p>
        <span className="text-[11px] font-semibold text-slate-500">
          Chạm ảnh để phóng to ({items.length})
        </span>
      </div>
      <div className={`grid gap-3 ${colsClass}`}>
        {items.map((img, idx) => (
          <button
            key={`${img.id}-${idx}`}
            type="button"
            onClick={() => onOpenLightbox(items, idx)}
            className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-xs transition-all hover:border-blue-300 hover:shadow-md cursor-pointer"
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-200">
              <img
                src={img.url}
                alt={img.label}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-950/65 text-white opacity-85 transition-opacity group-hover:opacity-100">
                <ZoomIn className="h-3.5 w-3.5" />
              </span>
            </div>
            <div className="p-2.5">
              <p className="line-clamp-2 text-xs font-bold leading-snug text-slate-800">
                {img.label}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-slate-500">{img.category}</p>
            </div>
          </button>
        ))}
      </div>
    </aside>
  );
};

export const GalleryLightboxModal: React.FC<{
  lightbox: { images: ActivityPresetImage[]; index: number } | null;
  onClose: () => void;
  onStep: (delta: number) => void;
}> = ({ lightbox, onClose, onStep }) => {
  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && lightbox.images.length > 1) onStep(-1);
      else if (e.key === 'ArrowRight' && lightbox.images.length > 1) onStep(1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox, onClose, onStep]);

  if (!lightbox || !lightbox.images[lightbox.index]) return null;
  const active = lightbox.images[lightbox.index];

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh lớn"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl overflow-hidden rounded-2xl bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng ảnh"
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-slate-950/75 text-white hover:bg-slate-950 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="relative flex items-center justify-center bg-slate-950">
          <img
            src={active.url}
            alt={active.label}
            className="max-h-[75vh] w-auto object-contain"
          />
          {lightbox.images.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Ảnh trước"
                onClick={() => onStep(-1)}
                className="absolute left-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-950/70 text-white hover:bg-slate-950 cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Ảnh tiếp theo"
                onClick={() => onStep(1)}
                className="absolute right-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-950/70 text-white hover:bg-slate-950 cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 text-white">
          <div className="min-w-0">
            <p className="text-sm font-bold">{active.label}</p>
            <p className="text-xs text-slate-400">{active.category}</p>
          </div>
          <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-300">
            {lightbox.index + 1} / {lightbox.images.length}
          </span>
        </div>
      </div>
    </div>
  );
};
