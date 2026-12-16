export type AppRole =
  | "super_admin"
  | "admin"
  | "hr_manager"
  | "calling_executive"
  | "sales_executive";

export type EmploymentStatus = "active" | "on_leave" | "inactive" | "terminated";

export type ModuleKey =
  | "dashboard"
  | "leads"
  | "followups"
  | "calling"
  | "sales"
  | "customers"
  | "quotations"
  | "projects"
  | "employees"
  | "hr_attendance"
  | "hr_salary"
  | "tasks"
  | "reports"
  | "settings"
  | "audit_logs";

export type PermissionAction = "view" | "create" | "edit" | "delete" | "export";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: AppRole;
  is_active: boolean;
  avatar_url: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Employee {
  id: string;
  profile_id: string | null;
  employee_code: string;
  full_name: string;
  phone: string;
  email: string;
  department: string;
  designation: string;
  joining_date: string;
  salary: number;
  role: AppRole;
  employment_status: EmploymentStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface RolePermission {
  role: AppRole;
  module_key: ModuleKey;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_export: boolean;
  updated_by: string | null;
  updated_at: string;
}

export interface CompanySettings {
  id: string;
  company_name: string;
  tagline: string;
  developer_name: string;
  support_email: string;
  support_phone: string;
  gst_number: string;
  office_address: string;
  default_tax_percent: number;
  quotation_validity_days: number;
  quotation_terms: string;
  logo_url: string | null;
  google_sheets_webhook_url?: string;
  last_sheets_sync_at?: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: AppRole | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export type LeadSource =
  | "website"
  | "facebook"
  | "instagram"
  | "google"
  | "referral"
  | "indiamart"
  | "walk_in"
  | "other";

export type CustomerCategory = "residential" | "commercial" | "industrial";
export type LeadPriority = "low" | "medium" | "high" | "urgent";

export type LeadStatus =
  | "new"
  | "not_contacted"
  | "contacted"
  | "interested"
  | "followup_required"
  | "site_visit_scheduled"
  | "quotation_sent"
  | "negotiation"
  | "won"
  | "lost"
  | "not_interested";

export type ContactMethod =
  | "call"
  | "whatsapp"
  | "email"
  | "site_visit"
  | "in_person"
  | "video_call";

export type CallOutcome =
  | "connected"
  | "not_reachable"
  | "no_answer"
  | "interested"
  | "not_interested"
  | "callback_requested"
  | "site_visit_confirmed"
  | "quotation_requested";

export type FollowupStatus = "scheduled" | "completed" | "missed";

export interface Lead {
  id: string;
  lead_code: string;
  customer_name: string;
  mobile_number: string;
  mobile_normalized?: string;
  whatsapp_number: string | null;
  email: string | null;
  state: string;
  city: string;
  full_address: string;
  lead_source: LeadSource;
  customer_category: CustomerCategory;
  solar_capacity_kw: number | null;
  electricity_bill: number | null;
  estimated_budget: number | null;
  property_type: string;
  assigned_calling_id: string | null;
  assigned_sales_id: string | null;
  lead_priority: LeadPriority;
  lead_status: LeadStatus;
  last_contact_at: string | null;
  next_followup_at: string | null;
  remarks: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeadAssignment {
  id: string;
  lead_id: string;
  assigned_calling_id: string | null;
  assigned_sales_id: string | null;
  assigned_by: string | null;
  note: string;
  created_at: string;
}

export interface Followup {
  id: string;
  lead_id: string;
  customer_name: string;
  employee_id: string;
  followup_at: string;
  contact_method: ContactMethod;
  call_outcome: CallOutcome | null;
  customer_response: string;
  remarks: string;
  next_followup_at: string | null;
  status: FollowupStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CallLog {
  id: string;
  lead_id: string;
  caller_id: string;
  customer_mobile: string;
  outcome: CallOutcome;
  remarks: string;
  next_followup_at: string | null;
  called_at: string;
  created_at: string;
}

export type SalesStage =
  | "new_opportunity"
  | "interested"
  | "site_visit"
  | "technical_discussion"
  | "quotation_sent"
  | "negotiation"
  | "won"
  | "lost";

export type QuotationStatus = "draft" | "sent" | "accepted" | "rejected" | "revised";

export type ProjectStage =
  | "order_confirmed"
  | "advance_received"
  | "site_survey"
  | "material_pending"
  | "installation_scheduled"
  | "installation_in_progress"
  | "installation_completed"
  | "final_payment_pending"
  | "project_closed";

export interface Customer {
  id: string;
  customer_code: string;
  lead_id: string | null;
  full_name: string;
  phone: string;
  email: string | null;
  state: string;
  city: string;
  address: string;
  customer_category: CustomerCategory;
  solar_capacity_kw: number | null;
  property_type: string;
  assigned_sales_id: string | null;
  notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SalesDeal {
  id: string;
  deal_code: string;
  lead_id: string | null;
  customer_id: string | null;
  title: string;
  customer_name: string;
  customer_phone: string;
  stage: SalesStage;
  solar_capacity_kw: number;
  estimated_value: number;
  site_visit_date: string | null;
  site_visit_notes: string;
  negotiation_notes: string;
  order_confirmed: boolean;
  assigned_sales_id: string | null;
  closed_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Quotation {
  id: string;
  quotation_number: string;
  lead_id: string | null;
  customer_id: string | null;
  deal_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  customer_address: string;
  solar_capacity_kw: number;
  panel_specs: string;
  inverter_specs: string;
  structure_specs: string;
  installation_charges: number;
  additional_charges: number;
  discount_amount: number;
  tax_percent: number;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  payment_terms: string;
  warranty_terms: string;
  validity_days: number;
  valid_until: string;
  status: QuotationStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuotationItem {
  id: string;
  quotation_id: string;
  item_name: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  line_total: number;
  sort_order: number;
}

export interface ProjectDocumentRef {
  name: string;
  path: string;
  kind: "document" | "photo";
  uploaded_at: string;
}

export interface Project {
  id: string;
  project_code: string;
  customer_id: string;
  deal_id: string | null;
  quotation_id: string | null;
  customer_name: string;
  solar_capacity_kw: number;
  site_address: string;
  stage: ProjectStage;
  assigned_lead_id: string | null;
  assigned_team: string;
  total_contract_value: number;
  start_date: string | null;
  completion_date: string | null;
  document_paths: ProjectDocumentRef[];
  remarks: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  customer_id: string;
  project_id: string | null;
  amount: number;
  payment_date: string;
  payment_mode: string;
  reference_number: string;
  milestone: string;
  notes: string;
  recorded_by: string | null;
  created_at: string;
}

export type AttendanceStatus = "present" | "absent" | "half_day" | "leave";
export type LeaveStatus = "pending" | "approved" | "rejected";
export type SalaryPaymentStatus = "pending" | "paid";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type TaskStatus = "pending" | "in_progress" | "completed" | "cancelled";

export interface AttendanceRecord {
  id: string;
  employee_id: string;
  profile_id: string | null;
  employee_name: string;
  attendance_date: string;
  status: AttendanceStatus;
  check_in_time: string;
  check_out_time: string;
  remarks: string;
  marked_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeaveRequest {
  id: string;
  employee_id: string;
  profile_id: string;
  employee_name: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string;
  status: LeaveStatus;
  reviewed_by: string | null;
  review_note: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SalaryRecord {
  id: string;
  employee_id: string;
  profile_id: string | null;
  employee_name: string;
  salary_month: string;
  basic_salary: number;
  incentives: number;
  deductions: number;
  advance_amount: number;
  net_salary: number;
  payment_status: SalaryPaymentStatus;
  paid_on: string | null;
  payment_reference: string;
  notes: string;
  generated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskComment {
  author_name: string;
  text: string;
  created_at: string;
}

export interface CrmTask {
  id: string;
  task_code: string;
  title: string;
  description: string;
  assigned_to: string;
  assigned_by: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  due_at: string;
  completed_at: string | null;
  comments: TaskComment[];
  created_at: string;
  updated_at: string;
}

export interface CrmNotification {
  id: string;
  recipient_id: string;
  category: string;
  title: string;
  message: string;
  link_path: string;
  is_read: boolean;
  created_by: string | null;
  created_at: string;
}
