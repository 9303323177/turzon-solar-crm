import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, Download, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { downloadCsvFile } from "@/lib/csv";
import { getLeadSourceLabel, LEAD_SOURCES } from "@/lib/leads";
import { formatCurrencyINR } from "@/lib/validators";
import type {
  CallLog,
  Followup,
  Lead,
  Payment,
  Profile,
  Project,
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
  const { can } = useAuth();
  const canExport = can("reports", "export");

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
          <button
            type="button"
            onClick={() =>
              downloadCsvFile(
                `turzon_${reportType}_report_${startDate}_to_${endDate}.csv`,
                tableModel.headers,
                tableModel.rows
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold"
          >
            <Download className="w-4 h-4" />
            Export CSV Report
          </button>
        )}
      </div>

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
