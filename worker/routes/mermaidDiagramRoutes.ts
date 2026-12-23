/**
 * Phase 4 — Cloudflare Service Binding Proxy for MERMAID_SERVICE
 *
 * Exposes `GET /api/v1/diagrams/:slug.svg` and `GET /api/v1/diagrams/:slug.png`
 * with 3-tier caching (Cloudflare Cache API -> KV -> MERMAID_SERVICE) and a
 * deterministic Nhân Trí branded fallback SVG so articles & remedial cards never 500.
 */
import type { WorkerRouteContext } from './routeContext.ts';

const DIAGRAM_SLUG_RE = /^[a-z0-9][a-z0-9_-]{1,79}$/;
const DIAGRAM_PATH_RE = /^\/api\/v1\/diagrams\/([^/]+)\.(svg|png)$/i;
const EDGE_CACHE_CONTROL = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400';
const SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'";
const KV_TTL_SECONDS = 7 * 24 * 3600;

interface FallbackDiagramSpec {
  title: string;
  subtitle: string;
  steps: [string, string, string];
}

const CURATED_DIAGRAM_SPECS: Record<string, FallbackDiagramSpec> = {
  'lo-trinh-toan-thcs': {
    title: 'Lộ trình Toán THCS Chuẩn GDPT 2018',
    subtitle: 'Trung Tâm Nhân Trí · Long Xuyên · Nhóm nhỏ ≤ 7 HS',
    steps: [
      '1. Chẩn đoán đầu vào & Lấp hổng nền',
      '2. Luyện chuyên đề Đại số & Hình học',
      '3. Tổng ôn Đề mẫu & Thi Tuyển sinh 10',
    ],
  },
  'quy-trinh-thong-tu-29': {
    title: 'Quy trình Minh bạch Theo Thông tư 29/2024',
    subtitle: 'Trung Tâm Nhân Trí · Không ép học thêm · Học phí công khai',
    steps: [
      '1. Khảo sát năng lực & Chọn lịch trống',
      '2. Học nhóm nhỏ + Đội ngũ Kép Trả bài',
      '3. Báo cáo Zalo tuần & Thẻ năng lực số',
    ],
  },
  'bu-lo-hong-kien-thuc': {
    title: 'Vòng lặp Sư phạm Bù Lỗ Hổng 5 Phút',
    subtitle: 'Zero-LLM · Tự động nối TT22 (< 6.5) & SRS Hộp 1–4',
    steps: [
      '1. Phát hiện điểm thấp / Lỗi sai lặp',
      '2. Sinh gói 5 câu bù hổng đầu giờ',
      '3. Đạt Hộp SRS ≥ 3 -> Thẻ tiến bộ Zalo',
    ],
  },
  'so-do-dai-so': {
    title: 'Sơ đồ Tư duy Đại số & Phương trình',
    subtitle: 'Ôn nhanh công thức cốt lõi · Trung Tâm Nhân Trí',
    steps: [
      '1. Điều kiện xác định & Quy đồng mẫu',
      '2. Biến đổi tương đương / Đặt ẩn phụ',
      '3. Đối chiếu điều kiện & Kết luận nghiệm',
    ],
  },
  'so-do-hinh-hoc': {
    title: 'Sơ đồ Chứng minh Hình học THCS',
    subtitle: 'Phân tích đi lên từ Kết luận · Trung Tâm Nhân Trí',
    steps: [
      '1. Vẽ hình chuẩn & Ký hiệu giả thiết',
      '2. Tìm tam giác đồng dạng / Tứ giác nội tiếp',
      '3. Trình bày từng bước rõ căn cứ định lý',
    ],
  },
  'cai-man-hinh-hoc-sau': {
    title: 'Quy trình 3 Lớp Cai Màn Hình & Học Sâu',
    subtitle: 'Trụ cột A · Không gian không smartphone · Nhóm 6–7 HS',
    steps: [
      '1. Gửi điện thoại tại bàn quản nhiệm đầu giờ',
      '2. Học sâu nhóm nhỏ ≤ 7 HS có GV kèm sát',
      '3. Tổ Trả bài gỡ vướng tại chỗ -> Hứng thú học',
    ],
  },
  'lo-trinh-tieu-hoc-chuyen-cap': {
    title: 'Lộ trình Tiểu học TT29 & Bước đệm Lớp 5 → 6',
    subtitle: 'Trụ cột B · Rèn chữ, bán trú & nếp tự học Long Xuyên',
    steps: [
      '1. Lớp 1–4: Rèn chữ, kỹ năng sống & bán trú',
      '2. Lớp 5: Rèn đọc hiểu, tóm tắt ý & quản lý giờ',
      '3. Hè Lớp 5→6: Soạn bài 15p & Làm quen KHTN',
    ],
  },
  'so-do-luyen-thi-lop-10': {
    title: 'Lộ trình 3 Giai đoạn Thi Lớp 10 & Chuyên TNH',
    subtitle: 'Trụ cột C · Toán – Văn – Anh – KHTN chuẩn GDPT 2018',
    steps: [
      '1. Rà soát nền & Vá sạch lỗ hổng chuyên đề',
      '2. Luyện dạng vận dụng thực tế & đề Sở AG',
      '3. Thi thử bấm giờ & Gỡ lỗi lặp bằng SRS',
    ],
  },
  'vong-lap-tt22-srs': {
    title: 'Chuyển đổi số Minh bạch · Sổ điểm TT22 & SRS',
    subtitle: 'Trụ cột D · 100% Zero-LLM · Phụ huynh xem trong 10 giây',
    steps: [
      '1. Quét bảng điểm TT22 & Phát hiện môn < 6.5',
      '2. Tạo gói 5 câu SRS bù hổng đầu buổi học',
      '3. Gửi thẻ tiến bộ Zalo & Hồ sơ năng lực QR',
    ],
  },
  'so-do-van-hoa-dong-hanh': {
    title: 'Văn hóa Đồng hành 3 Chiều Nhân Trí',
    subtitle: 'Trụ cột E · Thầy cô tận tâm – Gia đình tin tưởng – Trò tiến bộ',
    steps: [
      '1. Ghi nhận nỗ lực nhỏ mỗi tuần (Growth Mindset)',
      '2. Tuyên dương bước tiến từ 5 lên 7 điểm',
      '3. Họp kết nối phụ huynh & Ưu đãi nhiều con',
    ],
  },
  'lo-trinh-kep-stem-doc-ban': {
    title: 'Lộ trình Kép Độc bản: Văn hóa + 4 Khóa STEM',
    subtitle: 'Trụ cột F · Lập trình · Arduino/Robotics · Video · Tin học',
    steps: [
      '1. Vững điểm Văn hóa trường chính (TT29 & GDPT)',
      '2. Thực hành làm sản phẩm thật tại Lab STEM',
      '3. Lưu Hồ sơ Năng lực Số (Digital Portfolio QR)',
    ],
  },
};

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeDiagramSlug(raw: string): string | null {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (!DIAGRAM_SLUG_RE.test(cleaned)) return null;
  return cleaned;
}

function humanizeSlug(slug: string): string {
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .slice(0, 64);
}

/**
 * Deterministic Nhân Trí branded SVG fallback when MERMAID_SERVICE is not yet deployed
 * or temporarily unreachable. Strictly static XML with zero script tags.
 */
export function buildFallbackNhanTriDiagramSvg(slug: string): string {
  const safeSlug = sanitizeDiagramSlug(slug) || 'so-do-nhan-tri';
  const spec: FallbackDiagramSpec = CURATED_DIAGRAM_SPECS[safeSlug] || {
    title: `Sơ đồ Kiến thức: ${humanizeSlug(safeSlug)}`,
    subtitle: 'Trung Tâm Nhân Trí · Long Xuyên · Học nhóm nhỏ chuẩn GDPT 2018',
    steps: [
      '1. Nhận diện dạng bài & Dữ kiện chính',
      '2. Áp dụng công thức cốt lõi & Trình bày',
      '3. Kiểm tra lại kết quả & Ghi chú lỗi sai',
    ],
  };

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 260" width="880" height="260" role="img" aria-label="' +
      escapeXml(spec.title) +
      '">',
    '<defs>',
    '<linearGradient id="ntBg" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0%" stop-color="#0F2942"/>',
    '<stop offset="100%" stop-color="#1E3A5F"/>',
    '</linearGradient>',
    '</defs>',
    '<rect width="880" height="260" rx="18" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2"/>',
    '<rect x="16" y="16" width="848" height="68" rx="12" fill="url(#ntBg)"/>',
    `<text x="38" y="46" fill="#F8FAFC" font-family="system-ui,-apple-system,sans-serif" font-size="19" font-weight="800">${escapeXml(spec.title)}</text>`,
    `<text x="38" y="69" fill="#BAE6FD" font-family="system-ui,-apple-system,sans-serif" font-size="12" font-weight="600">${escapeXml(spec.subtitle)}</text>`,
    // Step 1
    '<rect x="24" y="108" width="252" height="116" rx="12" fill="#FFFFFF" stroke="#0F2942" stroke-width="2"/>',
    '<rect x="24" y="108" width="252" height="28" rx="10" fill="#EFF6FF"/>',
    '<text x="40" y="127" fill="#1D4ED8" font-family="system-ui,-apple-system,sans-serif" font-size="11" font-weight="800">BƯỚC 1 · CHẨN ĐOÁN</text>',
    `<text x="40" y="165" fill="#0F172A" font-family="system-ui,-apple-system,sans-serif" font-size="13" font-weight="700">${escapeXml(spec.steps[0].slice(0, 34))}</text>`,
    `<text x="40" y="187" fill="#475569" font-family="system-ui,-apple-system,sans-serif" font-size="11">${escapeXml(spec.steps[0].slice(34, 72))}</text>`,
    // Arrow 1 -> 2
    '<line x1="278" y1="166" x2="310" y2="166" stroke="#D97706" stroke-width="3"/>',
    '<polygon points="314,166 304,160 304,172" fill="#D97706"/>',
    // Step 2
    '<rect x="314" y="108" width="252" height="116" rx="12" fill="#FFFFFF" stroke="#0F2942" stroke-width="2"/>',
    '<rect x="314" y="108" width="252" height="28" rx="10" fill="#FEF3C7"/>',
    '<text x="330" y="127" fill="#B45309" font-family="system-ui,-apple-system,sans-serif" font-size="11" font-weight="800">BƯỚC 2 · THỰC HÀNH</text>',
    `<text x="330" y="165" fill="#0F172A" font-family="system-ui,-apple-system,sans-serif" font-size="13" font-weight="700">${escapeXml(spec.steps[1].slice(0, 34))}</text>`,
    `<text x="330" y="187" fill="#475569" font-family="system-ui,-apple-system,sans-serif" font-size="11">${escapeXml(spec.steps[1].slice(34, 72))}</text>`,
    // Arrow 2 -> 3
    '<line x1="568" y1="166" x2="600" y2="166" stroke="#059669" stroke-width="3"/>',
    '<polygon points="604,166 594,160 594,172" fill="#059669"/>',
    // Step 3
    '<rect x="604" y="108" width="252" height="116" rx="12" fill="#FFFFFF" stroke="#059669" stroke-width="2"/>',
    '<rect x="604" y="108" width="252" height="28" rx="10" fill="#ECFDF5"/>',
    '<text x="620" y="127" fill="#047857" font-family="system-ui,-apple-system,sans-serif" font-size="11" font-weight="800">BƯỚC 3 · LÀM CHỦ</text>',
    `<text x="620" y="165" fill="#0F172A" font-family="system-ui,-apple-system,sans-serif" font-size="13" font-weight="700">${escapeXml(spec.steps[2].slice(0, 34))}</text>`,
    `<text x="620" y="187" fill="#475569" font-family="system-ui,-apple-system,sans-serif" font-size="11">${escapeXml(spec.steps[2].slice(34, 72))}</text>`,
    // Footer watermark
    '<text x="858" y="246" text-anchor="end" fill="#64748B" font-family="system-ui,-apple-system,sans-serif" font-size="10" font-weight="600">toankhaisang.app · Trung Tâm Nhân Trí Long Xuyên</text>',
    '</svg>',
  ].join('');
}

function buildDiagramHeaders(
  format: 'svg' | 'png',
  sourceTag: string,
): Record<string, string> {
  if (format === 'svg') {
    return {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': EDGE_CACHE_CONTROL,
      'Content-Security-Policy': SVG_CSP,
      'X-Content-Type-Options': 'nosniff',
      'X-Diagram-Source': sourceTag,
    };
  }
  return {
    'Content-Type': 'image/png',
    'Cache-Control': EDGE_CACHE_CONTROL,
    'X-Content-Type-Options': 'nosniff',
    'X-Diagram-Source': sourceTag,
  };
}

function getDefaultEdgeCache(): Cache | null {
  try {
    const maybeCaches = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
    return maybeCaches?.default || null;
  } catch {
    return null;
  }
}

export async function handleMermaidDiagramRoutes(
  c: WorkerRouteContext,
): Promise<Response | null> {
  const { request, method, pathname, env, ctx, json } = c;
  const match = pathname.match(DIAGRAM_PATH_RE);
  if (!match) return null;
  if (method !== 'GET' && method !== 'HEAD') {
    return json({ error: 'Phương thức không được hỗ trợ cho tài nguyên sơ đồ.' }, 405);
  }

  const slug = sanitizeDiagramSlug(decodeURIComponent(match[1]));
  if (!slug) {
    return json({ error: 'Slug sơ đồ không hợp lệ.' }, 400);
  }
  const format: 'svg' | 'png' = match[2].toLowerCase() === 'png' ? 'png' : 'svg';

  // Tier 1: Cloudflare Edge Cache API
  const edgeCache = getDefaultEdgeCache();
  const cacheReq = new Request(
    `https://nhantri-diagrams.edge/api/v1/diagrams/${slug}.${format}`,
    { method: 'GET' },
  );
  if (edgeCache) {
    try {
      const cached = await edgeCache.match(cacheReq);
      if (cached) return cached;
    } catch {
      // Fall through cleanly
    }
  }

  // Tier 2: Cloudflare KV cache (SVG text stored directly)
  const kv = env.KV_CACHE || env.NHANTRI_KV;
  const kvKey = `diagram:v1:${slug}:${format}`;
  if (kv && format === 'svg') {
    try {
      const kvSvg = await kv.get(kvKey);
      if (kvSvg && kvSvg.trim().startsWith('<svg')) {
        const res = new Response(kvSvg, {
          status: 200,
          headers: buildDiagramHeaders('svg', 'KV_CACHE'),
        });
        if (edgeCache) {
          const putPromise = edgeCache.put(cacheReq, res.clone()).catch(() => null);
          if (ctx?.waitUntil) ctx.waitUntil(putPromise);
        }
        return res;
      }
    } catch {
      // Fall through to Service Binding
    }
  }

  // Tier 3: Cloudflare Service Binding -> MERMAID_SERVICE (project_key = "daythemnhantri")
  if (env.MERMAID_SERVICE) {
    try {
      const upstreamUrl = `https://mermaid.internal/api/render/${encodeURIComponent(slug)}.${format}?project_key=daythemnhantri`;
      const upstream = await env.MERMAID_SERVICE.fetch(upstreamUrl, {
        method: 'GET',
        headers: {
          Accept: format === 'svg' ? 'image/svg+xml' : 'image/png',
          'X-Project-Key': 'daythemnhantri',
        },
      });
      if (upstream.ok) {
        if (format === 'svg') {
          const svgText = await upstream.text();
          if (svgText.trim().includes('<svg')) {
            const res = new Response(svgText, {
              status: 200,
              headers: buildDiagramHeaders('svg', 'MERMAID_SERVICE'),
            });
            if (kv) {
              const kvTask = kv.put(kvKey, svgText, { expirationTtl: KV_TTL_SECONDS }).catch(() => null);
              if (ctx?.waitUntil) ctx.waitUntil(kvTask);
            }
            if (edgeCache) {
              const cacheTask = edgeCache.put(cacheReq, res.clone()).catch(() => null);
              if (ctx?.waitUntil) ctx.waitUntil(cacheTask);
            }
            return res;
          }
        } else {
          const pngBytes = await upstream.arrayBuffer();
          if (pngBytes.byteLength > 0) {
            const res = new Response(pngBytes, {
              status: 200,
              headers: buildDiagramHeaders('png', 'MERMAID_SERVICE'),
            });
            if (edgeCache) {
              const cacheTask = edgeCache.put(cacheReq, res.clone()).catch(() => null);
              if (ctx?.waitUntil) ctx.waitUntil(cacheTask);
            }
            return res;
          }
        }
      }
    } catch {
      // Gracefully fall back below — never 500
    }
  }

  if (format === 'svg') {
    const fallbackSvg = buildFallbackNhanTriDiagramSvg(slug);
    const res = new Response(fallbackSvg, {
      status: 200,
      headers: buildDiagramHeaders('svg', 'FALLBACK_DETERMINISTIC'),
    });
    if (edgeCache) {
      const cacheTask = edgeCache.put(cacheReq, res.clone()).catch(() => null);
      if (ctx?.waitUntil) ctx.waitUntil(cacheTask);
    }
    return res;
  }

  return json(
    {
      error: 'Sơ đồ định dạng PNG chưa khả dụng trên vệ tinh Mermaid. Vui lòng sử dụng phiên bản SVG.',
      svgUrl: `/api/v1/diagrams/${slug}.svg`,
    },
    404,
  );
}
