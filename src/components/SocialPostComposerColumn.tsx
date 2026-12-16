import React, { useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { EditorialArticle } from '../types';
import {
  SOCIAL_CHANNEL_META,
  type SocialPersonaPreset,
  type SocialPublishChannel,
  type SocialPublishMode,
} from '../lib/socialPostFormatter';

export interface SocialPostComposerColumnProps {
  articleQuery: string;
  selectedSlug: string;
  filteredArticles: EditorialArticle[];
  channel: SocialPublishChannel;
  publishMode: SocialPublishMode;
  personas: SocialPersonaPreset[];
  activePersona: SocialPersonaPreset;
  headline: string;
  badgeText: string;
  postBody: string;
  firstComment: string;
  targetUrl: string;
  scheduledLocal: string;
  savingPersona: boolean;
  onChangeArticleQuery: (q: string) => void;
  onSelectArticleSlug: (slug: string) => void;
  onChangeChannel: (ch: SocialPublishChannel) => void;
  onChangePublishMode: (mode: SocialPublishMode) => void;
  onSelectPersona: (persona: SocialPersonaPreset) => void;
  onCreatePersona: (payload: {
    name: string;
    pronounStyle: string;
    signatureBlock: string;
    defaultHashtags: string;
    accentColor: string;
  }) => Promise<boolean>;
  onChangeHeadline: (val: string) => void;
  onChangeBadgeText: (val: string) => void;
  onChangePostBody: (val: string) => void;
  onChangeFirstComment: (val: string) => void;
  onChangeTargetUrl: (val: string) => void;
  onChangeScheduledLocal: (val: string) => void;
  onRegenerateDraft: () => void;
}

export const SocialPostComposerColumn: React.FC<SocialPostComposerColumnProps> = ({
  articleQuery,
  selectedSlug,
  filteredArticles,
  channel,
  publishMode,
  personas,
  activePersona,
  headline,
  badgeText,
  postBody,
  firstComment,
  targetUrl,
  scheduledLocal,
  savingPersona,
  onChangeArticleQuery,
  onSelectArticleSlug,
  onChangeChannel,
  onChangePublishMode,
  onSelectPersona,
  onCreatePersona,
  onChangeHeadline,
  onChangeBadgeText,
  onChangePostBody,
  onChangeFirstComment,
  onChangeTargetUrl,
  onChangeScheduledLocal,
  onRegenerateDraft,
}) => {
  const [showPersonaForm, setShowPersonaForm] = useState(false);
  const [newPersonaName, setNewPersonaName] = useState('');
  const [newPersonaPronoun, setNewPersonaPronoun] = useState('Cô Mẫn / Ba mẹ');
  const [newPersonaSig, setNewPersonaSig] = useState(activePersona.signatureBlock);
  const [newPersonaHashtags, setNewPersonaHashtags] = useState(activePersona.defaultHashtags);
  const [newPersonaAccent, setNewPersonaAccent] = useState('#1e3a8a');

  const channelMeta = SOCIAL_CHANNEL_META[channel];

  async function handleSubmitPersona(e: React.FormEvent) {
    e.preventDefault();
    if (!newPersonaName.trim()) return;
    const ok = await onCreatePersona({
      name: newPersonaName.trim(),
      pronounStyle: newPersonaPronoun.trim(),
      signatureBlock: newPersonaSig.trim(),
      defaultHashtags: newPersonaHashtags.trim(),
      accentColor: newPersonaAccent,
    });
    if (ok) {
      setNewPersonaName('');
      setShowPersonaForm(false);
    }
  }

  return (
    <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="space-y-2">
        <label className="text-xs font-extrabold text-slate-800 uppercase tracking-wide block">
          1. Chọn bài nguồn từ 60 bài viết SEO (hoặc tự soạn)
        </label>
        <div className="grid sm:grid-cols-12 gap-2">
          <div className="relative sm:col-span-5">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={articleQuery}
              onChange={(e) => onChangeArticleQuery(e.target.value)}
              placeholder="Tìm nhanh trong 60 bài SEO..."
              className="w-full min-h-[44px] pl-8 pr-3 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
            />
          </div>
          <select
            value={selectedSlug}
            onChange={(e) => onSelectArticleSlug(e.target.value)}
            aria-label="Chọn bài viết SEO nguồn"
            className="sm:col-span-7 min-h-[44px] px-3 text-xs font-semibold border border-slate-300 rounded-xl bg-slate-50 focus:outline-none focus:border-blue-900"
          >
            <option value="">-- Nhập ý tưởng tự do (Không theo bài SEO) --</option>
            {filteredArticles.map((art) => (
              <option key={art.slug} value={art.slug}>
                [{art.category}] {art.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-extrabold text-slate-800 uppercase tracking-wide block">
          2. Chọn kênh xuất bản (tự gắn UTM &amp; tối ưu thuật toán)
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(Object.keys(SOCIAL_CHANNEL_META) as SocialPublishChannel[]).map((chKey) => (
            <button
              key={chKey}
              type="button"
              onClick={() => onChangeChannel(chKey)}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                channel === chKey
                  ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
              }`}
            >
              {SOCIAL_CHANNEL_META[chKey].shortLabel}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">{channelMeta.hint}</p>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
            3. Hồ sơ cá nhân hóa (Persona giọng văn &amp; chữ ký)
          </label>
          <button
            type="button"
            onClick={() => setShowPersonaForm((v) => !v)}
            className="text-xs font-bold text-blue-900 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showPersonaForm ? 'Đóng form Persona' : 'Thêm Persona mới'}</span>
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {personas.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPersona(p)}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border inline-flex items-center gap-2 cursor-pointer ${
                p.id === activePersona.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.accentColor }} />
              <span>{p.name}</span>
            </button>
          ))}
        </div>

        {showPersonaForm && (
          <form onSubmit={handleSubmitPersona} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="grid sm:grid-cols-2 gap-2">
              <input
                required
                type="text"
                value={newPersonaName}
                onChange={(e) => setNewPersonaName(e.target.value)}
                placeholder="Tên Persona (VD: Thầy Nam · Toán 9)"
                className="min-h-[40px] px-3 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <input
                type="text"
                value={newPersonaPronoun}
                onChange={(e) => setNewPersonaPronoun(e.target.value)}
                placeholder="Xưng hô (VD: Thầy Nam / Phụ huynh)"
                className="min-h-[40px] px-3 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <textarea
              rows={2}
              value={newPersonaSig}
              onChange={(e) => setNewPersonaSig(e.target.value)}
              placeholder="Chữ ký cuối bài..."
              className="w-full p-2.5 text-xs border border-slate-300 rounded-lg bg-white"
            />
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newPersonaHashtags}
                onChange={(e) => setNewPersonaHashtags(e.target.value)}
                placeholder="Hashtag mặc định..."
                className="flex-1 min-h-[40px] px-3 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <input
                type="color"
                value={newPersonaAccent}
                onChange={(e) => setNewPersonaAccent(e.target.value)}
                aria-label="Màu nhấn thương hiệu"
                className="h-10 w-12 rounded-lg border border-slate-300 cursor-pointer"
              />
              <button
                type="submit"
                disabled={savingPersona}
                className="min-h-[40px] px-4 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
              >
                {savingPersona ? 'Đang lưu...' : 'Lưu Persona'}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="space-y-3 pt-2 border-t border-slate-100">
        <div className="grid sm:grid-cols-3 gap-2">
          <div className="sm:col-span-2">
            <label className="text-[11px] font-bold text-slate-600 block mb-1">
              Tiêu đề lớn trên ảnh Canvas
            </label>
            <input
              type="text"
              value={headline}
              onChange={(e) => onChangeHeadline(e.target.value)}
              className="w-full min-h-[42px] px-3 text-xs font-bold border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">
              Nhãn chủ đề (Badge)
            </label>
            <input
              type="text"
              value={badgeText}
              onChange={(e) => onChangeBadgeText(e.target.value)}
              className="w-full min-h-[42px] px-3 text-xs font-semibold border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-bold text-slate-600">
              Nội dung đăng bài ({postBody.length} ký tự)
            </label>
            <button
              type="button"
              onClick={onRegenerateDraft}
              className="text-[11px] font-bold text-blue-900 hover:underline cursor-pointer"
            >
              Tạo lại theo mẫu chuẩn
            </button>
          </div>
          <textarea
            rows={7}
            value={postBody}
            onChange={(e) => onChangePostBody(e.target.value)}
            className="w-full p-3 text-xs leading-relaxed border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
          />
        </div>

        {(channel === 'FB_FANPAGE' || channel === 'FB_PERSONAL') && (
          <div>
            <label className="text-[11px] font-bold text-amber-800 block mb-1">
              Bình luận đầu tiên (First Comment — tách link chống bóp reach Facebook)
            </label>
            <textarea
              rows={2}
              value={firstComment}
              onChange={(e) => onChangeFirstComment(e.target.value)}
              className="w-full p-2.5 text-xs bg-amber-50/60 border border-amber-200 rounded-xl focus:outline-none focus:border-amber-600"
            />
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">
              Đường dẫn đích có UTM (mã QR trỏ tới)
            </label>
            <input
              type="url"
              value={targetUrl}
              onChange={(e) => onChangeTargetUrl(e.target.value)}
              className="w-full min-h-[42px] px-3 text-xs font-mono-num border border-slate-300 rounded-xl bg-slate-50"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-600 block mb-1">
              Hẹn lịch đăng (Giờ Việt Nam)
            </label>
            <input
              type="datetime-local"
              value={scheduledLocal}
              onChange={(e) => onChangeScheduledLocal(e.target.value)}
              className="w-full min-h-[42px] px-3 text-xs font-mono-num border border-slate-300 rounded-xl"
            />
          </div>
        </div>

        {channelMeta.supportsAutoApi && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-bold text-slate-700">Chế độ hẹn lịch:</span>
            <button
              type="button"
              onClick={() => onChangePublishMode('ORGANIC_MANUAL')}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                publishMode === 'ORGANIC_MANUAL'
                  ? 'bg-amber-100 text-amber-950 border-amber-300'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              Hữu cơ (Nhắc giờ Copy)
            </button>
            <button
              type="button"
              onClick={() => onChangePublishMode('AUTO_API')}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                publishMode === 'AUTO_API'
                  ? 'bg-emerald-100 text-emerald-950 border-emerald-300'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              Tự động qua API Cron 10p
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
