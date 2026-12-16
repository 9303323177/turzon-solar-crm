-- ============================================================================
-- TURZON SOLAR CRM — Phase 1 Core Database Schema & RLS
-- Client: TURZON SOLAR
-- Developer: SYQORVA TECHNOLOGIES
-- Database: Supabase PostgreSQL
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Enumerated Types
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM (
    'super_admin',
    'admin',
    'hr_manager',
    'calling_executive',
    'sales_executive'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.employment_status AS ENUM (
    'active',
    'on_leave',
    'inactive',
    'terminated'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. Shared Timestamp Trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 3. Profiles Table (1:1 with auth.users, safe directory without salary data)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone text,
  role public.app_role NOT NULL DEFAULT 'calling_executive',
  is_active boolean NOT NULL DEFAULT true,
  avatar_url text,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_active ON public.profiles(is_active);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Employees Table (HR & Compensation sensitive data — strictly restricted)
CREATE SEQUENCE IF NOT EXISTS public.employee_code_seq START 1001;

CREATE TABLE IF NOT EXISTS public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  employee_code text NOT NULL UNIQUE DEFAULT ('TZ-EMP-' || nextval('public.employee_code_seq')::text),
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone text NOT NULL CHECK (char_length(trim(phone)) >= 7),
  email text NOT NULL UNIQUE,
  department text NOT NULL,
  designation text NOT NULL,
  joining_date date NOT NULL DEFAULT CURRENT_DATE,
  salary numeric(12,2) NOT NULL DEFAULT 0 CHECK (salary >= 0),
  role public.app_role NOT NULL DEFAULT 'calling_executive',
  employment_status public.employment_status NOT NULL DEFAULT 'active',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_employees_profile_id ON public.employees(profile_id);
CREATE INDEX IF NOT EXISTS idx_employees_role ON public.employees(role);
CREATE INDEX IF NOT EXISTS idx_employees_status ON public.employees(employment_status);
CREATE INDEX IF NOT EXISTS idx_employees_department ON public.employees(department);

DROP TRIGGER IF EXISTS trg_employees_updated_at ON public.employees;
CREATE TRIGGER trg_employees_updated_at
  BEFORE UPDATE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Role Permissions Matrix Table
CREATE TABLE IF NOT EXISTS public.role_permissions (
  role public.app_role NOT NULL,
  module_key text NOT NULL,
  can_view boolean NOT NULL DEFAULT false,
  can_create boolean NOT NULL DEFAULT false,
  can_edit boolean NOT NULL DEFAULT false,
  can_delete boolean NOT NULL DEFAULT false,
  can_export boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role, module_key)
);

DROP TRIGGER IF EXISTS trg_role_permissions_updated_at ON public.role_permissions;
CREATE TRIGGER trg_role_permissions_updated_at
  BEFORE UPDATE ON public.role_permissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Company Settings Table
CREATE TABLE IF NOT EXISTS public.company_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name text NOT NULL DEFAULT 'TURZON SOLAR',
  tagline text NOT NULL DEFAULT 'Clean Energy & Enterprise Solar Solutions',
  developer_name text NOT NULL DEFAULT 'SYQORVA TECHNOLOGIES',
  support_email text NOT NULL DEFAULT 'support@turzonsolar.com',
  support_phone text NOT NULL DEFAULT '',
  gst_number text NOT NULL DEFAULT '',
  office_address text NOT NULL DEFAULT '',
  default_tax_percent numeric(5,2) NOT NULL DEFAULT 13.80 CHECK (default_tax_percent >= 0 AND default_tax_percent <= 100),
  quotation_validity_days integer NOT NULL DEFAULT 15 CHECK (quotation_validity_days > 0),
  quotation_terms text NOT NULL DEFAULT '50% advance with purchase order, 40% upon material delivery at site, 10% on commissioning and net-metering.',
  logo_url text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_company_settings_updated_at ON public.company_settings;
CREATE TRIGGER trg_company_settings_updated_at
  BEFORE UPDATE ON public.company_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Immutable Activity / Audit Logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name text,
  actor_role public.app_role,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_actor_id ON public.activity_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_entity ON public.activity_logs(entity_type, entity_id);

-- 8. Security Definer Helper Functions (Prevent RLS recursion)
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT is_active FROM public.profiles WHERE id = auth.uid()),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.has_any_role(allowed_roles public.app_role[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = true
      AND role = ANY(allowed_roles)
  );
$$;

-- 9. Enable Row Level Security on All Tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- 10. RLS Policies: profiles
DROP POLICY IF EXISTS "profiles_select_active_staff" ON public.profiles;
CREATE POLICY "profiles_select_active_staff"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.is_active_user()
  );

DROP POLICY IF EXISTS "profiles_update_own_non_privileged" ON public.profiles;
CREATE POLICY "profiles_update_own_non_privileged"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() AND public.is_active_user())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "profiles_admin_update" ON public.profiles;
CREATE POLICY "profiles_admin_update"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.has_any_role(ARRAY['super_admin']::public.app_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin']::public.app_role[]));

-- 11. RLS Policies: employees (Salary strictly protected for Super Admin, Admin, HR Manager, or own record)
DROP POLICY IF EXISTS "employees_select_authorized" ON public.employees;
CREATE POLICY "employees_select_authorized"
  ON public.employees FOR SELECT
  TO authenticated
  USING (
    profile_id = auth.uid()
    OR public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[])
  );

DROP POLICY IF EXISTS "employees_insert_authorized" ON public.employees;
CREATE POLICY "employees_insert_authorized"
  ON public.employees FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[])
  );

DROP POLICY IF EXISTS "employees_update_authorized" ON public.employees;
CREATE POLICY "employees_update_authorized"
  ON public.employees FOR UPDATE
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[])
  )
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[])
  );

DROP POLICY IF EXISTS "employees_delete_super_admin_only" ON public.employees;
CREATE POLICY "employees_delete_super_admin_only"
  ON public.employees FOR DELETE
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin']::public.app_role[])
  );

-- 12. RLS Policies: role_permissions
DROP POLICY IF EXISTS "role_permissions_select_active" ON public.role_permissions;
CREATE POLICY "role_permissions_select_active"
  ON public.role_permissions FOR SELECT
  TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "role_permissions_manage_super_admin" ON public.role_permissions;
CREATE POLICY "role_permissions_manage_super_admin"
  ON public.role_permissions FOR ALL
  TO authenticated
  USING (public.has_any_role(ARRAY['super_admin']::public.app_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin']::public.app_role[]));

-- 13. RLS Policies: company_settings
DROP POLICY IF EXISTS "company_settings_select_active" ON public.company_settings;
CREATE POLICY "company_settings_select_active"
  ON public.company_settings FOR SELECT
  TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "company_settings_update_boss" ON public.company_settings;
CREATE POLICY "company_settings_update_boss"
  ON public.company_settings FOR UPDATE
  TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[]));

-- 14. RLS Policies: activity_logs (Append-only)
DROP POLICY IF EXISTS "activity_logs_insert_active" ON public.activity_logs;
CREATE POLICY "activity_logs_insert_active"
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_user()
    AND actor_id = auth.uid()
  );

DROP POLICY IF EXISTS "activity_logs_select_boss" ON public.activity_logs;
CREATE POLICY "activity_logs_select_boss"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[]));

-- 15. Secure RPC for Recording Login Timestamp
CREATE OR REPLACE FUNCTION public.record_login_event()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND OR NOT v_profile.is_active THEN
    RETURN;
  END IF;

  UPDATE public.profiles SET last_login_at = now() WHERE id = auth.uid();

  INSERT INTO public.activity_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, details)
  VALUES (
    v_profile.id,
    v_profile.full_name,
    v_profile.role,
    'USER_LOGIN',
    'auth',
    v_profile.id::text,
    jsonb_build_object('email', v_profile.email)
  );
END;
$$;

-- 16. Seed Default Company Settings
INSERT INTO public.company_settings (company_name, developer_name)
SELECT 'TURZON SOLAR', 'SYQORVA TECHNOLOGIES'
WHERE NOT EXISTS (SELECT 1 FROM public.company_settings);

-- 17. Seed Default Role Permissions Matrix
INSERT INTO public.role_permissions (role, module_key, can_view, can_create, can_edit, can_delete, can_export)
VALUES
  -- super_admin (Boss 1)
  ('super_admin', 'dashboard', true, true, true, true, true),
  ('super_admin', 'leads', true, true, true, true, true),
  ('super_admin', 'followups', true, true, true, true, true),
  ('super_admin', 'calling', true, true, true, true, true),
  ('super_admin', 'sales', true, true, true, true, true),
  ('super_admin', 'customers', true, true, true, true, true),
  ('super_admin', 'quotations', true, true, true, true, true),
  ('super_admin', 'projects', true, true, true, true, true),
  ('super_admin', 'employees', true, true, true, true, true),
  ('super_admin', 'hr_attendance', true, true, true, true, true),
  ('super_admin', 'hr_salary', true, true, true, true, true),
  ('super_admin', 'tasks', true, true, true, true, true),
  ('super_admin', 'reports', true, true, true, true, true),
  ('super_admin', 'settings', true, true, true, true, true),
  ('super_admin', 'audit_logs', true, false, false, false, true),

  -- admin (Boss 2)
  ('admin', 'dashboard', true, true, true, true, true),
  ('admin', 'leads', true, true, true, true, true),
  ('admin', 'followups', true, true, true, true, true),
  ('admin', 'calling', true, true, true, false, true),
  ('admin', 'sales', true, true, true, true, true),
  ('admin', 'customers', true, true, true, true, true),
  ('admin', 'quotations', true, true, true, true, true),
  ('admin', 'projects', true, true, true, true, true),
  ('admin', 'employees', true, true, true, false, true),
  ('admin', 'hr_attendance', true, true, true, false, true),
  ('admin', 'hr_salary', true, true, true, false, true),
  ('admin', 'tasks', true, true, true, true, true),
  ('admin', 'reports', true, true, true, false, true),
  ('admin', 'settings', true, false, true, false, false),
  ('admin', 'audit_logs', true, false, false, false, true),

  -- hr_manager
  ('hr_manager', 'dashboard', true, false, false, false, false),
  ('hr_manager', 'leads', false, false, false, false, false),
  ('hr_manager', 'followups', false, false, false, false, false),
  ('hr_manager', 'calling', false, false, false, false, false),
  ('hr_manager', 'sales', false, false, false, false, false),
  ('hr_manager', 'customers', false, false, false, false, false),
  ('hr_manager', 'quotations', false, false, false, false, false),
  ('hr_manager', 'projects', false, false, false, false, false),
  ('hr_manager', 'employees', true, true, true, false, true),
  ('hr_manager', 'hr_attendance', true, true, true, false, true),
  ('hr_manager', 'hr_salary', true, true, true, false, true),
  ('hr_manager', 'tasks', true, true, true, false, false),
  ('hr_manager', 'reports', true, false, false, false, true),
  ('hr_manager', 'settings', false, false, false, false, false),
  ('hr_manager', 'audit_logs', false, false, false, false, false),

  -- calling_executive
  ('calling_executive', 'dashboard', true, false, false, false, false),
  ('calling_executive', 'leads', true, true, true, false, false),
  ('calling_executive', 'followups', true, true, true, false, false),
  ('calling_executive', 'calling', true, true, true, false, false),
  ('calling_executive', 'sales', false, false, false, false, false),
  ('calling_executive', 'customers', false, false, false, false, false),
  ('calling_executive', 'quotations', false, false, false, false, false),
  ('calling_executive', 'projects', false, false, false, false, false),
  ('calling_executive', 'employees', false, false, false, false, false),
  ('calling_executive', 'hr_attendance', true, true, false, false, false),
  ('calling_executive', 'hr_salary', false, false, false, false, false),
  ('calling_executive', 'tasks', true, true, true, false, false),
  ('calling_executive', 'reports', false, false, false, false, false),
  ('calling_executive', 'settings', false, false, false, false, false),
  ('calling_executive', 'audit_logs', false, false, false, false, false),

  -- sales_executive
  ('sales_executive', 'dashboard', true, false, false, false, false),
  ('sales_executive', 'leads', true, true, true, false, false),
  ('sales_executive', 'followups', true, true, true, false, false),
  ('sales_executive', 'calling', false, false, false, false, false),
  ('sales_executive', 'sales', true, true, true, false, false),
  ('sales_executive', 'customers', true, true, true, false, false),
  ('sales_executive', 'quotations', true, true, true, false, true),
  ('sales_executive', 'projects', true, false, true, false, false),
  ('sales_executive', 'employees', false, false, false, false, false),
  ('sales_executive', 'hr_attendance', true, true, false, false, false),
  ('sales_executive', 'hr_salary', false, false, false, false, false),
  ('sales_executive', 'tasks', true, true, true, false, false),
  ('sales_executive', 'reports', false, false, false, false, false),
  ('sales_executive', 'settings', false, false, false, false, false),
  ('sales_executive', 'audit_logs', false, false, false, false, false)
ON CONFLICT (role, module_key) DO NOTHING;

-- 18. Private Storage Bucket & RLS for CRM Documents
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'crm-documents',
  'crm-documents',
  false,
  5242880, -- 5 MB limit for Free Tier conservation
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "crm_docs_select_active" ON storage.objects;
CREATE POLICY "crm_docs_select_active"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'crm-documents'
    AND public.is_active_user()
  );

DROP POLICY IF EXISTS "crm_docs_insert_active" ON storage.objects;
CREATE POLICY "crm_docs_insert_active"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'crm-documents'
    AND public.is_active_user()
  );

DROP POLICY IF EXISTS "crm_docs_update_active" ON storage.objects;
CREATE POLICY "crm_docs_update_active"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'crm-documents'
    AND public.is_active_user()
  )
  WITH CHECK (
    bucket_id = 'crm-documents'
    AND public.is_active_user()
  );

DROP POLICY IF EXISTS "crm_docs_delete_boss" ON storage.objects;
CREATE POLICY "crm_docs_delete_boss"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'crm-documents'
    AND public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
  );
