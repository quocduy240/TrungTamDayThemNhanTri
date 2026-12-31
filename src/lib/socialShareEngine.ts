/**
 * 1-Tap Social Sharing Engine (Zero-LLM, Safe URL Validation).
 * Builds verified share intents for popular social platforms in Vietnam & globally:
 * Zalo, Facebook, Messenger, Threads, X (Twitter), Telegram, LinkedIn, Copy Link, and Native Web Share.
 */

export type SocialSharePlatform =
  | 'zalo'
  | 'facebook'
  | 'messenger'
  | 'threads'
  | 'x'
  | 'telegram'
  | 'linkedin';

export interface SharePayloadInput {
  title: string;
  text?: string;
  url?: string;
  hashtags?: string[];
  zaloUrl?: string;
  appendUtm?: boolean;
}

export interface SocialShareLinkItem {
  id: SocialSharePlatform;
  label: string;
  shortLabel: string;
  href: string;
  copyMessageOnClick?: boolean;
  accentBg: string;
  accentText: string;
  accentHover: string;
}

const DEFAULT_ORIGIN = 'https://daythemnhantri.com';
const DEFAULT_FALLBACK_URL = `${DEFAULT_ORIGIN}/`;
const DEFAULT_SITE_SUFFIX = 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí (Long Xuyên)';

/**
 * Strictly validates that a share URL uses http: or https: protocol.
 * Rejects javascript:, data:, vbscript:, or malformed strings.
 */
export function normalizeShareUrl(rawUrl?: string | null): string {
  const candidate = String(rawUrl || '').trim();
  if (!candidate) {
    if (typeof window !== 'undefined' && window.location?.href) {
      return normalizeShareUrl(window.location.href);
    }
    return DEFAULT_FALLBACK_URL;
  }

  if (candidate.startsWith('/')) {
    try {
      const resolved = new URL(candidate, DEFAULT_ORIGIN);
      if (resolved.protocol === 'https:' || resolved.protocol === 'http:') {
        return resolved.toString();
      }
    } catch {
      return DEFAULT_FALLBACK_URL;
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_FALLBACK_URL;
    }
    return parsed.toString();
  } catch {
    return DEFAULT_FALLBACK_URL;
  }
}

export function appendShareUtm(url: string, platform: SocialSharePlatform): string {
  const safeUrl = normalizeShareUrl(url);
  try {
    const parsed = new URL(safeUrl);
    if (!parsed.searchParams.has('utm_source')) {
      parsed.searchParams.set('utm_source', platform);
    }
    if (!parsed.searchParams.has('utm_medium')) {
      parsed.searchParams.set('utm_medium', 'social_share');
    }
    return parsed.toString();
  } catch {
    return safeUrl;
  }
}

export function buildFormattedShareText(input: SharePayloadInput): string {
  const cleanTitle = String(input.title || '').replace(/\s+/g, ' ').trim();
  const cleanText = String(input.text || '').replace(/\s+/g, ' ').trim();
  if (cleanText && cleanTitle && !cleanText.toLowerCase().includes(cleanTitle.toLowerCase())) {
    return `${cleanTitle} — ${cleanText}`.slice(0, 240);
  }
  if (cleanText) return cleanText.slice(0, 240);
  if (cleanTitle) return `${cleanTitle} — ${DEFAULT_SITE_SUFFIX}`.slice(0, 240);
  return DEFAULT_SITE_SUFFIX;
}

export function buildSocialShareUrl(
  platform: SocialSharePlatform,
  input: SharePayloadInput,
): string {
  const baseUrl = normalizeShareUrl(input.url);
  const trackedUrl = input.appendUtm === false ? baseUrl : appendShareUtm(baseUrl, platform);
  const shareText = buildFormattedShareText(input);
  const hashtagPart =
    input.hashtags && input.hashtags.length > 0
      ? ' ' +
        input.hashtags
          .map((tag) => tag.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, ''))
          .filter(Boolean)
          .slice(0, 3)
          .map((tag) => `#${tag}`)
          .join(' ')
      : '';

  switch (platform) {
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(trackedUrl)}&quote=${encodeURIComponent(shareText)}`;

    case 'zalo': {
      const customZalo = input.zaloUrl ? normalizeShareUrl(input.zaloUrl) : '';
      if (customZalo && /^https:\/\/(zalo\.me|chat\.zalo\.me)\//i.test(customZalo)) {
        return customZalo;
      }
      return 'https://chat.zalo.me/';
    }

    case 'messenger':
      return 'https://www.messenger.com/';

    case 'threads':
      return `https://www.threads.net/intent/post?text=${encodeURIComponent(`${shareText}${hashtagPart}\n${trackedUrl}`)}`;

    case 'x': {
      const xText = `${shareText}${hashtagPart}`.slice(0, 210);
      return `https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}&url=${encodeURIComponent(trackedUrl)}`;
    }

    case 'telegram':
      return `https://t.me/share/url?url=${encodeURIComponent(trackedUrl)}&text=${encodeURIComponent(shareText)}`;

    case 'linkedin':
      return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(trackedUrl)}`;
  }
}

export function buildAllSocialShareLinks(input: SharePayloadInput): SocialShareLinkItem[] {
  return [
    {
      id: 'zalo',
      label: 'Zalo (Chép & Mở)',
      shortLabel: 'Zalo',
      href: buildSocialShareUrl('zalo', input),
      copyMessageOnClick: true,
      accentBg: 'bg-[#0068FF]/10 border-[#0068FF]/25',
      accentText: 'text-[#0068FF]',
      accentHover: 'hover:bg-[#0068FF] hover:text-white hover:border-[#0068FF]',
    },
    {
      id: 'facebook',
      label: 'Facebook',
      shortLabel: 'Facebook',
      href: buildSocialShareUrl('facebook', input),
      accentBg: 'bg-[#1877F2]/10 border-[#1877F2]/25',
      accentText: 'text-[#1877F2]',
      accentHover: 'hover:bg-[#1877F2] hover:text-white hover:border-[#1877F2]',
    },
    {
      id: 'messenger',
      label: 'Messenger (Chép & Mở)',
      shortLabel: 'Messenger',
      href: buildSocialShareUrl('messenger', input),
      copyMessageOnClick: true,
      accentBg: 'bg-indigo-50 border-indigo-200',
      accentText: 'text-indigo-700',
      accentHover: 'hover:bg-indigo-600 hover:text-white hover:border-indigo-600',
    },
    {
      id: 'threads',
      label: 'Threads',
      shortLabel: 'Threads',
      href: buildSocialShareUrl('threads', input),
      accentBg: 'bg-slate-100 border-slate-200',
      accentText: 'text-slate-900',
      accentHover: 'hover:bg-slate-900 hover:text-white hover:border-slate-900',
    },
    {
      id: 'x',
      label: 'X (Twitter)',
      shortLabel: 'X',
      href: buildSocialShareUrl('x', input),
      accentBg: 'bg-slate-100 border-slate-200',
      accentText: 'text-slate-800',
      accentHover: 'hover:bg-slate-950 hover:text-white hover:border-slate-950',
    },
    {
      id: 'telegram',
      label: 'Telegram',
      shortLabel: 'Telegram',
      href: buildSocialShareUrl('telegram', input),
      accentBg: 'bg-sky-50 border-sky-200',
      accentText: 'text-sky-700',
      accentHover: 'hover:bg-sky-600 hover:text-white hover:border-sky-600',
    },
    {
      id: 'linkedin',
      label: 'LinkedIn',
      shortLabel: 'LinkedIn',
      href: buildSocialShareUrl('linkedin', input),
      accentBg: 'bg-blue-50 border-blue-200',
      accentText: 'text-[#0A66C2]',
      accentHover: 'hover:bg-[#0A66C2] hover:text-white hover:border-[#0A66C2]',
    },
  ];
}

export async function copyTextSafely(value: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fall through to legacy textarea fallback
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function supportsNativeWebShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export async function triggerNativeWebShare(input: SharePayloadInput): Promise<boolean> {
  if (!supportsNativeWebShare()) return false;
  const safeUrl = normalizeShareUrl(input.url);
  const shareText = buildFormattedShareText(input);
  try {
    await navigator.share({
      title: input.title || DEFAULT_SITE_SUFFIX,
      text: shareText,
      url: safeUrl,
    });
    return true;
  } catch {
    return false;
  }
}
