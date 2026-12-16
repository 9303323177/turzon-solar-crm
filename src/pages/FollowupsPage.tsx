import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Plus,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { CALL_OUTCOMES, CONTACT_METHODS } from "@/lib/leads";
import { formatDateTime } from "@/lib/validators";
import { Modal } from "@/components/ui/Modal";
import { FollowupStatusBadge } from "@/components/ui/StatusBadge";
import type {
  CallOutcome,
  ContactMethod,
  Followup,
  Lead,
  Profile,
} from "@/types/database";

type TabKey = "today" | "upcoming" | "overdue" | "completed" | "missed" | "calendar";

const TABS: { key: TabKey; label: string }[] = [
  { key: "today", label: "Today's" },
  { key: "upcoming", label: "Upcoming" },
  { key: "overdue", label: "Overdue" },
  { key: "completed", label: "Completed" },
  { key: "missed", label: "Missed" },
  { key: "calendar", label: "Calendar" },
];

export function FollowupsPage() {
  const { profile, can } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as TabKey) || "today";
  const [activeTab, setActiveTab] = useState<TabKey>(
    TABS.some((t) => t.key === initialTab) ? initialTab : "today"
  );

  const [followups, setFollowups] = useState<Followup[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [staff, setStaff] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  // Calendar state
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );

  // Schedule new follow-up modal
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [newLeadId, setNewLeadId] = useState("");
  const [newDateTime, setNewDateTime] = useState("");
  const [newMethod, setNewMethod] = useState<ContactMethod>("call");
  const [newRemarks, setNewRemarks] = useState("");
  const [savingNew, setSavingNew] = useState(false);

  // Complete follow-up modal (never overwrites completed history; appends next)
  const [completingItem, setCompletingItem] = useState<Followup | null>(null);
  const [compOutcome, setCompOutcome] = useState<CallOutcome>("connected");
  const [compResponse, setCompResponse] = useState("");
  const [compRemarks, setCompRemarks] = useState("");
  const [compNextAt, setCompNextAt] = useState("");
  const [savingComp, setSavingComp] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const [fRes, lRes, sRes] = await Promise.all([
      supabase.from("followups").select("*").order("followup_at", { ascending: true }).limit(1000),
      supabase.from("leads").select("*").order("customer_name").limit(1000),
      supabase.from("profiles").select("*").eq("is_active", true),
    ]);
    setFollowups((fRes.data as Followup[]) ?? []);
    setLeads((lRes.data as Lead[]) ?? []);
    setStaff((sRes.data as Profile[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const now = useMemo(() => new Date(), []);
  const startOfToday = useMemo(
    () => new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(),
    [now]
  );
  const endOfToday = useMemo(
    () => new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime(),
    [now]
  );

  const buckets = useMemo(() => {
    const nowMs = now.getTime();
    const today: Followup[] = [];
    const upcoming: Followup[] = [];
    const overdue: Followup[] = [];
    const completed: Followup[] = [];
    const missed: Followup[] = [];

    followups.forEach((f) => {
      const ts = new Date(f.followup_at).getTime();
      if (f.status === "completed") {
        completed.push(f);
      } else if (f.status === "missed") {
        missed.push(f);
      } else {
        if (ts < nowMs) overdue.push(f);
        if (ts >= startOfToday && ts <= endOfToday) today.push(f);
        else if (ts > endOfToday) upcoming.push(f);
      }
    });

    completed.sort((a, b) => new Date(b.followup_at).getTime() - new Date(a.followup_at).getTime());

    return { today, upcoming, overdue, completed, missed };
  }, [followups, now, startOfToday, endOfToday]);

  const activeList = useMemo(() => {
    switch (activeTab) {
      case "today":
        return buckets.today;
      case "upcoming":
        return buckets.upcoming;
      case "overdue":
        return buckets.overdue;
      case "completed":
        return buckets.completed;
      case "missed":
        return buckets.missed;
      default:
        return [];
    }
  }, [activeTab, buckets]);

  const staffName = (id: string) =>
    staff.find((p) => p.id === id)?.full_name ?? "Employee";

  const handleTabChange = (key: TabKey) => {
    setActiveTab(key);
    setSearchParams({ tab: key });
  };

  const handleCreateFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile || !newLeadId || !newDateTime) return;
    const lead = leads.find((l) => l.id === newLeadId);
    if (!lead) return;

    setSavingNew(true);
    const iso = new Date(newDateTime).toISOString();

    await supabase.from("followups").insert({
      lead_id: lead.id,
      customer_name: lead.customer_name,
      employee_id: profile.id,
      followup_at: iso,
      contact_method: newMethod,
      remarks: newRemarks.trim() || "Scheduled follow-up",
      status: "scheduled",
    });

    await supabase.from("leads").update({ next_followup_at: iso }).eq("id", lead.id);

    setSavingNew(false);
    setScheduleOpen(false);
    setNewLeadId("");
    setNewDateTime("");
    setNewRemarks("");
    setNotice(`Scheduled follow-up for ${lead.customer_name}.`);
    await loadData();
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile || !completingItem) return;
    setSavingComp(true);

    const nowIso = new Date().toISOString();
    const nextIso = compNextAt ? new Date(compNextAt).toISOString() : null;

    // Update the scheduled record to completed (allowed before it becomes completed)
    await supabase
      .from("followups")
      .update({
        status: "completed",
        completed_at: nowIso,
        call_outcome: compOutcome,
        customer_response: compResponse.trim(),
        remarks: compRemarks.trim(),
        next_followup_at: nextIso,
      })
      .eq("id", completingItem.id);

    // If next follow-up is set, append a brand new scheduled record
    if (nextIso) {
      await supabase.from("followups").insert({
        lead_id: completingItem.lead_id,
        customer_name: completingItem.customer_name,
        employee_id: profile.id,
        followup_at: nextIso,
        contact_method: completingItem.contact_method,
        remarks: `Next follow-up: ${compRemarks.trim() || "Continued"}`,
        status: "scheduled",
      });
    }

    await supabase
      .from("leads")
      .update({
        last_contact_at: nowIso,
        next_followup_at: nextIso,
      })
      .eq("id", completingItem.lead_id);

    setSavingComp(false);
    setCompletingItem(null);
    setCompResponse("");
    setCompRemarks("");
    setCompNextAt("");
    setNotice("Follow-up completed and preserved in timeline.");
    await loadData();
  };

  const handleMarkMissed = async (item: Followup) => {
    if (!supabase) return;
    await supabase.from("followups").update({ status: "missed" }).eq("id", item.id);
    setNotice(`Marked follow-up for ${item.customer_name} as missed.`);
    await loadData();
  };

  // Calendar Grid Helpers
  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    return cells;
  }, [calMonth]);

  const followupsByDate = useMemo(() => {
    const map = new Map<string, Followup[]>();
    followups.forEach((f) => {
      const key = f.followup_at.slice(0, 10);
      const arr = map.get(key) ?? [];
      arr.push(f);
      map.set(key, arr);
    });
    return map;
  }, [followups]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Follow-up Tracking &amp; Schedule
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Append-only customer follow-up records · Historical outcomes are never overwritten
          </p>
        </div>

        {can("followups", "create") && (
          <button
            type="button"
            onClick={() => setScheduleOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            Schedule Follow-up
          </button>
        )}
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* View Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const count =
            t.key === "calendar"
              ? followups.length
              : buckets[t.key].length;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => handleTabChange(t.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
                activeTab === t.key
                  ? "bg-[#0B1F3A] text-white border-[#0B1F3A] dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40"
                  : "crm-surface text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t.key === "calendar" && <CalendarIcon className="w-4 h-4" />}
              {t.key === "overdue" && count > 0 && <AlertTriangle className="w-4 h-4 text-rose-400" />}
              <span>{t.label}</span>
              <span className="px-1.5 py-0.5 rounded-md text-[11px] bg-black/10 dark:bg-white/10">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {activeTab === "calendar" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 crm-surface rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                {calMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
              </h3>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))
                  }
                  className="p-1.5 rounded-lg border border-[var(--border-subtle)]"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))
                  }
                  className="p-1.5 rounded-lg border border-[var(--border-subtle)]"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-[var(--text-muted)]">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendarDays.map((day, idx) => {
                if (!day) return <div key={`empty-${idx}`} className="h-14 sm:h-16" />;
                const key = day.toISOString().slice(0, 10);
                const items = followupsByDate.get(key) ?? [];
                const isSelected = selectedDay === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDay(key)}
                    className={`h-14 sm:h-16 rounded-xl border p-1.5 flex flex-col items-start justify-between text-left transition-colors ${
                      isSelected
                        ? "border-[var(--accent-primary)] bg-emerald-500/10"
                        : "border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)]"
                    }`}
                  >
                    <span className="text-xs font-semibold">{day.getDate()}</span>
                    {items.length > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#0B1F3A] text-white dark:bg-emerald-500">
                        {items.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="crm-surface rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold">
              Schedule for {selectedDay}
            </h3>
            {(followupsByDate.get(selectedDay) ?? []).length === 0 ? (
              <div className="crm-surface-subtle rounded-xl p-5 text-center text-xs text-[var(--text-muted)]">
                No follow-ups on this date.
              </div>
            ) : (
              <div className="space-y-2.5">
                {(followupsByDate.get(selectedDay) ?? []).map((item) => (
                  <div key={item.id} className="crm-surface-subtle rounded-xl p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/leads/${item.lead_id}`}
                        className="text-sm font-semibold hover:text-[var(--accent-primary)]"
                      >
                        {item.customer_name}
                      </Link>
                      <FollowupStatusBadge status={item.status} />
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {formatDateTime(item.followup_at)} · {item.contact_method}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="crm-surface rounded-2xl overflow-hidden">
          {loading ? (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">
              <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
              Loading follow-ups...
            </div>
          ) : activeList.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">
              <Clock className="w-5 h-5 inline mr-2 opacity-60" />
              No follow-ups in this view.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {activeList.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-surface-subtle)]"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/leads/${item.lead_id}`}
                        className="font-semibold text-sm text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                      >
                        {item.customer_name}
                      </Link>
                      <FollowupStatusBadge status={item.status} />
                      <span className="text-xs text-[var(--text-muted)] capitalize">
                        {item.contact_method.replace("_", " ")}
                        {item.call_outcome ? ` · ${item.call_outcome.replace("_", " ")}` : ""}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      Due: <strong>{formatDateTime(item.followup_at)}</strong> · Owner:{" "}
                      {staffName(item.employee_id)}
                    </div>
                    {item.remarks && (
                      <div className="text-xs text-[var(--text-muted)]">{item.remarks}</div>
                    )}
                  </div>

                  {item.status === "scheduled" && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setCompletingItem(item);
                          setCompOutcome("connected");
                          setCompRemarks("");
                          setCompResponse("");
                          setCompNextAt("");
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Log Outcome
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleMarkMissed(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/35 text-rose-600 dark:text-rose-400 text-xs font-semibold"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Missed
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Schedule Modal */}
      <Modal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        title="Schedule New Follow-up"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateFollowup} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Lead / Customer *
            </label>
            <select
              required
              value={newLeadId}
              onChange={(e) => setNewLeadId(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            >
              <option value="">Select lead...</option>
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.customer_name} ({l.lead_code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Date &amp; Time *
            </label>
            <input
              type="datetime-local"
              required
              value={newDateTime}
              onChange={(e) => setNewDateTime(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Contact Method
            </label>
            <select
              value={newMethod}
              onChange={(e) => setNewMethod(e.target.value as ContactMethod)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            >
              {CONTACT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Remarks
            </label>
            <textarea
              rows={2}
              value={newRemarks}
              onChange={(e) => setNewRemarks(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setScheduleOpen(false)}
              className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingNew}
              className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-sm font-semibold"
            >
              {savingNew ? "Saving..." : "Schedule"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Complete Follow-up Modal */}
      <Modal
        open={Boolean(completingItem)}
        onClose={() => setCompletingItem(null)}
        title={`Complete Follow-up: ${completingItem?.customer_name ?? ""}`}
        subtitle="Record outcome and optionally schedule the next follow-up."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCompleteSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Outcome
            </label>
            <select
              value={compOutcome}
              onChange={(e) => setCompOutcome(e.target.value as CallOutcome)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            >
              {CALL_OUTCOMES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Customer Response
            </label>
            <input
              type="text"
              value={compResponse}
              onChange={(e) => setCompResponse(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Remarks *
            </label>
            <textarea
              rows={2}
              required
              value={compRemarks}
              onChange={(e) => setCompRemarks(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Next Follow-up Date &amp; Time (Optional)
            </label>
            <input
              type="datetime-local"
              value={compNextAt}
              onChange={(e) => setCompNextAt(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCompletingItem(null)}
              className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingComp}
              className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-sm font-semibold"
            >
              {savingComp ? "Saving..." : "Complete & Save"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
