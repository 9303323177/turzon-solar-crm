import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  FileText,
  Loader2,
  Plus,
  Printer,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { QUOTATION_STATUS_META } from "@/lib/sales";
import { formatCurrencyINR, formatDateOnly } from "@/lib/validators";
import { Modal } from "@/components/ui/Modal";
import type {
  Customer,
  Lead,
  Quotation,
  QuotationItem,
  QuotationStatus,
  SalesDeal,
} from "@/types/database";

interface DraftItem {
  item_name: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
}

export function QuotationsPage() {
  const { profile, companySettings, can } = useAuth();
  const [searchParams] = useSearchParams();
  const dealParam = searchParams.get("deal");
  const canCreate = can("quotations", "create");
  const canEdit = can("quotations", "edit");

  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [deals, setDeals] = useState<SalesDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Builder Modal State
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingQuote, setEditingQuote] = useState<Quotation | null>(null);
  const [customerId, setCustomerId] = useState("");
  const [leadId, setLeadId] = useState("");
  const [dealId, setDealId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [capacityKw, setCapacityKw] = useState("5");
  const [panelSpecs, setPanelSpecs] = useState("550Wp Mono-PERC Half-Cut Bifacial Tier-1 Modules");
  const [inverterSpecs, setInverterSpecs] = useState("On-Grid String Inverter with Wi-Fi Monitoring (IP65)");
  const [structureSpecs, setStructureSpecs] = useState("Hot-Dip Galvanized Elevated GI Mounting Structure (80µm)");
  const [items, setItems] = useState<DraftItem[]>([
    { item_name: "Solar PV Modules & Inverter System", description: "Complete DC+AC solar array kit", quantity: 1, unit: "Set", unit_price: 235000 },
    { item_name: "ACDB, DCDB, Earthing & Lightning Arrester", description: "3-pit chemical earthing + SPD protection", quantity: 1, unit: "Lot", unit_price: 18000 },
  ]);
  const [installCharges, setInstallCharges] = useState("15000");
  const [additionalCharges, setAdditionalCharges] = useState("0");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [taxPercent, setTaxPercent] = useState(() =>
    String(companySettings?.default_tax_percent ?? 13.8)
  );
  const [validityDays, setValidityDays] = useState(() =>
    String(companySettings?.quotation_validity_days ?? 15)
  );
  const [paymentTerms, setPaymentTerms] = useState(() => companySettings?.quotation_terms ?? "");
  const [warrantyTerms, setWarrantyTerms] = useState(
    "25 Years performance warranty on solar modules, 5–10 Years manufacturer warranty on inverter."
  );
  const [status, setStatus] = useState<QuotationStatus>("draft");
  const [saving, setSaving] = useState(false);

  // Printable Preview Modal
  const [previewQuote, setPreviewQuote] = useState<Quotation | null>(null);
  const [previewItems, setPreviewItems] = useState<QuotationItem[]>([]);

  const loadAll = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const [qRes, cRes, lRes, dRes] = await Promise.all([
      supabase.from("quotations").select("*").order("created_at", { ascending: false }).limit(500),
      supabase.from("customers").select("*").order("full_name"),
      supabase.from("leads").select("*").order("customer_name"),
      supabase.from("sales_deals").select("*").order("created_at", { ascending: false }),
    ]);

    setQuotations((qRes.data as Quotation[]) ?? []);
    setCustomers((cRes.data as Customer[]) ?? []);
    setLeads((lRes.data as Lead[]) ?? []);
    setDeals((dRes.data as SalesDeal[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Auto-open builder if ?deal=... passed from Kanban
  useEffect(() => {
    if (!dealParam || deals.length === 0) return;
    const d = deals.find((item) => item.id === dealParam);
    if (!d) return;
    setEditingQuote(null);
    setDealId(d.id);
    setLeadId(d.lead_id ?? "");
    setCustomerId(d.customer_id ?? "");
    setCustomerName(d.customer_name);
    setCustomerPhone(d.customer_phone);
    setCapacityKw(String(d.solar_capacity_kw || 5));
    setBuilderOpen(true);
  }, [dealParam, deals]);

  const totals = useMemo(() => {
    const itemsSum = items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0);
    const install = Number(installCharges) || 0;
    const extra = Number(additionalCharges) || 0;
    const discount = Number(discountAmount) || 0;
    const subtotal = Math.max(0, itemsSum + install + extra - discount);
    const taxRate = Number(taxPercent) || 0;
    const taxAmount = Math.round((subtotal * taxRate) / 100);
    const totalAmount = subtotal + taxAmount;
    return { itemsSum, subtotal, taxAmount, totalAmount };
  }, [items, installCharges, additionalCharges, discountAmount, taxPercent]);

  const openNewBuilder = () => {
    setEditingQuote(null);
    setCustomerId("");
    setLeadId("");
    setDealId("");
    setCustomerName("");
    setCustomerPhone("");
    setCustomerEmail("");
    setCustomerAddress("");
    setCapacityKw("5");
    setInstallCharges("15000");
    setAdditionalCharges("0");
    setDiscountAmount("0");
    setTaxPercent(String(companySettings?.default_tax_percent ?? 13.8));
    setValidityDays(String(companySettings?.quotation_validity_days ?? 15));
    setPaymentTerms(companySettings?.quotation_terms ?? "");
    setStatus("draft");
    setBuilderOpen(true);
  };

  const openEditBuilder = async (q: Quotation) => {
    if (!supabase) return;
    const { data: qItems } = await supabase
      .from("quotation_items")
      .select("*")
      .eq("quotation_id", q.id)
      .order("sort_order");

    setEditingQuote(q);
    setCustomerId(q.customer_id ?? "");
    setLeadId(q.lead_id ?? "");
    setDealId(q.deal_id ?? "");
    setCustomerName(q.customer_name);
    setCustomerPhone(q.customer_phone);
    setCustomerEmail(q.customer_email ?? "");
    setCustomerAddress(q.customer_address);
    setCapacityKw(String(q.solar_capacity_kw));
    setPanelSpecs(q.panel_specs);
    setInverterSpecs(q.inverter_specs);
    setStructureSpecs(q.structure_specs);
    setInstallCharges(String(q.installation_charges));
    setAdditionalCharges(String(q.additional_charges));
    setDiscountAmount(String(q.discount_amount));
    setTaxPercent(String(q.tax_percent));
    setValidityDays(String(q.validity_days));
    setPaymentTerms(q.payment_terms);
    setWarrantyTerms(q.warranty_terms);
    setStatus(q.status);
    setItems(
      (qItems as QuotationItem[] | null)?.map((it) => ({
        item_name: it.item_name,
        description: it.description,
        quantity: Number(it.quantity),
        unit: it.unit,
        unit_price: Number(it.unit_price),
      })) ?? []
    );
    setBuilderOpen(true);
  };

  const openPrintablePreview = async (q: Quotation) => {
    if (!supabase) return;
    const { data: qItems } = await supabase
      .from("quotation_items")
      .select("*")
      .eq("quotation_id", q.id)
      .order("sort_order");
    setPreviewItems((qItems as QuotationItem[]) ?? []);
    setPreviewQuote(q);
  };

  const handleSelectCustomer = (cid: string) => {
    setCustomerId(cid);
    const c = customers.find((x) => x.id === cid);
    if (!c) return;
    setCustomerName(c.full_name);
    setCustomerPhone(c.phone);
    setCustomerEmail(c.email ?? "");
    setCustomerAddress([c.address, c.city, c.state].filter(Boolean).join(", "));
    if (c.solar_capacity_kw) setCapacityKw(String(c.solar_capacity_kw));
    if (c.lead_id) setLeadId(c.lead_id);
  };

  const handleSelectLead = (lid: string) => {
    setLeadId(lid);
    const l = leads.find((x) => x.id === lid);
    if (!l) return;
    setCustomerName(l.customer_name);
    setCustomerPhone(l.mobile_number);
    setCustomerEmail(l.email ?? "");
    setCustomerAddress([l.full_address, l.city, l.state].filter(Boolean).join(", "));
    if (l.solar_capacity_kw) setCapacityKw(String(l.solar_capacity_kw));
  };

  const handleSaveQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile) return;
    setSaving(true);
    setError(null);

    const days = Math.max(1, Number(validityDays) || 15);
    const validUntilDate = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

    const quotePayload = {
      lead_id: leadId || null,
      customer_id: customerId || null,
      deal_id: dealId || null,
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim(),
      customer_email: customerEmail.trim() || null,
      customer_address: customerAddress.trim(),
      solar_capacity_kw: Number(capacityKw) || 1,
      panel_specs: panelSpecs.trim(),
      inverter_specs: inverterSpecs.trim(),
      structure_specs: structureSpecs.trim(),
      installation_charges: Number(installCharges) || 0,
      additional_charges: Number(additionalCharges) || 0,
      discount_amount: Number(discountAmount) || 0,
      tax_percent: Number(taxPercent) || 0,
      subtotal: totals.subtotal,
      tax_amount: totals.taxAmount,
      total_amount: totals.totalAmount,
      payment_terms: paymentTerms.trim(),
      warranty_terms: warrantyTerms.trim(),
      validity_days: days,
      valid_until: validUntilDate,
      status,
    };

    let quoteId = editingQuote?.id ?? "";

    if (!editingQuote) {
      const { data: created, error: insErr } = await supabase
        .from("quotations")
        .insert({ ...quotePayload, created_by: profile.id })
        .select()
        .single();
      if (insErr || !created) {
        setError(insErr?.message ?? "Failed to create quotation.");
        setSaving(false);
        return;
      }
      quoteId = created.id;
      setNotice(`Quotation ${created.quotation_number} created.`);
    } else {
      const { error: upErr } = await supabase
        .from("quotations")
        .update(quotePayload)
        .eq("id", editingQuote.id);
      if (upErr) {
        setError(upErr.message);
        setSaving(false);
        return;
      }
      await supabase.from("quotation_items").delete().eq("quotation_id", editingQuote.id);
      setNotice(`Updated quotation ${editingQuote.quotation_number}.`);
    }

    if (items.length > 0 && quoteId) {
      await supabase.from("quotation_items").insert(
        items.map((it, idx) => ({
          quotation_id: quoteId,
          item_name: it.item_name.trim(),
          description: it.description.trim(),
          quantity: Number(it.quantity) || 1,
          unit: it.unit.trim() || "Nos",
          unit_price: Number(it.unit_price) || 0,
          line_total: (Number(it.quantity) || 1) * (Number(it.unit_price) || 0),
          sort_order: idx,
        }))
      );
    }

    setSaving(false);
    setBuilderOpen(false);
    await loadAll();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Solar Quotation Generator
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Create itemized solar proposals with configurable GST/tax and branded PDF print export
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openNewBuilder}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            Create Solar Quotation
          </button>
        )}
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 no-print">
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
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 no-print">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Quotation History Table */}
      <div className="crm-surface rounded-2xl overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3.5 px-4">Quote #</th>
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Capacity</th>
                <th className="py-3.5 px-4">Total (Incl. Tax)</th>
                <th className="py-3.5 px-4">Valid Until</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    Loading quotations...
                  </td>
                </tr>
              ) : quotations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[var(--text-muted)]">
                    <FileText className="w-5 h-5 inline mr-2 opacity-60" />
                    No quotations created yet.
                  </td>
                </tr>
              ) : (
                quotations.map((q) => {
                  const sMeta = QUOTATION_STATUS_META[q.status];
                  return (
                    <tr key={q.id} className="hover:bg-[var(--bg-surface-subtle)]">
                      <td className="py-3.5 px-4 font-mono text-xs font-bold">
                        {q.quotation_number}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {q.customer_name}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">{q.customer_phone}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold">
                        {q.solar_capacity_kw} kW
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrencyINR(q.total_amount)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                        {formatDateOnly(q.valid_until)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${sMeta.badgeClass}`}
                        >
                          {sMeta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openPrintablePreview(q)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-semibold"
                            title="View / Download PDF"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            PDF / Print
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => void openEditBuilder(q)}
                              className="p-1.5 rounded-lg border border-[var(--border-subtle)]"
                              title="Edit quotation"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quotation Builder Modal */}
      <Modal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        title={
          editingQuote
            ? `Edit Quotation (${editingQuote.quotation_number})`
            : "Solar Quotation Builder"
        }
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={handleSaveQuotation} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 crm-surface-subtle rounded-xl p-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                Load from Customer
              </label>
              <select
                value={customerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="crm-input w-full rounded-lg px-2.5 py-1.5 text-xs"
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({c.customer_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                Or Load from Lead
              </label>
              <select
                value={leadId}
                onChange={(e) => handleSelectLead(e.target.value)}
                className="crm-input w-full rounded-lg px-2.5 py-1.5 text-xs"
              >
                <option value="">Select lead...</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.customer_name} ({l.lead_code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                Phone *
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
                Solar System Capacity (kW) *
              </label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                required
                value={capacityKw}
                onChange={(e) => setCapacityKw(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Installation Address
              </label>
              <input
                type="text"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as QuotationStatus)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
                <option value="accepted">Accepted</option>
                <option value="rejected">Rejected</option>
                <option value="revised">Revised</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Solar Panel Specs *
              </label>
              <input
                type="text"
                required
                value={panelSpecs}
                onChange={(e) => setPanelSpecs(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Inverter Specs *
              </label>
              <input
                type="text"
                required
                value={inverterSpecs}
                onChange={(e) => setInverterSpecs(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Mounting Structure *
              </label>
              <input
                type="text"
                required
                value={structureSpecs}
                onChange={(e) => setStructureSpecs(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-[var(--text-muted)]">
                Bill of Materials / Line Items
              </span>
              <button
                type="button"
                onClick={() =>
                  setItems([
                    ...items,
                    { item_name: "", description: "", quantity: 1, unit: "Nos", unit_price: 0 },
                  ])
                }
                className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
              >
                + Add Item
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  required
                  placeholder="Item name"
                  value={it.item_name}
                  onChange={(e) => {
                    const copy = [...items];
                    copy[idx].item_name = e.target.value;
                    setItems(copy);
                  }}
                  className="crm-input col-span-5 rounded-lg px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  value={it.quantity}
                  onChange={(e) => {
                    const copy = [...items];
                    copy[idx].quantity = Number(e.target.value) || 1;
                    setItems(copy);
                  }}
                  className="crm-input col-span-2 rounded-lg px-2 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={it.unit}
                  onChange={(e) => {
                    const copy = [...items];
                    copy[idx].unit = e.target.value;
                    setItems(copy);
                  }}
                  className="crm-input col-span-2 rounded-lg px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={it.unit_price}
                  onChange={(e) => {
                    const copy = [...items];
                    copy[idx].unit_price = Number(e.target.value) || 0;
                    setItems(copy);
                  }}
                  className="crm-input col-span-2 rounded-lg px-2 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setItems(items.filter((_, i) => i !== idx))}
                  className="col-span-1 p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg"
                  aria-label="Remove item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Installation (INR)
              </label>
              <input
                type="number"
                min={0}
                value={installCharges}
                onChange={(e) => setInstallCharges(e.target.value)}
                className="crm-input w-full rounded-xl px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Additional (INR)
              </label>
              <input
                type="number"
                min={0}
                value={additionalCharges}
                onChange={(e) => setAdditionalCharges(e.target.value)}
                className="crm-input w-full rounded-xl px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Discount (INR)
              </label>
              <input
                type="number"
                min={0}
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="crm-input w-full rounded-xl px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                GST / Tax (%)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                className="crm-input w-full rounded-xl px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Validity (Days)
              </label>
              <input
                type="number"
                min={1}
                value={validityDays}
                onChange={(e) => setValidityDays(e.target.value)}
                className="crm-input w-full rounded-xl px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="crm-surface-subtle rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span>Subtotal: <strong>{formatCurrencyINR(totals.subtotal)}</strong></span>
            <span>Tax ({taxPercent}%): <strong>{formatCurrencyINR(totals.taxAmount)}</strong></span>
            <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
              Grand Total: {formatCurrencyINR(totals.totalAmount)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Payment Terms
              </label>
              <textarea
                rows={2}
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Warranty Terms
              </label>
              <textarea
                rows={2}
                value={warrantyTerms}
                onChange={(e) => setWarrantyTerms(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setBuilderOpen(false)}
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
              {editingQuote ? "Save Quotation" : "Generate Quotation"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Branded Printable PDF Quotation Modal */}
      <Modal
        open={Boolean(previewQuote)}
        onClose={() => setPreviewQuote(null)}
        title={`Quotation Preview — ${previewQuote?.quotation_number ?? ""}`}
        maxWidthClass="max-w-3xl"
      >
        {previewQuote && (
          <div className="space-y-5">
            <div className="flex justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B1F3A] text-white text-xs font-semibold"
              >
                <Printer className="w-4 h-4" />
                Print / Save as PDF
              </button>
            </div>

            <div className="bg-white text-slate-900 rounded-xl border border-slate-200 p-6 space-y-5">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <img
                    src="/images/company-logo.png"
                    alt="TRUZON SOLAR"
                    className="h-11 w-auto object-contain"
                  />
                  <div>
                    <div className="font-display font-extrabold text-xl text-[#0B1F3A]">
                      {companySettings?.company_name ?? "TURZON SOLAR"}
                    </div>
                    <div className="text-xs text-slate-500">
                      {companySettings?.tagline ?? "Clean Energy & Enterprise Solar Solutions"}
                    </div>
                    {companySettings?.gst_number && (
                      <div className="text-[11px] font-mono text-slate-600">
                        GSTIN: {companySettings.gst_number}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right text-xs">
                  <div className="font-bold text-sm text-[#0B1F3A]">SOLAR PROPOSAL</div>
                  <div className="font-mono font-semibold">{previewQuote.quotation_number}</div>
                  <div className="text-slate-500">
                    Date: {formatDateOnly(previewQuote.created_at)}
                  </div>
                  <div className="text-slate-500">
                    Valid Until: {formatDateOnly(previewQuote.valid_until)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="font-bold uppercase text-slate-500 mb-1">Prepared For</div>
                  <div className="font-bold text-sm">{previewQuote.customer_name}</div>
                  <div>{previewQuote.customer_phone}</div>
                  {previewQuote.customer_email && <div>{previewQuote.customer_email}</div>}
                  {previewQuote.customer_address && (
                    <div className="text-slate-600">{previewQuote.customer_address}</div>
                  )}
                </div>
                <div className="bg-slate-50 rounded-lg p-3 space-y-1">
                  <div className="font-bold text-[#0B1F3A]">
                    System Size: {previewQuote.solar_capacity_kw} kW
                  </div>
                  <div>
                    <strong>Panels:</strong> {previewQuote.panel_specs}
                  </div>
                  <div>
                    <strong>Inverter:</strong> {previewQuote.inverter_specs}
                  </div>
                  <div>
                    <strong>Structure:</strong> {previewQuote.structure_specs}
                  </div>
                </div>
              </div>

              <table className="w-full text-left text-xs border border-slate-200">
                <thead className="bg-[#0B1F3A] text-white">
                  <tr>
                    <th className="py-2 px-3">Description</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Unit Price</th>
                    <th className="py-2 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {previewItems.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2 px-3 font-medium">{it.item_name}</td>
                      <td className="py-2 px-3 text-right">
                        {it.quantity} {it.unit}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {formatCurrencyINR(it.unit_price)}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold">
                        {formatCurrencyINR(it.line_total)}
                      </td>
                    </tr>
                  ))}
                  {previewQuote.installation_charges > 0 && (
                    <tr>
                      <td className="py-2 px-3">Installation, Commissioning &amp; Net Metering</td>
                      <td className="py-2 px-3 text-right">1 Lot</td>
                      <td className="py-2 px-3 text-right">
                        {formatCurrencyINR(previewQuote.installation_charges)}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold">
                        {formatCurrencyINR(previewQuote.installation_charges)}
                      </td>
                    </tr>
                  )}
                  {previewQuote.additional_charges > 0 && (
                    <tr>
                      <td className="py-2 px-3">Additional Site / Civil Charges</td>
                      <td className="py-2 px-3 text-right">1 Lot</td>
                      <td className="py-2 px-3 text-right">
                        {formatCurrencyINR(previewQuote.additional_charges)}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold">
                        {formatCurrencyINR(previewQuote.additional_charges)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div className="flex justify-end text-xs">
                <div className="w-64 space-y-1">
                  {previewQuote.discount_amount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span>-{formatCurrencyINR(previewQuote.discount_amount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{formatCurrencyINR(previewQuote.subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>GST / Tax ({previewQuote.tax_percent}%)</span>
                    <span>{formatCurrencyINR(previewQuote.tax_amount)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-extrabold text-[#0B1F3A] border-t border-slate-300 pt-1.5">
                    <span>Grand Total</span>
                    <span>{formatCurrencyINR(previewQuote.total_amount)}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-[11px] text-slate-600 border-t border-slate-200 pt-3">
                <div>
                  <strong className="text-slate-800">Payment Terms:</strong>
                  <p className="mt-0.5">{previewQuote.payment_terms}</p>
                </div>
                <div>
                  <strong className="text-slate-800">Warranty:</strong>
                  <p className="mt-0.5">{previewQuote.warranty_terms}</p>
                </div>
              </div>

              <div className="text-[10px] text-slate-400 text-center pt-2 border-t border-slate-100">
                {companySettings?.office_address || "TURZON SOLAR"} ·{" "}
                {companySettings?.support_email} ·{" "}
                {companySettings?.support_phone}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
