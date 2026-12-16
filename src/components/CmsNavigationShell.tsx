import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  BookOpen,
  Calendar,
  ChevronDown,
  ExternalLink,
  FileBarChart2,
  GraduationCap,
  Home,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Tv,
  Upload,
  UserCheck,
  Users,
  Wallet,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  EducationLevelVisibilityConfig,
  Language,
  SiteConfig,
  UserRole,
} from '../types';
import {
  canManageFinance,
  isAdminOrSuper,
  isTimetableManager,
  roleLabel,
  type WorkspacePayload,
} from '../lib/api';
import { BrandLogo } from './BrandLogo';
import { CmsCommandPalette } from './CmsCommandPalette';
import { CmsCompactLevelVisButton } from './CmsCompactLevelVisButton';
import { PWAInstallButton } from './PWAInstallPrompt';
import { SyncStatusSubtlePill } from './ResponsiveUiKit';

export type CmsTab =
  | 'overview'
  | 'leads'
  | 'operations'
  | 'teacher-portal'
  | 'system'
  | 'social'
  | 'timetable'
  | 'teachers'
  | 'students'
  | 'scores'
  | 'exams'
  | 'tuition'
  | 'support';

export type QuickEntryAction =
  | 'NEW_STUDENT'
  | 'NEW_TEACHER'
  | 'NEW_MAIN_SLOT'
  | 'SPLIT_REVIEW_GROUPS'
  | 'AUTO_SCHEDULE'
  | 'IMPORT_STUDENTS'
  | 'IMPORT_TEACHERS'
  | 'IMPORT_TIMETABLE';

interface HubChildTab {
  id: CmsTab;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  count?: number;
}

interface NavHub {
  id: string;
  defaultTab: CmsTab;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  badgeCount?: number;
  children: HubChildTab[];
}

export interface CmsNavigationShellProps {
  currentUser: AuthUser;
  workspace: WorkspacePayload | null;
  siteConfig: SiteConfig;
  lang: Language;
  activeTab: CmsTab;
  activeLevelVisibility: EducationLevelVisibilityConfig;
  levelVisBusy: boolean;
  unreadCount: number;
  isBackgroundSyncing?: boolean;
  isOffline?: boolean;
  onManualSync?: () => void;
  onSelectTab: (tab: CmsTab) => void;
  onSelectTimetableSubTab: (subTab: 'SCHEDULE' | 'REVIEW_GRID') => void;
  onTriggerQuickEntry: (action: QuickEntryAction) => void;
  onToggleLang: () => void;
  onOpenNotifPrefs: () => void;
  onOpenNotifDrawer: () => void;
  onUpdateLevelVisibility: (next: EducationLevelVisibilityConfig) => Promise<void>;
  onOpenLevelVisDetail: () => void;
  onSwitchToFrontend: (enableEditMode: boolean) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const CmsNavigationShell: React.FC<CmsNavigationShellProps> = ({
  currentUser,
  workspace,
  siteConfig,
  lang,
  activeTab,
  activeLevelVisibility,
  levelVisBusy,
  unreadCount,
  isBackgroundSyncing = false,
  isOffline = false,
  onManualSync,
  onSelectTab,
  onSelectTimetableSubTab,
  onTriggerQuickEntry,
  onToggleLang,
  onOpenNotifPrefs,
  onOpenNotifDrawer,
  onUpdateLevelVisibility,
  onOpenLevelVisDetail,
  onSwitchToFrontend,
  onLogout,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const quickEntryRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    if (!quickEntryOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (quickEntryRef.current && !quickEntryRef.current.contains(e.target as Node)) {
        setQuickEntryOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [quickEntryOpen]);

  const activeRole: UserRole | undefined = currentUser?.role || workspace?.user.role;
  const showSystemCmsNav = isAdminOrSuper(activeRole);
  const showSocialCmsNav = isAdminOrSuper(activeRole) || activeRole === 'MANAGER';
  const showTeachersNav =
    isAdminOrSuper(activeRole) || activeRole === 'MANAGER' || activeRole === 'TEACHER';
  const showTuitionNav =
    canManageFinance(activeRole) || activeRole === 'PARENT' || activeRole === 'STUDENT';
  const showTeacherPortalNav =
    activeRole === 'TEACHER' || activeRole === 'MANAGER' || isAdminOrSuper(activeRole);
  const canQuickEntry = isTimetableManager(activeRole);

  const totalStudentsCount = workspace?.students.length ?? 0;
  const totalTeachersCount = workspace?.teachers.length ?? 0;
  const pendingLeavesCount =
    workspace?.teacherLeaves.filter((l) => l.status === 'PENDING').length ?? 0;
  const openTicketsCount = workspace?.tickets.filter((t) => t.status === 'OPEN').length ?? 0;
  const newLeadsCount = workspace?.trialLeads?.filter((l) => l.status === 'NEW').length ?? 0;
  const newLeadsAndMakeupsCount =
    newLeadsCount + (workspace?.makeupRequests?.filter((m) => m.status === 'PENDING').length ?? 0);
  const isManagementRole =
    activeRole === 'SUPER_ADMIN' || activeRole === 'ADMIN' || activeRole === 'MANAGER';

  const navGroups = useMemo(() => {
    const opsChildren: HubChildTab[] = [
      {
        id: 'overview',
        label: lang === 'vi' ? 'Tổng quan & Phân tích' : 'Analytics Overview',
        shortLabel: 'Tổng quan',
        icon: <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />,
      },
      ...(showSocialCmsNav
        ? [
            {
              id: 'leads' as CmsTab,
              label: lang === 'vi' ? 'Tuyển sinh & Học thử' : 'Leads & Makeup',
              shortLabel: 'Tuyển sinh',
              icon: <UserCheck className="w-3.5 h-3.5 shrink-0" />,
              count: newLeadsAndMakeupsCount > 0 ? newLeadsAndMakeupsCount : undefined,
            },
          ]
        : []),
      {
        id: 'operations',
        label: lang === 'vi' ? 'Sổ Liên Lạc & Tự động hóa' : 'Reports & Automation',
        shortLabel: 'Sổ Liên Lạc',
        icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0" />,
      },
      ...(showTeacherPortalNav && activeRole !== 'TEACHER'
        ? [
            {
              id: 'teacher-portal' as CmsTab,
              label: lang === 'vi' ? 'Không gian Giáo viên' : 'Teacher Space',
              shortLabel: 'Cổng GV',
              icon: <UserCheck className="w-3.5 h-3.5 shrink-0" />,
            },
          ]
        : []),
    ];

    const directoryChildren: HubChildTab[] = [
      {
        id: 'students',
        label: lang === 'vi' ? 'Học sinh & Điểm danh' : 'Students & Attendance',
        shortLabel: 'Học sinh',
        icon: <GraduationCap className="w-3.5 h-3.5 shrink-0" />,
        count: totalStudentsCount,
      },
      ...(showTeachersNav
        ? [
            {
              id: 'teachers' as CmsTab,
              label: lang === 'vi' ? 'Giáo viên (Bộ môn & Trả bài)' : 'Teachers (2 Groups)',
              shortLabel: 'Giáo viên',
              icon: <Users className="w-3.5 h-3.5 shrink-0" />,
              count: totalTeachersCount,
            },
          ]
        : []),
    ];

    const academicChildren: HubChildTab[] = [
      {
        id: 'scores',
        label: lang === 'vi' ? 'Học bạ Online & Điểm AI' : 'Report Card & AI Scan',
        shortLabel: 'Học bạ & Điểm',
        icon: <FileBarChart2 className="w-3.5 h-3.5 shrink-0" />,
      },
      {
        id: 'exams',
        label: lang === 'vi' ? 'Thư viện Đề chuẩn' : 'National Exam Bank',
        shortLabel: 'Đề chuẩn',
        icon: <BookOpen className="w-3.5 h-3.5 shrink-0" />,
      },
    ];

    const adminSystemChildren: HubChildTab[] = [
      ...(showSocialCmsNav
        ? [
            {
              id: 'social' as CmsTab,
              label: lang === 'vi' ? 'Bài viết, Banner & Truyền thông' : 'Articles & Social',
              shortLabel: 'Truyền thông',
              icon: <Tv className="w-3.5 h-3.5 shrink-0" />,
            },
          ]
        : []),
      ...(showSystemCmsNav
        ? [
            {
              id: 'system' as CmsTab,
              label: lang === 'vi' ? 'Cấu hình CMS & Toàn vẹn' : 'Site CMS & Integrity',
              shortLabel: 'Cấu hình CMS',
              icon: <Settings className="w-3.5 h-3.5 shrink-0" />,
            },
          ]
        : []),
      {
        id: 'support',
        label: lang === 'vi' ? 'Hỗ trợ 24/7 & Hạ tầng' : '24/7 Support',
        shortLabel: 'Hỗ trợ 24/7',
        icon: <MessageSquare className="w-3.5 h-3.5 shrink-0" />,
        count: openTicketsCount > 0 ? openTicketsCount : undefined,
      },
    ];

    const raw: { id: string; title: string; hubs: NavHub[] }[] = [
      {
        id: 'ops-schedule',
        title: lang === 'vi' ? '1. Điều hành & Lịch học' : '1. Operations & Schedule',
        hubs: [
          ...(activeRole === 'TEACHER'
            ? [
                {
                  id: 'hub-my-teacher',
                  defaultTab: 'teacher-portal' as CmsTab,
                  label: lang === 'vi' ? 'Lịch & Hồ sơ của tôi' : 'My Schedule & Profile',
                  shortLabel: 'Của tôi',
                  icon: <UserCheck className="w-4 h-4 shrink-0" />,
                  children: [
                    {
                      id: 'teacher-portal' as CmsTab,
                      label: lang === 'vi' ? 'Lịch & Hồ sơ của tôi' : 'My Schedule & Profile',
                      shortLabel: 'Của tôi',
                      icon: <UserCheck className="w-3.5 h-3.5 shrink-0" />,
                    },
                  ],
                },
              ]
            : []),
          {
            id: 'hub-ops',
            defaultTab: 'overview',
            label: lang === 'vi' ? 'Tổng quan & Điều hành' : 'Overview & Ops',
            shortLabel: 'Tổng quan',
            icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
            badgeCount: newLeadsAndMakeupsCount > 0 ? newLeadsAndMakeupsCount : undefined,
            children: opsChildren,
          },
          {
            id: 'hub-timetable',
            defaultTab: 'timetable',
            label: lang === 'vi' ? 'Thời khóa biểu (Chính & Phụ)' : 'Dual Timetables',
            shortLabel: 'TKB Chính/Phụ',
            icon: <Calendar className="w-4 h-4 shrink-0" />,
            badgeCount: pendingLeavesCount > 0 ? pendingLeavesCount : undefined,
            children: [
              {
                id: 'timetable',
                label: lang === 'vi' ? 'Thời khóa biểu (Chính & Phụ)' : 'Timetable & Rooms',
                shortLabel: 'TKB',
                icon: <Calendar className="w-3.5 h-3.5 shrink-0" />,
              },
            ],
          },
        ],
      },
      {
        id: 'people-academics',
        title: lang === 'vi' ? '2. Hồ sơ & Đào tạo' : '2. Directory & Academics',
        hubs: [
          {
            id: 'hub-directory',
            defaultTab: 'students',
            label: showTeachersNav
              ? lang === 'vi'
                ? 'Học sinh & Giáo viên'
                : 'Students & Teachers'
              : lang === 'vi'
                ? 'Học sinh & Điểm danh'
                : 'Students',
            shortLabel: showTeachersNav ? 'HS & GV' : 'Học sinh',
            icon: <GraduationCap className="w-4 h-4 shrink-0" />,
            children: directoryChildren,
          },
          {
            id: 'hub-academics',
            defaultTab: 'scores',
            label: lang === 'vi' ? 'Học bạ, Điểm AI & Đề chuẩn' : 'Scores & Exam Bank',
            shortLabel: 'Học tập',
            icon: <FileBarChart2 className="w-4 h-4 shrink-0" />,
            children: academicChildren,
          },
        ],
      },
      {
        id: 'finance-admin',
        title: lang === 'vi' ? '3. Tài chính & Quản trị' : '3. Finance & Admin',
        hubs: [
          ...(showTuitionNav
            ? [
                {
                  id: 'hub-tuition',
                  defaultTab: 'tuition' as CmsTab,
                  label: lang === 'vi' ? 'Học phí & Công nợ' : 'Tuition & Billing',
                  shortLabel: 'Học phí',
                  icon: <Wallet className="w-4 h-4 shrink-0" />,
                  children: [
                    {
                      id: 'tuition' as CmsTab,
                      label: lang === 'vi' ? 'Học phí & Công nợ' : 'Tuition & Billing',
                      shortLabel: 'Học phí',
                      icon: <Wallet className="w-3.5 h-3.5 shrink-0" />,
                    },
                  ],
                },
              ]
            : []),
          {
            id: 'hub-admin',
            defaultTab: showSocialCmsNav ? 'social' : showSystemCmsNav ? 'system' : 'support',
            label:
              showSocialCmsNav || showSystemCmsNav
                ? lang === 'vi'
                  ? 'Truyền thông & Hệ thống'
                  : 'Media & System'
                : lang === 'vi'
                  ? 'Hỗ trợ 24/7'
                  : 'Support 24/7',
            shortLabel: showSocialCmsNav || showSystemCmsNav ? 'Hệ thống' : 'Hỗ trợ',
            icon: <Settings className="w-4 h-4 shrink-0" />,
            badgeCount: openTicketsCount > 0 ? openTicketsCount : undefined,
            children: adminSystemChildren,
          },
        ],
      },
    ];
    return raw.filter((g) => g.hubs.length > 0);
  }, [
    lang,
    activeRole,
    showTeacherPortalNav,
    showTeachersNav,
    showTuitionNav,
    showSocialCmsNav,
    showSystemCmsNav,
    totalStudentsCount,
    totalTeachersCount,
    pendingLeavesCount,
    openTicketsCount,
    newLeadsAndMakeupsCount,
  ]);

  const allNavHubs = useMemo(() => navGroups.flatMap((g) => g.hubs), [navGroups]);
  const activeHub =
    allNavHubs.find((h) => h.children.some((c) => c.id === activeTab)) || allNavHubs[0];
  const activeChildMeta = activeHub?.children.find((c) => c.id === activeTab);
  const activeNavLabel = activeChildMeta?.label || activeHub?.label || 'Tổng quan';

  function handleQuickEntryClick(action: QuickEntryAction) {
    setQuickEntryOpen(false);
    setMobileMenuOpen(false);
    onTriggerQuickEntry(action);
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar — Sticky full-viewport height so ALL menu items stay visible without clipping */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-white border-r border-slate-200 flex-col sticky top-0 h-[100dvh]">
        <div className="h-14 px-4 border-b border-slate-200 flex items-center gap-2.5 shrink-0">
          <BrandLogo size="sm" />
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-blue-950 truncate">Nhân Trí CMS</p>
            <p className="text-[11px] font-mono-num text-slate-500 truncate">{siteConfig.domain}</p>
          </div>
        </div>

        <nav
          aria-label="Menu quản trị Nhân Trí CMS"
          className="flex-1 min-h-0 overflow-y-auto scroll-touch px-2.5 py-2.5 space-y-3"
        >
          {navGroups.map((group) => (
            <div key={group.id} className="space-y-1">
              <p className="px-2.5 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {group.title}
              </p>
              {group.hubs.map((hub) => {
                const isHubActive = hub.children.some((c) => c.id === activeTab);
                const hasSubTabs = hub.children.length > 1;
                return (
                  <div key={hub.id} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isHubActive) onSelectTab(hub.defaultTab);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                        isHubActive
                          ? 'bg-blue-900 text-white shadow-xs'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {hub.icon}
                        <span className="truncate">{hub.label}</span>
                      </span>
                      {typeof hub.badgeCount === 'number' && hub.badgeCount > 0 && (
                        <span
                          className={`text-[11px] font-bold tabular-nums shrink-0 ${
                            isHubActive ? 'text-amber-300' : 'text-red-700'
                          }`}
                        >
                          {hub.badgeCount}
                        </span>
                      )}
                    </button>
                    {isHubActive && hasSubTabs && (
                      <div className="pl-3.5 pr-1 py-0.5 space-y-0.5">
                        {hub.children.map((child) => {
                          const isChildActive = activeTab === child.id;
                          return (
                            <button
                              key={child.id}
                              type="button"
                              onClick={() => onSelectTab(child.id)}
                              className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                                isChildActive
                                  ? 'bg-blue-50 text-blue-950 font-bold'
                                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                              }`}
                            >
                              <span className="flex items-center gap-1.5 min-w-0">
                                {child.icon}
                                <span className="truncate">{child.shortLabel}</span>
                              </span>
                              {typeof child.count === 'number' && (
                                <span className="text-[11px] tabular-nums text-slate-500 font-semibold shrink-0">
                                  {child.count}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {isHubActive && hub.id === 'hub-timetable' && canQuickEntry && (
                      <div className="pl-3.5 pr-1 py-0.5 space-y-0.5">
                        <button
                          type="button"
                          onClick={() => onSelectTimetableSubTab('SCHEDULE')}
                          className="w-full flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold text-blue-900 hover:bg-blue-50 cursor-pointer"
                        >
                          <Calendar className="w-3 h-3 shrink-0" />
                          <span className="truncate">TKB Chính · GV Bộ môn</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectTimetableSubTab('REVIEW_GRID')}
                          className="w-full flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer"
                        >
                          <Layers className="w-3 h-3 shrink-0" />
                          <span className="truncate">TKB Phụ · Trả kiểm bài</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2 shrink-0 bg-slate-50/70">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <p className="font-bold text-slate-950 truncate leading-tight">{currentUser.name}</p>
              <p className="text-[11px] text-blue-900 font-semibold truncate">
                {roleLabel(currentUser.role, lang)}
              </p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Đăng xuất"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-md cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Thoát</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {isAdminOrSuper(currentUser.role) && (
              <button
                type="button"
                onClick={() => onSwitchToFrontend(true)}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Pencil className="w-3 h-3" />
                <span>Sửa 1-Click</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSwitchToFrontend(false)}
              className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer whitespace-nowrap ${
                isAdminOrSuper(currentUser.role) ? '' : 'col-span-2'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span>Trang chủ</span>
            </button>
          </div>
          <PWAInstallButton variant="sidebar" />
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-[min(20rem,88vw)] bg-white h-[100dvh] flex flex-col justify-between p-4 pb-safe z-10 shadow-2xl">
            <div className="flex flex-col min-h-0 flex-1">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <BrandLogo size="sm" />
                  <div className="min-w-0">
                    <span className="font-extrabold text-sm text-blue-950 block truncate">
                      Nhân Trí · Quản trị
                    </span>
                    <span className="text-[11px] font-semibold text-blue-900 block truncate">
                      {roleLabel(currentUser.role, lang)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Đóng menu"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="mt-3 space-y-4 overflow-y-auto scroll-touch flex-1 pr-1">
                {navGroups.map((group) => (
                  <div key={group.id} className="space-y-1">
                    <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {group.title}
                    </p>
                    {group.hubs.map((hub) => {
                      const isHubActive = hub.children.some((c) => c.id === activeTab);
                      return (
                        <div key={hub.id} className="space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectTab(hub.defaultTab);
                              setMobileMenuOpen(false);
                            }}
                            className={`w-full min-h-[42px] flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-[13px] font-semibold cursor-pointer transition-colors ${
                              isHubActive
                                ? 'bg-blue-900 text-white'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              {hub.icon}
                              <span className="truncate">{hub.label}</span>
                            </span>
                            {typeof hub.badgeCount === 'number' && hub.badgeCount > 0 && (
                              <span
                                className={`text-[11px] font-bold tabular-nums ${
                                  isHubActive ? 'text-amber-300' : 'text-red-700'
                                }`}
                              >
                                {hub.badgeCount}
                              </span>
                            )}
                          </button>
                          {hub.children.length > 1 && (
                            <div className="pl-4 space-y-0.5">
                              {hub.children.map((child) => (
                                <button
                                  key={child.id}
                                  type="button"
                                  onClick={() => {
                                    onSelectTab(child.id);
                                    setMobileMenuOpen(false);
                                  }}
                                  className={`w-full min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                                    activeTab === child.id
                                      ? 'bg-blue-50 text-blue-950 font-bold'
                                      : 'text-slate-600 hover:bg-slate-100 font-medium'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 truncate">
                                    {child.icon}
                                    <span className="truncate">{child.label}</span>
                                  </span>
                                  {typeof child.count === 'number' && (
                                    <span className="text-[11px] tabular-nums text-slate-500 font-semibold">
                                      {child.count}
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </nav>
            </div>
            <div className="space-y-2 pt-3 border-t border-slate-200 shrink-0">
              <div className="px-1 text-xs">
                <p className="font-bold text-slate-950 truncate">{currentUser.name}</p>
                <p className="text-[11px] font-mono-num text-slate-500 truncate">
                  {currentUser.email}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {isAdminOrSuper(currentUser.role) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onSwitchToFrontend(true);
                    }}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1 px-2 text-xs font-semibold text-blue-950 bg-blue-50 rounded-lg cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Sửa 1-Click</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSwitchToFrontend(false);
                  }}
                  className={`min-h-[44px] inline-flex items-center justify-center gap-1 px-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer ${
                    isAdminOrSuper(currentUser.role) ? '' : 'col-span-2'
                  }`}
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Trang chủ</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenNotifPrefs();
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2 text-xs font-semibold text-amber-900 bg-amber-50 rounded-lg cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 text-amber-700" />
                  <span>Nhắc lịch 10p</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleLang}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                >
                  <span>Ngôn ngữ: {lang === 'vi' ? 'VI' : 'EN'}</span>
                </button>
              </div>
              <PWAInstallButton variant="sidebar" />
              <button
                type="button"
                onClick={onLogout}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 rounded-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main CMS Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 sm:h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-5 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-slate-400 hidden md:inline font-mono-num">
                {siteConfig.domain}
              </span>
              <span className="text-slate-300 hidden md:inline">/</span>
              <span className="font-bold sm:font-semibold text-slate-950 truncate">
                {activeNavLabel}
              </span>
              <SyncStatusSubtlePill
                syncing={isBackgroundSyncing}
                offline={isOffline}
                onManualSync={onManualSync}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              title="Tìm nhanh học sinh, giáo viên, phân hệ (Ctrl+K)"
              className="inline-flex items-center justify-center gap-2 min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden md:inline">Tìm nhanh...</span>
              <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-mono-num font-semibold text-slate-500 bg-white border border-slate-200 rounded">
                ⌘K
              </kbd>
            </button>
            {canQuickEntry && (
              <div ref={quickEntryRef} className="relative">
                <button
                  type="button"
                  onClick={() => setQuickEntryOpen((o) => !o)}
                  aria-expanded={quickEntryOpen}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Nhập liệu nhanh</span>
                  <ChevronDown className="w-3.5 h-3.5 hidden sm:inline" />
                </button>
                {quickEntryOpen && (
                  <div className="absolute right-0 mt-1.5 w-72 bg-white border border-slate-200 rounded-xl shadow-xl p-2 z-50 space-y-1">
                    <p className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Tạo mới nhanh (1 chạm)
                    </p>
                    <button
                      type="button"
                      onClick={() => handleQuickEntryClick('NEW_STUDENT')}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-950 cursor-pointer text-left"
                    >
                      <GraduationCap className="w-4 h-4 text-blue-900 shrink-0" />
                      <span>+ Thêm Học sinh mới (Tự sinh mã NT26)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickEntryClick('NEW_TEACHER')}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-950 cursor-pointer text-left"
                    >
                      <Users className="w-4 h-4 text-blue-900 shrink-0" />
                      <span>+ Thêm Giáo viên (Bộ môn / Trả bài)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickEntryClick('NEW_MAIN_SLOT')}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-950 cursor-pointer text-left"
                    >
                      <Calendar className="w-4 h-4 text-blue-900 shrink-0" />
                      <span>+ Xếp ca TKB Chính (GV Bộ môn)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickEntryClick('SPLIT_REVIEW_GROUPS')}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-teal-900 hover:bg-teal-50 cursor-pointer text-left"
                    >
                      <Layers className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>+ Chia 3 nhóm TKB Phụ (6–7 HS/nhóm)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickEntryClick('AUTO_SCHEDULE')}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-emerald-900 hover:bg-emerald-50 cursor-pointer text-left"
                    >
                      <Wand2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>Xếp TKB Tự động (6 lớp chống trùng)</span>
                    </button>
                    <div className="border-t border-slate-100 my-1 pt-1">
                      <p className="px-2.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Nhập hàng loạt (Excel · Ảnh · PDF · AI)
                      </p>
                      <div className="grid grid-cols-3 gap-1 px-1">
                        <button
                          type="button"
                          onClick={() => handleQuickEntryClick('IMPORT_STUDENTS')}
                          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-50 hover:bg-blue-50 text-slate-800 hover:text-blue-950 border border-slate-200 cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>Học sinh</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickEntryClick('IMPORT_TEACHERS')}
                          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-50 hover:bg-blue-50 text-slate-800 hover:text-blue-950 border border-slate-200 cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>Giáo viên</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickEntryClick('IMPORT_TIMETABLE')}
                          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-50 hover:bg-blue-50 text-slate-800 hover:text-blue-950 border border-slate-200 cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>Lịch TKB</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            {isTimetableManager(activeRole) && (
              <div className="hidden sm:block">
                <CmsCompactLevelVisButton
                  visibility={activeLevelVisibility}
                  canEdit={isTimetableManager(activeRole)}
                  busy={levelVisBusy}
                  onChange={onUpdateLevelVisibility}
                  onOpenDetail={onOpenLevelVisDetail}
                />
              </div>
            )}
            <a
              href={
                typeof window !== 'undefined'
                  ? `${window.location.origin}/?view=frontend`
                  : '/?view=frontend'
              }
              target="_blank"
              rel="noopener noreferrer"
              title="Mở trang chủ trung tâm trong tab mới"
              className="hidden md:inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-blue-950 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5 text-blue-900 shrink-0" />
              <span>Xem trang chủ</span>
            </a>
            <button
              type="button"
              onClick={onToggleLang}
              className="hidden md:inline-flex items-center justify-center min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === 'vi' ? 'EN' : 'VI'}
            </button>
            <button
              type="button"
              onClick={onOpenNotifPrefs}
              title="Cài đặt nhắc lịch học trước 10 phút"
              className="hidden md:inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <BellRing className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span className="hidden xl:inline">Nhắc trước 10p</span>
            </button>
            <button
              type="button"
              onClick={onOpenNotifDrawer}
              title="Thông báo hệ thống"
              className="relative inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[38px] min-w-[40px] sm:min-w-0 px-2 sm:px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bell className="w-4 h-4 text-blue-900 shrink-0" />
              <span className="hidden sm:inline">Thông báo</span>
              {unreadCount > 0 && (
                <span className="font-mono-num text-[11px] text-red-700 font-bold">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Tablet Single-Row Scrollable Hub Ribbon (Hidden on smartphones where Bottom Nav + Drawer handle navigation cleanly) */}
        <nav
          aria-label="Menu nhóm phân hệ quản trị"
          className="hidden md:block lg:hidden bg-white border-b border-slate-200 px-4 py-2"
        >
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap">
            {allNavHubs.map((hub) => {
              const isActive = hub.children.some((c) => c.id === activeTab);
              return (
                <button
                  key={hub.id}
                  type="button"
                  onClick={() => {
                    if (!isActive) onSelectTab(hub.defaultTab);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-blue-900 text-white'
                      : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {hub.icon}
                  <span>{hub.shortLabel}</span>
                  {typeof hub.badgeCount === 'number' && hub.badgeCount > 0 && (
                    <span
                      className={`text-[10px] font-bold tabular-nums ${
                        isActive ? 'text-amber-300' : 'text-red-700'
                      }`}
                    >
                      {hub.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <main className="flex-1 p-3.5 sm:p-5 lg:p-8 pb-24 lg:pb-8 max-w-[1360px] w-full mx-auto min-w-0">
          {/* In-Page Grouped Hub Sub-Navigation Bar (Single-row scroll on mobile, clean wrap on desktop) */}
          {activeHub && activeHub.children.length > 1 && (
            <div className="mb-4 bg-white border border-slate-200 rounded-xl p-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap min-w-0">
                {activeHub.children.map((child) => {
                  const isActiveChild = activeTab === child.id;
                  const isPendingAlertTab = child.id === 'leads' || child.id === 'support';
                  return (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => onSelectTab(child.id)}
                      className={`inline-flex items-center gap-1.5 min-h-[42px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isActiveChild
                          ? 'bg-blue-900 text-white shadow-xs'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                      }`}
                    >
                      {child.icon}
                      <span>{child.label}</span>
                      {typeof child.count === 'number' && child.count > 0 && isPendingAlertTab ? (
                        <span
                          className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] tabular-nums font-extrabold ${
                            isActiveChild
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-red-600 text-white'
                          }`}
                        >
                          {child.count > 99 ? '99+' : child.count}
                        </span>
                      ) : typeof child.count === 'number' ? (
                        <span
                          className={`text-[11px] tabular-nums font-bold ${
                            isActiveChild ? 'text-blue-200' : 'text-slate-500'
                          }`}
                        >
                          · {child.count}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] text-slate-400 px-2 hidden md:inline whitespace-nowrap shrink-0">
                Nhóm: <strong className="text-slate-600">{activeHub.label}</strong>
              </span>
            </div>
          )}
          {children}
        </main>

        {/* Mobile Fixed Bottom Navigation Bar (Role-Tailored Thumb-Zone · 44px+ hitboxes) */}
        <nav
          aria-label="Điều hướng nhanh quản trị trên điện thoại"
          className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
        >
          <div className="grid grid-cols-5 h-[60px]">
            {(isManagementRole
              ? [
                  {
                    id: 'overview' as CmsTab,
                    label: 'Tổng quan',
                    icon: <LayoutDashboard className="w-[18px] h-[18px]" />,
                    badge: 0,
                  },
                  {
                    id: 'leads' as CmsTab,
                    label: 'Leads',
                    icon: <UserCheck className="w-[18px] h-[18px]" />,
                    badge: newLeadsCount,
                  },
                  {
                    id: 'students' as CmsTab,
                    label: 'Học sinh',
                    icon: <GraduationCap className="w-[18px] h-[18px]" />,
                    badge: 0,
                  },
                  {
                    id: 'tuition' as CmsTab,
                    label: 'Học phí',
                    icon: <Wallet className="w-[18px] h-[18px]" />,
                    badge: 0,
                  },
                ]
              : [
                  {
                    id: (activeRole === 'TEACHER' ? 'teacher-portal' : 'overview') as CmsTab,
                    label: activeRole === 'TEACHER' ? 'Của tôi' : 'Tổng quan',
                    icon:
                      activeRole === 'TEACHER' ? (
                        <UserCheck className="w-[18px] h-[18px]" />
                      ) : (
                        <LayoutDashboard className="w-[18px] h-[18px]" />
                      ),
                    badge: 0,
                  },
                  {
                    id: 'timetable' as CmsTab,
                    label: 'TKB',
                    icon: <Calendar className="w-[18px] h-[18px]" />,
                    badge: 0,
                  },
                  {
                    id: 'students' as CmsTab,
                    label: 'Học sinh',
                    icon: <GraduationCap className="w-[18px] h-[18px]" />,
                    badge: 0,
                  },
                  {
                    id: 'scores' as CmsTab,
                    label: 'Điểm số',
                    icon: <FileBarChart2 className="w-[18px] h-[18px]" />,
                    badge: 0,
                  },
                ]
            ).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                    isActive ? 'text-blue-900' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 inset-x-4 h-0.5 bg-blue-900 rounded-b-full"
                    />
                  )}
                  <span
                    className={`relative p-1 rounded-lg transition-colors ${
                      isActive ? 'bg-blue-50 text-blue-900' : ''
                    }`}
                  >
                    {tab.icon}
                    {tab.badge > 0 && (
                      <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold tabular-nums inline-flex items-center justify-center shadow-xs">
                        {tab.badge > 99 ? '99+' : tab.badge}
                      </span>
                    )}
                  </span>
                  <span className="truncate max-w-full px-1">{tab.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <span className="p-1 rounded-lg">
                <Menu className="w-[18px] h-[18px]" />
              </span>
              <span>Menu</span>
            </button>
          </div>
        </nav>
      </div>

      <CmsCommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        workspace={workspace}
        navItems={navGroups.flatMap((g) =>
          g.hubs.flatMap((h) =>
            h.children.map((c) => ({
              id: c.id,
              label: c.label,
              groupTitle: g.title,
            })),
          ),
        )}
        canQuickEntry={canQuickEntry}
        onSelectTab={onSelectTab}
        onTriggerQuickEntry={onTriggerQuickEntry}
      />
    </div>
  );
};
