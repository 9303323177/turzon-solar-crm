import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Lock, Save, ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { ALL_ROLES, MODULE_CATALOG, ROLE_META } from "@/lib/permissions";
import type { AppRole, ModuleKey, RolePermission } from "@/types/database";

type PermFlag = "can_view" | "can_create" | "can_edit" | "can_delete" | "can_export";

export function PermissionsPage() {
  const { profile, refreshAuthData } = useAuth();
  const isSuperAdmin = profile?.role === "super_admin";

  const [selectedRole, setSelectedRole] = useState<AppRole>("admin");
  const [rows, setRows] = useState<RolePermission[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadRolePermissions = useCallback(async (role: AppRole) => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    const { data, error: fetchErr } = await supabase
      .from("role_permissions")
      .select("*")
      .eq("role", role);

    if (fetchErr) {
      setError(fetchErr.message);
    } else {
      setRows((data as RolePermission[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadRolePermissions(selectedRole);
  }, [selectedRole, loadRolePermissions]);

  const toggleFlag = (moduleKey: ModuleKey, flag: PermFlag) => {
    if (!isSuperAdmin || selectedRole === "super_admin") return;

    setRows((prev) => {
      const existing = prev.find((r) => r.module_key === moduleKey);
      if (!existing) {
        return [
          ...prev,
          {
            role: selectedRole,
            module_key: moduleKey,
            can_view: flag === "can_view",
            can_create: flag === "can_create",
            can_edit: flag === "can_edit",
            can_delete: flag === "can_delete",
            can_export: flag === "can_export",
            updated_by: profile?.id ?? null,
            updated_at: new Date().toISOString(),
          },
        ];
      }
      return prev.map((r) =>
        r.module_key === moduleKey ? { ...r, [flag]: !r[flag] } : r
      );
    });
  };

  const handleSave = async () => {
    if (!supabase || !profile || !isSuperAdmin || selectedRole === "super_admin") return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);

    const payload = MODULE_CATALOG.map((mod) => {
      const match = rows.find((r) => r.module_key === mod.key);
      return {
        role: selectedRole,
        module_key: mod.key,
        can_view: match?.can_view ?? false,
        can_create: match?.can_create ?? false,
        can_edit: match?.can_edit ?? false,
        can_delete: match?.can_delete ?? false,
        can_export: match?.can_export ?? false,
        updated_by: profile.id,
      };
    });

    const { error: upsertErr } = await supabase
      .from("role_permissions")
      .upsert(payload, { onConflict: "role,module_key" });

    if (upsertErr) {
      setError(upsertErr.message);
      setSaving(false);
      return;
    }

    await supabase.from("activity_logs").insert({
      actor_id: profile.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: "ROLE_PERMISSIONS_UPDATED",
      entity_type: "role_permissions",
      entity_id: selectedRole,
      details: { role: selectedRole },
    });

    await refreshAuthData();
    setSaving(false);
    setSuccessMsg(`Permissions saved for ${ROLE_META[selectedRole].label}.`);
  };

  const isLockedRole = selectedRole === "super_admin";

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Role Permissions Matrix
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Configure module access per employee role. Enforced in Supabase PostgreSQL.
          </p>
        </div>

        {isSuperAdmin && !isLockedRole && (
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void handleSave()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Save Matrix</span>
          </button>
        )}
      </div>

      {/* Role Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {ALL_ROLES.map((role) => (
          <button
            key={role}
            type="button"
            onClick={() => {
              setSuccessMsg(null);
              setSelectedRole(role);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
              selectedRole === role
                ? "bg-[#0B1F3A] text-white border-[#0B1F3A] dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40"
                : "crm-surface text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {ROLE_META[role].label}
          </button>
        ))}
      </div>

      {isLockedRole && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            Super Admin (Boss 1) always retains full system permissions to prevent administrative
            lockout.
          </span>
        </div>
      )}

      {!isSuperAdmin && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-4 py-3 text-xs sm:text-sm text-[var(--text-secondary)]">
          <ShieldCheck className="w-4 h-4 shrink-0 text-[var(--accent-primary)]" />
          <span>Read-only preview. Only Super Admin (Boss 1) can modify role permissions.</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="crm-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3.5 px-4">Module</th>
                <th className="py-3.5 px-3 text-center">View</th>
                <th className="py-3.5 px-3 text-center">Create</th>
                <th className="py-3.5 px-3 text-center">Edit</th>
                <th className="py-3.5 px-3 text-center">Delete</th>
                <th className="py-3.5 px-3 text-center">Export</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[var(--text-muted)]">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    Loading permission matrix...
                  </td>
                </tr>
              ) : (
                MODULE_CATALOG.map((mod) => {
                  const row = rows.find((r) => r.module_key === mod.key);
                  const flags: PermFlag[] = [
                    "can_view",
                    "can_create",
                    "can_edit",
                    "can_delete",
                    "can_export",
                  ];
                  return (
                    <tr key={mod.key} className="hover:bg-[var(--bg-surface-subtle)]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[var(--text-primary)]">{mod.label}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {mod.category} · Phase {mod.phase}
                        </div>
                      </td>
                      {flags.map((flag) => (
                        <td key={flag} className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            disabled={!isSuperAdmin || isLockedRole}
                            checked={isLockedRole ? true : Boolean(row?.[flag])}
                            onChange={() => toggleFlag(mod.key, flag)}
                            aria-label={`${mod.label} ${flag}`}
                            className="w-4 h-4 rounded cursor-pointer disabled:cursor-not-allowed"
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
