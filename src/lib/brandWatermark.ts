import type { SiteConfig } from '../types';

export const OFFICIAL_BRAND_LOGO_PATH = '/assets/aistudio/IMG_9576_37a847ca.JPG';
export const OFFICIAL_DOMAIN = 'daythemnhantri.com';
export const OFFICIAL_CENTER_NAME = 'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ';
export const OFFICIAL_CAMPUS_1 = 'Cơ sở 1: 35 Lý Thường Kiệt, TP. Long Xuyên, Tỉnh An Giang';
export const OFFICIAL_CONTACT_NAME = 'Cô Mẫn';
export const OFFICIAL_CONTACT_PHONE = '0383 884 575';
export const OFFICIAL_CONTACT_PHONE_DIGITS = '0383884575';
export const OFFICIAL_HOTLINE_LABEL = '0383 884 575 (Cô Mẫn)';
export const OFFICIAL_ZALO_URL = 'https://zalo.me/0383884575';

const LEGACY_PHONE_PATTERNS: RegExp[] = [
  /0947\s*376\s*444\s*\(Cô Tâm\)/gi,
  /Cô Tâm\s*[:(]\s*0947\s*376\s*444\)?/gi,
  /0947\s*376\s*444/g,
  /0947376444/g,
  /0987\s*405\s*186/g,
  /0918\s*656\s*265/g,
  /0918\.246\.810/g,
];

function escapeAttr(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function extractPhoneDigits(input?: string): string {
  const digits = String(input || '').replace(/\D/g, '');
  return digits.length >= 9 ? digits : OFFICIAL_CONTACT_PHONE_DIGITS;
}

export function isLegacyDefaultContact(value?: string): boolean {
  const s = String(value || '');
  if (!s.trim()) return false;
  return (
    /0947\s*376\s*444|0947376444|0987\s*405\s*186|0918\s*656\s*265|0918\.246\.810/i.test(s)
  );
}

/**
 * Safely migrates legacy hardcoded contact numbers to Cô Mẫn (0383 884 575)
 * while preserving any new custom contact number configured by Admin in Backend CMS.
 */
export function upgradeLegacyContactText(input?: string): string {
  let out = String(input || '');
  if (!isLegacyDefaultContact(out)) return out;
  out = out.replace(/https?:\/\/zalo\.me\/0947376444/gi, OFFICIAL_ZALO_URL);
  out = out.replace(/0947\s*376\s*444\s*\(Cô Tâm\)/gi, OFFICIAL_HOTLINE_LABEL);
  out = out.replace(/Cô Tâm\s*\(\s*0947\s*376\s*444\s*\)/gi, `${OFFICIAL_CONTACT_NAME} (${OFFICIAL_CONTACT_PHONE})`);
  out = out.replace(/Cô Tâm\s*:\s*0947\s*376\s*444/gi, `${OFFICIAL_CONTACT_NAME}: ${OFFICIAL_CONTACT_PHONE}`);
  for (const rx of LEGACY_PHONE_PATTERNS) {
    out = out.replace(rx, OFFICIAL_CONTACT_PHONE);
  }
  return out;
}

export function resolveContactLinks(siteConfig?: Partial<SiteConfig> | null): {
  hotlineLabel: string;
  hotlineZalo: string;
  phoneDigits: string;
  hotlineDigits: string;
  telHref: string;
  zaloHref: string;
  zaloUrl: string;
  centerName: string;
  domain: string;
  campus1: string;
} {
  const rawHotline = String(siteConfig?.hotlineZalo || '').trim();
  const hotlineLabel =
    rawHotline && !isLegacyDefaultContact(rawHotline)
      ? rawHotline
      : rawHotline
        ? upgradeLegacyContactText(rawHotline)
        : OFFICIAL_HOTLINE_LABEL;
  const phoneDigits = extractPhoneDigits(hotlineLabel);
  const rawZalo = String(siteConfig?.zaloUrl || '').trim();
  let zaloHref = OFFICIAL_ZALO_URL;
  if (rawZalo && /^https?:\/\//i.test(rawZalo)) {
    zaloHref = isLegacyDefaultContact(rawZalo) ? OFFICIAL_ZALO_URL : rawZalo;
  } else if (phoneDigits) {
    zaloHref = `https://zalo.me/${phoneDigits}`;
  }
  return {
    hotlineLabel,
    hotlineZalo: hotlineLabel,
    phoneDigits,
    hotlineDigits: phoneDigits,
    telHref: `tel:${phoneDigits}`,
    zaloHref,
    zaloUrl: zaloHref,
    centerName: String(siteConfig?.centerName || OFFICIAL_CENTER_NAME).trim() || OFFICIAL_CENTER_NAME,
    domain: String(siteConfig?.domain || OFFICIAL_DOMAIN).trim() || OFFICIAL_DOMAIN,
    campus1: String(siteConfig?.campus1 || OFFICIAL_CAMPUS_1).trim() || OFFICIAL_CAMPUS_1,
  };
}

export function resolveBrandLogoUrl(origin?: string): string {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  if (cleanOrigin) {
    if (
      cleanOrigin.endsWith('.JPG') ||
      cleanOrigin.endsWith('.jpg') ||
      cleanOrigin.endsWith('.png') ||
      cleanOrigin.endsWith('.webp') ||
      cleanOrigin.includes(OFFICIAL_BRAND_LOGO_PATH)
    ) {
      return cleanOrigin;
    }
    return `${cleanOrigin}${OFFICIAL_BRAND_LOGO_PATH}`;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${OFFICIAL_BRAND_LOGO_PATH}`;
  }
  return `https://${OFFICIAL_DOMAIN}${OFFICIAL_BRAND_LOGO_PATH}`;
}

/**
 * Shared CSS for official Nhân Trí NT Logo watermark repeated subtly across every printed / PDF page.
 */
export function buildNtWatermarkPrintCss(opts?: {
  opacity?: number;
  logoSizePx?: number;
}): string {
  const opacity = typeof opts?.opacity === 'number' ? Math.max(0.03, Math.min(0.16, opts.opacity)) : 0.065;
  const textOpacity = Math.max(0.03, Number((opacity - 0.01).toFixed(3)));
  const logoSizePx = typeof opts?.logoSizePx === 'number' ? Math.max(180, Math.min(440, opts.logoSizePx)) : 320;
  return `
    body {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .nt-watermark-layer {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .nt-watermark-logo {
      width: ${logoSizePx}px;
      height: ${logoSizePx}px;
      object-fit: contain;
      border-radius: 9999px;
      opacity: ${opacity};
      transform: rotate(-16deg);
      filter: grayscale(10%);
    }
    .nt-watermark-caption {
      margin-top: 8px;
      font-size: 20px;
      font-weight: 800;
      letter-spacing: 0.18em;
      color: #1e3a8a;
      opacity: ${textOpacity};
      transform: rotate(-16deg);
      text-transform: uppercase;
      white-space: nowrap;
    }
    .nt-watermark-domain {
      margin-top: 2px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.22em;
      color: #1e3a8a;
      opacity: ${textOpacity};
      transform: rotate(-16deg);
      white-space: nowrap;
    }
    .nt-doc-foreground {
      position: relative;
      z-index: 1;
    }
    .nt-header-logo-badge {
      width: 52px;
      height: 52px;
      border-radius: 9999px;
      border: 1.5px solid #bfdbfe;
      padding: 2px;
      background: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      overflow: hidden;
    }
    .nt-header-logo-badge img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      border-radius: 9999px;
      display: block;
    }
  `;
}

export function buildNtWatermarkLayerHtml(
  params?:
    | string
    | {
        origin?: string;
        logoUrl?: string;
        domain?: string;
        caption?: string;
      },
  captionOverride?: string,
): string {
  const isStringArg = typeof params === 'string';
  const rawLogo = isStringArg ? params : params?.logoUrl || params?.origin;
  const logoSrc = escapeAttr(resolveBrandLogoUrl(rawLogo));
  const caption = escapeAttr(
    captionOverride || (!isStringArg && params?.caption) || 'TRUNG TÂM NHÂN TRÍ · SINCE 2023',
  );
  const domain = escapeAttr((!isStringArg && params?.domain) || OFFICIAL_DOMAIN);
  return `
    <div class="nt-watermark-layer" aria-hidden="true">
      <img class="nt-watermark-logo" src="${logoSrc}" alt="" />
      <div class="nt-watermark-caption">${caption}</div>
      <div class="nt-watermark-domain">${domain}</div>
    </div>
  `;
}

export function buildNtHeaderLogoHtml(originOrLogoUrl?: string, sizePx = 52): string {
  const logoSrc = escapeAttr(resolveBrandLogoUrl(originOrLogoUrl));
  return `<span class="nt-header-logo-badge" style="width:${sizePx}px;height:${sizePx}px;"><img src="${logoSrc}" width="${sizePx - 6}" height="${sizePx - 6}" alt="Logo Trung Tâm Nhân Trí" /></span>`;
}
