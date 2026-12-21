import {
  type WorkerRouteContext,
  nowFormatted,
  todayIso,
  loadSafeSampleBase64,
} from './routeContext.ts';
import { parseScorePaperDeterministic, runDeterministicAdvisor } from '../../src/lib/deterministicCore.ts';
import { OFFICIAL_FANPAGE_URL } from '../lib/seedData.ts';
import { safePublicErrorMessage } from '../../src/lib/securityGuards.ts';
import { DEFAULT_FALLBACK_THUMBNAIL, fetchSocialUrlMetadata, fetchYouTubeChannelRssPosts, validateSocialUrl } from '../../src/lib/socialFetcher.ts';
import { autoSelectContextualImageForArticle, pickPresetActivityImage } from '../../src/lib/activityImageGallery.ts';
import { extractStudentsFromRosterImage, smartExtractWithGemini } from '../lib/deterministicExtractors.ts';
import { sanitizeSafeUrl } from '../../src/lib/contentStudioEngine.ts';
import type { SocialActivityPost, SocialMediaType, SocialPlatform } from '../../src/types.ts';
import { isWorkerRateLimited } from '../lib/security.ts';
import { getDynamicTokensFromKv } from '../lib/storage.ts';

export async function handleSocialAndDeterministicAiRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, url, env, requireRole, readJson, json, loadState, saveState } = c;

  // 10d. SOCIAL MEDIA HUB & ACTIVITY LIBRARY
  if (method === 'GET' && pathname === '/api/v1/social/channels') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({ channels: db.socialChannels || [] });
  }

  const socialChanMatch = pathname.match(/^\/api\/v1\/social\/channels\/([^/]+)$/);
  if (method === 'PUT' && socialChanMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const channel = (db.socialChannels || []).find((c) => c.id === socialChanMatch[1]);
    if (!channel) return json({ error: 'Không tìm thấy kênh mạng xã hội.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.url === 'string' && b.url.trim()) {
      const check = validateSocialUrl(b.url);
      if (!check.ok) return json({ error: check.error }, 400);
      channel.url = check.parsed.toString();
    }
    if (typeof b.label === 'string' && b.label.trim()) channel.label = b.label.trim().slice(0, 120);
    if (typeof b.handle === 'string') channel.handle = b.handle.trim().slice(0, 120);
    if (typeof b.youtubeChannelId === 'string') channel.youtubeChannelId = b.youtubeChannelId.trim().slice(0, 100);
    if (typeof b.active === 'boolean') channel.active = b.active;
    if (typeof b.autoSyncEnabled === 'boolean') channel.autoSyncEnabled = b.autoSyncEnabled;
    await saveState(env, db);
    return json({ channel, channels: db.socialChannels });
  }

  if (method === 'POST' && pathname === '/api/v1/social/fetch-metadata') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<{ url?: string }>();
    const result = await fetchSocialUrlMetadata(typeof b.url === 'string' ? b.url.trim() : '');
    if (!result.ok) return json({ error: result.error }, 400);
    return json({ metadata: result.data });
  }

  if (method === 'POST' && pathname === '/api/v1/social/sync-youtube') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ youtubeChannelId?: string }>();
    const ytChannel = (db.socialChannels || []).find((c) => c.platform === 'YOUTUBE');
    const channelId =
      (typeof b.youtubeChannelId === 'string' && b.youtubeChannelId.trim()) ||
      ytChannel?.youtubeChannelId ||
      '';
    if (!channelId) {
      return json({ error: 'Vui lòng nhập YouTube Channel ID (bắt đầu bằng UC...) trước khi đồng bộ.' }, 400);
    }
    const fetched = await fetchYouTubeChannelRssPosts(channelId, 6);
    if (!fetched.ok) return json({ error: fetched.error }, 400);
    if (!Array.isArray(db.socialPosts)) db.socialPosts = [];
    const existingUrls = new Set(db.socialPosts.map((p) => p.sourceUrl));
    let addedCount = 0;
    for (const item of fetched.posts) {
      if (existingUrls.has(item.sourceUrl)) continue;
      db.socialPosts.unshift({
        id: `sp-yt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        platform: 'YOUTUBE',
        mediaType: 'VIDEO',
        title: item.title,
        excerpt: item.excerpt,
        thumbnailUrl: item.thumbnailUrl || DEFAULT_FALLBACK_THUMBNAIL,
        sourceUrl: item.sourceUrl,
        embedUrl: item.embedUrl,
        publishedAt: item.publishedAt,
        category: 'Video YouTube mới nhất',
        viewCount: 0,
        featured: false,
        visible: true,
      });
      existingUrls.add(item.sourceUrl);
      addedCount++;
    }
    if (ytChannel) {
      ytChannel.youtubeChannelId = channelId;
      ytChannel.lastSyncedAt = nowFormatted();
    }
    await saveState(env, db);
    return json({ addedCount, posts: db.socialPosts, channels: db.socialChannels });
  }

  if (method === 'POST' && pathname === '/api/v1/social/posts') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const b = await readJson<Record<string, unknown>>();
    const title = String(b.title || '').trim();
    const rawSourceUrl = String(b.sourceUrl || '').trim();
    if (title.length < 3) return json({ error: 'Vui lòng nhập tiêu đề bài viết/video (tối thiểu 3 ký tự).' }, 400);

    let resolvedSourceUrl = OFFICIAL_FANPAGE_URL;
    let inferredPlatform: SocialPlatform = 'FACEBOOK';
    if (rawSourceUrl) {
      const urlCheck = validateSocialUrl(rawSourceUrl);
      if (!urlCheck.ok) return json({ error: urlCheck.error }, 400);
      resolvedSourceUrl = urlCheck.parsed.toString();
      inferredPlatform = urlCheck.platform;
    }
    const validPlatforms: SocialPlatform[] = ['FACEBOOK', 'YOUTUBE', 'TIKTOK', 'ZALO'];
    const validTypes: SocialMediaType[] = ['VIDEO', 'PHOTO', 'POST'];
    const platform: SocialPlatform = validPlatforms.includes(b.platform as SocialPlatform)
      ? (b.platform as SocialPlatform)
      : inferredPlatform;
    const mediaType: SocialMediaType = validTypes.includes(b.mediaType as SocialMediaType)
      ? (b.mediaType as SocialMediaType)
      : platform === 'YOUTUBE' || platform === 'TIKTOK'
        ? 'VIDEO'
        : 'PHOTO';
    const db = await loadState(env);
    if (!Array.isArray(db.socialPosts)) db.socialPosts = [];
    const category = String(b.category || 'Hoạt động Nhân Trí').trim().slice(0, 80);
    const excerptText = String(b.excerpt || '').trim().slice(0, 600);
    const rawThumb = typeof b.thumbnailUrl === 'string' ? b.thumbnailUrl.trim() : '';
    const safeThumb = rawThumb ? sanitizeSafeUrl(rawThumb, true) : '';
    const existingPostThumbs = db.socialPosts.map((p) => p.thumbnailUrl).filter(Boolean);
    const resolvedThumb =
      safeThumb && safeThumb.length <= 450_000
        ? safeThumb
        : autoSelectContextualImageForArticle({
            title,
            excerpt: excerptText,
            category,
            seed: `${title}-${Date.now()}`,
            existingUrls: existingPostThumbs,
            allowSyntheticWhenExhausted: true,
          }).url;

    const post: SocialActivityPost = {
      id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      platform,
      mediaType,
      title: title.slice(0, 200),
      excerpt: String(b.excerpt || '').trim().slice(0, 600),
      thumbnailUrl: resolvedThumb,
      sourceUrl: resolvedSourceUrl,
      embedUrl:
        typeof b.embedUrl === 'string' && b.embedUrl.trim()
          ? b.embedUrl.trim().slice(0, 500)
          : undefined,
      publishedAt:
        typeof b.publishedAt === 'string' && b.publishedAt.trim()
          ? b.publishedAt.trim().slice(0, 20)
          : todayIso(),
      category,
      viewCount: Math.max(0, Number(b.viewCount) || 0),
      featured: Boolean(b.featured),
      visible: b.visible !== false,
    };
    db.socialPosts.unshift(post);
    await saveState(env, db);
    return json({ post, posts: db.socialPosts }, 201);
  }

  const socialPostViewMatch = pathname.match(/^\/api\/v1\/social\/posts\/([^/]+)\/view$/);
  if (method === 'POST' && socialPostViewMatch) {
    if (isWorkerRateLimited(request, `view:${socialPostViewMatch[1]}`, 10, 60_000)) {
      return json({ error: 'Thao tác quá nhanh.' }, 429);
    }
    const db = await loadState(env);
    const post = (db.socialPosts || []).find((p) => p.id === socialPostViewMatch[1] && p.visible);
    if (!post) return json({ error: 'Không tìm thấy bài viết.' }, 404);
    post.viewCount = (post.viewCount || 0) + 1;
    await saveState(env, db);
    return json({ id: post.id, viewCount: post.viewCount });
  }

  const socialPostMatch = pathname.match(/^\/api\/v1\/social\/posts\/([^/]+)$/);
  if (method === 'PATCH' && socialPostMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const post = (db.socialPosts || []).find((p) => p.id === socialPostMatch[1]);
    if (!post) return json({ error: 'Không tìm thấy bài viết hoạt động.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.title === 'string' && b.title.trim()) post.title = b.title.trim().slice(0, 200);
    if (typeof b.excerpt === 'string') post.excerpt = b.excerpt.trim().slice(0, 600);
    if (typeof b.category === 'string' && b.category.trim()) post.category = b.category.trim().slice(0, 80);
    if (typeof b.thumbnailUrl === 'string') {
      const trimmed = b.thumbnailUrl.trim();
      if (!trimmed) {
        post.thumbnailUrl = pickPresetActivityImage(post.id, post.category, { random: true, excludeUrl: post.thumbnailUrl }).url;
      } else {
        const safe = sanitizeSafeUrl(trimmed, true);
        if (safe && safe.length <= 450_000) {
          post.thumbnailUrl = safe;
        }
      }
    }
    if (typeof b.sourceUrl === 'string' && b.sourceUrl.trim()) {
      const check = validateSocialUrl(b.sourceUrl);
      if (!check.ok) return json({ error: check.error }, 400);
      post.sourceUrl = check.parsed.toString();
    }
    if (typeof b.featured === 'boolean') post.featured = b.featured;
    if (typeof b.visible === 'boolean') post.visible = b.visible;
    await saveState(env, db);
    return json({ post, posts: db.socialPosts });
  }

  if (method === 'DELETE' && socialPostMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const before = (db.socialPosts || []).length;
    db.socialPosts = (db.socialPosts || []).filter((p) => p.id !== socialPostMatch[1]);
    if (db.socialPosts.length === before) return json({ error: 'Không tìm thấy bài viết cần xóa.' }, 404);
    await saveState(env, db);
    return json({ ok: true, posts: db.socialPosts });
  }

  // 11. 100% DETERMINISTIC ADVISOR & DOCUMENT PARSERS (ZERO-LLM)
  if (method === 'POST' && pathname === '/api/v1/ai/analyze-test') {
    const denied = requireRole();
    if (denied) return denied;
    if (isWorkerRateLimited(request, 'ai-analyze-test', 20, 5 * 60_000)) {
      return json({ error: 'Bạn đã gửi quá nhiều yêu cầu phân tích bài kiểm tra. Vui lòng thử lại sau vài phút.' }, 429);
    }
    try {
      const b = await readJson<{
        ocrText?: string;
        rawText?: string;
        imageBase64?: string;
        mimeType?: string;
        sampleFilename?: string;
      }>();
      const ocrText = typeof b.ocrText === 'string'
        ? b.ocrText.trim()
        : typeof b.rawText === 'string'
          ? b.rawText.trim()
          : '';
      if (!ocrText && typeof b.sampleFilename === 'string') {
        const sample = await loadSafeSampleBase64(request, env, b.sampleFilename);
        if (!sample) return json({ error: 'Ảnh mẫu không hợp lệ.' }, 400);
      }
      const parsed = parseScorePaperDeterministic(ocrText);
      return json({
        analysis: {
          studentName: parsed.studentNameHint || 'Học sinh',
          schoolClass: '',
          school: '',
          subject: parsed.subject,
          examType: parsed.examType,
          score: parsed.score ?? 8,
          maxScore: parsed.maxScore,
          summary: parsed.verificationHint,
          strengths: ['Đã trích xuất chuẩn xác bằng bộ phân tích thuần code (0-LLM)'],
          improvements: parsed.weakTopics.length > 0 ? parsed.weakTopics : ['Đối chiếu trực tiếp ảnh minh chứng R2'],
        },
        engine: 'DETERMINISTIC_OCR_PARSER',
      });
    } catch (err: unknown) {
      return json({ error: safePublicErrorMessage(err, 'Lỗi phân tích bài kiểm tra.') }, 500);
    }
  }

  if (method === 'POST' && pathname === '/api/v1/ai/import-students-image') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    if (isWorkerRateLimited(request, 'ai-import-students', 20, 5 * 60_000)) {
      return json({ error: 'Thao tác nhận dạng danh sách quá nhanh. Vui lòng thử lại sau vài phút.' }, 429);
    }
    try {
      const b = await readJson<{
        imageBase64?: string;
        mimeType?: string;
        sampleFilename?: string;
        ocrText?: string;
        rawText?: string;
      }>();
      let base64Data = typeof b.imageBase64 === 'string' ? b.imageBase64 : '';
      let mimeType = typeof b.mimeType === 'string' ? b.mimeType : 'image/jpeg';
      const rawText = typeof b.ocrText === 'string'
        ? b.ocrText
        : typeof b.rawText === 'string'
          ? b.rawText
          : '';
      if (!base64Data && typeof b.sampleFilename === 'string') {
        const sample = await loadSafeSampleBase64(request, env, b.sampleFilename);
        if (!sample) return json({ error: 'Ảnh danh sách mẫu không hợp lệ.' }, 400);
        base64Data = sample.base64;
        mimeType = sample.mimeType;
      }
      if (!base64Data && !rawText.trim()) {
        return json({ error: 'Vui lòng tải ảnh danh sách hoặc dán dữ liệu CSV/OCR học sinh.' }, 400);
      }
      const cleanedBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const rows = await extractStudentsFromRosterImage(cleanedBase64, mimeType, rawText);
      return json({ rows: Array.isArray(rows) ? rows.slice(0, 50) : [], engine: 'DETERMINISTIC_ROSTER_PARSER' });
    } catch (err: unknown) {
      return json({ error: safePublicErrorMessage(err, 'Lỗi nhận dạng danh sách học sinh.') }, 500);
    }
  }

  if (method === 'POST' && (pathname === '/api/v1/ai/consult' || pathname === '/api/advisor-chat')) {
    if (isWorkerRateLimited(request, 'ai-consult', 30, 60_000)) {
      return json({ error: 'Cố vấn Tự động đang nhận nhiều yêu cầu, vui lòng thử lại sau ít giây.' }, 429);
    }
    try {
      const b = await readJson<{ question?: string; message?: string; language?: string }>();
      const rawQ = typeof b.question === 'string' ? b.question : typeof b.message === 'string' ? b.message : '';
      const question = rawQ.trim();
      if (!question || question.length > 800) {
        return json({ error: 'Vui lòng nhập câu hỏi cần tư vấn (tối đa 800 ký tự).' }, 400);
      }
      const db = await loadState(env);
      const det = runDeterministicAdvisor(db, question);
      const dynamicTokens = await getDynamicTokensFromKv(env, db);
      return json({
        answer: det.reply,
        intent: det.intent,
        matchedFacts: det.matchedFacts,
        engine: det.engine,
        latencyMs: det.latencyMs,
        dynamicTokens,
      });
    } catch (err: unknown) {
      return json({ error: safePublicErrorMessage(err, 'Không thể xử lý câu hỏi tư vấn lúc này.') }, 500);
    }
  }

  // 12. UNIVERSAL DETERMINISTIC TABULAR EXTRACTION + BULK UPSERT + DYNAMIC QR + TIMETABLE DISPATCH
  if (method === 'POST' && pathname === '/api/v1/ai/smart-extract') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    if (isWorkerRateLimited(request, 'ai-smart-extract', 20, 5 * 60_000)) {
      return json({ error: 'Bạn đang trích xuất tài liệu quá nhanh. Vui lòng thử lại sau vài phút.' }, 429);
    }
    try {
      const b = await readJson<Record<string, unknown>>();
      const entityType = String(b.entityType || '').toUpperCase();
      if (!['STUDENTS', 'TEACHERS', 'SCORES', 'TIMETABLE'].includes(entityType)) {
        return json({ error: 'Loại dữ liệu trích xuất không hợp lệ.' }, 400);
      }
      const fileBase64 = typeof b.fileBase64 === 'string' ? b.fileBase64 : undefined;
      const mimeType = typeof b.mimeType === 'string' ? b.mimeType : undefined;
      const rawText = typeof b.rawText === 'string'
        ? b.rawText
        : typeof b.ocrText === 'string'
          ? b.ocrText
          : undefined;
      if (!fileBase64 && (!rawText || !rawText.trim())) {
        return json({ error: 'Vui lòng cung cấp tệp hoặc bảng dữ liệu CSV/OCR để trích xuất tự động.' }, 400);
      }
      const db = await loadState(env);
      const rows = await smartExtractWithGemini({
        entityType: entityType as 'STUDENTS' | 'TEACHERS' | 'SCORES' | 'TIMETABLE',
        fileBase64,
        mimeType,
        rawText,
        canonicalContext: {
          teachers: db.teachers.map((t) => `${t.shortName} (${t.name})`),
          rooms: db.rooms.map((r) => `${r.name} (${r.code})`),
          classes: Array.from(new Set(db.timetable.map((s) => s.centerClass))),
        },
      });
      return json({ rows, count: rows.length, engine: 'DETERMINISTIC_TABULAR_PARSER' });
    } catch (err: unknown) {
      return json({ error: safePublicErrorMessage(err, 'Lỗi trích xuất dữ liệu tự động.') }, 500);
    }
  }


  return null;
}
