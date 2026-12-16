import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  KeyRound,
  Loader2,
  Plus,
  Search,
  UserCheck,
  UserX,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { ALL_ROLES, ROLE_META } from "@/lib/permissions";
import { formatCurrencyINR, formatDateOnly } from "@/lib/validators";
import { EmploymentStatusBadge, RoleBadge } from "@/components/ui/StatusBadge";
import { EmployeeFormModal, type EmployeeFormValues } from "@/components/employees/EmployeeFormModal";
import { ResetPasswordModal } from "@/components/employees/ResetPasswordModal";
import type { AppRole, Employee, EmploymentStatus } from "@/types/database";

export function EmployeesPage() {
  const { profile, can } = useAuth();
  const isSuperAdmin = profile?.role === "super_admin";
  const canViewSalary = can("hr_salary", "view");
  const canCreate = can("employees", "create");
  const canEdit = can("employees", "edit");

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<AppRole | "all">("all");
  const [statusFilter, setStatusFilter] = useState<EmploymentStatus | "all">("all");

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [resetTarget, setResetTarget] = useState<Employee | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadEmployees = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    const { data, error: fetchErr } = await supabase
      .from("employees")
      .select("*")
      .order("created_at", { ascending: false });

    if (fetchErr) {
      setError(fetchErr.message);
    } else {
      setEmployees((data as Employee[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      if (roleFilter !== "all" && emp.role !== roleFilter) return false;
      if (statusFilter !== "all" && emp.employment_status !== statusFilter) return false;
      if (!q) return true;
      return (
        emp.full_name.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        emp.phone.toLowerCase().includes(q) ||
        emp.employee_code.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q)
      );
    });
  }, [employees, searchQuery, roleFilter, statusFilter]);

  const invokeManageEmployee = async (body: Record<string, unknown>): Promise<string | null> => {
    if (!supabase) return "Supabase is not configured.";
    const { data, error: fnErr } = await supabase.functions.invoke("manage-employee", { body });
    if (fnErr) {
      return `Admin Edge Function error (${fnErr.message}). Ensure 'manage-employee' is deployed on Supabase.`;
    }
    if (data && typeof data === "object" && "error" in data && data.error) {
      return String(data.error);
    }
    return null;
  };

  const handleSaveEmployee = async (values: EmployeeFormValues): Promise<string | null> => {
    if (!supabase || !profile) return "Not authenticated.";

    if (!editingEmployee) {
      const err = await invokeManageEmployee({
        action: "create_employee",
        email: values.email,
        password: values.password,
        full_name: values.full_name,
        phone: values.phone,
        department: values.department,
        designation: values.designation,
        joining_date: values.joining_date,
        salary: Number(values.salary) || 0,
        role: values.role,
      });

      if (err) return err;
      setBannerMsg(`Employee account created for ${values.full_name}.`);
      await loadEmployees();
      return null;
    }

    // Update existing employee row
    const { error: updateErr } = await supabase
      .from("employees")
      .update({
        full_name: values.full_name.trim(),
        phone: values.phone.trim(),
        department: values.department.trim(),
        designation: values.designation.trim(),
        joining_date: values.joining_date,
        salary: Number(values.salary) || 0,
        employment_status: values.employment_status,
      })
      .eq("id", editingEmployee.id);

    if (updateErr) return updateErr.message;

    // Sync role/active state via Edge Function if Super Admin changed role or status
    if (
      isSuperAdmin &&
      editingEmployee.profile_id &&
      (values.role !== editingEmployee.role ||
        values.employment_status !== editingEmployee.employment_status)
    ) {
      const accessErr = await invokeManageEmployee({
        action: "update_access",
        profile_id: editingEmployee.profile_id,
        role: values.role,
        is_active: values.employment_status === "active" || values.employment_status === "on_leave",
        employment_status: values.employment_status,
      });
      if (accessErr) return accessErr;
    }

    await supabase.from("activity_logs").insert({
      actor_id: profile.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: "EMPLOYEE_UPDATED",
      entity_type: "employee",
      entity_id: editingEmployee.id,
      details: { employee_code: editingEmployee.employee_code },
    });

    setBannerMsg(`Updated record for ${values.full_name}.`);
    await loadEmployees();
    return null;
  };

  const handleToggleActive = async (emp: Employee) => {
    if (!emp.profile_id || !isSuperAdmin) return;
    const willActivate = emp.employment_status !== "active";
    setBusyId(emp.id);
    setError(null);

    const err = await invokeManageEmployee({
      action: "update_access",
      profile_id: emp.profile_id,
      is_active: willActivate,
      employment_status: willActivate ? "active" : "inactive",
    });

    setBusyId(null);
    if (err) {
      setError(err);
    } else {
      setBannerMsg(
        `${emp.full_name} account ${willActivate ? "reactivated" : "deactivated"} successfully.`
      );
      await loadEmployees();
    }
  };

  const handleResetPassword = async (profileId: string, newPassword: string) => {
    const err = await invokeManageEmployee({
      action: "reset_password",
      profile_id: profileId,
      new_password: newPassword,
    });
    if (!err) {
      setBannerMsg("Employee password reset successfully.");
    }
    return err;
  };

  return (
    <div className="space-y-5">
      {/* Header & CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Employee Directory &amp; Access Control
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Manage TURZON SOLAR staff, roles, account status, and HR profiles.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setEditingEmployee(null);
              setFormModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Employee Account</span>
          </button>
        )}
      </div>

      {bannerMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{bannerMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Filter Panel */}
      <div className="crm-surface rounded-2xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, ID, phone, email, or department..."
            className="crm-input w-full rounded-xl pl-10 pr-4 py-2 text-sm"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as AppRole | "all")}
          aria-label="Filter by role"
          className="crm-input rounded-xl px-3.5 py-2 text-sm"
        >
          <option value="all">All Roles</option>
          {ALL_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_META[r].label}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as EmploymentStatus | "all")}
          aria-label="Filter by employment status"
          className="crm-input rounded-xl px-3.5 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="on_leave">On Leave</option>
          <option value="inactive">Deactivated</option>
          <option value="terminated">Terminated</option>
        </select>
      </div>

      {/* Desktop Data Table */}
      <div className="hidden md:block crm-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3.5 px-4">Employee</th>
                <th className="py-3.5 px-4">Department &amp; Role</th>
                <th className="py-3.5 px-4">Contact</th>
                <th className="py-3.5 px-4">Joined</th>
                {canViewSalary && <th className="py-3.5 px-4">Salary</th>}
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={canViewSalary ? 7 : 6} className="py-12 text-center text-[var(--text-muted)]">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    Loading employees from PostgreSQL...
                  </td>
                </tr>
              ) : filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={canViewSalary ? 7 : 6} className="py-12 text-center text-[var(--text-muted)]">
                    No matching employee records found.
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp) => (
                  <tr
                    key={emp.id}
                    className="hover:bg-[var(--bg-surface-subtle)] transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[var(--text-primary)]">{emp.full_name}</div>
                      <div className="font-mono text-xs text-[var(--text-muted)]">
                        {emp.employee_code}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 space-y-1">
                      <div className="text-xs font-medium text-[var(--text-secondary)]">
                        {emp.designation} · {emp.department}
                      </div>
                      <RoleBadge role={emp.role} />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-xs text-[var(--text-primary)]">{emp.phone}</div>
                      <div className="text-xs text-[var(--text-muted)]">{emp.email}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                      {formatDateOnly(emp.joining_date)}
                    </td>
                    {canViewSalary && (
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[var(--text-primary)]">
                        {formatCurrencyINR(emp.salary)}
                      </td>
                    )}
                    <td className="py-3.5 px-4">
                      <EmploymentStatusBadge status={emp.employment_status} />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEmployee(emp);
                              setFormModalOpen(true);
                            }}
                            className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                            title="Edit employee"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {isSuperAdmin && emp.profile_id && (
                          <>
                            <button
                              type="button"
                              onClick={() => setResetTarget(emp)}
                              className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                              title="Reset password"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>
                            {emp.profile_id !== profile?.id && (
                              <button
                                type="button"
                                disabled={busyId === emp.id}
                                onClick={() => void handleToggleActive(emp)}
                                className={`p-2 rounded-lg border border-[var(--border-subtle)] transition-colors ${
                                  emp.employment_status === "active"
                                    ? "text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                                    : "text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                                }`}
                                title={
                                  emp.employment_status === "active"
                                    ? "Deactivate account"
                                    : "Reactivate account"
                                }
                              >
                                {busyId === emp.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : emp.employment_status === "active" ? (
                                  <UserX className="w-4 h-4" />
                                ) : (
                                  <UserCheck className="w-4 h-4" />
                                )}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card List */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="crm-surface rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
            Loading employees...
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="crm-surface rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
            No matching employee records found.
          </div>
        ) : (
          filteredEmployees.map((emp) => (
            <div key={emp.id} className="crm-surface rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-[var(--text-primary)]">{emp.full_name}</div>
                  <div className="font-mono text-xs text-[var(--text-muted)]">
                    {emp.employee_code} · {emp.designation}
                  </div>
                </div>
                <EmploymentStatusBadge status={emp.employment_status} />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <RoleBadge role={emp.role} />
                <span className="text-xs text-[var(--text-muted)]">{emp.department}</span>
              </div>

              <div className="text-xs text-[var(--text-secondary)] space-y-0.5">
                <div>{emp.phone}</div>
                <div className="truncate">{emp.email}</div>
                {canViewSalary && (
                  <div className="font-mono font-semibold text-[var(--text-primary)] pt-1">
                    Salary: {formatCurrencyINR(emp.salary)}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-subtle)]">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEmployee(emp);
                      setFormModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                )}
                {isSuperAdmin && emp.profile_id && (
                  <>
                    <button
                      type="button"
                      onClick={() => setResetTarget(emp)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium"
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Reset Password
                    </button>
                    {emp.profile_id !== profile?.id && (
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(emp)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium text-rose-600 dark:text-rose-400"
                      >
                        {emp.employment_status === "active" ? "Deactivate" : "Reactivate"}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <EmployeeFormModal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        editingEmployee={editingEmployee}
        isSuperAdmin={isSuperAdmin}
        onSubmit={handleSaveEmployee}
      />

      <ResetPasswordModal
        employee={resetTarget}
        onClose={() => setResetTarget(null)}
        onConfirm={handleResetPassword}
      />
    </div>
  );
}
