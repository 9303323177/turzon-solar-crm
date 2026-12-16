import { NavLink } from "react-router-dom";
import { CalendarClock, LayoutDashboard, Menu, PhoneCall, Users } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

export function MobileNav({ onOpenDrawer }: { onOpenDrawer: () => void }) {
  const { can } = useAuth();

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 crm-surface border-x-0 border-b-0 h-16 px-2 flex items-center justify-around no-print"
    >
      <NavLink
        to="/"
        end
        className={({ isActive }) =>
          `flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[11px] font-medium ${
            isActive ? "text-[var(--accent-primary)]" : "text-[var(--text-muted)]"
          }`
        }
      >
        <LayoutDashboard className="w-5 h-5" />
        <span>Dashboard</span>
      </NavLink>

      {can("leads", "view") && (
        <NavLink
          to="/leads"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[11px] font-medium ${
              isActive ? "text-[var(--accent-primary)]" : "text-[var(--text-muted)]"
            }`
          }
        >
          <Users className="w-5 h-5" />
          <span>Leads</span>
        </NavLink>
      )}

      {can("followups", "view") && (
        <NavLink
          to="/followups"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[11px] font-medium ${
              isActive ? "text-[var(--accent-primary)]" : "text-[var(--text-muted)]"
            }`
          }
        >
          <CalendarClock className="w-5 h-5" />
          <span>Follow-ups</span>
        </NavLink>
      )}

      {can("calling", "view") && (
        <NavLink
          to="/calling"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[11px] font-medium ${
              isActive ? "text-[var(--accent-primary)]" : "text-[var(--text-muted)]"
            }`
          }
        >
          <PhoneCall className="w-5 h-5" />
          <span>Calling</span>
        </NavLink>
      )}

      <button
        type="button"
        onClick={onOpenDrawer}
        className="flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[11px] font-medium text-[var(--text-muted)]"
      >
        <Menu className="w-5 h-5" />
        <span>Menu</span>
      </button>
    </nav>
  );
}
