import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Edit3,
  IndianRupee,
  Loader2,
  Plus,
  Search,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { getSalesStageMeta, SALES_STAGES } from "@/lib/sales";
import { formatCurrencyINR, formatDateTime } from "@/lib/validators";
import { Modal } from "@/components/ui/Modal";
import type { Lead, Profile, SalesDeal, SalesStage } from "@/types/database";

export function SalesPipelinePage() {
  const { profile, can } = useAuth();
  const canCreate = can("sales", "create");
  const canEdit = can("sales", "edit");

  const [deals, setDeals] = useState<SalesDeal[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [staff, setStaff] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragDealId, setDragDealId] = useState<string | null>(null);

  // Deal Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<SalesDeal | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState("");
  const [title, setTitle] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [stage, setStage] = useState<SalesStage>("new_opportunity");
  const [capacityKw, setCapacityKw] = useState("5");
  const [estimatedValue, setEstimatedValue] = useState("285000");
  const [siteVisitDate, setSiteVisitDate] = useState("");
  const [siteVisitNotes, setSiteVisitNotes] = useState("");
  const [negotiationNotes, setNegotiationNotes] = useState("");
  const [assignedSalesId, setAssignedSalesId] = useState("");
  const [saving, setSaving] = useState(false);

  const loadPipeline = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    const [dealsRes, leadsRes, staffRes] = await Promise.all([
      supabase.from("sales_deals").select("*").order("updated_at", { ascending: false }).limit(500),
      supabase.from("leads").select("*").order("created_at", { ascending: false }).limit(500),
      supabase.from("profiles").select("*").eq("is_active", true).order("full_name"),
    ]);

    if (dealsRes.error) setError(dealsRes.error.message);
    else setDeals((dealsRes.data as SalesDeal[]) ?? []);

    setLeads((leadsRes.data as Lead[]) ?? []);
    setStaff((staffRes.data as Profile[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadPipeline();
  }, [loadPipeline]);

  const filteredDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return deals;
    return deals.filter(
      (d) =>
        d.customer_name.toLowerCase().includes(q) ||
        d.deal_code.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        d.customer_phone.toLowerCase().includes(q)
    );
  }, [deals, search]);

  const stats = useMemo(() => {
    const active = deals.filter((d) => !["won", "lost"].includes(d.stage));
    const pipelineVal = active.reduce((s, d) => s + (Number(d.estimated_value) || 0), 0);
    const wonVal = deals
      .filter((d) => d.stage === "won")
      .reduce((s, d) => s + (Number(d.estimated_value) || 0), 0);
    const visits = deals.filter((d) => d.stage === "site_visit").length;
    return { activeCount: active.length, pipelineVal, wonVal, visits };
  }, [deals]);

  const openCreateModal = () => {
    setEditingDeal(null);
    setSelectedLeadId("");
    setTitle("");
    setCustomerName("");
    setCustomerPhone("");
    setStage("new_opportunity");
    setCapacityKw("5");
    setEstimatedValue("285000");
    setSiteVisitDate("");
    setSiteVisitNotes("");
    setNegotiationNotes("");
    setAssignedSalesId(profile?.id ?? "");
    setModalOpen(true);
  };

  const openEditModal = (deal: SalesDeal) => {
    setEditingDeal(deal);
    setSelectedLeadId(deal.lead_id ?? "");
    setTitle(deal.title);
    setCustomerName(deal.customer_name);
    setCustomerPhone(deal.customer_phone);
    setStage(deal.stage);
    setCapacityKw(String(deal.solar_capacity_kw));
    setEstimatedValue(String(deal.estimated_value));
    setSiteVisitDate(deal.site_visit_date ? deal.site_visit_date.slice(0, 16) : "");
    setSiteVisitNotes(deal.site_visit_notes);
    setNegotiationNotes(deal.negotiation_notes);
    setAssignedSalesId(deal.assigned_sales_id ?? "");
    setModalOpen(true);
  };

  const handleLeadSelect = (leadId: string) => {
    setSelectedLeadId(leadId);
    const lead = leads.find((l) => l.id === leadId);
    if (!lead) return;
    setCustomerName(lead.customer_name);
    setCustomerPhone(lead.mobile_number);
    setCapacityKw(String(lead.solar_capacity_kw ?? 5));
    setEstimatedValue(String(lead.estimated_budget ?? 285000));
    setTitle(`${lead.solar_capacity_kw ?? 5} kW Rooftop Solar - ${lead.customer_name}`);
    if (lead.assigned_sales_id) setAssignedSalesId(lead.assigned_sales_id);
  };

  const handleSaveDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile) return;
    setSaving(true);
    setError(null);

    const payload = {
      lead_id: selectedLeadId || null,
      title: title.trim() || `${capacityKw} kW Solar - ${customerName}`,
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim(),
      stage,
      solar_capacity_kw: Number(capacityKw) || 0,
      estimated_value: Number(estimatedValue) || 0,
      site_visit_date: siteVisitDate ? new Date(siteVisitDate).toISOString() : null,
      site_visit_notes: siteVisitNotes.trim(),
      negotiation_notes: negotiationNotes.trim(),
      order_confirmed: stage === "won",
      closed_at: stage === "won" || stage === "lost" ? new Date().toISOString() : null,
      assigned_sales_id: assignedSalesId || null,
    };

    if (!editingDeal) {
      const { error: insErr } = await supabase
        .from("sales_deals")
        .insert({ ...payload, created_by: profile.id });
      if (insErr) {
        setError(insErr.message);
        setSaving(false);
        return;
      }
      setNotice(`Deal created for ${payload.customer_name}.`);
    } else {
      const { error: upErr } = await supabase
        .from("sales_deals")
        .update(payload)
        .eq("id", editingDeal.id);
      if (upErr) {
        setError(upErr.message);
        setSaving(false);
        return;
      }
      setNotice(`Updated deal ${editingDeal.deal_code}.`);
    }

    if (payload.lead_id && stage === "won") {
      await supabase.rpc("convert_won_lead_to_customer", { p_lead_id: payload.lead_id });
    }

    setSaving(false);
    setModalOpen(false);
    await loadPipeline();
  };

  const moveDealStage = async (deal: SalesDeal, nextStage: SalesStage) => {
    if (!supabase || !canEdit || deal.stage === nextStage) return;

    const { error: upErr } = await supabase
      .from("sales_deals")
      .update({
        stage: nextStage,
        order_confirmed: nextStage === "won",
        closed_at: nextStage === "won" || nextStage === "lost" ? new Date().toISOString() : null,
      })
      .eq("id", deal.id);

    if (upErr) {
      setError(upErr.message);
      return;
    }

    if (nextStage === "won" && deal.lead_id) {
      await supabase.rpc("convert_won_lead_to_customer", { p_lead_id: deal.lead_id });
      setNotice(`${deal.deal_code} marked WON and auto-converted to Customer.`);
    } else {
      setNotice(`Moved ${deal.deal_code} to ${getSalesStageMeta(nextStage).label}.`);
    }

    await loadPipeline();
  };

  const salesStaff = staff.filter((p) =>
    ["sales_executive", "admin", "super_admin"].includes(p.role)
  );
  const existingLeadIds = new Set(deals.map((d) => d.lead_id).filter(Boolean));
  const availableLeads = leads.filter((l) => !existingLeadIds.has(l.id));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Sales Team &amp; Kanban Pipeline
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Drag cards or use stage selectors to advance opportunities from inquiry to order confirmation
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Sales Deal
          </button>
        )}
      </div>

      {/* Pipeline Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="crm-surface rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
            Active Opportunities
          </div>
          <div className="mt-1.5 font-display text-xl font-extrabold">{stats.activeCount}</div>
        </div>
        <div className="crm-surface rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)] flex items-center justify-between">
            <span>Open Pipeline Value</span>
            <IndianRupee className="w-4 h-4 text-[#0B1F3A] dark:text-sky-400" />
          </div>
          <div className="mt-1.5 font-display text-xl font-extrabold">
            {formatCurrencyINR(stats.pipelineVal)}
          </div>
        </div>
        <div className="crm-surface rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
            Site Visits Active
          </div>
          <div className="mt-1.5 font-display text-xl font-extrabold text-violet-600 dark:text-violet-400">
            {stats.visits}
          </div>
        </div>
        <div className="crm-surface rounded-2xl p-4">
          <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)] flex items-center justify-between">
            <span>Closed Won Value</span>
            <Sparkles className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-1.5 font-display text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatCurrencyINR(stats.wonVal)}
          </div>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {notice}
          </span>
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

      {/* Search */}
      <div className="crm-surface rounded-2xl p-3.5">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search deals by customer, phone, or deal code..."
            className="crm-input w-full rounded-xl pl-10 pr-4 py-2 text-sm"
          />
        </div>
      </div>

      {/* Kanban Board */}
      {loading ? (
        <div className="crm-surface rounded-2xl p-12 text-center text-sm text-[var(--text-muted)]">
          <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
          Loading sales pipeline...
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {SALES_STAGES.map((col) => {
            const colDeals = filteredDeals.filter((d) => d.stage === col.value);
            const colTotal = colDeals.reduce((s, d) => s + (Number(d.estimated_value) || 0), 0);
            return (
              <div
                key={col.value}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  const dragged = deals.find((d) => d.id === dragDealId);
                  if (dragged) void moveDealStage(dragged, col.value);
                  setDragDealId(null);
                }}
                className={`w-[290px] shrink-0 crm-surface rounded-2xl border-t-4 ${col.headerAccent} flex flex-col max-h-[680px]`}
              >
                <div className="p-3.5 border-b border-[var(--border-subtle)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">{col.label}</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg-surface-subtle)]">
                      {colDeals.length}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-[var(--text-muted)] mt-1">
                    {formatCurrencyINR(colTotal)}
                  </div>
                </div>

                <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                  {colDeals.length === 0 ? (
                    <div className="text-center py-8 text-xs text-[var(--text-muted)]">
                      Drop deal here
                    </div>
                  ) : (
                    colDeals.map((deal) => (
                      <div
                        key={deal.id}
                        draggable={canEdit}
                        onDragStart={() => setDragDealId(deal.id)}
                        className="crm-surface-subtle rounded-xl p-3 space-y-2 cursor-grab active:cursor-grabbing"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-mono text-[var(--text-muted)]">
                              {deal.deal_code}
                            </div>
                            <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                              {deal.customer_name}
                            </div>
                          </div>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(deal)}
                              className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              title="Edit deal"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[var(--accent-primary)]">
                            {deal.solar_capacity_kw} kW
                          </span>
                          <span className="font-mono font-bold text-[var(--text-primary)]">
                            {formatCurrencyINR(deal.estimated_value)}
                          </span>
                        </div>

                        {deal.site_visit_date && (
                          <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                            <Calendar className="w-3 h-3" />
                            Visit: {formatDateTime(deal.site_visit_date)}
                          </div>
                        )}

                        {canEdit && (
                          <select
                            value={deal.stage}
                            onChange={(e) => void moveDealStage(deal, e.target.value as SalesStage)}
                            aria-label={`Move ${deal.customer_name} stage`}
                            className="crm-input w-full rounded-lg px-2 py-1 text-xs"
                          >
                            {SALES_STAGES.map((s) => (
                              <option key={s.value} value={s.value}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        )}

                        <div className="flex items-center justify-between pt-1 text-[11px]">
                          <Link
                            to={`/quotations?deal=${deal.id}`}
                            className="font-semibold text-[#0B1F3A] dark:text-sky-300 hover:underline"
                          >
                            Create Quote
                          </Link>
                          {deal.customer_id ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                              <UserCheck className="w-3 h-3" /> Customer
                            </span>
                          ) : deal.lead_id ? (
                            <Link
                              to={`/leads/${deal.lead_id}`}
                              className="text-[var(--text-muted)] hover:underline"
                            >
                              Lead Profile
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Deal Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingDeal ? `Edit Deal (${editingDeal.deal_code})` : "Create Sales Deal"}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveDeal} className="space-y-4">
          {!editingDeal && availableLeads.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Link Existing Lead (Optional)
              </label>
              <select
                value={selectedLeadId}
                onChange={(e) => handleLeadSelect(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="">Standalone Opportunity</option>
                {availableLeads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.customer_name} ({l.lead_code}) — {l.solar_capacity_kw ?? "?"} kW
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Deal Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. 10 kW Commercial Rooftop Solar"
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Customer Name *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Customer Phone *
              </label>
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Solar Capacity (kW)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={capacityKw}
                onChange={(e) => setCapacityKw(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Estimated Deal Value (INR)
              </label>
              <input
                type="number"
                step="1000"
                min={0}
                value={estimatedValue}
                onChange={(e) => setEstimatedValue(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Pipeline Stage
              </label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as SalesStage)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              >
                {SALES_STAGES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Sales Executive
              </label>
              <select
                value={assignedSalesId}
                onChange={(e) => setAssignedSalesId(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="">Unassigned</option>
                {salesStaff.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Site Visit Date &amp; Time
              </label>
              <input
                type="datetime-local"
                value={siteVisitDate}
                onChange={(e) => setSiteVisitDate(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Site Visit Notes
              </label>
              <textarea
                rows={2}
                value={siteVisitNotes}
                onChange={(e) => setSiteVisitNotes(e.target.value)}
                placeholder="Shadow analysis, roof type, earthing & inverter location..."
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Negotiation / Order Confirmation Notes
              </label>
              <textarea
                rows={2}
                value={negotiationNotes}
                onChange={(e) => setNegotiationNotes(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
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
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-sm font-semibold"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingDeal ? "Save Deal" : "Create Deal"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
