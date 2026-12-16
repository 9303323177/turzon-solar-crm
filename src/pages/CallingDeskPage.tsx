import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Loader2,
  MessageSquare,
  Phone,
  PhoneCall,
  PhoneOff,
  Search,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { buildWhatsAppUrl } from "@/lib/leads";
import { formatDateTime } from "@/lib/validators";
import { Modal } from "@/components/ui/Modal";
import { LeadPriorityBadge, LeadStatusBadge } from "@/components/ui/StatusBadge";
import type { CallLog, CallOutcome, Lead, LeadStatus } from "@/types/database";

const CALLING_OUTCOMES: { value: CallOutcome; label: string; nextLeadStatus: LeadStatus }[] = [
  { value: "connected", label: "Connected Call", nextLeadStatus: "contacted" },
  { value: "interested", label: "Interested", nextLeadStatus: "interested" },
  { value: "not_reachable", label: "Not Reachable", nextLeadStatus: "not_contacted" },
  { value: "no_answer", label: "No Answer", nextLeadStatus: "followup_required" },
  { value: "not_interested", label: "Not Interested", nextLeadStatus: "not_interested" },
];

export function CallingDeskPage() {
  const { profile } = useAuth();
  const isBoss = profile?.role === "super_admin" || profile?.role === "admin";

  const [leads, setLeads] = useState<Lead[]>([]);
  const [todayCalls, setTodayCalls] = useState<CallLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showAllQueue, setShowAllQueue] = useState(isBoss);
  const [notice, setNotice] = useState<string | null>(null);

  // Call Outcome Logger Modal
  const [activeLead, setActiveLead] = useState<Lead | null>(null);
  const [outcome, setOutcome] = useState<CallOutcome>("connected");
  const [remarks, setRemarks] = useState("");
  const [nextFollowupAt, setNextFollowupAt] = useState("");
  const [savingCall, setSavingCall] = useState(false);

  const loadCallingData = useCallback(async () => {
    if (!supabase || !profile) return;
    setLoading(true);

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [leadsRes, callsRes] = await Promise.all([
      supabase
        .from("leads")
        .select("*")
        .not("lead_status", "in", "(won,lost,not_interested)")
        .order("next_followup_at", { ascending: true, nullsFirst: false })
        .limit(500),
      supabase
        .from("call_logs")
        .select("*")
        .gte("called_at", startOfToday.toISOString())
        .order("called_at", { ascending: false }),
    ]);

    setLeads((leadsRes.data as Lead[]) ?? []);
    setTodayCalls((callsRes.data as CallLog[]) ?? []);
    setLoading(false);
  }, [profile]);

  useEffect(() => {
    void loadCallingData();
  }, [loadCallingData]);

  const queueLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (!showAllQueue && l.assigned_calling_id !== profile?.id) return false;
      if (!q) return true;
      return (
        l.customer_name.toLowerCase().includes(q) ||
        l.mobile_number.toLowerCase().includes(q) ||
        l.lead_code.toLowerCase().includes(q) ||
        (l.city || "").toLowerCase().includes(q)
      );
    });
  }, [leads, showAllQueue, profile?.id, search]);

  const myTodayCalls = useMemo(
    () =>
      isBoss && showAllQueue
        ? todayCalls
        : todayCalls.filter((c) => c.caller_id === profile?.id),
    [todayCalls, isBoss, showAllQueue, profile?.id]
  );

  const dailyStats = useMemo(() => {
    const total = myTodayCalls.length;
    const connected = myTodayCalls.filter((c) =>
      ["connected", "interested", "callback_requested"].includes(c.outcome)
    ).length;
    const interested = myTodayCalls.filter((c) => c.outcome === "interested").length;
    const missed = myTodayCalls.filter((c) =>
      ["not_reachable", "no_answer"].includes(c.outcome)
    ).length;
    return { total, connected, interested, missed };
  }, [myTodayCalls]);

  const handleSaveCallLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile || !activeLead) return;
    setSavingCall(true);

    const nowIso = new Date().toISOString();
    const nextIso = nextFollowupAt ? new Date(nextFollowupAt).toISOString() : null;

    // 1. Append CRM call activity log (no unauthorized call audio recording)
    await supabase.from("call_logs").insert({
      lead_id: activeLead.id,
      caller_id: profile.id,
      customer_mobile: activeLead.mobile_number,
      outcome,
      remarks: remarks.trim(),
      next_followup_at: nextIso,
      called_at: nowIso,
    });

    // 2. Append scheduled follow-up if specified
    if (nextIso) {
      await supabase.from("followups").insert({
        lead_id: activeLead.id,
        customer_name: activeLead.customer_name,
        employee_id: profile.id,
        followup_at: nextIso,
        contact_method: "call",
        remarks: `Callback scheduled after call (${outcome}): ${remarks.trim()}`,
        status: "scheduled",
      });
    }

    // 3. Update lead contact timestamp & status
    const outcomeMeta = CALLING_OUTCOMES.find((o) => o.value === outcome);
    await supabase
      .from("leads")
      .update({
        last_contact_at: nowIso,
        next_followup_at: nextIso ?? activeLead.next_followup_at,
        lead_status: outcomeMeta?.nextLeadStatus ?? "contacted",
      })
      .eq("id", activeLead.id);

    setSavingCall(false);
    setActiveLead(null);
    setRemarks("");
    setNextFollowupAt("");
    setNotice(`Logged call outcome (${outcome.replace("_", " ")}) for ${activeLead.customer_name}.`);
    await loadCallingData();
  };

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-[#0A1D37] text-white p-5 sm:p-6 shadow-sm border border-[#1E3A5F] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <img
          src="/images/solar-operations.jpg"
          alt="TURZON SOLAR calling operations"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-35"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#071529]/95 via-[#0A1D37]/85 to-[#0A1D37]/65"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            Telecalling Operations
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold mt-0.5">
            Calling Executive Desk
          </h2>
          <p className="text-xs sm:text-sm text-slate-200 mt-0.5">
            Click-to-call outreach, instant call outcome logging, and daily call report
          </p>
        </div>

        {isBoss && (
          <label className="relative z-10 inline-flex items-center gap-2 text-xs font-semibold text-white bg-white/10 backdrop-blur-sm border border-white/20 px-3.5 py-2 rounded-xl cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={showAllQueue}
              onChange={(e) => setShowAllQueue(e.target.checked)}
            />
            Show All Executive Leads
          </label>
        )}
      </section>

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* Daily Call Report Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="crm-surface rounded-2xl p-4 sm:p-5 border-t-[3px] border-t-[#0A1D37] dark:border-t-sky-400 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">
              Today&apos;s Calls
            </div>
            <div className="mt-1.5 font-display text-2xl font-extrabold tabular-nums">
              {dailyStats.total}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#0A1D37]/10 dark:bg-sky-400/15 text-[#0A1D37] dark:text-sky-300 flex items-center justify-center shrink-0">
            <PhoneCall className="w-5 h-5" />
          </div>
        </div>

        <div className="crm-surface rounded-2xl p-4 sm:p-5 border-t-[3px] border-t-emerald-500 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">
              Connected
            </div>
            <div className="mt-1.5 font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {dailyStats.connected}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="crm-surface rounded-2xl p-4 sm:p-5 border-t-[3px] border-t-amber-500 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">
              Interested
            </div>
            <div className="mt-1.5 font-display text-2xl font-extrabold text-amber-500 tabular-nums">
              {dailyStats.interested}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>

        <div className="crm-surface rounded-2xl p-4 sm:p-5 border-t-[3px] border-t-rose-500 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">
              No Answer / Missed
            </div>
            <div className="mt-1.5 font-display text-2xl font-extrabold tabular-nums">
              {dailyStats.missed}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
            <PhoneOff className="w-5 h-5" />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calling Queue */}
        <div className="lg:col-span-2 space-y-4">
          <div className="crm-surface rounded-2xl p-4">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search assigned queue by customer name, phone, or city..."
                className="crm-input w-full rounded-xl pl-10 pr-4 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-3">
            {loading ? (
              <div className="crm-surface rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
                <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                Loading calling queue...
              </div>
            ) : queueLeads.length === 0 ? (
              <div className="crm-surface rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
                No active calling leads in your queue.
              </div>
            ) : (
              queueLeads.map((lead) => (
                <div
                  key={lead.id}
                  className="crm-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/leads/${lead.id}`}
                        className="font-semibold text-sm text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                      >
                        {lead.customer_name}
                      </Link>
                      <span className="font-mono text-xs text-[var(--text-muted)]">
                        {lead.lead_code}
                      </span>
                      <LeadStatusBadge status={lead.lead_status} />
                      <LeadPriorityBadge priority={lead.lead_priority} />
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {lead.mobile_number}
                      {lead.city ? ` · ${lead.city}` : ""}
                      {lead.solar_capacity_kw ? ` · ${lead.solar_capacity_kw} kW` : ""}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      Next follow-up: {formatDateTime(lead.next_followup_at)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={`tel:${lead.mobile_number}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B1F3A] hover:bg-[#14345E] text-white text-xs font-semibold"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Click to Call
                    </a>
                    <a
                      href={buildWhatsAppUrl(lead.whatsapp_number || lead.mobile_number)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-emerald-600 dark:text-emerald-400"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveLead(lead);
                        setOutcome("connected");
                        setRemarks("");
                        setNextFollowupAt("");
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold"
                    >
                      Log Call Outcome
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Today's Call Log Report */}
        <section className="crm-surface rounded-2xl p-5 space-y-3 h-fit">
          <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
            Daily Call Report ({myTodayCalls.length})
          </h3>
          {myTodayCalls.length === 0 ? (
            <div className="crm-surface-subtle rounded-xl p-5 text-center text-xs text-[var(--text-muted)]">
              No calls logged today yet.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto">
              {myTodayCalls.map((c) => (
                <div key={c.id} className="crm-surface-subtle rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold capitalize text-[var(--text-primary)]">
                      {c.outcome.replace("_", " ")}
                    </span>
                    <span className="text-[var(--text-muted)]">{formatDateTime(c.called_at)}</span>
                  </div>
                  <div className="font-mono text-xs text-[var(--text-secondary)]">
                    {c.customer_mobile}
                  </div>
                  {c.remarks && <div className="text-xs text-[var(--text-muted)]">{c.remarks}</div>}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Call Outcome Modal */}
      <Modal
        open={Boolean(activeLead)}
        onClose={() => setActiveLead(null)}
        title={`Log Call Outcome: ${activeLead?.customer_name ?? ""}`}
        subtitle={activeLead ? `Mobile: ${activeLead.mobile_number}` : undefined}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveCallLog} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Call Outcome *
            </label>
            <div className="grid grid-cols-1 gap-2">
              {CALLING_OUTCOMES.map((o) => (
                <label
                  key={o.value}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-sm cursor-pointer ${
                    outcome === o.value
                      ? "border-[var(--accent-primary)] bg-emerald-500/10 font-semibold"
                      : "border-[var(--border-subtle)]"
                  }`}
                >
                  <input
                    type="radio"
                    name="call-outcome"
                    value={o.value}
                    checked={outcome === o.value}
                    onChange={() => setOutcome(o.value)}
                  />
                  <span>{o.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Call Remarks *
            </label>
            <textarea
              rows={2}
              required
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Summary of conversation..."
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Next Follow-up Date &amp; Time
            </label>
            <input
              type="datetime-local"
              value={nextFollowupAt}
              onChange={(e) => setNextFollowupAt(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setActiveLead(null)}
              className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCall}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-sm font-semibold"
            >
              {savingCall && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Call Activity
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
