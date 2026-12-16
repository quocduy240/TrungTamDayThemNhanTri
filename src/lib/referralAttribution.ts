const ATTR_STORAGE_KEY = 'nhantri_lead_attribution_v1';

export interface CapturedAttribution {
  referralCode?: string;
  utmSource?: string;
  utmCampaign?: string;
}

function sanitizeToken(raw: string | null, maxLen = 48): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, maxLen);
}

export function captureReferralFromUrl(): CapturedAttribution {
  if (typeof window === 'undefined') return {};
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = sanitizeToken(params.get('ref') || params.get('referral'), 32).toUpperCase();
    const utmSource = sanitizeToken(params.get('utm_source'), 48);
    const utmCampaign = sanitizeToken(params.get('utm_campaign'), 64);

    const existing = readCapturedAttribution();
    const merged: CapturedAttribution = {
      referralCode: ref || existing.referralCode || undefined,
      utmSource: utmSource || existing.utmSource || undefined,
      utmCampaign: utmCampaign || existing.utmCampaign || undefined,
    };
    if (merged.referralCode || merged.utmSource || merged.utmCampaign) {
      window.sessionStorage.setItem(ATTR_STORAGE_KEY, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return {};
  }
}

export function readCapturedAttribution(): CapturedAttribution {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(ATTR_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as CapturedAttribution;
    return {
      referralCode: parsed.referralCode ? sanitizeToken(parsed.referralCode, 32).toUpperCase() : undefined,
      utmSource: parsed.utmSource ? sanitizeToken(parsed.utmSource, 48) : undefined,
      utmCampaign: parsed.utmCampaign ? sanitizeToken(parsed.utmCampaign, 64) : undefined,
    };
  } catch {
    return {};
  }
}

export function buildParentReferralUrl(studentCode: string): string {
  const cleanCode = String(studentCode || 'PH')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
  const code = cleanCode.startsWith('NT-') ? cleanCode : `NT-${cleanCode || 'PH'}`;
  return `https://daythemnhantri.com/?ref=${encodeURIComponent(code)}`;
}
