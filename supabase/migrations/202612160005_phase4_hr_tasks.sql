-- ============================================================================
-- TURZON SOLAR CRM — Phase 4: HR Attendance, Leave, Payroll & Tasks
-- Client: TURZON SOLAR
-- Developer: SYQORVA TECHNOLOGIES
-- ============================================================================

CREATE TYPE public.attendance_status AS ENUM ('present', 'absent', 'half_day', 'leave');
CREATE TYPE public.leave_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE public.salary_payment_status AS ENUM ('pending', 'paid');
CREATE TYPE public.task_priority AS ENUM ('low', 'medium', 'high', 'urgent');
CREATE TYPE public.task_status AS ENUM ('pending', 'in_progress', 'completed', 'cancelled');

CREATE SEQUENCE public.task_code_seq START 4001;

-- 1. Attendance Register
CREATE TABLE public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  employee_name text NOT NULL,
  attendance_date date NOT NULL DEFAULT CURRENT_DATE,
  status public.attendance_status NOT NULL DEFAULT 'present',
  check_in_time text NOT NULL DEFAULT '09:30',
  check_out_time text NOT NULL DEFAULT '18:30',
  remarks text NOT NULL DEFAULT '',
  marked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_attendance_emp_date UNIQUE (employee_id, attendance_date)
);

CREATE INDEX idx_attendance_date ON public.attendance(attendance_date DESC);
CREATE INDEX idx_attendance_profile ON public.attendance(profile_id);
CREATE INDEX idx_attendance_marked_by ON public.attendance(marked_by);

CREATE TRIGGER trg_attendance_updated_at
  BEFORE UPDATE ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Leave Requests
CREATE TABLE public.leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  employee_name text NOT NULL,
  leave_type text NOT NULL DEFAULT 'Casual Leave',
  start_date date NOT NULL,
  end_date date NOT NULL,
  total_days integer NOT NULL DEFAULT 1 CHECK (total_days > 0),
  reason text NOT NULL,
  status public.leave_status NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  review_note text NOT NULL DEFAULT '',
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_leave_dates CHECK (end_date >= start_date)
);

CREATE INDEX idx_leave_requests_profile ON public.leave_requests(profile_id, created_at DESC);
CREATE INDEX idx_leave_requests_status ON public.leave_requests(status);
CREATE INDEX idx_leave_requests_employee ON public.leave_requests(employee_id);
CREATE INDEX idx_leave_requests_reviewed_by ON public.leave_requests(reviewed_by);

CREATE TRIGGER trg_leave_requests_updated_at
  BEFORE UPDATE ON public.leave_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Monthly Salary & Payroll Records (Strictly HR Manager, Boss 1 & Boss 2 + Own Slip)
CREATE TABLE public.salary_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  employee_name text NOT NULL,
  salary_month text NOT NULL CHECK (salary_month ~ '^\d{4}-\d{2}$'),
  basic_salary numeric(12,2) NOT NULL DEFAULT 0 CHECK (basic_salary >= 0),
  incentives numeric(12,2) NOT NULL DEFAULT 0 CHECK (incentives >= 0),
  deductions numeric(12,2) NOT NULL DEFAULT 0 CHECK (deductions >= 0),
  advance_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (advance_amount >= 0),
  net_salary numeric(12,2) GENERATED ALWAYS AS (GREATEST(0, basic_salary + incentives - deductions - advance_amount)) STORED,
  payment_status public.salary_payment_status NOT NULL DEFAULT 'pending',
  paid_on date,
  payment_reference text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  generated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_salary_emp_month UNIQUE (employee_id, salary_month)
);

CREATE INDEX idx_salary_records_month ON public.salary_records(salary_month DESC);
CREATE INDEX idx_salary_records_profile ON public.salary_records(profile_id);
CREATE INDEX idx_salary_records_generated_by ON public.salary_records(generated_by);

CREATE TRIGGER trg_salary_records_updated_at
  BEFORE UPDATE ON public.salary_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Task Management
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_code text NOT NULL UNIQUE DEFAULT ('TZ-TSK-' || nextval('public.task_code_seq')::text),
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  description text NOT NULL DEFAULT '',
  assigned_to uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  priority public.task_priority NOT NULL DEFAULT 'medium',
  status public.task_status NOT NULL DEFAULT 'pending',
  due_at timestamptz NOT NULL,
  completed_at timestamptz,
  comments jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_tasks_assigned_to ON public.tasks(assigned_to, status);
CREATE INDEX idx_tasks_due_at ON public.tasks(due_at);
CREATE INDEX idx_tasks_assigned_by ON public.tasks(assigned_by);

CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enable RLS
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.salary_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

-- Attendance RLS
CREATE POLICY "attendance_select"
  ON public.attendance FOR SELECT
  TO authenticated
  USING (
    profile_id = (select auth.uid())
    OR public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[])
  );

CREATE POLICY "attendance_insert"
  ON public.attendance FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[])
    OR (public.is_active_user() AND profile_id = (select auth.uid()))
  );

CREATE POLICY "attendance_update"
  ON public.attendance FOR UPDATE
  TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[]));

-- Leave Requests RLS
CREATE POLICY "leave_select"
  ON public.leave_requests FOR SELECT
  TO authenticated
  USING (
    profile_id = (select auth.uid())
    OR public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[])
  );

CREATE POLICY "leave_insert"
  ON public.leave_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_user()
    AND (
      profile_id = (select auth.uid())
      OR public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[])
    )
  );

CREATE POLICY "leave_update"
  ON public.leave_requests FOR UPDATE
  TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[]));

-- Salary Records RLS (Strictly HR & Bosses; employees can only view their own paid/generated slips)
CREATE POLICY "salary_select"
  ON public.salary_records FOR SELECT
  TO authenticated
  USING (
    profile_id = (select auth.uid())
    OR public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[])
  );

CREATE POLICY "salary_manage_hr_boss"
  ON public.salary_records FOR ALL
  TO authenticated
  USING (public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[]))
  WITH CHECK (public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[]));

-- Tasks RLS
CREATE POLICY "tasks_select"
  ON public.tasks FOR SELECT
  TO authenticated
  USING (
    assigned_to = (select auth.uid())
    OR assigned_by = (select auth.uid())
    OR public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[])
  );

CREATE POLICY "tasks_insert"
  ON public.tasks FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_user());

CREATE POLICY "tasks_update"
  ON public.tasks FOR UPDATE
  TO authenticated
  USING (
    assigned_to = (select auth.uid())
    OR assigned_by = (select auth.uid())
    OR public.has_any_role(ARRAY['super_admin', 'admin', 'hr_manager']::public.app_role[])
  )
  WITH CHECK (public.is_active_user());

CREATE POLICY "tasks_delete"
  ON public.tasks FOR DELETE
  TO authenticated
  USING (
    assigned_by = (select auth.uid())
    OR public.has_any_role(ARRAY['super_admin', 'admin']::public.app_role[])
  );
