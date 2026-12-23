import type { MediaUploadResult } from '../../src/types.ts';
import {
  BRAND_PILLAR_GALLERY,
  BRAND_R2_KEY_REGEX,
  type BrandPillarSet,
} from '../../src/lib/brandGalleryConfig.ts';
import { SECURITY_HEADERS } from './security.ts';
import type { MediaVaultItem, WorkerEnv, WorkerExecutionContext } from './types.ts';

function getEdgeDefaultCache(): Cache | null {
  try {
    const g = globalThis as unknown as { caches?: { default?: Cache } };
    return g.caches?.default ?? null;
  } catch {
    return null;
  }
}

function getPrimaryMediaBucket(env: WorkerEnv): WorkerEnv['R2_MEDIA'] {
  return env.R2_MEDIA || env.MEDIA_BUCKET;
}

const WORKER_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const WORKER_MAX_PDF_BYTES = 8 * 1024 * 1024;

type AllowedMediaExt = 'jpg' | 'png' | 'webp' | 'pdf';

const WORKER_ALLOWED_MEDIA: Record<string, { ext: AllowedMediaExt; mime: string; maxBytes: number }> = {
  'image/jpeg': { ext: 'jpg', mime: 'image/jpeg', maxBytes: WORKER_MAX_IMAGE_BYTES },
  'image/jpg': { ext: 'jpg', mime: 'image/jpeg', maxBytes: WORKER_MAX_IMAGE_BYTES },
  'image/png': { ext: 'png', mime: 'image/png', maxBytes: WORKER_MAX_IMAGE_BYTES },
  'image/webp': { ext: 'webp', mime: 'image/webp', maxBytes: WORKER_MAX_IMAGE_BYTES },
  'application/pdf': { ext: 'pdf', mime: 'application/pdf', maxBytes: WORKER_MAX_PDF_BYTES },
};

export function detectWorkerMediaMagicMime(
  bytes: Uint8Array,
): 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // PDF: %PDF-
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }
  return null;
}

export function decodeBase64ToBytes(
  rawInput: string,
  declaredMime?: string,
): {
  bytes: Uint8Array;
  mimeType: string;
  ext: AllowedMediaExt;
} {
  const raw = String(rawInput || '').trim();
  if (!raw) throw new Error('Không có dữ liệu tệp hợp lệ để tải lên.');
  let mimeHint = String(declaredMime || '').trim().toLowerCase();
  let b64 = raw;
  const match = raw.match(/^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (match) {
    mimeHint = match[1].toLowerCase();
    b64 = match[2].replace(/\s+/g, '');
  }
  const declaredMeta = WORKER_ALLOWED_MEDIA[mimeHint];
  if (!declaredMeta) {
    throw new Error('Chỉ hỗ trợ tệp ảnh JPEG, PNG, WebP hoặc tài liệu PDF.');
  }
  const binary = atob(b64);
  if (binary.length === 0) throw new Error('Dữ liệu tệp trống hoặc không hợp lệ.');
  if (binary.length > declaredMeta.maxBytes) {
    const mb = Math.round(declaredMeta.maxBytes / (1024 * 1024));
    throw new Error(`Tệp vượt quá giới hạn ${mb} MB. Vui lòng nén nhỏ tệp trước khi tải lên.`);
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const detected = detectWorkerMediaMagicMime(bytes);
  if (!detected || !WORKER_ALLOWED_MEDIA[detected]) {
    throw new Error('Nội dung tệp không khớp chữ ký hợp lệ (JPEG/PNG/WebP/PDF).');
  }
  const meta = WORKER_ALLOWED_MEDIA[detected];
  return { bytes, mimeType: meta.mime, ext: meta.ext };
}

export function isValidMediaSegments(year: string, month: string, fileName: string): boolean {
  return (
    /^\d{4}$/.test(year) &&
    /^\d{2}$/.test(month) &&
    /^[a-zA-Z0-9_-]{8,64}\.(?:jpg|png|webp|pdf)$/.test(fileName)
  );
}

export async function uploadMediaToR2(
  env: WorkerEnv,
  input: {
    dataUrlOrBase64: string;
    mimeType?: string;
    uploadedBy?: string;
    originalName?: string;
  },
): Promise<MediaUploadResult> {
  const decoded = decodeBase64ToBytes(input.dataUrlOrBase64, input.mimeType);
  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const fileId = crypto.randomUUID().replace(/-/g, '');
  const fileName = `${fileId}.${decoded.ext}`;
  const key = `uploads/${year}/${month}/${fileName}`;

  if (env.MEDIA_BUCKET) {
    const safeOriginal = String(input.originalName || '')
      .replace(/[^\w.\-\u00C0-\u024F\u1E00-\u1EFF ]+/g, '')
      .trim()
      .slice(0, 120);
    await env.MEDIA_BUCKET.put(key, decoded.bytes, {
      httpMetadata: {
        contentType: decoded.mimeType,
        cacheControl: 'public, max-age=31536000, immutable',
        contentDisposition: decoded.ext === 'pdf' ? 'inline' : undefined,
      },
      customMetadata: {
        uploadedBy: String(input.uploadedBy || 'system').slice(0, 100),
        originalName: safeOriginal || fileName,
      },
    });
    return {
      url: `/api/v1/media/${year}/${month}/${fileName}`,
      key,
      mimeType: decoded.mimeType,
      sizeBytes: decoded.bytes.length,
      storage: 'R2',
    };
  }

  // Fallback only if MEDIA_BUCKET isn't attached in local worker preview
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < decoded.bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...decoded.bytes.subarray(i, i + chunkSize));
  }
  return {
    url: `data:${decoded.mimeType};base64,${btoa(binary)}`,
    key,
    mimeType: decoded.mimeType,
    sizeBytes: decoded.bytes.length,
    storage: 'LOCAL',
  };
}

export async function serveMediaFromR2(
  request: Request,
  env: WorkerEnv,
  year: string,
  month: string,
  fileName: string,
  ctx?: WorkerExecutionContext,
  allowEdgeCache = true,
): Promise<Response> {
  if (!isValidMediaSegments(year, month, fileName)) {
    return new Response(JSON.stringify({ error: 'Đường dẫn tệp media không hợp lệ.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS },
    });
  }
  const edgeCache = allowEdgeCache ? getEdgeDefaultCache() : null;
  const cacheKey = allowEdgeCache ? new Request(request.url, { method: 'GET' }) : null;
  if (edgeCache && cacheKey) {
    try {
      const hit = await edgeCache.match(cacheKey);
      if (hit) {
        const hitEtag = hit.headers.get('ETag');
        const reqEtag = request.headers.get('If-None-Match');
        if (hitEtag && reqEtag && reqEtag === hitEtag) {
          return new Response(null, {
            status: 304,
            headers: {
              ETag: hitEtag,
              'Cache-Control': 'public, max-age=31536000, immutable',
              'X-R2-Edge-Cache': 'HIT',
              ...SECURITY_HEADERS,
            },
          });
        }
        const headers = new Headers(hit.headers);
        headers.set('X-R2-Edge-Cache', 'HIT');
        return new Response(hit.body, { status: hit.status, headers });
      }
    } catch {
      // Non-blocking fallback to R2 origin
    }
  }
  if (!env.MEDIA_BUCKET) {
    return new Response(JSON.stringify({ error: 'Kho lưu trữ Cloudflare R2 chưa được gắn.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS },
    });
  }
  const key = `uploads/${year}/${month}/${fileName}`;
  const obj = await env.MEDIA_BUCKET.get(key);
  if (!obj || !obj.body) {
    return new Response(JSON.stringify({ error: 'Không tìm thấy tệp trên Cloudflare R2.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS },
    });
  }

  const etag = obj.httpEtag || `"${key}"`;
  const ifNoneMatch = request.headers.get('If-None-Match');
  if (ifNoneMatch && ifNoneMatch === etag) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        'Cache-Control': 'public, max-age=31536000, immutable',
        ...SECURITY_HEADERS,
      },
    });
  }

  const ext = fileName.split('.').pop()?.toLowerCase();
  const fallbackMime =
    ext === 'png'
      ? 'image/png'
      : ext === 'webp'
        ? 'image/webp'
        : ext === 'pdf'
          ? 'application/pdf'
          : 'image/jpeg';

  const response = new Response(obj.body, {
    status: 200,
    headers: {
      'Content-Type': obj.httpMetadata?.contentType || fallbackMime,
      'Cache-Control': 'public, max-age=31536000, immutable',
      ETag: etag,
      'Content-Disposition': ext === 'pdf' ? `inline; filename="${fileName}"` : 'inline',
      ...(allowEdgeCache ? { 'X-R2-Edge-Cache': 'MISS' } : {}),
      ...SECURITY_HEADERS,
    },
  });

  if (edgeCache && cacheKey) {
    const putTask = edgeCache.put(cacheKey, response.clone()).catch(() => undefined);
    if (ctx?.waitUntil) ctx.waitUntil(putTask);
  }
  return response;
}

export async function listR2Media(env: WorkerEnv, limit = 120): Promise<MediaVaultItem[]> {
  if (!env.MEDIA_BUCKET) return [];
  const listed = await env.MEDIA_BUCKET.list({
    prefix: 'uploads/',
    limit: Math.min(250, Math.max(1, limit)),
    include: ['httpMetadata', 'customMetadata'],
  });
  const items: MediaVaultItem[] = [];
  for (const obj of listed.objects || []) {
    const match = obj.key.match(/^uploads\/(\d{4})\/(\d{2})\/([a-zA-Z0-9_-]+\.(?:jpg|png|webp|pdf))$/);
    if (!match) continue;
    const [, year, month, fileName] = match;
    const ext = fileName.split('.').pop()?.toLowerCase();
    const fallbackMime =
      ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'pdf'
            ? 'application/pdf'
            : 'image/jpeg';
    items.push({
      key: obj.key,
      url: `/api/v1/media/${year}/${month}/${fileName}`,
      fileName,
      year,
      month,
      sizeBytes: Number(obj.size || 0),
      mimeType: obj.httpMetadata?.contentType || fallbackMime,
      uploadedAt: obj.uploaded ? new Date(obj.uploaded).toISOString() : new Date().toISOString(),
      storage: 'R2',
      originalName: obj.customMetadata?.originalName,
      uploadedBy: obj.customMetadata?.uploadedBy,
    });
  }
  items.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  return items;
}

export async function deleteR2Media(
  env: WorkerEnv,
  year: string,
  month: string,
  fileName: string,
): Promise<boolean> {
  if (!env.MEDIA_BUCKET || !isValidMediaSegments(year, month, fileName)) {
    return false;
  }
  const key = `uploads/${year}/${month}/${fileName}`;
  await env.MEDIA_BUCKET.delete(key);
  return true;
}

async function signMediaPath(pathKey: string, exp: number, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${pathKey}:${exp}`));
  const bytes = new Uint8Array(sig);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function createSignedR2MediaUrl(
  env: WorkerEnv,
  year: string,
  month: string,
  fileName: string,
  ttlSeconds = 900,
): Promise<{ signedUrl: string; expiresAt: string; ttlSeconds: number }> {
  if (!isValidMediaSegments(year, month, fileName)) {
    throw new Error('Đường dẫn tệp R2 không hợp lệ.');
  }
  const clampedTtl = Math.min(86400, Math.max(60, Math.round(ttlSeconds)));
  const exp = Math.floor(Date.now() / 1000) + clampedTtl;
  const secret = (env.R2_SIGNING_SECRET || env.SESSION_SECRET || 'nhantri-r2-signed-default').trim();
  const pathKey = `${year}/${month}/${fileName}`;
  const sig = await signMediaPath(pathKey, exp, secret);
  return {
    signedUrl: `/api/v1/media/signed/${year}/${month}/${fileName}?exp=${exp}&sig=${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
    ttlSeconds: clampedTtl,
  };
}

export async function verifyAndServeSignedR2Media(
  request: Request,
  env: WorkerEnv,
  year: string,
  month: string,
  fileName: string,
): Promise<Response> {
  if (!isValidMediaSegments(year, month, fileName)) {
    return new Response(JSON.stringify({ error: 'Đường dẫn tệp không hợp lệ.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS },
    });
  }
  const url = new URL(request.url);
  const exp = Number(url.searchParams.get('exp') || 0);
  const sig = (url.searchParams.get('sig') || '').trim();
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000) || !sig) {
    return new Response(JSON.stringify({ error: 'Liên kết R2 bảo mật đã hết hạn hoặc không hợp lệ.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS },
    });
  }

  const secret = (env.R2_SIGNING_SECRET || env.SESSION_SECRET || 'nhantri-r2-signed-default').trim();
  const expected = await signMediaPath(`${year}/${month}/${fileName}`, exp, secret);
  if (sig.length !== expected.length) {
    return new Response(JSON.stringify({ error: 'Chữ ký truy cập tệp R2 không hợp lệ.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS },
    });
  }
  let diff = 0;
  for (let i = 0; i < sig.length; i++) {
    diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  if (diff !== 0) {
    return new Response(JSON.stringify({ error: 'Chữ ký truy cập tệp R2 không khớp.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS },
    });
  }

  const res = await serveMediaFromR2(request, env, year, month, fileName, undefined, false);
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', 'private, max-age=300, must-revalidate');
  headers.set('Vary', 'Accept');
  headers.set('X-R2-Access', 'SIGNED_VERIFIED');
  return new Response(res.body, { status: res.status, headers });
}

export function countInlineBase64Images(db: {
  scores?: Array<{ imageUrl?: string }>;
  examArchives?: Array<{ imageUrl?: string }>;
  schoolSchedules?: Array<{ sourcePhotoUrl?: string }>;
}): { count: number; estimatedBytes: number } {
  let count = 0;
  let estimatedBytes = 0;
  const check = (val?: string) => {
    if (typeof val === 'string' && val.startsWith('data:image/')) {
      count += 1;
      estimatedBytes += val.length;
    }
  };
  for (const s of db.scores || []) check(s.imageUrl);
  for (const a of db.examArchives || []) check(a.imageUrl);
  for (const sch of db.schoolSchedules || []) check(sch.sourcePhotoUrl);
  return { count, estimatedBytes };
}

/**
 * Offloads legacy inline base64 images out of D1 JSON state directly into Cloudflare R2
 * so D1 row size stays lean and fast.
 */
export async function offloadInlineBase64ImagesToR2(
  env: WorkerEnv,
  db: {
    scores?: Array<{ id: string; imageUrl?: string; studentId?: string }>;
    examArchives?: Array<{ id: string; imageUrl?: string; studentId?: string }>;
    schoolSchedules?: Array<{ id: string; sourcePhotoUrl?: string; studentId?: string }>;
  },
  actorName: string,
): Promise<{ migratedCount: number; savedBytes: number; r2Attached: boolean }> {
  if (!env.MEDIA_BUCKET) {
    return { migratedCount: 0, savedBytes: 0, r2Attached: false };
  }
  let migratedCount = 0;
  let savedBytes = 0;

  const tryMigrate = async (dataUrl: string, tag: string): Promise<string | null> => {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
    try {
      const uploaded = await uploadMediaToR2(env, {
        dataUrlOrBase64: dataUrl,
        uploadedBy: actorName,
        originalName: `${tag}.jpg`,
      });
      if (uploaded.storage === 'R2') {
        migratedCount += 1;
        savedBytes += Math.max(0, dataUrl.length - uploaded.url.length);
        return uploaded.url;
      }
    } catch {
      // Skip malformed image without aborting batch
    }
    return null;
  };

  for (const sc of db.scores || []) {
    if (sc.imageUrl && sc.imageUrl.startsWith('data:image/')) {
      const nextUrl = await tryMigrate(sc.imageUrl, `score-${sc.id}`);
      if (nextUrl) sc.imageUrl = nextUrl;
    }
  }
  for (const arch of db.examArchives || []) {
    if (arch.imageUrl && arch.imageUrl.startsWith('data:image/')) {
      const nextUrl = await tryMigrate(arch.imageUrl, `archive-${arch.id}`);
      if (nextUrl) arch.imageUrl = nextUrl;
    }
  }
  for (const sch of db.schoolSchedules || []) {
    if (sch.sourcePhotoUrl && sch.sourcePhotoUrl.startsWith('data:image/')) {
      const nextUrl = await tryMigrate(sch.sourcePhotoUrl, `schedule-${sch.id}`);
      if (nextUrl) sch.sourcePhotoUrl = nextUrl;
    }
  }

  return { migratedCount, savedBytes, r2Attached: true };
}

export async function uploadBrandGalleryImageToR2(
  env: WorkerEnv,
  input: {
    r2Key: string;
    dataUrlOrBase64: string;
    mimeType?: string;
    uploadedBy?: string;
  },
): Promise<MediaUploadResult> {
  const keyMatch = String(input.r2Key || '').trim().match(BRAND_R2_KEY_REGEX);
  if (!keyMatch) {
    throw new Error(
      'Khóa R2 không hợp lệ. Chỉ chấp nhận public/brand-gallery/[articles/]{A..F}/{ten-tep}.webp|png|jpg.',
    );
  }
  const isArticleSlot = keyMatch[1] === 'articles';
  const setLetter = keyMatch[2] as BrandPillarSet;
  const fileName = keyMatch[3];
  const r2Key = isArticleSlot
    ? `public/brand-gallery/articles/${setLetter}/${fileName}`
    : `public/brand-gallery/${setLetter}/${fileName}`;

  const decoded = decodeBase64ToBytes(input.dataUrlOrBase64, input.mimeType);
  if (decoded.ext === 'pdf') {
    throw new Error('Kho ảnh thương hiệu chỉ hỗ trợ ảnh WebP, PNG hoặc JPEG.');
  }

  const bucket = getPrimaryMediaBucket(env);
  if (!bucket) {
    throw new Error('Cloudflare R2 (R2_MEDIA / MEDIA_BUCKET) chưa được cấu hình trên Worker.');
  }

  const isMaster = !isArticleSlot && fileName === BRAND_PILLAR_GALLERY[setLetter].masterFileName;
  await bucket.put(r2Key, decoded.bytes, {
    httpMetadata: {
      contentType: decoded.mimeType,
      cacheControl:
        isArticleSlot || isMaster ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
    },
    customMetadata: {
      uploadedBy: String(input.uploadedBy || 'admin').slice(0, 100),
      pillarSet: setLetter,
      brandWatermarked: 'true',
      watermarkVersion: 'v2-navy-bar',
    },
  });

  return {
    url: isArticleSlot
      ? `/api/v1/media/articles/${fileName}`
      : `/api/media/brand-gallery/${setLetter}/${fileName}`,
    key: r2Key,
    mimeType: decoded.mimeType,
    sizeBytes: decoded.bytes.length,
    storage: 'R2',
  };
}

export async function serveBrandGalleryFromR2(
  request: Request,
  env: WorkerEnv,
  setLetter: string,
  fileName: string,
  ctx?: WorkerExecutionContext,
): Promise<Response> {
  if (!/^[A-F]$/.test(setLetter) || !/^[a-zA-Z0-9_-]{2,96}\.(?:webp|png|jpg|jpeg)$/.test(fileName)) {
    return new Response(JSON.stringify({ error: 'Đường dẫn ảnh thương hiệu không hợp lệ.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS },
    });
  }

  const edgeCache = getEdgeDefaultCache();
  const cacheKey = new Request(request.url, { method: 'GET' });
  if (edgeCache) {
    try {
      const hit = await edgeCache.match(cacheKey);
      if (hit) {
        const headers = new Headers(hit.headers);
        headers.set('X-R2-Edge-Cache', 'HIT');
        return new Response(hit.body, { status: hit.status, headers });
      }
    } catch {
      // Fall through to R2 origin
    }
  }

  const setKey = setLetter as BrandPillarSet;
  const pillarSpec = BRAND_PILLAR_GALLERY[setKey];
  const bucket = getPrimaryMediaBucket(env);
  const exactKey = `public/brand-gallery/${setKey}/${fileName}`;
  const isMaster = fileName === pillarSpec.masterFileName;

  if (bucket) {
    let obj = await bucket.get(exactKey);
    let source: 'exact' | 'pillar-master' = 'exact';
    const hasImmutableVersion =
      isMaster || /[-_][a-f0-9]{6,}\.[a-z0-9]+$/i.test(fileName) || /\d{10,}/.test(fileName);
    let cacheControl = hasImmutableVersion
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=86400';

    if ((!obj || !obj.body) && !isMaster) {
      obj = await bucket.get(pillarSpec.masterR2Key);
      source = 'pillar-master';
      cacheControl = 'public, max-age=86400';
    }

    if (obj && obj.body) {
      const etag = obj.httpEtag || `"${source}-${exactKey}"`;
      const ifNoneMatch = request.headers.get('If-None-Match');
      if (ifNoneMatch && ifNoneMatch === etag) {
        return new Response(null, {
          status: 304,
          headers: {
            ETag: etag,
            'Cache-Control': cacheControl,
            'X-Brand-Gallery-Source': source,
            ...SECURITY_HEADERS,
          },
        });
      }

      const ext = fileName.split('.').pop()?.toLowerCase();
      const fallbackMime =
        ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/webp';

      const response = new Response(obj.body, {
        status: 200,
        headers: {
          'Content-Type': obj.httpMetadata?.contentType || fallbackMime,
          'Cache-Control': cacheControl,
          ETag: etag,
          'X-Brand-Gallery-Source': source,
          'X-R2-Edge-Cache': 'MISS',
          ...SECURITY_HEADERS,
        },
      });
      if (edgeCache) {
        const putTask = edgeCache.put(cacheKey, response.clone()).catch(() => undefined);
        if (ctx?.waitUntil) ctx.waitUntil(putTask);
      }
      return response;
    }
  }

  // Graceful fallback to bundled static photography until Admin uploads R2 pillar/article WebP
  const fallbackUrl = new URL(pillarSpec.localFallbackUrl, request.url);
  return new Response(null, {
    status: 302,
    headers: {
      Location: fallbackUrl.pathname,
      'Cache-Control': 'public, max-age=300',
      'X-Brand-Gallery-Source': 'local-fallback',
      ...SECURITY_HEADERS,
    },
  });
}

export async function listBrandGalleryR2Keys(env: WorkerEnv): Promise<
  Array<{
    key: string;
    set: BrandPillarSet;
    fileName: string;
    url: string;
    sizeBytes: number;
    uploadedAt: string;
  }>
> {
  const bucket = getPrimaryMediaBucket(env);
  if (!bucket) return [];
  const listed = await bucket.list({
    prefix: 'public/brand-gallery/',
    limit: 250,
  });
  const items: Array<{
    key: string;
    set: BrandPillarSet;
    fileName: string;
    url: string;
    sizeBytes: number;
    uploadedAt: string;
  }> = [];
  for (const obj of listed.objects || []) {
    const match = obj.key.match(BRAND_R2_KEY_REGEX);
    if (!match) continue;
    const isArticleSlot = match[1] === 'articles';
    const set = match[2] as BrandPillarSet;
    const fileName = match[3];
    items.push({
      key: obj.key,
      set,
      fileName,
      url: isArticleSlot
        ? `/api/v1/media/articles/${fileName}`
        : `/api/media/brand-gallery/${set}/${fileName}`,
      sizeBytes: Number(obj.size || 0),
      uploadedAt: obj.uploaded ? new Date(obj.uploaded).toISOString() : new Date().toISOString(),
    });
  }
  return items;
}


