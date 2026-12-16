import { NavLink, Link } from "react-router-dom";
import {
  BarChart3,
  Building2,
  CalendarCheck,
  CalendarClock,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileText,
  History,
  IndianRupee,
  LayoutDashboard,
  PhoneCall,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCog,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { CRM_NAVIGATION, type NavItem } from "@/config/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { ROLE_META } from "@/lib/permissions";

const ICONS: Record<NavItem["iconName"], typeof LayoutDashboard> = {
  LayoutDashboard,
  Users,
  PhoneCall,
  CalendarClock,
  TrendingUp,
  Building2,
  FileText,
  Wrench,
  UserCog,
  CalendarCheck,
  IndianRupee,
  CheckSquare,
  BarChart3,
  ShieldCheck,
  Settings,
  History,
};

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const GROUPS: NavItem["group"][] = [
  "Overview",
  "Sales & Calling",
  "Operations",
  "HR & Workforce",
  "Administration",
];

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { profile, can } = useAuth();

  const visibleItems = CRM_NAVIGATION.filter((item) => can(item.moduleKey, "view"));

  const renderContent = (isMobileDrawer: boolean) => (
    <aside
      className={`flex flex-col h-full bg-[var(--bg-sidebar)] text-[var(--sidebar-text)] border-r border-[var(--sidebar-border)] select-none transition-all duration-200 ${
        !isMobileDrawer && collapsed ? "w-[74px]" : "w-[264px]"
      }`}
    >
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 h-16 border-b border-[var(--sidebar-border)] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {isMobileDrawer || !collapsed ? (
            <div className="flex items-center gap-2 min-w-0">
              <div className="bg-white rounded-xl px-2.5 py-1.5 shadow-xs border border-slate-200/80 shrink-0">
                <img
                  src="/images/company-logo.png"
                  alt="TRUZON SOLAR"
                  className="h-7 w-auto object-contain"
                />
              </div>
            </div>
          ) : (
            <img
              src="/images/company-icon.png"
              alt="TRUZON SOLAR"
              className="w-9 h-9 rounded-xl bg-white p-1 object-contain shrink-0 shadow-xs"
            />
          )}
        </div>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-text)] hover:bg-[var(--bg-sidebar-hover)]"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-text)] hover:bg-[var(--bg-sidebar-hover)]"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary Sidebar">
        {GROUPS.map((group) => {
          const items = visibleItems.filter((i) => i.group === group);
          if (items.length === 0) return null;

          return (
            <div key={group}>
              {(isMobileDrawer || !collapsed) && (
                <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-[var(--sidebar-heading)]">
                  {group}
                </div>
              )}
              <ul className="space-y-1">
                {items.map((item) => {
                  const Icon = ICONS[item.iconName];
                  return (
                    <li key={item.path}>
                      <NavLink
                        to={item.path}
                        end={item.path === "/"}
                        onClick={() => {
                          if (isMobileDrawer) onCloseMobile();
                        }}
                        title={!isMobileDrawer && collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          `flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                            isActive
                              ? "bg-[var(--bg-sidebar-active)] text-[var(--sidebar-active-text)] border border-[var(--sidebar-active-border)] shadow-xs"
                              : "text-[var(--sidebar-text-muted)] hover:text-[var(--sidebar-text)] hover:bg-[var(--bg-sidebar-hover)] border border-transparent"
                          } ${!isMobileDrawer && collapsed ? "justify-center" : ""}`
                        }
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0" />
                        {(isMobileDrawer || !collapsed) && (
                          <span className="flex-1 truncate">{item.label}</span>
                        )}
                        {(isMobileDrawer || !collapsed) && item.phase > 1 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--sidebar-card-bg)] text-[var(--sidebar-badge-text)] font-semibold">
                            P{item.phase}
                          </span>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Active Role Summary Footer (Links to /profile) */}
      {profile && (isMobileDrawer || !collapsed) && (
        <div className="p-3 border-t border-[var(--sidebar-border)] shrink-0">
          <Link
            to="/profile"
            onClick={() => {
              if (isMobileDrawer) onCloseMobile();
            }}
            className="flex items-center gap-2.5 rounded-xl bg-[var(--sidebar-card-bg)] hover:bg-[var(--bg-sidebar-hover)] px-3 py-2.5 border border-[var(--sidebar-border)] transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-[var(--bg-sidebar-active)] text-[var(--sidebar-active-text)] flex items-center justify-center text-xs font-bold overflow-hidden shrink-0 border border-[var(--sidebar-active-border)]">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name}
                  className="w-full h-full object-cover"
                />
              ) : (
                profile.full_name
                  .split(" ")
                  .map((s) => s[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[var(--sidebar-text)] truncate">
                {profile.full_name}
              </div>
              <div className="text-[11px] text-[var(--sidebar-badge-text)] font-medium truncate">
                {ROLE_META[profile.role].label}
              </div>
            </div>
          </Link>
        </div>
      )}
    </aside>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <div className="hidden lg:block h-dvh sticky top-0 shrink-0 z-30">{renderContent(false)}</div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{renderContent(true)}</div>
        </div>
      )}
    </>
  );
}
