# TURZON SOLAR CRM — System Architecture & Phased Plan

**Client:** TURZON SOLAR  
**Developer:** SYQORVA TECHNOLOGIES  
**Budget:** ₹0 Infrastructure (100% Free-Tier Cloud Stack)

---

## 1. Technology Stack (Zero-Cost Production)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React
- **Backend / Database:** Supabase PostgreSQL (UUID PKs, foreign keys, indexes, RLS policies, audit triggers)
- **Authentication:** Supabase Auth (Email/Password provisioned by authorized Admins — no paid SMS/OTP)
- **Storage:** Supabase Storage (private bucket `crm-documents` with RLS path/role guards)
- **Serverless Admin Operations:** Supabase Edge Function (`manage-employee`) for creating auth users, deactivating/reactivating accounts, updating roles, and resetting passwords without exposing `service_role` keys in client code
- **Hosting:** Cloudflare Pages (`.pages.dev` free subdomain, GitHub auto-deploy)
- **Source Control:** GitHub

---

## 2. Role-Based Access Control (RBAC) Matrix
1. **`super_admin` (Boss 1):** Full system control, create/deactivate employees, assign roles, manage permissions, reset access, view all modules & salaries, company settings, audit logs.
2. **`admin` (Boss 2):** Operational leadership across leads, sales, projects, reports, HR oversight, employee management (cannot demote/deactivate `super_admin`).
3. **`hr_manager` (HR Manager):** Employee directory, attendance, leave approvals, payroll/salary records, tasks; restricted from modifying system-level security settings or deleting leads.
4. **`calling_executive` (Calling Executive):** Assigned leads, follow-ups, call activity logging, personal tasks, notifications. No access to salary records, other employees' private leads, or admin settings.
5. **`sales_executive` (Sales Executive):** Assigned sales leads, site visits, Kanban pipeline, customers, solar quotations, projects, personal tasks, notifications.

Permissions are enforced at **two independent layers**:
1. **PostgreSQL Row Level Security (RLS):** Every table validates `auth.uid()`, `is_active_user()`, and `has_any_role(...)` / `role_permissions`.
2. **Frontend Route & Action Guards:** `ProtectedRoute` and `usePermissions()` hook hide/block unauthorized routes and actions.

---

## 3. Directory Structure
```text
├── docs/
│   ├── ARCHITECTURE.md
│   ├── FREE_TIER_LIMITATIONS.md
│   └── BACKUP_AND_RESTORE.md
├── public/
│   └── turzon-mark.svg
├── supabase/
│   ├── migrations/
│   │   └── 202612160001_phase1_core.sql
│   ├── functions/
│   │   └── manage-employee/
│   │       └── index.ts
│   └── seed_bootstrap.sql
└── src/
    ├── components/
    │   ├── auth/
    │   ├── layout/
    │   ├── employees/
    │   └── ui/
    ├── config/
    │   └── navigation.ts
    ├── contexts/
    │   ├── AuthContext.tsx
    │   └── ThemeContext.tsx
    ├── lib/
    │   ├── permissions.ts
    │   ├── supabase.ts
    │   └── validators.ts
    ├── pages/
    │   ├── LoginPage.tsx
    │   ├── OverviewPage.tsx
    │   ├── EmployeesPage.tsx
    │   ├── PermissionsPage.tsx
    │   ├── AuditLogsPage.tsx
    │   ├── SettingsPage.tsx
    │   └── PhaseModulePlaceholder.tsx
    └── types/
        └── database.ts
```

---

## 4. Five-Phase Delivery Roadmap
- **Phase 1 (Current):** Design system, Supabase PostgreSQL core schema + RLS + Edge Function, Auth, Layout (Sidebar, Topnav, Mobile nav, Light/Dark mode), Employee Management, Role Permissions, Company Settings, Audit Logs.
- **Phase 2:** Real-time Executive Dashboard (KPIs & charts from DB), Leads Management (CRUD, CSV import/export, duplicate phone detection, bulk assignment, lead detail view), Follow-up Tracking (views + calendar + timeline), Calling Executive Workspace.
- **Phase 3:** Sales Team Module & Kanban Pipeline, Central Customer Management (won lead conversion), Solar Quotation Generator (printable PDF), Installation & Project Tracking + Storage uploads.
- **Phase 4:** Full HR Module (Attendance, Leave Requests, Salary/Payroll with strict RLS), Task Management with comments & deadlines.
- **Phase 5:** In-app Notification Center, Comprehensive Reports & Analytics (date filters + export), PWA installability, E2E verification, Cloudflare Pages deployment.
