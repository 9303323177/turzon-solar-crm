-- ============================================================================
-- TURZON SOLAR CRM — Initial Super Admin (Boss 1) Bootstrap Script
-- Run this ONCE in Supabase SQL Editor AFTER creating the first user in:
-- Supabase Dashboard -> Authentication -> Users -> Add user
-- Replace 'boss1@turzonsolar.com', 'Boss 1 Name', and '+919999999999' below.
-- ============================================================================

DO $$
DECLARE
  v_user_id uuid;
  v_email text := 'boss1@turzonsolar.com'; -- CHANGE THIS to your actual Supabase Auth user email
  v_name text := 'Director — TURZON SOLAR'; -- CHANGE THIS to Boss 1's full name
  v_phone text := '+919876543210'; -- CHANGE THIS to Boss 1's phone
BEGIN
  SELECT id INTO v_user_id FROM auth.users WHERE email = v_email LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Auth user with email % not found. Create the user in Supabase Auth first.', v_email;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone, role, is_active)
  VALUES (v_user_id, v_email, v_name, v_phone, 'super_admin', true)
  ON CONFLICT (id) DO UPDATE
  SET role = 'super_admin',
      is_active = true,
      full_name = EXCLUDED.full_name,
      phone = EXCLUDED.phone;

  INSERT INTO public.employees (
    profile_id, full_name, phone, email, department, designation, joining_date, salary, role, employment_status
  )
  VALUES (
    v_user_id, v_name, v_phone, v_email, 'Executive Management', 'Managing Director (Boss 1)', CURRENT_DATE, 0, 'super_admin', 'active'
  )
  ON CONFLICT (email) DO UPDATE
  SET profile_id = v_user_id,
      role = 'super_admin',
      employment_status = 'active';
END $$;
