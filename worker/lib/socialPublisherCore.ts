import type { UserRole } from '../../src/types.ts';

export type SocialPublishChannel = 'FB_FANPAGE' | 'FB_PERSONAL' | 'ZALO_OA' | 'ZALO_PERSONAL';
export type SocialPublishMode = 'ORGANIC_MANUAL' | 'AUTO_API';
export type SocialImageRatio = '1:1' | '4:5' | '16:9';
export type SocialQueueStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'READY_TO_COPY'
  | 'PUBLISHED'
  | 'FAILED';

export interface SocialPersonaPreset {
  id: string;
  name: string;
  channelDefault: SocialPublishChannel;
  authorLabel: string;
  pronounStyle: string;
  signatureBlock: string;
  defaultHashtags: string;
  defaultUtmSource: string;
  accentColor: string;
  createdAt: string;
  updatedAt: string;
}

export interface SocialPublishQueueItem {
  id: string;
  sourceArticleSlug: string;
  channel: SocialPublishChannel;
  publishMode: SocialPublishMode;
  personaId: string;
  headline: string;
  postBody: string;
  firstComment: string;
  targetUrl: string;
  imageUrl: string;
  imageRatio: SocialImageRatio;
  scheduledAt: string;
  status: SocialQueueStatus;
  externalPostId: string;
  externalPostUrl: string;
  lastError: string;
  createdBy: string;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SocialPublisherStatusPayload {
  ok: true;
  fbFanpageConfigured: boolean;
  zaloOaConfigured: boolean;
  pageIdMasked: string;
  storage: 'D1_SQL' | 'LOCAL_JSON';
}

export interface PublishDispatchResult {
  ok: boolean;
  externalPostId?: string;
  externalPostUrl?: string;
  error?: string;
}

export const ALLOWED_PUBLISHER_ROLES: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER'];
export const VALID_CHANNELS = new Set<SocialPublishChannel>([
  'FB_FANPAGE',
  'FB_PERSONAL',
  'ZALO_OA',
  'ZALO_PERSONAL',
]);
const VALID_MODES = new Set<SocialPublishMode>(['ORGANIC_MANUAL', 'AUTO_API']);
const VALID_RATIOS = new Set<SocialImageRatio>(['1:1', '4:5', '16:9']);
export const VALID_STATUSES = new Set<SocialQueueStatus>([
  'DRAFT',
  'SCHEDULED',
  'READY_TO_COPY',
  'PUBLISHED',
  'FAILED',
]);
const SITE_ORIGIN = 'https://daythemnhantri.com';

export function buildDefaultSocialPersonas(): SocialPersonaPreset[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'persona-nhantri-fanpage',
      name: 'Trung Tâm Nhân Trí Long Xuyên',
      channelDefault: 'FB_FANPAGE',
      authorLabel: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
      pronounStyle: 'Trung tâm / Quý phụ huynh',
      signatureBlock:
        'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ — LONG XUYÊN\nCS1: 35 Lý Thường Kiệt, P. Mỹ Bình · CS2: 80B Lê Lợi, P. Mỹ Bình\nHotline / Zalo Ban Học vụ (Cô Mẫn): 0383.884.575\nWebsite: https://daythemnhantri.com',
      defaultHashtags:
        '#DayThemLongXuyen #TrungTamNhanTri #AnGiang #GDPT2018 #LuyenThiLop10LongXuyen',
      defaultUtmSource: 'fb_fanpage',
      accentColor: '#1e3a8a',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'persona-co-man-zalo',
      name: 'Cô Mẫn — Ban Học vụ Nhân Trí',
      channelDefault: 'ZALO_PERSONAL',
      authorLabel: 'Cô Mẫn · Ban Học vụ Nhân Trí',
      pronounStyle: 'Cô Mẫn / Ba mẹ',
      signatureBlock:
        'Ba mẹ cần xem lịch học hoặc đặt lịch kiểm tra đầu vào miễn phí cho con cứ nhắn trực tiếp Zalo Cô Mẫn: 0383.884.575 nhé!\nCS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, Long Xuyên.',
      defaultHashtags: '#TrungTamNhanTri #DayThemLongXuyen #HocTapAnGiang',
      defaultUtmSource: 'zalo_personal',
      accentColor: '#0f766e',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'persona-vo-quoc-duy',
      name: 'Võ Quốc Duy — Chia sẻ Giáo dục',
      channelDefault: 'FB_PERSONAL',
      authorLabel: 'Võ Quốc Duy · Chia sẻ Giáo dục Long Xuyên',
      pronounStyle: 'Mình / Anh chị',
      signatureBlock:
        'Anh chị phụ huynh ở Long Xuyên cần tham khảo tài liệu hoặc xếp lịch học kèm sát 6–7 em/nhóm cứ nhắn mình hoặc Zalo Cô Mẫn 0383.884.575 nha.',
      defaultHashtags: '#ChiaSeGiaoDuc #DayThemLongXuyen #NhanTriLongXuyen',
      defaultUtmSource: 'fb_personal',
      accentColor: '#b91c1c',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function maskPageId(raw?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (clean.length <= 4) return '****';
  return `${'*'.repeat(Math.min(8, clean.length - 4))}${clean.slice(-4)}`;
}

export function sanitizeChannel(val: unknown): SocialPublishChannel {
  const s = String(val || '').trim().toUpperCase() as SocialPublishChannel;
  return VALID_CHANNELS.has(s) ? s : 'FB_FANPAGE';
}

export function sanitizeMode(val: unknown, channel: SocialPublishChannel): SocialPublishMode {
  const s = String(val || '').trim().toUpperCase() as SocialPublishMode;
  if (channel === 'FB_PERSONAL' || channel === 'ZALO_PERSONAL') return 'ORGANIC_MANUAL';
  return VALID_MODES.has(s) ? s : 'ORGANIC_MANUAL';
}

export function sanitizeRatio(val: unknown): SocialImageRatio {
  const s = String(val || '').trim() as SocialImageRatio;
  return VALID_RATIOS.has(s) ? s : '1:1';
}

export function sanitizeStatus(val: unknown): SocialQueueStatus {
  const s = String(val || '').trim().toUpperCase() as SocialQueueStatus;
  return VALID_STATUSES.has(s) ? s : 'DRAFT';
}

export function sanitizeSafeHttpOrRelativeUrl(raw: unknown, maxLen = 600): string {
  const str = String(raw || '').trim().slice(0, maxLen);
  if (!str) return '';
  if (str.startsWith('/') && !str.startsWith('//')) return str;
  try {
    const u = new URL(str);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return '';
    }
    return u.toString();
  } catch {
    return '';
  }
}

export function toAbsolutePublicUrl(raw: string): string {
  const safe = sanitizeSafeHttpOrRelativeUrl(raw);
  if (!safe) return '';
  return safe.startsWith('/') ? `${SITE_ORIGIN}${safe}` : safe;
}

export function sanitizeColorHex(raw: unknown): string {
  const s = String(raw || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : '#1e3a8a';
}

export function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw || '').trim().slice(0, maxLen);
}

export function normalizeScheduledAtIso(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? '' : dt.toISOString();
}

export async function dispatchToExternalSocialApi(
  post: SocialPublishQueueItem,
  secrets: { fbPageId?: string; fbPageAccessToken?: string; zaloOaAccessToken?: string },
): Promise<PublishDispatchResult> {
  if (post.channel === 'FB_FANPAGE') {
    const pageId = String(secrets.fbPageId || '').trim();
    const token = String(secrets.fbPageAccessToken || '').trim();
    if (!pageId || !token) {
      return {
        ok: false,
        error:
          'Chưa cấu hình FB_PAGE_ID và FB_PAGE_ACCESS_TOKEN trong Cloudflare Secrets. Bạn vẫn có thể đăng hữu cơ bằng nút Copy bài + Tải ảnh.',
      };
    }
    if (!/^[0-9]{4,30}$/.test(pageId)) {
      return { ok: false, error: 'FB_PAGE_ID không đúng định dạng số của Facebook Page.' };
    }
    const absoluteImg = toAbsolutePublicUrl(post.imageUrl);
    const endpoint = absoluteImg
      ? `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/photos`
      : `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/feed`;
    const form = new URLSearchParams();
    form.set('access_token', token);
    if (absoluteImg) {
      form.set('url', absoluteImg);
      form.set('caption', post.postBody);
    } else {
      form.set('message', post.postBody);
      const safeTarget = toAbsolutePublicUrl(post.targetUrl);
      if (safeTarget) form.set('link', safeTarget);
    }
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        id?: string;
        post_id?: string;
        error?: { message?: string };
      };
      if (!resp.ok) {
        return {
          ok: false,
          error: data.error?.message || `Meta Graph API trả về HTTP ${resp.status}`,
        };
      }
      const extId = String(data.post_id || data.id || '');
      if (extId && post.firstComment.trim()) {
        const commentForm = new URLSearchParams();
        commentForm.set('access_token', token);
        commentForm.set('message', post.firstComment.trim());
        await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(extId)}/comments`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: commentForm.toString(),
        }).catch(() => null);
      }
      return {
        ok: true,
        externalPostId: extId,
        externalPostUrl: extId ? `https://www.facebook.com/${extId}` : '',
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Lỗi kết nối Meta Graph API.',
      };
    }
  }

  if (post.channel === 'ZALO_OA') {
    const token = String(secrets.zaloOaAccessToken || '').trim();
    if (!token) {
      return {
        ok: false,
        error:
          'Chưa cấu hình ZALO_OA_ACCESS_TOKEN trong Cloudflare Secrets. Bạn vẫn có thể đăng hữu cơ bằng bộ Copy 1 chạm.',
      };
    }
    const absoluteImg = toAbsolutePublicUrl(post.imageUrl);
    const payload = {
      type: 'normal',
      title: (post.headline || 'Thông báo từ Trung Tâm Nhân Trí').slice(0, 150),
      author: 'Trung Tâm Nhân Trí Long Xuyên',
      cover: absoluteImg
        ? { cover_type: 'photo', photo_url: absoluteImg, status: 'show' }
        : undefined,
      description: post.postBody.slice(0, 300),
      body: [
        { type: 'text', content: post.postBody },
        ...(post.targetUrl
          ? [{ type: 'text', content: `Xem chi tiết tại: ${toAbsolutePublicUrl(post.targetUrl)}` }]
          : []),
      ],
      status: 'show',
      comment: 'show',
    };
    try {
      const resp = await fetch('https://openapi.zalo.me/v2.0/article/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', access_token: token },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        error?: number;
        message?: string;
        data?: { token?: string; id?: string };
      };
      if (!resp.ok || (typeof data.error === 'number' && data.error !== 0)) {
        return {
          ok: false,
          error: data.message || `Zalo OA API trả về lỗi (${data.error ?? resp.status})`,
        };
      }
      const extId = String(data.data?.id || data.data?.token || `zalo_${Date.now()}`);
      return { ok: true, externalPostId: extId, externalPostUrl: '' };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Lỗi kết nối Zalo OA OpenAPI.',
      };
    }
  }

  return {
    ok: false,
    error:
      'Kênh cá nhân (Facebook/Zalo cá nhân) chỉ hỗ trợ chế độ Đăng hữu cơ 1-chạm để đảm bảo an toàn tài khoản.',
  };
}
