import type { FrontendMode, PromoBanner } from '../types';

export function sanitizeSafeUrl(url: string, allowDataImage = false): string {
  const trimmed = String(url || '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('#')) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.username || parsed.password) return '';
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
      return parsed.toString();
    } catch {
      return '';
    }
  }
  if (lower.startsWith('mailto:') || lower.startsWith('tel:')) {
    return trimmed;
  }
  if (
    allowDataImage &&
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

export function isBannerVisibleNow(
  banner: PromoBanner,
  mode: FrontendMode,
  now = new Date(),
): boolean {
  if (!banner.active) return false;
  if (banner.audience !== 'ALL' && banner.audience !== mode) return false;
  const todayStr = now.toISOString().slice(0, 10);
  if (banner.startDate && banner.startDate.length >= 10 && todayStr < banner.startDate.slice(0, 10)) {
    return false;
  }
  if (banner.endDate && banner.endDate.length >= 10 && todayStr > banner.endDate.slice(0, 10)) {
    return false;
  }
  return true;
}
