import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';

// ============================================================================
// 1. UNIFIED MULTI-STATE TOAST QUEUE (Max 3 stacked, mobile bottom-nav safe)
// ============================================================================

export type ToastVariant = 'success' | 'info' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

export interface ToastOptions {
  variant?: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

export function useToastQueue() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing !== undefined) {
      window.clearTimeout(existing);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, options: ToastOptions = {}) => {
      const text = String(message || '').trim();
      if (!text) return '';
      const inferredVariant: ToastVariant =
        options.variant ||
        (/(lỗi|không thể|thất bại|hết hạn|xung đột|từ chối)/i.test(text)
          ? 'error'
          : /(cảnh báo|lưu ý|đang ngoại tuyến|mất kết nối)/i.test(text)
            ? 'warning'
            : /(đang |đồng bộ|thông báo)/i.test(text)
              ? 'info'
              : 'success');

      const id = `toast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const durationMs = options.durationMs ?? (inferredVariant === 'error' ? 6000 : 3800);

      setToasts((prev) => {
        // Deduplicate identical consecutive message
        const filtered = prev.filter((t) => t.message !== text);
        const next = [
          ...filtered,
          {
            id,
            message: text,
            variant: inferredVariant,
            actionLabel: options.actionLabel,
            onAction: options.onAction,
            durationMs,
          },
        ];
        return next.slice(-3);
      });

      if (durationMs > 0) {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  return { toasts, pushToast, dismissToast };
}

export const ToastStack: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  const styleByVariant: Record<
    ToastVariant,
    { container: string; icon: React.ReactNode; actionBtn: string }
  > = {
    success: {
      container: 'bg-slate-950 text-white border-slate-800',
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
      actionBtn: 'bg-emerald-600 hover:bg-emerald-500 text-white',
    },
    info: {
      container: 'bg-blue-950 text-white border-blue-800',
      icon: <Info className="w-4 h-4 text-sky-300 shrink-0" />,
      actionBtn: 'bg-blue-700 hover:bg-blue-600 text-white',
    },
    warning: {
      container: 'bg-amber-950 text-amber-50 border-amber-800',
      icon: <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />,
      actionBtn: 'bg-amber-600 hover:bg-amber-500 text-white',
    },
    error: {
      container: 'bg-red-950 text-red-50 border-red-800',
      icon: <XCircle className="w-4 h-4 text-red-300 shrink-0" />,
      actionBtn: 'bg-white text-red-900 hover:bg-red-50',
    },
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[76px] lg:bottom-6 inset-x-3 sm:left-auto sm:right-6 z-[70] flex flex-col gap-2 pointer-events-none sm:max-w-sm sm:w-full"
    >
      {toasts.map((toast) => {
        const st = styleByVariant[toast.variant];
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto border rounded-xl px-3.5 py-2.5 shadow-xl flex items-center gap-2.5 text-xs font-medium transition-all duration-200 animate-toast-in ${st.container}`}
          >
            {st.icon}
            <p className="flex-1 min-w-0 leading-snug">{toast.message}</p>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  onDismiss(toast.id);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer transition-colors whitespace-nowrap ${st.actionBtn}`}
              >
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Đóng thông báo"
              className="p-1 text-white/60 hover:text-white rounded-md cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

// ============================================================================
// 2. RESPONSIVE SHEET MODAL (Mobile Bottom Sheet <-> Desktop Centered Dialog)
// ============================================================================

export interface ResponsiveSheetProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  kicker?: React.ReactNode;
  maxWidthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  ariaLabel?: string;
}

export const ResponsiveSheet: React.FC<ResponsiveSheetProps> = ({
  open,
  onClose,
  title,
  kicker,
  maxWidthClass = 'sm:max-w-lg',
  footer,
  children,
  ariaLabel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white border border-slate-200 rounded-t-3xl sm:rounded-2xl w-full ${maxWidthClass} max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden animate-sheet-up`}
      >
        {/* Mobile Thumb-Zone Drag Handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span aria-hidden="true" className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        {/* Sticky Sheet Header */}
        <div className="px-5 sm:px-6 pt-2.5 sm:pt-5 pb-3.5 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            {kicker && <div className="text-xs font-semibold text-blue-900 mb-0.5">{kicker}</div>}
            <h2 className="text-base sm:text-lg font-extrabold text-slate-950 leading-snug">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1.5 inline-flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-xl cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 sm:py-5 scroll-touch">
          {children}
        </div>

        {/* Optional Pinned Footer (Always visible above mobile virtual keyboard / home indicator) */}
        {footer ? (
          <div className="px-5 sm:px-6 py-3.5 pb-safe bg-slate-50/90 border-t border-slate-200 shrink-0">
            {footer}
          </div>
        ) : (
          <div className="sm:hidden pb-safe shrink-0" />
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 3. GEOMETRY-MATCHED SKELETON LOADERS (Zero layout jitter)
// ============================================================================

export const PortalBootstrapSkeleton: React.FC = () => (
  <div className="min-h-screen bg-white text-slate-900" aria-busy="true" aria-label="Đang tải cổng thông tin Trung Tâm Nhân Trí">
    <div className="h-14 sm:h-16 border-b border-slate-200 px-4 sm:px-6 max-w-7xl mx-auto flex items-center justify-between gap-4">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-slate-200 animate-pulse" />
        <div className="space-y-1.5">
          <div className="w-28 h-3.5 rounded bg-slate-200 animate-pulse" />
          <div className="w-20 h-2.5 rounded bg-slate-100 animate-pulse hidden sm:block" />
        </div>
      </div>
      <div className="hidden lg:flex items-center gap-2">
        <div className="w-28 h-8 rounded-lg bg-slate-100 animate-pulse" />
        <div className="w-24 h-8 rounded-lg bg-slate-100 animate-pulse" />
        <div className="w-32 h-8 rounded-lg bg-slate-100 animate-pulse" />
      </div>
      <div className="w-24 h-9 rounded-lg bg-blue-100 animate-pulse" />
    </div>

    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-16 grid lg:grid-cols-12 gap-8 items-center">
      <div className="lg:col-span-7 space-y-5">
        <div className="w-44 h-4 rounded bg-blue-100/80 animate-pulse" />
        <div className="space-y-2.5">
          <div className="w-11/12 h-9 sm:h-11 rounded-lg bg-slate-200 animate-pulse" />
          <div className="w-8/12 h-9 sm:h-11 rounded-lg bg-slate-200 animate-pulse" />
        </div>
        <div className="space-y-2 pt-1">
          <div className="w-full h-4 rounded bg-slate-100 animate-pulse" />
          <div className="w-5/6 h-4 rounded bg-slate-100 animate-pulse" />
        </div>
        <div className="flex flex-wrap gap-3 pt-2">
          <div className="w-44 h-11 rounded-xl bg-blue-900/15 animate-pulse" />
          <div className="w-36 h-11 rounded-xl bg-slate-100 animate-pulse" />
        </div>
      </div>
      <div className="lg:col-span-5">
        <div className="aspect-[4/3] w-full rounded-2xl bg-slate-100 border border-slate-200 animate-pulse" />
      </div>
    </div>

    <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-12 grid grid-cols-2 lg:grid-cols-4 gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
          <div className="w-16 h-6 rounded bg-slate-200 animate-pulse" />
          <div className="w-28 h-3 rounded bg-slate-100 animate-pulse" />
        </div>
      ))}
    </div>
  </div>
);

export const CmsShellSkeleton: React.FC = () => (
  <div className="min-h-screen bg-slate-50 flex" aria-busy="true" aria-label="Đang mở không gian quản trị">
    <aside className="hidden lg:flex w-64 bg-white border-r border-slate-200 flex-col p-4 space-y-4 shrink-0">
      <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
        <div className="w-9 h-9 rounded-xl bg-slate-200 animate-pulse" />
        <div className="space-y-1.5 flex-1">
          <div className="w-24 h-3.5 rounded bg-slate-200 animate-pulse" />
          <div className="w-16 h-2.5 rounded bg-slate-100 animate-pulse" />
        </div>
      </div>
      <div className="space-y-2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-9 rounded-lg bg-slate-100 animate-pulse" />
        ))}
      </div>
    </aside>
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="h-14 sm:h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between">
        <div className="w-40 h-4 rounded bg-slate-200 animate-pulse" />
        <div className="flex items-center gap-2">
          <div className="w-24 h-8 rounded-lg bg-slate-100 animate-pulse" />
          <div className="w-24 h-8 rounded-lg bg-blue-100 animate-pulse" />
        </div>
      </div>
      <div className="p-4 sm:p-8 max-w-[1360px] w-full mx-auto">
        <CmsModuleSkeleton />
      </div>
    </div>
  </div>
);

export const CmsModuleSkeleton: React.FC = () => (
  <div className="space-y-5" aria-busy="true" aria-label="Đang tải phân hệ quản trị">
    {/* Header row */}
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-2">
        <div className="w-32 h-3 rounded bg-blue-100 animate-pulse" />
        <div className="w-60 h-6 rounded-md bg-slate-200 animate-pulse" />
      </div>
      <div className="flex items-center gap-2">
        <div className="w-28 h-10 rounded-lg bg-slate-200 animate-pulse" />
        <div className="w-32 h-10 rounded-lg bg-blue-900/15 animate-pulse" />
      </div>
    </div>

    {/* KPI Strip */}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="w-24 h-3 rounded bg-slate-100 animate-pulse" />
          <div className="w-20 h-7 rounded bg-slate-200 animate-pulse" />
          <div className="w-32 h-2.5 rounded bg-slate-100 animate-pulse" />
        </div>
      ))}
    </div>

    {/* Desktop Table / Mobile Cards Skeleton */}
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-3">
        <div className="w-56 h-9 rounded-lg bg-slate-100 animate-pulse" />
        <div className="w-28 h-9 rounded-lg bg-slate-100 animate-pulse" />
        <div className="w-28 h-9 rounded-lg bg-slate-100 animate-pulse" />
      </div>
      <div className="divide-y divide-slate-100">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-lg bg-slate-100 animate-pulse shrink-0" />
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="w-40 max-w-full h-3.5 rounded bg-slate-200 animate-pulse" />
                <div className="w-56 max-w-full h-2.5 rounded bg-slate-100 animate-pulse" />
              </div>
            </div>
            <div className="w-20 h-7 rounded-lg bg-slate-100 animate-pulse shrink-0" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

// ============================================================================
// 4. CLEAN EMPTY STATE & QUIET METADATA SEPARATOR (Zero-Pill Discipline)
// ============================================================================

export const EmptyStateCard: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, description, actionLabel, onAction }) => (
  <div className="bg-white border border-slate-200 rounded-xl px-6 py-10 text-center space-y-2.5">
    {icon && (
      <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
        {icon}
      </div>
    )}
    <h3 className="text-sm sm:text-base font-bold text-slate-900">{title}</h3>
    <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
      {description}
    </p>
    {actionLabel && onAction && (
      <div className="pt-2">
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 transition-colors cursor-pointer"
        >
          {actionLabel}
        </button>
      </div>
    )}
  </div>
);

export const SyncStatusSubtlePill: React.FC<{
  syncing: boolean;
  offline: boolean;
  onManualSync?: () => void;
}> = ({ syncing, offline, onManualSync }) => {
  if (!syncing && !offline) return null;
  return (
    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0">
      {offline ? (
        <span className="text-amber-700 font-semibold">Đang ngoại tuyến</span>
      ) : (
        <>
          <RefreshCw className="w-3 h-3 animate-spin text-blue-800" />
          <span className="hidden sm:inline">Đang đồng bộ</span>
        </>
      )}
      {onManualSync && !syncing && (
        <button
          type="button"
          onClick={onManualSync}
          className="underline text-blue-900 hover:text-blue-700 cursor-pointer"
        >
          Thử lại
        </button>
      )}
    </div>
  );
};
