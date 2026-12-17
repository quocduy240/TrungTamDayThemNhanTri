import React, { useMemo, useState } from 'react';
import { Award, Check, Copy, Loader2, Printer, Sparkles, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  buildAwardZaloCongratsText,
  buildCertificatesPrintHtml,
} from '../lib/certificatePrintBuilder';
import {
  AWARD_CATALOG,
  type AwardType,
  type CertificateTemplateId,
  type StudentAwardRecord,
  type StudentRadarEntry,
} from '../lib/learningRadarEngine';
import { BrandedPrintModal } from './BrandedPrintModal';

export interface CertificateStudioModalProps {
  open: boolean;
  entries: StudentRadarEntry[];
  initialStudentIds?: string[];
  initialAwardType?: AwardType;
  defaultIssuerName?: string;
  existingAwardsToPrint?: StudentAwardRecord[];
  onClose: () => void;
  onAwardsIssued: () => Promise<void>;
}

const TEMPLATE_OPTIONS: Array<{ id: CertificateTemplateId; name: string; desc: string }> = [
  { id: 'GOLD_ROYAL_A4', name: 'Bằng Khen Hoàng Kim (A4 ngang)', desc: 'Trang trọng, viền vàng – navy + 4 trụ cột Thước Đôi' },
  { id: 'COMEBACK_STAR_A4', name: 'Tuyên Dương Bứt Phá (A4 ngang)', desc: 'Nổi bật tiến bộ cá nhân, tự học & sáng tạo' },
  { id: 'MINI_A5_DUAL', name: '2 Phiếu Khen A5 / Tờ A4', desc: 'Tiết kiệm giấy, có đường cắt kéo ✂ giữa trang' },
  { id: 'CONGRATS_BADGE_SHEET', name: '4 Thẻ Khen Bỏ Cặp / Tờ A4', desc: 'Trao động viên nhanh ngay cuối buổi học' },
];

export const CertificateStudioModal: React.FC<CertificateStudioModalProps> = ({
  open,
  entries,
  initialStudentIds,
  initialAwardType,
  defaultIssuerName = 'Cô Nguyễn Thị Mẫn',
  existingAwardsToPrint,
  onClose,
  onAwardsIssued,
}) => {
  const defaultPeriod = useMemo(() => {
    const d = new Date();
    return `Tháng ${d.getMonth() + 1}/${d.getFullYear()}`;
  }, []);

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initialStudentIds && initialStudentIds.length > 0
      ? initialStudentIds
      : entries.filter((e) => e.suggestedAwards.length > 0).slice(0, 4).map((e) => e.studentId),
  );
  const [awardType, setAwardType] = useState<AwardType>(initialAwardType || 'MOST_IMPROVED');
  const [templateId, setTemplateId] = useState<CertificateTemplateId>(() => {
    const meta = AWARD_CATALOG.find((a) => a.type === (initialAwardType || 'MOST_IMPROVED'));
    return meta?.defaultTemplate || 'GOLD_ROYAL_A4';
  });
  const [customTitle, setCustomTitle] = useState<string>(() => {
    const meta = AWARD_CATALOG.find((a) => a.type === (initialAwardType || 'MOST_IMPROVED'));
    return meta?.title || 'Bước Nhảy Ấn Tượng';
  });
  const [customReason, setCustomReason] = useState<string>('');
  const [periodLabel, setPeriodLabel] = useState<string>(defaultPeriod);
  const [issuedByName, setIssuedByName] = useState<string>(defaultIssuerName);
  const [subject, setSubject] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copiedZalo, setCopiedZalo] = useState(false);
  const [printAwards, setPrintAwards] = useState<StudentAwardRecord[] | null>(
    existingAwardsToPrint && existingAwardsToPrint.length > 0 ? existingAwardsToPrint : null,
  );

  if (!open) return null;

  const selectedEntries = entries.filter((e) => selectedIds.includes(e.studentId));
  const activeMeta = AWARD_CATALOG.find((a) => a.type === awardType) || AWARD_CATALOG[2];

  function handleSelectAwardType(next: AwardType) {
    setAwardType(next);
    const meta = AWARD_CATALOG.find((a) => a.type === next);
    if (meta) {
      setCustomTitle(meta.title);
      setTemplateId(meta.defaultTemplate);
    }
  }

  function toggleStudent(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 30),
    );
  }

  function resolveReasonForStudent(entry: StudentRadarEntry): string {
    if (customReason.trim()) return customReason.trim();
    const matchedSug = entry.suggestedAwards.find((s) => s.awardType === awardType);
    if (matchedSug) return matchedSug.reason;
    if (entry.holistic.deltaScore !== null && entry.holistic.deltaScore > 0) {
      return `${activeMeta.defaultReason} (Tiến bộ +${entry.holistic.deltaScore.toFixed(1)}đ, Thước Đôi ${entry.holistic.holisticIndex}/100).`;
    }
    return activeMeta.defaultReason;
  }

  async function handleIssueAndPrint() {
    if (selectedEntries.length === 0) {
      setError('Vui lòng chọn ít nhất 1 học sinh để trao giấy khen.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const items = selectedEntries.map((e) => ({
        studentId: e.studentId,
        awardType,
        title: customTitle.trim() || activeMeta.title,
        reasonText: resolveReasonForStudent(e),
        subject: subject.trim() || e.strongestDeltaSubject || '',
        periodLabel: periodLabel.trim() || defaultPeriod,
        holisticIndex: e.holistic.holisticIndex,
        masteryScore: e.holistic.masteryScore,
        growthScore: e.holistic.personalGrowthScore,
        selfLearningScore: e.holistic.selfLearningScore,
        smartThinkingScore: e.holistic.smartThinkingScore,
        issuedByName: issuedByName.trim() || defaultIssuerName,
        templateId,
      }));
      const res = await apiRequest<{ ok: boolean; awards: StudentAwardRecord[] }>(
        '/api/v1/learning-radar/awards',
        {
          method: 'POST',
          body: JSON.stringify({ items }),
        },
      );
      await onAwardsIssued();
      setPrintAwards(res.awards || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa phát hành được giấy khen.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyFirstZalo() {
    const firstAward = printAwards?.[0];
    const target = firstAward
      ? firstAward
      : selectedEntries[0]
        ? ({
            id: 'preview',
            awardCode: 'NT-PREVIEW',
            studentId: selectedEntries[0].studentId,
            studentName: selectedEntries[0].fullName,
            centerClass: selectedEntries[0].centerClass,
            school: selectedEntries[0].school,
            awardType,
            title: customTitle.trim() || activeMeta.title,
            reasonText: resolveReasonForStudent(selectedEntries[0]),
            subject: subject.trim(),
            periodLabel,
            holisticIndex: selectedEntries[0].holistic.holisticIndex,
            masteryScore: selectedEntries[0].holistic.masteryScore,
            growthScore: selectedEntries[0].holistic.personalGrowthScore,
            selfLearningScore: selectedEntries[0].holistic.selfLearningScore,
            smartThinkingScore: selectedEntries[0].holistic.smartThinkingScore,
            issuedByName,
            issuedDate: new Date().toISOString().slice(0, 10),
            templateId,
            createdAt: '',
          } satisfies StudentAwardRecord)
        : null;
    if (!target) return;
    await navigator.clipboard?.writeText(buildAwardZaloCongratsText(target));
    setCopiedZalo(true);
    window.setTimeout(() => setCopiedZalo(false), 2500);
  }

  const printHtml = useMemo(() => {
    if (!printAwards || printAwards.length === 0) return '';
    return buildCertificatesPrintHtml({
      awards: printAwards,
      templateId,
      signerName: issuedByName,
    });
  }, [printAwards, templateId, issuedByName]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-4xl max-h-[92vh] rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-gradient-to-r from-blue-950 to-indigo-950 text-white">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" />
              <span>Xưởng In Bằng Khen &amp; 9 Huy Hiệu Thước Đôi Nhân Trí</span>
            </p>
            <h3 className="text-base sm:text-lg font-extrabold mt-0.5">
              Phát hành &amp; In Giấy khen cá nhân hóa (kèm QR xác thực)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
              {error}
            </div>
          )}

          {/* Step 1: 9 Award Badges */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              1. Chọn 1 trong 9 Huy hiệu Năng lực (cân bằng Kết quả · Tự học · Sáng tạo)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {AWARD_CATALOG.map((item) => {
                const active = awardType === item.type;
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => handleSelectAwardType(item.type)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-blue-900 bg-blue-50 ring-2 ring-blue-900/15'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-extrabold uppercase text-amber-700">
                        {item.groupLabel}
                      </span>
                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                        {item.badgeTag}
                      </span>
                    </div>
                    <p className="text-xs font-extrabold text-slate-950 mt-1">{item.title}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: 4 Print Templates */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              2. Chọn Mẫu in chuẩn A4 / A5 (có QR xác thực)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {TEMPLATE_OPTIONS.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplateId(tpl.id)}
                  className={`p-3 rounded-xl border text-left cursor-pointer ${
                    templateId === tpl.id
                      ? 'border-amber-600 bg-amber-50/80 ring-2 ring-amber-500/20'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-extrabold text-slate-950">{tpl.name}</p>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">{tpl.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Step 3: Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold text-slate-700">Danh hiệu in trên giấy khen</span>
              <input
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white font-bold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Đợt / Kỳ khen thưởng</span>
              <input
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Người ký tặng</span>
              <input
                value={issuedByName}
                onChange={(e) => setIssuedByName(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white"
              />
            </label>
            <label className="space-y-1 sm:col-span-3">
              <span className="font-bold text-slate-700">
                Lời tuyên dương riêng (để trống sẽ tự cá nhân hóa theo Thước Đôi từng em)
              </span>
              <input
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder={activeMeta.defaultReason}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Môn nổi bật (tùy chọn)</span>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="VD: Toán, Tiếng Anh..."
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white"
              />
            </label>
          </div>

          {/* Step 4: Select Students */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                3. Chọn học sinh được vinh danh ({selectedIds.length} em)
              </p>
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    entries.filter((e) => e.suggestedAwards.length > 0).map((e) => e.studentId).slice(0, 20),
                  )
                }
                className="text-xs font-bold text-blue-900 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Chọn nhanh nhóm gợi ý khen thưởng
              </button>
            </div>
            <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 border border-slate-200 rounded-xl p-2 bg-slate-50">
              {entries.map((entry) => {
                const checked = selectedIds.includes(entry.studentId);
                return (
                  <button
                    key={entry.studentId}
                    type="button"
                    onClick={() => toggleStudent(entry.studentId)}
                    className={`p-2 rounded-lg border text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                      checked
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold truncate">{entry.fullName}</p>
                      <p className={`text-[10px] truncate ${checked ? 'text-blue-200' : 'text-slate-500'}`}>
                        {entry.centerClass} · Thước Đôi {entry.holistic.holisticIndex}/100
                      </p>
                    </div>
                    {checked && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void handleCopyFirstZalo()}
            disabled={selectedEntries.length === 0 && !printAwards?.length}
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {copiedZalo ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copiedZalo ? 'Đã chép tin chúc mừng Zalo' : 'Chép lời chúc Zalo'}</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={saving || selectedEntries.length === 0}
              onClick={() => void handleIssueAndPrint()}
              className="min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
              <span>Lưu &amp; Mở bản in ({selectedEntries.length} giấy khen)</span>
            </button>
          </div>
        </div>
      </div>

      {printAwards && printAwards.length > 0 && (
        <BrandedPrintModal
          open
          title={`Xưởng In Giấy Khen Nhân Trí (${printAwards.length} bản)`}
          subtitle={`${TEMPLATE_OPTIONS.find((t) => t.id === templateId)?.name || templateId} · Kèm mã QR xác thực`}
          fileName={`giay-khen-nhan-tri-${printAwards.length}-ban`}
          htmlContent={printHtml}
          hideBrandBanner
          onClose={() => setPrintAwards(null)}
        />
      )}
    </div>
  );
};
