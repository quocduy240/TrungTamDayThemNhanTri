// WebCrypto HMAC-SHA256 signed personal .ics calendar subscription tokens
// Works identically in Cloudflare Workers and Node.js 20+ Express.

import type { UserRole } from '../types.ts';

export interface CalendarTokenPayload {
  sub: string;
  name: string;
  role: UserRole;
  linkedStudentIds?: string[];
  linkedTeacherId?: string;
  exp: number; // unix seconds
}

// Ephemeral per-process fallback when SESSION_SECRET is unset (never hardcoded)
let ephemeralFallbackSecret: string | null = null;
function resolveSigningSecret(configuredSecret?: string): string {
  const trimmed = String(configuredSecret || '').trim();
  if (trimmed.length >= 16) return trimmed;
  if (!ephemeralFallbackSecret) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    ephemeralFallbackSecret = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return ephemeralFallbackSecret;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

async function signHmac(message: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return toBase64Url(new Uint8Array(sig));
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function createCalendarSubscriptionToken(
  payload: Omit<CalendarTokenPayload, 'exp'>,
  configuredSecret?: string,
  ttlDays = 180,
): Promise<string> {
  const fullPayload: CalendarTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlDays * 86400,
  };
  const encoded = toBase64Url(new TextEncoder().encode(JSON.stringify(fullPayload)));
  const sig = await signHmac(encoded, resolveSigningSecret(configuredSecret));
  return `${encoded}.${sig}`;
}

export async function verifyCalendarSubscriptionToken(
  token: string,
  configuredSecret?: string,
): Promise<CalendarTokenPayload | null> {
  const raw = String(token || '').trim();
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;
  try {
    const expectedSig = await signHmac(encoded, resolveSigningSecret(configuredSecret));
    if (!timingSafeEqualStr(providedSig, expectedSig)) return null;
    const jsonText = new TextDecoder().decode(fromBase64Url(encoded));
    const parsed = JSON.parse(jsonText) as CalendarTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
