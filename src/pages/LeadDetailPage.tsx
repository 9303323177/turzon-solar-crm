import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import {
  buildWhatsAppUrl,
  CALL_OUTCOMES,
  CONTACT_METHODS,
  getLeadSourceLabel,
  LEAD_STATUSES,
} from "@/lib/leads";
import { formatCurrencyINR, formatDateTime } from "@/lib/validators";
import {
  FollowupStatusBadge,
  LeadPriorityBadge,
  LeadStatusBadge,
} from "@/components/ui/StatusBadge";
import type {
  CallLog,
  CallOutcome,
  ContactMethod,
  Followup,
  Lead,
  LeadAssignment,
  LeadStatus,
  Profile,
} from "@/types/database";

export function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile, can } = useAuth();

  const [lead, setLead] = useState<Lead | null>(null);
  const [followups, setFollowups] = useState<Followup[]>([]);
  const [assignments, setAssignments] = useState<LeadAssignment[]>([]);
  const [callLogs, setCallLogs] = useState<CallLog[]>([]);
  const [staff, setStaff] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Append-only Follow-up Form
  const [method, setMethod] = useState<ContactMethod>("call");
  const [outcome, setOutcome] = useState<CallOutcome>("connected");
  const [customerResponse, setCustomerResponse] = useState("");
  const [remarks, setRemarks] = useState("");
  const [nextFollowupAt, setNextFollowupAt] = useState("");
  const [newStatus, setNewStatus] = useState<LeadStatus>("contacted");
  const [savingFollowup, setSavingFollowup] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!supabase || !id) return;
    setLoading(true);
    setError(null);

    const [leadRes, followRes, assignRes, callsRes, staffRes] = await Promise.all([
      supabase.from("leads").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("followups")
        .select("*")
        .eq("lead_id", id)
        .order("followup_at", { ascending: false }),
      supabase
        .from("lead_assignments")
        .select("*")
        .eq("lead_id", id)
        .order("created_at", { ascending: false }),
      supabase
        .from("call_logs")
        .select("*")
        .eq("lead_id", id)
        .order("called_at", { ascending: false }),
      supabase.from("profiles").select("*").eq("is_active", true),
    ]);

    if (leadRes.error || !leadRes.data) {
      setError(leadRes.error?.message ?? "Lead not found or access restricted.");
      setLoading(false);
      return;
    }

    const loadedLead = leadRes.data as Lead;
    setLead(loadedLead);
    setNewStatus(loadedLead.lead_status);
    setFollowups((followRes.data as Followup[]) ?? []);
    setAssignments((assignRes.data as LeadAssignment[]) ?? []);
    setCallLogs((callsRes.data as CallLog[]) ?? []);
    setStaff((staffRes.data as Profile[]) ?? []);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const staffName = (uid: string | null) =>
    uid ? staff.find((p) => p.id === uid)?.full_name ?? "Employee" : "Unassigned";

  const handleLogFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile || !lead) return;

    setSavingFollowup(true);
    setError(null);

    const nowIso = new Date().toISOString();
    const nextIso = nextFollowupAt ? new Date(nextFollowupAt).toISOString() : null;

    // 1. Append completed interaction record (never overwrite historical entries)
    const { error: fErr } = await supabase.from("followups").insert({
      lead_id: lead.id,
      customer_name: lead.customer_name,
      employee_id: profile.id,
      followup_at: nowIso,
      contact_method: method,
      call_outcome: outcome,
      customer_response: customerResponse.trim(),
      remarks: remarks.trim(),
      next_followup_at: nextIso,
      status: "completed",
      completed_at: nowIso,
    });

    if (fErr) {
      setError(fErr.message);
      setSavingFollowup(false);
      return;
    }

    // 2. If next follow-up is scheduled, append a scheduled follow-up item
    if (nextIso) {
      await supabase.from("followups").insert({
        lead_id: lead.id,
        customer_name: lead.customer_name,
        employee_id: profile.id,
        followup_at: nextIso,
        contact_method: method,
        remarks: `Scheduled follow-up: ${remarks.trim() || "Callback"}`,
        status: "scheduled",
      });
    }

    // 3. Update lead last_contact_at, next_followup_at, status
    await supabase
      .from("leads")
      .update({
        last_contact_at: nowIso,
        next_followup_at: nextIso ?? lead.next_followup_at,
        lead_status: newStatus,
      })
      .eq("id", lead.id);

    setCustomerResponse("");
    setRemarks("");
    setNextFollowupAt("");
    setSavingFollowup(false);
    setNotice("Follow-up interaction appended to customer timeline.");
    await loadDetail();
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-[var(--text-muted)]">
        <Loader2 className="w-6 h-6 animate-spin inline mr-2" />
        Loading lead profile...
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="crm-surface rounded-2xl p-8 max-w-lg mx-auto text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="font-display text-lg font-bold">Lead Unavailable</h2>
        <p className="text-sm text-[var(--text-muted)]">{error}</p>
        <Link to="/leads" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-primary)]">
          <ArrowLeft className="w-4 h-4" /> Back to Leads
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/leads"
            className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Back to leads"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                {lead.customer_name}
              </h2>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
                {lead.lead_code}
              </span>
              <LeadStatusBadge status={lead.lead_status} />
              <LeadPriorityBadge priority={lead.lead_priority} />
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Created {formatDateTime(lead.created_at)} · Source: {getLeadSourceLabel(lead.lead_source)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`tel:${lead.mobile_number}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold"
          >
            <Phone className="w-4 h-4" />
            Call {lead.mobile_number}
          </a>
          <a
            href={buildWhatsAppUrl(lead.whatsapp_number || lead.mobile_number)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
          >
            <MessageSquare className="w-4 h-4" />
            WhatsApp
          </a>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Customer & Solar Specifications */}
        <div className="space-y-5">
          <section className="crm-surface rounded-2xl p-5 space-y-3 text-sm">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Customer &amp; Solar Profile
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <Phone className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>{lead.mobile_number}</span>
              </div>
              {lead.email && (
                <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <Mail className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{lead.email}</span>
                </div>
              )}
              <div className="flex items-start gap-2 text-[var(--text-secondary)]">
                <MapPin className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0 mt-0.5" />
                <span>
                  {[lead.full_address, lead.city, lead.state].filter(Boolean).join(", ") || "Address not recorded"}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[var(--text-muted)]">Category</div>
                <div className="font-semibold capitalize">{lead.customer_category}</div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Property</div>
                <div className="font-semibold">{lead.property_type}</div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Solar Capacity</div>
                <div className="font-semibold">
                  {lead.solar_capacity_kw ? `${lead.solar_capacity_kw} kW` : "—"}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Monthly Bill</div>
                <div className="font-semibold">
                  {lead.electricity_bill ? formatCurrencyINR(lead.electricity_bill) : "—"}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Est. Budget</div>
                <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {lead.estimated_budget ? formatCurrencyINR(lead.estimated_budget) : "—"}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Last Contact</div>
                <div className="font-semibold">{formatDateTime(lead.last_contact_at)}</div>
              </div>
            </div>

            {lead.remarks && (
              <div className="pt-3 border-t border-[var(--border-subtle)] text-xs">
                <div className="text-[var(--text-muted)] mb-1">Remarks</div>
                <p className="text-[var(--text-primary)]">{lead.remarks}</p>
              </div>
            )}
          </section>

          {/* Assignment History */}
          <section className="crm-surface rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[var(--accent-primary)]" />
              <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                Assigned Team &amp; History
              </h3>
            </div>
            <div className="crm-surface-subtle rounded-xl p-3 text-xs space-y-1">
              <div>
                Calling Executive: <strong>{staffName(lead.assigned_calling_id)}</strong>
              </div>
              <div>
                Sales Executive: <strong>{staffName(lead.assigned_sales_id)}</strong>
              </div>
            </div>
            {assignments.length > 0 && (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {assignments.map((a) => (
                  <div key={a.id} className="text-xs border-l-2 border-emerald-500/50 pl-2.5 py-0.5">
                    <div className="font-medium text-[var(--text-primary)]">
                      {a.note || "Assignment updated"}
                    </div>
                    <div className="text-[var(--text-muted)]">
                      By {staffName(a.assigned_by)} · {formatDateTime(a.created_at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right: Log New Follow-up + Complete Immutable Timeline */}
        <div className="lg:col-span-2 space-y-5">
          {can("followups", "create") && (
            <form onSubmit={handleLogFollowup} className="crm-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <CalendarPlus className="w-4 h-4 text-[var(--accent-primary)]" />
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Log Follow-up &amp; Schedule Next Action
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Contact Method
                  </label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as ContactMethod)}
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
                    Outcome
                  </label>
                  <select
                    value={outcome}
                    onChange={(e) => setOutcome(e.target.value as CallOutcome)}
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
                    Update Lead Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as LeadStatus)}
                    className="crm-input w-full rounded-xl px-3 py-2 text-sm"
                  >
                    {LEAD_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Customer Response
                  </label>
                  <input
                    type="text"
                    value={customerResponse}
                    onChange={(e) => setCustomerResponse(e.target.value)}
                    placeholder="What did the customer say?"
                    className="crm-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Next Follow-up Date/Time
                  </label>
                  <input
                    type="datetime-local"
                    value={nextFollowupAt}
                    onChange={(e) => setNextFollowupAt(e.target.value)}
                    className="crm-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Remarks *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Detailed follow-up notes (preserved permanently in timeline)..."
                    className="crm-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingFollowup}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {savingFollowup && <Loader2 className="w-4 h-4 animate-spin" />}
                  Append Follow-up Record
                </button>
              </div>
            </form>
          )}

          {/* Customer Follow-up Timeline (Append-Only) */}
          <section className="crm-surface rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Follow-up &amp; Call Timeline ({followups.length + callLogs.length} entries)
            </h3>

            {followups.length === 0 && callLogs.length === 0 ? (
              <div className="crm-surface-subtle rounded-xl p-6 text-center text-xs text-[var(--text-muted)]">
                No follow-ups or calls recorded for this lead yet.
              </div>
            ) : (
              <div className="space-y-3">
                {followups.map((f) => (
                  <div key={f.id} className="crm-surface-subtle rounded-xl p-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FollowupStatusBadge status={f.status} />
                        <span className="text-xs font-semibold capitalize text-[var(--text-primary)]">
                          {f.contact_method.replace("_", " ")}
                          {f.call_outcome ? ` · ${f.call_outcome.replace("_", " ")}` : ""}
                        </span>
                      </div>
                      <span className="text-xs text-[var(--text-muted)]">
                        {formatDateTime(f.followup_at)} · {staffName(f.employee_id)}
                      </span>
                    </div>
                    {f.customer_response && (
                      <div className="text-xs text-[var(--text-secondary)]">
                        <strong>Response:</strong> {f.customer_response}
                      </div>
                    )}
                    {f.remarks && (
                      <div className="text-xs text-[var(--text-primary)]">{f.remarks}</div>
                    )}
                  </div>
                ))}

                {callLogs.map((c) => (
                  <div
                    key={c.id}
                    className="crm-surface-subtle rounded-xl p-3.5 space-y-1 border-l-4 border-l-amber-500"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[var(--text-primary)] capitalize">
                        Call Desk Log · {c.outcome.replace("_", " ")}
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {formatDateTime(c.called_at)} · {staffName(c.caller_id)}
                      </span>
                    </div>
                    {c.remarks && <div className="text-xs text-[var(--text-secondary)]">{c.remarks}</div>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
