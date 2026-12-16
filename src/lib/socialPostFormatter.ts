import type { EditorialArticle } from '../types';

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

export interface ChannelMeta {
  id: SocialPublishChannel;
  label: string;
  shortLabel: string;
  supportsAutoApi: boolean;
  defaultRatio: SocialImageRatio;
  utmSource: string;
  hint: string;
}

export const SOCIAL_CHANNEL_META: Record<SocialPublishChannel, ChannelMeta> = {
  FB_FANPAGE: {
    id: 'FB_FANPAGE',
    label: 'Facebook Fanpage Nhân Trí',
    shortLabel: 'FB Fanpage',
    supportsAutoApi: true,
    defaultRatio: '4:5',
    utmSource: 'fb_fanpage',
    hint: 'Hỗ trợ Đăng tự động qua Meta Graph API hoặc Đăng hữu cơ 1-chạm (tách link xuống Bình luận 1).',
  },
  FB_PERSONAL: {
    id: 'FB_PERSONAL',
    label: 'Facebook Cá nhân (Anh Duy / Cô Mẫn)',
    shortLabel: 'FB Cá nhân',
    supportsAutoApi: false,
    defaultRatio: '4:5',
    utmSource: 'fb_personal',
    hint: 'Giọng kể chuyện tự nhiên, tách link sang Bình luận 1 để tránh bóp tương tác — 1 chạm Copy + Tải ảnh.',
  },
  ZALO_OA: {
    id: 'ZALO_OA',
    label: 'Zalo OA Nhân Trí',
    shortLabel: 'Zalo OA',
    supportsAutoApi: true,
    defaultRatio: '16:9',
    utmSource: 'zalo_oa',
    hint: 'Hỗ trợ Đăng tự động qua Zalo OA OpenAPI hoặc Copy bản tin chuẩn.',
  },
  ZALO_PERSONAL: {
    id: 'ZALO_PERSONAL',
    label: 'Zalo Cá nhân / Nhóm Phụ huynh',
    shortLabel: 'Zalo Cá nhân',
    supportsAutoApi: false,
    defaultRatio: '1:1',
    utmSource: 'zalo_personal',
    hint: 'Giọng ấm áp, không spam hashtag, kèm ảnh vuông 1080×1080 & link trực tiếp.',
  },
};

export interface FormatSocialPostInput {
  article?: EditorialArticle | null;
  customTitle?: string;
  customSummary?: string;
  customTargetPath?: string;
  channel: SocialPublishChannel;
  persona: SocialPersonaPreset;
}

export interface FormattedSocialPostDraft {
  headline: string;
  subtitle: string;
  badgeLabel: string;
  postBody: string;
  firstComment: string;
  targetUrl: string;
  sourceArticleSlug: string;
  suggestedRatio: SocialImageRatio;
}

const SITE_ORIGIN = 'https://daythemnhantri.com';

export function cleanTemplateTokens(raw?: string): string {
  return String(raw || '')
    .replace(/\{\{[^}]{1,80}\}\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractArticlePlainHighlights(article?: EditorialArticle | null): string[] {
  if (!article) return [];
  const points: string[] = [];
  const excerpt = cleanTemplateTokens(article.excerpt);
  if (excerpt) points.push(excerpt);
  const rawHtml = String(article.contentHtml || '');
  if (rawHtml) {
    const stripped = rawHtml
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|li|h2|h3|div)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"');
    const lines = stripped
      .split('\n')
      .map((l) => cleanTemplateTokens(l))
      .filter((l) => l.length >= 28 && l.length <= 240);
    for (const ln of lines) {
      if (points.length >= 4) break;
      if (!points.some((p) => p.slice(0, 36).toLowerCase() === ln.slice(0, 36).toLowerCase())) {
        points.push(ln);
      }
    }
  }
  return points.slice(0, 4);
}

export function buildTrackedTargetUrl(params: {
  articleSlug?: string;
  customPath?: string;
  channel: SocialPublishChannel;
  personaUtmSource?: string;
}): string {
  const channelUtm = SOCIAL_CHANNEL_META[params.channel].utmSource;
  const utmSource = (params.personaUtmSource || channelUtm).trim().toLowerCase() || channelUtm;
  const slug = String(params.articleSlug || '')
    .trim()
    .replace(/[^a-zA-Z0-9-]/g, '');

  if (slug) {
    return `${SITE_ORIGIN}/bai-viet/${encodeURIComponent(slug)}?utm_source=${encodeURIComponent(
      utmSource,
    )}&utm_medium=social&utm_campaign=${encodeURIComponent(slug)}`;
  }

  const rawPath = String(params.customPath || '/#du-toan-30s').trim();
  const hashIndex = rawPath.indexOf('#');
  const hashPart = hashIndex >= 0 ? rawPath.slice(hashIndex) : '';
  const pathWithoutHash = (hashIndex >= 0 ? rawPath.slice(0, hashIndex) : rawPath) || '/';
  const basePath = pathWithoutHash.startsWith('http')
    ? pathWithoutHash
    : `${SITE_ORIGIN}${pathWithoutHash.startsWith('/') ? '' : '/'}${pathWithoutHash}`;
  const sep = basePath.includes('?') ? '&' : '?';
  const campaign = hashPart ? hashPart.replace(/^#/, '') : 'nhantri_social';
  return `${basePath}${sep}utm_source=${encodeURIComponent(
    utmSource,
  )}&utm_medium=social&utm_campaign=${encodeURIComponent(campaign)}${hashPart}`;
}

function parsePronouns(pronounStyle: string): { self: string; reader: string } {
  const parts = String(pronounStyle || '')
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    self: parts[0] || 'Trung tâm',
    reader: parts[1] || 'Quý phụ huynh',
  };
}

export function formatSocialPostDraft(input: FormatSocialPostInput): FormattedSocialPostDraft {
  const { article, channel, persona } = input;
  const channelMeta = SOCIAL_CHANNEL_META[channel];
  const { self, reader } = parsePronouns(persona.pronounStyle);

  const headline =
    cleanTemplateTokens(input.customTitle) ||
    cleanTemplateTokens(article?.title) ||
    'Lộ trình kèm sát nhóm nhỏ 6–7 học sinh tại Nhân Trí Long Xuyên';

  const highlights = extractArticlePlainHighlights(article);
  const summary =
    cleanTemplateTokens(input.customSummary) ||
    highlights[0] ||
    'Phân nhóm trả bài 6–7 học sinh theo đúng năng lực, giáo viên bộ môn và giáo viên trả bài phối hợp mỗi buổi học.';

  const badgeLabel =
    cleanTemplateTokens(article?.category) ||
    (channel === 'ZALO_OA' ? 'Bản tin Học vụ Nhân Trí' : 'Chia sẻ Giáo dục Long Xuyên');

  const targetUrl = buildTrackedTargetUrl({
    articleSlug: article?.slug,
    customPath: input.customTargetPath,
    channel,
    personaUtmSource: channelMeta.utmSource,
  });

  const extraBullets = highlights.slice(1, 3);
  const bulletLines =
    extraBullets.length > 0
      ? extraBullets.map((b) => `• ${b}`).join('\n')
      : [
          '• Mô hình lớp kèm sát 6–7 học sinh/nhóm trả bài, kiểm tra bài cũ trước khi học bài mới.',
          '• Xếp lịch học bù Thể dục tối 17h30–19h00 linh hoạt cho học sinh THCS & THPT Long Xuyên.',
        ].join('\n');

  const signature = persona.signatureBlock.trim();
  const hashtags = persona.defaultHashtags.trim();

  if (channel === 'FB_FANPAGE') {
    const postBody = [
      `[${badgeLabel.toUpperCase()}] ${headline}`,
      '',
      `${reader} thân mến,`,
      summary,
      '',
      'Điểm nổi bật dành cho học sinh tại Long Xuyên:',
      bulletLines,
      '',
      `👉 ${self} đã để link bài viết chi tiết & công cụ dự toán học phí 30 giây ngay ở BÌNH LUẬN ĐẦU TIÊN bên dưới để ${reader.toLowerCase()} xem nhanh!`,
      '',
      signature,
      hashtags ? `\n${hashtags}` : '',
    ]
      .filter((line) => line !== undefined)
      .join('\n')
      .trim();

    const firstComment = [
      `📌 Xem chi tiết bài viết & đăng ký kiểm tra đầu vào miễn phí tại đây:`,
      targetUrl,
      `📞 Zalo Ban Học vụ (Cô Mẫn): 0383.884.575 · CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, Long Xuyên.`,
    ].join('\n');

    return {
      headline,
      subtitle: summary,
      badgeLabel,
      postBody,
      firstComment,
      targetUrl,
      sourceArticleSlug: article?.slug || '',
      suggestedRatio: channelMeta.defaultRatio,
    };
  }

  if (channel === 'FB_PERSONAL') {
    const postBody = [
      `${headline}`,
      '',
      `${self} chia sẻ nhanh cùng ${reader.toLowerCase()} ở Long Xuyên vài lưu ý thực tế trong quá trình đồng hành cùng các em:`,
      '',
      summary,
      '',
      bulletLines,
      '',
      `Bài viết đầy đủ và bảng dự toán lịch học ${self.toLowerCase()} xin phép để gọn ở BÌNH LUẬN ĐẦU TIÊN bên dưới cho dễ đọc nha.`,
      '',
      signature,
      hashtags ? `\n${hashtags}` : '',
    ]
      .join('\n')
      .trim();

    const firstComment = `Link bài viết đầy đủ & tra cứu lịch học Nhân Trí ${self.toLowerCase()} để ở đây nha ${reader.toLowerCase()}: ${targetUrl}`;

    return {
      headline,
      subtitle: summary,
      badgeLabel,
      postBody,
      firstComment,
      targetUrl,
      sourceArticleSlug: article?.slug || '',
      suggestedRatio: channelMeta.defaultRatio,
    };
  }

  if (channel === 'ZALO_OA') {
    const postBody = [
      `THÔNG TIN HỌC VỤ · ${headline.toUpperCase()}`,
      '',
      `Kính gửi ${reader},`,
      summary,
      '',
      bulletLines,
      '',
      `Xem chi tiết & dự toán học phí trực tuyến: ${targetUrl}`,
      '',
      signature,
    ]
      .join('\n')
      .trim();

    return {
      headline,
      subtitle: summary,
      badgeLabel,
      postBody,
      firstComment: '',
      targetUrl,
      sourceArticleSlug: article?.slug || '',
      suggestedRatio: channelMeta.defaultRatio,
    };
  }

  // ZALO_PERSONAL: warm, conversational, zero spam hashtags, inline direct link
  const postBody = [
    `${reader} ơi, ${self.toLowerCase()} gửi chia sẻ nhanh về chủ đề "${headline}" ạ:`,
    '',
    summary,
    '',
    bulletLines,
    '',
    `Xem bài chi tiết tại đây nhé: ${targetUrl}`,
    '',
    signature,
  ]
    .join('\n')
    .trim();

  return {
    headline,
    subtitle: summary,
    badgeLabel,
    postBody,
    firstComment: '',
    targetUrl,
    sourceArticleSlug: article?.slug || '',
    suggestedRatio: channelMeta.defaultRatio,
  };
}

export function formatVietnamScheduledLabel(iso?: string): string {
  if (!iso) return 'Chưa hẹn giờ';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(dt);
  } catch {
    return dt.toLocaleString('vi-VN');
  }
}
