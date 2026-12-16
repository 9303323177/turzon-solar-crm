-- ============================================================================
-- TURZON SOLAR CRM — Server-Side PostgreSQL RPC for Admin Employee Management
-- Allows authorized Super Admin / Admin / HR accounts to create employees,
-- update access/status, and reset passwords atomically without requiring
-- external Deno Edge Function CLI deployment.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_manage_employee(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_caller_id uuid;
  v_caller public.profiles%ROWTYPE;
  v_action text;
  v_email text;
  v_password text;
  v_full_name text;
  v_phone text;
  v_department text;
  v_designation text;
  v_joining_date date;
  v_salary numeric;
  v_role public.app_role;
  v_new_user_id uuid;
  v_emp public.employees%ROWTYPE;
  v_target_id uuid;
  v_is_active boolean;
  v_emp_status text;
  v_new_password text;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Unauthorized session. Please sign in again.');
  END IF;

  SELECT * INTO v_caller
  FROM public.profiles
  WHERE id = v_caller_id;

  IF NOT FOUND OR NOT v_caller.is_active THEN
    RETURN jsonb_build_object('error', 'Caller account is inactive or unauthorized.');
  END IF;

  v_action := COALESCE(payload ->> 'action', '');

  IF v_action = 'create_employee' THEN
    IF v_caller.role NOT IN ('super_admin', 'admin', 'hr_manager') THEN
      RETURN jsonb_build_object('error', 'Only Super Admin, Admin, or HR Manager can create employees.');
    END IF;

    v_email := lower(trim(COALESCE(payload ->> 'email', '')));
    v_password := COALESCE(payload ->> 'password', '');
    v_full_name := trim(COALESCE(payload ->> 'full_name', ''));
    v_phone := trim(COALESCE(payload ->> 'phone', ''));
    v_department := trim(COALESCE(payload ->> 'department', ''));
    v_designation := trim(COALESCE(payload ->> 'designation', ''));
    v_joining_date := COALESCE(NULLIF(trim(payload ->> 'joining_date'), '')::date, CURRENT_DATE);
    v_salary := GREATEST(COALESCE((payload ->> 'salary')::numeric, 0), 0);
    v_role := (payload ->> 'role')::public.app_role;

    IF v_caller.role <> 'super_admin' AND v_role = 'super_admin' THEN
      RETURN jsonb_build_object('error', 'Only Super Admin can assign the Super Admin role.');
    END IF;

    IF v_email = '' OR v_email !~* '^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$' THEN
      RETURN jsonb_build_object('error', 'Enter a valid corporate email address.');
    END IF;

    IF length(v_password) < 8 THEN
      RETURN jsonb_build_object('error', 'Initial password must be at least 8 characters.');
    END IF;

    IF length(v_full_name) < 2 OR v_phone = '' OR v_department = '' OR v_designation = '' THEN
      RETURN jsonb_build_object('error', 'Name, phone, department, and designation are required.');
    END IF;

    IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_email)
       OR EXISTS (SELECT 1 FROM public.profiles WHERE lower(email) = v_email) THEN
      RETURN jsonb_build_object('error', 'An employee account with this email already exists.');
    END IF;

    IF EXISTS (SELECT 1 FROM public.employees WHERE phone = v_phone) THEN
      RETURN jsonb_build_object('error', 'An employee record with this phone number already exists.');
    END IF;

    v_new_user_id := extensions.gen_random_uuid();

    INSERT INTO auth.users (
      id,
      instance_id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      is_sso_user,
      is_anonymous
    )
    VALUES (
      v_new_user_id,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      v_email,
      extensions.crypt(v_password, extensions.gen_salt('bf')),
      now(),
      '',
      '',
      '',
      '',
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
      jsonb_build_object('full_name', v_full_name, 'role', v_role::text),
      now(),
      now(),
      false,
      false
    );

    INSERT INTO auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    )
    VALUES (
      extensions.gen_random_uuid(),
      v_new_user_id,
      v_new_user_id::text,
      jsonb_build_object(
        'sub', v_new_user_id::text,
        'email', v_email,
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      now(),
      now(),
      now()
    );

    INSERT INTO public.profiles (id, email, full_name, phone, role, is_active)
    VALUES (v_new_user_id, v_email, v_full_name, v_phone, v_role, true);

    INSERT INTO public.employees (
      profile_id,
      full_name,
      phone,
      email,
      department,
      designation,
      joining_date,
      salary,
      role,
      employment_status,
      created_by
    )
    VALUES (
      v_new_user_id,
      v_full_name,
      v_phone,
      v_email,
      v_department,
      v_designation,
      v_joining_date,
      v_salary,
      v_role,
      'active',
      v_caller.id
    )
    RETURNING * INTO v_emp;

    INSERT INTO public.activity_logs (
      actor_id,
      actor_name,
      actor_role,
      action,
      entity_type,
      entity_id,
      details
    )
    VALUES (
      v_caller.id,
      v_caller.full_name,
      v_caller.role,
      'EMPLOYEE_CREATED',
      'employee',
      v_emp.id,
      jsonb_build_object(
        'email', v_emp.email,
        'role', v_emp.role,
        'employee_code', v_emp.employee_code
      )
    );

    RETURN jsonb_build_object('employee', to_jsonb(v_emp));

  ELSIF v_action = 'update_access' THEN
    IF v_caller.role <> 'super_admin' THEN
      RETURN jsonb_build_object('error', 'Only Super Admin can modify roles or deactivate accounts.');
    END IF;

    v_target_id := (payload ->> 'profile_id')::uuid;
    IF v_target_id IS NULL THEN
      RETURN jsonb_build_object('error', 'Target employee profile_id is required.');
    END IF;

    IF payload ? 'is_active' THEN
      v_is_active := (payload ->> 'is_active')::boolean;
      IF v_target_id = v_caller.id AND v_is_active = false THEN
        RETURN jsonb_build_object('error', 'Super Admin cannot deactivate their own active account.');
      END IF;

      UPDATE auth.users
      SET banned_until = CASE WHEN v_is_active THEN NULL ELSE now() + interval '100 years' END,
          updated_at = now()
      WHERE id = v_target_id;
    END IF;

    IF payload ? 'role' THEN
      v_role := (payload ->> 'role')::public.app_role;
    END IF;

    UPDATE public.profiles
    SET role = COALESCE(v_role, role),
        is_active = COALESCE(v_is_active, is_active),
        updated_at = now()
    WHERE id = v_target_id;

    v_emp_status := NULLIF(payload ->> 'employment_status', '');
    IF v_emp_status IS NULL AND v_is_active IS NOT NULL THEN
      v_emp_status := CASE WHEN v_is_active THEN 'active' ELSE 'inactive' END;
    END IF;

    UPDATE public.employees
    SET role = COALESCE(v_role, role),
        employment_status = COALESCE(v_emp_status::public.employment_status, employment_status),
        updated_at = now()
    WHERE profile_id = v_target_id;

    INSERT INTO public.activity_logs (
      actor_id,
      actor_name,
      actor_role,
      action,
      entity_type,
      entity_id,
      details
    )
    VALUES (
      v_caller.id,
      v_caller.full_name,
      v_caller.role,
      'EMPLOYEE_ACCESS_UPDATED',
      'profile',
      v_target_id,
      jsonb_build_object('role', payload -> 'role', 'is_active', payload -> 'is_active')
    );

    RETURN jsonb_build_object('success', true);

  ELSIF v_action = 'reset_password' THEN
    IF v_caller.role <> 'super_admin' THEN
      RETURN jsonb_build_object('error', 'Only Super Admin can reset employee passwords.');
    END IF;

    v_target_id := (payload ->> 'profile_id')::uuid;
    v_new_password := COALESCE(payload ->> 'new_password', '');

    IF v_target_id IS NULL THEN
      RETURN jsonb_build_object('error', 'Target employee profile_id is required.');
    END IF;

    IF length(v_new_password) < 8 THEN
      RETURN jsonb_build_object('error', 'New password must be at least 8 characters.');
    END IF;

    UPDATE auth.users
    SET encrypted_password = extensions.crypt(v_new_password, extensions.gen_salt('bf')),
        updated_at = now()
    WHERE id = v_target_id;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('error', 'Auth account not found for this employee.');
    END IF;

    INSERT INTO public.activity_logs (
      actor_id,
      actor_name,
      actor_role,
      action,
      entity_type,
      entity_id,
      details
    )
    VALUES (
      v_caller.id,
      v_caller.full_name,
      v_caller.role,
      'EMPLOYEE_PASSWORD_RESET',
      'profile',
      v_target_id,
      '{}'::jsonb
    );

    RETURN jsonb_build_object('success', true);

  ELSE
    RETURN jsonb_build_object('error', 'Unsupported admin action.');
  END IF;
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('error', 'An employee with this email or phone number already exists.');
  WHEN OTHERS THEN
    RETURN jsonb_build_object('error', SQLERRM);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_manage_employee(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_manage_employee(jsonb) TO authenticated;
