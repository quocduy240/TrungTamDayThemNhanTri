// Phase 1: Cloudflare Turnstile server-side anti-bot verification
import type { WorkerEnv } from './types.ts';

export interface TurnstileConfigPublic {
  enabled: boolean;
  siteKey: string | null;
}

export interface TurnstileVerificationResult {
  ok: boolean;
  mode: 'VERIFIED' | 'OPTIONAL_BYPASS' | 'FAILED';
  errorCodes?: string[];
  message?: string;
}

export function getTurnstilePublicConfig(env: WorkerEnv): TurnstileConfigPublic {
  const siteKey = env.TURNSTILE_SITE_KEY?.trim() || null;
  const secretConfigured = Boolean(env.TURNSTILE_SECRET_KEY?.trim());
  return {
    enabled: Boolean(siteKey && secretConfigured),
    siteKey: siteKey && secretConfigured ? siteKey : null,
  };
}

export async function verifyTurnstileToken(
  request: Request,
  env: WorkerEnv,
  token?: string | null,
): Promise<TurnstileVerificationResult> {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  const siteKey = env.TURNSTILE_SITE_KEY?.trim();

  // Only enforce when both Turnstile keys are configured in Cloudflare Secrets
  if (!secret || !siteKey) {
    return { ok: true, mode: 'OPTIONAL_BYPASS' };
  }

  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    return {
      ok: false,
      mode: 'FAILED',
      errorCodes: ['missing-input-response'],
      message: 'Vui lòng hoàn tất xác thực bảo mật Cloudflare Turnstile trước khi gửi.',
    };
  }

  try {
    const ip = (request.headers.get('CF-Connecting-IP') || '').trim();
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', cleanToken);
    if (ip) form.set('remoteip', ip);

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    const payload = (await res.json()) as {
      success?: boolean;
      'error-codes'?: string[];
    };
    if (payload.success) {
      return { ok: true, mode: 'VERIFIED' };
    }
    return {
      ok: false,
      mode: 'FAILED',
      errorCodes: payload['error-codes'] || ['verification-failed'],
      message: 'Xác thực Cloudflare Turnstile không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.',
    };
  } catch {
    return {
      ok: false,
      mode: 'FAILED',
      errorCodes: ['network-error'],
      message: 'Không thể kết nối máy chủ xác thực Cloudflare Turnstile.',
    };
  }
}
