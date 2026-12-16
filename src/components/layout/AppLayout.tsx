import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { TopNav } from "./TopNav";
import { MobileNav } from "./MobileNav";

export function AppLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-dvh flex crm-ambient-canvas text-[var(--text-primary)]">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-dvh">
        <TopNav onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-8 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>

        <footer className="px-4 sm:px-6 lg:px-8 py-4 pb-20 lg:pb-4 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)] flex flex-col sm:flex-row items-center justify-between gap-2 no-print">
          <span>© {new Date().getFullYear()} TURZON SOLAR. All internal operations secured.</span>
          <span className="font-medium">
            Designed &amp; Developed by{" "}
            <strong className="text-[var(--text-primary)]">SYQORVA TECHNOLOGIES</strong>
          </span>
        </footer>
      </div>

      <MobileNav onOpenDrawer={() => setMobileMenuOpen(true)} />
    </div>
  );
}
