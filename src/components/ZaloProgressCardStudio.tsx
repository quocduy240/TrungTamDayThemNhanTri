import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, ClipboardCopy, Copy, Download, Image as ImageIcon, MessageSquareText, RefreshCw, RotateCcw, Sparkles } from 'lucide-react';
import type { Student } from '../types';
import { apiRequest } from '../lib/api';
import { QUICK_COMMENT_TAGS } from '../lib/lifecycleEngine';
import { buildZaloProgressMessage, formatPeriodDisplayLabel, getCurrentIsoWeekPeriodKey, getCurrentMonthPeriodKey, PROGRESS_CARD_THEMES, PROGRESS_CARD_TONE_OPTIONS, type ProgressCardDispatchRecord, type ProgressCardSummary, type ProgressCardThemeId, type ProgressCardTone } from '../lib/progressCardFormatter';
import { dataUrlToPngBlob, renderProgressCardPng, triggerProgressCardDownload } from '../lib/progressCardRenderer';

export interface ZaloProgressCardStudioProps {
  students: Student[];
}

type DispatchFilter = 'ALL' | 'UNSENT' | 'SENT';

export const ZaloProgressCardStudio: React.FC<ZaloProgressCardStudioProps> = ({ students }) => {
  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'ACTIVE').sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi')),
    [students],
  );
  const classList = useMemo(
    () => Array.from(new Set(activeStudents.map((s) => s.centerClass).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'vi')),
    [activeStudents],
  );

  const monthKey = useMemo(() => getCurrentMonthPeriodKey(), []);
  const weekKey = useMemo(() => getCurrentIsoWeekPeriodKey(), []);

  const [periodKey, setPeriodKey] = useState<string>(monthKey);
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<DispatchFilter>('ALL');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => activeStudents[0]?.id || '');

  const [dispatches, setDispatches] = useState<Record<string, ProgressCardDispatchRecord>>({});
  const [loadingDispatches, setLoadingDispatches] = useState(false);

  const summaryCacheRef = useRef<Map<string, ProgressCardSummary>>(new Map());
  const [summary, setSummary] = useState<ProgressCardSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);

  const [themeId, setThemeId] = useState<ProgressCardThemeId>('NHANTRI_NAVY');
  const [tone, setTone] = useState<ProgressCardTone>('WARM_CO_MAN');
  const [customNote, setCustomNote] = useState<string>('');

  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [savingDispatch, setSavingDispatch] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const showToast = useCallback((ok: boolean, text: string) => {
    setToast({ ok, text });
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  const loadDispatches = useCallback(async (targetPeriod: string) => {
    setLoadingDispatches(true);
    try {
      const res = await apiRequest<{ ok: boolean; dispatches: ProgressCardDispatchRecord[] }>(
        `/api/v1/progress-cards/dispatches?periodKey=${encodeURIComponent(targetPeriod)}`,
      );
      const next: Record<string, ProgressCardDispatchRecord> = {};
      for (const d of res.dispatches || []) next[d.studentId] = d;
      setDispatches(next);
    } catch {
      setDispatches({});
    } finally {
      setLoadingDispatches(false);
    }
  }, []);

  useEffect(() => {
    void loadDispatches(periodKey);
  }, [periodKey, loadDispatches]);

  const classStudents = useMemo(
    () => activeStudents.filter((s) => classFilter === 'ALL' || s.centerClass === classFilter),
    [activeStudents, classFilter],
  );

  const filteredStudents = useMemo(() => {
    return classStudents.filter((s) => {
      const isSent = Boolean(dispatches[s.id]);
      if (statusFilter === 'SENT') return isSent;
      if (statusFilter === 'UNSENT') return !isSent;
      return true;
    });
  }, [classStudents, dispatches, statusFilter]);

  const sentInClassCount = useMemo(
    () => classStudents.filter((s) => Boolean(dispatches[s.id])).length,
    [classStudents, dispatches],
  );
  const progressPct =
    classStudents.length > 0 ? Math.round((sentInClassCount / classStudents.length) * 100) : 0;

  useEffect(() => {
    if (filteredStudents.length === 0) return;
    if (!filteredStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(filteredStudents[0].id);
    }
  }, [filteredStudents, selectedStudentId]);

  useEffect(() => {
    if (!selectedStudentId) {
      setSummary(null);
      return;
    }
    const cacheKey = `${selectedStudentId}|${periodKey}`;
    const cached = summaryCacheRef.current.get(cacheKey);
    if (cached) {
      setSummary(cached);
      setThemeId(cached.dispatch?.themeId || cached.suggestedTheme);
      setCustomNote(cached.dispatch?.customNote || cached.autoComment);
      return;
    }

    let alive = true;
    setLoadingSummary(true);
    void apiRequest<{ ok: boolean; summary: ProgressCardSummary }>(
      `/api/v1/progress-cards/summary?studentId=${encodeURIComponent(selectedStudentId)}&periodKey=${encodeURIComponent(periodKey)}`,
    )
      .then((res) => {
        if (!alive || !res.summary) return;
        summaryCacheRef.current.set(cacheKey, res.summary);
        setSummary(res.summary);
        setThemeId(res.summary.dispatch?.themeId || res.summary.suggestedTheme);
        setCustomNote(res.summary.dispatch?.customNote || res.summary.autoComment);
      })
      .catch((err) => {
        if (!alive) return;
        showToast(false, err instanceof Error ? err.message : 'Không thể tải dữ liệu thẻ học tập.');
      })
      .finally(() => {
        if (alive) setLoadingSummary(false);
      });

    return () => {
      alive = false;
    };
  }, [selectedStudentId, periodKey, showToast]);

  useEffect(() => {
    if (!summary) {
      setPreviewUrl('');
      return;
    }
    let alive = true;
    setRendering(true);
    const timer = window.setTimeout(() => {
      void renderProgressCardPng({ summary, themeId, customNote })
        .then((res) => {
          if (alive) setPreviewUrl(res.dataUrl);
        })
        .catch(() => {
          if (alive) setPreviewUrl('');
        })
        .finally(() => {
          if (alive) setRendering(false);
        });
    }, 60);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [summary, themeId, customNote]);

  const zaloMessage = useMemo(
    () => (summary ? buildZaloProgressMessage(summary, customNote, tone) : ''),
    [summary, customNote, tone],
  );

  const fileName = summary
    ? `BaoCao_${summary.studentCode || summary.studentId}_${periodKey}.png`
    : `BaoCao_${periodKey}.png`;

  async function handleCopyImagePng() {
    if (!previewUrl) return;
    try {
      const blob = await dataUrlToPngBlob(previewUrl);
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast(true, 'Đã copy ảnh PNG vào bộ nhớ tạm — bấm Ctrl+V hoặc Dán thẳng vào Zalo!');
        return;
      }
      triggerProgressCardDownload(previewUrl, fileName);
      showToast(true, 'Trình duyệt di động chưa hỗ trợ copy ảnh trực tiếp — đã tự tải ảnh PNG về máy.');
    } catch {
      triggerProgressCardDownload(previewUrl, fileName);
      showToast(true, 'Đã tải ảnh PNG về máy để gửi qua Zalo.');
    }
  }

  async function handleCopyZaloText() {
    if (!zaloMessage) return;
    try {
      await navigator.clipboard.writeText(zaloMessage);
      setCopiedMsg(true);
      showToast(true, 'Đã copy lời nhắn Zalo kèm link Sổ liên lạc!');
      window.setTimeout(() => setCopiedMsg(false), 2200);
    } catch {
      showToast(false, 'Không thể copy tự động — vui lòng bôi đen khung lời nhắn bên dưới.');
    }
  }

  async function handleMarkSentAndNext() {
    if (!summary) return;
    setSavingDispatch(true);
    try {
      const res = await apiRequest<{ ok: boolean; dispatch: ProgressCardDispatchRecord }>(
        '/api/v1/progress-cards/dispatches',
        {
          method: 'POST',
          body: JSON.stringify({
            studentId: summary.studentId,
            periodKey,
            themeId,
            customNote,
            channel: 'ZALO_MANUAL',
          }),
        },
      );
      const saved = res.dispatch;
      const nextDispatches = { ...dispatches, [summary.studentId]: saved };
      setDispatches(nextDispatches);
      summaryCacheRef.current.set(`${summary.studentId}|${periodKey}`, { ...summary, dispatch: saved });

      const currentIdx = classStudents.findIndex((s) => s.id === summary.studentId);
      const nextUnsent =
        classStudents.slice(currentIdx + 1).find((s) => !nextDispatches[s.id]) ||
        classStudents.find((s) => !nextDispatches[s.id]);

      if (nextUnsent) {
        setSelectedStudentId(nextUnsent.id);
        showToast(true, `Đã đánh dấu gửi cho ${summary.fullName} → chuyển sang ${nextUnsent.fullName}.`);
      } else {
        showToast(true, `Hoàn tất! Đã gửi thẻ báo cáo cho toàn bộ lớp (${classStudents.length}/${classStudents.length} em).`);
      }
    } catch (err) {
      showToast(false, err instanceof Error ? err.message : 'Không thể lưu trạng thái đã gửi.');
    } finally {
      setSavingDispatch(false);
    }
  }

  function appendQuickTag(tag: string) {
    setCustomNote((prev) => {
      const clean = prev.trim();
      if (clean.includes(tag)) return prev;
      return clean ? `${clean} ${tag}.`.slice(0, 400) : `${tag}.`;
    });
  }

  return (
    <div className="space-y-4">
      <div className="bg-slate-950 text-white rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Zalo Progress Card Studio · PNG 1080×1350px · 100% Zero-LLM</span>
          </p>
          <h2 className="text-base sm:text-lg font-extrabold">
            Tạo Thẻ Ảnh Báo Cáo Học Tập &amp; Gửi Nhanh Zalo Cả Lớp
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {[
            { key: monthKey, label: `Tháng này (${formatPeriodDisplayLabel(monthKey)})` },
            { key: weekKey, label: `Tuần này (${formatPeriodDisplayLabel(weekKey)})` },
          ].map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriodKey(p.key)}
              className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                periodKey === p.key
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold flex items-center gap-2 ${
            toast.ok
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                Tiến độ gửi · {formatPeriodDisplayLabel(periodKey)}
              </p>
              <span className="text-xs font-mono-num font-extrabold text-blue-900">
                Đã gửi {sentInClassCount}/{classStudents.length} em ({progressPct}%)
              </span>
            </div>
            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                aria-label="Lọc theo lớp trung tâm"
                className="min-h-[42px] px-3 text-xs font-bold border border-slate-300 rounded-xl bg-slate-50"
              >
                <option value="ALL">Tất cả lớp ({activeStudents.length} HS)</option>
                {classList.map((cls) => (
                  <option key={cls} value={cls}>
                    Lớp {cls}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl">
                {(
                  [
                    ['ALL', 'Tất cả'],
                    ['UNSENT', 'Chưa gửi'],
                    ['SENT', 'Đã gửi'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setStatusFilter(id)}
                    className={`min-h-[34px] rounded-lg text-[11px] font-bold cursor-pointer ${
                      statusFilter === id ? 'bg-white text-blue-950 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
              {loadingDispatches ? (
                <div className="p-4 text-center text-xs text-slate-500">Đang tải danh sách lớp...</div>
              ) : filteredStudents.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Không có học sinh nào khớp bộ lọc hiện tại.
                </div>
              ) : (
                filteredStudents.map((st) => {
                  const isSent = Boolean(dispatches[st.id]);
                  const isActive = st.id === selectedStudentId;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedStudentId(st.id)}
                      className={`w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                        isActive ? 'bg-blue-50 border-l-4 border-l-blue-900' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 truncate">{st.fullName}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {st.code} · {st.centerClass} · {st.schoolClass || `Khối ${st.grade}`}
                        </p>
                      </div>
                      {isSent ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold shrink-0">
                          <Check className="w-3 h-3" />
                          Đã gửi
                        </span>
                      ) : (
                        <span className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold shrink-0">
                          Chờ gửi
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                Nhận xét GVCN trên ảnh &amp; Zalo
              </label>
              {summary && (
                <button
                  type="button"
                  onClick={() => setCustomNote(summary.autoComment)}
                  className="text-[11px] font-bold text-blue-900 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Gợi ý tự động
                </button>
              )}
            </div>
            <textarea
              rows={3}
              maxLength={400}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Nhập nhận xét ngắn cho phụ huynh..."
              className="w-full p-3 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
            />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_COMMENT_TAGS.slice(0, 5).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => appendQuickTag(tag)}
                  className="min-h-[32px] px-2.5 rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-950 text-slate-700 border border-slate-200 text-[11px] font-semibold cursor-pointer"
                >
                  + {tag}
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                Mẫu giao diện thẻ ảnh (4 chủ đề)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {PROGRESS_CARD_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemeId(t.id)}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      themeId === t.id
                        ? 'border-blue-900 ring-2 ring-blue-900/20 bg-blue-50/40'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div
                      className="h-4 rounded mb-1.5 flex items-center justify-between px-1.5"
                      style={{ backgroundColor: t.swatchPrimary }}
                    >
                      <span className="w-7 h-1.5 rounded-full" style={{ backgroundColor: t.swatchAccent }} />
                      <span className="w-2 h-2 rounded-full bg-white/80" />
                    </div>
                    <p className="text-[11px] font-extrabold text-slate-900">{t.name}</p>
                    <p className="text-[10px] text-slate-500 line-clamp-1">{t.tagline}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                Giọng văn lời nhắn Zalo
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {PROGRESS_CARD_TONE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTone(opt.id)}
                    className={`min-h-[40px] px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                      tone === opt.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-blue-900" />
              <h3 className="text-sm font-extrabold text-slate-950">
                {summary ? `${summary.fullName} · ${summary.periodLabel}` : 'Xem trước Thẻ Báo Cáo'}
              </h3>
            </div>
            <button
              type="button"
              disabled={!previewUrl}
              onClick={() => previewUrl && triggerProgressCardDownload(previewUrl, fileName)}
              className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Tải ảnh PNG</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-7 bg-slate-100 rounded-2xl p-3 flex items-center justify-center">
              {loadingSummary || (rendering && !previewUrl) ? (
                <div className="w-full aspect-[4/5] rounded-xl bg-white border border-slate-200 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="w-5 h-5 animate-spin text-blue-900" />
                  <span>Đang dựng thẻ báo cáo 1080×1350px...</span>
                </div>
              ) : previewUrl ? (
                <img
                  src={previewUrl}
                  alt={summary ? `Thẻ báo cáo học tập của ${summary.fullName}` : 'Thẻ báo cáo học tập'}
                  className="w-full max-w-[380px] aspect-[4/5] rounded-xl shadow-md border border-slate-200 object-contain bg-white"
                />
              ) : (
                <div className="w-full aspect-[4/5] rounded-xl bg-white border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-500 p-4 text-center">
                  Chọn 1 học sinh bên trái để dựng thẻ ảnh báo cáo Zalo.
                </div>
              )}
            </div>

            <div className="md:col-span-5 space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <p className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                  <MessageSquareText className="w-3.5 h-3.5 text-blue-900" />
                  <span>Lời nhắn gửi kèm ảnh Zalo</span>
                </p>
                <pre className="text-[11px] text-slate-800 whitespace-pre-wrap font-sans leading-relaxed max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-lg p-2.5">
                  {zaloMessage || 'Chọn học sinh để tạo lời nhắn Zalo.'}
                </pre>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={!previewUrl}
                  onClick={() => void handleCopyImagePng()}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  <ClipboardCopy className="w-4 h-4" />
                  <span>1. Copy Ảnh (Dán thẳng Zalo)</span>
                </button>

                <button
                  type="button"
                  disabled={!zaloMessage}
                  onClick={() => void handleCopyZaloText()}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  <Copy className="w-4 h-4" />
                  <span>{copiedMsg ? 'Đã Copy Lời Nhắn!' : '2. Copy Lời Nhắn Zalo'}</span>
                </button>

                <button
                  type="button"
                  disabled={!summary || savingDispatch}
                  onClick={() => void handleMarkSentAndNext()}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{savingDispatch ? 'Đang lưu...' : '3. Đánh dấu Đã gửi & Sang em kế tiếp'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
