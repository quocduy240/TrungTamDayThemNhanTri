import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, KeyRound, ShieldCheck, Sparkles } from 'lucide-react';
import type { EditorialArticle } from '../types';
import { apiRequest, listMediaVault, uploadMediaImage, type MediaVaultItem } from '../lib/api';
import { ACTIVITY_PRESET_GALLERY } from '../lib/activityImageGallery';
import { mergeWithMaster60Articles } from '../lib/masterArticlesCatalog';
import {
  formatSocialPostDraft,
  SOCIAL_CHANNEL_META,
  type SocialImageRatio,
  type SocialPersonaPreset,
  type SocialPublishChannel,
  type SocialPublisherStatusPayload,
  type SocialPublishMode,
  type SocialPublishQueueItem,
} from '../lib/socialPostFormatter';
import {
  renderBrandedSocialCard,
  triggerSocialCardDownload,
  type RenderedSocialCardResult,
} from '../lib/socialCardRenderer';
import { SocialPostComposerColumn } from './SocialPostComposerColumn';
import { SocialCardPreviewColumn } from './SocialCardPreviewColumn';
import { SocialPublishQueuePanel } from './SocialPublishQueuePanel';
import { SocialApiSetupGuideDrawer } from './SocialApiSetupGuideDrawer';

export interface SocialPublishingStudioProps {
  editorialArticles: EditorialArticle[];
}

const FALLBACK_PERSONA: SocialPersonaPreset = {
  id: 'persona-nhantri-fanpage',
  name: 'Trung Tâm Nhân Trí Long Xuyên',
  channelDefault: 'FB_FANPAGE',
  authorLabel: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
  pronounStyle: 'Trung tâm / Quý phụ huynh',
  signatureBlock:
    'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ — LONG XUYÊN\nCS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, P. Mỹ Bình\nHotline / Zalo Ban Học vụ (Cô Mẫn): 0383.884.575\nWebsite: https://daythemnhantri.com',
  defaultHashtags: '#DayThemLongXuyen #TrungTamNhanTri #AnGiang #GDPT2018',
  defaultUtmSource: 'fb_fanpage',
  accentColor: '#1e3a8a',
  createdAt: '',
  updatedAt: '',
};

export const SocialPublishingStudio: React.FC<SocialPublishingStudioProps> = ({
  editorialArticles,
}) => {
  const allSeoArticles = useMemo(
    () => mergeWithMaster60Articles(editorialArticles),
    [editorialArticles],
  );

  const [statusInfo, setStatusInfo] = useState<SocialPublisherStatusPayload | null>(null);
  const [personas, setPersonas] = useState<SocialPersonaPreset[]>([FALLBACK_PERSONA]);
  const [queuePosts, setQueuePosts] = useState<SocialPublishQueueItem[]>([]);
  const [vaultImages, setVaultImages] = useState<MediaVaultItem[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(true);

  const [articleQuery, setArticleQuery] = useState('');
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [channel, setChannel] = useState<SocialPublishChannel>('FB_FANPAGE');
  const [publishMode, setPublishMode] = useState<SocialPublishMode>('ORGANIC_MANUAL');
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>(FALLBACK_PERSONA.id);
  const [headline, setHeadline] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badgeText, setBadgeText] = useState('TRUNG TÂM NHÂN TRÍ LONG XUYÊN');
  const [postBody, setPostBody] = useState('');
  const [firstComment, setFirstComment] = useState('');
  const [targetUrl, setTargetUrl] = useState('https://daythemnhantri.com/?utm_source=fb_fanpage#du-toan-30s');
  const [scheduledLocal, setScheduledLocal] = useState('');

  const [imageRatio, setImageRatio] = useState<SocialImageRatio>('4:5');
  const [showQr, setShowQr] = useState(true);
  const [bgImageUrl, setBgImageUrl] = useState<string>(
    ACTIVITY_PRESET_GALLERY[0]?.url || '/assets/activities/classroom_review.jpg',
  );
  const [renderedCard, setRenderedCard] = useState<RenderedSocialCardResult | null>(null);
  const [renderingCard, setRenderingCard] = useState(false);
  const [uploadedR2Url, setUploadedR2Url] = useState('');

  const [savingPersona, setSavingPersona] = useState(false);
  const [copiedField, setCopiedField] = useState<'BODY' | 'COMMENT' | null>(null);
  const [savingAction, setSavingAction] = useState(false);
  const [busyPostId, setBusyPostId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);

  const activePersona = useMemo(
    () => personas.find((p) => p.id === selectedPersonaId) || personas[0] || FALLBACK_PERSONA,
    [personas, selectedPersonaId],
  );
  const selectedArticle = useMemo(
    () => allSeoArticles.find((a) => a.slug === selectedSlug) || null,
    [allSeoArticles, selectedSlug],
  );
  const filteredArticles = useMemo(() => {
    const q = articleQuery.trim().toLowerCase();
    if (!q) return allSeoArticles.slice(0, 60);
    return allSeoArticles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.slug.toLowerCase().includes(q),
    );
  }, [allSeoArticles, articleQuery]);

  const showToast = useCallback((ok: boolean, text: string) => {
    setNotice({ ok, text });
    window.setTimeout(() => setNotice(null), 5500);
  }, []);

  const loadAll = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const [st, per, q, vault] = await Promise.all([
        apiRequest<SocialPublisherStatusPayload>('/api/v1/social-publisher/status'),
        apiRequest<{ ok: boolean; personas: SocialPersonaPreset[] }>('/api/v1/social-publisher/personas'),
        apiRequest<{ ok: boolean; posts: SocialPublishQueueItem[] }>('/api/v1/social-publisher/posts'),
        listMediaVault(30).catch(() => ({ storage: 'NONE' as const, items: [], totalCount: 0, totalBytes: 0 })),
      ]);
      setStatusInfo(st);
      if (per.personas?.length) {
        setPersonas(per.personas);
        setSelectedPersonaId((prev) =>
          per.personas.some((p) => p.id === prev) ? prev : per.personas[0].id,
        );
      }
      setQueuePosts(q.posts || []);
      setVaultImages(vault.items || []);
    } catch (err) {
      showToast(false, err instanceof Error ? err.message : 'Không thể tải dữ liệu Studio Đăng MXH.');
    } finally {
      setLoadingQueue(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const refreshPublisherStatus = useCallback(async () => {
    setRefreshingStatus(true);
    try {
      const st = await apiRequest<SocialPublisherStatusPayload>('/api/v1/social-publisher/status');
      setStatusInfo(st);
      showToast(
        true,
        `Đã kiểm tra kết nối: FB Fanpage ${st.fbFanpageConfigured ? 'Sẵn sàng' : 'Chưa gắn'} · Zalo OA ${
          st.zaloOaConfigured ? 'Sẵn sàng' : 'Chưa gắn'
        }.`,
      );
    } catch (err) {
      showToast(false, err instanceof Error ? err.message : 'Không thể kiểm tra lại trạng thái kết nối.');
    } finally {
      setRefreshingStatus(false);
    }
  }, [showToast]);

  const applyFormatter = useCallback(
    (nextArticle: EditorialArticle | null, nextChannel: SocialPublishChannel, nextPersona: SocialPersonaPreset) => {
      const draft = formatSocialPostDraft({ article: nextArticle, channel: nextChannel, persona: nextPersona });
      setHeadline(draft.headline);
      setSubtitle(draft.subtitle);
      setBadgeText(draft.badgeLabel);
      setPostBody(draft.postBody);
      setFirstComment(draft.firstComment);
      setTargetUrl(draft.targetUrl);
      setImageRatio(draft.suggestedRatio);
      setUploadedR2Url('');
      if (nextArticle?.coverImageUrl) setBgImageUrl(nextArticle.coverImageUrl);
    },
    [],
  );

  useEffect(() => {
    if (!postBody && allSeoArticles.length > 0 && activePersona) {
      const firstArt = allSeoArticles[0];
      setSelectedSlug(firstArt.slug);
      applyFormatter(firstArt, channel, activePersona);
    }
  }, [allSeoArticles, activePersona, applyFormatter, channel, postBody]);

  const cardOptions = useMemo(
    () => ({
      ratio: imageRatio,
      backgroundImageUrl: bgImageUrl,
      badgeText: badgeText || 'TRUNG TÂM NHÂN TRÍ',
      headline: headline || 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí Long Xuyên',
      subtitle,
      personaLabel: activePersona.authorLabel || activePersona.name,
      accentColor: activePersona.accentColor,
      qrTargetUrl: targetUrl,
      showQr,
    }),
    [imageRatio, bgImageUrl, badgeText, headline, subtitle, activePersona, targetUrl, showQr],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setRenderingCard(true);
      void renderBrandedSocialCard(cardOptions, 'image/png')
        .then((res) => setRenderedCard(res))
        .catch(() => null)
        .finally(() => setRenderingCard(false));
    }, 240);
    return () => window.clearTimeout(timer);
  }, [cardOptions]);

  function handleChannelChange(nextCh: SocialPublishChannel) {
    setChannel(nextCh);
    const meta = SOCIAL_CHANNEL_META[nextCh];
    if (!meta.supportsAutoApi) setPublishMode('ORGANIC_MANUAL');
    setImageRatio(meta.defaultRatio);
    applyFormatter(selectedArticle, nextCh, activePersona);
  }

  function handleLocalBgUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      showToast(false, 'Ảnh nền vượt quá 15 MB. Vui lòng chọn ảnh nhẹ hơn.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBgImageUrl(reader.result);
        setUploadedR2Url('');
      }
    };
    reader.readAsDataURL(file);
  }

  async function ensureCardUploadedToR2(): Promise<string> {
    if (uploadedR2Url) return uploadedR2Url;
    const card = await renderBrandedSocialCard(cardOptions, 'image/webp');
    const ext = card.mimeType === 'image/webp' ? 'webp' : 'png';
    const safeSlug = (selectedSlug || 'social-card').replace(/[^a-z0-9-]/gi, '').slice(0, 40);
    const uploaded = await uploadMediaImage(
      card.dataUrl,
      card.mimeType,
      `nhantri-${channel.toLowerCase()}-${safeSlug}.${ext}`,
    );
    setUploadedR2Url(uploaded.url);
    return uploaded.url;
  }

  async function handleSaveQueuePost(mode: 'DRAFT' | 'SCHEDULED' | 'PUBLISH_NOW') {
    if (!postBody.trim()) return showToast(false, 'Nội dung bài đăng không được để trống.');
    if (mode === 'SCHEDULED' && !scheduledLocal) {
      return showToast(false, 'Vui lòng chọn ngày & giờ hẹn đăng trước khi lên lịch.');
    }
    setSavingAction(true);
    try {
      const publicImgUrl = await ensureCardUploadedToR2();
      const isoScheduled = scheduledLocal ? new Date(scheduledLocal).toISOString() : '';
      const createRes = await apiRequest<{ ok: boolean; post: SocialPublishQueueItem }>(
        '/api/v1/social-publisher/posts',
        {
          method: 'POST',
          body: JSON.stringify({
            sourceArticleSlug: selectedSlug,
            channel,
            publishMode: mode === 'PUBLISH_NOW' ? 'AUTO_API' : publishMode,
            personaId: activePersona.id,
            headline,
            postBody,
            firstComment,
            targetUrl,
            imageUrl: publicImgUrl,
            imageRatio,
            scheduledAt: isoScheduled,
            status: mode === 'SCHEDULED' ? 'SCHEDULED' : 'DRAFT',
          }),
        },
      );
      if (mode === 'PUBLISH_NOW' && createRes.post?.id) {
        await apiRequest(`/api/v1/social-publisher/posts/${createRes.post.id}/publish-now`, {
          method: 'POST',
        });
        showToast(true, `Đã xuất bản ngay lên ${SOCIAL_CHANNEL_META[channel].shortLabel}!`);
      } else if (mode === 'SCHEDULED') {
        showToast(true, 'Đã lưu ảnh vào kho R2 và đưa bài vào Hàng đợi hẹn lịch thành công!');
      } else {
        showToast(true, 'Đã lưu ảnh vào kho R2 & tạo bản nháp trong Hàng đợi.');
      }
      await loadAll();
    } catch (err) {
      showToast(false, err instanceof Error ? err.message : 'Thao tác xuất bản thất bại.');
      await loadAll();
    } finally {
      setSavingAction(false);
    }
  }

  async function handleDownloadImage(fmt: 'image/png' | 'image/webp') {
    try {
      const res = await renderBrandedSocialCard(cardOptions, fmt);
      const ext = res.mimeType === 'image/webp' ? 'webp' : 'png';
      const safeName = (selectedSlug || 'bai-dang-nhantri').replace(/[^a-z0-9-]/gi, '').slice(0, 36);
      triggerSocialCardDownload(res.dataUrl, `NhanTri_${channel}_${safeName}.${ext}`);
      showToast(true, `Đã tải ảnh ${res.width}×${res.height} (${ext.toUpperCase()}) về máy.`);
    } catch {
      showToast(false, 'Không thể xuất file ảnh từ Canvas.');
    }
  }

  async function handleCreatePersona(payload: {
    name: string;
    pronounStyle: string;
    signatureBlock: string;
    defaultHashtags: string;
    accentColor: string;
  }): Promise<boolean> {
    setSavingPersona(true);
    try {
      const res = await apiRequest<{ ok: boolean; persona: SocialPersonaPreset }>(
        '/api/v1/social-publisher/personas',
        {
          method: 'POST',
          body: JSON.stringify({
            ...payload,
            channelDefault: channel,
            authorLabel: payload.name,
            defaultUtmSource: SOCIAL_CHANNEL_META[channel].utmSource,
          }),
        },
      );
      setPersonas((prev) => [...prev, res.persona]);
      setSelectedPersonaId(res.persona.id);
      applyFormatter(selectedArticle, channel, res.persona);
      showToast(true, `Đã lưu hồ sơ Persona "${res.persona.name}".`);
      return true;
    } catch (err) {
      showToast(false, err instanceof Error ? err.message : 'Không thể lưu Persona.');
      return false;
    } finally {
      setSavingPersona(false);
    }
  }

  const canAutoPublishNow =
    (channel === 'FB_FANPAGE' && Boolean(statusInfo?.fbFanpageConfigured)) ||
    (channel === 'ZALO_OA' && Boolean(statusInfo?.zaloOaConfigured));

  return (
    <div className="space-y-6">
      <div className="bg-slate-950 text-white rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Social Publishing &amp; Branded Image Studio · Zero-LLM 100%</span>
          </p>
          <h3 className="text-base sm:text-lg font-extrabold">
            Chuẩn hóa bài đăng 4 kênh · Đóng khung ảnh thương hiệu QR · Hẹn lịch tự động
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1.5 ${
              statusInfo?.fbFanpageConfigured
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                : 'bg-white/10 text-slate-200 border border-white/15'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              FB Fanpage API:{' '}
              {statusInfo?.fbFanpageConfigured
                ? `Sẵn sàng (${statusInfo.pageIdMasked})`
                : 'Hữu cơ 1-chạm (Chưa gắn Secret)'}
            </span>
          </span>
          <span
            className={`px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1.5 ${
              statusInfo?.zaloOaConfigured
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                : 'bg-white/10 text-slate-200 border border-white/15'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Zalo OA API: {statusInfo?.zaloOaConfigured ? 'Sẵn sàng' : 'Hữu cơ 1-chạm'}</span>
          </span>
          <button
            type="button"
            onClick={() => setShowSetupGuide(true)}
            className={`min-h-[40px] px-3.5 rounded-xl font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              !statusInfo?.fbFanpageConfigured || !statusInfo?.zaloOaConfigured
                ? 'bg-sky-400/20 hover:bg-sky-400/30 text-sky-100 border border-sky-300/45'
                : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Hướng dẫn cài Token FB / Zalo</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold flex items-center gap-2 ${
            notice.ok
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <SocialPostComposerColumn
          articleQuery={articleQuery}
          selectedSlug={selectedSlug}
          filteredArticles={filteredArticles}
          channel={channel}
          publishMode={publishMode}
          personas={personas}
          activePersona={activePersona}
          headline={headline}
          badgeText={badgeText}
          postBody={postBody}
          firstComment={firstComment}
          targetUrl={targetUrl}
          scheduledLocal={scheduledLocal}
          savingPersona={savingPersona}
          onChangeArticleQuery={setArticleQuery}
          onSelectArticleSlug={(slug) => {
            setSelectedSlug(slug);
            applyFormatter(allSeoArticles.find((a) => a.slug === slug) || null, channel, activePersona);
          }}
          onChangeChannel={handleChannelChange}
          onChangePublishMode={setPublishMode}
          onSelectPersona={(p) => {
            setSelectedPersonaId(p.id);
            applyFormatter(selectedArticle, channel, p);
          }}
          onCreatePersona={handleCreatePersona}
          onChangeHeadline={setHeadline}
          onChangeBadgeText={setBadgeText}
          onChangePostBody={setPostBody}
          onChangeFirstComment={setFirstComment}
          onChangeTargetUrl={setTargetUrl}
          onChangeScheduledLocal={setScheduledLocal}
          onRegenerateDraft={() => applyFormatter(selectedArticle, channel, activePersona)}
        />

        <SocialCardPreviewColumn
          channel={channel}
          imageRatio={imageRatio}
          showQr={showQr}
          bgImageUrl={bgImageUrl}
          vaultImages={vaultImages}
          renderedCard={renderedCard}
          renderingCard={renderingCard}
          postBody={postBody}
          firstComment={firstComment}
          copiedField={copiedField}
          savingAction={savingAction}
          canAutoPublishNow={canAutoPublishNow}
          onChangeRatio={(r) => {
            setImageRatio(r);
            setUploadedR2Url('');
          }}
          onChangeShowQr={setShowQr}
          onSelectBgUrl={(url) => {
            setBgImageUrl(url);
            setUploadedR2Url('');
          }}
          onLocalBgUpload={handleLocalBgUpload}
          onCopyBody={() => {
            navigator.clipboard?.writeText(postBody);
            setCopiedField('BODY');
            window.setTimeout(() => setCopiedField(null), 2000);
          }}
          onCopyFirstComment={() => {
            navigator.clipboard?.writeText(firstComment);
            setCopiedField('COMMENT');
            window.setTimeout(() => setCopiedField(null), 2000);
          }}
          onDownloadImage={(fmt) => void handleDownloadImage(fmt)}
          onSaveQueuePost={(mode) => void handleSaveQueuePost(mode)}
        />
      </div>

      <SocialPublishQueuePanel
        posts={queuePosts}
        loading={loadingQueue}
        busyPostId={busyPostId}
        onRefresh={() => void loadAll()}
        onPublishNow={async (id) => {
          setBusyPostId(id);
          try {
            await apiRequest(`/api/v1/social-publisher/posts/${id}/publish-now`, { method: 'POST' });
            showToast(true, 'Đã xuất bản bài đăng thành công!');
            await loadAll();
          } catch (err) {
            showToast(false, err instanceof Error ? err.message : 'Xuất bản thất bại.');
            await loadAll();
          } finally {
            setBusyPostId(null);
          }
        }}
        onMarkOrganicPublished={async (id) => {
          setBusyPostId(id);
          try {
            await apiRequest(`/api/v1/social-publisher/posts/${id}`, {
              method: 'PATCH',
              body: JSON.stringify({ action: 'MARK_PUBLISHED_ORGANIC' }),
            });
            showToast(true, 'Đã đánh dấu hoàn tất đăng hữu cơ.');
            await loadAll();
          } catch (err) {
            showToast(false, err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
          } finally {
            setBusyPostId(null);
          }
        }}
        onDeletePost={async (id) => {
          setBusyPostId(id);
          try {
            await apiRequest(`/api/v1/social-publisher/posts/${id}`, { method: 'DELETE' });
            showToast(true, 'Đã xóa bài khỏi hàng đợi.');
            await loadAll();
          } catch (err) {
            showToast(false, err instanceof Error ? err.message : 'Không thể xóa bài.');
          } finally {
            setBusyPostId(null);
          }
        }}
        onLoadIntoEditor={(item) => {
          setSelectedSlug(item.sourceArticleSlug || '');
          setChannel(item.channel);
          setPublishMode(item.publishMode);
          if (item.personaId) setSelectedPersonaId(item.personaId);
          setHeadline(item.headline);
          setPostBody(item.postBody);
          setFirstComment(item.firstComment);
          setTargetUrl(item.targetUrl || targetUrl);
          setImageRatio(item.imageRatio);
          if (item.imageUrl) setBgImageUrl(item.imageUrl);
          setUploadedR2Url('');
          showToast(true, 'Đã nạp nội dung bài lên Studio để chỉnh sửa.');
        }}
      />

      <SocialApiSetupGuideDrawer
        open={showSetupGuide}
        onClose={() => setShowSetupGuide(false)}
        statusInfo={statusInfo}
        refreshingStatus={refreshingStatus}
        onRefreshStatus={refreshPublisherStatus}
      />
    </div>
  );
};
