import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, IndianRupee, Loader2, Plus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { formatCurrencyINR } from "@/lib/validators";
import { Modal } from "@/components/ui/Modal";
import type { Employee, SalaryPaymentStatus, SalaryRecord } from "@/types/database";

export function PayrollPage() {
  const { profile, can } = useAuth();
  const canManage = can("hr_salary", "create") || can("hr_salary", "edit");

  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [records, setRecords] = useState<SalaryRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [empId, setEmpId] = useState("");
  const [basic, setBasic] = useState("0");
  const [incentives, setIncentives] = useState("0");
  const [deductions, setDeductions] = useState("0");
  const [advance, setAdvance] = useState("0");
  const [payStatus, setPayStatus] = useState<SalaryPaymentStatus>("pending");
  const [payRef, setPayRef] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadPayroll = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    const [salRes, empRes] = await Promise.all([
      supabase
        .from("salary_records")
        .select("*")
        .eq("salary_month", month)
        .order("employee_name"),
      supabase.from("employees").select("*").eq("employment_status", "active").order("full_name"),
    ]);

    if (salRes.error) setError(salRes.error.message);
    else setRecords((salRes.data as SalaryRecord[]) ?? []);

    setEmployees((empRes.data as Employee[]) ?? []);
    setLoading(false);
  }, [month]);

  useEffect(() => {
    void loadPayroll();
  }, [loadPayroll]);

  const totalPayroll = useMemo(
    () => records.reduce((s, r) => s + (Number(r.net_salary) || 0), 0),
    [records]
  );

  const handleSelectEmployee = (id: string) => {
    setEmpId(id);
    const emp = employees.find((e) => e.id === id);
    if (emp) setBasic(String(emp.salary ?? 0));
  };

  const handleSaveSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile || !empId) return;
    const emp = employees.find((x) => x.id === empId);
    if (!emp) return;

    setSaving(true);
    setError(null);

    const { error: upErr } = await supabase.from("salary_records").upsert(
      {
        employee_id: emp.id,
        profile_id: emp.profile_id,
        employee_name: emp.full_name,
        salary_month: month,
        basic_salary: Number(basic) || 0,
        incentives: Number(incentives) || 0,
        deductions: Number(deductions) || 0,
        advance_amount: Number(advance) || 0,
        payment_status: payStatus,
        paid_on: payStatus === "paid" ? new Date().toISOString().slice(0, 10) : null,
        payment_reference: payRef.trim(),
        notes: notes.trim(),
        generated_by: profile.id,
      },
      { onConflict: "employee_id,salary_month" }
    );

    setSaving(false);
    if (upErr) {
      setError(upErr.message);
      return;
    }

    setModalOpen(false);
    setNotice(`Saved ${month} salary record for ${emp.full_name}.`);
    await loadPayroll();
  };

  const markPaid = async (rec: SalaryRecord) => {
    if (!supabase || !canManage) return;
    await supabase
      .from("salary_records")
      .update({
        payment_status: "paid",
        paid_on: new Date().toISOString().slice(0, 10),
      })
      .eq("id", rec.id);
    setNotice(`Marked ${rec.employee_name} salary as Paid.`);
    await loadPayroll();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Payroll &amp; Salary Management
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Confidential monthly compensation ledger restricted to authorized HR &amp; Leadership
            accounts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="crm-input rounded-xl px-3 py-2 text-sm"
          />
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setEmpId("");
                setBasic("0");
                setIncentives("0");
                setDeductions("0");
                setAdvance("0");
                setPayStatus("pending");
                setPayRef("");
                setNotes("");
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Generate Salary Record
            </button>
          )}
        </div>
      </div>

      <div className="crm-surface rounded-2xl p-4 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Total Net Payroll ({month})
        </span>
        <span className="font-display text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
          {formatCurrencyINR(totalPayroll)}
        </span>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="crm-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[11px] font-bold uppercase text-[var(--text-muted)]">
                <th className="py-3.5 px-4">Employee</th>
                <th className="py-3.5 px-3 text-right">Basic</th>
                <th className="py-3.5 px-3 text-right">Incentives</th>
                <th className="py-3.5 px-3 text-right">Deductions</th>
                <th className="py-3.5 px-3 text-right">Advance</th>
                <th className="py-3.5 px-3 text-right">Net Payable</th>
                <th className="py-3.5 px-3">Status</th>
                {canManage && <th className="py-3.5 px-4 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {loading ? (
                <tr>
                  <td colSpan={canManage ? 8 : 7} className="py-12 text-center text-[var(--text-muted)]">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    Loading payroll records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 8 : 7} className="py-12 text-center text-[var(--text-muted)]">
                    <IndianRupee className="w-5 h-5 inline mr-2 opacity-60" />
                    No salary records generated for {month}.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-[var(--bg-surface-subtle)]">
                    <td className="py-3.5 px-4 font-semibold">{r.employee_name}</td>
                    <td className="py-3.5 px-3 text-right font-mono text-xs">
                      {formatCurrencyINR(r.basic_salary)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-xs text-emerald-600 dark:text-emerald-400">
                      +{formatCurrencyINR(r.incentives)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-xs text-rose-500">
                      -{formatCurrencyINR(r.deductions)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-xs text-amber-500">
                      -{formatCurrencyINR(r.advance_amount)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-xs font-extrabold">
                      {formatCurrencyINR(r.net_salary)}
                    </td>
                    <td className="py-3.5 px-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                          r.payment_status === "paid"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {r.payment_status}
                      </span>
                    </td>
                    {canManage && (
                      <td className="py-3.5 px-4 text-right">
                        {r.payment_status === "pending" && (
                          <button
                            type="button"
                            onClick={() => void markPaid(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Mark Paid
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Salary Record (${month})`}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveSalary} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Employee *
            </label>
            <select
              required
              value={empId}
              onChange={(e) => handleSelectEmployee(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            >
              <option value="">Select employee...</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.full_name} ({e.employee_code})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Basic Salary (INR)
              </label>
              <input
                type="number"
                min={0}
                value={basic}
                onChange={(e) => setBasic(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Solar Sales Incentives
              </label>
              <input
                type="number"
                min={0}
                value={incentives}
                onChange={(e) => setIncentives(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Deductions
              </label>
              <input
                type="number"
                min={0}
                value={deductions}
                onChange={(e) => setDeductions(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Salary Advance
              </label>
              <input
                type="number"
                min={0}
                value={advance}
                onChange={(e) => setAdvance(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Payment Status
              </label>
              <select
                value={payStatus}
                onChange={(e) => setPayStatus(e.target.value as SalaryPaymentStatus)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                UTR / Reference
              </label>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="crm-surface-subtle rounded-xl p-3 text-sm font-bold flex justify-between">
            <span>Net Payable:</span>
            <span className="text-emerald-600 dark:text-emerald-400">
              {formatCurrencyINR(
                Math.max(
                  0,
                  (Number(basic) || 0) +
                    (Number(incentives) || 0) -
                    (Number(deductions) || 0) -
                    (Number(advance) || 0)
                )
              )}
            </span>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-sm font-semibold"
            >
              {saving ? "Saving..." : "Save Salary"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
