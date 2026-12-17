import React, { useState } from 'react';
import { BookOpen, CheckCircle2, PhoneCall, TrendingDown, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  isInterventionOverdue,
  type InterventionTriggerType,
  type LearningInterventionRecord,
  type RemedialKnowledgePack,
  type StudentRadarEntry,
} from '../lib/learningRadarEngine';

export interface LearningInterventionsListProps {
  interventions: LearningInterventionRecord[];
  remedialPacks: RemedialKnowledgePack[];
  onUpdated: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

export const LearningInterventionsList: React.FC<LearningInterventionsListProps> = ({
  interventions,
  remedialPacks,
  onUpdated,
  onError,
}) => {
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [resolveScores, setResolveScores] = useState<Record<string, string>>({});

  async function patchIntervention(
    inv: LearningInterventionRecord,
    patch: Record<string, unknown>,
  ) {
    setUpdatingId(inv.id);
    onError('');
    try {
      await apiRequest(`/api/v1/learning-radar/interventions/${encodeURIComponent(inv.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await onUpdated(`Đã cập nhật phiếu kèm em ${inv.studentName}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không cập nhật được phiếu kèm.');
    } finally {
      setUpdatingId(null);
    }
  }

  if (interventions.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-2xl">
        Chưa có phiếu kèm cặp nào. Chọn học sinh ở Tab 1 để tạo phiếu SLA 48h.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {interventions.map((inv) => {
        const overdue = isInterventionOverdue(inv);
        const busy = updatingId === inv.id;
        const linkedPack = remedialPacks.find((p) => p.id === inv.remedialPackId);
        return (
          <div
            key={inv.id}
            className={`rounded-2xl border p-4 space-y-2.5 bg-white ${
              overdue ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-extrabold text-slate-950">{inv.studentName}</span>
                  <span className="text-xs font-mono-num text-slate-600">
                    {inv.centerClass} · {inv.subject}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      inv.status === 'RESOLVED'
                        ? 'bg-emerald-100 text-emerald-900'
                        : inv.status === 'IN_PROGRESS'
                          ? 'bg-sky-100 text-sky-900'
                          : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {inv.status === 'RESOLVED'
                      ? 'Đã hoàn tất'
                      : inv.status === 'IN_PROGRESS'
                        ? 'Đang kèm'
                        : 'Mới mở'}
                  </span>
                  {overdue && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold">
                      Quá hạn SLA 48h
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-700 mt-1">
                  <b>Lỗ hổng:</b> {inv.weakTopic || 'Cần củng cố nền tảng'}
                </p>
                {inv.actionPlan && (
                  <p className="text-xs text-slate-600">
                    <b>Phương án:</b> {inv.actionPlan}
                  </p>
                )}
                {linkedPack && (
                  <p className="text-[11px] font-bold text-indigo-800 mt-1 flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5" />
                    Gói bổ túc gắn kèm: {linkedPack.topicTitle} ({linkedPack.durationMinutes}p)
                  </p>
                )}
              </div>
              <div className="text-right text-[11px] text-slate-500">
                <div>
                  Phụ trách: <b className="text-slate-800">{inv.assignedTutorName}</b>
                </div>
                {inv.latestScore !== null && (
                  <div>
                    Điểm lúc mở: <b className="font-mono-num text-rose-700">{inv.latestScore}</b>
                  </div>
                )}
                {inv.resolvedScore !== null && (
                  <div>
                    Điểm sau kèm: <b className="font-mono-num text-emerald-700">{inv.resolvedScore}</b>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              {inv.status === 'OPEN' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void patchIntervention(inv, { status: 'IN_PROGRESS' })}
                  className="min-h-[38px] px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
                >
                  Nhận kèm (Đang xử lý)
                </button>
              )}
              {!inv.parentContactedAt ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void patchIntervention(inv, { markParentContacted: true })}
                  className="min-h-[38px] px-3 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  Đã báo Phụ huynh
                </button>
              ) : (
                <span className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Đã liên hệ PH ({new Date(inv.parentContactedAt).toLocaleDateString('vi-VN')})
                </span>
              )}
              {inv.status !== 'RESOLVED' && (
                <div className="flex items-center gap-1.5 ml-auto">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    placeholder="Điểm mới"
                    value={resolveScores[inv.id] || ''}
                    onChange={(e) =>
                      setResolveScores((prev) => ({ ...prev, [inv.id]: e.target.value }))
                    }
                    className="w-24 min-h-[38px] px-2.5 rounded-xl border border-slate-300 text-xs font-mono-num"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void patchIntervention(inv, {
                        status: 'RESOLVED',
                        resolvedScore: resolveScores[inv.id] ? Number(resolveScores[inv.id]) : null,
                      })
                    }
                    className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Đóng phiếu (Đã đạt)
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export interface CreateInterventionModalProps {
  entry: StudentRadarEntry;
  remedialPacks: RemedialKnowledgePack[];
  initialForm: {
    subject: string;
    triggerType: InterventionTriggerType;
    weakTopic: string;
    actionPlan: string;
    remedialPackId: string;
    assignedTutorName: string;
  };
  onClose: () => void;
  onCreated: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

export const CreateInterventionModal: React.FC<CreateInterventionModalProps> = ({
  entry,
  remedialPacks,
  initialForm,
  onClose,
  onCreated,
  onError,
}) => {
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    onError('');
    try {
      await apiRequest('/api/v1/learning-radar/interventions', {
        method: 'POST',
        body: JSON.stringify({
          studentId: entry.studentId,
          subject: form.subject,
          triggerType: form.triggerType,
          baselineScore: entry.holistic.baselineScore,
          latestScore: entry.holistic.latestScore,
          deltaScore: entry.holistic.deltaScore,
          weakTopic: form.weakTopic,
          actionPlan: form.actionPlan,
          remedialPackId: form.remedialPackId,
          assignedTutorName: form.assignedTutorName,
        }),
      });
      await onCreated(`Đã tạo phiếu kèm SLA 48h cho em ${entry.fullName}.`);
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Chưa tạo được phiếu kèm.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3.5"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-extrabold uppercase text-rose-700 flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5" />
              Phiếu kèm cặp SLA 48 giờ
            </p>
            <h4 className="text-base font-extrabold text-slate-950">
              {entry.fullName} ({entry.centerClass})
            </h4>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 cursor-pointer">
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="font-bold text-slate-700">Môn cần gỡ</span>
            <input
              value={form.subject}
              onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-700">GV Trả bài phụ trách</span>
            <input
              value={form.assignedTutorName}
              onChange={(e) => setForm((f) => ({ ...f, assignedTutorName: e.target.value }))}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
            />
          </label>
          <label className="space-y-1 col-span-2">
            <span className="font-bold text-slate-700">Gắn gói bổ túc kiến thức</span>
            <select
              value={form.remedialPackId}
              onChange={(e) => setForm((f) => ({ ...f, remedialPackId: e.target.value }))}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
            >
              <option value="">-- Chọn gói bổ túc gợi ý --</option>
              {remedialPacks.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.subject} K{p.gradeMin}–{p.gradeMax}] {p.topicTitle}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 col-span-2">
            <span className="font-bold text-slate-700">Lỗ hổng kiến thức cần xử lý</span>
            <input
              required
              value={form.weakTopic}
              onChange={(e) => setForm((f) => ({ ...f, weakTopic: e.target.value }))}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300"
            />
          </label>
          <label className="space-y-1 col-span-2">
            <span className="font-bold text-slate-700">Kế hoạch kèm 48h &amp; trao đổi PH</span>
            <textarea
              rows={2}
              value={form.actionPlan}
              onChange={(e) => setForm((f) => ({ ...f, actionPlan: e.target.value }))}
              className="w-full p-2.5 rounded-xl border border-slate-300"
            />
          </label>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Đang tạo...' : 'Tạo phiếu SLA 48h'}
          </button>
        </div>
      </form>
    </div>
  );
};
