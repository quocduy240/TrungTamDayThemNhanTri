import type { CampusInfo, SiteConfig } from '../types';

export interface ResolvedCampusLocation {
  code: string;
  label: string;
  addressText: string;
  mapUrl: string;
}

export const DEFAULT_CAMPUS_1_TEXT =
  'Cơ sở 1: TT Nhân Trí 1 — 35 Lý Thường Kiệt, P. Long Xuyên, Tỉnh An Giang';
export const DEFAULT_CAMPUS_2_TEXT =
  'Cơ sở 2: TT Nhân Trí 2 — 80B Lê Lợi, P. Long Xuyên, Tỉnh An Giang';

export const DEFAULT_CAMPUS_1_MAP_URL =
  'https://www.google.com/maps/search/?api=1&query=35+L%C3%BD+Th%C6%B0%E1%BB%9Dng+Ki%E1%BB%87t,+Long+Xuy%C3%AAn,+An+Giang';
export const DEFAULT_CAMPUS_2_MAP_URL =
  'https://www.google.com/maps/search/?api=1&query=80B+L%C3%AA+L%E1%BB%A3i,+Long+Xuy%C3%AAn,+An+Giang';

/**
 * Sanitizes an external Google Maps URL or builds a clean Google Maps Search URL
 * directly from the campus address when Admin hasn't pasted a custom pin link yet.
 */
export function resolveCampusMapUrl(addressText: string, configuredMapUrl?: string | null): string {
  const custom = String(configuredMapUrl || '').trim();
  if (/^https?:\/\//i.test(custom)) {
    return custom;
  }
  const cleanQuery = String(addressText || '')
    .replace(/^Cơ sở\s*\d+\s*[:—-]\s*/i, '')
    .replace(/^TT\s*Nh[aâ]n\s*Tr[ií]\s*\d*\s*[:—-]\s*/i, '')
    .trim();
  const query = cleanQuery || 'Trung Tâm Dạy Thêm Nhân Trí, Long Xuyên, An Giang';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * Resolves all visible campus locations (Cơ sở 1, 2, 3...) for the Frontend Footer
 * and contact blocks so each campus sits cleanly on its own line with its own Google Maps link.
 */
export function resolveFooterCampusLocations(
  siteConfig: Partial<SiteConfig>,
  extraCampuses?: CampusInfo[],
): ResolvedCampusLocation[] {
  const out: ResolvedCampusLocation[] = [];

  const c1 = String(siteConfig.campus1 || '').trim();
  if (c1) {
    out.push({
      code: 'CS1',
      label: 'Cơ sở 1',
      addressText: c1,
      mapUrl: resolveCampusMapUrl(c1, siteConfig.campus1MapUrl || DEFAULT_CAMPUS_1_MAP_URL),
    });
  }

  const c2 = String(siteConfig.campus2 || '').trim();
  if (c2) {
    out.push({
      code: 'CS2',
      label: 'Cơ sở 2',
      addressText: c2,
      mapUrl: resolveCampusMapUrl(c2, siteConfig.campus2MapUrl || DEFAULT_CAMPUS_2_MAP_URL),
    });
  }

  const c3 = String(siteConfig.campus3 || '').trim();
  if (c3) {
    out.push({
      code: 'CS3',
      label: 'Cơ sở 3',
      addressText: c3,
      mapUrl: resolveCampusMapUrl(c3, siteConfig.campus3MapUrl),
    });
  }

  // Append any additional active campuses (CS3, CS4...) configured in CampusManagerPanel
  if (Array.isArray(extraCampuses)) {
    for (const c of extraCampuses) {
      if (c.active === false) continue;
      const code = String(c.code || '').toUpperCase();
      if (out.some((item) => item.code === code)) {
        // If CampusManagerPanel has an explicit mapUrl and siteConfig didn't override it, enrich it
        const existing = out.find((item) => item.code === code);
        if (existing && c.mapUrl && /^https?:\/\//i.test(c.mapUrl)) {
          const siteHasCustom =
            (code === 'CS1' && Boolean(siteConfig.campus1MapUrl?.trim())) ||
            (code === 'CS2' && Boolean(siteConfig.campus2MapUrl?.trim())) ||
            (code === 'CS3' && Boolean(siteConfig.campus3MapUrl?.trim()));
          if (!siteHasCustom) {
            existing.mapUrl = c.mapUrl.trim();
          }
        }
        continue;
      }
      const lineText = c.address ? `${c.name}: ${c.address}` : c.name;
      out.push({
        code,
        label: c.name,
        addressText: lineText,
        mapUrl: resolveCampusMapUrl(lineText, c.mapUrl),
      });
    }
  }

  return out;
}
