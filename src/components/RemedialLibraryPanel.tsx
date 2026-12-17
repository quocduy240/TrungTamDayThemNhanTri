import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { buildRemedialPackPrintHtml } from '../lib/certificatePrintBuilder';
import type { RemedialKnowledgePack } from '../lib/learningRadarCatalog';
import { BrandedPrintModal } from './BrandedPrintModal';

const PRACTICE_GRADES = [6, 7, 8, 9, 10, 11, 12] as const;
const PRACTICE_SUBJECTS = [
  { key: 'toan', label: 'Toán' },
  { key: 'ngu_van', label: 'Ngữ Văn' },
  { key: 'tieng_anh', label: 'Tiếng Anh' },
  { key: 'khtn', label: 'KHTN' },
] as const;

export interface RemedialLibraryPanelProps {
  packs: RemedialKnowledgePack[];
  canDeleteSystem?: boolean;
  onPacksChanged: () => Promise<void>;
  onSelectPackForIntervention?: (pack: RemedialKnowledgePack) => void;
}

const DIFFICULTY_META: Record<
  RemedialKnowledgePack['difficulty'],
  { label: string; cls: string }
> = {
  FOUNDATION: { label: 'Gỡ mất gốc', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  BRIDGE: { label: 'Củng cố trung bình', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  EXAM_CORE: { label: 'Chống liệt / Trọng tâm thi', cls: 'bg-amber-50 text-amber-900 border-amber-200' },
};

const SUBJECT_OPTIONS = ['Tất cả', 'Toán', 'Ngữ Văn', 'Tiếng Anh', 'KHTN', 'Vật Lý', 'Hóa Học'];

export const RemedialLibraryPanel: React.FC<RemedialLibraryPanelProps> = ({
  packs,
  canDeleteSystem = false,
  onPacksChanged,
  onSelectPackForIntervention,
}) => {
  const [subjectFilter, setSubjectFilter] = useState('Tất cả');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [printPack, setPrintPack] = useState<RemedialKnowledgePack | null>(null);

  const [form, setForm] = useState({
    id: '',
    subject: 'Toán',
    gradeMin: 6,
    gradeMax: 7,
    topicTitle: '',
    difficulty: 'FOUNDATION' as RemedialKnowledgePack['difficulty'],
    durationMinutes: 25,
    summaryText: '',
    resourceUrl: '',
    practiceSlug: 'toan-lop-6',
  });

  const allPracticeSlugs = useMemo(() => {
    const out: Array<{ slug: string; label: string }> = [];
    for (const g of PRACTICE_GRADES) {
      for (const s of PRACTICE_SUBJECTS) {
        const slug = `${s.key}-lop-${g}`;
        out.push({ slug, label: `Khối ${g} · ${s.label} (${slug})` });
      }
    }
    return out;
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const gradeNum = gradeFilter === 'ALL' ? null : Number(gradeFilter);
    return packs.filter((p) => {
      if (subjectFilter !== 'Tất cả' && !p.subject.toLowerCase().includes(subjectFilter.toLowerCase())) {
        return false;
      }
      if (gradeNum !== null && (gradeNum < p.gradeMin || gradeNum > p.gradeMax)) {
        return false;
      }
      if (q) {
        const hay = `${p.topicTitle} ${p.subject} ${p.practiceSlug} ${p.summaryPoints.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [packs, subjectFilter, gradeFilter, search]);

  function openNewForm() {
    setForm({
      id: '',
      subject: 'Toán',
      gradeMin: 6,
      gradeMax: 7,
      topicTitle: '',
      difficulty: 'FOUNDATION',
      durationMinutes: 25,
      summaryText: '',
      resourceUrl: '',
      practiceSlug: 'toan-lop-6',
    });
    setEditorOpen(true);
  }

  function openEditForm(pack: RemedialKnowledgePack) {
    setForm({
      id: pack.id,
      subject: pack.subject,
      gradeMin: pack.gradeMin,
      gradeMax: pack.gradeMax,
      topicTitle: pack.topicTitle,
      difficulty: pack.difficulty,
      durationMinutes: pack.durationMinutes,
      summaryText: (pack.summaryPoints || []).join('\n'),
      resourceUrl: pack.resourceUrl || '',
      practiceSlug: pack.practiceSlug || '',
    });
    setEditorOpen(true);
  }

  async function handleSavePack(e: React.FormEvent) {
    e.preventDefault();
    if (!form.topicTitle.trim()) {
      setNotice({ ok: false, text: 'Vui lòng nhập tên chuyên đề bổ túc.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const summaryPoints = form.summaryText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8);
      await apiRequest('/api/v1/learning-radar/remedial-packs', {
        method: 'POST',
        body: JSON.stringify({
          id: form.id || undefined,
          subject: form.subject,
          gradeMin: form.gradeMin,
          gradeMax: Math.max(form.gradeMin, form.gradeMax),
          topicTitle: form.topicTitle.trim(),
          difficulty: form.difficulty,
          durationMinutes: form.durationMinutes,
          summaryPoints,
          resourceUrl: form.resourceUrl.trim(),
          practiceSlug: form.practiceSlug.trim(),
        }),
      });
      await onPacksChanged();
      setEditorOpen(false);
      setNotice({ ok: true, text: `Đã lưu gói kiến thức bổ túc "${form.topicTitle.trim()}".` });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Chưa lưu được gói bổ túc.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePack(packId: string) {
    setDeletingId(packId);
    setNotice(null);
    try {
      await apiRequest(`/api/v1/learning-radar/remedial-packs/${encodeURIComponent(packId)}`, {
        method: 'DELETE',
      });
      setConfirmDeleteId(null);
      await onPacksChanged();
      setNotice({ ok: true, text: 'Đã xóa gói kiến thức bổ túc.' });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Không thể xóa gói này.' });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCopyZaloPack(pack: RemedialKnowledgePack) {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://daythemnhantri.com';
    const practiceLink = pack.practiceSlug
      ? `${origin}/?practice=${encodeURIComponent(pack.practiceSlug)}`
      : origin;
    const text = [
      `📚 [NHÂN TRÍ · GÓI BỔ TÚC KIẾN THỨC NỀN]`,
      `• Chuyên đề: ${pack.topicTitle} (${pack.subject} · Khối ${pack.gradeMin}–${pack.gradeMax})`,
      `• Thời lượng tự ôn: ~${pack.durationMinutes} phút`,
      ...pack.summaryPoints.slice(0, 4).map((pt, i) => `  ${i + 1}. ${pt}`),
      pack.practiceSlug ? `• Làm bài luyện nhanh 10 phút: ${practiceLink}` : '',
      pack.resourceUrl ? `• Tài liệu kèm thêm: ${pack.resourceUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedId(pack.id);
      setNotice({ ok: true, text: `Đã chép gói bổ túc "${pack.topicTitle}" — dán thẳng vào Zalo phụ huynh/HS.` });
      window.setTimeout(() => setCopiedId((cur) => (cur === pack.id ? null : cur)), 2500);
    } catch {
      setNotice({ ok: false, text: 'Trình duyệt không hỗ trợ chép tự động.' });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-900" />
            <span>Thư viện Bổ túc Kiến thức Nền ({filtered.length}/{packs.length} gói)</span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Chuyên đề ngắn 15–35 phút gắn liền kho Tự luyện 10 phút · In phiếu A4 hoặc gửi Zalo 1 chạm khi phát hiện HS hổng nền.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewForm}
          className="min-h-[44px] px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm gói bổ túc mới</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm chuyên đề (VD: Hằng đẳng thức, Vi-ét, Thì cơ bản...)"
            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
          />
        </div>
        <select
          aria-label="Lọc theo môn học"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800"
        >
          {SUBJECT_OPTIONS.map((s) => (
            <option key={s} value={s}>
              Môn: {s}
            </option>
          ))}
        </select>
        <select
          aria-label="Lọc theo khối lớp"
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800"
        >
          <option value="ALL">Tất cả khối 6–12</option>
          {PRACTICE_GRADES.map((g) => (
            <option key={g} value={String(g)}>
              Khối {g}
            </option>
          ))}
        </select>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            notice.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Editor Drawer/Form */}
      {editorOpen && (
        <form
          onSubmit={handleSavePack}
          className="rounded-2xl border-2 border-blue-200 bg-blue-50/40 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-blue-950">
              {form.id ? 'Chỉnh sửa gói kiến thức bổ túc' : 'Tạo gói kiến thức bổ túc mới'}
            </h4>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="p-1.5 rounded-lg hover:bg-white text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold text-slate-700">Tên chuyên đề bổ túc *</span>
              <input
                required
                value={form.topicTitle}
                onChange={(e) => setForm((f) => ({ ...f, topicTitle: e.target.value }))}
                placeholder="VD: Gỡ mất gốc rút gọn căn thức lớp 9"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Môn học *</span>
              <select
                value={form.subject}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white font-semibold"
              >
                {SUBJECT_OPTIONS.filter((s) => s !== 'Tất cả').map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Mức độ &amp; Thời lượng</span>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={form.difficulty}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      difficulty: e.target.value as RemedialKnowledgePack['difficulty'],
                    }))
                  }
                  className="min-h-[40px] px-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="FOUNDATION">Gỡ gốc</option>
                  <option value="BRIDGE">Củng cố</option>
                  <option value="EXAM_CORE">Ôn thi</option>
                </select>
                <input
                  type="number"
                  min={10}
                  max={90}
                  value={form.durationMinutes}
                  onChange={(e) => setForm((f) => ({ ...f, durationMinutes: Number(e.target.value || 25) }))}
                  className="min-h-[40px] px-2 rounded-xl border border-slate-300 bg-white font-mono-num"
                />
              </div>
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Từ khối – Đến khối</span>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={form.gradeMin}
                  onChange={(e) => setForm((f) => ({ ...f, gradeMin: Number(e.target.value) }))}
                  className="min-h-[40px] px-2 rounded-xl border border-slate-300 bg-white"
                >
                  {PRACTICE_GRADES.map((g) => (
                    <option key={g} value={g}>
                      Khối {g}
                    </option>
                  ))}
                </select>
                <select
                  value={form.gradeMax}
                  onChange={(e) => setForm((f) => ({ ...f, gradeMax: Number(e.target.value) }))}
                  className="min-h-[40px] px-2 rounded-xl border border-slate-300 bg-white"
                >
                  {PRACTICE_GRADES.map((g) => (
                    <option key={g} value={g}>
                      Khối {g}
                    </option>
                  ))}
                </select>
              </div>
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold text-slate-700">Liên kết bài Tự luyện 10 phút (`practice_slug`)</span>
              <select
                value={form.practiceSlug}
                onChange={(e) => setForm((f) => ({ ...f, practiceSlug: e.target.value }))}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              >
                <option value="">-- Không gắn đề tự luyện --</option>
                {allPracticeSlugs.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Link PDF / Drive / YouTube (tùy chọn)</span>
              <input
                type="url"
                value={form.resourceUrl}
                onChange={(e) => setForm((f) => ({ ...f, resourceUrl: e.target.value }))}
                placeholder="https://..."
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              />
            </label>
            <label className="space-y-1 sm:col-span-2 lg:col-span-4">
              <span className="font-bold text-slate-700">3–5 ý trọng tâm cần kèm (mỗi dòng 1 ý)</span>
              <textarea
                rows={3}
                value={form.summaryText}
                onChange={(e) => setForm((f) => ({ ...f, summaryText: e.target.value }))}
                placeholder={'Ý 1: Quy tắc dấu...\nÝ 2: Dạng bài hay nhầm...\nÝ 3: Checklist kiểm tra lại'}
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-white"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Lưu gói bổ túc'}
            </button>
          </div>
        </form>
      )}

      {/* Pack Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((pack) => {
          const diff = DIFFICULTY_META[pack.difficulty] || DIFFICULTY_META.FOUNDATION;
          const isCopied = copiedId === pack.id;
          return (
            <div
              key={pack.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3 shadow-2xs"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-blue-950 text-white text-[10px] font-extrabold">
                      {pack.subject} · K{pack.gradeMin}
                      {pack.gradeMax !== pack.gradeMin ? `–${pack.gradeMax}` : ''}
                    </span>
                    <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${diff.cls}`}>
                      {diff.label}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                      <Clock className="w-3 h-3" />
                      {pack.durationMinutes}p
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(pack)}
                      title="Chỉnh sửa"
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {(!pack.isSystem || canDeleteSystem) && (
                      confirmDeleteId === pack.id ? (
                        <button
                          type="button"
                          disabled={deletingId === pack.id}
                          onClick={() => void handleDeletePack(pack.id)}
                          className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold cursor-pointer"
                        >
                          Xác nhận xóa
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(pack.id)}
                          title="Xóa gói"
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                <h4 className="text-sm font-extrabold text-slate-950 leading-snug">
                  {pack.topicTitle}
                </h4>

                <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                  {(pack.summaryPoints || []).map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                  {pack.practiceSlug && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono-num font-bold">
                      <Link2 className="w-3 h-3" />
                      Đề 10p: {pack.practiceSlug}
                    </span>
                  )}
                  {pack.resourceUrl && (
                    <a
                      href={pack.resourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-800 hover:underline font-semibold"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Tài liệu ngoài
                    </a>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPrintPack(pack)}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>In phiếu A4</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyZaloPack(pack)}
                  className="min-h-[38px] px-3 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isCopied ? 'Đã chép Zalo' : 'Chép Zalo'}</span>
                </button>
                {onSelectPackForIntervention && (
                  <button
                    type="button"
                    onClick={() => onSelectPackForIntervention(pack)}
                    className="min-h-[38px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold cursor-pointer ml-auto"
                  >
                    Gắn vào phiếu kèm
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {printPack && (
        <BrandedPrintModal
          open={Boolean(printPack)}
          title={`Phiếu Bổ Túc — ${printPack.topicTitle}`}
          subtitle={`${printPack.subject} · Khối ${printPack.gradeMin}–${printPack.gradeMax} · Kèm QR tự luyện 10 phút`}
          fileName={`phieu-bo-tuc-${printPack.practiceSlug || printPack.id}`}
          htmlContent={buildRemedialPackPrintHtml({ pack: printPack })}
          hideBrandBanner
          onClose={() => setPrintPack(null)}
        />
      )}
    </div>
  );
};
