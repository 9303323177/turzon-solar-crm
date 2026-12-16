import type {
  CallOutcome,
  ContactMethod,
  CustomerCategory,
  FollowupStatus,
  LeadPriority,
  LeadSource,
  LeadStatus,
} from "@/types/database";

export const LEAD_SOURCES: { value: LeadSource; label: string }[] = [
  { value: "website", label: "Website" },
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "google", label: "Google" },
  { value: "referral", label: "Referral" },
  { value: "indiamart", label: "IndiaMART" },
  { value: "walk_in", label: "Walk-in" },
  { value: "other", label: "Other" },
];

export const CUSTOMER_CATEGORIES: { value: CustomerCategory; label: string }[] = [
  { value: "residential", label: "Residential" },
  { value: "commercial", label: "Commercial" },
  { value: "industrial", label: "Industrial" },
];

export const LEAD_PRIORITIES: { value: LeadPriority; label: string; badgeClass: string }[] = [
  { value: "low", label: "Low", badgeClass: "bg-slate-500/15 text-slate-600 dark:text-slate-300" },
  { value: "medium", label: "Medium", badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  { value: "high", label: "High", badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  { value: "urgent", label: "Urgent", badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
];

export const LEAD_STATUSES: { value: LeadStatus; label: string; badgeClass: string }[] = [
  { value: "new", label: "New", badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  { value: "not_contacted", label: "Not Contacted", badgeClass: "bg-slate-500/15 text-slate-700 dark:text-slate-300" },
  { value: "contacted", label: "Contacted", badgeClass: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300" },
  { value: "interested", label: "Interested", badgeClass: "bg-teal-500/15 text-teal-700 dark:text-teal-300" },
  { value: "followup_required", label: "Follow-up Required", badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  { value: "site_visit_scheduled", label: "Site Visit Scheduled", badgeClass: "bg-violet-500/15 text-violet-700 dark:text-violet-300" },
  { value: "quotation_sent", label: "Quotation Sent", badgeClass: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300" },
  { value: "negotiation", label: "Negotiation", badgeClass: "bg-orange-500/15 text-orange-700 dark:text-orange-300" },
  { value: "won", label: "Won", badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  { value: "lost", label: "Lost", badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
  { value: "not_interested", label: "Not Interested", badgeClass: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300" },
];

export const CONTACT_METHODS: { value: ContactMethod; label: string }[] = [
  { value: "call", label: "Phone Call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "site_visit", label: "Site Visit" },
  { value: "in_person", label: "In-Person Meeting" },
  { value: "video_call", label: "Video Call" },
];

export const CALL_OUTCOMES: { value: CallOutcome; label: string }[] = [
  { value: "connected", label: "Connected" },
  { value: "not_reachable", label: "Not Reachable" },
  { value: "no_answer", label: "No Answer" },
  { value: "interested", label: "Interested" },
  { value: "not_interested", label: "Not Interested" },
  { value: "callback_requested", label: "Callback Requested" },
  { value: "site_visit_confirmed", label: "Site Visit Confirmed" },
  { value: "quotation_requested", label: "Quotation Requested" },
];

export const FOLLOWUP_STATUS_META: Record<FollowupStatus, { label: string; badgeClass: string }> = {
  scheduled: { label: "Scheduled", badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  completed: { label: "Completed", badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  missed: { label: "Missed", badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
};

export const PROPERTY_TYPES = [
  "Independent House",
  "Apartment / Housing Society",
  "Commercial Office / Showroom",
  "Factory / Industrial Shed",
  "Hospital / School / Institution",
  "Warehouse / Cold Storage",
  "Agricultural / Farm",
  "Other",
];

export function getLeadStatusMeta(status: LeadStatus) {
  return LEAD_STATUSES.find((s) => s.value === status) ?? LEAD_STATUSES[0];
}

export function getLeadPriorityMeta(priority: LeadPriority) {
  return LEAD_PRIORITIES.find((p) => p.value === priority) ?? LEAD_PRIORITIES[1];
}

export function getLeadSourceLabel(source: LeadSource): string {
  return LEAD_SOURCES.find((s) => s.value === source)?.label ?? source;
}

export function normalizeMobileDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function buildWhatsAppUrl(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}`;
}
