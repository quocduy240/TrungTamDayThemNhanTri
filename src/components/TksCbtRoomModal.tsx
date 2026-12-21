import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  isTrustedTksEmbedUrl,
  rewriteLegacyTksUrl,
  trackAttempt,
  type TksNormalizedExam,
} from '../services/tksLibraryClient';

export interface TksCbtRoomModalProps {
  exam: TksNormalizedExam | null;
  onClose: () => void;
}

export const TksCbtRoomModal: React.FC<TksCbtRoomModalProps> = ({ exam, onClose }) => {
  const [iframeLoading, setIframeLoading] = useState(true);
  const [iframeKey, setIframeKey] = useState(0);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (!exam) return;
    setIframeLoading(true);
    setIframeKey((k) => k + 1);
    if (exam.sourceExamId) {
      void trackAttempt(exam.sourceExamId);
    }
  }, [exam?.sourceExamId, exam?.accessCode]);

  useEffect(() => {
    if (!exam) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exam, onClose]);

  if (!exam) return null;

  const resolvedEmbedUrl = rewriteLegacyTksUrl(exam.embedRoomUrl);
  const isUrlTrusted = isTrustedTksEmbedUrl(resolvedEmbedUrl);

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/75 p-0 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tks-cbt-modal-title"
    >
      <div
        className={`flex flex-col overflow-hidden bg-white shadow-2xl transition-all ${
          expanded
            ? 'h-full w-full sm:h-[94vh] sm:w-[96vw] sm:max-w-[1440px] sm:rounded-2xl'
            : 'h-[85vh] w-full max-w-5xl rounded-2xl'
        }`}
      >
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-950 px-3 py-2.5 text-white sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Quay lại kho đề</span>
            </button>
            <div className="min-w-0">
              <h2
                id="tks-cbt-modal-title"
                className="truncate text-xs font-extrabold sm:text-sm"
              >
                {exam.title}
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                <span className="font-semibold text-sky-300">
                  {exam.subjectLabel} · Lớp {exam.grade}
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="h-3 w-3" />
                  {exam.durationMinutes} phút
                </span>
                {exam.totalQuestions > 0 && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <FileText className="h-3 w-3" />
                    {exam.totalQuestions} câu
                  </span>
                )}
                {exam.accessCode && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                    Mã: {exam.accessCode}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isUrlTrusted && (
              <a
                href={resolvedEmbedUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Mở phòng thi trên thuvien.toankhaisang.app"
                title="Mở phòng thi trong tab mới (thuvien.toankhaisang.app)"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Mở tab mới</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                setIframeLoading(true);
                setIframeKey((k) => k + 1);
              }}
              aria-label="Tải lại phòng thi"
              title="Tải lại phòng thi CBT"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? 'Thu gọn khung thi' : 'Mở rộng khung thi'}
              className="hidden sm:flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            >
              {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng phòng thi CBT"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-600/90 text-white hover:bg-rose-600 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* CBT Iframe Canvas */}
        <div className="relative flex-1 bg-slate-100">
          {!isUrlTrusted ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <AlertTriangle className="h-10 w-10 text-amber-600" />
              <p className="text-sm font-bold text-slate-900">
                Đường dẫn phòng thi không hợp lệ hoặc thiếu mã truy cập đề thi.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Quay lại kho đề
              </button>
            </div>
          ) : (
            <>
              {iframeLoading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white/95 p-6 text-center">
                  <Loader2 className="h-9 w-9 animate-spin text-blue-800" />
                  <div className="space-y-1">
                    <p className="text-sm font-extrabold text-slate-900">
                      Đang khởi tạo Phòng thi CBT trực tuyến...
                    </p>
                    <p className="text-xs text-slate-500">
                      Phòng thi trực tuyến Kho Đề Nhân Trí · Mã đề{' '}
                      <span className="font-mono font-bold text-blue-900">{exam.accessCode}</span>
                    </p>
                  </div>
                </div>
              )}
              <iframe
                key={iframeKey}
                src={resolvedEmbedUrl}
                title={`Phòng thi CBT: ${exam.title}`}
                className="h-full w-full border-0 bg-white"
                allow="fullscreen; clipboard-write"
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={() => setIframeLoading(false)}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
};
