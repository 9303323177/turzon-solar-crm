import React, { useEffect, useState } from "react";
import { AlertCircle, AlertTriangle, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { supabase } from "@/lib/supabase";
import {
  CUSTOMER_CATEGORIES,
  LEAD_PRIORITIES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  PROPERTY_TYPES,
} from "@/lib/leads";
import { isValidEmail, isValidPhone } from "@/lib/validators";
import type {
  CustomerCategory,
  Lead,
  LeadPriority,
  LeadSource,
  LeadStatus,
  Profile,
} from "@/types/database";

export interface LeadFormValues {
  customer_name: string;
  mobile_number: string;
  whatsapp_number: string;
  email: string;
  state: string;
  city: string;
  full_address: string;
  lead_source: LeadSource;
  customer_category: CustomerCategory;
  solar_capacity_kw: string;
  electricity_bill: string;
  estimated_budget: string;
  property_type: string;
  assigned_calling_id: string;
  assigned_sales_id: string;
  lead_priority: LeadPriority;
  lead_status: LeadStatus;
  next_followup_at: string;
  remarks: string;
}

interface LeadFormModalProps {
  open: boolean;
  onClose: () => void;
  editingLead: Lead | null;
  staff: Profile[];
  onSubmit: (values: LeadFormValues) => Promise<string | null>;
}

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function LeadFormModal({
  open,
  onClose,
  editingLead,
  staff,
  onSubmit,
}: LeadFormModalProps) {
  const [values, setValues] = useState<LeadFormValues>({
    customer_name: "",
    mobile_number: "",
    whatsapp_number: "",
    email: "",
    state: "",
    city: "",
    full_address: "",
    lead_source: "website",
    customer_category: "residential",
    solar_capacity_kw: "",
    electricity_bill: "",
    estimated_budget: "",
    property_type: PROPERTY_TYPES[0],
    assigned_calling_id: "",
    assigned_sales_id: "",
    lead_priority: "medium",
    lead_status: "new",
    next_followup_at: "",
    remarks: "",
  });

  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDuplicateWarning(null);
    if (editingLead) {
      setValues({
        customer_name: editingLead.customer_name,
        mobile_number: editingLead.mobile_number,
        whatsapp_number: editingLead.whatsapp_number ?? "",
        email: editingLead.email ?? "",
        state: editingLead.state,
        city: editingLead.city,
        full_address: editingLead.full_address,
        lead_source: editingLead.lead_source,
        customer_category: editingLead.customer_category,
        solar_capacity_kw:
          editingLead.solar_capacity_kw !== null ? String(editingLead.solar_capacity_kw) : "",
        electricity_bill:
          editingLead.electricity_bill !== null ? String(editingLead.electricity_bill) : "",
        estimated_budget:
          editingLead.estimated_budget !== null ? String(editingLead.estimated_budget) : "",
        property_type: editingLead.property_type || PROPERTY_TYPES[0],
        assigned_calling_id: editingLead.assigned_calling_id ?? "",
        assigned_sales_id: editingLead.assigned_sales_id ?? "",
        lead_priority: editingLead.lead_priority,
        lead_status: editingLead.lead_status,
        next_followup_at: toLocalDateTimeInput(editingLead.next_followup_at),
        remarks: editingLead.remarks,
      });
    } else {
      setValues({
        customer_name: "",
        mobile_number: "",
        whatsapp_number: "",
        email: "",
        state: "",
        city: "",
        full_address: "",
        lead_source: "website",
        customer_category: "residential",
        solar_capacity_kw: "",
        electricity_bill: "",
        estimated_budget: "",
        property_type: PROPERTY_TYPES[0],
        assigned_calling_id: "",
        assigned_sales_id: "",
        lead_priority: "medium",
        lead_status: "new",
        next_followup_at: "",
        remarks: "",
      });
    }
  }, [open, editingLead]);

  // Live duplicate mobile detection against PostgreSQL
  useEffect(() => {
    if (!open || !supabase) return;
    const digits = values.mobile_number.replace(/\D/g, "");
    if (digits.length < 10) {
      setDuplicateWarning(null);
      return;
    }

    const timer = setTimeout(async () => {
      if (!supabase) return;
      const { data } = await supabase.rpc("check_duplicate_lead_mobile", {
        p_mobile: values.mobile_number,
        p_exclude_id: editingLead?.id ?? null,
      });
      const row = Array.isArray(data) ? data[0] : null;
      if (row?.exists_duplicate) {
        setDuplicateWarning(
          `Duplicate mobile detected: Already registered under ${row.existing_lead_code} (${row.existing_customer_name}).`
        );
      } else {
        setDuplicateWarning(null);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [open, values.mobile_number, editingLead?.id]);

  const callingStaff = staff.filter((p) =>
    ["calling_executive", "admin", "super_admin"].includes(p.role)
  );
  const salesStaff = staff.filter((p) =>
    ["sales_executive", "admin", "super_admin"].includes(p.role)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (values.customer_name.trim().length < 2) {
      setError("Customer name must be at least 2 characters.");
      return;
    }
    if (!isValidPhone(values.mobile_number)) {
      setError("Enter a valid 10–15 digit mobile number.");
      return;
    }
    if (values.email.trim() && !isValidEmail(values.email)) {
      setError("Enter a valid email address or leave blank.");
      return;
    }
    if (duplicateWarning) {
      setError(duplicateWarning);
      return;
    }

    setSaving(true);
    const err = await onSubmit(values);
    setSaving(false);

    if (err) setError(err);
    else onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingLead ? `Edit Lead (${editingLead.lead_code})` : "Add New Solar Lead"}
      subtitle="All fields are validated and saved directly to Supabase PostgreSQL."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {duplicateWarning && !error && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{duplicateWarning}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Customer Name *
            </label>
            <input
              type="text"
              required
              value={values.customer_name}
              onChange={(e) => setValues({ ...values, customer_name: e.target.value })}
              placeholder="e.g. Suresh Patel"
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Mobile Number *
            </label>
            <input
              type="tel"
              required
              value={values.mobile_number}
              onChange={(e) => setValues({ ...values, mobile_number: e.target.value })}
              placeholder="+91 98765 43210"
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              WhatsApp Number
            </label>
            <input
              type="tel"
              value={values.whatsapp_number}
              onChange={(e) => setValues({ ...values, whatsapp_number: e.target.value })}
              placeholder="Same or alternate"
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Email Address
            </label>
            <input
              type="email"
              value={values.email}
              onChange={(e) => setValues({ ...values, email: e.target.value })}
              placeholder="customer@example.com"
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              State
            </label>
            <input
              type="text"
              value={values.state}
              onChange={(e) => setValues({ ...values, state: e.target.value })}
              placeholder="e.g. Maharashtra"
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              City
            </label>
            <input
              type="text"
              value={values.city}
              onChange={(e) => setValues({ ...values, city: e.target.value })}
              placeholder="e.g. Pune"
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Full Address
            </label>
            <input
              type="text"
              value={values.full_address}
              onChange={(e) => setValues({ ...values, full_address: e.target.value })}
              placeholder="Street, landmark, pin code"
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Lead Source
            </label>
            <select
              value={values.lead_source}
              onChange={(e) => setValues({ ...values, lead_source: e.target.value as LeadSource })}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            >
              {LEAD_SOURCES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Customer Category
            </label>
            <select
              value={values.customer_category}
              onChange={(e) =>
                setValues({ ...values, customer_category: e.target.value as CustomerCategory })
              }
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
              value={values.property_type}
              onChange={(e) => setValues({ ...values, property_type: e.target.value })}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            >
              {PROPERTY_TYPES.map((pt) => (
                <option key={pt} value={pt}>
                  {pt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Solar Capacity (kW)
            </label>
            <input
              type="number"
              min={0}
              step="0.5"
              value={values.solar_capacity_kw}
              onChange={(e) => setValues({ ...values, solar_capacity_kw: e.target.value })}
              placeholder="e.g. 5"
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Monthly Electricity Bill (INR)
            </label>
            <input
              type="number"
              min={0}
              step="100"
              value={values.electricity_bill}
              onChange={(e) => setValues({ ...values, electricity_bill: e.target.value })}
              placeholder="e.g. 6500"
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Estimated Budget (INR)
            </label>
            <input
              type="number"
              min={0}
              step="1000"
              value={values.estimated_budget}
              onChange={(e) => setValues({ ...values, estimated_budget: e.target.value })}
              placeholder="e.g. 285000"
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Assigned Calling Executive
            </label>
            <select
              value={values.assigned_calling_id}
              onChange={(e) => setValues({ ...values, assigned_calling_id: e.target.value })}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            >
              <option value="">Unassigned</option>
              {callingStaff.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Assigned Sales Executive
            </label>
            <select
              value={values.assigned_sales_id}
              onChange={(e) => setValues({ ...values, assigned_sales_id: e.target.value })}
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

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Lead Priority
            </label>
            <select
              value={values.lead_priority}
              onChange={(e) =>
                setValues({ ...values, lead_priority: e.target.value as LeadPriority })
              }
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            >
              {LEAD_PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Lead Status
            </label>
            <select
              value={values.lead_status}
              onChange={(e) => setValues({ ...values, lead_status: e.target.value as LeadStatus })}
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
              Next Follow-up Date &amp; Time
            </label>
            <input
              type="datetime-local"
              value={values.next_followup_at}
              onChange={(e) => setValues({ ...values, next_followup_at: e.target.value })}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Remarks / Initial Notes
            </label>
            <textarea
              rows={2}
              value={values.remarks}
              onChange={(e) => setValues({ ...values, remarks: e.target.value })}
              placeholder="Roof area, subsidy interest, call availability..."
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm font-medium text-[var(--text-secondary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || Boolean(duplicateWarning)}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold disabled:opacity-50"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{editingLead ? "Save Lead Changes" : "Create Lead"}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
