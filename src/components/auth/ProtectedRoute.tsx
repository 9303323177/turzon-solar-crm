import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { ShieldAlert, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import type { ModuleKey, PermissionAction } from "@/types/database";

interface ProtectedRouteProps {
  moduleKey?: ModuleKey;
  action?: PermissionAction;
  children: React.ReactNode;
}

export function ProtectedRoute({
  moduleKey,
  action = "view",
  children,
}: ProtectedRouteProps) {
  const { loading, session, profile, can, isConfigured } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
        <Loader2 className="w-8 h-8 animate-spin text-[var(--accent-primary)]" />
        <p className="text-sm font-medium">Verifying TURZON SOLAR session...</p>
      </div>
    );
  }

  if (!isConfigured || !session || !profile) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (moduleKey && !can(moduleKey, action)) {
    return (
      <div className="crm-surface rounded-2xl p-8 max-w-lg mx-auto mt-10 text-center">
        <div className="w-12 h-12 mx-auto rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-[var(--text-primary)]">Access Restricted</h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Your role does not have permission to access this module. Contact{" "}
          <strong>Super Admin (Boss 1)</strong> if you require access.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
