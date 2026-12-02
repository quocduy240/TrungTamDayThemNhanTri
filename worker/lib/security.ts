import type { AuthUser } from '../../src/types.ts';
import { SlidingWindowRateLimiter } from '../../src/lib/securityGuards.ts';
import type { WorkerEnv } from './types.ts';

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.gstatic.com https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https: http:",
    "connect-src 'self' ws: wss: https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://oauth2.googleapis.com https://accounts.google.com https://apis.google.com https://challenges.cloudflare.com",
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.youtube.com https://www.youtube-nocookie.com https://drive.google.com https://challenges.cloudflare.com",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
  ].join('; '),
};

// Lazily initialized inside request handlers (Cloudflare Workers disallows crypto.getRandomValues in global scope)
let runtimeFallbackSecret: string | null = null;
const workerRateLimiter = new SlidingWindowRateLimiter(600);
const isolateRevokedJti = new Map<string, number>();

export function getSessionSecret(env: WorkerEnv): string {
  const configured = env.SESSION_SECRET?.trim();
  if (configured) return configured;
  if (!runtimeFallbackSecret) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    runtimeFallbackSecret = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return runtimeFallbackSecret;
}

export function isWorkerRateLimited(
  req: Request,
  key: string,
  maxRequests: number,
  windowMs: number,
): boolean {
  const ip = req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For') || 'edge';
  return workerRateLimiter.isLimited(ip, key, maxRequests, windowMs);
}

export async function isWorkerRateLimitedDistributed(
  req: Request,
  env: WorkerEnv,
  key: string,
  maxRequests: number,
  windowMs: number,
): Promise<boolean> {
  if (isWorkerRateLimited(req, key, maxRequests, windowMs)) {
    return true;
  }
  if (!env.NHANTRI_KV) return false;
  try {
    const ip = (req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For') || 'edge')
      .split(',')[0]
      .trim()
      .slice(0, 64);
    const bucket = Math.floor(Date.now() / Math.max(windowMs, 60_000));
    const kvKey = `rl:${key}:${ip}:${bucket}`;
    const raw = await env.NHANTRI_KV.get(kvKey);
    const count = Number(raw || 0);
    if (count >= maxRequests) return true;
    const ttlSeconds = Math.max(60, Math.ceil(windowMs / 1000) + 15);
    await env.NHANTRI_KV.put(kvKey, String(count + 1), { expirationTtl: ttlSeconds });
  } catch {
    // Non-blocking fallback to isolate rate limiter
  }
  return false;
}

export function verifyMutationOrigin(
  request: Request,
  pathname: string,
  makeErrorResponse: (data: unknown, status: number) => Response,
): Response | null {
  const method = request.method.toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return null;
  if (pathname === '/api/v1/payments/bank-webhook') return null;

  const origin = request.headers.get('Origin');
  if (!origin) return null;
  try {
    const originUrl = new URL(origin);
    const reqUrl = new URL(request.url);
    const host = originUrl.hostname.toLowerCase();
    const allowed =
      originUrl.host === reqUrl.host ||
      host === 'daythemnhantri.com' ||
      host === 'www.daythemnhantri.com' ||
      host.endsWith('.workers.dev') ||
      host === 'localhost' ||
      host === '127.0.0.1';
    if (!allowed) {
      return makeErrorResponse({ error: 'Yêu cầu thay đổi dữ liệu không đến từ tên miền hợp lệ.' }, 403);
    }
  } catch {
    return makeErrorResponse({ error: 'Header Origin không hợp lệ.' }, 403);
  }
  return null;
}

export function enforceBodySizeLimit(
  request: Request,
  pathname: string,
  makeErrorResponse: (data: unknown, status: number) => Response,
): Response | null {
  const method = request.method.toUpperCase();
  if (!['POST', 'PUT', 'PATCH'].includes(method)) return null;
  const contentLengthHeader = request.headers.get('Content-Length');
  if (!contentLengthHeader) return null;
  const bytes = Number(contentLengthHeader);
  if (!Number.isFinite(bytes) || bytes <= 0) return null;

  const isLargePayloadRoute =
    pathname.startsWith('/api/v1/media/') ||
    pathname.startsWith('/api/v1/ai/') ||
    pathname === '/api/v1/system/restore' ||
    pathname === '/api/v1/scores/archives' ||
    pathname.includes('/import');

  const maxBytes = isLargePayloadRoute ? 12 * 1024 * 1024 : 2 * 1024 * 1024;
  if (bytes > maxBytes) {
    return makeErrorResponse(
      {
        error: `Kích thước dữ liệu gửi lên vượt giới hạn cho phép (${Math.round(maxBytes / (1024 * 1024))} MB).`,
      },
      413,
    );
  }
  return null;
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function fromBase64Url(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function timingSafeStringEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  return timingSafeEqual(new Uint8Array(ha), new Uint8Array(hb));
}

async function hmacSign(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return toBase64Url(new Uint8Array(sig));
}

function pruneIsolateRevocations(): void {
  if (isolateRevokedJti.size < 200) return;
  const now = Date.now();
  for (const [jti, exp] of isolateRevokedJti.entries()) {
    if (exp <= now) isolateRevokedJti.delete(jti);
  }
}

export async function signToken(user: AuthUser, env: WorkerEnv): Promise<string> {
  const secret = getSessionSecret(env);
  const jti = crypto.randomUUID();
  const exp = Date.now() + 1000 * 60 * 60 * 12; // 12 hours
  const payload = toBase64Url(
    new TextEncoder().encode(JSON.stringify({ ...user, jti, exp })),
  );
  const sig = await hmacSign(payload, secret);
  return `${payload}.${sig}`;
}

export async function revokeToken(token: string, env: WorkerEnv): Promise<boolean> {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return false;
    const secret = getSessionSecret(env);
    const expected = await hmacSign(payload, secret);
    if (!timingSafeEqual(new TextEncoder().encode(sig), new TextEncoder().encode(expected))) {
      return false;
    }
    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as {
      jti?: string;
      exp?: number;
    };
    const jti = typeof decoded.jti === 'string' && decoded.jti ? decoded.jti : sig.slice(0, 32);
    const expMs = typeof decoded.exp === 'number' ? decoded.exp : Date.now() + 1000 * 60 * 60;
    const ttlSeconds = Math.max(60, Math.min(12 * 3600, Math.ceil((expMs - Date.now()) / 1000) + 60));

    pruneIsolateRevocations();
    isolateRevokedJti.set(jti, expMs);

    if (env.NHANTRI_KV) {
      await env.NHANTRI_KV.put(`revoked:${jti}`, '1', { expirationTtl: ttlSeconds });
    }
    return true;
  } catch {
    return false;
  }
}

export async function verifyToken(token: string, env: WorkerEnv): Promise<AuthUser | null> {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const secret = getSessionSecret(env);
    const expected = await hmacSign(payload, secret);
    if (!timingSafeEqual(new TextEncoder().encode(sig), new TextEncoder().encode(expected))) {
      return null;
    }
    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    if (typeof decoded.exp !== 'number' || decoded.exp < Date.now()) return null;

    const jti = typeof decoded.jti === 'string' && decoded.jti ? decoded.jti : sig.slice(0, 32);
    const localExp = isolateRevokedJti.get(jti);
    if (localExp && localExp > Date.now()) {
      return null;
    }
    if (env.NHANTRI_KV) {
      try {
        const revoked = await env.NHANTRI_KV.get(`revoked:${jti}`);
        if (revoked) {
          isolateRevokedJti.set(jti, decoded.exp);
          return null;
        }
      } catch {
        // Non-blocking if KV transiently fails
      }
    }

    return {
      id: decoded.id,
      name: decoded.name,
      email: decoded.email,
      photoURL: decoded.photoURL,
      role: decoded.role,
      linkedStudentId: decoded.linkedStudentId,
      linkedStudentIds: Array.isArray(decoded.linkedStudentIds) ? decoded.linkedStudentIds : undefined,
      linkedTeacherId: decoded.linkedTeacherId,
      authProvider: decoded.authProvider,
      loginChannel: decoded.loginChannel,
    };
  } catch {
    return null;
  }
}

export async function hashPasscode(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  return `pbkdf2:${toBase64Url(salt)}:${toBase64Url(new Uint8Array(bits))}`;
}

export async function verifyPasscode(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
  const salt = fromBase64Url(parts[1]);
  const expected = fromBase64Url(parts[2]);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  return timingSafeEqual(new Uint8Array(bits), expected);
}

export async function getRequestUser(req: Request, env: WorkerEnv): Promise<AuthUser | null> {
  const header = req.headers.get('Authorization') || '';
  if (!header.startsWith('Bearer ')) return null;
  return verifyToken(header.slice(7).trim(), env);
}
