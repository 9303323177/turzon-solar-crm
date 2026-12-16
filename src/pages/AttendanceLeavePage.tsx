import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  Loader2,
  Plus,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { formatDateOnly } from "@/lib/validators";
import { Modal } from "@/components/ui/Modal";
import type {
  AttendanceRecord,
  AttendanceStatus,
  Employee,
  LeaveRequest,
} from "@/types/database";

const ATT_STYLE: Record<AttendanceStatus, { label: string; badge: string }> = {
  present: { label: "Present", badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  absent: { label: "Absent", badge: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
  half_day: { label: "Half Day", badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  leave: { label: "Leave", badge: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
};

export function AttendanceLeavePage() {
  const { profile } = useAuth();
  const isHrOrBoss =
    profile?.role === "super_admin" ||
    profile?.role === "admin" ||
    profile?.role === "hr_manager";

  const [tab, setTab] = useState<"daily" | "monthly" | "leaves">("daily");
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Leave Apply Modal
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveType, setLeaveType] = useState("Casual Leave");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [savingLeave, setSavingLeave] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    const monthStart = `${selectedMonth}-01`;
    const [empRes, attRes, leaveRes] = await Promise.all([
      supabase.from("employees").select("*").eq("employment_status", "active").order("full_name"),
      supabase
        .from("attendance")
        .select("*")
        .gte("attendance_date", monthStart)
        .order("attendance_date", { ascending: false }),
      supabase.from("leave_requests").select("*").order("created_at", { ascending: false }).limit(200),
    ]);

    if (empRes.error) setError(empRes.error.message);
    else setEmployees((empRes.data as Employee[]) ?? []);

    setAttendance((attRes.data as AttendanceRecord[]) ?? []);
    setLeaves((leaveRes.data as LeaveRequest[]) ?? []);
    setLoading(false);
  }, [selectedMonth]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const myEmployee = useMemo(
    () => employees.find((e) => e.profile_id === profile?.id) ?? null,
    [employees, profile?.id]
  );

  const markAttendance = async (emp: Employee, status: AttendanceStatus) => {
    if (!supabase || !profile) return;
    setError(null);

    const { error: upErr } = await supabase.from("attendance").upsert(
      {
        employee_id: emp.id,
        profile_id: emp.profile_id,
        employee_name: emp.full_name,
        attendance_date: selectedDate,
        status,
        marked_by: profile.id,
      },
      { onConflict: "employee_id,attendance_date" }
    );

    if (upErr) {
      setError(upErr.message);
      return;
    }

    setNotice(`Marked ${emp.full_name} as ${ATT_STYLE[status].label} for ${selectedDate}.`);
    await loadData();
  };

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile || !myEmployee) {
      setError("Your employee HR profile is not linked yet.");
      return;
    }

    const s = new Date(startDate);
    const en = new Date(endDate);
    const days = Math.max(1, Math.round((en.getTime() - s.getTime()) / 86400000) + 1);

    setSavingLeave(true);
    const { error: insErr } = await supabase.from("leave_requests").insert({
      employee_id: myEmployee.id,
      profile_id: profile.id,
      employee_name: profile.full_name,
      leave_type: leaveType,
      start_date: startDate,
      end_date: endDate,
      total_days: days,
      reason: reason.trim(),
      status: "pending",
    });

    setSavingLeave(false);
    if (insErr) {
      setError(insErr.message);
      return;
    }

    setLeaveOpen(false);
    setReason("");
    setNotice("Leave application submitted for HR/Admin approval.");
    await loadData();
  };

  const handleReviewLeave = async (req: LeaveRequest, decision: "approved" | "rejected") => {
    if (!supabase || !profile || !isHrOrBoss) return;
    const { error: upErr } = await supabase
      .from("leave_requests")
      .update({
        status: decision,
        reviewed_by: profile.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", req.id);

    if (upErr) {
      setError(upErr.message);
      return;
    }

    // Notify employee in-app
    await supabase.from("notifications").insert({
      recipient_id: req.profile_id,
      category: "leave",
      title: `Leave Request ${decision === "approved" ? "Approved" : "Rejected"}`,
      message: `Your ${req.leave_type} (${req.start_date} to ${req.end_date}) was ${decision}.`,
      link_path: "/attendance",
      created_by: profile.id,
    });

    setNotice(`Leave request for ${req.employee_name} ${decision}.`);
    await loadData();
  };

  const monthlySummary = useMemo(() => {
    return employees.map((emp) => {
      const rows = attendance.filter(
        (a) => a.employee_id === emp.id && a.attendance_date.startsWith(selectedMonth)
      );
      return {
        emp,
        present: rows.filter((r) => r.status === "present").length,
        halfDay: rows.filter((r) => r.status === "half_day").length,
        leave: rows.filter((r) => r.status === "leave").length,
        absent: rows.filter((r) => r.status === "absent").length,
      };
    });
  }, [employees, attendance, selectedMonth]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            HR Attendance &amp; Leave Management
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Daily attendance register, monthly rollups, and employee leave approval workflow
          </p>
        </div>

        <button
          type="button"
          onClick={() => setLeaveOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold"
        >
          <Plus className="w-4 h-4" />
          Apply Leave
        </button>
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

      {/* Tabs + Date Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {[
            { key: "daily", label: "Daily Register" },
            { key: "monthly", label: "Monthly Summary" },
            { key: "leaves", label: `Leave Requests (${leaves.filter((l) => l.status === "pending").length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border ${
                tab === t.key
                  ? "bg-[#0B1F3A] text-white border-[#0B1F3A]"
                  : "crm-surface text-[var(--text-secondary)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "daily" ? (
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="crm-input rounded-xl px-3 py-2 text-sm"
          />
        ) : tab === "monthly" ? (
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="crm-input rounded-xl px-3 py-2 text-sm"
          />
        ) : null}
      </div>

      {loading ? (
        <div className="crm-surface rounded-2xl p-12 text-center text-sm text-[var(--text-muted)]">
          <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
          Loading attendance records...
        </div>
      ) : tab === "daily" ? (
        <div className="crm-surface rounded-2xl overflow-hidden">
          <div className="divide-y divide-[var(--border-subtle)]">
            {employees.map((emp) => {
              const rec = attendance.find(
                (a) => a.employee_id === emp.id && a.attendance_date === selectedDate
              );
              return (
                <div
                  key={emp.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-sm text-[var(--text-primary)]">
                      {emp.full_name}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {emp.employee_code} · {emp.designation}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {rec && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${ATT_STYLE[rec.status].badge}`}
                      >
                        {ATT_STYLE[rec.status].label}
                      </span>
                    )}
                    {(isHrOrBoss || emp.profile_id === profile?.id) &&
                      (["present", "half_day", "leave", "absent"] as AttendanceStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => void markAttendance(emp, st)}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                            rec?.status === st
                              ? "border-[var(--accent-primary)] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)]"
                          }`}
                        >
                          {ATT_STYLE[st].label}
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : tab === "monthly" ? (
        <div className="crm-surface rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[11px] font-bold uppercase text-[var(--text-muted)]">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4 text-center">Present</th>
                  <th className="py-3 px-4 text-center">Half Day</th>
                  <th className="py-3 px-4 text-center">Leave</th>
                  <th className="py-3 px-4 text-center">Absent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {monthlySummary.map((row) => (
                  <tr key={row.emp.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold">{row.emp.full_name}</div>
                      <div className="text-xs text-[var(--text-muted)]">{row.emp.employee_code}</div>
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-emerald-600 dark:text-emerald-400">
                      {row.present}
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-amber-500">{row.halfDay}</td>
                    <td className="py-3 px-4 text-center font-bold text-sky-500">{row.leave}</td>
                    <td className="py-3 px-4 text-center font-bold text-rose-500">{row.absent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="crm-surface rounded-2xl overflow-hidden">
          {leaves.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--text-muted)]">
              <CalendarCheck className="w-5 h-5 inline mr-2 opacity-60" />
              No leave requests submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {leaves.map((lv) => (
                <div
                  key={lv.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{lv.employee_name}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
                        {lv.leave_type} · {lv.total_days}d
                      </span>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-full capitalize ${
                          lv.status === "approved"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : lv.status === "rejected"
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {lv.status}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {formatDateOnly(lv.start_date)} to {formatDateOnly(lv.end_date)} — {lv.reason}
                    </div>
                  </div>
                  {isHrOrBoss && lv.status === "pending" && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleReviewLeave(lv, "approved")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReviewLeave(lv, "rejected")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-500/35 text-rose-600 dark:text-rose-400 text-xs font-semibold"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title="Apply for Leave"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleApplyLeave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Leave Type
            </label>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            >
              <option>Casual Leave</option>
              <option>Sick Leave</option>
              <option>Earned Leave</option>
              <option>Unpaid Leave</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                From Date *
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                To Date *
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Reason *
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLeaveOpen(false)}
              className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingLeave}
              className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-sm font-semibold"
            >
              {savingLeave ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
