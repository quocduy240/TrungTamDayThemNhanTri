import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, Award, Check, Clock, Copy, Image as ImageIcon, Loader2,
  PlusCircle, Printer, Radar, RefreshCw, Sparkles, X,
} from 'lucide-react';
import type { Student } from '../types';
import { apiRequest } from '../lib/api';
import {
  AWARD_CATALOG, buildManagementRadarSummaryText, matchRemedialPacksForStudent, QUADRANT_META,
  type AwardType, type InterventionTriggerType, type LearningRadarOverviewPayload,
  type QuadrantKey, type RadarQuickFilter, type RemedialKnowledgePack,
  type StudentAwardRecord, type StudentRadarEntry,
} from '../lib/learningRadarEngine';
import { CertificateStudioModal } from './CertificateStudioModal';
import { CreateInterventionModal, LearningInterventionsList } from './LearningInterventionsPanel';
import { RemedialLibraryPanel } from './RemedialLibraryPanel';

const ZaloProgressCardStudio = lazy(() =>
  import('./ZaloProgressCardStudio').then((m) => ({ default: m.ZaloProgressCardStudio })),
);

export interface LearningRadarDashboardProps {
  students: Student[];
  viewerRole: string;
  viewerName?: string;
}

type RadarTab = 'RADAR' | 'INTERVENTIONS' | 'AWARDS' | 'REMEDIAL';

export const LearningRadarDashboard: React.FC<LearningRadarDashboardProps> = ({
  students, viewerRole, viewerName = 'Cô Nguyễn Thị Mẫn',
}) => {
  const [activeTab, setActiveTab] = useState<RadarTab>('RADAR');
  const [data, setData] = useState<LearningRadarOverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [quadrantFilter, setQuadrantFilter] = useState<QuadrantKey | 'ALL'>('ALL');
  const [quickFilter, setQuickFilter] = useState<RadarQuickFilter>('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [zaloStudioOpen, setZaloStudioOpen] = useState(false);
  const [certModalState, setCertModalState] = useState<{
    open: boolean; studentIds?: string[]; awardType?: AwardType; existingAwards?: StudentAwardRecord[];
  }>({ open: false });
  const [newIntvModal, setNewIntvModal] = useState<{
    entry: StudentRadarEntry;
    initialForm: {
      subject: string; triggerType: InterventionTriggerType; weakTopic: string;
      actionPlan: string; remedialPackId: string; assignedTutorName: string;
    };
  } | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await apiRequest<LearningRadarOverviewPayload>('/api/v1/learning-radar/overview'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa tải được dữ liệu Radar Học tập.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadOverview(); }, [loadOverview]);

  const classList = useMemo(
    () => Array.from(new Set((data?.entries || []).map((e) => e.centerClass).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'vi')),
    [data],
  );

  const filteredEntries = useMemo(() => {
    return (data?.entries || [])
      .filter((e) => {
        if (classFilter !== 'ALL' && e.centerClass !== classFilter) return false;
        if (quadrantFilter !== 'ALL' && e.holistic.quadrant !== quadrantFilter) return false;
        if (quickFilter === 'UNDER_5') return e.under5EffortType !== 'NONE';
        if (quickFilter === 'SCORE_DROP') return e.holistic.deltaScore !== null && e.holistic.deltaScore <= -1.0;
        if (quickFilter === 'MISSING_RECITATION') return e.missingHw14d >= 2;
        if (quickFilter === 'RISING_CREATIVE') {
          return e.holistic.isComebackHero || (e.holistic.deltaScore !== null && e.holistic.deltaScore >= 1.0) || e.totalBrightTags30d >= 2 || e.holistic.smartThinkingScore >= 70;
        }
        return true;
      })
      .sort((a, b) => {
        if (quickFilter === 'RISING_CREATIVE') return b.holistic.holisticIndex - a.holistic.holisticIndex;
        const aRisk = a.under5EffortType !== 'NONE' ? 0 : 1;
        const bRisk = b.under5EffortType !== 'NONE' ? 0 : 1;
        return aRisk !== bRisk ? aRisk - bRisk : a.holistic.holisticIndex - b.holistic.holisticIndex;
      });
  }, [data, classFilter, quadrantFilter, quickFilter]);

  function openCreateIntervention(entry: StudentRadarEntry, presetPack?: RemedialKnowledgePack) {
    const matched = matchRemedialPacksForStudent(data?.remedialPacks || [], entry.grade, entry.weakestSubject);
    const chosenPack = presetPack || matched[0];
    const triggerType: InterventionTriggerType =
      entry.under5EffortType !== 'NONE' ? 'UNDER_5'
        : entry.holistic.deltaScore !== null && entry.holistic.deltaScore <= -1.0 ? 'SCORE_DROP'
          : entry.missingHw14d >= 2 ? 'MISSING_RECITATION' : 'MANUAL';
    setNewIntvModal({
      entry,
      initialForm: {
        subject: chosenPack?.subject || entry.weakestSubject || 'Toán',
        triggerType,
        weakTopic: chosenPack?.topicTitle || (entry.under5EffortType === 'TRYING_HARD'
          ? `Em có tinh thần tự học tốt nhưng vướng nền ${entry.weakestSubject} (${entry.weakestScore?.toFixed(1) ?? '<5.0'})`
          : `Hổng kiến thức cơ bản môn ${entry.weakestSubject}`),
        actionPlan: entry.under5EffortType === 'TRYING_HARD'
          ? 'Chia nhỏ mục tiêu theo bước, động viên tinh thần tự học + kèm 25 phút cuối giờ.'
          : 'GV Trả bài kèm 1-1 kiểm tra bài cũ + gọi Zalo phối hợp phụ huynh nhắc nề nếp.',
        remedialPackId: chosenPack?.id || '',
        assignedTutorName: entry.homeroomTeacher || 'Tổ GV Trả bài',
      },
    });
  }

  async function handleCopyManagementSummary() {
    if (!data) return;
    await navigator.clipboard?.writeText(buildManagementRadarSummaryText(data));
    setCopiedSummary(true);
    setNotice('Đã chép bản tin tóm tắt 3 dòng cho Cô Mẫn / nhóm GV.');
    window.setTimeout(() => setCopiedSummary(false), 2500);
  }

  const canDeleteSystem = ['SUPER_ADMIN', 'ADMIN', 'MANAGER'].includes(viewerRole);
  const summary = data?.summary;

  return (
    <section className="space-y-5">
      <div className="bg-gradient-to-r from-slate-950 via-blue-950 to-indigo-950 text-white rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Radar className="w-4 h-4" />
            <span>Thước Đôi Nhân Trí (35% Nền tảng · 30% Tiến bộ · 20% Tự học · 15% Sáng tạo)</span>
          </p>
          <h2 className="text-lg sm:text-xl font-extrabold mt-1">
            Radar Học Tập Toàn Diện · SLA Kèm 48h · 9 Huy Hiệu &amp; Thư Viện Bổ Túc
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyManagementSummary()}
            disabled={!data}
            className="min-h-[42px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedSummary ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
            <span>Copy bản tin 3 dòng</span>
          </button>
          <button
            type="button"
            onClick={() => setCertModalState({ open: true })}
            className="min-h-[42px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Award className="w-4 h-4" />
            <span>Xưởng in Giấy khen</span>
          </button>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="min-h-[42px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* 3 Big KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('RADAR');
            setQuickFilter('UNDER_5');
            setQuadrantFilter('ALL');
          }}
          className="rounded-2xl border border-rose-200 bg-rose-50/70 hover:bg-rose-50 p-4 text-left cursor-pointer"
        >
          <p className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            <span>Học sinh dưới trung bình (&lt; 5.0)</span>
          </p>
          <p className="text-2xl font-black font-mono-num text-rose-950 mt-1">
            {summary?.under5Count ?? 0} <span className="text-xs font-bold text-rose-700">em</span>
          </p>
          <p className="text-[11px] text-rose-700 mt-1">Tách rõ “Đang nỗ lực” vs “Cần kèm nề nếp”</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('INTERVENTIONS')}
          className="rounded-2xl border border-amber-200 bg-amber-50/70 hover:bg-amber-50 p-4 text-left cursor-pointer"
        >
          <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
            <Clock className="w-4 h-4" />
            <span>Phiếu kèm SLA 48h đang mở</span>
          </p>
          <p className="text-2xl font-black font-mono-num text-amber-950 mt-1">
            {summary?.openInterventionsCount ?? 0}
            {(summary?.overdueSlaCount ?? 0) > 0 && (
              <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-rose-600 text-white font-extrabold">
                {summary?.overdueSlaCount} quá hạn
              </span>
            )}
          </p>
          <p className="text-[11px] text-amber-800 mt-1">Phối hợp GV Bộ môn ↔ GV Trả bài ↔ Cô Mẫn</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('RADAR');
            setQuickFilter('RISING_CREATIVE');
            setQuadrantFilter('ALL');
          }}
          className="rounded-2xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-50 p-4 text-left cursor-pointer"
        >
          <p className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            <span>Ngôi sao Tiến bộ &amp; Điểm sáng</span>
          </p>
          <p className="text-2xl font-black font-mono-num text-emerald-950 mt-1">
            {summary?.risingStarCount ?? 0} <span className="text-xs font-bold text-emerald-700">em</span>
          </p>
          <p className="text-[11px] text-emerald-700 mt-1">Vượt ngưỡng &lt;5.0→≥5.5, Δ≥+1.0, tự học &amp; sáng tạo</p>
        </button>
      </div>

      {/* 4 Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            { id: 'RADAR', label: '1. Cảnh báo & 4 Góc phần tư' },
            { id: 'INTERVENTIONS', label: `2. Phiếu kèm SLA 48h (${summary?.openInterventionsCount ?? 0})` },
            { id: 'AWARDS', label: `3. Khen thưởng & Giấy khen (${data?.awards.length ?? 0})` },
            { id: 'REMEDIAL', label: `4. Thư viện bổ túc (${data?.remedialPacks.length ?? 0})` },
          ] as Array<{ id: RadarTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`min-h-[42px] px-4 rounded-xl text-xs font-extrabold border cursor-pointer ${
              activeTab === t.id
                ? 'bg-blue-950 text-white border-blue-950'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}
      {loading && !data && (
        <div className="p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Đang tổng hợp Radar Thước Đôi Nhân Trí...
        </div>
      )}

      {activeTab === 'RADAR' && data && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(['Q1_EXCEL_GROW', 'Q2_RISING_EFFORT', 'Q3_HIGH_STAGNANT', 'Q4_PRIORITY_SUPPORT'] as QuadrantKey[]).map(
              (qKey) => {
                const meta = QUADRANT_META[qKey];
                const toneClasses =
                  meta.tone === 'emerald'
                    ? 'border-emerald-200 bg-emerald-50/60 text-emerald-950'
                    : meta.tone === 'sky'
                      ? 'border-sky-200 bg-sky-50/60 text-sky-950'
                      : meta.tone === 'amber'
                        ? 'border-amber-200 bg-amber-50/60 text-amber-950'
                        : 'border-rose-200 bg-rose-50/60 text-rose-950';
                return (
                  <button
                    key={qKey}
                    type="button"
                    onClick={() => setQuadrantFilter(quadrantFilter === qKey ? 'ALL' : qKey)}
                    className={`p-3.5 rounded-2xl border text-left cursor-pointer ${toneClasses} ${
                      quadrantFilter === qKey ? 'ring-2 ring-blue-900 shadow-sm' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold">{meta.label}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/90 font-mono-num text-xs font-black text-slate-900">
                        {data.summary.quadrantCounts[qKey] || 0} em
                      </span>
                    </div>
                    <p className="text-[11px] opacity-85 mt-1">{meta.actionHint}</p>
                  </button>
                );
              },
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'ALL', label: `Tất cả (${data.entries.length})` },
                { id: 'UNDER_5', label: `Dưới 5.0 (${data.summary.under5Count})` },
                { id: 'SCORE_DROP', label: `Rơi điểm Δ≤-1.0 (${data.summary.scoreDropCount})` },
                { id: 'MISSING_RECITATION', label: `Nợ trả bài ≥2 buổi (${data.summary.missingRecitationCount})` },
                { id: 'RISING_CREATIVE', label: `Tiến bộ & Sáng tạo (${data.summary.risingStarCount})` },
              ] as Array<{ id: RadarQuickFilter; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setQuickFilter(f.id)}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  quickFilter === f.id
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
            <select
              aria-label="Lọc theo lớp"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 ml-auto"
            >
              <option value="ALL">Mọi lớp TT</option>
              {classList.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {filteredEntries.map((entry) => (
              <div key={entry.studentId} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-extrabold text-slate-950">{entry.fullName}</h4>
                      <span className="text-[11px] font-mono-num font-bold text-slate-500">{entry.centerClass}</span>
                      {entry.under5EffortType === 'TRYING_HARD' && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-900 text-[10px] font-extrabold">
                          Đang nỗ lực · Cần gỡ nút thắt
                        </span>
                      )}
                      {entry.under5EffortType === 'HABIT_SUPPORT' && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-900 text-[10px] font-extrabold">
                          &lt;5.0 · Cần kèm nề nếp + PH
                        </span>
                      )}
                      {entry.holistic.isComebackHero && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-extrabold">
                          Vượt ngưỡng!
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {QUADRANT_META[entry.holistic.quadrant].shortLabel} · Điểm:{' '}
                      <b className="text-slate-900 font-mono-num">
                        {entry.holistic.latestScore !== null ? entry.holistic.latestScore.toFixed(1) : 'Chưa có'}
                      </b>
                      {entry.holistic.deltaScore !== null && (
                        <span className={`ml-1.5 font-mono-num font-extrabold ${entry.holistic.deltaScore >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          ({entry.holistic.deltaScore >= 0 ? '+' : ''}{entry.holistic.deltaScore.toFixed(1)}đ)
                        </span>
                      )}
                      {entry.missingHw14d >= 2 && (
                        <span className="ml-2 text-rose-700 font-bold">· Nợ trả bài: {entry.missingHw14d} buổi</span>
                      )}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-bold uppercase text-slate-500">Thước Đôi</div>
                    <div className="text-lg font-black font-mono-num text-blue-950">{entry.holistic.holisticIndex}</div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-center">
                  {[
                    { label: 'Nền 35%', val: entry.holistic.masteryScore },
                    { label: 'Tiến 30%', val: entry.holistic.personalGrowthScore },
                    { label: 'Tự học 20%', val: entry.holistic.selfLearningScore },
                    { label: 'Sáng tạo 15%', val: entry.holistic.smartThinkingScore },
                  ].map((p) => (
                    <div key={p.label} className="rounded-lg bg-slate-50 border border-slate-200 px-1.5 py-1">
                      <div className="text-[10px] text-slate-500">{p.label}</div>
                      <div className="text-xs font-black font-mono-num text-slate-900">{p.val}</div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openCreateIntervention(entry)}
                    className="min-h-[38px] px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>{entry.openInterventionsCount > 0 ? `Phiếu kèm (${entry.openInterventionsCount})` : 'Tạo phiếu SLA 48h'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCertModalState({
                        open: true,
                        studentIds: [entry.studentId],
                        awardType: entry.suggestedAwards[0]?.awardType || 'MOST_IMPROVED',
                      })
                    }
                    className="min-h-[38px] px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>Trao Giấy khen</span>
                  </button>
                  {entry.suggestedAwards[0] && (
                    <span className="text-[11px] font-semibold text-emerald-800 ml-auto truncate max-w-[180px]">
                      Gợi ý: {entry.suggestedAwards[0].title}
                    </span>
                  )}
                </div>
              </div>
            ))}
            {filteredEntries.length === 0 && (
              <div className="col-span-full p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-2xl">
                Không có học sinh nào khớp bộ lọc đang chọn.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'INTERVENTIONS' && data && (
        <LearningInterventionsList
          interventions={data.interventions}
          remedialPacks={data.remedialPacks}
          onError={setError}
          onUpdated={async (msg) => {
            setNotice(msg);
            await loadOverview();
          }}
        />
      )}

      {activeTab === 'AWARDS' && data && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50/70 border border-amber-200 rounded-2xl p-4">
            <div>
              <h3 className="text-sm font-extrabold text-amber-950">Gợi ý Vinh danh 9 Huy hiệu &amp; Gửi Thẻ ảnh Zalo</h3>
              <p className="text-xs text-amber-800 mt-0.5">
                Phát hiện {data.entries.filter((e) => e.suggestedAwards.length > 0).length} học sinh có điểm sáng tự học, tiến bộ vượt ngưỡng hoặc sáng tạo.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setZaloStudioOpen((v) => !v)}
                className="min-h-[42px] px-3.5 rounded-xl border border-blue-900 bg-white hover:bg-blue-50 text-blue-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>{zaloStudioOpen ? 'Ẩn Thẻ ảnh Zalo' : 'Mở Thẻ ảnh Zalo (Phase 7)'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCertModalState({ open: true })}
                className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>In Giấy khen hàng loạt</span>
              </button>
            </div>
          </div>

          {zaloStudioOpen && (
            <div className="rounded-2xl border border-blue-200 bg-white p-3">
              <Suspense fallback={<div className="p-6 text-center text-xs text-slate-500">Đang mở Xưởng Thẻ ảnh Zalo...</div>}>
                <ZaloProgressCardStudio students={students} />
              </Suspense>
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
              Lịch sử Giấy khen đã phát hành ({data.awards.length})
            </h4>
            {data.awards.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-2xl">
                Chưa có giấy khen nào được lưu. Bấm “In Giấy khen hàng loạt” để phát hành đợt đầu tiên.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {data.awards.map((aw) => {
                  const meta = AWARD_CATALOG.find((a) => a.type === aw.awardType);
                  return (
                    <div key={aw.id} className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold">
                            {meta?.badgeTag || aw.awardType}
                          </span>
                          <span className="text-xs font-extrabold text-slate-950">{aw.studentName}</span>
                          <span className="text-[11px] text-slate-500">{aw.centerClass}</span>
                        </div>
                        <p className="text-xs font-bold text-blue-950">{aw.title} · {aw.periodLabel}</p>
                        <p className="text-[11px] text-slate-600 line-clamp-2">{aw.reasonText}</p>
                        <p className="text-[10px] font-mono-num text-slate-500">
                          Mã: {aw.awardCode} · Thước Đôi {aw.holisticIndex}/100 (Nền {aw.masteryScore} · Tiến {aw.growthScore} · Tự học {aw.selfLearningScore} · Sáng tạo {aw.smartThinkingScore})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCertModalState({ open: true, studentIds: [aw.studentId], awardType: aw.awardType, existingAwards: [aw] })
                        }
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>In lại</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'REMEDIAL' && data && (
        <RemedialLibraryPanel
          packs={data.remedialPacks}
          canDeleteSystem={canDeleteSystem}
          onPacksChanged={loadOverview}
          onSelectPackForIntervention={(pack) => {
            const target = data.entries.find((e) => e.under5EffortType !== 'NONE') || data.entries[0];
            if (target) openCreateIntervention(target, pack);
          }}
        />
      )}

      {newIntvModal && data && (
        <CreateInterventionModal
          entry={newIntvModal.entry}
          remedialPacks={data.remedialPacks}
          initialForm={newIntvModal.initialForm}
          onClose={() => setNewIntvModal(null)}
          onError={setError}
          onCreated={async (msg) => {
            setNotice(msg);
            await loadOverview();
          }}
        />
      )}

      {certModalState.open && data && (
        <CertificateStudioModal
          open
          entries={data.entries}
          initialStudentIds={certModalState.studentIds}
          initialAwardType={certModalState.awardType}
          existingAwardsToPrint={certModalState.existingAwards}
          defaultIssuerName={viewerName}
          onClose={() => setCertModalState({ open: false })}
          onAwardsIssued={loadOverview}
        />
      )}
    </section>
  );
};
