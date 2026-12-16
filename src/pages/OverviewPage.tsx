import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileText,
  Flame,
  IndianRupee,
  Loader2,
  MapPin,
  PhoneCall,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { getLeadSourceLabel, LEAD_SOURCES } from "@/lib/leads";
import { formatCurrencyINR, formatDateTime } from "@/lib/validators";
import { FollowupStatusBadge, LeadStatusBadge } from "@/components/ui/StatusBadge";
import {
  BarTrendCard,
  HorizontalDistributionCard,
  type MonthlyPoint,
  type NamedMetric,
} from "@/components/dashboard/DashboardCharts";
import { SolarEstimatorCard } from "@/components/dashboard/SolarEstimatorCard";
import type { ActivityLog, CrmTask, Followup, Lead, Profile } from "@/types/database";

export function OverviewPage() {
  const { profile, companySettings, can } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [followups, setFollowups] = useState<Followup[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [quotationCount, setQuotationCount] = useState<number>(0);
  const [staff, setStaff] = useState<Profile[]>([]);
  const [recentLogs, setRecentLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadDashboardData = async () => {
      if (!supabase) return;
      setLoading(true);

      const [leadsRes, followupsRes, tasksRes, quotesRes, staffRes, logsRes] = await Promise.all([
        can("leads", "view")
          ? supabase
              .from("leads")
              .select("*")
              .order("created_at", { ascending: false })
              .limit(1000)
          : Promise.resolve({ data: [] }),
        can("followups", "view")
          ? supabase
              .from("followups")
              .select("*")
              .order("followup_at", { ascending: true })
              .limit(500)
          : Promise.resolve({ data: [] }),
        can("tasks", "view")
          ? supabase
              .from("tasks")
              .select("*")
              .in("status", ["pending", "in_progress"])
              .order("due_at", { ascending: true })
              .limit(6)
          : Promise.resolve({ data: [] }),
        can("quotations", "view")
          ? supabase.from("quotations").select("id", { count: "exact", head: true })
          : Promise.resolve({ count: 0 }),
        supabase.from("profiles").select("*").eq("is_active", true),
        can("audit_logs", "view")
          ? supabase
              .from("activity_logs")
              .select("*")
              .order("created_at", { ascending: false })
              .limit(8)
          : Promise.resolve({ data: [] }),
      ]);

      if (!active) return;
      setLeads((leadsRes.data as Lead[]) ?? []);
      setFollowups((followupsRes.data as Followup[]) ?? []);
      setTasks((tasksRes.data as CrmTask[]) ?? []);
      setQuotationCount((quotesRes as { count?: number | null }).count ?? 0);
      setStaff((staffRes.data as Profile[]) ?? []);
      setRecentLogs((logsRes.data as ActivityLog[]) ?? []);
      setLoading(false);
    };

    void loadDashboardData();
    return () => {
      active = false;
    };
  }, [can]);

  const now = useMemo(() => new Date(), []);
  const startOfToday = useMemo(
    () => new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    [now]
  );
  const endOfToday = useMemo(
    () => new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999),
    [now]
  );

  const kpis = useMemo(() => {
    const totalLeads = leads.length;
    const newLeads = leads.filter((l) => l.lead_status === "new").length;
    const activeLeads = leads.filter(
      (l) => !["won", "lost", "not_interested"].includes(l.lead_status)
    ).length;
    const interestedCustomers = leads.filter((l) => l.lead_status === "interested").length;
    const siteVisits = leads.filter((l) => l.lead_status === "site_visit_scheduled").length;
    const quotationsSent = Math.max(
      quotationCount,
      leads.filter((l) => l.lead_status === "quotation_sent").length
    );
    const wonLeads = leads.filter((l) => l.lead_status === "won");
    const lostLeads = leads.filter((l) => l.lead_status === "lost");

    const totalSales = wonLeads.reduce((acc, l) => acc + (Number(l.estimated_budget) || 0), 0);
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const monthlyRevenue = wonLeads
      .filter((l) => {
        const d = new Date(l.updated_at);
        return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
      })
      .reduce((acc, l) => acc + (Number(l.estimated_budget) || 0), 0);

    const scheduledFollowups = followups.filter((f) => f.status === "scheduled");
    const pendingFollowups = scheduledFollowups.length;
    const overdueFollowups = scheduledFollowups.filter(
      (f) => new Date(f.followup_at).getTime() < now.getTime()
    );

    const todaysFollowups = scheduledFollowups.filter((f) => {
      const t = new Date(f.followup_at).getTime();
      return t >= startOfToday.getTime() && t <= endOfToday.getTime();
    });

    const upcomingFollowups = scheduledFollowups.filter(
      (f) => new Date(f.followup_at).getTime() > endOfToday.getTime()
    );

    return {
      totalLeads,
      newLeads,
      activeLeads,
      pendingFollowups,
      overdueFollowups,
      todaysFollowups,
      upcomingFollowups,
      interestedCustomers,
      siteVisits,
      quotationsSent,
      dealsWon: wonLeads.length,
      dealsLost: lostLeads.length,
      totalSales,
      monthlyRevenue,
    };
  }, [leads, followups, quotationCount, now, startOfToday, endOfToday]);

  // 6-Month Lead Growth & Monthly Sales Trend
  const monthlySeries: MonthlyPoint[] = useMemo(() => {
    const points: MonthlyPoint[] = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const m = d.getMonth();
      const y = d.getFullYear();
      const label = d.toLocaleDateString("en-IN", { month: "short" });

      const monthLeads = leads.filter((l) => {
        const cd = new Date(l.created_at);
        return cd.getMonth() === m && cd.getFullYear() === y;
      });

      const monthRevenue = leads
        .filter((l) => {
          if (l.lead_status !== "won") return false;
          const ud = new Date(l.updated_at);
          return ud.getMonth() === m && ud.getFullYear() === y;
        })
        .reduce((sum, l) => sum + (Number(l.estimated_budget) || 0), 0);

      points.push({ label, count: monthLeads.length, revenue: monthRevenue });
    }
    return points;
  }, [leads, now]);

  const conversionMetrics: NamedMetric[] = useMemo(() => {
    const total = Math.max(1, leads.length);
    const stages = [
      { label: "Total Leads", count: leads.length },
      {
        label: "Contacted / Qualified",
        count: leads.filter((l) => !["new", "not_contacted"].includes(l.lead_status)).length,
      },
      {
        label: "Interested & Visits",
        count: leads.filter((l) =>
          ["interested", "site_visit_scheduled", "quotation_sent", "negotiation", "won"].includes(
            l.lead_status
          )
        ).length,
      },
      {
        label: "Quotation & Negotiation",
        count: leads.filter((l) =>
          ["quotation_sent", "negotiation", "won"].includes(l.lead_status)
        ).length,
      },
      { label: "Deals Won", count: leads.filter((l) => l.lead_status === "won").length },
    ];
    return stages.map((s) => ({
      label: s.label,
      value: s.count,
      sublabel: `${Math.round((s.count / total) * 100)}%`,
    }));
  }, [leads]);

  const sourceMetrics: NamedMetric[] = useMemo(() => {
    return LEAD_SOURCES.map((src) => ({
      label: getLeadSourceLabel(src.value),
      value: leads.filter((l) => l.lead_source === src.value).length,
    }))
      .filter((s) => s.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [leads]);

  const employeePerf: NamedMetric[] = useMemo(() => {
    const map = new Map<string, { name: string; total: number; won: number }>();
    staff.forEach((p) => {
      if (["calling_executive", "sales_executive", "admin", "super_admin"].includes(p.role)) {
        map.set(p.id, { name: p.full_name, total: 0, won: 0 });
      }
    });

    leads.forEach((l) => {
      const owners = new Set([l.assigned_calling_id, l.assigned_sales_id].filter(Boolean));
      owners.forEach((uid) => {
        if (!uid) return;
        const entry = map.get(uid);
        if (entry) {
          entry.total += 1;
          if (l.lead_status === "won") entry.won += 1;
        }
      });
    });

    return Array.from(map.values())
      .filter((e) => e.total > 0)
      .sort((a, b) => b.won - a.won || b.total - a.total)
      .slice(0, 6)
      .map((e) => ({
        label: e.name,
        value: e.total,
        sublabel: `${e.won} won`,
      }));
  }, [leads, staff]);

  if (!profile) return null;

  const winRate =
    kpis.dealsWon + kpis.dealsLost > 0
      ? Math.round((kpis.dealsWon / (kpis.dealsWon + kpis.dealsLost)) * 100)
      : 0;

  const heroKpis = [
    {
      label: "Total Leads",
      value: kpis.totalLeads,
      sub: `${kpis.newLeads} new · ${kpis.activeLeads} active`,
      to: "/leads",
      icon: Users,
      iconBg: "bg-[#0A1D37]/10 text-[#0A1D37] dark:bg-sky-400/15 dark:text-sky-300",
      topAccent: "border-t-[#0A1D37] dark:border-t-sky-400",
    },
    {
      label: "Pending Follow-ups",
      value: kpis.pendingFollowups,
      sub:
        kpis.overdueFollowups.length > 0
          ? `${kpis.overdueFollowups.length} overdue attention`
          : `${kpis.todaysFollowups.length} scheduled today`,
      to: "/followups",
      icon: CalendarClock,
      iconBg:
        kpis.overdueFollowups.length > 0
          ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
          : "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400",
      topAccent:
        kpis.overdueFollowups.length > 0 ? "border-t-rose-500" : "border-t-indigo-500",
    },
    {
      label: "Deals Won",
      value: kpis.dealsWon,
      sub: `${winRate}% win rate · ${kpis.dealsLost} lost`,
      to: "/sales",
      icon: CheckCircle2,
      iconBg: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      topAccent: "border-t-emerald-500",
    },
    {
      label: "Total Sales",
      value: formatCurrencyINR(kpis.totalSales),
      sub: `This month: ${formatCurrencyINR(kpis.monthlyRevenue)}`,
      to: "/sales",
      icon: IndianRupee,
      iconBg: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
      topAccent: "border-t-amber-500",
    },
  ];

  const secondaryKpis = [
    { label: "New Leads", value: kpis.newLeads, icon: UserPlus, color: "text-sky-600 dark:text-sky-400 bg-sky-500/10", to: "/leads" },
    { label: "Active Leads", value: kpis.activeLeads, icon: Flame, color: "text-amber-600 dark:text-amber-400 bg-amber-500/10", to: "/leads" },
    {
      label: "Overdue Follow-ups",
      value: kpis.overdueFollowups.length,
      icon: AlertTriangle,
      color: kpis.overdueFollowups.length > 0 ? "text-rose-600 dark:text-rose-400 bg-rose-500/10" : "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
      to: "/followups?tab=overdue",
    },
    { label: "Interested Customers", value: kpis.interestedCustomers, icon: Sparkles, color: "text-teal-600 dark:text-teal-400 bg-teal-500/10", to: "/leads" },
    { label: "Site Visits", value: kpis.siteVisits, icon: MapPin, color: "text-violet-600 dark:text-violet-400 bg-violet-500/10", to: "/sales" },
    { label: "Quotations Sent", value: kpis.quotationsSent, icon: FileText, color: "text-cyan-600 dark:text-cyan-400 bg-cyan-500/10", to: "/quotations" },
    { label: "Deals Lost", value: kpis.dealsLost, icon: XCircle, color: "text-rose-600 dark:text-rose-400 bg-rose-500/10", to: "/sales" },
    { label: "Monthly Revenue", value: formatCurrencyINR(kpis.monthlyRevenue), icon: TrendingUp, color: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10", to: "/reports" },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Header with Architectural Solar Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-[#0A1D37] text-white p-6 sm:p-7 shadow-sm border border-[#1E3A5F] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <img
          src="/images/solar-banner.jpg"
          alt="TURZON SOLAR operations"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-35"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#071529]/95 via-[#0A1D37]/85 to-[#0A1D37]/65"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
            {companySettings?.company_name ?? "TURZON SOLAR"} · Executive Command Center
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold mt-1">
            Welcome back, {profile.full_name}
          </h2>
          <p className="text-xs sm:text-sm text-slate-200 mt-1">
            Real-time solar leads, sales pipeline, site installations, and workforce overview.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap gap-2.5 shrink-0">
          {can("leads", "view") && (
            <Link
              to="/leads"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#057A55] text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              <Users className="w-4 h-4" />
              Manage Leads
            </Link>
          )}
          {can("calling", "view") && (
            <Link
              to="/calling"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold border border-white/15 transition-colors"
            >
              <PhoneCall className="w-4 h-4" />
              Calling Desk
            </Link>
          )}
        </div>
      </section>

      {/* Overdue Follow-up Alert Banner */}
      {kpis.overdueFollowups.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <div className="text-sm font-bold text-rose-700 dark:text-rose-300">
                {kpis.overdueFollowups.length} Overdue Follow-up
                {kpis.overdueFollowups.length === 1 ? "" : "s"} Require Immediate Action
              </div>
              <div className="text-xs text-rose-600 dark:text-rose-400">
                Next overdue: {kpis.overdueFollowups[0]?.customer_name} (scheduled{" "}
                {formatDateTime(kpis.overdueFollowups[0]?.followup_at)})
              </div>
            </div>
          </div>
          <Link
            to="/followups?tab=overdue"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shrink-0"
          >
            Resolve Overdue <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Visual Solar Business Lifecycle Flow (Self-Explanatory at a Glance) */}
      <section className="crm-surface rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              TURZON SOLAR End-to-End Operations Flow
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Click any stage below to jump directly into that team&apos;s workspace
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {[
            { step: "1", title: "Leads", desc: `${kpis.totalLeads} inquiries`, to: "/leads" },
            { step: "2", title: "Calling", desc: `${kpis.pendingFollowups} follow-ups`, to: "/calling" },
            { step: "3", title: "Site Visits", desc: `${kpis.siteVisits} scheduled`, to: "/sales" },
            { step: "4", title: "Quotations", desc: `${kpis.quotationsSent} proposals`, to: "/quotations" },
            { step: "5", title: "Projects", desc: `${kpis.dealsWon} won orders`, to: "/projects" },
          ].map((stage, idx) => (
            <Link
              key={stage.step}
              to={stage.to}
              className="crm-surface-subtle rounded-xl p-3 flex items-center justify-between gap-2 hover:border-[var(--accent-primary)] transition-colors group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-[#0A1D37] text-white dark:bg-emerald-500/20 dark:text-emerald-300 text-xs font-extrabold flex items-center justify-center shrink-0">
                  {stage.step}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {stage.title}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">{stage.desc}</div>
                </div>
              </div>
              {idx < 4 && (
                <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent-primary)] shrink-0 hidden sm:block" />
              )}
            </Link>
          ))}
        </div>
      </section>

      {/* Tier 1: 4 Executive Hero Metric Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {heroKpis.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className={`crm-surface rounded-2xl p-5 border-t-[3px] ${card.topAccent} hover:shadow-md hover:border-[var(--border-strong)] transition-all flex items-start justify-between gap-4 group`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {card.label}
                </div>
                <div className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tabular-nums truncate">
                  {loading ? <Loader2 className="w-5 h-5 animate-spin inline" /> : card.value}
                </div>
                <div className="mt-1.5 text-xs font-medium text-[var(--text-secondary)] truncate">
                  {card.sub}
                </div>
              </div>
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg} group-hover:scale-105 transition-transform`}
              >
                <Icon className="w-5 h-5" />
              </div>
            </Link>
          );
        })}
      </section>

      {/* Tier 2: 8 Compact Operational Metrics */}
      <section className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
        {secondaryKpis.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              to={item.to}
              className="crm-surface rounded-xl p-3.5 hover:border-[var(--accent-primary)] transition-colors flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.color}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="font-display text-lg font-extrabold text-[var(--text-primary)] tabular-nums truncate">
                  {loading ? "—" : item.value}
                </span>
              </div>
              <div className="text-[11px] font-semibold text-[var(--text-secondary)] leading-tight">
                {item.label}
              </div>
            </Link>
          );
        })}
      </section>

      {/* Solar Sizing Estimator + Quick Operations */}
      <SolarEstimatorCard />

      {/* 5 Graphs */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <BarTrendCard
          title="Lead Growth (Last 6 Months)"
          subtitle="Monthly lead acquisition volume"
          data={monthlySeries}
          mode="count"
        />
        <BarTrendCard
          title="Monthly Sales (Last 6 Months)"
          subtitle="Estimated value of won solar deals"
          data={monthlySeries}
          mode="revenue"
        />
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <HorizontalDistributionCard
          title="Lead Conversion Funnel"
          subtitle="Progression from inquiry to won"
          items={conversionMetrics}
          accentColorClass="bg-emerald-500"
        />
        <HorizontalDistributionCard
          title="Lead Source Analysis"
          subtitle="Channel performance breakdown"
          items={sourceMetrics}
          accentColorClass="bg-[#0B1F3A] dark:bg-sky-400"
          emptyText="Add leads to see channel attribution."
        />
        <HorizontalDistributionCard
          title="Employee Performance"
          subtitle="Assigned leads & won deals per executive"
          items={employeePerf}
          accentColorClass="bg-amber-500"
          emptyText="Assign leads to calling or sales staff to track performance."
        />
      </section>

      {/* 6 Operational Sections */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Today's Follow-ups */}
        <div className="crm-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Today&apos;s Follow-ups ({kpis.todaysFollowups.length})
            </h3>
            <Link to="/followups?tab=today" className="text-xs font-semibold text-[var(--accent-primary)] hover:underline">
              Open desk
            </Link>
          </div>
          {kpis.todaysFollowups.length === 0 ? (
            <div className="crm-surface-subtle rounded-xl p-5 text-center text-xs text-[var(--text-muted)]">
              No scheduled follow-ups remaining for today.
            </div>
          ) : (
            <div className="space-y-2.5">
              {kpis.todaysFollowups.slice(0, 5).map((f) => (
                <Link
                  key={f.id}
                  to={`/leads/${f.lead_id}`}
                  className="crm-surface-subtle rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 hover:border-[var(--accent-primary)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {f.customer_name}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      {formatDateTime(f.followup_at)} · {f.contact_method}
                    </div>
                  </div>
                  <FollowupStatusBadge status={f.status} />
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Follow-ups */}
        <div className="crm-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Upcoming Follow-ups ({kpis.upcomingFollowups.length})
            </h3>
            <Link to="/followups?tab=upcoming" className="text-xs font-semibold text-[var(--accent-primary)] hover:underline">
              View schedule
            </Link>
          </div>
          {kpis.upcomingFollowups.length === 0 ? (
            <div className="crm-surface-subtle rounded-xl p-5 text-center text-xs text-[var(--text-muted)]">
              No upcoming follow-ups scheduled beyond today.
            </div>
          ) : (
            <div className="space-y-2.5">
              {kpis.upcomingFollowups.slice(0, 5).map((f) => (
                <Link
                  key={f.id}
                  to={`/leads/${f.lead_id}`}
                  className="crm-surface-subtle rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 hover:border-[var(--accent-primary)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {f.customer_name}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      {formatDateTime(f.followup_at)} · {f.contact_method}
                    </div>
                  </div>
                  <FollowupStatusBadge status={f.status} />
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Recent Leads */}
        <div className="crm-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Recent Leads
            </h3>
            {can("leads", "view") && (
              <Link to="/leads" className="text-xs font-semibold text-[var(--accent-primary)] hover:underline">
                View all leads
              </Link>
            )}
          </div>
          {leads.length === 0 ? (
            <div className="crm-surface-subtle rounded-xl p-5 text-center text-xs text-[var(--text-muted)]">
              No leads recorded yet. Add or import leads in the Leads module.
            </div>
          ) : (
            <div className="space-y-2.5">
              {leads.slice(0, 5).map((lead) => (
                <Link
                  key={lead.id}
                  to={`/leads/${lead.id}`}
                  className="crm-surface-subtle rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 hover:border-[var(--accent-primary)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {lead.customer_name}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      {lead.lead_code} · {lead.city || lead.state || "India"} ·{" "}
                      {lead.solar_capacity_kw ? `${lead.solar_capacity_kw} kW` : getLeadSourceLabel(lead.lead_source)}
                    </div>
                  </div>
                  <LeadStatusBadge status={lead.lead_status} />
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Top Performing Employees */}
        <div className="crm-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-500" />
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Top Performing Employees
            </h3>
          </div>
          {employeePerf.length === 0 ? (
            <div className="crm-surface-subtle rounded-xl p-5 text-center text-xs text-[var(--text-muted)]">
              Performance rankings appear once leads are assigned and closed.
            </div>
          ) : (
            <div className="space-y-2.5">
              {employeePerf.map((emp, idx) => (
                <div
                  key={emp.label}
                  className="crm-surface-subtle rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[#0B1F3A] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {emp.label}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-semibold text-[var(--accent-primary)] shrink-0">
                    {emp.value} leads ({emp.sublabel})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Activities */}
        <div className="crm-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--accent-primary)]" />
              <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                Recent Activities
              </h3>
            </div>
            {can("audit_logs", "view") && (
              <Link to="/audit-logs" className="text-xs font-semibold text-[var(--accent-primary)] hover:underline">
                Full log
              </Link>
            )}
          </div>
          {!can("audit_logs", "view") ? (
            <div className="crm-surface-subtle rounded-xl p-5 text-center text-xs text-[var(--text-muted)]">
              Organization activity logs are restricted to Boss 1 and Boss 2.
            </div>
          ) : recentLogs.length === 0 ? (
            <div className="crm-surface-subtle rounded-xl p-5 text-center text-xs text-[var(--text-muted)]">
              No activity events recorded yet.
            </div>
          ) : (
            <div className="space-y-2">
              {recentLogs.slice(0, 5).map((log) => (
                <div
                  key={log.id}
                  className="crm-surface-subtle rounded-xl px-3.5 py-2 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {log.action}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {log.actor_name ?? "System"} · {log.entity_type}
                    </div>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                    {formatDateTime(log.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pending Tasks (Live from PostgreSQL) */}
        <div className="crm-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-amber-500" />
              <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                Pending Tasks ({tasks.length})
              </h3>
            </div>
            <Link to="/tasks" className="text-xs font-semibold text-[var(--accent-primary)] hover:underline">
              Open tasks
            </Link>
          </div>
          {tasks.length === 0 ? (
            <div className="crm-surface-subtle rounded-xl p-5 text-center text-xs text-[var(--text-muted)]">
              No active pending tasks. Assign tasks in the Tasks module.
            </div>
          ) : (
            <div className="space-y-2">
              {tasks.map((t) => (
                <Link
                  key={t.id}
                  to="/tasks"
                  className="crm-surface-subtle rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 hover:border-[var(--accent-primary)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {t.title}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {t.task_code} · Priority: {t.priority}
                    </div>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                    {formatDateTime(t.due_at)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
