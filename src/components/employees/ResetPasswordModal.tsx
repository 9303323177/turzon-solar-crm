import React, { useState } from "react";
import { AlertCircle, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import type { Employee } from "@/types/database";

interface ResetPasswordModalProps {
  employee: Employee | null;
  onClose: () => void;
  onConfirm: (profileId: string, newPassword: string) => Promise<string | null>;
}

export function ResetPasswordModal({ employee, onClose, onConfirm }: ResetPasswordModalProps) {
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.profile_id) return;
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }

    setError(null);
    setSaving(true);
    const err = await onConfirm(employee.profile_id, newPassword);
    setSaving(false);

    if (err) {
      setError(err);
    } else {
      setNewPassword("");
      onClose();
    }
  };

  return (
    <Modal
      open={Boolean(employee)}
      onClose={onClose}
      title="Reset Employee Password"
      subtitle={employee ? `${employee.full_name} (${employee.email})` : undefined}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
            New Temporary Password (min 8 chars)
          </label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new secure password"
              className="crm-input w-full rounded-xl pl-3.5 pr-10 py-2.5 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm font-medium text-[var(--text-secondary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B1F3A] hover:bg-[#14345E] text-white text-sm font-semibold disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            <span>Reset Access</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
