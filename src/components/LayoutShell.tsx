import { ReactNode, useEffect, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Bus,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Globe,
  GraduationCap,
  HeartHandshake,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MonitorPlay,
  Moon,
  Settings,
  Shield,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  ADMIN_ROLES,
  AdminRole,
  AuthUser,
  INSTITUTION_NAME,
  ModuleKey,
} from '../types/school';

const CREST_IMG = '/src/assets/images/school_crest_emblem_1797412025520.jpg';
const ADMIN_AVATAR = '/src/assets/images/admin_portrait_1797412025508.jpg';

export interface NavModuleItem {
  key: ModuleKey;
  label: string;
  group: 'Overview' | 'Academic & Learning' | 'Campus & Finance' | 'Portal & Governance';
  icon: typeof LayoutDashboard;
}

export const NAV_MODULES: NavModuleItem[] = [
  { key: 'dashboard', label: 'Overview', group: 'Overview', icon: LayoutDashboard },
  { key: 'parent-portal', label: 'Parent Portal', group: 'Overview', icon: HeartHandshake },
  { key: 'student-portal', label: 'Student Portal', group: 'Overview', icon: GraduationCap },
  { key: 'admissions', label: 'Admissions', group: 'Academic & Learning', icon: UserCheck },
  { key: 'students', label: 'Students', group: 'Academic & Learning', icon: GraduationCap },
  { key: 'parents', label: 'Parents & Guardians', group: 'Academic & Learning', icon: Users },
  { key: 'staff', label: 'Teachers & Staff', group: 'Academic & Learning', icon: Users },
  { key: 'classes', label: 'Classes & Subjects', group: 'Academic & Learning', icon: Layers },
  { key: 'academics', label: 'Academic Divisions', group: 'Academic & Learning', icon: Building2 },
  { key: 'attendance', label: 'Attendance', group: 'Academic & Learning', icon: CalendarCheck },
  { key: 'exams', label: 'Examinations & Results', group: 'Academic & Learning', icon: ClipboardList },
  { key: 'report-cards', label: 'Report Cards', group: 'Academic & Learning', icon: Award },
  { key: 'elearning', label: 'E-learning', group: 'Academic & Learning', icon: MonitorPlay },
  { key: 'finance', label: 'Finance & Payments', group: 'Campus & Finance', icon: CreditCard },
  { key: 'library', label: 'Library', group: 'Campus & Finance', icon: BookOpen },
  { key: 'transport', label: 'Transport', group: 'Campus & Finance', icon: Bus },
  { key: 'announcements', label: 'Communication', group: 'Portal & Governance', icon: Megaphone },
  { key: 'reports', label: 'Reports & Analytics', group: 'Portal & Governance', icon: BarChart3 },
  { key: 'website', label: 'Website Management', group: 'Portal & Governance', icon: Globe },
  { key: 'roles', label: 'User Roles & Permissions', group: 'Portal & Governance', icon: Shield },
  { key: 'settings', label: 'School Settings', group: 'Portal & Governance', icon: Settings },
];

interface NotificationsPayload {
  notices: Array<{
    id: number;
    title: string;
    audience: string;
    priority: string;
    published_at: string;
  }>;
  activities: Array<{
    id: number;
    actor_name: string;
    action: string;
    summary: string;
    created_at: string;
  }>;
}

interface LayoutShellProps {
  user: AuthUser;
  activeModule: ModuleKey;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  onSelectModule: (key: ModuleKey) => void;
  onSwitchPreviewRole: (role: AdminRole) => void;
  onOpenPublicSite: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

export function LayoutShell({
  user,
  activeModule,
  themeMode,
  onToggleTheme,
  onSelectModule,
  onSwitchPreviewRole,
  onOpenPublicSite,
  onSignOut,
  children,
}: LayoutShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifRead, setNotifRead] = useState(false);
  const [notifications, setNotifications] = useState<NotificationsPayload>({
    notices: [],
    activities: [],
  });

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiRequest<NotificationsPayload>('/api/notifications')
      .then(setNotifications)
      .catch(() => {});
  }, [activeModule]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const visibleModules = NAV_MODULES.filter((m) => (user.permissions[m.key]?.length ?? 0) > 0);
  const activeItem = NAV_MODULES.find((m) => m.key === activeModule) || visibleModules[0] || NAV_MODULES[0];

  const groups: NavModuleItem['group'][] = [
    'Overview',
    'Academic & Learning',
    'Campus & Finance',
    'Portal & Governance',
  ];

  const unreadCount = notifRead ? 0 : notifications.notices.length;

  const renderSidebarNav = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-[#0B1F3A] text-white select-none">
      {/* Institution Crest & Name Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={CREST_IMG}
            alt="Royal Talented International School Logo"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-md object-cover bg-white border border-[#C59B27]/60 shrink-0"
          />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="font-display font-bold text-xs tracking-wide text-white truncate">
                ROYAL TALENTED
              </div>
              <div className="text-[11px] text-[#E5C158] truncate">International School</div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Sidebar Navigation Groups */}
      <nav aria-label="Primary Sidebar Navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((group) => {
          const items = visibleModules.filter((m) => m.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group}>
              {(!collapsed || isMobile) && (
                <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400">
                  {group}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.key === activeModule;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      title={collapsed && !isMobile ? item.label : undefined}
                      onClick={() => {
                        onSelectModule(item.key);
                        if (isMobile) setMobileOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-[#132E54] text-[#E5C158]'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[#C59B27]' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom Profile Footer */}
      <div className="p-3 border-t border-white/10 shrink-0">
        <div className="flex items-center gap-3 px-2 py-2">
          <img
            src={ADMIN_AVATAR}
            alt={user.full_name}
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-white/20 shrink-0"
          />
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">{user.full_name}</div>
              <div className="text-[11px] text-[#E5C158] truncate">{user.effectiveRole}</div>
            </div>
          )}
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 border-r border-slate-200 dark:border-slate-800 no-print ${
          collapsed ? 'w-[76px]' : 'w-[264px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarNav(false)}</div>
      </aside>

      {/* Tablet & Mobile Slide-over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#0B1F3A]/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">{renderSidebarNav(true)}</aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          {/* Left: Hamburger + School Logo & Name / Page Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <img
              src={CREST_IMG}
              alt="Royal Talented International School Crest"
              referrerPolicy="no-referrer"
              className="lg:hidden w-8 h-8 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />

            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#8F6D10] dark:text-[#E5C158] truncate">
                {INSTITUTION_NAME} · {activeItem.group}
              </div>
              <h1 className="text-base sm:text-lg font-display font-bold text-[#0B1F3A] dark:text-slate-100 truncate">
                {activeItem.label}
              </h1>
            </div>
          </div>

          {/* Right: Role Switcher, Theme Toggle, Public Website, Notifications, Admin Profile Menu */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {user.actualRole === 'Super Administrator' && (
              <div className="hidden xl:flex items-center gap-2">
                <label htmlFor="role-preview-select" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  Role View:
                </label>
                <select
                  id="role-preview-select"
                  value={user.effectiveRole}
                  onChange={(e) => onSwitchPreviewRole(e.target.value as AdminRole)}
                  className="px-2.5 py-1.5 text-xs font-medium bg-[#F4F6F9] dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-[#0B1F3A] dark:text-slate-100 focus:outline-none focus:border-[#0B1F3A]"
                >
                  {ADMIN_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              title={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              {themeMode === 'dark' ? (
                <Sun className="w-4 h-4 text-[#E5C158]" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-[#0B1F3A]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenPublicSite}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#0B1F3A] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#8F6D10] dark:text-[#E5C158]" aria-hidden="true" />
              <span>Public Website</span>
            </button>

            {/* Notifications Menu */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                aria-label="Open notifications"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#0B1F3A] dark:text-slate-100" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C59B27] text-[#0B1F3A] font-mono text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-display font-bold text-[#0B1F3A] dark:text-slate-100">
                      School Notifications
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifRead(true)}
                      className="text-xs text-[#8F6D10] dark:text-[#E5C158] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.notices.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                        No active notifications.
                      </div>
                    ) : (
                      notifications.notices.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            setNotifRead(true);
                            if ((user.permissions.announcements?.length ?? 0) > 0) {
                              onSelectModule('announcements');
                            }
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-[#0B1F3A] dark:text-slate-100">{n.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {n.audience} · {n.priority} · {n.published_at.slice(0, 10)}
                          </div>
                        </button>
                      ))
                    )}
                    {notifications.activities.slice(0, 3).map((act) => (
                      <div key={`act-${act.id}`} className="px-4 py-2.5 bg-[#F4F6F9]/50 dark:bg-slate-950/60">
                        <div className="text-[11px] font-medium text-slate-800 dark:text-slate-200">
                          {act.actor_name} · {act.action}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{act.summary}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Admin Profile Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <img
                  src={ADMIN_AVATAR}
                  alt={user.full_name}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <div className="hidden md:block text-left min-w-0 max-w-[140px]">
                  <div className="text-xs font-semibold text-[#0B1F3A] dark:text-slate-100 truncate">
                    {user.full_name}
                  </div>
                  <div className="text-[11px] text-[#8F6D10] dark:text-[#E5C158] truncate">{user.effectiveRole}</div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-[#F4F6F9]/60 dark:bg-slate-950/60">
                    <div className="text-xs font-bold text-[#0B1F3A] dark:text-slate-100 truncate">{user.full_name}</div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {user.email} · @{user.username}
                    </div>
                    <div className="text-[11px] font-medium text-[#8F6D10] dark:text-[#E5C158] mt-1">
                      Role: {user.effectiveRole}
                    </div>
                  </div>

                  {user.actualRole === 'Super Administrator' && (
                    <div className="xl:hidden px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        Preview Role Perspective
                      </label>
                      <select
                        value={user.effectiveRole}
                        onChange={(e) => {
                          onSwitchPreviewRole(e.target.value as AdminRole);
                          setProfileOpen(false);
                        }}
                        className="w-full px-2 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 text-[#0B1F3A] dark:text-slate-100"
                      >
                        {ADMIN_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="py-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        onToggleTheme();
                        setProfileOpen(false);
                      }}
                      className="w-full text-left px-4 py-2 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Switch to {themeMode === 'dark' ? 'Light' : 'Dark'} Mode
                    </button>
                    {(user.permissions.roles?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          onSelectModule('roles');
                        }}
                        className="w-full text-left px-4 py-2 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        User Roles &amp; Permissions
                      </button>
                    )}
                    {(user.permissions.settings?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          onSelectModule('settings');
                        }}
                        className="w-full text-left px-4 py-2 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        School Settings
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenPublicSite();
                      }}
                      className="w-full text-left px-4 py-2 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Open Public School Website
                    </button>
                  </div>

                  <div className="border-t border-slate-100 dark:border-slate-800 py-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onSignOut();
                      }}
                      className="w-full text-left px-4 py-2 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
