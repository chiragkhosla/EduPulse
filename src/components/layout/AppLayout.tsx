import React, { useState } from 'react';
import {
  BarChart3,
  BellRing,
  BrainCircuit,
  ChevronRight,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { AppRoute, NavigateOptions } from '../../types';

interface AppLayoutProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute, options?: NavigateOptions) => void;
  children: React.ReactNode;
}

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'predictions', label: 'Predictions', icon: BrainCircuit },
  { id: 'alerts', label: 'Alerts & Notes', icon: BellRing },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

function getInitials(name?: string): string {
  if (!name) return 'EP';
  const parts = name
    .replace(/^(Prof\.|Dr\.)\s+/i, '')
    .trim()
    .split(/\s+/);
  return (
    parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'EP'
  );
}

export function AppLayout({ activeRoute, onNavigate, children }: AppLayoutProps) {
  const { session, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const user = session?.user;
  const activeNavLabel =
    PRIMARY_NAV_ITEMS.find((item) => item.id === activeRoute)?.label || 'Dashboard';

  const handleSelectNav = (item: NavItem) => {
    setMobileOpen(false);
    onNavigate(item.id);
  };

  const focusRingClass =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';

  const renderNavButton = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = activeRoute === item.id;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelectNav(item)}
        aria-current={isActive ? 'page' : undefined}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${focusRingClass} ${
          isActive
            ? 'bg-blue-50 text-blue-900 border border-blue-200 font-semibold shadow-2xs'
            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 transition-colors duration-150 ${
              isActive ? 'text-blue-700' : 'text-slate-400'
            }`}
            aria-hidden="true"
          />
          <span className="truncate">{item.label}</span>
        </span>
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onNavigate('dashboard');
          }}
          className={`flex items-center gap-3 text-left rounded-lg px-1 py-1 cursor-pointer ${focusRingClass}`}
        >
          <div className="w-9 h-9 rounded-lg bg-blue-900 flex items-center justify-center shrink-0 shadow-2xs">
            <GraduationCap className="w-4 h-4 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="text-base font-bold tracking-tight text-slate-900 font-display block leading-tight whitespace-nowrap">
              EduPulse
            </span>
            <span className="text-[11px] font-medium text-slate-500 block leading-tight whitespace-nowrap">
              Academic Risk Suite
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className={`lg:hidden p-2 text-slate-500 hover:text-slate-900 rounded-lg ${focusRingClass}`}
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-4 py-6 space-y-6 overflow-y-auto" aria-label="Main navigation">
        <div className="space-y-1.5">
          <p className="px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Workspace
          </p>
          <div className="space-y-1">{PRIMARY_NAV_ITEMS.map(renderNavButton)}</div>
        </div>
      </nav>

      {/* User Profile Block with Sign Out */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/80 shrink-0 space-y-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-blue-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
            {getInitials(user?.name)}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">{user?.name}</p>
            <p className="text-xs font-medium text-blue-700 capitalize truncate">
              {user?.role}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors duration-150 cursor-pointer whitespace-nowrap ${focusRingClass}`}
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Fixed Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-40">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 lg:pl-64 flex flex-col">
        <header className="h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className={`lg:hidden p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer ${focusRingClass}`}
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap shrink-0 hidden sm:inline">
                EduPulse
              </span>
              <ChevronRight
                className="w-3.5 h-3.5 text-slate-300 hidden sm:inline shrink-0"
                aria-hidden="true"
              />
              <span className="font-semibold text-slate-900 truncate">{activeNavLabel}</span>
            </nav>
          </div>

          <span className="text-xs font-medium text-slate-500 truncate max-w-[45vw] sm:max-w-xs">
            {user?.department || 'Academic Advising'}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
