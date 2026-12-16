import React, { Suspense, lazy, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Eye,
  EyeOff,
  Facebook,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  Plus,
  RefreshCw,
  Save,
  Send,
  Shuffle,
  Sparkles,
  Star,
  Trash2,
  Tv,
  Upload,
  Video,
  Webhook,
  X,
} from 'lucide-react';
import { apiRequest, uploadMediaImage } from '../lib/api';
import {
  ACTIVITY_PRESET_GALLERY,
  ACTIVITY_TOPIC_FILTERS,
  autoSelectContextualImageForArticle,
  LEGACY_DEFAULT_ACTIVITY_THUMB,
  pickPresetActivityImage,
  resolveActivityPostImage,
  type ActivityImageTopic,
} from '../lib/activityImageGallery';
import {
  optimizeActivityImageFile,
  type ImageAspectCropMode,
  type OptimizedImageResult,
} from '../lib/imageOptimizer';
import type {
  AuthUser,
  CommunityModerationConfig,
  CommunityPost,
  EditorialArticle,
  NotificationSystemConfig,
  PromoBanner,
  ReminderDispatchLog,
  ReusableContentBlock,
  SocialActivityPost,
  SocialChannelConfig,
  SocialMediaType,
  SocialPlatform,
  TimetableSlot,
} from '../types';
import { RichArticleBlocksStudio } from './RichArticleBlocksStudio';
import { PromoBannerStudio } from './PromoBannerStudio';
import { CommunityModerationAdminPanel, CommunitySocialFeed } from './CommunitySocialFeed';

const SocialPublishingStudio = lazy(() =>
  import('./SocialPublishingStudio').then((m) => ({ default: m.SocialPublishingStudio })),
);

interface SocialNotificationCmsProps {
  user: AuthUser;
  channels: SocialChannelConfig[];
  posts: SocialActivityPost[];
  communityPosts?: CommunityPost[];
  communityModerationConfig?: CommunityModerationConfig;
  editorialArticles?: EditorialArticle[];
  reusableBlocks?: ReusableContentBlock[];
  promoBanners?: PromoBanner[];
  notificationConfig?: NotificationSystemConfig;
  dispatchLogs: ReminderDispatchLog[];
  timetable: TimetableSlot[];
  dynamicTokens?: import('../types').DynamicTokensPayload;
  courses?: import('../types').CoursePackage[];
  onRefresh: () => Promise<void>;
}

const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  FACEBOOK: 'Facebook',
  YOUTUBE: 'YouTube',
  TIKTOK: 'TikTok',
  ZALO: 'Zalo OA',
};

export const SocialNotificationCms: React.FC<SocialNotificationCmsProps> = ({
  user,
  channels,
  posts,
  communityPosts = [],
  communityModerationConfig,
  editorialArticles = [],
  reusableBlocks = [],
  promoBanners = [],
  notificationConfig,
  dispatchLogs,
  timetable,
  dynamicTokens,
  courses = [],
  onRefresh,
}) => {
  const isAdmin = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN';
  const [subTab, setSubTab] = useState<
    'ARTICLES' | 'BANNERS' | 'COMMUNITY' | 'SOCIAL' | 'PUBLISHER' | 'REMINDERS'
  >('ARTICLES');

  // Channel editing state
  const [editingChannels, setEditingChannels] = useState<Record<string, SocialChannelConfig>>(() =>
    Object.fromEntries(channels.map((c) => [c.id, { ...c }])),
  );
  const [savingChanId, setSavingChanId] = useState<string | null>(null);
  const [syncingYt, setSyncingYt] = useState(false);

  // Smart Link Importer form state
  const [importUrl, setImportUrl] = useState('');
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftExcerpt, setDraftExcerpt] = useState('');
  const [draftThumb, setDraftThumb] = useState('');
  const [draftEmbed, setDraftEmbed] = useState('');
  const [draftPlatform, setDraftPlatform] = useState<SocialPlatform>('FACEBOOK');
  const [draftMediaType, setDraftMediaType] = useState<SocialMediaType>('PHOTO');
  const [draftCategory, setDraftCategory] = useState('Hoạt động lớp học');
  const [draftFeatured, setDraftFeatured] = useState(false);
  const [creatingPost, setCreatingPost] = useState(false);
  const [draftCropMode, setDraftCropMode] = useState<ImageAspectCropMode>('16:9');
  const [uploadingDraftThumb, setUploadingDraftThumb] = useState(false);
  const [draftOptStats, setDraftOptStats] = useState<OptimizedImageResult | null>(null);
  const [showDraftPresetPicker, setShowDraftPresetPicker] = useState(false);
  const [draftGalleryTopic, setDraftGalleryTopic] = useState<ActivityImageTopic>('ALL');

  // Per-post cover image editor modal state
  const [editingImagePost, setEditingImagePost] = useState<SocialActivityPost | null>(null);
  const [modalThumbUrl, setModalThumbUrl] = useState('');
  const [modalCropMode, setModalCropMode] = useState<ImageAspectCropMode>('16:9');
  const [modalMaxWidth, setModalMaxWidth] = useState<number>(1280);
  const [modalOptStats, setModalOptStats] = useState<OptimizedImageResult | null>(null);
  const [modalUploading, setModalUploading] = useState(false);
  const [modalSaving, setModalSaving] = useState(false);
  const [modalGalleryTopic, setModalGalleryTopic] = useState<ActivityImageTopic>('ALL');
  const [autoAssigningMissing, setAutoAssigningMissing] = useState(false);

  // Notification Config state
  const [cfg, setCfg] = useState<NotificationSystemConfig>(
    notificationConfig || {
      id: 'default',
      enabled: true,
      leadMinutes: 10,
      channelsEnabled: { WEB: true, ZALO: true, EMAIL: true, FACEBOOK: true },
      zaloOaId: '',
      zaloWebhookUrl: '',
      emailWebhookUrl: '',
      facebookWebhookUrl: '',
      unifiedWebhookUrl: '',
      messageTemplate:
        '[Nhân Trí] Còn {{minutes}} phút tới giờ {{subject}} ({{timeRange}}) tại {{room}} · {{className}} · GV: {{teacher}}.',
      updatedAt: '',
    },
  );
  const [savingCfg, setSavingCfg] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [selectedTestSlotId, setSelectedTestSlotId] = useState('');

  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 5000);
  };

  const handleSaveChannel = async (id: string) => {
    const ch = editingChannels[id];
    if (!ch) return;
    setSavingChanId(id);
    try {
      await apiRequest(`/api/v1/social/channels/${id}`, {
        method: 'PUT',
        body: JSON.stringify(ch),
      });
      await onRefresh();
      showMsg('ok', `Đã lưu cấu hình kênh ${ch.label}.`);
    } catch (err: unknown) {
      showMsg('err', err instanceof Error ? err.message : 'Không thể lưu kênh MXH.');
    } finally {
      setSavingChanId(null);
    }
  };

  const handleSyncYouTube = async () => {
    const ytCh = Object.values(editingChannels).find((c) => c.platform === 'YOUTUBE');
    setSyncingYt(true);
    try {
      const res = await apiRequest<{ addedCount: number }>('/api/v1/social/sync-youtube', {
        method: 'POST',
        body: JSON.stringify({ youtubeChannelId: ytCh?.youtubeChannelId || '' }),
      });
      await onRefresh();
      showMsg(
        'ok',
        res.addedCount > 0
          ? `Đã đồng bộ thêm ${res.addedCount} video YouTube mới nhất vào Thư viện!`
          : 'Kênh YouTube đã đồng bộ xong (chưa có video mới hơn).',
      );
    } catch (err: unknown) {
      showMsg('err', err instanceof Error ? err.message : 'Đồng bộ YouTube RSS thất bại.');
    } finally {
      setSyncingYt(false);
    }
  };

  const handleFetchMetadata = async () => {
    if (!importUrl.trim()) {
      showMsg('err', 'Vui lòng dán đường dẫn bài viết/video (Facebook, YouTube, TikTok hoặc Zalo).');
      return;
    }
    setFetchingMeta(true);
    try {
      const res = await apiRequest<{
        metadata: {
          platform: SocialPlatform;
          mediaType: SocialMediaType;
          title: string;
          excerpt: string;
          thumbnailUrl: string;
          sourceUrl: string;
          embedUrl?: string;
        };
      }>('/api/v1/social/fetch-metadata', {
        method: 'POST',
        body: JSON.stringify({ url: importUrl.trim() }),
      });
      const m = res.metadata;
      setDraftPlatform(m.platform);
      setDraftMediaType(m.mediaType);
      setDraftTitle(m.title);
      setDraftExcerpt(m.excerpt);
      setDraftThumb(m.thumbnailUrl);
      setDraftEmbed(m.embedUrl || '');
      showMsg('ok', `Đã tự động trích xuất thông tin từ ${PLATFORM_LABELS[m.platform]}!`);
    } catch (err: unknown) {
      showMsg('err', err instanceof Error ? err.message : 'Không thể đọc metadata từ liên kết này.');
    } finally {
      setFetchingMeta(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingPost(true);
    try {
      await apiRequest('/api/v1/social/posts', {
        method: 'POST',
        body: JSON.stringify({
          title: draftTitle,
          excerpt: draftExcerpt,
          thumbnailUrl: draftThumb,
          sourceUrl: importUrl,
          embedUrl: draftEmbed || undefined,
          platform: draftPlatform,
          mediaType: draftMediaType,
          category: draftCategory,
          featured: draftFeatured,
          visible: true,
        }),
      });
      setImportUrl('');
      setDraftTitle('');
      setDraftExcerpt('');
      setDraftThumb('');
      setDraftEmbed('');
      setDraftFeatured(false);
      setDraftOptStats(null);
      setShowDraftPresetPicker(false);
      await onRefresh();
      showMsg('ok', 'Đã đăng bài mới lên chuyên mục Hoạt động Trung Tâm Nhân Trí!');
    } catch (err: unknown) {
      showMsg('err', err instanceof Error ? err.message : 'Không thể tạo bài viết.');
    } finally {
      setCreatingPost(false);
    }
  };

  const handleUploadOptimizedImage = async (
    file: File,
    cropMode: ImageAspectCropMode,
    maxWidth: number,
  ): Promise<{ url: string; stats: OptimizedImageResult }> => {
    const opt = await optimizeActivityImageFile(file, {
      maxWidth,
      maxHeight: Math.round(maxWidth * 0.75),
      cropMode,
      maxKB: 260,
      quality: 0.85,
    });
    const uploaded = await uploadMediaImage(
      opt.dataUrl,
      opt.mimeType,
      `activity-${Date.now()}.${opt.mimeType.includes('webp') ? 'webp' : 'jpg'}`,
    );
    return { url: uploaded.url, stats: opt };
  };

  const handleDraftFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingDraftThumb(true);
    try {
      const { url, stats } = await handleUploadOptimizedImage(file, draftCropMode, 1280);
      setDraftThumb(url);
      setDraftOptStats(stats);
      showMsg(
        'ok',
        `Đã tối ưu 100% code thuần: ${stats.originalWidth}×${stats.originalHeight} (${stats.originalKB} KB) → ${stats.width}×${stats.height} (${stats.compressedKB} KB · giảm ${stats.savedPercent}%).`,
      );
    } catch (err: unknown) {
      showMsg('err', err instanceof Error ? err.message : 'Không thể tải và tối ưu ảnh.');
    } finally {
      setUploadingDraftThumb(false);
    }
  };

  const openEditImageModal = (post: SocialActivityPost, idx: number) => {
    setEditingImagePost(post);
    setModalThumbUrl(resolveActivityPostImage(post, idx));
    setModalCropMode('16:9');
    setModalMaxWidth(1280);
    setModalOptStats(null);
  };

  const handleModalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setModalUploading(true);
    try {
      const { url, stats } = await handleUploadOptimizedImage(file, modalCropMode, modalMaxWidth);
      setModalThumbUrl(url);
      setModalOptStats(stats);
    } catch (err: unknown) {
      showMsg('err', err instanceof Error ? err.message : 'Không thể tối ưu và tải ảnh lên.');
    } finally {
      setModalUploading(false);
    }
  };

  const handleSaveModalImage = async () => {
    if (!editingImagePost || !modalThumbUrl.trim()) return;
    setModalSaving(true);
    try {
      await apiRequest(`/api/v1/social/posts/${editingImagePost.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ thumbnailUrl: modalThumbUrl.trim() }),
      });
      await onRefresh();
      showMsg('ok', `Đã cập nhật ảnh bìa mới cho bài “${editingImagePost.title}”.`);
      setEditingImagePost(null);
      setModalOptStats(null);
    } catch (err: unknown) {
      showMsg('err', err instanceof Error ? err.message : 'Không thể lưu ảnh bìa bài viết.');
    } finally {
      setModalSaving(false);
    }
  };

  const handleAutoAssignMissingImages = async () => {
    const targets = posts.filter(
      (p) => !p.thumbnailUrl?.trim() || p.thumbnailUrl.trim() === LEGACY_DEFAULT_ACTIVITY_THUMB,
    );
    if (targets.length === 0) {
      showMsg('ok', 'Tất cả bài viết hiện đều đã có ảnh bìa riêng.');
      return;
    }
    setAutoAssigningMissing(true);
    try {
      let updatedCount = 0;
      for (let i = 0; i < targets.length; i++) {
        const p = targets[i];
        const preset = pickPresetActivityImage(`${p.id}-${i}`, p.category, { random: true });
        await apiRequest(`/api/v1/social/posts/${p.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ thumbnailUrl: preset.url }),
        });
        updatedCount += 1;
      }
      await onRefresh();
      showMsg('ok', `Đã tự động gán ảnh bìa thiết kế sẵn cho ${updatedCount} bài viết.`);
    } catch (err: unknown) {
      showMsg('err', err instanceof Error ? err.message : 'Không thể gán ảnh tự động.');
    } finally {
      setAutoAssigningMissing(false);
    }
  };

  const handleTogglePostField = async (post: SocialActivityPost, field: 'featured' | 'visible') => {
    try {
      await apiRequest(`/api/v1/social/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: !post[field] }),
      });
      await onRefresh();
    } catch (err: unknown) {
      showMsg('err', err instanceof Error ? err.message : 'Cập nhật bài viết thất bại.');
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await apiRequest(`/api/v1/social/posts/${postId}`, { method: 'DELETE' });
      await onRefresh();
      showMsg('ok', 'Đã xóa bài viết khỏi thư viện.');
    } catch (err: unknown) {
      showMsg('err', err instanceof Error ? err.message : 'Không thể xóa bài viết.');
    }
  };

  const handleSaveNotifConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    try {
      await apiRequest('/api/v1/system/notification-config', {
        method: 'PATCH',
        body: JSON.stringify(cfg),
      });
      await onRefresh();
      showMsg('ok', 'Đã lưu cấu hình Nhắc lịch 10 phút & Webhook đa kênh.');
    } catch (err: unknown) {
      showMsg('err', err instanceof Error ? err.message : 'Không thể lưu cấu hình nhắc lịch.');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleManualDispatch = async () => {
    setDispatching(true);
    try {
      const res = await apiRequest<{ matchedSlotsCount: number; dispatchedCount: number }>(
        '/api/v1/notifications/dispatch-upcoming',
        {
          method: 'POST',
          body: JSON.stringify({
            forceSlotId: selectedTestSlotId || undefined,
          }),
        },
      );
      await onRefresh();
      showMsg(
        'ok',
        `Đã quét ${res.matchedSlotsCount} ca học và phát ${res.dispatchedCount} lượt thông báo nhắc lịch!`,
      );
    } catch (err: unknown) {
      showMsg('err', err instanceof Error ? err.message : 'Quét gửi nhắc lịch thất bại.');
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-tab Navigation */}
      <div className="flex flex-col gap-4 bg-white rounded-2xl border border-slate-200 p-5">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            Trung tâm Nội dung, Bài viết Google Docs, Banner Quảng cáo &amp; Truyền thông
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Soạn bài viết chuẩn Google Docs + chèn 5 Block tĩnh tại con trỏ, thiết kế Banner từ 10 mẫu trực quan, kết nối Google Drive cá nhân, đồng bộ 4 kênh MXH &amp; nhắc lịch 10 phút.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('ARTICLES')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              subTab === 'ARTICLES'
                ? 'bg-[#1E3A8A] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-blue-50'
            }`}
          >
            Bài viết &amp; Block tĩnh ({editorialArticles.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('BANNERS')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              subTab === 'BANNERS'
                ? 'bg-[#1E3A8A] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-blue-50'
            }`}
          >
            Banner Quảng cáo · 10 Mẫu ({promoBanners.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('COMMUNITY')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              subTab === 'COMMUNITY'
                ? 'bg-[#1E3A8A] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-blue-50'
            }`}
          >
            Góc Lớp Học &amp; Kiểm duyệt ({communityPosts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('SOCIAL')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              subTab === 'SOCIAL'
                ? 'bg-[#1E3A8A] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-blue-50'
            }`}
          >
            Mạng xã hội &amp; Thư viện ({posts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('PUBLISHER')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'PUBLISHER'
                ? 'bg-[#1E3A8A] text-white'
                : 'bg-amber-50 text-amber-950 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            Đăng MXH &amp; Hẹn lịch
          </button>
          <button
            type="button"
            onClick={() => setSubTab('REMINDERS')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'REMINDERS'
                ? 'bg-[#1E3A8A] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-blue-50'
            }`}
          >
            Nhắc lịch 10 phút &amp; Webhook
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-700'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {banner.text}
        </div>
      )}

      {subTab === 'ARTICLES' ? (
        <RichArticleBlocksStudio
          user={user}
          articles={editorialArticles}
          reusableBlocks={reusableBlocks}
          dynamicTokens={dynamicTokens}
          courses={courses}
          onRefresh={onRefresh}
        />
      ) : subTab === 'PUBLISHER' ? (
        <Suspense
          fallback={
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
              Đang tải Studio Đăng MXH &amp; Ảnh Thương hiệu Nhân Trí...
            </div>
          }
        >
          <SocialPublishingStudio editorialArticles={editorialArticles} />
        </Suspense>
      ) : subTab === 'BANNERS' ? (
        <PromoBannerStudio banners={promoBanners} onRefresh={onRefresh} />
      ) : subTab === 'COMMUNITY' ? (
        <div className="space-y-6">
          <CommunityModerationAdminPanel
            posts={communityPosts}
            config={communityModerationConfig}
            onRefresh={onRefresh}
          />
          <CommunitySocialFeed
            posts={communityPosts}
            currentUser={user}
            classOptions={Array.from(new Set(timetable.map((s) => s.centerClass).filter(Boolean)))}
            onRefresh={onRefresh}
          />
        </div>
      ) : subTab === 'SOCIAL' ? (
        <div className="space-y-6">
          {/* 1. 4 Official Channels Configuration */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  1. Kênh Mạng xã hội chính thức (Zalo · TikTok · YouTube · Facebook)
                </h3>
                <p className="text-xs text-slate-500">
                  Cấu hình đường dẫn và bật YouTube Channel ID (bắt đầu bằng UC...) để tự động lấy video mới nhất.
                </p>
              </div>
              <button
                type="button"
                disabled={syncingYt}
                onClick={handleSyncYouTube}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {syncingYt ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Đồng bộ YouTube RSS mới nhất
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {channels.map((orig) => {
                const ch = editingChannels[orig.id] || orig;
                return (
                  <div
                    key={orig.id}
                    className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                        {ch.platform === 'FACEBOOK' && <Facebook className="w-4 h-4 text-[#1877F2]" />}
                        {ch.platform === 'YOUTUBE' && <Tv className="w-4 h-4 text-red-600" />}
                        {ch.platform === 'TIKTOK' && <Video className="w-4 h-4 text-slate-900" />}
                        {ch.platform === 'ZALO' && <MessageCircle className="w-4 h-4 text-[#0068FF]" />}
                        <span>{PLATFORM_LABELS[ch.platform]}</span>
                      </div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ch.active}
                          onChange={(e) =>
                            setEditingChannels((prev) => ({
                              ...prev,
                              [orig.id]: { ...ch, active: e.target.checked },
                            }))
                          }
                        />
                        Hiển thị
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={ch.label}
                        onChange={(e) =>
                          setEditingChannels((prev) => ({
                            ...prev,
                            [orig.id]: { ...ch, label: e.target.value },
                          }))
                        }
                        placeholder="Tên kênh hiển thị"
                        className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs"
                      />
                      <input
                        type="text"
                        value={ch.handle}
                        onChange={(e) =>
                          setEditingChannels((prev) => ({
                            ...prev,
                            [orig.id]: { ...ch, handle: e.target.value },
                          }))
                        }
                        placeholder="@handle hoặc SĐT Zalo"
                        className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs"
                      />
                    </div>

                    <input
                      type="url"
                      value={ch.url}
                      onChange={(e) =>
                        setEditingChannels((prev) => ({
                          ...prev,
                          [orig.id]: { ...ch, url: e.target.value },
                        }))
                      }
                      placeholder="https://..."
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-mono"
                    />

                    {ch.platform === 'YOUTUBE' && (
                      <input
                        type="text"
                        value={ch.youtubeChannelId || ''}
                        onChange={(e) =>
                          setEditingChannels((prev) => ({
                            ...prev,
                            [orig.id]: { ...ch, youtubeChannelId: e.target.value },
                          }))
                        }
                        placeholder="YouTube Channel ID (VD: UCxxxxxxxxxxxxxxxxxxxxxx) để đồng bộ RSS"
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-mono"
                      />
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-400">
                        {ch.lastSyncedAt ? `Đồng bộ cuối: ${ch.lastSyncedAt}` : 'Sẵn sàng kết nối'}
                      </span>
                      <button
                        type="button"
                        disabled={savingChanId === orig.id}
                        onClick={() => handleSaveChannel(orig.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold transition-colors"
                      >
                        {savingChanId === orig.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        Lưu kênh
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Smart Link Importer */}
          <form
            onSubmit={handleCreatePost}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  2. Thêm bài thông minh vào "Hoạt động Trung Tâm Nhân Trí"
                </h3>
                <p className="text-xs text-slate-500">
                  Dán liên kết YouTube, TikTok, Facebook hoặc Zalo — hệ thống tự lấy tiêu đề, ảnh đại diện và khung phát video.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={importUrl}
                  onChange={(e) => setImportUrl(e.target.value)}
                  placeholder="Dán link YouTube / TikTok / Facebook / Zalo (tùy chọn — bỏ trống nếu đăng ảnh trực tiếp)"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs font-mono focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <button
                type="button"
                disabled={fetchingMeta}
                onClick={handleFetchMetadata}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
              >
                {fetchingMeta ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                Tự lấy ảnh &amp; tiêu đề
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Tiêu đề bài viết / video *"
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={draftPlatform}
                  onChange={(e) => setDraftPlatform(e.target.value as SocialPlatform)}
                  className="px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  <option value="FACEBOOK">Facebook</option>
                  <option value="YOUTUBE">YouTube</option>
                  <option value="TIKTOK">TikTok</option>
                  <option value="ZALO">Zalo OA</option>
                </select>
                <select
                  value={draftMediaType}
                  onChange={(e) => setDraftMediaType(e.target.value as SocialMediaType)}
                  className="px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  <option value="PHOTO">Hình ảnh</option>
                  <option value="VIDEO">Video</option>
                  <option value="POST">Bài viết</option>
                </select>
                <input
                  type="text"
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value)}
                  placeholder="Chuyên mục"
                  className="px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>

            <textarea
              rows={2}
              value={draftExcerpt}
              onChange={(e) => setDraftExcerpt(e.target.value)}
              placeholder="Mô tả ngắn hiển thị trong Thư viện hoạt động..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
            />

            {/* Cover Image Upload (100% Pure-Code Optimizer) & Curated Preset Gallery */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-28 aspect-video rounded-lg overflow-hidden bg-slate-200 border border-slate-300 shrink-0">
                    <img
                      src={
                        draftThumb.trim() ||
                        pickPresetActivityImage(draftTitle || 'preview', draftCategory).url
                      }
                      alt="Ảnh bìa xem trước"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-bold text-slate-900">
                      Ảnh bìa bài viết (Tối ưu kích thước &amp; độ phân giải 100% code thuần)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {draftOptStats ? (
                        <span className="text-emerald-700 font-semibold tabular-nums">
                          Đã tối ưu: {draftOptStats.originalWidth}×{draftOptStats.originalHeight} ({draftOptStats.originalKB} KB) → {draftOptStats.width}×{draftOptStats.height} ({draftOptStats.compressedKB} KB · giảm {draftOptStats.savedPercent}%)
                        </span>
                      ) : draftThumb.trim() ? (
                        'Đang dùng ảnh đã chọn / tải lên.'
                      ) : (
                        'Nếu bỏ trống, hệ thống sẽ tự chọn ảnh phù hợp từ thư viện thiết kế sẵn.'
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={draftCropMode}
                    onChange={(e) => setDraftCropMode(e.target.value as ImageAspectCropMode)}
                    aria-label="Tỉ lệ cắt khung ảnh tải lên"
                    className="h-9 px-2 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="16:9">Khung 16:9 (Chuẩn)</option>
                    <option value="4:3">Khung 4:3</option>
                    <option value="ORIGINAL">Giữ tỉ lệ gốc</option>
                  </select>

                  <label className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-semibold cursor-pointer whitespace-nowrap">
                    {uploadingDraftThumb ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{uploadingDraftThumb ? 'Đang tối ưu...' : 'Tải ảnh từ máy'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingDraftThumb}
                      onChange={(e) => void handleDraftFileChange(e)}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      const picked = autoSelectContextualImageForArticle({
                        title: draftTitle || 'Hoạt động Trung Tâm Nhân Trí',
                        excerpt: draftExcerpt,
                        category: draftCategory,
                        seed: `${draftTitle}-${Date.now()}`,
                        existingUrls: posts.map((p) => p.thumbnailUrl).filter((u) => Boolean(u) && u !== draftThumb),
                      });
                      setDraftThumb(picked.url);
                      setDraftOptStats(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                    <span>Gợi ý theo ngữ cảnh</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const picked = pickPresetActivityImage(
                        `${draftTitle}-${Date.now()}`,
                        draftCategory,
                        { random: true, excludeUrl: draftThumb },
                      );
                      setDraftThumb(picked.url);
                      setDraftOptStats(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Chọn ngẫu nhiên</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowDraftPresetPicker((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Thư viện ({ACTIVITY_PRESET_GALLERY.length})</span>
                  </button>
                </div>
              </div>

              {showDraftPresetPicker && (
                <div className="space-y-2.5 pt-2 border-t border-slate-200">
                  <div className="flex flex-wrap gap-1.5">
                    {ACTIVITY_TOPIC_FILTERS.map((tf) => (
                      <button
                        key={tf.id}
                        type="button"
                        onClick={() => setDraftGalleryTopic(tf.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          draftGalleryTopic === tf.id
                            ? 'bg-[#1E3A8A] text-white'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {tf.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">
                    {(draftGalleryTopic === 'ALL'
                      ? ACTIVITY_PRESET_GALLERY
                      : ACTIVITY_PRESET_GALLERY.filter((p) => p.topic === draftGalleryTopic)
                    ).map((preset) => {
                      const selected = draftThumb === preset.url;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setDraftThumb(preset.url);
                            setDraftOptStats(null);
                          }}
                          className={`group rounded-lg overflow-hidden border text-left transition-all cursor-pointer ${
                            selected
                              ? 'border-[#1E3A8A] ring-2 ring-[#1E3A8A]/30'
                              : 'border-slate-200 hover:border-blue-400'
                          }`}
                        >
                          <div className="aspect-video bg-slate-200 overflow-hidden">
                            <img
                              src={preset.url}
                              alt={preset.label}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <p className="p-1.5 text-[10px] font-medium text-slate-700 truncate bg-white">
                            {preset.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center pt-1">
                <input
                  type="text"
                  value={draftThumb}
                  onChange={(e) => setDraftThumb(e.target.value)}
                  placeholder="Hoặc dán URL ảnh bìa (tự điền khi tải lên / chọn thư viện)"
                  className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-mono"
                />
                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftFeatured}
                      onChange={(e) => setDraftFeatured(e.target.checked)}
                    />
                    Ghim Nổi bật (Spotlight đầu trang)
                  </label>

                  <button
                    type="submit"
                    disabled={creatingPost}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                  >
                    {creatingPost ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    Đăng vào Thư viện
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* 3. Posts Management Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  3. Thư viện bài viết hiện có ({posts.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bấm “Đổi ảnh” trên từng bài để tải ảnh tối ưu hoặc chọn từ thư viện · Bấm ngôi sao để ghim Nổi bật
                </p>
              </div>
              <button
                type="button"
                disabled={autoAssigningMissing}
                onClick={() => void handleAutoAssignMissingImages()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-900 border border-slate-200 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {autoAssigningMissing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Shuffle className="w-3.5 h-3.5" />
                )}
                <span>Gán ảnh ngẫu nhiên cho bài chưa có ảnh</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {posts.map((p, idx) => {
                const resolvedThumb = resolveActivityPostImage(p, idx);
                return (
                  <div
                    key={p.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => openEditImageModal(p, idx)}
                        title="Bấm để tải lên hoặc đổi ảnh bìa bài viết"
                        className="relative w-24 aspect-video rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0 group cursor-pointer"
                      >
                        <img
                          src={resolvedThumb}
                          alt={p.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-0 bg-slate-950/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[10px] font-bold text-white">
                          Đổi ảnh
                        </span>
                      </button>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[11px] font-semibold">
                          <span className="text-[#1E3A8A]">{PLATFORM_LABELS[p.platform]}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-amber-700">{p.category}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {p.viewCount.toLocaleString('vi-VN')} lượt xem
                          </span>
                        </div>
                        <p className="text-sm font-bold text-slate-900 truncate mt-0.5">{p.title}</p>
                        <p className="text-xs text-slate-400 tabular-nums">{p.publishedAt}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditImageModal(p, idx)}
                        className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-950 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-blue-900" />
                        <span>Đổi ảnh</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePostField(p, 'featured')}
                        title={p.featured ? 'Bỏ ghim Nổi bật' : 'Ghim Nổi bật'}
                        className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                          p.featured
                            ? 'bg-amber-50 border-amber-300 text-amber-600'
                            : 'bg-white border-slate-200 text-slate-400 hover:text-amber-600'
                        }`}
                      >
                        <Star className={`w-4 h-4 ${p.featured ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePostField(p, 'visible')}
                        title={p.visible ? 'Đang hiển thị — bấm để ẩn' : 'Đang ẩn — bấm để hiện'}
                        className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                          p.visible
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-100 border-slate-200 text-slate-400'
                        }`}
                      >
                        {p.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePost(p.id)}
                        title="Xóa bài viết"
                        className="p-2 rounded-lg border border-slate-200 text-slate-400 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Per-Post Cover Image Upload & Curated Gallery Modal */}
          {editingImagePost && (
            <div
              className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
              onClick={() => setEditingImagePost(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
              >
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-slate-950">
                      Đổi ảnh bìa bài viết — Tối ưu độ phân giải 100% code thuần
                    </h4>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {editingImagePost.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingImagePost(null)}
                    aria-label="Đóng"
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-5">
                  {/* Live Preview + Pure-Code Upload Controls */}
                  <div className="grid md:grid-cols-12 gap-4 items-start">
                    <div className="md:col-span-6 aspect-video rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                      <img
                        src={modalThumbUrl}
                        alt={editingImagePost.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="md:col-span-6 space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600">
                            Tỉ lệ khung hình
                          </span>
                          <select
                            value={modalCropMode}
                            onChange={(e) =>
                              setModalCropMode(e.target.value as ImageAspectCropMode)
                            }
                            className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                          >
                            <option value="16:9">16:9 (Chuẩn thẻ bìa)</option>
                            <option value="4:3">4:3 (Cân đối)</option>
                            <option value="ORIGINAL">Giữ tỉ lệ gốc</option>
                          </select>
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600">
                            Độ phân giải tối đa
                          </span>
                          <select
                            value={modalMaxWidth}
                            onChange={(e) => setModalMaxWidth(Number(e.target.value))}
                            className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg tabular-nums"
                          >
                            <option value={1280}>1280px (HD sắc nét)</option>
                            <option value={960}>960px (Nhẹ, tải siêu nhanh)</option>
                          </select>
                        </label>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-semibold cursor-pointer whitespace-nowrap">
                          {modalUploading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>{modalUploading ? 'Đang nén & tải lên...' : 'Tải ảnh từ máy'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={modalUploading}
                            onChange={(e) => void handleModalFileChange(e)}
                            className="hidden"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => {
                            const picked = pickPresetActivityImage(
                              `${editingImagePost.id}-${Date.now()}`,
                              editingImagePost.category,
                              { random: true, excludeUrl: modalThumbUrl },
                            );
                            setModalThumbUrl(picked.url);
                            setModalOptStats(null);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <Shuffle className="w-3.5 h-3.5" />
                          <span>Chọn ngẫu nhiên</span>
                        </button>
                      </div>

                      {modalOptStats && (
                        <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 tabular-nums space-y-0.5">
                          <p className="font-bold">Tối ưu 100% code thuần thành công:</p>
                          <p>
                            Gốc: {modalOptStats.originalWidth}×{modalOptStats.originalHeight} ({modalOptStats.originalKB} KB) → Chuẩn hóa: {modalOptStats.width}×{modalOptStats.height} ({modalOptStats.compressedKB} KB · giảm {modalOptStats.savedPercent}%)
                          </p>
                        </div>
                      )}

                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600">
                          Đường dẫn ảnh áp dụng
                        </span>
                        <input
                          type="text"
                          value={modalThumbUrl}
                          onChange={(e) => setModalThumbUrl(e.target.value)}
                          className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Built-in Preset Gallery Grid */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">
                        Hoặc chọn nhanh từ Thư viện ảnh đa chủ đề Nhân Trí ({ACTIVITY_PRESET_GALLERY.length} mẫu)
                      </p>
                      {editingImagePost && (
                        <button
                          type="button"
                          onClick={() => {
                            const picked = autoSelectContextualImageForArticle({
                              title: editingImagePost.title,
                              excerpt: editingImagePost.excerpt,
                              category: editingImagePost.category,
                              seed: `${editingImagePost.id}-${Date.now()}`,
                              existingUrls: [modalThumbUrl].filter(Boolean),
                            });
                            setModalThumbUrl(picked.url);
                            setModalOptStats(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 hover:bg-amber-100 text-[11px] font-bold text-amber-950 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3 text-amber-700" />
                          <span>Gợi ý theo ngữ cảnh</span>
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ACTIVITY_TOPIC_FILTERS.map((tf) => (
                        <button
                          key={tf.id}
                          type="button"
                          onClick={() => setModalGalleryTopic(tf.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                            modalGalleryTopic === tf.id
                              ? 'bg-[#1E3A8A] text-white'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {tf.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                      {(modalGalleryTopic === 'ALL'
                        ? ACTIVITY_PRESET_GALLERY
                        : ACTIVITY_PRESET_GALLERY.filter((p) => p.topic === modalGalleryTopic)
                      ).map((preset) => {
                        const active = modalThumbUrl === preset.url;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setModalThumbUrl(preset.url);
                              setModalOptStats(null);
                            }}
                            className={`rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                              active
                                ? 'border-[#1E3A8A] ring-2 ring-[#1E3A8A]/30'
                                : 'border-slate-200 hover:border-blue-400'
                            }`}
                          >
                            <div className="aspect-video bg-slate-100 overflow-hidden">
                              <img
                                src={preset.url}
                                alt={preset.label}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="p-2 bg-white">
                              <p className="text-[11px] font-semibold text-slate-800 truncate">
                                {preset.label}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate">
                                {preset.category}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingImagePost(null)}
                    className="px-4 h-9 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={modalSaving || modalUploading || !modalThumbUrl.trim()}
                    onClick={() => void handleSaveModalImage()}
                    className="inline-flex items-center gap-1.5 px-4 h-9 rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {modalSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Lưu ảnh cho bài viết</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. Admin 10-Minute Reminder & Webhook Config */}
          <form
            onSubmit={handleSaveNotifConfig}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Webhook className="w-5 h-5 text-[#1E3A8A]" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Cấu hình API / Webhook gửi nhắc lịch trước giờ vào lớp
                  </h3>
                  <p className="text-xs text-slate-500">
                    {isAdmin
                      ? 'Gắn Webhook HTTPS (Zalo OA / Brevo / Resend / Facebook Messenger / n8n / Make) để phát tin tự động trước ca học.'
                      : 'Chỉ Admin & SuperAdmin được chỉnh sửa URL Webhook. Quản lý có thể kích hoạt quét nhắc lịch bên dưới.'}
                  </p>
                </div>
              </div>
              {isAdmin && (
                <button
                  type="submit"
                  disabled={savingCfg}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold transition-colors whitespace-nowrap"
                >
                  {savingCfg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Lưu cấu hình nhắc lịch
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="text-xs font-bold text-slate-700">
                  Thời gian nhắc mặc định trước ca học (phút)
                </label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  disabled={!isAdmin}
                  value={cfg.leadMinutes}
                  onChange={(e) => setCfg({ ...cfg, leadMinutes: Number(e.target.value) || 10 })}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm font-mono tabular-nums disabled:opacity-60"
                />
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="text-xs font-bold text-slate-700">Kênh phát tin toàn hệ thống</p>
                <div className="flex flex-wrap gap-3 pt-1">
                  {(
                    [
                      { key: 'WEB', label: 'Web/App', icon: Globe },
                      { key: 'ZALO', label: 'Zalo', icon: MessageCircle },
                      { key: 'EMAIL', label: 'Email', icon: Mail },
                      { key: 'FACEBOOK', label: 'Facebook', icon: Facebook },
                    ] as const
                  ).map(({ key, label, icon: Icon }) => (
                    <label
                      key={key}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        disabled={!isAdmin}
                        checked={cfg.channelsEnabled[key]}
                        onChange={(e) =>
                          setCfg({
                            ...cfg,
                            channelsEnabled: {
                              ...cfg.channelsEnabled,
                              [key]: e.target.checked,
                            },
                          })
                        }
                      />
                      <Icon className="w-3.5 h-3.5 text-[#1E3A8A]" />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Zalo OA / ZNS Webhook URL (HTTPS)
                  </label>
                  <input
                    type="url"
                    value={cfg.zaloWebhookUrl || ''}
                    onChange={(e) => setCfg({ ...cfg, zaloWebhookUrl: e.target.value })}
                    placeholder="https://hook.your-gateway.com/zalo-zns"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Email Webhook URL (Brevo / Resend / n8n)
                  </label>
                  <input
                    type="url"
                    value={cfg.emailWebhookUrl || ''}
                    onChange={(e) => setCfg({ ...cfg, emailWebhookUrl: e.target.value })}
                    placeholder="https://hook.your-gateway.com/email"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Facebook Messenger Webhook URL
                  </label>
                  <input
                    type="url"
                    value={cfg.facebookWebhookUrl || ''}
                    onChange={(e) => setCfg({ ...cfg, facebookWebhookUrl: e.target.value })}
                    placeholder="https://hook.your-gateway.com/facebook-messenger"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Unified Webhook dự phòng (n8n / Make / Zapier)
                  </label>
                  <input
                    type="url"
                    value={cfg.unifiedWebhookUrl || ''}
                    onChange={(e) => setCfg({ ...cfg, unifiedWebhookUrl: e.target.value })}
                    placeholder="https://n8n.daythemnhantri.com/webhook/pre-class"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Mẫu nội dung tin nhắn nhắc lịch (biến hỗ trợ:{' '}
                <code className="text-[11px] text-[#1E3A8A]">
                  {'{{minutes}} {{subject}} {{timeRange}} {{room}} {{className}} {{teacher}}'}
                </code>
                )
              </label>
              <textarea
                rows={2}
                disabled={!isAdmin}
                value={cfg.messageTemplate}
                onChange={(e) => setCfg({ ...cfg, messageTemplate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs disabled:opacity-60"
              />
            </div>
          </form>

          {/* 2. Manual Dispatch Trigger */}
          <div className="bg-gradient-to-r from-amber-50/80 via-white to-blue-50/50 rounded-2xl border border-amber-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <BellRing className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Quét & Phát tin nhắc lịch thủ công (hoặc kiểm thử ca học)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Chọn 1 ca học cụ thể để gửi nhắc ngay cho giáo viên và học sinh lớp đó, hoặc để trống để tự quét ca sắp học trong {cfg.leadMinutes} phút tới.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={selectedTestSlotId}
                onChange={(e) => setSelectedTestSlotId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs max-w-[240px]"
              >
                <option value="">Tự quét ca trong {cfg.leadMinutes} phút tới</option>
                {timetable.slice(0, 12).map((sl) => (
                  <option key={sl.id} value={sl.id}>
                    {sl.day} · {sl.timeRange} · {sl.centerClass} ({sl.room})
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={dispatching}
                onClick={handleManualDispatch}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {dispatching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Quét & Gửi nhắc ngay
              </button>
            </div>
          </div>

          {/* 3. Dispatch Audit Logs */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Nhật ký phát tin nhắc lịch ({dispatchLogs.length})
              </h3>
            </div>

            {dispatchLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Chưa có lượt phát tin nào được ghi nhận.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Thời gian</th>
                      <th className="px-4 py-3 font-semibold">Ca học / Phòng</th>
                      <th className="px-4 py-3 font-semibold">Người nhận</th>
                      <th className="px-4 py-3 font-semibold">Kênh</th>
                      <th className="px-4 py-3 font-semibold">Trạng thái</th>
                      <th className="px-4 py-3 font-semibold">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dispatchLogs.slice(0, 30).map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                          {log.sentAt}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-800">{log.slotLabel}</td>
                        <td className="px-4 py-3 text-slate-700">{log.recipientName}</td>
                        <td className="px-4 py-3 font-bold text-[#1E3A8A]">{log.channel}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                              log.status === 'SENT'
                                ? 'bg-emerald-50 text-emerald-700'
                                : log.status === 'SIMULATED'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">{log.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
