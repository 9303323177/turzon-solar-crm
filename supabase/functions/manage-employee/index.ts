// ============================================================================
// TURZON SOLAR CRM — Secure Admin Employee Management Edge Function
// Runs on Supabase Deno Edge Runtime (Free Tier: 500k invocations/month)
// Keeps SUPABASE_SERVICE_ROLE_KEY strictly server-side.
// ============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type AppRole = "super_admin" | "admin" | "hr_manager" | "calling_executive" | "sales_executive";

interface CreateEmployeePayload {
  action: "create_employee";
  email: string;
  password: string;
  full_name: string;
  phone: string;
  department: string;
  designation: string;
  joining_date: string;
  salary: number;
  role: AppRole;
}

interface UpdateRoleStatusPayload {
  action: "update_access";
  profile_id: string;
  employee_id?: string;
  role?: AppRole;
  is_active?: boolean;
  employment_status?: "active" | "on_leave" | "inactive" | "terminated";
}

interface ResetPasswordPayload {
  action: "reset_password";
  profile_id: string;
  new_password: string;
}

type RequestPayload = CreateEmployeePayload | UpdateRoleStatusPayload | ResetPasswordPayload;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      return jsonResponse({ error: "Server configuration missing Supabase environment secrets." }, 500);
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Missing authorization header." }, 401);
    }

    // Verify caller identity using their JWT
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !userData.user) {
      return jsonResponse({ error: "Unauthorized session." }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Fetch caller profile & verify active status + authorization
    const { data: callerProfile, error: callerProfErr } = await adminClient
      .from("profiles")
      .select("id, full_name, role, is_active")
      .eq("id", userData.user.id)
      .single();

    if (callerProfErr || !callerProfile || !callerProfile.is_active) {
      return jsonResponse({ error: "Caller account is inactive or unauthorized." }, 403);
    }

    const payload: RequestPayload = await req.json();

    if (payload.action === "create_employee") {
      if (!["super_admin", "admin", "hr_manager"].includes(callerProfile.role)) {
        return jsonResponse({ error: "Only Super Admin, Admin, or HR Manager can create employees." }, 403);
      }
      if (callerProfile.role !== "super_admin" && payload.role === "super_admin") {
        return jsonResponse({ error: "Only Super Admin can assign the Super Admin role." }, 403);
      }
      if (!payload.email || !payload.password || payload.password.length < 8) {
        return jsonResponse({ error: "Valid email and password (min 8 chars) are required." }, 400);
      }

      const { data: createdAuth, error: createAuthErr } = await adminClient.auth.admin.createUser({
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
        email_confirm: true,
        user_metadata: { full_name: payload.full_name, role: payload.role },
      });

      if (createAuthErr || !createdAuth.user) {
        return jsonResponse({ error: createAuthErr?.message || "Failed to create Auth account." }, 400);
      }

      const newUserId = createdAuth.user.id;

      const { error: profInsertErr } = await adminClient.from("profiles").insert({
        id: newUserId,
        email: payload.email.trim().toLowerCase(),
        full_name: payload.full_name.trim(),
        phone: payload.phone.trim(),
        role: payload.role,
        is_active: true,
      });

      if (profInsertErr) {
        await adminClient.auth.admin.deleteUser(newUserId);
        return jsonResponse({ error: profInsertErr.message }, 400);
      }

      const { data: empRow, error: empInsertErr } = await adminClient
        .from("employees")
        .insert({
          profile_id: newUserId,
          full_name: payload.full_name.trim(),
          phone: payload.phone.trim(),
          email: payload.email.trim().toLowerCase(),
          department: payload.department.trim(),
          designation: payload.designation.trim(),
          joining_date: payload.joining_date,
          salary: Number(payload.salary) || 0,
          role: payload.role,
          employment_status: "active",
          created_by: callerProfile.id,
        })
        .select()
        .single();

      if (empInsertErr) {
        await adminClient.from("profiles").delete().eq("id", newUserId);
        await adminClient.auth.admin.deleteUser(newUserId);
        return jsonResponse({ error: empInsertErr.message }, 400);
      }

      await adminClient.from("activity_logs").insert({
        actor_id: callerProfile.id,
        actor_name: callerProfile.full_name,
        actor_role: callerProfile.role,
        action: "EMPLOYEE_CREATED",
        entity_type: "employee",
        entity_id: empRow.id,
        details: { email: empRow.email, role: empRow.role, employee_code: empRow.employee_code },
      });

      return jsonResponse({ employee: empRow }, 201);
    }

    if (payload.action === "update_access") {
      if (callerProfile.role !== "super_admin") {
        return jsonResponse({ error: "Only Super Admin can modify roles or deactivate accounts." }, 403);
      }
      if (payload.profile_id === callerProfile.id && payload.is_active === false) {
        return jsonResponse({ error: "Super Admin cannot deactivate their own active account." }, 400);
      }

      if (typeof payload.is_active === "boolean") {
        const { error: banErr } = await adminClient.auth.admin.updateUserById(payload.profile_id, {
          ban_duration: payload.is_active ? "none" : "876000h",
        });
        if (banErr) {
          return jsonResponse({ error: banErr.message }, 400);
        }
      }

      const profileUpdates: Record<string, unknown> = {};
      if (payload.role) profileUpdates.role = payload.role;
      if (typeof payload.is_active === "boolean") profileUpdates.is_active = payload.is_active;

      if (Object.keys(profileUpdates).length > 0) {
        const { error: profErr } = await adminClient
          .from("profiles")
          .update(profileUpdates)
          .eq("id", payload.profile_id);
        if (profErr) return jsonResponse({ error: profErr.message }, 400);
      }

      const empUpdates: Record<string, unknown> = {};
      if (payload.role) empUpdates.role = payload.role;
      if (payload.employment_status) empUpdates.employment_status = payload.employment_status;
      else if (typeof payload.is_active === "boolean") {
        empUpdates.employment_status = payload.is_active ? "active" : "inactive";
      }

      if (Object.keys(empUpdates).length > 0) {
        await adminClient.from("employees").update(empUpdates).eq("profile_id", payload.profile_id);
      }

      await adminClient.from("activity_logs").insert({
        actor_id: callerProfile.id,
        actor_name: callerProfile.full_name,
        actor_role: callerProfile.role,
        action: "EMPLOYEE_ACCESS_UPDATED",
        entity_type: "profile",
        entity_id: payload.profile_id,
        details: { role: payload.role, is_active: payload.is_active },
      });

      return jsonResponse({ success: true });
    }

    if (payload.action === "reset_password") {
      if (callerProfile.role !== "super_admin") {
        return jsonResponse({ error: "Only Super Admin can reset employee passwords." }, 403);
      }
      if (!payload.new_password || payload.new_password.length < 8) {
        return jsonResponse({ error: "New password must be at least 8 characters." }, 400);
      }

      const { error: resetErr } = await adminClient.auth.admin.updateUserById(payload.profile_id, {
        password: payload.new_password,
      });
      if (resetErr) {
        return jsonResponse({ error: resetErr.message }, 400);
      }

      await adminClient.from("activity_logs").insert({
        actor_id: callerProfile.id,
        actor_name: callerProfile.full_name,
        actor_role: callerProfile.role,
        action: "EMPLOYEE_PASSWORD_RESET",
        entity_type: "profile",
        entity_id: payload.profile_id,
        details: {},
      });

      return jsonResponse({ success: true });
    }

    return jsonResponse({ error: "Unsupported action." }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return jsonResponse({ error: message }, 500);
  }
});
