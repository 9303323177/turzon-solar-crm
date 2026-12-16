import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Eye,
  IndianRupee,
  Loader2,
  Phone,
  Plus,
  Search,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { CUSTOMER_CATEGORIES, PROPERTY_TYPES } from "@/lib/leads";
import { PAYMENT_MODES } from "@/lib/sales";
import { formatCurrencyINR, formatDateOnly } from "@/lib/validators";
import { Modal } from "@/components/ui/Modal";
import type {
  Customer,
  CustomerCategory,
  Followup,
  Lead,
  Payment,
  Project,
  Quotation,
} from "@/types/database";

export function CustomersPage() {
  const { profile, can } = useAuth();
  const canCreate = can("customers", "create");

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Convert Won Lead Modal
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertLeadId, setConvertLeadId] = useState("");
  const [converting, setConverting] = useState(false);

  // Add Customer Modal
  const [addOpen, setAddOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [stateVal, setStateVal] = useState("");
  const [address, setAddress] = useState("");
  const [category, setCategory] = useState<CustomerCategory>("residential");
  const [capacityKw, setCapacityKw] = useState("5");
  const [propertyType, setPropertyType] = useState(PROPERTY_TYPES[0]);
  const [saving, setSaving] = useState(false);

  // Customer 360 Detail Modal
  const [detailCustomer, setDetailCustomer] = useState<Customer | null>(null);
  const [detailQuotes, setDetailQuotes] = useState<Quotation[]>([]);
  const [detailProjects, setDetailProjects] = useState<Project[]>([]);
  const [detailPayments, setDetailPayments] = useState<Payment[]>([]);
  const [detailFollowups, setDetailFollowups] = useState<Followup[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Quick Payment inside Customer 360
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState(PAYMENT_MODES[0]);
  const [payMilestone, setPayMilestone] = useState("Advance");
  const [payRef, setPayRef] = useState("");
  const [savingPay, setSavingPay] = useState(false);

  const loadCustomers = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    const [custRes, leadsRes] = await Promise.all([
      supabase.from("customers").select("*").order("created_at", { ascending: false }).limit(500),
      supabase.from("leads").select("*").order("created_at", { ascending: false }).limit(500),
    ]);

    if (custRes.error) setError(custRes.error.message);
    else setCustomers((custRes.data as Customer[]) ?? []);

    setLeads((leadsRes.data as Lead[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.full_name.toLowerCase().includes(q) ||
        c.customer_code.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const convertedLeadIds = new Set(customers.map((c) => c.lead_id).filter(Boolean));
  const convertibleLeads = leads.filter((l) => !convertedLeadIds.has(l.id));

  const openCustomer360 = async (cust: Customer) => {
    if (!supabase) return;
    setDetailCustomer(cust);
    setDetailLoading(true);

    const [qRes, pRes, payRes, fRes] = await Promise.all([
      supabase.from("quotations").select("*").eq("customer_id", cust.id).order("created_at", { ascending: false }),
      supabase.from("projects").select("*").eq("customer_id", cust.id).order("created_at", { ascending: false }),
      supabase.from("payments").select("*").eq("customer_id", cust.id).order("payment_date", { ascending: false }),
      cust.lead_id
        ? supabase.from("followups").select("*").eq("lead_id", cust.lead_id).order("followup_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);

    setDetailQuotes((qRes.data as Quotation[]) ?? []);
    setDetailProjects((pRes.data as Project[]) ?? []);
    setDetailPayments((payRes.data as Payment[]) ?? []);
    setDetailFollowups((fRes.data as Followup[]) ?? []);
    setDetailLoading(false);
  };

  const handleConvertLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !convertLeadId) return;
    setConverting(true);
    setError(null);

    const { error: rpcErr } = await supabase.rpc("convert_won_lead_to_customer", {
      p_lead_id: convertLeadId,
    });

    setConverting(false);
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }

    setConvertOpen(false);
    setConvertLeadId("");
    setNotice("Won lead converted to Customer without duplicates.");
    await loadCustomers();
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile) return;
    setSaving(true);
    setError(null);

    const { error: insErr } = await supabase.from("customers").insert({
      full_name: fullName.trim(),
      phone: phone.trim(),
      email: email.trim() || null,
      city: city.trim(),
      state: stateVal.trim(),
      address: address.trim(),
      customer_category: category,
      solar_capacity_kw: capacityKw ? Number(capacityKw) : null,
      property_type: propertyType,
      assigned_sales_id: profile.id,
      created_by: profile.id,
    });

    setSaving(false);
    if (insErr) {
      setError(insErr.message);
      return;
    }

    setAddOpen(false);
    setFullName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setNotice("Customer added to directory.");
    await loadCustomers();
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile || !detailCustomer) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) return;

    setSavingPay(true);
    const { error: pErr } = await supabase.from("payments").insert({
      customer_id: detailCustomer.id,
      project_id: detailProjects[0]?.id ?? null,
      amount: amt,
      payment_mode: payMode,
      milestone: payMilestone,
      reference_number: payRef.trim(),
      recorded_by: profile.id,
    });

    setSavingPay(false);
    if (!pErr) {
      setPayAmount("");
      setPayRef("");
      await openCustomer360(detailCustomer);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Central Customer Database
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            {customers.length} verified customer{customers.length === 1 ? "" : "s"} · Duplicate phone
            protection enabled
          </p>
        </div>

        {canCreate && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setConvertOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0B1F3A] text-white text-xs sm:text-sm font-semibold"
            >
              <UserPlus className="w-4 h-4" />
              Convert Won Lead
            </button>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs sm:text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Add Customer
            </button>
          </div>
        )}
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

      <div className="crm-surface rounded-2xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer ID, name, phone, or city..."
            className="crm-input w-full rounded-xl pl-10 pr-4 py-2 text-sm"
          />
        </div>
      </div>

      <div className="crm-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Contact</th>
                <th className="py-3.5 px-4">Location</th>
                <th className="py-3.5 px-4">Solar Spec</th>
                <th className="py-3.5 px-4">Created</th>
                <th className="py-3.5 px-4 text-right">360° View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[var(--text-muted)]">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    Loading customers...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[var(--text-muted)]">
                    <Building2 className="w-5 h-5 inline mr-2 opacity-60" />
                    No customers yet. Convert a won lead or add a customer.
                  </td>
                </tr>
              ) : (
                filtered.map((cust) => (
                  <tr key={cust.id} className="hover:bg-[var(--bg-surface-subtle)]">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[var(--text-primary)]">{cust.full_name}</div>
                      <div className="font-mono text-xs text-[var(--text-muted)]">
                        {cust.customer_code}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <a
                        href={`tel:${cust.phone}`}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--accent-primary)] hover:underline"
                      >
                        <Phone className="w-3 h-3" /> {cust.phone}
                      </a>
                      <div className="text-[var(--text-muted)]">{cust.email || "—"}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                      {[cust.city, cust.state].filter(Boolean).join(", ") || "—"}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <div className="font-semibold capitalize">{cust.customer_category}</div>
                      <div className="text-[var(--text-muted)]">
                        {cust.solar_capacity_kw ? `${cust.solar_capacity_kw} kW` : cust.property_type}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[var(--text-muted)]">
                      {formatDateOnly(cust.created_at)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void openCustomer360(cust)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-semibold hover:bg-[var(--bg-surface-subtle)]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Open 360°
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Convert Won Lead Modal */}
      <Modal
        open={convertOpen}
        onClose={() => setConvertOpen(false)}
        title="Convert Won Lead to Customer"
        subtitle="Automatically prevents duplicate customer creation by Lead ID and mobile number."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleConvertLead} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Select Lead to Convert *
            </label>
            <select
              required
              value={convertLeadId}
              onChange={(e) => setConvertLeadId(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            >
              <option value="">Choose a lead...</option>
              {convertibleLeads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.customer_name} ({l.lead_code}) — {l.lead_status}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConvertOpen(false)}
              className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={converting}
              className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-sm font-semibold"
            >
              {converting ? "Converting..." : "Convert to Customer"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Direct Add Customer Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Customer"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleAddCustomer} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Phone *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Capacity (kW)
              </label>
              <input
                type="number"
                step="0.5"
                value={capacityKw}
                onChange={(e) => setCapacityKw(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CustomerCategory)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              >
                {CUSTOMER_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Property Type
              </label>
              <select
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              >
                {PROPERTY_TYPES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                City
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                State
              </label>
              <input
                type="text"
                value={stateVal}
                onChange={(e) => setStateVal(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Site Address
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-sm font-semibold"
            >
              {saving ? "Saving..." : "Save Customer"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer 360° Modal */}
      <Modal
        open={Boolean(detailCustomer)}
        onClose={() => setDetailCustomer(null)}
        title={detailCustomer ? `${detailCustomer.full_name} (${detailCustomer.customer_code})` : ""}
        subtitle={
          detailCustomer
            ? `${detailCustomer.phone} · ${[detailCustomer.address, detailCustomer.city, detailCustomer.state].filter(Boolean).join(", ")}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {detailLoading ? (
          <div className="py-10 text-center text-sm text-[var(--text-muted)]">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
            Loading customer 360° history...
          </div>
        ) : (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="crm-surface-subtle rounded-xl p-3">
                <div className="text-[var(--text-muted)]">Solar Size</div>
                <div className="font-bold text-sm mt-0.5">
                  {detailCustomer?.solar_capacity_kw ? `${detailCustomer.solar_capacity_kw} kW` : "—"}
                </div>
              </div>
              <div className="crm-surface-subtle rounded-xl p-3">
                <div className="text-[var(--text-muted)]">Quotations</div>
                <div className="font-bold text-sm mt-0.5">{detailQuotes.length}</div>
              </div>
              <div className="crm-surface-subtle rounded-xl p-3">
                <div className="text-[var(--text-muted)]">Projects</div>
                <div className="font-bold text-sm mt-0.5">{detailProjects.length}</div>
              </div>
              <div className="crm-surface-subtle rounded-xl p-3">
                <div className="text-[var(--text-muted)]">Total Paid</div>
                <div className="font-bold text-sm text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {formatCurrencyINR(
                    detailPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0)
                  )}
                </div>
              </div>
            </div>

            {/* Record Payment */}
            <form onSubmit={handleRecordPayment} className="crm-surface-subtle rounded-xl p-3.5 space-y-2.5">
              <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                Record Customer Payment
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="number"
                  min={1}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Amount (INR)"
                  className="crm-input rounded-lg px-2.5 py-1.5 text-xs"
                />
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value)}
                  className="crm-input rounded-lg px-2.5 py-1.5 text-xs"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={payMilestone}
                  onChange={(e) => setPayMilestone(e.target.value)}
                  placeholder="Milestone (e.g. Advance)"
                  className="crm-input rounded-lg px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={savingPay}
                  className="rounded-lg bg-[var(--accent-primary)] text-white font-semibold px-3 py-1.5 text-xs"
                >
                  {savingPay ? "Saving..." : "Add Payment"}
                </button>
              </div>
            </form>

            {/* History Tabs Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="font-bold text-[var(--text-primary)]">
                  Payment History ({detailPayments.length})
                </div>
                {detailPayments.length === 0 ? (
                  <p className="text-[var(--text-muted)]">No payments recorded yet.</p>
                ) : (
                  detailPayments.map((p) => (
                    <div key={p.id} className="crm-surface-subtle rounded-lg p-2.5 flex justify-between">
                      <div>
                        <div className="font-semibold">{formatCurrencyINR(p.amount)}</div>
                        <div className="text-[var(--text-muted)]">
                          {p.milestone} · {p.payment_mode}
                        </div>
                      </div>
                      <span className="text-[var(--text-muted)]">{formatDateOnly(p.payment_date)}</span>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2">
                <div className="font-bold text-[var(--text-primary)]">
                  Quotations &amp; Follow-ups ({detailQuotes.length} quotes · {detailFollowups.length} follow-ups)
                </div>
                {detailQuotes.map((q) => (
                  <div key={q.id} className="crm-surface-subtle rounded-lg p-2.5 flex justify-between">
                    <div>
                      <div className="font-mono font-semibold">{q.quotation_number}</div>
                      <div className="text-[var(--text-muted)]">{q.solar_capacity_kw} kW</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold">{formatCurrencyINR(q.total_amount)}</div>
                      <div className="capitalize text-[var(--text-muted)]">{q.status}</div>
                    </div>
                  </div>
                ))}
                {detailProjects.map((pr) => (
                  <div key={pr.id} className="crm-surface-subtle rounded-lg p-2.5 flex justify-between">
                    <span className="font-mono font-semibold">{pr.project_code}</span>
                    <span className="capitalize text-[var(--accent-primary)] font-semibold">
                      {pr.stage.replace(/_/g, " ")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
