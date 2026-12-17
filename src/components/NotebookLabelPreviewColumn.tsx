import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Printer,
  Scissors,
} from 'lucide-react';
import type { NotebookLabelBuildResult } from '../lib/notebookLabelEngine';

export interface NotebookLabelPreviewColumnProps {
  result: NotebookLabelBuildResult;
  pageIndex: number;
  singlePageHtml: string;
  onChangePageIndex: (next: number) => void;
  onOpenPrintModal: () => void;
  onDownloadWord: () => void;
  onDownloadHtml: () => void;
}

const A4_PX_WIDTH = 794;
const A4_PX_HEIGHT = 1123;

export const NotebookLabelPreviewColumn: React.FC<NotebookLabelPreviewColumnProps> = ({
  result,
  pageIndex,
  singlePageHtml,
  onChangePageIndex,
  onOpenPrintModal,
  onDownloadWord,
  onDownloadHtml,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.62);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const updateScale = () => {
      const availW = Math.max(260, el.clientWidth - 24);
      setScale(Math.min(0.82, availW / A4_PX_WIDTH));
    };
    updateScale();
    const obs = new ResizeObserver(updateScale);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const hasPages = result.totalPages > 0;
  const safeIdx = hasPages ? Math.min(pageIndex, result.totalPages - 1) : 0;

  return (
    <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
          <p className="text-[11px] font-semibold text-slate-500">Học sinh</p>
          <p className="text-base font-extrabold text-slate-950 tabular-nums">{result.totalStudents}</p>
        </div>
        <div className="rounded-xl bg-blue-50/80 border border-blue-200 p-2.5">
          <p className="text-[11px] font-semibold text-blue-800">Tổng số nhãn</p>
          <p className="text-base font-extrabold text-blue-950 tabular-nums">{result.totalLabels}</p>
        </div>
        <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 p-2.5">
          <p className="text-[11px] font-semibold text-emerald-800">Tờ A4 cần in</p>
          <p className="text-base font-extrabold text-emerald-950 tabular-nums">{result.totalPages}</p>
        </div>
        <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-2.5">
          <p className="text-[11px] font-semibold text-amber-800">Ô dự phòng</p>
          <p className="text-base font-extrabold text-amber-950 tabular-nums">{result.fillerCount}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasPages}
            onClick={onOpenPrintModal}
            className="min-h-[42px] px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <Printer className="w-4 h-4" />
            <span>In ngay / Lưu PDF (A4)</span>
          </button>
          <button
            type="button"
            disabled={!hasPages}
            onClick={onDownloadWord}
            className="min-h-[42px] px-3.5 rounded-xl bg-white hover:bg-blue-50 text-blue-950 border border-blue-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <FileText className="w-4 h-4" />
            <span>Tải Word (.doc)</span>
          </button>
          <button
            type="button"
            disabled={!hasPages}
            onClick={onDownloadHtml}
            className="min-h-[42px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <Download className="w-4 h-4" />
            <span>HTML Offline</span>
          </button>
        </div>

        {hasPages && (
          <div className="inline-flex items-center gap-1.5 bg-slate-100 rounded-xl p-1">
            <button
              type="button"
              disabled={safeIdx <= 0}
              onClick={() => onChangePageIndex(Math.max(0, safeIdx - 1))}
              aria-label="Trang A4 trước"
              className="min-h-[34px] min-w-[34px] rounded-lg bg-white hover:bg-blue-50 text-slate-800 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-extrabold text-slate-800 tabular-nums">
              Trang {safeIdx + 1} / {result.totalPages}
            </span>
            <button
              type="button"
              disabled={safeIdx >= result.totalPages - 1}
              onClick={() => onChangePageIndex(Math.min(result.totalPages - 1, safeIdx + 1))}
              aria-label="Trang A4 sau"
              className="min-h-[34px] min-w-[34px] rounded-lg bg-white hover:bg-blue-50 text-slate-800 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      <div
        ref={wrapRef}
        className="rounded-2xl bg-slate-200/80 border border-slate-300 p-3 flex flex-col items-center overflow-hidden"
      >
        {!hasPages ? (
          <div className="py-20 text-center space-y-2 text-slate-500">
            <Scissors className="w-8 h-8 mx-auto text-slate-400" />
            <p className="text-sm font-bold text-slate-700">Chưa có nhãn nào để hiển thị</p>
            <p className="text-xs">Hãy chọn ít nhất 1 học sinh và bật ít nhất 1 môn/loại tập ở cột bên trái.</p>
          </div>
        ) : (
          <>
            <p className="text-[11px] font-semibold text-slate-600 mb-2">
              Xem trước tỷ lệ thật khổ A4 dọc (210 × 297 mm) · Chữ dài tự co gọn chống tràn khung
            </p>
            <div
              className="relative shadow-lg bg-white rounded-sm overflow-hidden border border-slate-300"
              style={{
                width: `${Math.round(A4_PX_WIDTH * scale)}px`,
                height: `${Math.round(A4_PX_HEIGHT * scale)}px`,
              }}
            >
              <iframe
                title={`Xem trước nhãn A4 trang ${safeIdx + 1}`}
                srcDoc={singlePageHtml}
                sandbox=""
                className="border-0 bg-white pointer-events-none origin-top-left"
                style={{
                  width: `${A4_PX_WIDTH}px`,
                  height: `${A4_PX_HEIGHT}px`,
                  transform: `scale(${scale})`,
                }}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};
