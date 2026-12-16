import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  Loader2,
  Phone,
  Plus,
  Search,
  Share2,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { downloadCsvFile, shareCsvToDrive } from "@/lib/csv";
import {
  CUSTOMER_CATEGORIES,
  getLeadSourceLabel,
  LEAD_PRIORITIES,
  LEAD_SOURCES,
  LEAD_STATUSES,
} from "@/lib/leads";
import { formatCurrencyINR, formatDateTime } from "@/lib/validators";
import { LeadPriorityBadge, LeadStatusBadge } from "@/components/ui/StatusBadge";
import { LeadFormModal, type LeadFormValues } from "@/components/leads/LeadFormModal";
import { BulkAssignModal } from "@/components/leads/BulkAssignModal";
import { CsvImportModal } from "@/components/leads/CsvImportModal";
import type {
  CustomerCategory,
  Lead,
  LeadPriority,
  LeadSource,
  LeadStatus,
  Profile,
} from "@/types/database";

const PAGE_SIZE = 25;

export function LeadsPage() {
  const { profile, can } = useAuth();
  const canCreate = can("leads", "create");
  const canEdit = can("leads", "edit");
  const canDelete = can("leads", "delete");
  const canExport = can("leads", "export");

  const [leads, setLeads] = useState<Lead[]>([]);
  const [staff, setStaff] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Filters, Search, Sort, Pagination
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<LeadStatus | "all">("all");
  const [sourceFilter, setSourceFilter] = useState<LeadSource | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<CustomerCategory | "all">("all");
  const [priorityFilter, setPriorityFilter] = useState<LeadPriority | "all">("all");
  const [sortBy, setSortBy] = useState<"created_desc" | "followup_asc" | "budget_desc">("created_desc");
  const [page, setPage] = useState(0);

  // Selection & Modals
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    const [{ data: leadRows, error: leadErr }, { data: staffRows }] = await Promise.all([
      supabase.from("leads").select("*").order("created_at", { ascending: false }).limit(2000),
      supabase.from("profiles").select("*").eq("is_active", true).order("full_name"),
    ]);

    if (leadErr) setError(leadErr.message);
    else setLeads((leadRows as Lead[]) ?? []);

    setStaff((staffRows as Profile[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const staffNameMap = useMemo(() => {
    const map = new Map<string, string>();
    staff.forEach((p) => map.set(p.id, p.full_name));
    return map;
  }, [staff]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = leads.filter((l) => {
      if (statusFilter !== "all" && l.lead_status !== statusFilter) return false;
      if (sourceFilter !== "all" && l.lead_source !== sourceFilter) return false;
      if (categoryFilter !== "all" && l.customer_category !== categoryFilter) return false;
      if (priorityFilter !== "all" && l.lead_priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        l.customer_name.toLowerCase().includes(q) ||
        l.lead_code.toLowerCase().includes(q) ||
        l.mobile_number.toLowerCase().includes(q) ||
        (l.city || "").toLowerCase().includes(q) ||
        (l.email || "").toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortBy === "budget_desc") {
        return (Number(b.estimated_budget) || 0) - (Number(a.estimated_budget) || 0);
      }
      if (sortBy === "followup_asc") {
        const ta = a.next_followup_at ? new Date(a.next_followup_at).getTime() : Number.MAX_SAFE_INTEGER;
        const tb = b.next_followup_at ? new Date(b.next_followup_at).getTime() : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return list;
  }, [leads, search, statusFilter, sourceFilter, categoryFilter, priorityFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / PAGE_SIZE));
  const pagedLeads = filteredLeads.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const handleSaveLead = async (values: LeadFormValues): Promise<string | null> => {
    if (!supabase || !profile) return "Session expired.";

    const payload = {
      customer_name: values.customer_name.trim(),
      mobile_number: values.mobile_number.trim(),
      whatsapp_number: values.whatsapp_number.trim() || null,
      email: values.email.trim() || null,
      state: values.state.trim(),
      city: values.city.trim(),
      full_address: values.full_address.trim(),
      lead_source: values.lead_source,
      customer_category: values.customer_category,
      solar_capacity_kw: values.solar_capacity_kw ? Number(values.solar_capacity_kw) : null,
      electricity_bill: values.electricity_bill ? Number(values.electricity_bill) : null,
      estimated_budget: values.estimated_budget ? Number(values.estimated_budget) : null,
      property_type: values.property_type,
      assigned_calling_id: values.assigned_calling_id || null,
      assigned_sales_id: values.assigned_sales_id || null,
      lead_priority: values.lead_priority,
      lead_status: values.lead_status,
      next_followup_at: values.next_followup_at
        ? new Date(values.next_followup_at).toISOString()
        : null,
      remarks: values.remarks.trim(),
    };

    if (!editingLead) {
      const { data: created, error: insertErr } = await supabase
        .from("leads")
        .insert({ ...payload, created_by: profile.id })
        .select()
        .single();

      if (insertErr) return insertErr.message;

      if (created && (payload.assigned_calling_id || payload.assigned_sales_id)) {
        await supabase.from("lead_assignments").insert({
          lead_id: created.id,
          assigned_calling_id: payload.assigned_calling_id,
          assigned_sales_id: payload.assigned_sales_id,
          assigned_by: profile.id,
          note: "Initial assignment on lead creation",
        });
      }

      await supabase.from("activity_logs").insert({
        actor_id: profile.id,
        actor_name: profile.full_name,
        actor_role: profile.role,
        action: "LEAD_CREATED",
        entity_type: "lead",
        entity_id: created?.id ?? null,
        details: { lead_code: created?.lead_code, customer_name: payload.customer_name },
      });

      setBanner(`Lead ${created?.lead_code ?? ""} created successfully.`);
      await loadData();
      return null;
    }

    const { error: updateErr } = await supabase
      .from("leads")
      .update(payload)
      .eq("id", editingLead.id);

    if (updateErr) return updateErr.message;

    const assignmentChanged =
      payload.assigned_calling_id !== editingLead.assigned_calling_id ||
      payload.assigned_sales_id !== editingLead.assigned_sales_id;

    if (assignmentChanged) {
      await supabase.from("lead_assignments").insert({
        lead_id: editingLead.id,
        assigned_calling_id: payload.assigned_calling_id,
        assigned_sales_id: payload.assigned_sales_id,
        assigned_by: profile.id,
        note: "Reassigned via Lead Edit",
      });
    }

    setBanner(`Updated lead ${editingLead.lead_code}.`);
    await loadData();
    return null;
  };

  const handleDeleteLead = async (lead: Lead) => {
    if (!supabase || !profile || !canDelete) return;
    if (!window.confirm(`Permanently delete lead ${lead.lead_code} (${lead.customer_name})?`)) {
      return;
    }

    const { error: delErr } = await supabase.from("leads").delete().eq("id", lead.id);
    if (delErr) {
      setError(delErr.message);
      return;
    }

    await supabase.from("activity_logs").insert({
      actor_id: profile.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: "LEAD_DELETED",
      entity_type: "lead",
      entity_id: lead.id,
      details: { lead_code: lead.lead_code, customer_name: lead.customer_name },
    });

    setBanner(`Deleted lead ${lead.lead_code}.`);
    await loadData();
  };

  const handleBulkAssign = async (
    callingId: string | null,
    salesId: string | null,
    note: string
  ) => {
    if (!supabase || !profile || selectedIds.size === 0) return;

    const ids = Array.from(selectedIds);
    const updates: Record<string, unknown> = {};
    if (callingId) updates.assigned_calling_id = callingId;
    if (salesId) updates.assigned_sales_id = salesId;

    const { error: upErr } = await supabase.from("leads").update(updates).in("id", ids);
    if (upErr) {
      setError(upErr.message);
      return;
    }

    await supabase.from("lead_assignments").insert(
      ids.map((id) => ({
        lead_id: id,
        assigned_calling_id: callingId,
        assigned_sales_id: salesId,
        assigned_by: profile.id,
        note: note || "Bulk lead assignment",
      }))
    );

    setSelectedIds(new Set());
    setBanner(`Assigned ${ids.length} lead${ids.length === 1 ? "" : "s"} successfully.`);
    await loadData();
  };

  const buildLeadsExport = () => ({
    filename: `turzon_leads_${new Date().toISOString().slice(0, 10)}.csv`,
    headers: [
      "Lead ID",
      "Customer Name",
      "Mobile",
      "WhatsApp",
      "Email",
      "State",
      "City",
      "Category",
      "Source",
      "Capacity (kW)",
      "Monthly Bill",
      "Estimated Budget",
      "Calling Executive",
      "Sales Executive",
      "Priority",
      "Status",
      "Next Follow-up",
      "Created Date",
    ],
    rows: filteredLeads.map((l) => [
      l.lead_code,
      l.customer_name,
      l.mobile_number,
      l.whatsapp_number ?? "",
      l.email ?? "",
      l.state,
      l.city,
      l.customer_category,
      getLeadSourceLabel(l.lead_source),
      l.solar_capacity_kw ?? "",
      l.electricity_bill ?? "",
      l.estimated_budget ?? "",
      l.assigned_calling_id ? staffNameMap.get(l.assigned_calling_id) ?? "" : "",
      l.assigned_sales_id ? staffNameMap.get(l.assigned_sales_id) ?? "" : "",
      l.lead_priority,
      l.lead_status,
      l.next_followup_at ?? "",
      l.created_at,
    ]),
  });

  const handleExportCsv = () => {
    if (!canExport) return;
    const { filename, headers, rows } = buildLeadsExport();
    downloadCsvFile(filename, headers, rows);
  };

  const handleSaveToDrive = async () => {
    if (!canExport) return;
    const { filename, headers, rows } = buildLeadsExport();
    const res = await shareCsvToDrive(filename, headers, rows);
    if (res === "shared") {
      setBanner("Leads spreadsheet shared — pick Google Drive or Google Sheets to save.");
    } else if (res === "downloaded") {
      setBanner("Leads CSV downloaded — upload or open directly in Google Sheets / Google Drive.");
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllOnPage = () => {
    const pageIds = pagedLeads.map((l) => l.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      pageIds.forEach((id) => {
        if (allSelected) next.delete(id);
        else next.add(id);
      });
      return next;
    });
  };

  return (
    <div className="space-y-5">
      {/* Header & Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Lead Management System
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            {filteredLeads.length} lead{filteredLeads.length === 1 ? "" : "s"} matching current
            filters · Duplicate mobile protection active
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.size > 0 && canEdit && (
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F3A] text-white text-xs sm:text-sm font-semibold"
            >
              <UserPlus className="w-4 h-4" />
              Bulk Assign ({selectedIds.size})
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => setCsvOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs sm:text-sm font-semibold text-[var(--text-primary)]"
            >
              <Upload className="w-4 h-4" />
              Import CSV
            </button>
          )}
          {canExport && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs sm:text-sm font-semibold text-[var(--text-primary)]"
              >
                <Download className="w-4 h-4" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => void handleSaveToDrive()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-300"
                title="Share CSV to Google Drive or Google Sheets"
              >
                <Share2 className="w-4 h-4" />
                Save to Drive
              </button>
            </>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setEditingLead(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs sm:text-sm font-semibold shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Add Lead
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {banner}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="text-xs font-semibold">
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

      {/* Search & Multi-Filter Panel */}
      <div className="crm-surface rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3 items-center">
        <div className="relative sm:col-span-2 lg:col-span-2 xl:col-span-1">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(0);
              setSearch(e.target.value);
            }}
            placeholder="Search name, Lead ID, mobile, city..."
            className="crm-input w-full rounded-xl pl-10 pr-4 py-2 text-sm"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(0);
            setStatusFilter(e.target.value as LeadStatus | "all");
          }}
          aria-label="Filter by status"
          className="crm-input w-full min-w-0 rounded-xl px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => {
            setPage(0);
            setSourceFilter(e.target.value as LeadSource | "all");
          }}
          aria-label="Filter by source"
          className="crm-input w-full min-w-0 rounded-xl px-3 py-2 text-sm"
        >
          <option value="all">All Sources</option>
          {LEAD_SOURCES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setPage(0);
            setCategoryFilter(e.target.value as CustomerCategory | "all");
          }}
          aria-label="Filter by category"
          className="crm-input w-full min-w-0 rounded-xl px-3 py-2 text-sm"
        >
          <option value="all">All Categories</option>
          {CUSTOMER_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => {
            setPage(0);
            setPriorityFilter(e.target.value as LeadPriority | "all");
          }}
          aria-label="Filter by priority"
          className="crm-input w-full min-w-0 rounded-xl px-3 py-2 text-sm"
        >
          <option value="all">All Priorities</option>
          {LEAD_PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          aria-label="Sort leads"
          className="crm-input w-full min-w-0 rounded-xl px-3 py-2 text-sm"
        >
          <option value="created_desc">Newest First</option>
          <option value="followup_asc">Next Follow-up</option>
          <option value="budget_desc">Highest Budget</option>
        </select>
      </div>

      {/* Desktop Data Table */}
      <div className="hidden lg:block crm-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3.5 px-3 w-10">
                  <input
                    type="checkbox"
                    checked={
                      pagedLeads.length > 0 && pagedLeads.every((l) => selectedIds.has(l.id))
                    }
                    onChange={toggleSelectAllOnPage}
                    aria-label="Select all on page"
                  />
                </th>
                <th className="py-3.5 px-3">Lead &amp; Customer</th>
                <th className="py-3.5 px-3">Contact &amp; Location</th>
                <th className="py-3.5 px-3">Solar Specs</th>
                <th className="py-3.5 px-3">Assigned Team</th>
                <th className="py-3.5 px-3">Status &amp; Priority</th>
                <th className="py-3.5 px-3">Next Follow-up</th>
                <th className="py-3.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[var(--text-muted)]">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    Loading leads from PostgreSQL...
                  </td>
                </tr>
              ) : pagedLeads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[var(--text-muted)]">
                    No leads match your search criteria.
                  </td>
                </tr>
              ) : (
                pagedLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-[var(--bg-surface-subtle)]">
                    <td className="py-3 px-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(lead.id)}
                        onChange={() => toggleSelect(lead.id)}
                        aria-label={`Select ${lead.customer_name}`}
                      />
                    </td>
                    <td className="py-3 px-3">
                      <Link
                        to={`/leads/${lead.id}`}
                        className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                      >
                        {lead.customer_name}
                      </Link>
                      <div className="font-mono text-xs text-[var(--text-muted)]">
                        {lead.lead_code} · {getLeadSourceLabel(lead.lead_source)}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <a
                        href={`tel:${lead.mobile_number}`}
                        className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
                      >
                        <Phone className="w-3 h-3" />
                        {lead.mobile_number}
                      </a>
                      <div className="text-[var(--text-muted)]">
                        {[lead.city, lead.state].filter(Boolean).join(", ") || "—"}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <div className="font-semibold text-[var(--text-primary)] capitalize">
                        {lead.customer_category}
                        {lead.solar_capacity_kw ? ` · ${lead.solar_capacity_kw} kW` : ""}
                      </div>
                      <div className="text-[var(--text-muted)]">
                        {lead.estimated_budget
                          ? formatCurrencyINR(lead.estimated_budget)
                          : "Budget TBD"}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs space-y-0.5">
                      <div className="text-[var(--text-secondary)]">
                        Call:{" "}
                        <strong className="text-[var(--text-primary)]">
                          {lead.assigned_calling_id
                            ? staffNameMap.get(lead.assigned_calling_id) ?? "Assigned"
                            : "Unassigned"}
                        </strong>
                      </div>
                      <div className="text-[var(--text-secondary)]">
                        Sales:{" "}
                        <strong className="text-[var(--text-primary)]">
                          {lead.assigned_sales_id
                            ? staffNameMap.get(lead.assigned_sales_id) ?? "Assigned"
                            : "Unassigned"}
                        </strong>
                      </div>
                    </td>
                    <td className="py-3 px-3 space-y-1">
                      <div>
                        <LeadStatusBadge status={lead.lead_status} />
                      </div>
                      <div>
                        <LeadPriorityBadge priority={lead.lead_priority} />
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                      {lead.next_followup_at ? formatDateTime(lead.next_followup_at) : "Not set"}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/leads/${lead.id}`}
                          className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          title="Lead details"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLead(lead);
                              setFormOpen(true);
                            }}
                            className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            title="Edit lead"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteLead(lead)}
                            className="p-2 rounded-lg border border-[var(--border-subtle)] text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                            title="Delete lead"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile & Tablet Cards */}
      <div className="lg:hidden space-y-3">
        {loading ? (
          <div className="crm-surface rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
            Loading leads...
          </div>
        ) : pagedLeads.length === 0 ? (
          <div className="crm-surface rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
            No leads found.
          </div>
        ) : (
          pagedLeads.map((lead) => (
            <div key={lead.id} className="crm-surface rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Link
                    to={`/leads/${lead.id}`}
                    className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                  >
                    {lead.customer_name}
                  </Link>
                  <div className="font-mono text-xs text-[var(--text-muted)]">
                    {lead.lead_code} · {getLeadSourceLabel(lead.lead_source)}
                  </div>
                </div>
                <LeadStatusBadge status={lead.lead_status} />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <a
                  href={`tel:${lead.mobile_number}`}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--accent-primary)]"
                >
                  <Phone className="w-3.5 h-3.5" />
                  {lead.mobile_number}
                </a>
                <span className="text-[var(--text-muted)]">·</span>
                <LeadPriorityBadge priority={lead.lead_priority} />
                {lead.solar_capacity_kw && (
                  <span className="text-[var(--text-secondary)]">
                    · {lead.solar_capacity_kw} kW
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <Link
                  to={`/leads/${lead.id}`}
                  className="text-xs font-semibold text-[var(--accent-primary)]"
                >
                  Open Lead Timeline →
                </Link>
                <div className="flex gap-2">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLead(lead);
                        setFormOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] text-xs font-medium"
                    >
                      Edit
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      <div className="crm-surface rounded-2xl px-4 py-3 flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span>
          Page {page + 1} of {totalPages} ({filteredLeads.length} total)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="p-1.5 rounded-lg border border-[var(--border-subtle)] disabled:opacity-40"
            aria-label="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={page + 1 >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="p-1.5 rounded-lg border border-[var(--border-subtle)] disabled:opacity-40"
            aria-label="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <LeadFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingLead={editingLead}
        staff={staff}
        onSubmit={handleSaveLead}
      />

      <BulkAssignModal
        open={bulkOpen}
        count={selectedIds.size}
        staff={staff}
        onClose={() => setBulkOpen(false)}
        onConfirm={handleBulkAssign}
      />

      {profile && (
        <CsvImportModal
          open={csvOpen}
          onClose={() => setCsvOpen(false)}
          userId={profile.id}
          onImported={async (count) => {
            setBanner(`Imported ${count} lead${count === 1 ? "" : "s"} from CSV.`);
            await loadData();
          }}
        />
      )}
    </div>
  );
}
