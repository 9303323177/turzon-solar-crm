import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Share2,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { downloadCsvFile, shareCsvToDrive } from "@/lib/csv";
import { syncCrmToGoogleSheets, type GoogleSheetTabPayload } from "@/lib/googleSheetsSync";
import { getLeadSourceLabel, LEAD_SOURCES } from "@/lib/leads";
import { formatCurrencyINR } from "@/lib/validators";
import type {
  CallLog,
  Customer,
  Followup,
  Lead,
  Payment,
  Profile,
  Project,
  Quotation,
  SalesDeal,
} from "@/types/database";

type ReportType =
  | "leads"
  | "employee"
  | "calling"
  | "followups"
  | "sales"
  | "revenue"
  | "sources"
  | "installations";

export function ReportsPage() {
  const { profile, companySettings, refreshAuthData, can } = useAuth();
  const canExport = can("reports", "export");
  const canEditSettings = can("settings", "edit");

  const [reportType, setReportType] = useState<ReportType>("leads");
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [leads, setLeads] = useState<Lead[]>([]);
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [followups, setFollowups] = useState<Followup[]>([]);
  const [deals, setDeals] = useState<SalesDeal[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [staff, setStaff] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [driveNotice, setDriveNotice] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [needsSheetConfig, setNeedsSheetConfig] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const fromIso = `${startDate}T00:00:00.000Z`;
    const toIso = `${endDate}T23:59:59.999Z`;

    const [lRes, cRes, fRes, dRes, pRes, payRes, sRes] = await Promise.all([
      supabase.from("leads").select("*").gte("created_at", fromIso).lte("created_at", toIso),
      supabase.from("call_logs").select("*").gte("called_at", fromIso).lte("called_at", toIso),
      supabase.from("followups").select("*").gte("followup_at", fromIso).lte("followup_at", toIso),
      supabase.from("sales_deals").select("*").gte("created_at", fromIso).lte("created_at", toIso),
      supabase.from("projects").select("*").gte("created_at", fromIso).lte("created_at", toIso),
      supabase.from("payments").select("*").gte("payment_date", startDate).lte("payment_date", endDate),
      supabase.from("profiles").select("*").eq("is_active", true).order("full_name"),
    ]);

    setLeads((lRes.data as Lead[]) ?? []);
    setCalls((cRes.data as CallLog[]) ?? []);
    setFollowups((fRes.data as Followup[]) ?? []);
    setDeals((dRes.data as SalesDeal[]) ?? []);
    setProjects((pRes.data as Project[]) ?? []);
    setPayments((payRes.data as Payment[]) ?? []);
    setStaff((sRes.data as Profile[]) ?? []);
    setLoading(false);
  }, [startDate, endDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const tableModel = useMemo(() => {
    if (reportType === "leads") {
      return {
        headers: ["Lead ID", "Customer", "Source", "Category", "Capacity (kW)", "Status", "Budget"],
        rows: leads.map((l) => [
          l.lead_code,
          l.customer_name,
          getLeadSourceLabel(l.lead_source),
          l.customer_category,
          l.solar_capacity_kw ?? 0,
          l.lead_status,
          formatCurrencyINR(l.estimated_budget ?? 0),
        ]),
      };
    }

    if (reportType === "employee") {
      return {
        headers: ["Employee", "Role", "Leads Handled", "Calls Logged", "Won Deals"],
        rows: staff.map((s) => [
          s.full_name,
          s.role,
          leads.filter((l) => l.assigned_calling_id === s.id || l.assigned_sales_id === s.id)
            .length,
          calls.filter((c) => c.caller_id === s.id).length,
          leads.filter(
            (l) =>
              l.lead_status === "won" &&
              (l.assigned_calling_id === s.id || l.assigned_sales_id === s.id)
          ).length,
        ]),
      };
    }

    if (reportType === "calling") {
      return {
        headers: ["Executive", "Total Calls", "Connected", "Interested", "Not Reachable / Missed"],
        rows: staff
          .filter((s) => ["calling_executive", "admin", "super_admin"].includes(s.role))
          .map((s) => {
            const mine = calls.filter((c) => c.caller_id === s.id);
            return [
              s.full_name,
              mine.length,
              mine.filter((c) => ["connected", "interested"].includes(c.outcome)).length,
              mine.filter((c) => c.outcome === "interested").length,
              mine.filter((c) => ["not_reachable", "no_answer"].includes(c.outcome)).length,
            ];
          }),
      };
    }

    if (reportType === "followups") {
      return {
        headers: ["Customer", "Method", "Outcome", "Status", "Scheduled / Logged At"],
        rows: followups.map((f) => [
          f.customer_name,
          f.contact_method,
          f.call_outcome ?? "—",
          f.status,
          f.followup_at.slice(0, 16).replace("T", " "),
        ]),
      };
    }

    if (reportType === "sales") {
      return {
        headers: ["Deal ID", "Customer", "Stage", "Capacity (kW)", "Estimated Value"],
        rows: deals.map((d) => [
          d.deal_code,
          d.customer_name,
          d.stage,
          d.solar_capacity_kw,
          formatCurrencyINR(d.estimated_value),
        ]),
      };
    }

    if (reportType === "revenue") {
      return {
        headers: ["Payment Date", "Milestone", "Mode", "Reference", "Amount"],
        rows: payments.map((p) => [
          p.payment_date,
          p.milestone,
          p.payment_mode,
          p.reference_number || "—",
          formatCurrencyINR(p.amount),
        ]),
      };
    }

    if (reportType === "sources") {
      return {
        headers: ["Lead Source", "Total Leads", "Won Leads", "Conversion %"],
        rows: LEAD_SOURCES.map((src) => {
          const total = leads.filter((l) => l.lead_source === src.value).length;
          const won = leads.filter(
            (l) => l.lead_source === src.value && l.lead_status === "won"
          ).length;
          return [
            src.label,
            total,
            won,
            total > 0 ? `${Math.round((won / total) * 100)}%` : "0%",
          ];
        }),
      };
    }

    return {
      headers: ["Project ID", "Customer", "Capacity (kW)", "Stage", "Team", "Contract Value"],
      rows: projects.map((pr) => [
        pr.project_code,
        pr.customer_name,
        pr.solar_capacity_kw,
        pr.stage,
        pr.assigned_team,
        formatCurrencyINR(pr.total_contract_value),
      ]),
    };
  }, [reportType, leads, staff, calls, followups, deals, payments, projects]);

  const handleShareToDrive = async () => {
    setDriveError(null);
    setDriveNotice(null);
    setNeedsSheetConfig(false);
    const filename = `turzon_${reportType}_report_${startDate}_to_${endDate}.csv`;
    const res = await shareCsvToDrive(filename, tableModel.headers, tableModel.rows);
    if (res === "shared") {
      setDriveNotice("Spreadsheet shared — select Google Drive or Google Sheets to save.");
    } else if (res === "downloaded") {
      setDriveNotice("CSV downloaded — upload or open directly in Google Sheets / Google Drive.");
    }
  };

  const handleSyncToGoogleSheets = async () => {
    if (!supabase || !profile) return;
    setDriveError(null);
    setDriveNotice(null);
    setNeedsSheetConfig(false);

    const webhookUrl = companySettings?.google_sheets_webhook_url?.trim() ?? "";
    if (!webhookUrl) {
      setNeedsSheetConfig(true);
      setDriveError(
        "Google Apps Script Web App URL is not configured yet. Add it once in Company Settings to enable 1-click Google Drive Sheet sync."
      );
      return;
    }

    setSyncingSheets(true);
    const staffMap = new Map(staff.map((s) => [s.id, s.full_name]));

    const [allLeadsRes, allFollowupsRes, allCallsRes, allCustRes, allDealsRes, allQuotesRes, allProjRes, allPayRes] =
      await Promise.all([
        supabase.from("leads").select("*").order("created_at", { ascending: false }),
        supabase.from("followups").select("*").order("followup_at", { ascending: false }),
        supabase.from("call_logs").select("*").order("called_at", { ascending: false }),
        supabase.from("customers").select("*").order("created_at", { ascending: false }),
        supabase.from("sales_deals").select("*").order("created_at", { ascending: false }),
        supabase.from("quotations").select("*").order("created_at", { ascending: false }),
        supabase.from("projects").select("*").order("created_at", { ascending: false }),
        supabase.from("payments").select("*").order("payment_date", { ascending: false }),
      ]);

    const customersList = (allCustRes.data as Customer[]) ?? [];
    const custMap = new Map(customersList.map((c) => [c.id, c.full_name]));

    const sheets: GoogleSheetTabPayload[] = [
      {
        name: "Leads",
        headers: [
          "Lead Code",
          "Customer Name",
          "Mobile",
          "City",
          "State",
          "Category",
          "Source",
          "Capacity (kW)",
          "Budget (INR)",
          "Calling Exec",
          "Sales Exec",
          "Priority",
          "Status",
          "Next Follow-up",
          "Created Date",
        ],
        rows: ((allLeadsRes.data as Lead[]) ?? []).map((l) => [
          l.lead_code,
          l.customer_name,
          l.mobile_number,
          l.city,
          l.state,
          l.customer_category,
          getLeadSourceLabel(l.lead_source),
          l.solar_capacity_kw ?? 0,
          l.estimated_budget ?? 0,
          l.assigned_calling_id ? staffMap.get(l.assigned_calling_id) ?? "" : "",
          l.assigned_sales_id ? staffMap.get(l.assigned_sales_id) ?? "" : "",
          l.lead_priority,
          l.lead_status,
          l.next_followup_at ?? "",
          l.created_at.slice(0, 10),
        ]),
      },
      {
        name: "Follow-ups",
        headers: ["Customer", "Employee", "Method", "Outcome", "Status", "Scheduled At", "Remarks"],
        rows: ((allFollowupsRes.data as Followup[]) ?? []).map((f) => [
          f.customer_name,
          staffMap.get(f.employee_id) ?? "",
          f.contact_method,
          f.call_outcome ?? "",
          f.status,
          f.followup_at.slice(0, 16).replace("T", " "),
          f.remarks,
        ]),
      },
      {
        name: "Calling Logs",
        headers: ["Mobile", "Caller", "Outcome", "Remarks", "Called At"],
        rows: ((allCallsRes.data as CallLog[]) ?? []).map((c) => [
          c.customer_mobile,
          staffMap.get(c.caller_id) ?? "",
          c.outcome,
          c.remarks,
          c.called_at.slice(0, 16).replace("T", " "),
        ]),
      },
      {
        name: "Customers",
        headers: ["Customer Code", "Name", "Phone", "Email", "City", "State", "Capacity (kW)", "Property"],
        rows: customersList.map((c) => [
          c.customer_code,
          c.full_name,
          c.phone,
          c.email ?? "",
          c.city,
          c.state,
          c.solar_capacity_kw ?? 0,
          c.property_type,
        ]),
      },
      {
        name: "Sales Deals",
        headers: ["Deal Code", "Title", "Customer", "Phone", "Stage", "Capacity (kW)", "Value (INR)", "Confirmed"],
        rows: ((allDealsRes.data as SalesDeal[]) ?? []).map((d) => [
          d.deal_code,
          d.title,
          d.customer_name,
          d.customer_phone,
          d.stage,
          d.solar_capacity_kw,
          d.estimated_value,
          d.order_confirmed ? "Yes" : "No",
        ]),
      },
      {
        name: "Quotations",
        headers: ["Quote #", "Customer", "Phone", "Capacity (kW)", "Total (INR)", "Status", "Valid Until"],
        rows: ((allQuotesRes.data as Quotation[]) ?? []).map((q) => [
          q.quotation_number,
          q.customer_name,
          q.customer_phone,
          q.solar_capacity_kw,
          q.total_amount,
          q.status,
          q.valid_until,
        ]),
      },
      {
        name: "Projects",
        headers: ["Project Code", "Customer", "Site Address", "Capacity (kW)", "Contract (INR)", "Stage", "Start Date", "Completion"],
        rows: ((allProjRes.data as Project[]) ?? []).map((p) => [
          p.project_code,
          p.customer_name,
          p.site_address,
          p.solar_capacity_kw,
          p.total_contract_value,
          p.stage,
          p.start_date ?? "",
          p.completion_date ?? "",
        ]),
      },
      {
        name: "Payments",
        headers: ["Date", "Customer", "Amount (INR)", "Mode", "Milestone", "Reference"],
        rows: ((allPayRes.data as Payment[]) ?? []).map((p) => [
          p.payment_date,
          custMap.get(p.customer_id) ?? "",
          p.amount,
          p.payment_mode,
          p.milestone,
          p.reference_number,
        ]),
      },
    ];

    const { error: syncErr } = await syncCrmToGoogleSheets(webhookUrl, sheets);
    if (syncErr) {
      setSyncingSheets(false);
      setDriveError(syncErr);
      return;
    }

    if (canEditSettings && companySettings?.id) {
      await supabase
        .from("company_settings")
        .update({ last_sheets_sync_at: new Date().toISOString() })
        .eq("id", companySettings.id);
      await refreshAuthData();
    }

    await supabase.from("activity_logs").insert({
      actor_id: profile.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: "GOOGLE_SHEETS_SYNCED",
      entity_type: "company_settings",
      entity_id: companySettings?.id ?? null,
      details: { tabs: sheets.map((s) => s.name) },
    });

    setSyncingSheets(false);
    setDriveNotice(
      `Synced ${sheets.length} live sheets (Leads, Follow-ups, Calls, Customers, Sales, Quotations, Projects, Payments) to Google Drive Sheet!`
    );
  };

  const tabs: { key: ReportType; label: string }[] = [
    { key: "leads", label: "Lead Report" },
    { key: "employee", label: "Employee Performance" },
    { key: "calling", label: "Calling Report" },
    { key: "followups", label: "Follow-up Report" },
    { key: "sales", label: "Sales & Conversion" },
    { key: "revenue", label: "Revenue & Payments" },
    { key: "sources", label: "Lead Source Analysis" },
    { key: "installations", label: "Installations Report" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Reports &amp; Business Analytics
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Live date-filtered operational reports with CSV export
          </p>
        </div>

        {canExport && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsvFile(
                  `turzon_${reportType}_report_${startDate}_to_${endDate}.csv`,
                  tableModel.headers,
                  tableModel.rows
                )
              }
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => void handleShareToDrive()}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-semibold"
              title="Share report directly to Google Drive or Google Sheets app"
            >
              <Share2 className="w-4 h-4" />
              Save to Drive
            </button>
            <button
              type="button"
              disabled={syncingSheets}
              onClick={() => void handleSyncToGoogleSheets()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs sm:text-sm font-semibold disabled:opacity-60 shadow-sm"
            >
              {syncingSheets ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              <span>{syncingSheets ? "Syncing Sheets..." : "Sync to Google Sheet"}</span>
            </button>
          </div>
        )}
      </div>

      {driveNotice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {driveNotice}
          </span>
          <button
            type="button"
            onClick={() => setDriveNotice(null)}
            className="text-xs font-semibold shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {driveError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {driveError}
          </span>
          {needsSheetConfig && canEditSettings && (
            <Link
              to="/settings"
              className="px-3 py-1.5 rounded-lg bg-[#0A1D37] text-white text-xs font-semibold shrink-0"
            >
              Configure in Settings →
            </Link>
          )}
        </div>
      )}

      {/* Date Filters */}
      <div className="crm-surface rounded-2xl p-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-[var(--text-muted)]">From:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="crm-input rounded-xl px-3 py-1.5 text-sm"
          />
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-[var(--text-muted)]">To:</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="crm-input rounded-xl px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setReportType(t.key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
              reportType === t.key
                ? "bg-[#0B1F3A] text-white border-[#0B1F3A]"
                : "crm-surface text-[var(--text-secondary)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="crm-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[11px] font-bold uppercase text-[var(--text-muted)]">
                {tableModel.headers.map((h) => (
                  <th key={h} className="py-3.5 px-4">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
              {loading ? (
                <tr>
                  <td colSpan={tableModel.headers.length} className="py-12 text-center text-[var(--text-muted)]">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    Generating report from PostgreSQL...
                  </td>
                </tr>
              ) : tableModel.rows.length === 0 ? (
                <tr>
                  <td colSpan={tableModel.headers.length} className="py-12 text-center text-[var(--text-muted)]">
                    <BarChart3 className="w-5 h-5 inline mr-2 opacity-60" />
                    No data recorded in the selected date range.
                  </td>
                </tr>
              ) : (
                tableModel.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[var(--bg-surface-subtle)]">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="py-3 px-4">
                        {String(cell)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
