import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Facebook,
  Linkedin,
  MessageCircle,
  Send,
  Share2,
} from 'lucide-react';
import {
  buildAllSocialShareLinks,
  buildFormattedShareText,
  copyTextSafely,
  normalizeShareUrl,
  supportsNativeWebShare,
  triggerNativeWebShare,
  type SocialSharePlatform,
} from '../lib/socialShareEngine';

interface ShareMenuProps {
  title: string;
  text?: string;
  url?: string;
  zaloUrl?: string;
  hashtags?: string[];
  label?: string;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  variant?: 'subtle' | 'outline' | 'dark';
}

function renderPlatformBadge(id: SocialSharePlatform): React.ReactNode {
  switch (id) {
    case 'facebook':
      return <Facebook className="w-4 h-4 text-[#1877F2] shrink-0" />;
    case 'zalo':
      return <MessageCircle className="w-4 h-4 text-[#0068FF] shrink-0" />;
    case 'messenger':
      return <MessageCircle className="w-4 h-4 text-indigo-600 shrink-0" />;
    case 'telegram':
      return <Send className="w-4 h-4 text-sky-600 shrink-0" />;
    case 'linkedin':
      return <Linkedin className="w-4 h-4 text-[#0A66C2] shrink-0" />;
    case 'threads':
      return (
        <span className="w-4 text-center text-sm font-black text-slate-900 shrink-0" aria-hidden="true">
          @
        </span>
      );
    case 'x':
      return (
        <span className="w-4 text-center text-xs font-black text-slate-900 shrink-0" aria-hidden="true">
          𝕏
        </span>
      );
  }
}

export const ShareMenu: React.FC<ShareMenuProps> = ({
  title,
  text,
  url,
  zaloUrl,
  hashtags,
  label = 'Chia sẻ',
  size = 'sm',
  align = 'right',
  variant = 'subtle',
}) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedPlatform, setCopiedPlatform] = useState<string>('');
  const containerRef = useRef<HTMLDivElement>(null);

  const shareUrl = useMemo(() => normalizeShareUrl(url), [url]);
  const shareText = useMemo(
    () => buildFormattedShareText({ title, text, url: shareUrl, hashtags }),
    [title, text, shareUrl, hashtags],
  );
  const socialLinks = useMemo(
    () => buildAllSocialShareLinks({ title, text, url: shareUrl, hashtags, zaloUrl }),
    [title, text, shareUrl, hashtags, zaloUrl],
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleCopy = async () => {
    const ok = await copyTextSafely(shareUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    const ok = await triggerNativeWebShare({ title, text, url: shareUrl, hashtags });
    if (ok) {
      setOpen(false);
    }
  };

  const triggerClass =
    variant === 'dark'
      ? 'text-slate-200 hover:text-white hover:bg-white/10 border border-white/15'
      : variant === 'outline'
        ? 'bg-white text-slate-700 hover:text-[#1E3A8A] hover:border-blue-300 border border-slate-200'
        : 'text-slate-600 hover:text-[#1E3A8A] hover:bg-blue-50/70 border border-transparent hover:border-blue-200/70';

  const padClass = size === 'sm' ? 'min-h-[38px] px-2.5 py-1.5 text-xs' : 'min-h-[42px] px-3.5 py-2 text-sm';

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        aria-label={label}
        className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer ${padClass} ${triggerClass}`}
      >
        <Share2 className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        {label && <span>{label}</span>}
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute z-50 mt-2 w-72 rounded-2xl bg-white border border-slate-200 shadow-xl p-2 text-left ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="px-2.5 py-1.5 border-b border-slate-100 mb-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Chia sẻ 1 chạm lên mạng xã hội
            </p>
            <p className="text-xs font-semibold text-slate-800 line-clamp-1 mt-0.5">{title}</p>
          </div>

          <div className="space-y-1">
            {supportsNativeWebShare() && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="w-full min-h-[40px] flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold text-[#0F2942] bg-blue-50/70 hover:bg-blue-100/80 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-[#0F2942]" />
                  Chia sẻ nhanh trên thiết bị
                </span>
              </button>
            )}

            <div className="grid grid-cols-1 gap-0.5">
              {socialLinks.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (item.copyMessageOnClick) {
                      void copyTextSafely(`${shareText}\n${shareUrl}`);
                      setCopiedPlatform(item.shortLabel);
                      window.setTimeout(() => setCopiedPlatform(''), 2400);
                    } else {
                      setOpen(false);
                    }
                  }}
                  className="w-full min-h-[40px] flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    {renderPlatformBadge(item.id)}
                    <span>
                      {copiedPlatform === item.shortLabel
                        ? `Đã chép — Dán vào ${item.shortLabel}`
                        : item.label}
                    </span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </a>
              ))}
            </div>

            <div className="pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="w-full min-h-[40px] flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-amber-50 hover:text-amber-900 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4 text-slate-500" />
                  )}
                  {copied ? 'Đã sao chép liên kết!' : 'Sao chép liên kết chuẩn'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
