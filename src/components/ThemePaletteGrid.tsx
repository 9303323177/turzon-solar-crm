import { Check } from "lucide-react";
import { ACCENT_THEMES, useTheme } from "@/contexts/ThemeContext";

export function ThemePaletteGrid() {
  const { accentTheme, setAccentTheme } = useTheme();

  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
      {ACCENT_THEMES.map((t) => {
        const active = accentTheme === t.key;
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => setAccentTheme(t.key)}
            className={`relative rounded-xl p-3 border text-left transition-all ${
              active
                ? "border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/20 bg-[var(--bg-surface-subtle)]"
                : "border-[var(--border-subtle)] hover:border-[var(--border-strong)]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center">
                <span
                  className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-600"
                  style={{ backgroundColor: t.sidebar }}
                />
                <span
                  className="w-5 h-5 rounded-full -ml-2.5 border-2 border-white dark:border-slate-900"
                  style={{ backgroundColor: t.swatch }}
                />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
                {t.tag}
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between gap-1">
              <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {t.name}
              </span>
              {active && <Check className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />}
            </div>
          </button>
        );
      })}
    </div>
  );
}
