import React from 'react';
import { History, RotateCcw, Play } from 'lucide-react';
import type { ExamDraftPayload } from './useExamDraftAutoSave';

interface ExamDraftBannerProps {
  draft: ExamDraftPayload | null;
  totalQuestions: number;
  onContinue: () => void;
  onRestart: () => void;
}

function formatDraftTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'vừa xong';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

export const ExamDraftBanner: React.FC<ExamDraftBannerProps> = ({
  draft,
  totalQuestions,
  onContinue,
  onRestart,
}) => {
  if (!draft) return null;
  const answeredCount = Object.keys(draft.answers || {}).length;

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/90 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 text-xs text-indigo-950">
        <History className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
        <p className="font-semibold leading-relaxed">
          Bạn đang có bài làm dở lúc{' '}
          <strong className="font-mono-num">{formatDraftTime(draft.updatedAt)}</strong> (đã chọn{' '}
          <strong className="font-mono-num">
            {answeredCount}/{totalQuestions}
          </strong>{' '}
          câu).
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onContinue}
          className="min-h-[38px] px-3.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Tiếp tục làm</span>
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="min-h-[38px] px-3 rounded-lg bg-white hover:bg-slate-100 border border-indigo-200 text-indigo-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Làm lại từ đầu</span>
        </button>
      </div>
    </div>
  );
};
