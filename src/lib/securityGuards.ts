/**
 * Shared Security, Input Validation, Anti-SSRF, Anti-Prototype-Pollution & Rate-Limiting Guards.
 * Zero Node-only imports so this module runs identically in Node (Express), Cloudflare Workers, and Browser.
 */

const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively strips prototype-pollution keys (__proto__, constructor, prototype),
 * strips NUL bytes from strings, and enforces a safe nesting depth ceiling.
 */
export function sanitizeJsonPayload<T>(input: T, maxDepth = 12): T {
  const walk = (val: unknown, depth: number): unknown => {
    if (depth > maxDepth) return undefined;
    if (typeof val === 'string') {
      return val.includes('\u0000') ? val.replace(/\u0000/g, '') : val;
    }
    if (val === null || typeof val !== 'object') {
      return val;
    }
    if (Array.isArray(val)) {
      return val.map((item) => walk(item, depth + 1));
    }
    const cleanObj: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(val as Record<string, unknown>)) {
      if (DANGEROUS_OBJECT_KEYS.has(key)) continue;
      cleanObj[key] = walk(v, depth + 1);
    }
    return cleanObj;
  };
  return walk(input, 0) as T;
}

/**
 * Neutralizes spreadsheet formula injection (CSV / Excel DDE / formula cells)
 * when exporting user-supplied text to .xlsx or .csv files.
 */
export function neutralizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? '').replace(/\u0000/g, '');
  if (!str) return '';
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Checks whether an IPv4 dotted-quad string falls in any private, loopback,
 * link-local, CGNAT, multicast, or unspecified range.
 */
function isPrivateOrReservedIpv4(host: string): boolean {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const c = Number(m[3]);
  const d = Number(m[4]);
  if (a > 255 || b > 255 || c > 255 || d > 255) return true;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
  if (a >= 224) return true; // multicast & reserved
  return false;
}

/**
 * Checks whether a hostname is an IPv6 literal (bracketed or bare) pointing to
 * loopback, unspecified, link-local, unique-local (ULA), or IPv4-mapped private ranges.
 */
function isPrivateOrReservedIpv6(rawHost: string): boolean {
  const unbracketed = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
  if (!unbracketed.includes(':')) return false;
  if (
    unbracketed === '::' ||
    unbracketed === '::1' ||
    unbracketed.startsWith('0:0:0:0:0:0:0:') ||
    unbracketed.startsWith('fe80:') ||
    unbracketed.startsWith('fe9') ||
    unbracketed.startsWith('fea') ||
    unbracketed.startsWith('feb') ||
    unbracketed.startsWith('fc') ||
    unbracketed.startsWith('fd') ||
    unbracketed.startsWith('ff') ||
    unbracketed.startsWith('::ffff:')
  ) {
    return true;
  }
  return false;
}

/**
 * Hardened outbound webhook URL validator preventing SSRF:
 * - Strictly requires HTTPS protocol (no HTTP, file, gopher, javascript)
 * - Blocks embedded credentials (user:pass@host)
 * - Blocks loopback, private IPv4/IPv6, CGNAT, link-local cloud metadata (169.254.169.254),
 *   numeric/hex/octal IP bypasses, IPv4-mapped IPv6 ([::ffff:127.0.0.1]), and internal TLDs.
 */
export function validateOutboundWebhookUrl(
  raw?: string,
): { ok: true; url?: string } | { ok: false; error: string } {
  const trimmed = String(raw || '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  if (!trimmed) return { ok: true, url: '' };
  if (trimmed.length > 512) {
    return { ok: false, error: 'Webhook URL quá dài (tối đa 512 ký tự).' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'Webhook URL bắt buộc sử dụng giao thức HTTPS.' };
    }
    if (parsed.username || parsed.password) {
      return { ok: false, error: 'Webhook URL không được chứa thông tin đăng nhập trực tiếp trong đường dẫn.' };
    }
    if (parsed.port && parsed.port !== '443') {
      return { ok: false, error: 'Webhook URL chỉ hỗ trợ cổng HTTPS tiêu chuẩn (443).' };
    }

    const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
    if (!host) {
      return { ok: false, error: 'Webhook URL thiếu tên miền hợp lệ.' };
    }

    // Block localhost & internal/metadata domain suffixes
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.lan') ||
      host.endsWith('.home.arpa') ||
      host === 'metadata.google.internal' ||
      host === 'metadata'
    ) {
      return { ok: false, error: 'Webhook URL không được trỏ tới địa chỉ nội bộ hoặc metadata.' };
    }

    // Block single-integer / hex / octal IP representations (e.g. 2130706433, 0x7f000001, 0177.0.0.1)
    if (
      /^\d+$/.test(host) ||
      /^0x[0-9a-f]+$/i.test(host) ||
      /(^|\.)0[0-7]+(\.|$)/.test(host) ||
      /(^|\.)0x[0-9a-f]+(\.|$)/i.test(host)
    ) {
      return { ok: false, error: 'Webhook URL không chấp nhận địa chỉ IP dạng số/hex/octal.' };
    }

    if (isPrivateOrReservedIpv4(host) || isPrivateOrReservedIpv6(host)) {
      return { ok: false, error: 'Webhook URL không được trỏ tới dải IP nội bộ hoặc loopback.' };
    }

    // Require at least one dot for public DNS hostname (reject bare intranet hostnames)
    if (!host.includes('.')) {
      return { ok: false, error: 'Webhook URL cần tên miền công khai hợp lệ.' };
    }

    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: 'Định dạng Webhook URL không hợp lệ.' };
  }
}

/**
 * Validates that an image/media URL stored on score records, social thumbnails, or avatars
 * cannot execute scripts (javascript:, data:) or point to private/internal/metadata hosts.
 */
export function isSafeMediaOrImageUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!trimmed || trimmed.length > 512) return false;
  if (/[\s<>"'`]/.test(trimmed)) return false;

  if (/^\/api\/v1\/media\/\d{4}\/\d{2}\/[a-zA-Z0-9_-]{8,64}\.(?:jpg|jpeg|png|webp|pdf)$/i.test(trimmed)) {
    return true;
  }
  if (/^\/assets\/[a-zA-Z0-9/_-]+\.(?:jpg|jpeg|png|webp|svg)$/i.test(trimmed)) {
    return true;
  }
  if (/^https:\/\//i.test(trimmed)) {
    return validateOutboundWebhookUrl(trimmed).ok;
  }
  return false;
}

/**
 * Validates Origin header on state-changing HTTP mutations (CSRF / Cross-Origin protection)
 * consistently across both Express and Cloudflare Worker runtimes.
 */
export function isAllowedMutationOrigin(originHeader: string | null | undefined, requestHost: string): boolean {
  if (!originHeader) return true;
  try {
    const originUrl = new URL(originHeader);
    if (originUrl.protocol !== 'https:' && originUrl.protocol !== 'http:') return false;
    const originHost = originUrl.hostname.toLowerCase();
    const reqHostNorm = String(requestHost || '').toLowerCase();
    return (
      originUrl.host.toLowerCase() === reqHostNorm ||
      originHost === 'daythemnhantri.com' ||
      originHost === 'www.daythemnhantri.com' ||
      originHost.endsWith('.workers.dev') ||
      originHost.endsWith('.run.app') ||
      originHost === 'localhost' ||
      originHost === '127.0.0.1'
    );
  } catch {
    return false;
  }
}

/**
 * Returns a clean, user-facing Vietnamese error message without exposing
 * internal stack traces, API keys, hostnames, or raw runtime diagnostics.
 */
export function safePublicErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = String(err.message || '').trim();
  if (!msg || msg.length > 260) return fallback;
  const sensitivePattern =
    /(AIza[0-9A-Za-z_-]{10,}|sk-[0-9A-Za-z_-]{10,}|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|SQLITE_|D1_ERROR|at\s+\S+\s+\(|process\.env|[A-Z0-9_]*API_KEY|SESSION_SECRET|file:\/\/|\/app\/|node_modules)/i;
  if (sensitivePattern.test(msg)) {
    return fallback;
  }
  return msg;
}

/**
 * Bounded sliding-window rate limiter safe for both Node Express and Cloudflare Workers.
 * Evicts expired buckets automatically to prevent unbounded memory growth.
 */
export class SlidingWindowRateLimiter {
  private buckets = new Map<string, { timestamps: number[]; expiresAt: number }>();
  private maxBuckets: number;

  constructor(maxBuckets = 600) {
    this.maxBuckets = maxBuckets;
  }

  isLimited(clientKey: string, actionKey: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    if (this.buckets.size > this.maxBuckets) {
      for (const [k, entry] of this.buckets.entries()) {
        if (entry.expiresAt <= now) {
          this.buckets.delete(k);
        }
      }
      // Hard cap safeguard under extreme churn
      if (this.buckets.size > this.maxBuckets * 2) {
        this.buckets.clear();
      }
    }
    const bucketKey = `${actionKey}:${clientKey}`;
    const entry = this.buckets.get(bucketKey);
    const recent = (entry?.timestamps || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      this.buckets.set(bucketKey, { timestamps: recent, expiresAt: now + windowMs });
      return true;
    }
    recent.push(now);
    this.buckets.set(bucketKey, { timestamps: recent, expiresAt: now + windowMs });
    return false;
  }
}
