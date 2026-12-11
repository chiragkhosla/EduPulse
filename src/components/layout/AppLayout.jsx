import { useState } from "react";
import {
  BarChart3,
  BellRing,
  BrainCircuit,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  SlidersHorizontal,
  Users,
  X
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const NAV_GROUPS = [
  {
    label: "Monitoring",
    items: [
      { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      { id: "students", label: "Students", icon: Users },
      { id: "predictions", label: "Predictions", icon: BrainCircuit },
      { id: "analytics", label: "Analytics", icon: BarChart3 }
    ]
  },
  {
    label: "Advising",
    items: [
      { id: "interventions", label: "Interventions", icon: ClipboardList },
      { id: "alerts", label: "Alerts & Notes", icon: BellRing },
      { id: "settings", label: "Risk Settings", icon: SlidersHorizontal, teacherOnly: true }
    ]
  }
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

function getInitials(name) {
  if (!name) return "EP";
  const parts = name.replace(/^(Prof\.|Dr\.)\s+/i, "").trim().split(/\s+/);
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("") || "EP";
}

function AppLayout({ activeRoute, onNavigate, children }) {
  const { session, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const user = session?.user;
  const canManage = user?.role === "teacher" || user?.role === "admin";

  const activeNavLabel =
    activeRoute === "student-profile"
      ? "Student Profile"
      : ALL_NAV_ITEMS.find((item) => item.id === activeRoute)?.label || "Dashboard";

  const handleSelectNav = (item) => {
    setMobileOpen(false);
    onNavigate(item.id);
  };

  const focusRingClass =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1";

  const renderNavButton = (item) => {
    const Icon = item.icon;
    const isActive =
      activeRoute === item.id || (activeRoute === "student-profile" && item.id === "students");

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelectNav(item)}
        aria-current={isActive ? "page" : undefined}
        className={`relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] transition-colors duration-150 whitespace-nowrap cursor-pointer ${focusRingClass} ${
          isActive
            ? "bg-slate-900/[0.06] text-slate-950 font-semibold"
            : "text-slate-600 hover:bg-slate-900/[0.035] hover:text-slate-900 font-medium"
        }`}
      >
        {isActive && (
          <span
            className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-slate-900"
            aria-hidden="true"
          />
        )}
        <Icon
          className={`w-4 h-4 shrink-0 transition-colors duration-150 ${
            isActive ? "text-slate-900" : "text-slate-400"
          }`}
          strokeWidth={isActive ? 2 : 1.75}
          aria-hidden="true"
        />
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#FAFBFD] border-r border-slate-200/90">
      {/* Brand Header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200/80 shrink-0">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onNavigate("dashboard");
          }}
          className={`flex items-center gap-2.5 text-left rounded-md py-1 cursor-pointer ${focusRingClass}`}
        >
          <span
            className="w-6 h-6 rounded-[5px] bg-slate-900 text-white flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none">
              <path
                d="M2.5 11.5L5.75 7.25L8.75 9.5L13.5 4"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="13.5" cy="4" r="1.35" fill="#60A5FA" />
            </svg>
          </span>
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="text-[15px] font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
              EduPulse
            </span>
            <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
              Risk Suite
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className={`lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md ${focusRingClass}`}
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => {
          const visible = group.items.filter((item) => !item.teacherOnly || canManage);
          if (visible.length === 0) return null;
          return (
            <div key={group.label} className="space-y-1">
              <p className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400 tracking-wide">
                {group.label}
              </p>
              <div className="space-y-0.5">{visible.map(renderNavButton)}</div>
            </div>
          );
        })}
      </nav>

      {/* Compact User Account Footer */}
      <div className="px-3 py-3 border-t border-slate-200/80 shrink-0">
        <div className="flex items-center justify-between gap-2 px-1.5 py-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-slate-200/90 text-slate-700 flex items-center justify-center text-[11px] font-semibold shrink-0">
              {getInitials(user?.name)}
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-slate-900 truncate leading-tight">
                {user?.name}
              </p>
              <p className="text-[11px] text-slate-500 capitalize truncate leading-tight mt-0.5">
                {user?.role}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className={`p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-200/60 rounded-md transition-colors duration-150 cursor-pointer shrink-0 ${focusRingClass}`}
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F7F8FA] flex">
      {/* Fixed Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 fixed inset-y-0 left-0 z-40">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-60 max-w-[82vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 lg:pl-60 flex flex-col">
        <header className="h-14 bg-white/95 backdrop-blur-xs border-b border-slate-200/90 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className={`lg:hidden p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer ${focusRingClass}`}
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] min-w-0">
              <button
                type="button"
                onClick={() => onNavigate("dashboard")}
                className="text-slate-400 hover:text-slate-700 transition-colors whitespace-nowrap shrink-0 hidden sm:inline cursor-pointer"
              >
                EduPulse
              </button>
              <ChevronRight
                className="w-3.5 h-3.5 text-slate-300 hidden sm:inline shrink-0"
                aria-hidden="true"
              />
              {activeRoute === "student-profile" && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate("students")}
                    className="text-slate-400 hover:text-slate-700 transition-colors whitespace-nowrap shrink-0 hidden sm:inline cursor-pointer"
                  >
                    Students
                  </button>
                  <ChevronRight
                    className="w-3.5 h-3.5 text-slate-300 hidden sm:inline shrink-0"
                    aria-hidden="true"
                  />
                </>
              )}
              <span className="font-medium text-slate-900 truncate">{activeNavLabel}</span>
            </nav>
          </div>

          <span className="text-xs text-slate-500 truncate max-w-[45vw] sm:max-w-xs">
            {user?.department || "Academic Advising"}
          </span>
        </header>

        <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 max-w-[1380px] w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}

export { AppLayout };
