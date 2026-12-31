import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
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

export interface OneTapSocialShareBarProps {
  title: string;
  text?: string;
  url?: string;
  hashtags?: string[];
  zaloUrl?: string;
  heading?: string;
  compact?: boolean;
  tone?: 'light' | 'dark';
  platforms?: SocialSharePlatform[];
}

const DEFAULT_PLATFORMS: SocialSharePlatform[] = [
  'zalo',
  'facebook',
  'messenger',
  'threads',
  'x',
  'telegram',
];

function renderPlatformIcon(id: SocialSharePlatform): React.ReactNode {
  switch (id) {
    case 'facebook':
      return <Facebook className="w-3.5 h-3.5 shrink-0" />;
    case 'zalo':
    case 'messenger':
      return <MessageCircle className="w-3.5 h-3.5 shrink-0" />;
    case 'telegram':
      return <Send className="w-3.5 h-3.5 shrink-0" />;
    case 'linkedin':
      return <Linkedin className="w-3.5 h-3.5 shrink-0" />;
    case 'threads':
      return (
        <span className="text-[12px] font-black leading-none" aria-hidden="true">
          @
        </span>
      );
    case 'x':
      return (
        <span className="text-[11px] font-black leading-none" aria-hidden="true">
          𝕏
        </span>
      );
  }
}

export const OneTapSocialShareBar: React.FC<OneTapSocialShareBarProps> = ({
  title,
  text,
  url,
  hashtags,
  zaloUrl,
  heading = 'Chia sẻ 1 chạm:',
  compact = false,
  tone = 'light',
  platforms = DEFAULT_PLATFORMS,
}) => {
  const [feedback, setFeedback] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

  const safeUrl = useMemo(() => normalizeShareUrl(url), [url]);
  const shareText = useMemo(
    () => buildFormattedShareText({ title, text, url: safeUrl, hashtags }),
    [title, text, safeUrl, hashtags],
  );
  const links = useMemo(
    () =>
      buildAllSocialShareLinks({
        title,
        text,
        url: safeUrl,
        hashtags,
        zaloUrl,
      }).filter((item) => platforms.includes(item.id)),
    [title, text, safeUrl, hashtags, zaloUrl, platforms],
  );

  const showTempFeedback = (message: string) => {
    setFeedback(message);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === message ? '' : prev));
    }, 2600);
  };

  const handleCopyLink = async () => {
    const ok = await copyTextSafely(safeUrl);
    if (ok) {
      setCopiedLink(true);
      showTempFeedback('Đã sao chép liên kết chuẩn!');
      window.setTimeout(() => setCopiedLink(false), 2200);
    }
  };

  const handleNativeShare = async () => {
    const ok = await triggerNativeWebShare({ title, text, url: safeUrl, hashtags });
    if (ok) {
      showTempFeedback('Đã mở hộp chia sẻ thiết bị.');
    }
  };

  const isDark = tone === 'dark';

  return (
    <div
      className={`rounded-2xl border ${
        isDark
          ? 'bg-white/5 border-white/15 text-white'
          : 'bg-slate-50/90 border-slate-200/90 text-slate-800'
      } ${compact ? 'p-3' : 'p-4'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Share2
            className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-amber-300' : 'text-blue-800'}`}
          />
          <span
            className={`text-xs font-extrabold tracking-tight ${
              isDark ? 'text-slate-100' : 'text-slate-800'
            }`}
          >
            {heading}
          </span>
        </div>
        {feedback && (
          <span
            role="status"
            className={`text-[11px] font-bold ${
              isDark ? 'text-emerald-300' : 'text-emerald-700'
            }`}
          >
            {feedback}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {supportsNativeWebShare() && (
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              isDark
                ? 'bg-amber-400 text-slate-950 border-amber-300 hover:bg-amber-300'
                : 'bg-[#0F2942] text-white border-[#0F2942] hover:bg-blue-950'
            }`}
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" />
            <span>Chia sẻ nhanh</span>
          </button>
        )}

        {links.map((item) => (
          <a
            key={item.id}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (item.copyMessageOnClick) {
                void copyTextSafely(`${shareText}\n${safeUrl}`).then((ok) => {
                  if (ok) {
                    showTempFeedback(`Đã chép nội dung — Dán vào ${item.shortLabel}!`);
                  }
                });
              }
            }}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors ${
              isDark
                ? 'bg-white/10 border-white/15 text-white hover:bg-white hover:text-slate-950'
                : `${item.accentBg} ${item.accentText} ${item.accentHover}`
            }`}
          >
            {renderPlatformIcon(item.id)}
            <span>{item.shortLabel}</span>
          </a>
        ))}

        <button
          type="button"
          onClick={() => void handleCopyLink()}
          className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
            copiedLink
              ? 'bg-emerald-600 text-white border-emerald-600'
              : isDark
                ? 'bg-white/10 border-white/20 text-amber-200 hover:bg-amber-400 hover:text-slate-950'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-900 hover:text-white hover:border-slate-900'
          }`}
        >
          {copiedLink ? (
            <Check className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Copy className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{copiedLink ? 'Đã chép link' : 'Chép link'}</span>
        </button>
      </div>
    </div>
  );
};
