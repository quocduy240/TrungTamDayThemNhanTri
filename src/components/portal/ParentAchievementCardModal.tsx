import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, ClipboardCopy, Download, RefreshCw, Sparkles, X } from 'lucide-react';
import type { Student } from '../../types';
import { apiRequest } from '../../lib/api';
import {
  formatPeriodDisplayLabel,
  getCurrentIsoWeekPeriodKey,
  getCurrentMonthPeriodKey,
  PROGRESS_CARD_THEMES,
  type ProgressCardSummary,
  type ProgressCardThemeId,
} from '../../lib/progressCardFormatter';
import {
  dataUrlToPngBlob,
  renderProgressCardPng,
  triggerProgressCardDownload,
} from '../../lib/progressCardRenderer';

export interface ParentAchievementCardModalProps {
  open: boolean;
  student: Student;
  onClose: () => void;
}

export const ParentAchievementCardModal: React.FC<ParentAchievementCardModalProps> = ({
  open,
  student,
  onClose,
}) => {
  const monthKey = useMemo(() => getCurrentMonthPeriodKey(), []);
  const weekKey = useMemo(() => getCurrentIsoWeekPeriodKey(), []);
  const [periodKey, setPeriodKey] = useState<string>(monthKey);
  const [summary, setSummary] = useState<ProgressCardSummary | null>(null);
  const [themeId, setThemeId] = useState<ProgressCardThemeId>('CELEBRATION_GOLD');
  const [loading, setLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setFeedback('');
    void apiRequest<{ ok: boolean; summary: ProgressCardSummary }>(
      `/api/v1/progress-cards/summary?studentId=${encodeURIComponent(student.id)}&periodKey=${encodeURIComponent(periodKey)}`,
    )
      .then((res) => {
        if (!alive || !res.summary) return;
        setSummary(res.summary);
        setThemeId(
          res.summary.suggestedTheme === 'CELEBRATION_GOLD' ? 'CELEBRATION_GOLD' : 'NHANTRI_NAVY',
        );
      })
      .catch((err) => {
        if (alive) setFeedback(err instanceof Error ? err.message : 'Không thể tải dữ liệu ảnh thành tích.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, student.id, periodKey]);

  useEffect(() => {
    if (!open || !summary) {
      setPreviewUrl('');
      return;
    }
    let alive = true;
    void renderProgressCardPng({ summary, themeId }).then((res) => {
      if (alive) setPreviewUrl(res.dataUrl);
    });
    return () => {
      alive = false;
    };
  }, [open, summary, themeId]);

  if (!open) return null;

  const fileName = `ThanhTich_${student.code || 'HS'}_${periodKey}.png`;

  async function handleCopyImage() {
    if (!previewUrl) return;
    try {
      const blob = await dataUrlToPngBlob(previewUrl);
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setFeedback('Đã copy ảnh thành tích — Quý Phụ huynh có thể dán trực tiếp lên Zalo hoặc Facebook!');
        return;
      }
      triggerProgressCardDownload(previewUrl, fileName);
      setFeedback('Đã tải ảnh PNG về máy để chia sẻ lên Zalo / Facebook.');
    } catch {
      triggerProgressCardDownload(previewUrl, fileName);
      setFeedback('Đã tải ảnh PNG về máy để chia sẻ lên Zalo / Facebook.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tải ảnh thành tích học tập của con"
    >
      <div className="w-full max-w-2xl max-h-[94dvh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        <div className="bg-slate-950 text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Thẻ ảnh thành tích học tập · Chuẩn Zalo &amp; Facebook</span>
            </p>
            <h3 className="text-base font-extrabold truncate flex items-center gap-2 mt-0.5">
              <Award className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{student.fullName} ({student.centerClass})</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ ảnh thành tích"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {[
                { key: monthKey, label: formatPeriodDisplayLabel(monthKey) },
                { key: weekKey, label: formatPeriodDisplayLabel(weekKey) },
              ].map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPeriodKey(p.key)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                    periodKey === p.key
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {PROGRESS_CARD_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                    themeId === t.id
                      ? 'border-blue-900 bg-blue-50 text-blue-950'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.swatchPrimary }} />
                  <span>{t.name}</span>
                </button>
              ))}
            </div>
          </div>

          {feedback && (
            <div className="rounded-xl px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          <div className="bg-slate-100 rounded-2xl p-3 flex justify-center">
            {loading || !previewUrl ? (
              <div className="w-[300px] sm:w-[340px] aspect-[4/5] rounded-xl bg-white border border-slate-200 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                <RefreshCw className="w-5 h-5 animate-spin text-blue-900" />
                <span>Đang tạo ảnh thành tích cho con...</span>
              </div>
            ) : (
              <img
                src={previewUrl}
                alt={`Ảnh thành tích học tập của ${student.fullName}`}
                className="w-[300px] sm:w-[360px] aspect-[4/5] rounded-xl shadow-md border border-slate-200 bg-white object-contain"
              />
            )}
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={!previewUrl}
            onClick={() => void handleCopyImage()}
            className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <ClipboardCopy className="w-4 h-4 text-blue-900" />
            <span>Copy ảnh gửi Zalo/FB</span>
          </button>
          <button
            type="button"
            disabled={!previewUrl}
            onClick={() => {
              if (!previewUrl) return;
              triggerProgressCardDownload(previewUrl, fileName);
              setFeedback('Đã lưu ảnh thành tích PNG về máy!');
            }}
            className="flex-1 sm:flex-initial min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            <span>Tải ảnh thành tích (.png)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
