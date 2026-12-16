-- ============================================================================
-- TURZON SOLAR CRM — Phase 2: Leads, Assignments, Follow-ups & Calling
-- Client: TURZON SOLAR
-- Developer: SYQORVA TECHNOLOGIES
-- ============================================================================

-- 1. Enumerated Types
DO $$ BEGIN
  CREATE TYPE public.lead_source AS ENUM (
    'website', 'facebook', 'instagram', 'google', 'referral', 'indiamart', 'walk_in', 'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.customer_category AS ENUM ('residential', 'commercial', 'industrial');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.lead_priority AS ENUM ('low', 'medium', 'high', 'urgent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.lead_status AS ENUM (
    'new',
    'not_contacted',
    'contacted',
    'interested',
    'followup_required',
    'site_visit_scheduled',
    'quotation_sent',
    'negotiation',
    'won',
    'lost',
    'not_interested'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.contact_method AS ENUM (
    'call', 'whatsapp', 'email', 'site_visit', 'in_person', 'video_call'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.call_outcome AS ENUM (
    'connected',
    'not_reachable',
    'no_answer',
    'interested',
    'not_interested',
    'callback_requested',
    'site_visit_confirmed',
    'quotation_requested'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.followup_status AS ENUM ('scheduled', 'completed', 'missed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Leads Table
CREATE SEQUENCE IF NOT EXISTS public.lead_code_seq START 10001;

CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_code text NOT NULL UNIQUE DEFAULT ('TZ-LD-' || nextval('public.lead_code_seq')::text),
  customer_name text NOT NULL CHECK (char_length(trim(customer_name)) >= 2),
  mobile_number text NOT NULL CHECK (char_length(regexp_replace(mobile_number, '\D', '', 'g')) >= 10),
  mobile_normalized text GENERATED ALWAYS AS (right(regexp_replace(mobile_number, '\D', '', 'g'), 10)) STORED,
  whatsapp_number text,
  email text,
  state text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  full_address text NOT NULL DEFAULT '',
  lead_source public.lead_source NOT NULL DEFAULT 'website',
  customer_category public.customer_category NOT NULL DEFAULT 'residential',
  solar_capacity_kw numeric(8,2) CHECK (solar_capacity_kw IS NULL OR solar_capacity_kw >= 0),
  electricity_bill numeric(12,2) CHECK (electricity_bill IS NULL OR electricity_bill >= 0),
  estimated_budget numeric(14,2) CHECK (estimated_budget IS NULL OR estimated_budget >= 0),
  property_type text NOT NULL DEFAULT 'Independent House',
  assigned_calling_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_sales_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  lead_priority public.lead_priority NOT NULL DEFAULT 'medium',
  lead_status public.lead_status NOT NULL DEFAULT 'new',
  last_contact_at timestamptz,
  next_followup_at timestamptz,
  remarks text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_leads_mobile_normalized UNIQUE (mobile_normalized)
);

CREATE INDEX IF NOT EXISTS idx_leads_status ON public.leads(lead_status);
CREATE INDEX IF NOT EXISTS idx_leads_source ON public.leads(lead_source);
CREATE INDEX IF NOT EXISTS idx_leads_calling_id ON public.leads(assigned_calling_id);
CREATE INDEX IF NOT EXISTS idx_leads_sales_id ON public.leads(assigned_sales_id);
CREATE INDEX IF NOT EXISTS idx_leads_next_followup ON public.leads(next_followup_at);
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON public.leads(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_mobile_norm ON public.leads(mobile_normalized);

DROP TRIGGER IF EXISTS trg_leads_updated_at ON public.leads;
CREATE TRIGGER trg_leads_updated_at
  BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Lead Assignment History (Append-only)
CREATE TABLE IF NOT EXISTS public.lead_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  assigned_calling_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_sales_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_assignments_lead ON public.lead_assignments(lead_id, created_at DESC);

-- 4. Follow-ups Table (Append-only timeline — never overwrite historical records)
CREATE TABLE IF NOT EXISTS public.followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  customer_name text NOT NULL,
  employee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  followup_at timestamptz NOT NULL,
  contact_method public.contact_method NOT NULL DEFAULT 'call',
  call_outcome public.call_outcome,
  customer_response text NOT NULL DEFAULT '',
  remarks text NOT NULL DEFAULT '',
  next_followup_at timestamptz,
  status public.followup_status NOT NULL DEFAULT 'scheduled',
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_followups_lead_id ON public.followups(lead_id, followup_at DESC);
CREATE INDEX IF NOT EXISTS idx_followups_employee ON public.followups(employee_id, followup_at);
CREATE INDEX IF NOT EXISTS idx_followups_status_at ON public.followups(status, followup_at);

DROP TRIGGER IF EXISTS trg_followups_updated_at ON public.followups;
CREATE TRIGGER trg_followups_updated_at
  BEFORE UPDATE ON public.followups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent overwriting completed follow-up records
CREATE OR REPLACE FUNCTION public.prevent_completed_followup_overwrite()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.status = 'completed' AND (
    NEW.remarks IS DISTINCT FROM OLD.remarks
    OR NEW.customer_response IS DISTINCT FROM OLD.customer_response
    OR NEW.call_outcome IS DISTINCT FROM OLD.call_outcome
    OR NEW.followup_at IS DISTINCT FROM OLD.followup_at
  ) THEN
    RAISE EXCEPTION 'Completed follow-up records are immutable and cannot be overwritten.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_followups_immutable_completed ON public.followups;
CREATE TRIGGER trg_followups_immutable_completed
  BEFORE UPDATE ON public.followups
  FOR EACH ROW EXECUTE FUNCTION public.prevent_completed_followup_overwrite();

-- 5. Calling Executive Call Logs (CRM activity only, no audio recording)
CREATE TABLE IF NOT EXISTS public.call_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  caller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  customer_mobile text NOT NULL,
  outcome public.call_outcome NOT NULL,
  remarks text NOT NULL DEFAULT '',
  next_followup_at timestamptz,
  called_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_call_logs_caller_date ON public.call_logs(caller_id, called_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_logs_lead ON public.call_logs(lead_id, called_at DESC);

-- 6. Duplicate Mobile Check RPC (Safe across RLS boundaries)
CREATE OR REPLACE FUNCTION public.check_duplicate_lead_mobile(
  p_mobile text,
  p_exclude_id uuid DEFAULT NULL
)
RETURNS TABLE (
  exists_duplicate boolean,
  existing_lead_code text,
  existing_customer_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_norm text;
BEGIN
  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  v_norm := right(regexp_replace(COALESCE(p_mobile, ''), '\D', '', 'g'), 10);
  IF char_length(v_norm) < 10 THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT true, l.lead_code, l.customer_name
  FROM public.leads l
  WHERE l.mobile_normalized = v_norm
    AND (p_exclude_id IS NULL OR l.id <> p_exclude_id)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text;
  END IF;
END;
$$;

-- 7. Enable RLS
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_logs ENABLE ROW LEVEL SECURITY;

-- 8. RLS Policies: leads
DROP POLICY IF EXISTS "leads_select_authorized" ON public.leads;
CREATE POLICY "leads_select_authorized"
  ON public.leads FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR (
      public.has_any_role(ARRAY['calling_executive']::public.app_role[])
      AND (assigned_calling_id = auth.uid() OR created_by = auth.uid() OR assigned_calling_id IS NULL)
    )
    OR (
      public.has_any_role(ARRAY['sales_executive']::public.app_role[])
      AND (assigned_sales_id = auth.uid() OR created_by = auth.uid())
    )
  );

DROP POLICY IF EXISTS "leads_insert_authorized" ON public.leads;
CREATE POLICY "leads_insert_authorized"
  ON public.leads FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'calling_executive', 'sales_executive']::public.app_role[])
  );

DROP POLICY IF EXISTS "leads_update_authorized" ON public.leads;
CREATE POLICY "leads_update_authorized"
  ON public.leads FOR UPDATE
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR (
      public.has_any_role(ARRAY['calling_executive']::public.app_role[])
      AND (assigned_calling_id = auth.uid() OR created_by = auth.uid())
    )
    OR (
      public.has_any_role(ARRAY['sales_executive']::public.app_role[])
      AND (assigned_sales_id = auth.uid() OR created_by = auth.uid())
    )
  )
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'calling_executive', 'sales_executive']::public.app_role[])
  );

DROP POLICY IF EXISTS "leads_delete_boss_only" ON public.leads;
CREATE POLICY "leads_delete_boss_only"
  ON public.leads FOR DELETE
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
  );

-- 9. RLS Policies: lead_assignments
DROP POLICY IF EXISTS "lead_assignments_select" ON public.lead_assignments;
CREATE POLICY "lead_assignments_select"
  ON public.lead_assignments FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.leads l WHERE l.id = lead_assignments.lead_id)
  );

DROP POLICY IF EXISTS "lead_assignments_insert" ON public.lead_assignments;
CREATE POLICY "lead_assignments_insert"
  ON public.lead_assignments FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'calling_executive', 'sales_executive']::public.app_role[])
  );

-- 10. RLS Policies: followups
DROP POLICY IF EXISTS "followups_select_authorized" ON public.followups;
CREATE POLICY "followups_select_authorized"
  ON public.followups FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR employee_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.leads l
      WHERE l.id = followups.lead_id
        AND (l.assigned_calling_id = auth.uid() OR l.assigned_sales_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "followups_insert_authorized" ON public.followups;
CREATE POLICY "followups_insert_authorized"
  ON public.followups FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'calling_executive', 'sales_executive']::public.app_role[])
    AND (
      employee_id = auth.uid()
      OR public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    )
  );

DROP POLICY IF EXISTS "followups_update_authorized" ON public.followups;
CREATE POLICY "followups_update_authorized"
  ON public.followups FOR UPDATE
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR employee_id = auth.uid()
  )
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR employee_id = auth.uid()
  );

-- 11. RLS Policies: call_logs (Append-only)
DROP POLICY IF EXISTS "call_logs_select_authorized" ON public.call_logs;
CREATE POLICY "call_logs_select_authorized"
  ON public.call_logs FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR caller_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.leads l
      WHERE l.id = call_logs.lead_id
        AND (l.assigned_calling_id = auth.uid() OR l.assigned_sales_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "call_logs_insert_authorized" ON public.call_logs;
CREATE POLICY "call_logs_insert_authorized"
  ON public.call_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'calling_executive', 'sales_executive']::public.app_role[])
    AND caller_id = auth.uid()
  );
