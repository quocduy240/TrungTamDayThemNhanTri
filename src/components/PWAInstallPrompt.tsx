import React, { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { isInstalled, isIosSafari, canPromptInstall, canShowInstallAction, promptInstall } =
    usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (isInstalled || !canShowInstallAction) {
    return null;
  }

  async function handleClick() {
    if (canPromptInstall) {
      setInstalling(true);
      try {
        await promptInstall();
      } finally {
        setInstalling(false);
      }
      return;
    }
    if (isIosSafari) {
      setShowIosGuide(true);
    }
  }

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          disabled={installing}
          className={`w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60 ${className}`}
        >
          <Smartphone className="w-3.5 h-3.5 text-blue-900 shrink-0" />
          <span>{installing ? 'Đang cài đặt...' : 'Cài ứng dụng Nhân Trí'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          disabled={installing}
          title="Cài đặt ứng dụng Nhân Trí lên màn hình chính điện thoại"
          className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] min-w-[38px] sm:min-w-0 px-2 sm:px-2.5 text-xs font-semibold text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${className}`}
        >
          <Download className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
          <span className="hidden lg:inline">{installing ? 'Đang cài...' : 'Cài App'}</span>
        </button>
      )}

      {showIosGuide && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-3 sm:p-4"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 pb-safe shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <img
                  src="/apple-touch-icon.png"
                  alt="Biểu tượng Nhân Trí"
                  className="w-10 h-10 rounded-xl border border-slate-200 shrink-0"
                />
                <div>
                  <h3 className="text-sm font-extrabold text-slate-950">
                    Cài Nhân Trí lên Màn hình chính
                  </h3>
                  <p className="text-xs text-slate-500">Hướng dẫn nhanh cho iPhone / iPad (Safari)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                aria-label="Đóng hướng dẫn"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-3 text-xs text-slate-700">
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-blue-900 text-white font-mono-num font-bold text-[11px] flex items-center justify-center shrink-0">
                  1
                </span>
                <p className="leading-relaxed pt-0.5">
                  Chạm biểu tượng{' '}
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 font-semibold text-blue-900">
                    <Share className="w-3 h-3" /> Chia sẻ
                  </span>{' '}
                  ở thanh dưới cùng của trình duyệt Safari.
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-blue-900 text-white font-mono-num font-bold text-[11px] flex items-center justify-center shrink-0">
                  2
                </span>
                <p className="leading-relaxed pt-0.5">
                  Cuộn xuống và chọn{' '}
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 font-semibold text-slate-900">
                    <PlusSquare className="w-3 h-3" /> Thêm vào MH chính
                  </span>
                  .
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-blue-900 text-white font-mono-num font-bold text-[11px] flex items-center justify-center shrink-0">
                  3
                </span>
                <p className="leading-relaxed pt-0.5">
                  Nhấn <strong>Thêm</strong> ở góc phải trên để mở Nhân Trí toàn màn hình như ứng dụng gốc.
                </p>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="w-full min-h-[42px] rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [confirmedOffline, setConfirmedOffline] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);

  React.useEffect(() => {
    if (isOnline) {
      setConfirmedOffline(false);
      setDismissed(false);
      return;
    }
    const timer = window.setTimeout(() => {
      if (typeof navigator === 'undefined' || navigator.onLine === false) {
        setConfirmedOffline(true);
      }
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [isOnline]);

  if (isOnline || !confirmedOffline || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-16 right-3 sm:right-4 z-[65] max-w-[calc(100vw-1.5rem)] sm:max-w-md px-3 py-2 rounded-xl bg-amber-950/95 text-amber-50 border border-amber-700/60 shadow-lg flex items-center gap-2 text-xs font-medium backdrop-blur-xs"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
      <span className="leading-snug">
        Mất kết nối mạng — Dữ liệu sẽ tự đồng bộ lại khi có Internet.
      </span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Đóng thông báo mất mạng"
        className="ml-1 p-1 rounded-md text-amber-200 hover:text-white hover:bg-amber-900/80 transition-colors cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
