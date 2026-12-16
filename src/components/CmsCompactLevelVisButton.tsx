import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Eye, Settings } from 'lucide-react';
import type { EducationLevelVisibilityConfig } from '../types';
import { isLevelPublished, sanitizeLevelVisibility } from '../lib/gradeLevelConfig';
import { LevelVisibilityControl } from './LevelVisibilityControl';

export interface CmsCompactLevelVisButtonProps {
  visibility: EducationLevelVisibilityConfig;
  canEdit: boolean;
  busy: boolean;
  onChange: (next: EducationLevelVisibilityConfig) => Promise<void>;
  onOpenDetail: () => void;
}

export const CmsCompactLevelVisButton: React.FC<CmsCompactLevelVisButtonProps> = ({
  visibility,
  canEdit,
  busy,
  onChange,
  onOpenDetail,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const summary = useMemo(() => {
    const cfg = sanitizeLevelVisibility(visibility);
    const active: string[] = [];
    if (isLevelPublished('CAP_1', cfg)) active.push('TH');
    if (isLevelPublished('CAP_2', cfg)) active.push('THCS');
    if (isLevelPublished('CAP_3', cfg)) active.push('THPT');
    return active.length > 0 ? active.join(' · ') : 'Đang ẩn hết';
  }, [visibility]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title="Bật/tắt nhanh các cấp học công khai trên trang chủ"
        className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap"
      >
        <Eye className="w-3.5 h-3.5 text-blue-900 shrink-0" />
        <span className="hidden xl:inline text-slate-500">Hiển thị:</span>
        <span className="font-bold text-slate-900">{summary}</span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-[min(24rem,92vw)] bg-white border border-slate-200 rounded-2xl shadow-xl p-3.5 z-50 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-slate-950">
                Công khai cấp học trên trang chủ
              </p>
              <p className="text-[11px] text-slate-500">
                Bật/tắt 1 chạm toàn khối theo từng cấp học.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenDetail();
              }}
              className="min-h-[36px] px-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Cấu hình</span>
            </button>
          </div>
          <LevelVisibilityControl
            variant="compact"
            visibility={visibility}
            canEdit={canEdit}
            busy={busy}
            onChange={onChange}
            onOpenDetail={() => {
              setOpen(false);
              onOpenDetail();
            }}
          />
        </div>
      )}
    </div>
  );
};
