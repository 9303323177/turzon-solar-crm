import type { ProjectStage, QuotationStatus, SalesStage } from "@/types/database";

export const SALES_STAGES: {
  value: SalesStage;
  label: string;
  badgeClass: string;
  headerAccent: string;
}[] = [
  {
    value: "new_opportunity",
    label: "New Opportunity",
    badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    headerAccent: "border-t-sky-500",
  },
  {
    value: "interested",
    label: "Interested",
    badgeClass: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
    headerAccent: "border-t-teal-500",
  },
  {
    value: "site_visit",
    label: "Site Visit",
    badgeClass: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
    headerAccent: "border-t-violet-500",
  },
  {
    value: "technical_discussion",
    label: "Technical Discussion",
    badgeClass: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
    headerAccent: "border-t-indigo-500",
  },
  {
    value: "quotation_sent",
    label: "Quotation Sent",
    badgeClass: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
    headerAccent: "border-t-cyan-500",
  },
  {
    value: "negotiation",
    label: "Negotiation",
    badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    headerAccent: "border-t-amber-500",
  },
  {
    value: "won",
    label: "Won",
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    headerAccent: "border-t-emerald-500",
  },
  {
    value: "lost",
    label: "Lost",
    badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
    headerAccent: "border-t-rose-500",
  },
];

export const QUOTATION_STATUS_META: Record<
  QuotationStatus,
  { label: string; badgeClass: string }
> = {
  draft: { label: "Draft", badgeClass: "bg-slate-500/15 text-slate-700 dark:text-slate-300" },
  sent: { label: "Sent", badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  accepted: {
    label: "Accepted",
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  rejected: { label: "Rejected", badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
  revised: { label: "Revised", badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
};

export const PROJECT_STAGES: { value: ProjectStage; label: string; badgeClass: string }[] = [
  { value: "order_confirmed", label: "Order Confirmed", badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  { value: "advance_received", label: "Advance Received", badgeClass: "bg-teal-500/15 text-teal-700 dark:text-teal-300" },
  { value: "site_survey", label: "Site Survey", badgeClass: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300" },
  { value: "material_pending", label: "Material Pending", badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  { value: "installation_scheduled", label: "Installation Scheduled", badgeClass: "bg-violet-500/15 text-violet-700 dark:text-violet-300" },
  { value: "installation_in_progress", label: "Installation In Progress", badgeClass: "bg-orange-500/15 text-orange-700 dark:text-orange-300" },
  { value: "installation_completed", label: "Installation Completed", badgeClass: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300" },
  { value: "final_payment_pending", label: "Final Payment Pending", badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
  { value: "project_closed", label: "Project Closed", badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
];

export const PAYMENT_MODES = [
  "UPI / QR",
  "NEFT / RTGS / IMPS",
  "Cheque",
  "Cash",
  "Solar Loan Disbursement",
];

export function getSalesStageMeta(stage: SalesStage) {
  return SALES_STAGES.find((s) => s.value === stage) ?? SALES_STAGES[0];
}

export function getProjectStageMeta(stage: ProjectStage) {
  return PROJECT_STAGES.find((s) => s.value === stage) ?? PROJECT_STAGES[0];
}
