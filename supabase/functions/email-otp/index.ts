// ============================================================================
// TURZON SOLAR CRM — Email OTP Authentication & Password Reset Edge Function
// Uses Nodemailer over company SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS)
// ============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import nodemailer from "npm:nodemailer@6.9.16";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type OtpPurpose = "login" | "reset_password";

interface RequestOtpPayload {
  action: "request_otp";
  email: string;
  purpose: OtpPurpose;
}

interface VerifyLoginOtpPayload {
  action: "verify_login_otp";
  email: string;
  otp: string;
}

interface VerifyResetOtpPayload {
  action: "verify_reset_otp";
  email: string;
  otp: string;
  new_password: string;
}

type Payload = RequestOtpPayload | VerifyLoginOtpPayload | VerifyResetOtpPayload;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function generateSixDigitOtp(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function isSmtpConfigured(): boolean {
  const host = Deno.env.get("SMTP_HOST")?.trim() ?? "";
  const user = Deno.env.get("SMTP_USER")?.trim() ?? "";
  const pass = Deno.env.get("SMTP_PASS")?.trim() ?? "";
  return (
    Boolean(host) &&
    Boolean(user) &&
    Boolean(pass) &&
    !host.includes("smtp.example.com") &&
    !pass.includes("your-smtp-app-password")
  );
}

async function sendOtpEmail(toEmail: string, fullName: string, otp: string, purpose: OtpPurpose) {
  const host = Deno.env.get("SMTP_HOST")!.trim();
  const port = Number(Deno.env.get("SMTP_PORT") || "587");
  const user = Deno.env.get("SMTP_USER")!.trim();
  const pass = Deno.env.get("SMTP_PASS")!.trim();
  const from = Deno.env.get("SMTP_FROM")?.trim() || `"TURZON SOLAR CRM" <${user}>`;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  const subject =
    purpose === "login"
      ? `${otp} is your TURZON SOLAR CRM Sign-In OTP`
      : `${otp} is your TURZON SOLAR CRM Password Reset OTP`;

  const actionLabel =
    purpose === "login" ? "sign in to your TURZON SOLAR CRM account" : "reset your CRM password";

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;color:#0f172a;">
      <div style="background:#0B1F3A;color:#ffffff;padding:16px 20px;border-radius:10px;">
        <div style="font-size:18px;font-weight:800;letter-spacing:0.5px;">TURZON SOLAR</div>
        <div style="font-size:11px;color:#34d399;text-transform:uppercase;letter-spacing:1px;">Enterprise Solar CRM</div>
      </div>
      <p style="margin-top:20px;font-size:14px;">Hello <strong>${fullName}</strong>,</p>
      <p style="font-size:14px;color:#475569;">Use the 6-digit verification code below to ${actionLabel}:</p>
      <div style="margin:20px 0;padding:16px;text-align:center;background:#f4f6f9;border-radius:10px;border:1px dashed #cbd5e1;">
        <span style="font-family:monospace;font-size:30px;font-weight:800;letter-spacing:8px;color:#0B1F3A;">${otp}</span>
      </div>
      <p style="font-size:12px;color:#64748b;">This OTP expires in <strong>10 minutes</strong>. Do not share this code with anyone.</p>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />
      <p style="font-size:11px;color:#94a3b8;margin:0;">TURZON SOLAR CRM · Designed &amp; Developed by SYQORVA TECHNOLOGIES</p>
    </div>
  `;

  await transporter.sendMail({
    from,
    to: toEmail,
    subject,
    text: `Hello ${fullName},\n\nYour 6-digit OTP to ${actionLabel} is: ${otp}\n\nThis code expires in 10 minutes.\n\nTURZON SOLAR CRM`,
    html,
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Server configuration missing Supabase secrets." }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const payload: Payload = await req.json();
    const email = (payload.email ?? "").trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: "Please enter a valid work email address." }, 400);
    }

    // Look up active employee profile
    const { data: profile } = await adminClient
      .from("profiles")
      .select("id, email, full_name, role, is_active")
      .eq("email", email)
      .maybeSingle();

    if (!profile) {
      return jsonResponse({ error: "No employee account found for this work email." }, 404);
    }

    if (!profile.is_active) {
      return jsonResponse(
        { error: "This employee account is deactivated. Contact Super Admin (Boss 1)." },
        403
      );
    }

    if (payload.action === "request_otp") {
      if (!isSmtpConfigured()) {
        return jsonResponse(
          {
            error:
              "Company SMTP is not configured yet. Please set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in Supabase Edge Function secrets.",
          },
          503
        );
      }

      // Enforce 60-second resend cooldown
      const { data: latestOtp } = await adminClient
        .from("email_otp_codes")
        .select("created_at")
        .eq("email", email)
        .eq("purpose", payload.purpose)
        .is("consumed_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestOtp) {
        const elapsedSec = (Date.now() - new Date(latestOtp.created_at).getTime()) / 1000;
        if (elapsedSec < 55) {
          const waitSec = Math.ceil(55 - elapsedSec);
          return jsonResponse(
            { error: `Please wait ${waitSec}s before requesting another OTP.` },
            429
          );
        }
      }

      const otp = generateSixDigitOtp();
      const otpHash = await sha256Hex(`${email}:${payload.purpose}:${otp}:${serviceRoleKey}`);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

      // Mark any prior unconsumed OTPs for this email/purpose as consumed
      await adminClient
        .from("email_otp_codes")
        .update({ consumed_at: new Date().toISOString() })
        .eq("email", email)
        .eq("purpose", payload.purpose)
        .is("consumed_at", null);

      const { error: insertErr } = await adminClient.from("email_otp_codes").insert({
        email,
        purpose: payload.purpose,
        otp_hash: otpHash,
        expires_at: expiresAt,
      });

      if (insertErr) {
        return jsonResponse({ error: insertErr.message }, 500);
      }

      await sendOtpEmail(email, profile.full_name, otp, payload.purpose);

      return jsonResponse({
        success: true,
        message: `A 6-digit verification OTP has been sent to ${email}.`,
        expires_in_seconds: 600,
      });
    }

    if (payload.action === "verify_login_otp" || payload.action === "verify_reset_otp") {
      const purpose: OtpPurpose =
        payload.action === "verify_login_otp" ? "login" : "reset_password";
      const otp = (payload.otp ?? "").trim();

      if (!/^\d{6}$/.test(otp)) {
        return jsonResponse({ error: "Please enter the 6-digit numeric OTP." }, 400);
      }

      const { data: otpRecord } = await adminClient
        .from("email_otp_codes")
        .select("*")
        .eq("email", email)
        .eq("purpose", purpose)
        .is("consumed_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!otpRecord) {
        return jsonResponse(
          { error: "No active OTP found. Please request a new 6-digit OTP." },
          400
        );
      }

      if (new Date(otpRecord.expires_at).getTime() < Date.now()) {
        await adminClient
          .from("email_otp_codes")
          .update({ consumed_at: new Date().toISOString() })
          .eq("id", otpRecord.id);
        return jsonResponse({ error: "OTP has expired. Please request a new code." }, 400);
      }

      if (otpRecord.attempts >= otpRecord.max_attempts) {
        return jsonResponse(
          { error: "Too many failed attempts. Please request a new 6-digit OTP." },
          429
        );
      }

      const expectedHash = await sha256Hex(`${email}:${purpose}:${otp}:${serviceRoleKey}`);
      if (expectedHash !== otpRecord.otp_hash) {
        await adminClient
          .from("email_otp_codes")
          .update({ attempts: otpRecord.attempts + 1 })
          .eq("id", otpRecord.id);
        return jsonResponse({ error: "Invalid 6-digit OTP code. Please try again." }, 400);
      }

      // Consume OTP
      await adminClient
        .from("email_otp_codes")
        .update({ consumed_at: new Date().toISOString() })
        .eq("id", otpRecord.id);

      if (payload.action === "verify_login_otp") {
        const { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({
          type: "magiclink",
          email,
        });

        if (linkErr || !linkData?.properties?.hashed_token) {
          return jsonResponse(
            { error: linkErr?.message || "Failed to generate authenticated session." },
            500
          );
        }

        return jsonResponse({
          success: true,
          token_hash: linkData.properties.hashed_token,
        });
      }

      // verify_reset_otp
      if (!payload.new_password || payload.new_password.length < 8) {
        return jsonResponse({ error: "New password must be at least 8 characters." }, 400);
      }

      const { error: updateErr } = await adminClient.auth.admin.updateUserById(profile.id, {
        password: payload.new_password,
      });

      if (updateErr) {
        return jsonResponse({ error: updateErr.message }, 400);
      }

      await adminClient.from("activity_logs").insert({
        actor_id: profile.id,
        actor_name: profile.full_name,
        actor_role: profile.role,
        action: "PASSWORD_RESET_VIA_EMAIL_OTP",
        entity_type: "auth",
        entity_id: profile.id,
        details: { email },
      });

      return jsonResponse({
        success: true,
        message: "Password updated successfully. You can now sign in with your new password.",
      });
    }

    return jsonResponse({ error: "Unsupported OTP action." }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    return jsonResponse({ error: message }, 500);
  }
});
