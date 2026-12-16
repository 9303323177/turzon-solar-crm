-- ============================================================================
-- TURZON SOLAR CRM — Phase 3: Sales, Customers, Quotations, Projects & Payments
-- Client: TURZON SOLAR
-- Developer: SYQORVA TECHNOLOGIES
-- ============================================================================

CREATE TYPE public.sales_stage AS ENUM (
  'new_opportunity',
  'interested',
  'site_visit',
  'technical_discussion',
  'quotation_sent',
  'negotiation',
  'won',
  'lost'
);

CREATE TYPE public.quotation_status AS ENUM (
  'draft',
  'sent',
  'accepted',
  'rejected',
  'revised'
);

CREATE TYPE public.project_stage AS ENUM (
  'order_confirmed',
  'advance_received',
  'site_survey',
  'material_pending',
  'installation_scheduled',
  'installation_in_progress',
  'installation_completed',
  'final_payment_pending',
  'project_closed'
);

CREATE SEQUENCE public.customer_code_seq START 5001;
CREATE SEQUENCE public.deal_code_seq START 3001;
CREATE SEQUENCE public.quotation_seq START 2001;
CREATE SEQUENCE public.project_code_seq START 7001;

-- 1. Central Customer Database
CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_code text NOT NULL UNIQUE DEFAULT ('TZ-CUST-' || nextval('public.customer_code_seq')::text),
  lead_id uuid UNIQUE REFERENCES public.leads(id) ON DELETE SET NULL,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone text NOT NULL CHECK (char_length(regexp_replace(phone, '\D', '', 'g')) >= 10),
  phone_normalized text GENERATED ALWAYS AS (right(regexp_replace(phone, '\D', '', 'g'), 10)) STORED,
  email text,
  state text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  customer_category public.customer_category NOT NULL DEFAULT 'residential',
  solar_capacity_kw numeric(8,2) CHECK (solar_capacity_kw IS NULL OR solar_capacity_kw >= 0),
  property_type text NOT NULL DEFAULT 'Independent House',
  assigned_sales_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_customers_phone_normalized UNIQUE (phone_normalized)
);

CREATE INDEX idx_customers_sales_id ON public.customers(assigned_sales_id);
CREATE INDEX idx_customers_created_by ON public.customers(created_by);

CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Sales Deals (Kanban Pipeline)
CREATE TABLE public.sales_deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_code text NOT NULL UNIQUE DEFAULT ('TZ-DL-' || nextval('public.deal_code_seq')::text),
  lead_id uuid UNIQUE REFERENCES public.leads(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  title text NOT NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  stage public.sales_stage NOT NULL DEFAULT 'new_opportunity',
  solar_capacity_kw numeric(8,2) NOT NULL DEFAULT 0 CHECK (solar_capacity_kw >= 0),
  estimated_value numeric(14,2) NOT NULL DEFAULT 0 CHECK (estimated_value >= 0),
  site_visit_date timestamptz,
  site_visit_notes text NOT NULL DEFAULT '',
  negotiation_notes text NOT NULL DEFAULT '',
  order_confirmed boolean NOT NULL DEFAULT false,
  assigned_sales_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  closed_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_sales_deals_stage ON public.sales_deals(stage);
CREATE INDEX idx_sales_deals_sales_id ON public.sales_deals(assigned_sales_id);
CREATE INDEX idx_sales_deals_customer_id ON public.sales_deals(customer_id);
CREATE INDEX idx_sales_deals_created_by ON public.sales_deals(created_by);

CREATE TRIGGER trg_sales_deals_updated_at
  BEFORE UPDATE ON public.sales_deals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Solar Quotations & Line Items
CREATE TABLE public.quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_number text NOT NULL UNIQUE DEFAULT ('TZ-QT-' || nextval('public.quotation_seq')::text),
  lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  deal_id uuid REFERENCES public.sales_deals(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_email text,
  customer_address text NOT NULL DEFAULT '',
  solar_capacity_kw numeric(8,2) NOT NULL CHECK (solar_capacity_kw > 0),
  panel_specs text NOT NULL,
  inverter_specs text NOT NULL,
  structure_specs text NOT NULL,
  installation_charges numeric(12,2) NOT NULL DEFAULT 0 CHECK (installation_charges >= 0),
  additional_charges numeric(12,2) NOT NULL DEFAULT 0 CHECK (additional_charges >= 0),
  discount_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_percent numeric(5,2) NOT NULL DEFAULT 13.80 CHECK (tax_percent >= 0 AND tax_percent <= 100),
  subtotal numeric(14,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  tax_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  payment_terms text NOT NULL DEFAULT '',
  warranty_terms text NOT NULL DEFAULT '25 Years performance warranty on solar modules, 5–10 Years manufacturer warranty on inverter.',
  validity_days integer NOT NULL DEFAULT 15 CHECK (validity_days > 0),
  valid_until date NOT NULL DEFAULT (CURRENT_DATE + 15),
  status public.quotation_status NOT NULL DEFAULT 'draft',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_quotations_lead ON public.quotations(lead_id);
CREATE INDEX idx_quotations_customer ON public.quotations(customer_id);
CREATE INDEX idx_quotations_deal ON public.quotations(deal_id);
CREATE INDEX idx_quotations_created_by ON public.quotations(created_by);

CREATE TRIGGER trg_quotations_updated_at
  BEFORE UPDATE ON public.quotations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.quotation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id uuid NOT NULL REFERENCES public.quotations(id) ON DELETE CASCADE,
  item_name text NOT NULL,
  description text NOT NULL DEFAULT '',
  quantity numeric(10,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit text NOT NULL DEFAULT 'Nos',
  unit_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  line_total numeric(14,2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
  sort_order integer NOT NULL DEFAULT 0
);

CREATE INDEX idx_quotation_items_qid ON public.quotation_items(quotation_id);

-- 4. Installation & Project Tracking
CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_code text NOT NULL UNIQUE DEFAULT ('TZ-PRJ-' || nextval('public.project_code_seq')::text),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  deal_id uuid REFERENCES public.sales_deals(id) ON DELETE SET NULL,
  quotation_id uuid REFERENCES public.quotations(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  solar_capacity_kw numeric(8,2) NOT NULL CHECK (solar_capacity_kw > 0),
  site_address text NOT NULL,
  stage public.project_stage NOT NULL DEFAULT 'order_confirmed',
  assigned_lead_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_team text NOT NULL DEFAULT '',
  total_contract_value numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_contract_value >= 0),
  start_date date,
  completion_date date,
  document_paths jsonb NOT NULL DEFAULT '[]'::jsonb,
  remarks text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_projects_customer ON public.projects(customer_id);
CREATE INDEX idx_projects_stage ON public.projects(stage);
CREATE INDEX idx_projects_assigned_lead ON public.projects(assigned_lead_id);
CREATE INDEX idx_projects_deal_id ON public.projects(deal_id);
CREATE INDEX idx_projects_quotation_id ON public.projects(quotation_id);
CREATE INDEX idx_projects_created_by ON public.projects(created_by);

CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Customer & Project Payments
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_mode text NOT NULL DEFAULT 'UPI / Bank Transfer',
  reference_number text NOT NULL DEFAULT '',
  milestone text NOT NULL DEFAULT 'Advance',
  notes text NOT NULL DEFAULT '',
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_payments_customer ON public.payments(customer_id, payment_date DESC);
CREATE INDEX idx_payments_project ON public.payments(project_id, payment_date DESC);
CREATE INDEX idx_payments_recorded_by ON public.payments(recorded_by);

-- 6. Convert Won Lead to Customer Without Duplicates
CREATE OR REPLACE FUNCTION public.convert_won_lead_to_customer(p_lead_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lead public.leads%ROWTYPE;
  v_customer_id uuid;
  v_norm text;
BEGIN
  IF NOT public.has_any_role(ARRAY['super_admin', 'admin', 'sales_executive']::public.app_role[]) THEN
    RAISE EXCEPTION 'Only Super Admin, Admin, or Sales Executive can convert leads to customers.';
  END IF;

  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found.';
  END IF;

  IF NOT public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
     AND v_lead.assigned_sales_id IS DISTINCT FROM auth.uid()
     AND v_lead.created_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'You are not assigned to this lead.';
  END IF;

  v_norm := right(regexp_replace(v_lead.mobile_number, '\D', '', 'g'), 10);

  SELECT id INTO v_customer_id
  FROM public.customers
  WHERE lead_id = p_lead_id OR phone_normalized = v_norm
  LIMIT 1;

  IF v_customer_id IS NULL THEN
    INSERT INTO public.customers (
      lead_id, full_name, phone, email, state, city, address,
      customer_category, solar_capacity_kw, property_type,
      assigned_sales_id, notes, created_by
    )
    VALUES (
      v_lead.id,
      v_lead.customer_name,
      v_lead.mobile_number,
      v_lead.email,
      v_lead.state,
      v_lead.city,
      v_lead.full_address,
      v_lead.customer_category,
      v_lead.solar_capacity_kw,
      v_lead.property_type,
      v_lead.assigned_sales_id,
      v_lead.remarks,
      auth.uid()
    )
    RETURNING id INTO v_customer_id;
  END IF;

  UPDATE public.leads
  SET lead_status = 'won'
  WHERE id = p_lead_id AND lead_status <> 'won';

  UPDATE public.sales_deals
  SET customer_id = v_customer_id,
      stage = 'won',
      order_confirmed = true,
      closed_at = COALESCE(closed_at, now())
  WHERE lead_id = p_lead_id;

  RETURN v_customer_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.convert_won_lead_to_customer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_won_lead_to_customer(uuid) TO authenticated;

-- 7. Enable RLS on All Phase 3 Tables
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- Customers RLS
CREATE POLICY "customers_select_sales_boss"
  ON public.customers FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR (
      public.has_any_role(ARRAY['sales_executive']::public.app_role[])
      AND (assigned_sales_id = (select auth.uid()) OR created_by = (select auth.uid()))
    )
  );

CREATE POLICY "customers_insert_sales_boss"
  ON public.customers FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'sales_executive']::public.app_role[])
  );

CREATE POLICY "customers_update_sales_boss"
  ON public.customers FOR UPDATE
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR (
      public.has_any_role(ARRAY['sales_executive']::public.app_role[])
      AND (assigned_sales_id = (select auth.uid()) OR created_by = (select auth.uid()))
    )
  )
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'sales_executive']::public.app_role[])
  );

CREATE POLICY "customers_delete_boss"
  ON public.customers FOR DELETE
  TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[]));

-- Sales Deals RLS
CREATE POLICY "sales_deals_select"
  ON public.sales_deals FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR (
      public.has_any_role(ARRAY['sales_executive']::public.app_role[])
      AND (assigned_sales_id = (select auth.uid()) OR created_by = (select auth.uid()))
    )
  );

CREATE POLICY "sales_deals_insert"
  ON public.sales_deals FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'sales_executive']::public.app_role[])
  );

CREATE POLICY "sales_deals_update"
  ON public.sales_deals FOR UPDATE
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR (
      public.has_any_role(ARRAY['sales_executive']::public.app_role[])
      AND (assigned_sales_id = (select auth.uid()) OR created_by = (select auth.uid()))
    )
  )
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'sales_executive']::public.app_role[])
  );

CREATE POLICY "sales_deals_delete_boss"
  ON public.sales_deals FOR DELETE
  TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[]));

-- Quotations & Items RLS
CREATE POLICY "quotations_select"
  ON public.quotations FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR (
      public.has_any_role(ARRAY['sales_executive']::public.app_role[])
      AND created_by = (select auth.uid())
    )
  );

CREATE POLICY "quotations_insert"
  ON public.quotations FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'sales_executive']::public.app_role[])
  );

CREATE POLICY "quotations_update"
  ON public.quotations FOR UPDATE
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR (
      public.has_any_role(ARRAY['sales_executive']::public.app_role[])
      AND created_by = (select auth.uid())
    )
  )
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'sales_executive']::public.app_role[])
  );

CREATE POLICY "quotations_delete_boss"
  ON public.quotations FOR DELETE
  TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[]));

CREATE POLICY "quotation_items_all"
  ON public.quotation_items FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.quotations q WHERE q.id = quotation_items.quotation_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.quotations q WHERE q.id = quotation_items.quotation_id));

-- Projects RLS
CREATE POLICY "projects_select"
  ON public.projects FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR (
      public.has_any_role(ARRAY['sales_executive']::public.app_role[])
      AND (assigned_lead_id = (select auth.uid()) OR created_by = (select auth.uid()))
    )
  );

CREATE POLICY "projects_insert"
  ON public.projects FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'sales_executive']::public.app_role[])
  );

CREATE POLICY "projects_update"
  ON public.projects FOR UPDATE
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR (
      public.has_any_role(ARRAY['sales_executive']::public.app_role[])
      AND (assigned_lead_id = (select auth.uid()) OR created_by = (select auth.uid()))
    )
  )
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'sales_executive']::public.app_role[])
  );

CREATE POLICY "projects_delete_boss"
  ON public.projects FOR DELETE
  TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[]));

-- Payments RLS
CREATE POLICY "payments_select"
  ON public.payments FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
    OR EXISTS (SELECT 1 FROM public.customers c WHERE c.id = payments.customer_id)
  );

CREATE POLICY "payments_insert"
  ON public.payments FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'sales_executive']::public.app_role[])
  );
