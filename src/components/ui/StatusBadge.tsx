import { ROLE_META } from "@/lib/permissions";
import {
  FOLLOWUP_STATUS_META,
  getLeadPriorityMeta,
  getLeadStatusMeta,
} from "@/lib/leads";
import type {
  AppRole,
  EmploymentStatus,
  FollowupStatus,
  LeadPriority,
  LeadStatus,
} from "@/types/database";

export function RoleBadge({ role }: { role: AppRole }) {
  const meta = ROLE_META[role];
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-tight ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

const STATUS_STYLE: Record<EmploymentStatus, { label: string; classes: string }> = {
  active: {
    label: "Active",
    classes: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30",
  },
  on_leave: {
    label: "On Leave",
    classes: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30",
  },
  inactive: {
    label: "Deactivated",
    classes: "bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/30",
  },
  terminated: {
    label: "Terminated",
    classes: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30",
  },
};

export function EmploymentStatusBadge({ status }: { status: EmploymentStatus }) {
  const meta = STATUS_STYLE[status] ?? STATUS_STYLE.inactive;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.classes}`}
    >
      {meta.label}
    </span>
  );
}

export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  const meta = getLeadStatusMeta(status);
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

export function LeadPriorityBadge({ priority }: { priority: LeadPriority }) {
  const meta = getLeadPriorityMeta(priority);
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

export function FollowupStatusBadge({ status }: { status: FollowupStatus }) {
  const meta = FOLLOWUP_STATUS_META[status] ?? FOLLOWUP_STATUS_META.scheduled;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}
