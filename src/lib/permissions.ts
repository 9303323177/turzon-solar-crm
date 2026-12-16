import type { AppRole, ModuleKey, PermissionAction, RolePermission } from "@/types/database";

export const ROLE_META: Record<
  AppRole,
  { label: string; shortLabel: string; description: string; badgeClass: string }
> = {
  super_admin: {
    label: "Super Admin (Boss 1)",
    shortLabel: "Boss 1",
    description: "Full enterprise authority: employee provisioning, roles, permissions, financials, and security.",
    badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30",
  },
  admin: {
    label: "Admin (Boss 2)",
    shortLabel: "Boss 2",
    description: "Executive operations across sales, calling, projects, HR oversight, and analytics.",
    badgeClass: "bg-[#0B1F3A]/10 text-[#0B1F3A] dark:bg-sky-400/15 dark:text-sky-300 border border-[#0B1F3A]/20 dark:border-sky-400/30",
  },
  hr_manager: {
    label: "HR Manager",
    shortLabel: "HR",
    description: "Employee directory, attendance, leave approvals, payroll records, and HR reports.",
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30",
  },
  calling_executive: {
    label: "Calling Executive",
    shortLabel: "Calling",
    description: "Lead qualification, click-to-call outreach, follow-up tracking, and daily call logs.",
    badgeClass: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30",
  },
  sales_executive: {
    label: "Sales Executive",
    shortLabel: "Sales",
    description: "Site visits, Kanban sales pipeline, solar quotations, customers, and project handoff.",
    badgeClass: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30",
  },
};

export const ALL_ROLES: AppRole[] = [
  "super_admin",
  "admin",
  "hr_manager",
  "calling_executive",
  "sales_executive",
];

export const MODULE_CATALOG: { key: ModuleKey; label: string; category: string; phase: number }[] = [
  { key: "dashboard", label: "Executive Dashboard", category: "Core", phase: 2 },
  { key: "leads", label: "Lead Management", category: "CRM", phase: 2 },
  { key: "followups", label: "Follow-up Tracking", category: "CRM", phase: 2 },
  { key: "calling", label: "Calling Workspace", category: "CRM", phase: 2 },
  { key: "sales", label: "Sales & Pipeline", category: "Sales", phase: 3 },
  { key: "customers", label: "Customer Directory", category: "Sales", phase: 3 },
  { key: "quotations", label: "Solar Quotations", category: "Sales", phase: 3 },
  { key: "projects", label: "Installations & Projects", category: "Operations", phase: 3 },
  { key: "employees", label: "Employee Management", category: "HR & Admin", phase: 1 },
  { key: "hr_attendance", label: "Attendance & Leaves", category: "HR & Admin", phase: 4 },
  { key: "hr_salary", label: "Payroll & Salaries", category: "HR & Admin", phase: 4 },
  { key: "tasks", label: "Task Management", category: "Operations", phase: 4 },
  { key: "reports", label: "Reports & Analytics", category: "Intelligence", phase: 5 },
  { key: "settings", label: "Company Settings", category: "Administration", phase: 1 },
  { key: "audit_logs", label: "Security Audit Logs", category: "Administration", phase: 1 },
];

export function hasModulePermission(
  permissions: RolePermission[],
  role: AppRole | undefined,
  moduleKey: ModuleKey,
  action: PermissionAction = "view"
): boolean {
  if (!role) return false;
  if (role === "super_admin") return true;

  const row = permissions.find((p) => p.role === role && p.module_key === moduleKey);
  if (!row) return false;

  switch (action) {
    case "view":
      return row.can_view;
    case "create":
      return row.can_create;
    case "edit":
      return row.can_edit;
    case "delete":
      return row.can_delete;
    case "export":
      return row.can_export;
    default:
      return false;
  }
}
