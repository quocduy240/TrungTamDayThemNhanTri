import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FolderOpen,
  Heart,
  Link2,
  MessageCircle,
  Plus,
  Send,
  Settings2,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AuthUser,
  CommunityModerationConfig,
  CommunityPost,
  SiteConfig,
} from '../types';
import { apiRequest, uploadMediaImage } from '../lib/api';
import { compressImageFile } from '../lib/imageOptimizer';
import {
  DEFAULT_BLOCKED_KEYWORDS,
  DEFAULT_COMMUNITY_MODERATION_CONFIG,
} from '../lib/communityModeration';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';

const MOOD_META: Record<
  CommunityPost['moodTag'],
  { label: string; badge: string }
> = {
  PROUD: { label: 'Tự hào & Tuyên dương', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  ENCOURAGE: { label: 'Động viên tinh thần', badge: 'bg-blue-50 text-blue-900 border-blue-200' },
  ACTIVITY: { label: 'Khoảnh khắc lớp học', badge: 'bg-amber-50 text-amber-900 border-amber-200' },
  MILESTONE: { label: 'Bứt phá điểm số', badge: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
};

interface CommunitySocialFeedProps {
  posts: CommunityPost[];
  currentUser: AuthUser | null;
  classOptions?: string[];
  siteConfig?: Partial<SiteConfig>;
  onRefresh: () => Promise<void>;
  onRequireLogin?: () => void;
  compact?: boolean;
}

export const CommunitySocialFeed: React.FC<CommunitySocialFeedProps> = ({
  posts,
  currentUser,
  classOptions = [],
  siteConfig,
  onRefresh,
  onRequireLogin,
  compact = false,
}) => {
  const canPost = Boolean(
    currentUser &&
      ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(currentUser.role),
  );
  const isMod = Boolean(
    currentUser && ['SUPER_ADMIN', 'ADMIN', 'MANAGER'].includes(currentUser.role),
  );

  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [composerOpen, setComposerOpen] = useState(false);
  const [driveOpen, setDriveOpen] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'warn' | 'error'; text: string } | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submittingPost, setSubmittingPost] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [draft, setDraft] = useState({
    title: '',
    centerClass: classOptions[0] || 'Toàn Trung Tâm',
    groupLabel: '',
    subject: '',
    moodTag: 'ENCOURAGE' as CommunityPost['moodTag'],
    content: '',
    imageUrls: [] as string[],
  });

  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentBusyId, setCommentBusyId] = useState<string | null>(null);
  const [localLikes, setLocalLikes] = useState<Record<string, number>>({});
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);

  const allClasses = useMemo(() => {
    const set = new Set<string>(classOptions);
    posts.forEach((p) => {
      if (p.centerClass) set.add(p.centerClass);
    });
    return Array.from(set);
  }, [classOptions, posts]);

  const visiblePosts = useMemo(() => {
    return posts.filter((p) => {
      if (classFilter !== 'ALL' && p.centerClass !== classFilter) return false;
      return true;
    });
  }, [posts, classFilter]);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setBanner(null);
    try {
      const compressed = await compressImageFile(file, { maxDim: 1400, quality: 0.82 });
      const uploaded = await uploadMediaImage(compressed.dataUrl, compressed.mimeType);
      setDraft((prev) => ({
        ...prev,
        imageUrls: [...prev.imageUrls, uploaded.url].slice(0, 6),
      }));
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không tải được ảnh lớp học.',
      });
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleDriveImageSelect(dataUrl: string) {
    setUploadingPhoto(true);
    try {
      const uploaded = await uploadMediaImage(dataUrl);
      setDraft((prev) => ({
        ...prev,
        imageUrls: [...prev.imageUrls, uploaded.url].slice(0, 6),
      }));
      setBanner({ type: 'success', text: 'Đã lấy ảnh từ Google Drive vào bài viết lớp học.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không tải được ảnh từ Google Drive.',
      });
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.content.trim()) return;
    setSubmittingPost(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ post: CommunityPost; moderationReason?: string }>(
        '/api/v1/community/posts',
        {
          method: 'POST',
          body: JSON.stringify(draft),
        },
      );
      setDraft({
        title: '',
        centerClass: classOptions[0] || 'Toàn Trung Tâm',
        groupLabel: '',
        subject: '',
        moodTag: 'ENCOURAGE',
        content: '',
        imageUrls: [],
      });
      setComposerOpen(false);
      await onRefresh();
      setBanner({
        type: res.post.status === 'PUBLISHED' ? 'success' : 'warn',
        text:
          res.post.status === 'PUBLISHED'
            ? 'Đã đăng bài viết Góc Lớp Học công khai thành công!'
            : res.moderationReason || 'Bài viết đã được đưa vào hàng đợi Admin xét duyệt.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không đăng được bài viết.',
      });
    } finally {
      setSubmittingPost(false);
    }
  }

  async function handleLike(postId: string) {
    try {
      const res = await apiRequest<{ likesCount: number }>(
        `/api/v1/community/posts/${postId}/like`,
        { method: 'POST' },
      );
      setLocalLikes((prev) => ({ ...prev, [postId]: res.likesCount }));
    } catch {
      // ignore transient error
    }
  }

  async function handleSubmitComment(e: React.FormEvent, postId: string) {
    e.preventDefault();
    if (!currentUser) {
      onRequireLogin?.();
      return;
    }
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    setCommentBusyId(postId);
    setBanner(null);
    try {
      const res = await apiRequest<{ comment: { status: string }; moderationReason?: string }>(
        `/api/v1/community/posts/${postId}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({ content: text }),
        },
      );
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      await onRefresh();
      setBanner({
        type: res.comment.status === 'PUBLISHED' ? 'success' : 'warn',
        text:
          res.comment.status === 'PUBLISHED'
            ? 'Đã gửi bình luận khích lệ vào bài viết!'
            : res.moderationReason || 'Bình luận đã được gửi tới Quản trị viên duyệt trước khi hiển thị.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không gửi được bình luận.',
      });
    } finally {
      setCommentBusyId(null);
    }
  }

  async function handleDeletePost(postId: string) {
    try {
      await apiRequest(`/api/v1/community/posts/${postId}`, { method: 'DELETE' });
      await onRefresh();
      setBanner({ type: 'success', text: 'Đã xóa bài viết khỏi Góc Lớp Học.' });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Không xóa được bài viết.' });
    }
  }

  function handleSharePost(post: CommunityPost, channel: 'FACEBOOK' | 'ZALO' | 'COPY') {
    const baseUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/#goc-lop-hoc-${post.id}`
        : `https://${siteConfig?.domain || 'daythemnhantri.com'}`;
    const shareText = `[Trung Tâm Nhân Trí · ${post.centerClass}] ${post.title}\n${post.content.slice(0, 180)}...\nXem thêm tại: ${baseUrl}`;

    if (channel === 'FACEBOOK') {
      navigator.clipboard?.writeText(shareText).catch(() => {});
      setCopiedPostId(post.id);
      setTimeout(() => setCopiedPostId(null), 2600);
      setBanner({
        type: 'success',
        text: 'Đã sao chép nội dung & liên kết bài viết chuẩn Facebook — dán trực tiếp lên bài đăng Fanpage hoặc trang cá nhân!',
      });
      return;
    }
    if (channel === 'ZALO') {
      navigator.clipboard?.writeText(shareText).catch(() => {});
      setCopiedPostId(post.id);
      setTimeout(() => setCopiedPostId(null), 2600);
      setBanner({
        type: 'success',
        text: 'Đã sao chép nội dung & liên kết bài viết chuẩn Zalo — dán trực tiếp vào nhóm Phụ huynh / Zalo cá nhân!',
      });
      return;
    }
    navigator.clipboard?.writeText(shareText).catch(() => {});
    setCopiedPostId(post.id);
    setTimeout(() => setCopiedPostId(null), 2600);
  }

  return (
    <div id="goc-lop-hoc" className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-900">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Mạng xã hội nội bộ &amp; Lan tỏa Cộng đồng</span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-950 mt-0.5">
            Góc Lớp Học Nhân Trí — Thầy Cô &amp; Học Sinh Tương Tác 2 Chiều
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Hình ảnh lớp học mới nhất từ GV Bộ môn &amp; GV Trả kiểm bài, lời động viên tích cực và bình luận gắn kết phụ huynh — bảo vệ bởi bộ lọc chuẩn mực sư phạm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white"
          >
            <option value="ALL">Tất cả lớp ({posts.length})</option>
            {allClasses.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
          {canPost && (
            <button
              type="button"
              onClick={() => setComposerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{composerOpen ? 'Đóng khung đăng bài' : 'Đăng bài lớp học / Ảnh nhóm'}</span>
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : banner.type === 'warn'
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Teacher / Admin Composer */}
      {canPost && composerOpen && (
        <form
          onSubmit={handleCreatePost}
          className="bg-white border-2 border-blue-200 rounded-2xl p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-950">
              Đăng bài chia sẻ &amp; ảnh mới nhất từ lớp / nhóm học
            </h3>
            <span className="text-[11px] text-emerald-800 font-semibold inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Bộ lọc sư phạm tự động
            </span>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="Tiêu đề ngắn (VD: Nhóm 1 Lớp 7A1 hoàn thành 100% bài tập!)"
              className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
            <input
              value={draft.centerClass}
              onChange={(e) => setDraft({ ...draft, centerClass: e.target.value })}
              placeholder="Lớp (VD: Lớp 7A1)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
            <select
              value={draft.moodTag}
              onChange={(e) =>
                setDraft({ ...draft, moodTag: e.target.value as CommunityPost['moodTag'] })
              }
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white"
            >
              {Object.entries(MOOD_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <input
              value={draft.groupLabel}
              onChange={(e) => setDraft({ ...draft, groupLabel: e.target.value })}
              placeholder="Nhóm trả bài / Tổ (không bắt buộc, VD: Nhóm 2 — 7 em)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
            <input
              value={draft.subject}
              onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
              placeholder="Môn học / Hoạt động (VD: Toán, Tiếng Anh, Trả bài tối)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
          </div>

          <textarea
            required
            rows={3}
            value={draft.content}
            onChange={(e) => setDraft({ ...draft, content: e.target.value })}
            placeholder="Viết lời động viên học sinh, chia sẻ tinh thần học tập tích cực của nhóm hôm nay..."
            className="w-full px-3 py-2.5 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
          />

          {/* Photo Attachments */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <Camera className="w-4 h-4 text-blue-900" />
                <span>{uploadingPhoto ? 'Đang tải ảnh...' : 'Tải ảnh từ máy / điện thoại'}</span>
              </button>
              <button
                type="button"
                onClick={() => setDriveOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-900 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
                <span>Chọn ảnh từ Google Drive</span>
              </button>
              <span className="text-[11px] text-slate-500">
                Tối đa 6 ảnh sắc nét ({draft.imageUrls.length}/6)
              </span>
            </div>

            {draft.imageUrls.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {draft.imageUrls.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="relative rounded-xl overflow-hidden border border-slate-200 aspect-square">
                    <img src={url} alt="Ảnh lớp học" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          imageUrls: prev.imageUrls.filter((_, i) => i !== idx),
                        }))
                      }
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-slate-950/75 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submittingPost}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submittingPost ? 'Đang đăng...' : 'Đăng lên Góc Lớp Học'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Feed Cards */}
      <div className={compact ? 'grid md:grid-cols-2 gap-5' : 'space-y-5'}>
        {visiblePosts.slice(0, compact ? 4 : 20).map((post) => {
          const mood = MOOD_META[post.moodTag] || MOOD_META.ENCOURAGE;
          const likesCount = localLikes[post.id] ?? post.likesCount;
          const canDelete =
            isMod ||
            (currentUser &&
              (post.authorTeacherId === currentUser.linkedTeacherId ||
                post.authorName === currentUser.name));

          return (
            <article
              key={post.id}
              id={`goc-lop-hoc-${post.id}`}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col"
            >
              {/* Post Header */}
              <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-950">{post.authorName}</span>
                    {post.authorGroupLabel && (
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded">
                        {post.authorGroupLabel}
                      </span>
                    )}
                    <span className={`px-2 py-0.5 text-[10px] font-bold border rounded ${mood.badge}`}>
                      {mood.label}
                    </span>
                    {post.status !== 'PUBLISHED' && (
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-900 rounded">
                        {post.status === 'PENDING' ? 'Đang chờ Admin duyệt' : 'Đã từ chối'}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    <strong>{post.centerClass}</strong>
                    {post.groupLabel ? ` · ${post.groupLabel}` : ''}
                    {post.subject ? ` · ${post.subject}` : ''} ·{' '}
                    {new Date(post.createdAt).toLocaleString('vi-VN')}
                  </div>
                </div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => handleDeletePost(post.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg hover:bg-rose-50 cursor-pointer shrink-0"
                    title="Xóa bài viết"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Post Body */}
              <div className="px-4 sm:px-5 pb-3 space-y-2">
                <h3 className="text-base font-bold text-slate-950 leading-snug">{post.title}</h3>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{post.content}</p>
              </div>

              {/* Photos Grid */}
              {post.imageUrls && post.imageUrls.length > 0 && (
                <div
                  className={`px-4 sm:px-5 pb-4 grid gap-2 ${
                    post.imageUrls.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                  }`}
                >
                  {post.imageUrls.slice(0, 4).map((img, i) => (
                    <div
                      key={`${post.id}-img-${i}`}
                      className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 max-h-72"
                    >
                      <img
                        src={img}
                        alt={`${post.title} - ảnh ${i + 1}`}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Actions Bar */}
              <div className="px-4 sm:px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleLike(post.id)}
                    className="inline-flex items-center gap-1.5 font-bold text-slate-700 hover:text-rose-600 cursor-pointer"
                  >
                    <Heart className="w-4 h-4 text-rose-500" />
                    <span className="tabular-nums">{likesCount} Thích</span>
                  </button>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                    <MessageCircle className="w-4 h-4 text-blue-800" />
                    <span className="tabular-nums">{post.comments?.length || 0} Bình luận</span>
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSharePost(post, 'FACEBOOK')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-600 text-blue-900 font-semibold cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Facebook</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSharePost(post, 'ZALO')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-sky-600 text-sky-800 font-semibold cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{copiedPostId === post.id ? 'Đã chép link!' : 'Chia sẻ Zalo'}</span>
                  </button>
                </div>
              </div>

              {/* Two-Way Comments Section */}
              <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 space-y-3 bg-white">
                {(post.comments || []).length > 0 && (
                  <div className="space-y-2">
                    {post.comments.slice(-5).map((cmt) => (
                      <div key={cmt.id} className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-slate-900">{cmt.authorName}</span>
                          {cmt.authorClassLabel && (
                            <span className="text-[10px] font-semibold text-blue-900 bg-blue-50 px-1.5 py-0.5 rounded">
                              {cmt.authorClassLabel}
                            </span>
                          )}
                          {cmt.status !== 'PUBLISHED' && (
                            <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded">
                              Chờ duyệt
                            </span>
                          )}
                        </div>
                        <p className="text-slate-700 mt-1">{cmt.content}</p>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={(e) => handleSubmitComment(e, post.id)} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={commentDrafts[post.id] || ''}
                    onChange={(e) =>
                      setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                    }
                    placeholder={
                      currentUser
                        ? 'Viết lời chúc, quyết tâm học tập hoặc trao đổi với thầy cô...'
                        : 'Đăng nhập bằng Gmail / Tài khoản học sinh để gửi bình luận...'
                    }
                    className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
                  />
                  <button
                    type="submit"
                    disabled={commentBusyId === post.id}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{currentUser ? 'Gửi' : 'Đăng nhập'}</span>
                  </button>
                </form>
              </div>
            </article>
          );
        })}
      </div>

      <GoogleDrivePickerModal
        open={driveOpen}
        mode="IMAGES"
        title="Chọn ảnh lớp học từ Google Drive cá nhân"
        onSelectImage={handleDriveImageSelect}
        onClose={() => setDriveOpen(false)}
      />
    </div>
  );
};

// =========================================================================
// ADMIN MODERATION STUDIO & PROFANITY / ANTI-EDUCATIONAL FILTER CONFIG
// =========================================================================
interface CommunityModerationAdminPanelProps {
  posts: CommunityPost[];
  config?: CommunityModerationConfig;
  onRefresh: () => Promise<void>;
}

export const CommunityModerationAdminPanel: React.FC<CommunityModerationAdminPanelProps> = ({
  posts,
  config,
  onRefresh,
}) => {
  const [cfg, setCfg] = useState<CommunityModerationConfig>(
    () => config || { ...DEFAULT_COMMUNITY_MODERATION_CONFIG },
  );
  const [newKeyword, setNewKeyword] = useState('');
  const [savingCfg, setSavingCfg] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const pendingPosts = useMemo(() => posts.filter((p) => p.status === 'PENDING'), [posts]);
  const pendingComments = useMemo(() => {
    const items: { post: CommunityPost; comment: CommunityPost['comments'][number] }[] = [];
    for (const p of posts) {
      for (const c of p.comments || []) {
        if (c.status === 'PENDING') items.push({ post: p, comment: c });
      }
    }
    return items;
  }, [posts]);

  async function saveModerationConfig(next: CommunityModerationConfig) {
    setSavingCfg(true);
    setStatusMsg(null);
    try {
      await apiRequest('/api/v1/community/moderation-config', {
        method: 'PATCH',
        body: JSON.stringify(next),
      });
      setCfg(next);
      await onRefresh();
      setStatusMsg('Đã lưu cấu hình duyệt tự động & bộ lọc từ nhạy cảm thành công.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Không lưu được cấu hình kiểm duyệt.');
    } finally {
      setSavingCfg(false);
    }
  }

  async function handleModeratePost(postId: string, status: 'PUBLISHED' | 'REJECTED') {
    await apiRequest(`/api/v1/community/posts/${postId}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await onRefresh();
    setStatusMsg(status === 'PUBLISHED' ? 'Đã duyệt công khai bài viết.' : 'Đã từ chối bài viết vi phạm.');
  }

  async function handleModerateComment(
    postId: string,
    commentId: string,
    action: 'PUBLISHED' | 'REJECTED' | 'DELETE',
  ) {
    await apiRequest(`/api/v1/community/posts/${postId}/comments/${commentId}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
    await onRefresh();
    setStatusMsg('Đã cập nhật trạng thái bình luận.');
  }

  function addCustomKeyword() {
    const clean = newKeyword.trim().toLowerCase();
    if (clean.length < 2) return;
    const nextList = Array.from(new Set([...(cfg.customBlockedKeywords || []), clean]));
    setNewKeyword('');
    saveModerationConfig({ ...cfg, customBlockedKeywords: nextList });
  }

  function removeCustomKeyword(kw: string) {
    const nextList = (cfg.customBlockedKeywords || []).filter((x) => x !== kw);
    saveModerationConfig({ ...cfg, customBlockedKeywords: nextList });
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-950 flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-blue-900" />
              <span>Kiểm duyệt Góc Lớp Học &amp; Bộ lọc Chuẩn mực Sư phạm</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Tự động chặn ngôn từ tục tĩu, thô lỗ, phản giáo dục ({DEFAULT_BLOCKED_KEYWORDS.length}+ mẫu tiếng Việt &amp; tiếng Anh có/không dấu + từ khóa tùy chỉnh).
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900">
              {pendingPosts.length} bài chờ duyệt
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-900">
              {pendingComments.length} bình luận chờ duyệt
            </span>
          </div>
        </div>

        {statusMsg && (
          <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs font-semibold text-blue-950">
            {statusMsg}
          </div>
        )}

        {/* Auto-approve Criteria Checkboxes */}
        <div className="grid sm:grid-cols-2 gap-3 pt-1">
          {[
            {
              key: 'autoApproveTeacherPosts' as const,
              label: 'Tự động duyệt bài viết sạch của Giáo viên (GV Bộ môn & GV Trả bài)',
            },
            {
              key: 'autoApproveStudentComments' as const,
              label: 'Tự động duyệt bình luận sạch của Học sinh',
            },
            {
              key: 'autoApproveParentComments' as const,
              label: 'Tự động duyệt bình luận sạch của Phụ huynh',
            },
            {
              key: 'blockExternalLinksInComments' as const,
              label: 'Tạm giữ bình luận chứa link lạ bên ngoài (chống spam/lừa đảo)',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs"
            >
              <input
                type="checkbox"
                disabled={savingCfg}
                checked={Boolean(cfg[item.key])}
                onChange={(e) => saveModerationConfig({ ...cfg, [item.key]: e.target.checked })}
                className="mt-0.5 rounded border-slate-300 text-blue-900"
              />
              <span className="font-semibold text-slate-800">{item.label}</span>
            </label>
          ))}
        </div>

        {/* Custom Banned Keywords Manager */}
        <div className="border-t border-slate-100 pt-4 space-y-2.5">
          <div className="text-xs font-bold text-slate-800">
            Từ khóa cấm bổ sung của riêng Trung tâm ({cfg.customBlockedKeywords.length})
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newKeyword}
              onChange={(e) => setNewKeyword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomKeyword();
                }
              }}
              placeholder="Thêm từ khóa / cụm từ không phù hợp cần tự động chặn..."
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
            <button
              type="button"
              onClick={addCustomKeyword}
              className="px-4 py-2 rounded-xl bg-blue-900 text-white text-xs font-bold cursor-pointer"
            >
              + Thêm từ cấm
            </button>
          </div>
          {cfg.customBlockedKeywords.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {cfg.customBlockedKeywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold"
                >
                  {kw}
                  <button
                    type="button"
                    onClick={() => removeCustomKeyword(kw)}
                    className="hover:text-rose-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pending Queue */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-600" />
          <h4 className="text-sm font-bold text-slate-900">
            Hàng đợi cần Quản trị viên xét duyệt ({pendingPosts.length + pendingComments.length})
          </h4>
        </div>

        {pendingPosts.length + pendingComments.length === 0 ? (
          <div className="p-6 text-xs text-emerald-800 font-medium text-center">
            Môi trường Góc Lớp Học đang hoàn toàn trong sạch — không có bài viết hay bình luận nào bị gắn cờ chờ duyệt.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingPosts.map((post) => (
              <div key={post.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="px-2 py-0.5 font-bold bg-amber-100 text-amber-900 rounded mr-2">
                      BÀI VIẾT
                    </span>
                    <strong>{post.authorName}</strong> ({post.centerClass}) — {post.title}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleModeratePost(post.id, 'PUBLISHED')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Duyệt đăng</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeratePost(post.id, 'REJECTED')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Từ chối</span>
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg">{post.content}</p>
                {post.flaggedTerms && post.flaggedTerms.length > 0 && (
                  <p className="text-[11px] font-bold text-rose-700 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Từ khóa bị gắn cờ: {post.flaggedTerms.join(', ')}
                  </p>
                )}
              </div>
            ))}

            {pendingComments.map(({ post, comment }) => (
              <div key={comment.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="px-2 py-0.5 font-bold bg-rose-100 text-rose-900 rounded mr-2">
                      BÌNH LUẬN
                    </span>
                    <strong>{comment.authorName}</strong> ({comment.authorRole}) trên bài &ldquo;{post.title}&rdquo;
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleModerateComment(post.id, comment.id, 'PUBLISHED')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Duyệt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModerateComment(post.id, comment.id, 'DELETE')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa</span>
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-800 bg-rose-50/60 border border-rose-200 p-2.5 rounded-lg">
                  {comment.content}
                </p>
                {comment.flaggedTerms && comment.flaggedTerms.length > 0 && (
                  <p className="text-[11px] font-bold text-rose-700">
                    Từ khóa bị gắn cờ: {comment.flaggedTerms.join(', ')} · {comment.moderationReason}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
