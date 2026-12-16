import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { hasModulePermission, ROLE_META } from "@/lib/permissions";
import type {
  AppRole,
  CompanySettings,
  ModuleKey,
  PermissionAction,
  Profile,
  RolePermission,
} from "@/types/database";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  permissions: RolePermission[];
  companySettings: CompanySettings | null;
  loading: boolean;
  authError: string | null;
  isConfigured: boolean;
  signIn: (
    email: string,
    password: string,
    expectedRole?: AppRole | "all"
  ) => Promise<{ error: string | null }>;
  requestEmailOtp: (
    email: string,
    purpose: "login" | "reset_password"
  ) => Promise<{ error: string | null; message?: string }>;
  signInWithEmailOtp: (
    email: string,
    otp: string,
    expectedRole?: AppRole | "all"
  ) => Promise<{ error: string | null }>;
  resetPasswordWithEmailOtp: (
    email: string,
    otp: string,
    newPassword: string
  ) => Promise<{ error: string | null; message?: string }>;
  signOut: () => Promise<void>;
  refreshAuthData: () => Promise<void>;
  can: (moduleKey: ModuleKey, action?: PermissionAction) => boolean;
}

async function extractEdgeFunctionError(
  data: unknown,
  fnError: { message: string; context?: Response } | null
): Promise<string | null> {
  if (data && typeof data === "object" && "error" in data && data.error) {
    return String(data.error);
  }
  if (!fnError) return null;
  try {
    if (fnError.context) {
      const json = (await fnError.context.json()) as { error?: string };
      if (json?.error) return json.error;
    }
  } catch {
    // Fallback to generic error message
  }
  return fnError.message;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [permissions, setPermissions] = useState<RolePermission[]>([]);
  const [companySettings, setCompanySettings] = useState<CompanySettings | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const otpProviderRef = useRef<"edge" | "supabase_native">("edge");
  const manualAuthFlowRef = useRef(false);

  const loadAuthorizedContext = useCallback(
    async (userId: string, expectedRole: AppRole | "all" = "all"): Promise<string | null> => {
      if (!supabase) return "Supabase is not configured.";

      const { data: prof, error: profErr } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (profErr) {
        const msg = `Database authorization error: ${profErr.message}`;
        setAuthError(msg);
        setProfile(null);
        return msg;
      }

      if (!prof) {
        const msg =
          "Your authentication account has no CRM employee profile. Contact Super Admin (Boss 1) to provision your profile.";
        setAuthError(msg);
        await supabase.auth.signOut();
        setSession(null);
        setProfile(null);
        return msg;
      }

      if (!prof.is_active) {
        const msg = "Your employee account has been deactivated by administration.";
        setAuthError(msg);
        await supabase.auth.signOut();
        setSession(null);
        setProfile(null);
        return msg;
      }

      if (expectedRole !== "all" && prof.role !== expectedRole) {
        const msg = `Access denied: This account is registered as ${ROLE_META[prof.role as AppRole].label}, not ${ROLE_META[expectedRole].label}.`;
        setAuthError(msg);
        await supabase.auth.signOut();
        setSession(null);
        setProfile(null);
        return msg;
      }

      setAuthError(null);
      setProfile(prof as Profile);

      const [{ data: perms }, { data: settings }] = await Promise.all([
        supabase.from("role_permissions").select("*").eq("role", prof.role),
        supabase.from("company_settings").select("*").limit(1).maybeSingle(),
      ]);

      setPermissions((perms as RolePermission[]) ?? []);
      setCompanySettings((settings as CompanySettings) ?? null);
      return null;
    },
    []
  );

  const refreshAuthData = useCallback(async () => {
    if (!supabase || !session?.user?.id) return;
    await loadAuthorizedContext(session.user.id);
  }, [session?.user?.id, loadAuthorizedContext]);

  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client) {
      setLoading(false);
      return;
    }

    let mounted = true;

    const init = async () => {
      try {
        const {
          data: { session: currentSession },
        } = await client.auth.getSession();

        if (!mounted) return;
        setSession(currentSession);

        if (currentSession?.user?.id) {
          await loadAuthorizedContext(currentSession.user.id);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    init();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (manualAuthFlowRef.current) return;
      setSession(nextSession);
      if (nextSession?.user?.id) {
        void loadAuthorizedContext(nextSession.user.id);
      } else {
        setProfile(null);
        setPermissions([]);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadAuthorizedContext]);

  const signIn = async (
    email: string,
    password: string,
    expectedRole: AppRole | "all" = "all"
  ): Promise<{ error: string | null }> => {
    if (!supabase) {
      return { error: "Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY." };
    }

    setAuthError(null);
    manualAuthFlowRef.current = true;
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) {
        return { error: error.message };
      }

      if (data.user?.id) {
        const ctxErr = await loadAuthorizedContext(data.user.id, expectedRole);
        if (ctxErr) return { error: ctxErr };
        setSession(data.session);
        // Record login timestamp & audit log (non-blocking if RPC not yet applied)
        await supabase.rpc("record_login_event").then(undefined, () => undefined);
      }

      return { error: null };
    } finally {
      manualAuthFlowRef.current = false;
    }
  };

  const requestEmailOtp = async (
    email: string,
    purpose: "login" | "reset_password"
  ): Promise<{ error: string | null; message?: string }> => {
    if (!supabase) {
      return { error: "Supabase is not configured." };
    }

    const cleanEmail = email.trim().toLowerCase();

    // 1. Prefer custom Nodemailer SMTP Edge Function when deployed & configured
    const { data, error } = await supabase.functions.invoke("email-otp", {
      body: { action: "request_otp", email: cleanEmail, purpose },
    });

    const edgeErrMsg = await extractEdgeFunctionError(
      data,
      error as { message: string; context?: Response } | null
    );

    if (!edgeErrMsg) {
      otpProviderRef.current = "edge";
      const msg =
        data && typeof data === "object" && "message" in data ? String(data.message) : undefined;
      return { error: null, message: msg };
    }

    // 2. Fallback to Supabase built-in Auth Email OTP if Edge Function is not deployed or SMTP not set
    const shouldFallback =
      edgeErrMsg.includes("Failed to send a request to the Edge Function") ||
      edgeErrMsg.includes("SMTP is not configured") ||
      edgeErrMsg.includes("404");

    if (!shouldFallback) {
      return { error: edgeErrMsg };
    }

    otpProviderRef.current = "supabase_native";

    if (purpose === "login") {
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: false },
      });
      if (otpErr) {
        if (otpErr.message.toLowerCase().includes("signups not allowed")) {
          return {
            error:
              "No employee account exists for this work email yet. Add the user in Supabase Auth first.",
          };
        }
        return { error: otpErr.message };
      }
      return {
        error: null,
        message: `Verification email sent to ${cleanEmail} via Supabase Auth. Enter the 6-digit OTP code.`,
      };
    }

    const { error: resetErr } = await supabase.auth.resetPasswordForEmail(cleanEmail);
    if (resetErr) {
      return { error: resetErr.message };
    }
    return {
      error: null,
      message: `Password reset email sent to ${cleanEmail} via Supabase Auth. Enter the 6-digit OTP code.`,
    };
  };

  const signInWithEmailOtp = async (
    email: string,
    otp: string,
    expectedRole: AppRole | "all" = "all"
  ): Promise<{ error: string | null }> => {
    if (!supabase) {
      return { error: "Supabase is not configured." };
    }

    setAuthError(null);
    manualAuthFlowRef.current = true;
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();

    try {
      if (otpProviderRef.current === "supabase_native") {
        const { data: verifyData, error: verifyErr } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: cleanOtp,
          type: "email",
        });
        if (verifyErr) {
          return { error: verifyErr.message };
        }

        if (verifyData.user?.id) {
          const ctxErr = await loadAuthorizedContext(verifyData.user.id, expectedRole);
          if (ctxErr) return { error: ctxErr };
          setSession(verifyData.session);
          await supabase.rpc("record_login_event").then(undefined, () => undefined);
        }
        return { error: null };
      }

      const { data, error } = await supabase.functions.invoke("email-otp", {
        body: { action: "verify_login_otp", email: cleanEmail, otp: cleanOtp },
      });

      const errMsg = await extractEdgeFunctionError(
        data,
        error as { message: string; context?: Response } | null
      );
      if (errMsg) {
        return { error: errMsg };
      }

      const tokenHash =
        data && typeof data === "object" && "token_hash" in data ? String(data.token_hash) : "";
      if (!tokenHash) {
        return { error: "Failed to verify OTP session token." };
      }

      const { data: verifyData, error: verifyErr } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: "magiclink",
      });

      if (verifyErr) {
        return { error: verifyErr.message };
      }

      if (verifyData.user?.id) {
        const ctxErr = await loadAuthorizedContext(verifyData.user.id, expectedRole);
        if (ctxErr) return { error: ctxErr };
        setSession(verifyData.session);
        await supabase.rpc("record_login_event").then(undefined, () => undefined);
      }

      return { error: null };
    } finally {
      manualAuthFlowRef.current = false;
    }
  };

  const resetPasswordWithEmailOtp = async (
    email: string,
    otp: string,
    newPassword: string
  ): Promise<{ error: string | null; message?: string }> => {
    if (!supabase) {
      return { error: "Supabase is not configured." };
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();

    if (otpProviderRef.current === "supabase_native") {
      const { error: verifyErr } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: cleanOtp,
        type: "recovery",
      });
      if (verifyErr) return { error: verifyErr.message };

      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateErr) return { error: updateErr.message };

      await supabase.auth.signOut();
      return {
        error: null,
        message: "Password updated successfully. Please sign in with your new password.",
      };
    }

    const { data, error } = await supabase.functions.invoke("email-otp", {
      body: {
        action: "verify_reset_otp",
        email: cleanEmail,
        otp: cleanOtp,
        new_password: newPassword,
      },
    });

    const errMsg = await extractEdgeFunctionError(
      data,
      error as { message: string; context?: Response } | null
    );
    if (errMsg) return { error: errMsg };

    const msg =
      data && typeof data === "object" && "message" in data ? String(data.message) : undefined;
    return { error: null, message: msg };
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setPermissions([]);
  };

  const can = useCallback(
    (moduleKey: ModuleKey, action: PermissionAction = "view") =>
      hasModulePermission(permissions, profile?.role, moduleKey, action),
    [permissions, profile?.role]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        permissions,
        companySettings,
        loading,
        authError,
        isConfigured: isSupabaseConfigured,
        signIn,
        requestEmailOtp,
        signInWithEmailOtp,
        resetPasswordWithEmailOtp,
        signOut,
        refreshAuthData,
        can,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
