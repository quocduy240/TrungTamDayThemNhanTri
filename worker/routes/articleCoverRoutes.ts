/**
 * Phase 5 — Zero-Duplication 2-Layer Article Cover Media Route
 *
 * Route: `GET /api/v1/media/articles/:code-:slug.(webp|svg)`
 * - Layer 1 (Real R2 Photo): If `.webp` requested and object exists in R2 at
 *   `public/brand-gallery/articles/{pillar}/{code}-{slug}.webp`, serves it immediately
 *   with `Cache-Control: public, max-age=31536000, immutable` and Edge Cache.
 * - Layer 2 (Deterministic Editorial SVG Cover < 10 KB): If `.svg` requested OR real
 *   WebP is not yet uploaded to R2, renders a bespoke 1200x675 magazine SVG cover
 *   carrying the pillar palette, unique geometric motif per articleIndex, wrapped title,
 *   badge `CẨM NANG NHÂN TRÍ · {code}`, diagonal watermark (0.08), and safe bottom bar
 *   `#0F2942` (`NHÂN TRÍ · daythemnhantri.com · 0383.88.45.75`).
 */
import type { WorkerRouteContext } from './routeContext.ts';
import {
  ARTICLE_MEDIA_BY_CODE,
  ARTICLE_MEDIA_BY_SLUG,
  PILLAR_PALETTES,
  type ArticleMediaSlot,
  type ArticlePillarCode,
} from '../../src/lib/articleMediaRegistry.ts';

const ARTICLE_COVER_PATH_RE =
  /^\/api\/v1\/media\/articles\/([A-F]-(?:0[1-9]|10))-([a-z0-9][a-z0-9-]{1,130})\.(webp|svg)$/i;

const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const SVG_FALLBACK_CACHE_CONTROL =
  'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400';
const SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'";

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getEdgeDefaultCache(): Cache | null {
  try {
    const maybeCaches = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
    return maybeCaches?.default || null;
  } catch {
    return null;
  }
}

function wrapVietnameseTitle(title: string, maxCharsPerLine = 32, maxLines = 3): string[] {
  const words = String(title || '')
    .replace(/\{\{[^}]+\}\}/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (words.length === 0) return ['Cẩm nang Học thuật Trung Tâm Nhân Trí'];

  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  const usedWords = lines.join(' ').split(' ').length;
  if (usedWords < words.length && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] =
      last.length > maxCharsPerLine - 1 ? `${last.slice(0, maxCharsPerLine - 1)}…` : `${last}…`;
  }
  return lines;
}

/**
 * Generates a unique geometric right-hand motif per `articleIndex` (1..60) so every
 * cover SVG has distinct visual geometry even within the same pillar.
 */
function buildUniqueGeometricMotif(orderNum: number, accentHex: string): string {
  const idx = Math.max(1, orderNum);
  const variant = idx % 6;
  const shiftY = ((idx * 17) % 64) - 32;
  const radius = 84 + ((idx * 13) % 44);

  if (variant === 0) {
    return [
      `<circle cx="995" cy="${265 + shiftY}" r="${radius}" fill="none" stroke="${accentHex}" stroke-opacity="0.34" stroke-width="3"/>`,
      `<circle cx="1055" cy="${335 - shiftY}" r="${Math.round(radius * 0.62)}" fill="${accentHex}" fill-opacity="0.14"/>`,
      `<rect x="880" y="${155 + Math.round(shiftY / 2)}" width="96" height="96" rx="20" fill="#FFFFFF" fill-opacity="0.08" transform="rotate(${(idx * 9) % 35} 928 203)"/>`,
    ].join('');
  }
  if (variant === 1) {
    return [
      `<rect x="860" y="${150 + shiftY}" width="250" height="250" rx="34" fill="#FFFFFF" fill-opacity="0.06" stroke="${accentHex}" stroke-opacity="0.32" stroke-width="2.5" transform="rotate(${8 + (idx % 12)} 985 275)"/>`,
      `<circle cx="1030" cy="${230 - shiftY}" r="58" fill="${accentHex}" fill-opacity="0.18"/>`,
      `<line x1="830" y1="450" x2="1120" y2="${220 + shiftY}" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2"/>`,
    ].join('');
  }
  if (variant === 2) {
    return [
      `<polygon points="990,${120 + shiftY} 1130,360 850,360" fill="${accentHex}" fill-opacity="0.14" stroke="${accentHex}" stroke-opacity="0.36" stroke-width="2.5"/>`,
      `<circle cx="910" cy="${210 - shiftY}" r="42" fill="#FFFFFF" fill-opacity="0.1"/>`,
      `<circle cx="1075" cy="${415 + Math.round(shiftY / 2)}" r="26" fill="${accentHex}" fill-opacity="0.28"/>`,
    ].join('');
  }
  if (variant === 3) {
    return [
      `<rect x="865" y="${175 + shiftY}" width="220" height="36" rx="18" fill="${accentHex}" fill-opacity="0.22"/>`,
      `<rect x="905" y="${235 + shiftY}" width="180" height="36" rx="18" fill="#FFFFFF" fill-opacity="0.12"/>`,
      `<rect x="845" y="${295 + shiftY}" width="240" height="36" rx="18" fill="${accentHex}" fill-opacity="0.14"/>`,
      `<circle cx="1065" cy="${395 - shiftY}" r="52" fill="none" stroke="#FFFFFF" stroke-opacity="0.28" stroke-width="3"/>`,
    ].join('');
  }
  if (variant === 4) {
    return [
      `<path d="M840 ${380 + shiftY} Q 960 ${140 - shiftY} 1130 ${260 + shiftY}" fill="none" stroke="${accentHex}" stroke-opacity="0.48" stroke-width="4"/>`,
      `<path d="M820 ${430 + shiftY} Q 980 ${210 - shiftY} 1150 ${320 + shiftY}" fill="none" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="2"/>`,
      `<circle cx="980" cy="${245 + Math.round(shiftY / 2)}" r="16" fill="${accentHex}"/>`,
      `<circle cx="1090" cy="${285 + shiftY}" r="11" fill="#FFFFFF" fill-opacity="0.8"/>`,
    ].join('');
  }
  return [
    `<circle cx="985" cy="${280 + shiftY}" r="${radius}" fill="${accentHex}" fill-opacity="0.12"/>`,
    `<circle cx="985" cy="${280 + shiftY}" r="${Math.round(radius * 0.66)}" fill="none" stroke="#FFFFFF" stroke-opacity="0.26" stroke-width="2" stroke-dasharray="8 8"/>`,
    `<rect x="945" y="${240 + shiftY}" width="80" height="80" rx="18" fill="#FFFFFF" fill-opacity="0.12"/>`,
  ].join('');
}

export function buildArticleEditorialCoverSvg(slot: {
  articleCode: string;
  orderNum: number;
  pillarCode: ArticlePillarCode;
  title: string;
  photoType: string;
  caption?: string;
}): string {
  const palette = PILLAR_PALETTES[slot.pillarCode] || PILLAR_PALETTES.A;
  const lines = wrapVietnameseTitle(slot.title, 31, 3);
  const motif = buildUniqueGeometricMotif(slot.orderNum, palette.accentHex);
  const photoBadge =
    slot.photoType === 'STEM_SHOWCASE'
      ? 'STEM LAB SHOWCASE'
      : slot.photoType === 'INFOGRAPHIC'
        ? 'INFOGRAPHIC SƯ PHẠM'
        : 'CẨM NANG THỰC TIỄN';
  const subtitle = (slot.caption || palette.label).slice(0, 74);

  const titleYStart = lines.length === 3 ? 252 : lines.length === 2 ? 276 : 306;
  const titleSvg = lines
    .map(
      (line, idx) =>
        `<text x="68" y="${titleYStart + idx * 62}" fill="#FFFFFF" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="44" font-weight="800" letter-spacing="-0.5">${escapeXml(line)}</text>`,
    )
    .join('');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" role="img" aria-label="${escapeXml(`${slot.articleCode} - ${slot.title}`)}">`,
    '<defs>',
    '<linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">',
    `<stop offset="0%" stop-color="${palette.primaryHex}"/>`,
    `<stop offset="100%" stop-color="${palette.secondaryHex}"/>`,
    '</linearGradient>',
    '</defs>',
    '<rect width="1200" height="675" fill="url(#bgGrad)"/>',
    '<rect x="0" y="0" width="1200" height="675" fill="#0F172A" fill-opacity="0.16"/>',
    // Subtle decorative geometric motif unique to this article index
    motif,
    // Diagonal anti-copy center watermark (opacity 0.08)
    '<g transform="translate(600 320) rotate(-16)" opacity="0.08">',
    '<text x="0" y="0" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="44" font-weight="800" letter-spacing="4">NHÂN TRÍ · daythemnhantri.com</text>',
    '</g>',
    // Top-left editorial badge: CẨM NANG NHÂN TRÍ · A-01
    '<rect x="68" y="54" width="338" height="44" rx="10" fill="#0F2942" fill-opacity="0.88" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="1.5"/>',
    `<rect x="80" y="66" width="10" height="20" rx="4" fill="${palette.accentHex}"/>`,
    `<text x="104" y="82" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="17" font-weight="800" letter-spacing="0.8">CẨM NANG NHÂN TRÍ · ${escapeXml(slot.articleCode)}</text>`,
    // Secondary pillar pill
    `<rect x="420" y="54" width="230" height="44" rx="10" fill="#FFFFFF" fill-opacity="0.14"/>`,
    `<text x="440" y="82" fill="${palette.badgeTextHex}" font-family="system-ui,-apple-system,sans-serif" font-size="14" font-weight="700" letter-spacing="0.6">${escapeXml(photoBadge)}</text>`,
    // Pillar eyebrow label
    `<text x="68" y="168" fill="${palette.accentHex}" font-family="system-ui,-apple-system,sans-serif" font-size="20" font-weight="800" letter-spacing="0.5">${escapeXml(palette.label.toUpperCase())}</text>`,
    `<rect x="68" y="182" width="112" height="5" rx="2.5" fill="${palette.accentHex}"/>`,
    // Multi-line wrapped article title
    titleSvg,
    // Editorial subtitle & Zero-LLM live sync note
    `<text x="68" y="486" fill="#E2E8F0" font-family="system-ui,-apple-system,sans-serif" font-size="20" font-weight="500">${escapeXml(subtitle)}</text>`,
    `<text x="68" y="528" fill="#CBD5E1" font-family="system-ui,-apple-system,sans-serif" font-size="16" font-weight="600">Đồng bộ học phí TT29 &amp; lịch học Long Xuyên · Sĩ số vàng 6–7 HS/nhóm · Bài số ${String(slot.orderNum).padStart(2, '0')}/60</text>`,
    // Safe Bottom Bar (#0F2942, height 48px, opacity 0.90)
    '<rect x="0" y="627" width="1200" height="48" fill="#0F2942" fill-opacity="0.90"/>',
    '<rect x="0" y="627" width="1200" height="2" fill="#FFFFFF" fill-opacity="0.18"/>',
    '<text x="40" y="657" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="17" font-weight="800" letter-spacing="0.5">NHÂN TRÍ · daythemnhantri.com · 0383.88.45.75</text>',
    '<text x="1160" y="657" text-anchor="end" fill="#FDE68A" font-family="system-ui,-apple-system,sans-serif" font-size="15" font-weight="700">CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, Long Xuyên</text>',
    '</svg>',
  ].join('');
}

function resolveSlotFromParams(
  codeRaw: string,
  slugRaw: string,
): ArticleMediaSlot {
  const code = codeRaw.toUpperCase();
  const slug = slugRaw.toLowerCase();
  const byCode = ARTICLE_MEDIA_BY_CODE.get(code);
  if (byCode) return byCode;
  const bySlug = ARTICLE_MEDIA_BY_SLUG.get(slug);
  if (bySlug) return bySlug;

  const pillarCode = (code[0] as ArticlePillarCode) || 'A';
  const slotNum = parseInt(code.slice(2), 10) || 1;
  const pillarIdx = Math.max(1, 'ABCDEF'.indexOf(pillarCode) + 1) as 1 | 2 | 3 | 4 | 5 | 6;
  const orderNum = (pillarIdx - 1) * 10 + slotNum;
  const humanized = slug.replace(/-/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
  return {
    articleId: `art-${String(orderNum).padStart(2, '0')}`,
    articleCode: code,
    orderNum,
    pillar: pillarIdx,
    pillarCode,
    slug,
    title: humanized,
    r2Key: `public/brand-gallery/articles/${pillarCode}/${code}-${slug}.webp`,
    publicUrl: `/api/v1/media/articles/${code}-${slug}.webp`,
    svgFallbackUrl: `/api/v1/media/articles/${code}-${slug}.svg`,
    photoType: 'INFOGRAPHIC',
    shotPrompt: 'Cẩm nang học thuật Trung Tâm Nhân Trí Long Xuyên',
    altText: `${humanized} — Trung Tâm Nhân Trí (${code})`,
    caption: `Cẩm nang học thuật Trung Tâm Nhân Trí (${code})`,
    diagramSlug: 'quy-trinh-thong-tu-29',
    croWidgetType: 'DIAGNOSTIC_60S',
  };
}

export async function handleArticleCoverRoutes(
  c: WorkerRouteContext,
): Promise<Response | null> {
  const { request, method, pathname, env, ctx, json } = c;
  if (!pathname.startsWith('/api/v1/media/articles/')) return null;

  if (method !== 'GET' && method !== 'HEAD') {
    return json({ error: 'Phương thức không được hỗ trợ cho ảnh bìa bài viết.' }, 405);
  }

  const match = pathname.match(ARTICLE_COVER_PATH_RE);
  if (!match) {
    return json({ error: 'Đường dẫn ảnh bài viết không hợp lệ (định dạng A-01-slug.webp|svg).' }, 400);
  }

  const code = match[1].toUpperCase();
  const slug = match[2].toLowerCase();
  const ext = match[3].toLowerCase() as 'webp' | 'svg';
  const slot = resolveSlotFromParams(code, slug);

  const edgeCache = getEdgeDefaultCache();
  const cacheReq = new Request(request.url, { method: 'GET' });
  if (edgeCache && !new URL(request.url).searchParams.has('v')) {
    try {
      const hit = await edgeCache.match(cacheReq);
      if (hit) {
        const headers = new Headers(hit.headers);
        headers.set('X-Article-Media-Cache', 'HIT');
        return new Response(method === 'HEAD' ? null : hit.body, { status: hit.status, headers });
      }
    } catch {
      // Fall through cleanly
    }
  }

  // Layer 1: Serve real WebP photo from Cloudflare R2 when uploaded for this exact 1-1 slot
  const bucket = env.R2_MEDIA || env.MEDIA_BUCKET;
  if (ext === 'webp' && bucket) {
    const exactR2Key = `public/brand-gallery/articles/${slot.pillarCode}/${code}-${slug}.webp`;
    try {
      const obj = (await bucket.get(exactR2Key)) || (await bucket.get(slot.r2Key));
      if (obj && obj.body) {
        const etag = obj.httpEtag || `"${exactR2Key}"`;
        const ifNoneMatch = request.headers.get('If-None-Match');
        if (ifNoneMatch && ifNoneMatch === etag) {
          return new Response(null, {
            status: 304,
            headers: {
              ETag: etag,
              'Cache-Control': IMMUTABLE_CACHE_CONTROL,
              'X-Article-Media-Source': 'R2_REAL_PHOTO',
            },
          });
        }
        const res = new Response(method === 'HEAD' ? null : obj.body, {
          status: 200,
          headers: {
            'Content-Type': obj.httpMetadata?.contentType || 'image/webp',
            'Cache-Control': IMMUTABLE_CACHE_CONTROL,
            ETag: etag,
            'X-Content-Type-Options': 'nosniff',
            'X-Article-Media-Source': 'R2_REAL_PHOTO',
          },
        });
        if (edgeCache && method === 'GET') {
          const task = edgeCache.put(cacheReq, res.clone()).catch(() => undefined);
          if (ctx?.waitUntil) ctx.waitUntil(task);
        }
        return res;
      }
    } catch {
      // Fall through to deterministic SVG cover
    }
  }

  // Layer 2: Deterministic Editorial Magazine SVG Cover (< 10 KB, 0 duplication across all 60 articles)
  const svgBody = buildArticleEditorialCoverSvg(slot);
  const res = new Response(method === 'HEAD' ? null : svgBody, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': SVG_FALLBACK_CACHE_CONTROL,
      'Content-Security-Policy': SVG_CSP,
      'X-Content-Type-Options': 'nosniff',
      'X-Article-Media-Source': 'EDITORIAL_SVG_DETERMINISTIC',
      'X-Article-Code': slot.articleCode,
    },
  });
  if (edgeCache && method === 'GET') {
    const task = edgeCache.put(cacheReq, res.clone()).catch(() => undefined);
    if (ctx?.waitUntil) ctx.waitUntil(task);
  }
  return res;
}
