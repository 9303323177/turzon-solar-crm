import { Layers } from "lucide-react";

interface PhaseModulePlaceholderProps {
  title: string;
  phase: 2 | 3 | 4 | 5;
  description: string;
  tables: string[];
}

export function PhaseModulePlaceholder({
  title,
  phase,
  description,
  tables,
}: PhaseModulePlaceholderProps) {
  return (
    <div className="crm-surface rounded-2xl p-6 sm:p-8 max-w-2xl mx-auto mt-4 space-y-4">
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold border border-amber-500/30">
        <Layers className="w-3.5 h-3.5" />
        Scheduled for Phase {phase} Delivery
      </div>

      <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">{title}</h2>
      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{description}</p>

      <div className="crm-surface-subtle rounded-xl p-4 space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Planned PostgreSQL Tables &amp; RLS Integration
        </div>
        <div className="flex flex-wrap gap-2">
          {tables.map((t) => (
            <span
              key={t}
              className="font-mono text-xs px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
            >
              {t}
            </span>
          ))}
        </div>
      </div>

      <p className="text-xs text-[var(--text-muted)]">
        Phase 1 (Authentication, RBAC Permissions, Employee Provisioning, Audit Logs &amp; Company
        Settings) is active and verified first before enabling Phase {phase} modules.
      </p>
    </div>
  );
}
