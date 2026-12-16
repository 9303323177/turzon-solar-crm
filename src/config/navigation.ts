import type { ModuleKey } from "@/types/database";

export interface NavItem {
  label: string;
  path: string;
  moduleKey: ModuleKey;
  iconName:
    | "LayoutDashboard"
    | "Users"
    | "PhoneCall"
    | "CalendarClock"
    | "TrendingUp"
    | "Building2"
    | "FileText"
    | "Wrench"
    | "UserCog"
    | "CalendarCheck"
    | "IndianRupee"
    | "CheckSquare"
    | "BarChart3"
    | "ShieldCheck"
    | "Settings"
    | "History";
  phase: number;
  group: "Overview" | "Sales & Calling" | "Operations" | "HR & Workforce" | "Administration";
}

export const CRM_NAVIGATION: NavItem[] = [
  {
    label: "Command Center",
    path: "/",
    moduleKey: "dashboard",
    iconName: "LayoutDashboard",
    phase: 1,
    group: "Overview",
  },
  {
    label: "Leads",
    path: "/leads",
    moduleKey: "leads",
    iconName: "Users",
    phase: 1,
    group: "Sales & Calling",
  },
  {
    label: "Follow-ups",
    path: "/followups",
    moduleKey: "followups",
    iconName: "CalendarClock",
    phase: 1,
    group: "Sales & Calling",
  },
  {
    label: "Calling Desk",
    path: "/calling",
    moduleKey: "calling",
    iconName: "PhoneCall",
    phase: 1,
    group: "Sales & Calling",
  },
  {
    label: "Sales Pipeline",
    path: "/sales",
    moduleKey: "sales",
    iconName: "TrendingUp",
    phase: 1,
    group: "Sales & Calling",
  },
  {
    label: "Customers",
    path: "/customers",
    moduleKey: "customers",
    iconName: "Building2",
    phase: 1,
    group: "Operations",
  },
  {
    label: "Quotations",
    path: "/quotations",
    moduleKey: "quotations",
    iconName: "FileText",
    phase: 1,
    group: "Operations",
  },
  {
    label: "Solar Projects",
    path: "/projects",
    moduleKey: "projects",
    iconName: "Wrench",
    phase: 1,
    group: "Operations",
  },
  {
    label: "Tasks",
    path: "/tasks",
    moduleKey: "tasks",
    iconName: "CheckSquare",
    phase: 1,
    group: "Operations",
  },
  {
    label: "Employees",
    path: "/employees",
    moduleKey: "employees",
    iconName: "UserCog",
    phase: 1,
    group: "HR & Workforce",
  },
  {
    label: "Attendance & Leave",
    path: "/attendance",
    moduleKey: "hr_attendance",
    iconName: "CalendarCheck",
    phase: 1,
    group: "HR & Workforce",
  },
  {
    label: "Payroll & Salary",
    path: "/payroll",
    moduleKey: "hr_salary",
    iconName: "IndianRupee",
    phase: 1,
    group: "HR & Workforce",
  },
  {
    label: "Reports",
    path: "/reports",
    moduleKey: "reports",
    iconName: "BarChart3",
    phase: 1,
    group: "Administration",
  },
  {
    label: "Role Permissions",
    path: "/permissions",
    moduleKey: "settings",
    iconName: "ShieldCheck",
    phase: 1,
    group: "Administration",
  },
  {
    label: "Audit Logs",
    path: "/audit-logs",
    moduleKey: "audit_logs",
    iconName: "History",
    phase: 1,
    group: "Administration",
  },
  {
    label: "Company Settings",
    path: "/settings",
    moduleKey: "settings",
    iconName: "Settings",
    phase: 1,
    group: "Administration",
  },
];
