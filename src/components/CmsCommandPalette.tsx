import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import type { WorkspacePayload } from '../lib/api';
import type { CmsTab, QuickEntryAction } from './CmsNavigationShell';

interface PaletteNavItem {
  id: CmsTab;
  label: string;
  groupTitle: string;
}

interface CmsCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  workspace: WorkspacePayload | null;
  navItems: PaletteNavItem[];
  canQuickEntry: boolean;
  onSelectTab: (tab: CmsTab) => void;
  onTriggerQuickEntry: (action: QuickEntryAction) => void;
}

interface CommandResult {
  key: string;
  category: 'PAGE' | 'ACTION' | 'STUDENT' | 'TEACHER' | 'TIMETABLE';
  title: string;
  subtitle: string;
  meta?: string;
  onRun: () => void;
}

function normalizeSearch(val: string): string {
  return val
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

export const CmsCommandPalette: React.FC<CmsCommandPaletteProps> = ({
  open,
  onClose,
  workspace,
  navItems,
  canQuickEntry,
  onSelectTab,
  onTriggerQuickEntry,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const results = useMemo<CommandResult[]>(() => {
    const q = normalizeSearch(query);
    const out: CommandResult[] = [];

    // 1. Quick actions
    if (canQuickEntry) {
      const actions: { action: QuickEntryAction; title: string; subtitle: string; keywords: string }[] = [
        {
          action: 'NEW_STUDENT',
          title: 'Thêm học sinh mới',
          subtitle: 'Mở biểu mẫu thêm học sinh & tự sinh mã NT26',
          keywords: 'them hoc sinh moi student nt26',
        },
        {
          action: 'NEW_TEACHER',
          title: 'Thêm giáo viên mới',
          subtitle: 'Bổ sung giáo viên bộ môn hoặc giáo viên trả bài',
          keywords: 'them giao vien moi teacher',
        },
        {
          action: 'NEW_MAIN_SLOT',
          title: 'Xếp ca Thời khóa biểu chính',
          subtitle: 'Tạo ca học mới và kiểm tra trùng phòng/GV',
          keywords: 'xep ca tkb thoi khoa bieu lich hoc',
        },
        {
          action: 'SPLIT_REVIEW_GROUPS',
          title: 'Chia 3 nhóm TKB Phụ (Trả kiểm bài)',
          subtitle: 'Phân nhóm kèm sát 6–7 học sinh/nhóm',
          keywords: 'chia nhom tra bai tkb phu',
        },
      ];
      for (const act of actions) {
        if (!q || normalizeSearch(`${act.title} ${act.subtitle} ${act.keywords}`).includes(q)) {
          out.push({
            key: `act-${act.action}`,
            category: 'ACTION',
            title: act.title,
            subtitle: act.subtitle,
            meta: 'Thao tác nhanh',
            onRun: () => {
              onTriggerQuickEntry(act.action);
              onClose();
            },
          });
        }
      }
    }

    // 2. CMS Navigation Tabs
    for (const nav of navItems) {
      if (!q || normalizeSearch(`${nav.label} ${nav.groupTitle} ${nav.id}`).includes(q)) {
        out.push({
          key: `nav-${nav.id}`,
          category: 'PAGE',
          title: nav.label,
          subtitle: nav.groupTitle,
          meta: 'Phân hệ CMS',
          onRun: () => {
            onSelectTab(nav.id);
            onClose();
          },
        });
      }
    }

    // 3. Students (when query entered or top active students)
    if (workspace?.students?.length) {
      const matchedStudents = workspace.students
        .filter((st) => {
          if (!q) return false;
          const hay = normalizeSearch(
            `${st.fullName} ${st.code} ${st.centerClass} ${st.school} ${st.parentName} ${st.parentPhone}`,
          );
          return hay.includes(q);
        })
        .slice(0, 8);
      for (const st of matchedStudents) {
        out.push({
          key: `st-${st.id}`,
          category: 'STUDENT',
          title: st.fullName,
          subtitle: `${st.centerClass} · ${st.school || 'Nhân Trí'} · PH: ${st.parentPhone || '—'}`,
          meta: st.code,
          onRun: () => {
            onSelectTab('students');
            onClose();
          },
        });
      }
    }

    // 4. Teachers
    if (workspace?.teachers?.length && q) {
      const matchedTeachers = workspace.teachers
        .filter((t) => normalizeSearch(`${t.name} ${t.shortName} ${(t.subjects || []).join(' ')}`).includes(q))
        .slice(0, 6);
      for (const t of matchedTeachers) {
        out.push({
          key: `t-${t.id}`,
          category: 'TEACHER',
          title: t.name,
          subtitle: `${(t.subjects || []).join(', ')} · Phòng ${t.roomDefault || '—'}`,
          meta: t.teacherGroup === 'TUTOR_REVIEW' ? 'GV Trả bài' : 'GV Bộ môn',
          onRun: () => {
            onSelectTab('teachers');
            onClose();
          },
        });
      }
    }

    // 5. Timetable slots
    if (workspace?.timetable?.length && q) {
      const matchedSlots = workspace.timetable
        .filter((sl) =>
          normalizeSearch(`${sl.centerClass} ${sl.subject} ${sl.teacherName} ${sl.room} ${sl.day}`).includes(q),
        )
        .slice(0, 6);
      for (const sl of matchedSlots) {
        out.push({
          key: `tt-${sl.id}`,
          category: 'TIMETABLE',
          title: `${sl.centerClass} · ${sl.subject}`,
          subtitle: `${sl.day} (${sl.timeRange}) · ${sl.teacherName} · ${sl.room}`,
          meta: sl.slotType === 'MAIN' ? 'TKB Chính' : 'TKB Phụ',
          onRun: () => {
            onSelectTab('timetable');
            onClose();
          },
        });
      }
    }

    return out.slice(0, 20);
  }, [query, canQuickEntry, navItems, workspace, onSelectTab, onTriggerQuickEntry, onClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((idx) => (results.length > 0 ? (idx + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((idx) => (results.length > 0 ? (idx - 1 + results.length) % results.length : 0));
      } else if (e.key === 'Enter') {
        const picked = results[activeIndex];
        if (picked) {
          e.preventDefault();
          picked.onRun();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, results, activeIndex, onClose]);

  if (!open) return null;

  const renderIcon = (category: CommandResult['category']) => {
    switch (category) {
      case 'ACTION':
        return <Plus className="w-4 h-4 text-emerald-700 shrink-0" />;
      case 'STUDENT':
        return <GraduationCap className="w-4 h-4 text-blue-900 shrink-0" />;
      case 'TEACHER':
        return <Users className="w-4 h-4 text-indigo-800 shrink-0" />;
      case 'TIMETABLE':
        return <Calendar className="w-4 h-4 text-teal-800 shrink-0" />;
      default:
        return <LayoutDashboard className="w-4 h-4 text-slate-600 shrink-0" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-slate-950/50 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Tìm nhanh toàn hệ thống CMS"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 h-13 border-b border-slate-200">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm học sinh (tên, mã NT26, SĐT), giáo viên, ca học hoặc mở nhanh phân hệ..."
            className="flex-1 text-sm text-slate-950 placeholder:text-slate-400 bg-transparent outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tìm nhanh"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto divide-y divide-slate-100">
          {results.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-slate-500">
              Không tìm thấy học sinh, giáo viên hoặc chức năng phù hợp với từ khóa &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.key}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onRun}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-50/90' : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {renderIcon(item.category)}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-950 truncate">{item.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{item.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.meta && (
                      <span className="text-[11px] font-mono-num text-slate-500">{item.meta}</span>
                    )}
                    <ArrowRight
                      className={`w-3.5 h-3.5 ${isSelected ? 'text-blue-900' : 'text-slate-300'}`}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Layers className="w-3 h-3 text-slate-400" />
              <span className="tabular-nums">{results.length} kết quả</span>
            </span>
            <span className="hidden sm:inline">↑↓ di chuyển · Enter để mở · Esc để đóng</span>
          </div>
          <span className="font-mono-num text-slate-400">Cloudflare D1 Live Search</span>
        </div>
      </div>
    </div>
  );
};
