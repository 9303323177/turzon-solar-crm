import React, { useEffect, useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { ALL_ROLES, ROLE_META } from "@/lib/permissions";
import { isValidEmail, isValidPhone } from "@/lib/validators";
import type { AppRole, Employee, EmploymentStatus } from "@/types/database";

export interface EmployeeFormValues {
  full_name: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  joining_date: string;
  salary: string;
  role: AppRole;
  employment_status: EmploymentStatus;
  password: string;
}

interface EmployeeFormModalProps {
  open: boolean;
  onClose: () => void;
  editingEmployee: Employee | null;
  isSuperAdmin: boolean;
  onSubmit: (values: EmployeeFormValues) => Promise<string | null>;
}

const DEPARTMENTS = [
  "Executive Management",
  "Human Resources",
  "Telecalling & Lead Gen",
  "Solar Sales & Engineering",
  "Installation & Projects",
  "Accounts & Operations",
];

export function EmployeeFormModal({
  open,
  onClose,
  editingEmployee,
  isSuperAdmin,
  onSubmit,
}: EmployeeFormModalProps) {
  const [values, setValues] = useState<EmployeeFormValues>({
    full_name: "",
    email: "",
    phone: "",
    department: DEPARTMENTS[2],
    designation: "",
    joining_date: new Date().toISOString().slice(0, 10),
    salary: "0",
    role: "calling_executive",
    employment_status: "active",
    password: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingEmployee) {
      setValues({
        full_name: editingEmployee.full_name,
        email: editingEmployee.email,
        phone: editingEmployee.phone,
        department: editingEmployee.department,
        designation: editingEmployee.designation,
        joining_date: editingEmployee.joining_date,
        salary: String(editingEmployee.salary ?? 0),
        role: editingEmployee.role,
        employment_status: editingEmployee.employment_status,
        password: "",
      });
    } else {
      setValues({
        full_name: "",
        email: "",
        phone: "",
        department: DEPARTMENTS[2],
        designation: "",
        joining_date: new Date().toISOString().slice(0, 10),
        salary: "0",
        role: "calling_executive",
        employment_status: "active",
        password: "",
      });
    }
  }, [open, editingEmployee]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (values.full_name.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    if (!isValidEmail(values.email)) {
      setError("Enter a valid corporate email address.");
      return;
    }
    if (!isValidPhone(values.phone)) {
      setError("Enter a valid 10–15 digit phone number.");
      return;
    }
    if (!values.designation.trim()) {
      setError("Designation is required.");
      return;
    }
    if (!editingEmployee && values.password.length < 8) {
      setError("Initial password must be at least 8 characters.");
      return;
    }
    if (Number(values.salary) < 0 || Number.isNaN(Number(values.salary))) {
      setError("Salary must be a valid non-negative number.");
      return;
    }

    setSaving(true);
    const errMsg = await onSubmit(values);
    setSaving(false);

    if (errMsg) {
      setError(errMsg);
    } else {
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingEmployee ? `Edit Employee (${editingEmployee.employee_code})` : "Create Employee Account"}
      subtitle={
        editingEmployee
          ? "Update employee HR record and designation."
          : "Provisions a secure Supabase Auth login, profile, and HR record."
      }
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={values.full_name}
              onChange={(e) => setValues({ ...values, full_name: e.target.value })}
              placeholder="e.g. Rajesh Sharma"
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Phone Number *
            </label>
            <input
              type="tel"
              required
              value={values.phone}
              onChange={(e) => setValues({ ...values, phone: e.target.value })}
              placeholder="+91 98765 43210"
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Corporate Email *
            </label>
            <input
              type="email"
              required
              disabled={Boolean(editingEmployee)}
              value={values.email}
              onChange={(e) => setValues({ ...values, email: e.target.value })}
              placeholder="employee@turzonsolar.com"
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm disabled:opacity-60"
            />
          </div>

          {!editingEmployee && (
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Initial Password (min 8 chars) *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={values.password}
                  onChange={(e) => setValues({ ...values, password: e.target.value })}
                  placeholder="Strong temporary password"
                  className="crm-input w-full rounded-xl pl-3.5 pr-10 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Department *
            </label>
            <select
              value={values.department}
              onChange={(e) => setValues({ ...values, department: e.target.value })}
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
            >
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Designation *
            </label>
            <input
              type="text"
              required
              value={values.designation}
              onChange={(e) => setValues({ ...values, designation: e.target.value })}
              placeholder="e.g. Senior Solar Sales Executive"
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              CRM Role *
            </label>
            <select
              value={values.role}
              disabled={Boolean(editingEmployee) && !isSuperAdmin}
              onChange={(e) => setValues({ ...values, role: e.target.value as AppRole })}
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm disabled:opacity-60"
            >
              {ALL_ROLES.filter((r) => isSuperAdmin || r !== "super_admin").map((role) => (
                <option key={role} value={role}>
                  {ROLE_META[role].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Joining Date *
            </label>
            <input
              type="date"
              required
              value={values.joining_date}
              onChange={(e) => setValues({ ...values, joining_date: e.target.value })}
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Monthly Basic Salary (INR)
            </label>
            <input
              type="number"
              min={0}
              step="100"
              value={values.salary}
              onChange={(e) => setValues({ ...values, salary: e.target.value })}
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
          </div>

          {editingEmployee && (
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Employment Status
              </label>
              <select
                value={values.employment_status}
                onChange={(e) =>
                  setValues({ ...values, employment_status: e.target.value as EmploymentStatus })
                }
                className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
              >
                <option value="active">Active</option>
                <option value="on_leave">On Leave</option>
                <option value="inactive">Deactivated</option>
                <option value="terminated">Terminated</option>
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{editingEmployee ? "Save Changes" : "Create Account"}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
