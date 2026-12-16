import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { LogOut, Menu, Monitor, Moon, Palette, Sun } from "lucide-react";
import { CRM_NAVIGATION } from "@/config/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { ACCENT_THEMES, useTheme } from "@/contexts/ThemeContext";
import { ROLE_META } from "@/lib/permissions";
import { NotificationBell } from "./NotificationBell";
import { GlobalSearch } from "./GlobalSearch";

interface TopNavProps {
  onOpenMobileMenu: () => void;
}

export function TopNav({ onOpenMobileMenu }: TopNavProps) {
  const { profile, signOut } = useAuth();
  const { preference, resolvedTheme, accentTheme, setThemePreference, setAccentTheme } = useTheme();
  const location = useLocation();
  const [paletteOpen, setPaletteOpen] = useState(false);

  const currentNav =
    location.pathname === "/profile"
      ? { label: "My Profile" }
      : CRM_NAVIGATION.find((n) => n.path === location.pathname) ??
        CRM_NAVIGATION.find((n) => n.path !== "/" && location.pathname.startsWith(n.path));

  const cycleTheme = () => {
    if (preference === "system") setThemePreference("light");
    else if (preference === "light") setThemePreference("dark");
    else setThemePreference("system");
  };

  const initials =
    profile?.full_name
      .split(" ")
      .map((s) => s[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() ?? "TZ";

  return (
    <header className="sticky top-0 z-20 h-16 crm-surface border-x-0 border-t-0 px-4 sm:px-6 flex items-center justify-between gap-3 no-print">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)]"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
            {currentNav?.label ?? "TURZON SOLAR CRM"}
          </h1>
          <p className="hidden sm:block text-xs text-[var(--text-muted)] truncate">
            TURZON SOLAR · Business Operations
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <GlobalSearch />
        <NotificationBell />

        {/* Accent Color Swatch Switcher */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setPaletteOpen((o) => !o)}
            className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            title="Switch workspace color theme"
            aria-label="Switch workspace color theme"
          >
            <Palette className="w-4 h-4 text-[var(--accent-primary)]" />
          </button>

          {paletteOpen && (
            <>
              <div
                className="fixed inset-0 z-30 bg-slate-950/25 sm:bg-transparent"
                onClick={() => setPaletteOpen(false)}
              />
              <div className="fixed left-3 right-3 top-[70px] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-64 max-h-[75vh] overflow-y-auto crm-surface rounded-2xl shadow-2xl p-2.5 z-40 space-y-1">
                <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Theme Colors ({ACCENT_THEMES.length})
                </div>
                {ACCENT_THEMES.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => {
                      setAccentTheme(t.key);
                      setPaletteOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      accentTheme === t.key
                        ? "bg-[var(--bg-surface-subtle)] text-[var(--accent-primary)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="flex items-center shrink-0">
                        <span
                          className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600"
                          style={{ backgroundColor: t.sidebar }}
                        />
                        <span
                          className="w-4 h-4 rounded-full -ml-1.5 border-2 border-white dark:border-slate-900"
                          style={{ backgroundColor: t.swatch }}
                        />
                      </span>
                      <span className="truncate">{t.name}</span>
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] shrink-0">
                      {t.tag}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Light / Dark / System Toggle */}
        <button
          type="button"
          onClick={cycleTheme}
          className="inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          title={`Theme: ${preference} (currently ${resolvedTheme}). Click to switch.`}
          aria-label="Switch light or dark mode"
        >
          {preference === "system" ? (
            <Monitor className="w-4 h-4 text-[var(--accent-primary)]" />
          ) : resolvedTheme === "dark" ? (
            <Moon className="w-4 h-4 text-amber-400" />
          ) : (
            <Sun className="w-4 h-4 text-amber-500" />
          )}
          <span className="hidden md:inline capitalize">{preference}</span>
        </button>

        {/* Clickable Profile Avatar & Info */}
        {profile && (
          <Link
            to="/profile"
            className="flex items-center gap-2.5 pl-1.5 sm:pl-2 sm:border-l border-[var(--border-subtle)] hover:opacity-90 transition-opacity"
            title="Open My Profile, Photo & Designation"
          >
            <div className="w-8 h-8 rounded-full bg-[var(--accent-primary)] text-white flex items-center justify-center text-xs font-bold border border-white/25 overflow-hidden shrink-0">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <div className="text-xs font-semibold text-[var(--text-primary)] max-w-[140px] truncate">
                {profile.full_name}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {ROLE_META[profile.role].shortLabel} · Profile
              </div>
            </div>
          </Link>
        )}

        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
          title="Sign out"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
}
