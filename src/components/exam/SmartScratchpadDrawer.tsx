import React, { useEffect, useRef, useState } from 'react';
import {
  Eraser,
  NotebookPen,
  PenTool,
  Redo2,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';

type PaperTheme = 'white' | 'grid' | 'dark';
type InkColor = '#0f172a' | '#1d4ed8' | '#dc2626';

export interface ScratchpadQuestionOption {
  id: string;
  label: string;
}

interface SmartScratchpadDrawerProps {
  open: boolean;
  onClose: () => void;
  questions: ScratchpadQuestionOption[];
  activeQuestionId?: string;
  notesByQuestionId: Record<string, string>;
  onChangeNote: (questionId: string, note: string) => void;
  initialImageDataUrl?: string | null;
  onImageChange?: (dataUrl: string | null) => void;
}

const INK_OPTIONS: Array<{ color: InkColor; label: string; dotClass: string }> = [
  { color: '#0f172a', label: 'Đen', dotClass: 'bg-slate-900' },
  { color: '#1d4ed8', label: 'Xanh', dotClass: 'bg-blue-700' },
  { color: '#dc2626', label: 'Đỏ', dotClass: 'bg-red-600' },
];

export const SmartScratchpadDrawer: React.FC<SmartScratchpadDrawerProps> = ({
  open,
  onClose,
  questions,
  activeQuestionId,
  notesByQuestionId,
  onChangeNote,
  initialImageDataUrl,
  onImageChange,
}) => {
  const [tab, setTab] = useState<'canvas' | 'notes'>('canvas');
  const [paper, setPaper] = useState<PaperTheme>('grid');
  const [ink, setInk] = useState<InkColor>('#1d4ed8');
  const [strokeSize, setStrokeSize] = useState<2 | 5>(2);
  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
  const [selectedQId, setSelectedQId] = useState<string>(activeQuestionId || questions[0]?.id || 'general');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<ImageData[]>([]);
  const historyIdxRef = useRef(-1);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  useEffect(() => {
    if (activeQuestionId) setSelectedQId(activeQuestionId);
    else if (questions.length > 0 && !questions.some((q) => q.id === selectedQId)) {
      setSelectedQId(questions[0].id);
    }
  }, [activeQuestionId, questions, selectedQId]);

  const syncHistoryFlags = () => {
    setCanUndo(historyIdxRef.current > 0);
    setCanRedo(historyIdxRef.current >= 0 && historyIdxRef.current < historyRef.current.length - 1);
  };

  const pushSnapshot = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const nextStack = historyRef.current.slice(0, historyIdxRef.current + 1);
    nextStack.push(snap);
    if (nextStack.length > 25) nextStack.shift();
    historyRef.current = nextStack;
    historyIdxRef.current = nextStack.length - 1;
    syncHistoryFlags();
  };

  useEffect(() => {
    if (!open || tab !== 'canvas') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (historyRef.current.length === 0) {
      if (initialImageDataUrl) {
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          pushSnapshot();
        };
        img.src = initialImageDataUrl;
      } else {
        pushSnapshot();
      }
    } else if (historyIdxRef.current >= 0) {
      ctx.putImageData(historyRef.current[historyIdxRef.current], 0, 0);
    }
  }, [open, tab, initialImageDataUrl]);

  if (!open) return null;

  function getCanvasPoint(e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    lastPtRef.current = pt;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, (tool === 'eraser' ? strokeSize * 3 : strokeSize) / 2, 0, Math.PI * 2);
    ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.fillStyle = paper === 'dark' && ink === '#0f172a' ? '#f8fafc' : ink;
    ctx.fill();
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !lastPtRef.current) return;
    const pt = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.lineWidth = tool === 'eraser' ? strokeSize * 4 : strokeSize;
    ctx.strokeStyle = paper === 'dark' && ink === '#0f172a' ? '#f8fafc' : ink;
    ctx.stroke();
    lastPtRef.current = pt;
  }

  function handlePointerUp() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPtRef.current = null;
    pushSnapshot();
    const canvas = canvasRef.current;
    if (canvas && onImageChange) {
      try {
        onImageChange(canvas.toDataURL('image/png'));
      } catch {
        // ignore canvas export errors
      }
    }
  }

  function handleUndo() {
    if (historyIdxRef.current <= 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    historyIdxRef.current -= 1;
    ctx.putImageData(historyRef.current[historyIdxRef.current], 0, 0);
    syncHistoryFlags();
    onImageChange?.(canvas.toDataURL('image/png'));
  }

  function handleRedo() {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    historyIdxRef.current += 1;
    ctx.putImageData(historyRef.current[historyIdxRef.current], 0, 0);
    syncHistoryFlags();
    onImageChange?.(canvas.toDataURL('image/png'));
  }

  function handleClearCanvas() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pushSnapshot();
    onImageChange?.(null);
  }

  const paperBgClass =
    paper === 'dark'
      ? 'bg-slate-900 border-slate-700'
      : paper === 'grid'
        ? 'bg-white border-blue-200 bg-[linear-gradient(to_right,#dbeafe_1px,transparent_1px),linear-gradient(to_bottom,#dbeafe_1px,transparent_1px)] bg-[size:24px_24px]'
        : 'bg-white border-slate-200';

  const notedCount = Object.values(notesByQuestionId).filter((v) => v && v.trim()).length;

  return (
    <aside
      aria-label="Giấy nháp số thông minh"
      className="fixed inset-x-0 bottom-0 h-[72dvh] sm:inset-x-auto sm:top-0 sm:right-0 sm:bottom-0 sm:h-full sm:w-[440px] z-[80] bg-white border-t sm:border-t-0 sm:border-l border-slate-300 shadow-2xl flex flex-col"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <NotebookPen className="w-4 h-4 text-amber-300" />
          <h3 className="text-xs sm:text-sm font-extrabold">Giấy Nháp &amp; Ghi Chú Thực Chiến</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng giấy nháp"
          className="min-h-[36px] min-w-[36px] rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Switch */}
      <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 grid grid-cols-2 gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setTab('canvas')}
          className={`min-h-[38px] rounded-lg text-xs font-extrabold cursor-pointer ${
            tab === 'canvas' ? 'bg-blue-900 text-white' : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          Nháp vẽ tay (Cả đề)
        </button>
        <button
          type="button"
          onClick={() => setTab('notes')}
          className={`min-h-[38px] rounded-lg text-xs font-extrabold cursor-pointer ${
            tab === 'notes' ? 'bg-blue-900 text-white' : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          Ghi chú từng câu ({notedCount})
        </button>
      </div>

      {tab === 'canvas' ? (
        <div className="flex-1 flex flex-col p-3 gap-2.5 overflow-hidden">
          {/* Drawing Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2">
            <div className="flex items-center gap-1.5">
              {INK_OPTIONS.map((opt) => (
                <button
                  key={opt.color}
                  type="button"
                  onClick={() => { setInk(opt.color); setTool('pen'); }}
                  title={`Bút màu ${opt.label}`}
                  className={`w-7 h-7 rounded-full border-2 flex items-center justify-center cursor-pointer ${
                    tool === 'pen' && ink === opt.color ? 'border-amber-500 scale-110' : 'border-slate-300'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full ${opt.dotClass}`} />
                </button>
              ))}
              <button
                type="button"
                onClick={() => setStrokeSize((s) => (s === 2 ? 5 : 2))}
                className="min-h-[32px] px-2 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                {strokeSize === 2 ? 'Nét mảnh' : 'Nét đậm'}
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTool('pen')}
                aria-label="Bút viết"
                className={`min-h-[32px] min-w-[32px] rounded-lg inline-flex items-center justify-center cursor-pointer ${
                  tool === 'pen' ? 'bg-blue-900 text-white' : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTool('eraser')}
                aria-label="Tẩy"
                className={`min-h-[32px] min-w-[32px] rounded-lg inline-flex items-center justify-center cursor-pointer ${
                  tool === 'eraser' ? 'bg-rose-700 text-white' : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canUndo}
                onClick={handleUndo}
                aria-label="Hoàn tác"
                className="min-h-[32px] min-w-[32px] rounded-lg bg-white border border-slate-200 text-slate-700 inline-flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={handleRedo}
                aria-label="Làm lại"
                className="min-h-[32px] min-w-[32px] rounded-lg bg-white border border-slate-200 text-slate-700 inline-flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleClearCanvas}
                aria-label="Xóa trang nháp"
                className="min-h-[32px] min-w-[32px] rounded-lg bg-rose-50 border border-rose-200 text-rose-700 inline-flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 3 Paper Backgrounds */}
          <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
            {([
              ['white', 'Giấy trắng'],
              ['grid', 'Kẻ ô ly tập'],
              ['dark', 'Nền tối dịu mắt'],
            ] as Array<[PaperTheme, string]>).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPaper(id)}
                className={`min-h-[32px] rounded-lg border cursor-pointer ${
                  paper === id
                    ? 'bg-indigo-50 border-indigo-400 text-indigo-950'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Canvas Area */}
          <div className={`flex-1 rounded-xl border-2 overflow-hidden relative ${paperBgClass}`}>
            <canvas
              ref={canvasRef}
              width={720}
              height={960}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-full touch-none cursor-crosshair block"
            />
          </div>
        </div>
      ) : (
        <div className="flex-1 p-4 space-y-3 overflow-y-auto">
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700">Chọn câu hỏi cần ghi chú công thức / hướng giải:</span>
            <select
              value={selectedQId}
              onChange={(e) => setSelectedQId(e.target.value)}
              className="w-full min-h-[42px] px-3 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl"
            >
              <option value="general">Ghi chú chung cho cả đề</option>
              {questions.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.label}{notesByQuestionId[q.id]?.trim() ? ' (Đã có ghi chú)' : ''}
                </option>
              ))}
            </select>
          </label>
          <textarea
            rows={10}
            value={notesByQuestionId[selectedQId] || ''}
            onChange={(e) => onChangeNote(selectedQId, e.target.value)}
            placeholder="Ghi nhanh công thức, phép biến đổi, hoặc lưu ý bẫy đề cho câu này... (Tự động lưu nháp mỗi 2 giây)"
            className="w-full p-3.5 text-sm bg-amber-50/40 border border-slate-300 rounded-xl focus:outline-none focus:border-blue-700 leading-relaxed"
          />
          {notedCount > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-200">
              <p className="text-[11px] font-extrabold text-slate-500 uppercase">Các câu đã ghi chú</p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(notesByQuestionId)
                  .filter(([, text]) => text && text.trim())
                  .map(([qId]) => {
                    const label = qId === 'general' ? 'Cả đề' : questions.find((q) => q.id === qId)?.label || qId;
                    return (
                      <button
                        key={qId}
                        type="button"
                        onClick={() => setSelectedQId(qId)}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-[11px] font-bold text-indigo-900 cursor-pointer"
                      >
                        {label}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
