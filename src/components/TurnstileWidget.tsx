import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        },
      ) => string;
      remove?: (widgetId: string) => void;
    };
  }
}

interface TurnstileWidgetProps {
  onToken: (token: string | null) => void;
}

export const TurnstileWidget: React.FC<TurnstileWidgetProps> = ({ onToken }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<{ enabled: boolean; siteKey: string | null }>('/api/v1/security/turnstile-config')
      .then((cfg) => {
        if (active && cfg.enabled && cfg.siteKey) {
          setSiteKey(cfg.siteKey);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!siteKey || !containerRef.current) return;
    let widgetId: string | null = null;
    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: 'light',
        callback: (token) => {
          setVerified(true);
          onToken(token);
        },
        'expired-callback': () => {
          setVerified(false);
          onToken(null);
        },
        'error-callback': () => {
          setVerified(false);
          onToken(null);
        },
      });
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      const existing = document.querySelector('script[data-cf-turnstile="true"]');
      if (!existing) {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.setAttribute('data-cf-turnstile', 'true');
        script.onload = mountWidget;
        document.head.appendChild(script);
      } else {
        existing.addEventListener('load', mountWidget, { once: true });
      }
    }

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetId);
        } catch {
          // ignore
        }
      }
    };
  }, [siteKey, onToken]);

  if (!siteKey) return null;

  return (
    <div className="space-y-1.5">
      <div ref={containerRef} />
      {verified && (
        <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Đã xác thực bảo mật Cloudflare Turnstile</span>
        </p>
      )}
    </div>
  );
};
