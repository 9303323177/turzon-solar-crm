import { BarChart3, TrendingUp } from "lucide-react";
import { formatCurrencyINR } from "@/lib/validators";

export interface MonthlyPoint {
  label: string;
  count: number;
  revenue: number;
}

export interface NamedMetric {
  label: string;
  value: number;
  sublabel?: string;
}

export function BarTrendCard({
  title,
  subtitle,
  data,
  mode,
}: {
  title: string;
  subtitle: string;
  data: MonthlyPoint[];
  mode: "count" | "revenue";
}) {
  const maxVal = Math.max(
    1,
    ...data.map((d) => (mode === "revenue" ? d.revenue : d.count))
  );

  return (
    <div className="crm-surface rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-[var(--text-primary)]">{title}</h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>
        </div>
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            mode === "revenue"
              ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
              : "bg-[#0A1D37]/10 dark:bg-sky-400/15 text-[#0A1D37] dark:text-sky-300"
          }`}
        >
          {mode === "revenue" ? (
            <TrendingUp className="w-4 h-4" />
          ) : (
            <BarChart3 className="w-4 h-4" />
          )}
        </div>
      </div>

      <div className="mt-5 relative">
        <div className="absolute inset-x-0 top-4 bottom-6 flex flex-col justify-between pointer-events-none">
          {[0, 1, 2].map((line) => (
            <div key={line} className="border-b border-dashed border-[var(--border-subtle)]/80" />
          ))}
        </div>

        <div className="relative z-10 grid grid-cols-6 gap-2 sm:gap-3 items-end h-44 pt-4">
          {data.map((pt) => {
            const val = mode === "revenue" ? pt.revenue : pt.count;
            const pct = Math.max(val > 0 ? 10 : 4, Math.round((val / maxVal) * 100));
            return (
              <div key={pt.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-[10px] font-mono font-semibold text-[var(--text-secondary)] truncate max-w-full">
                  {mode === "revenue" ? (val > 0 ? formatCurrencyINR(val) : "₹0") : val}
                </span>
                <div className="w-full max-w-[34px] flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-lg transition-all ${
                      mode === "revenue"
                        ? "bg-gradient-to-t from-[#057A55] to-[#10B981]"
                        : "bg-gradient-to-t from-[#0A1D37] to-[#1E477A] dark:from-sky-500 dark:to-sky-300"
                    }`}
                    style={{ height: `${pct}%` }}
                    title={`${pt.label}: ${mode === "revenue" ? formatCurrencyINR(val) : val}`}
                  />
                </div>
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                  {pt.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function HorizontalDistributionCard({
  title,
  subtitle,
  items,
  accentColorClass = "bg-[#0A1D37] dark:bg-sky-400",
  emptyText = "No records available yet.",
}: {
  title: string;
  subtitle: string;
  items: NamedMetric[];
  accentColorClass?: string;
  emptyText?: string;
}) {
  const maxVal = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="crm-surface rounded-2xl p-5 sm:p-6 space-y-4">
      <div>
        <h3 className="font-display text-base font-bold text-[var(--text-primary)]">{title}</h3>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>
      </div>

      {items.length === 0 ? (
        <div className="crm-surface-subtle rounded-xl p-6 text-center text-xs text-[var(--text-muted)]">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const widthPct = Math.max(
              item.value > 0 ? 5 : 2,
              Math.round((item.value / maxVal) * 100)
            );
            return (
              <div key={item.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)] truncate">
                    {item.label}
                  </span>
                  <span className="font-mono font-semibold text-[var(--text-secondary)]">
                    {item.value}
                    {item.sublabel ? ` · ${item.sublabel}` : ""}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${accentColorClass}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
