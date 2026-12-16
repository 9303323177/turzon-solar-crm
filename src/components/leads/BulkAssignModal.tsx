import React, { useState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import type { Profile } from "@/types/database";

interface BulkAssignModalProps {
  open: boolean;
  count: number;
  staff: Profile[];
  onClose: () => void;
  onConfirm: (callingId: string | null, salesId: string | null, note: string) => Promise<void>;
}

export function BulkAssignModal({
  open,
  count,
  staff,
  onClose,
  onConfirm,
}: BulkAssignModalProps) {
  const [callingId, setCallingId] = useState("");
  const [salesId, setSalesId] = useState("");
  const [note, setNote] = useState("Bulk lead assignment");
  const [saving, setSaving] = useState(false);

  const callingStaff = staff.filter((p) =>
    ["calling_executive", "admin", "super_admin"].includes(p.role)
  );
  const salesStaff = staff.filter((p) =>
    ["sales_executive", "admin", "super_admin"].includes(p.role)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!callingId && !salesId) return;
    setSaving(true);
    await onConfirm(callingId || null, salesId || null, note.trim());
    setSaving(false);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Bulk Assign ${count} Lead${count === 1 ? "" : "s"}`}
      subtitle="Assign Calling Executive and/or Sales Executive with full audit history."
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Calling Executive (leave empty to keep existing)
          </label>
          <select
            value={callingId}
            onChange={(e) => setCallingId(e.target.value)}
            className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
          >
            <option value="">No change</option>
            {callingStaff.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Sales Executive (leave empty to keep existing)
          </label>
          <select
            value={salesId}
            onChange={(e) => setSalesId(e.target.value)}
            className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
          >
            <option value="">No change</option>
            {salesStaff.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Assignment Note
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="crm-input w-full rounded-xl px-3.5 py-2 text-sm"
          />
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
            disabled={saving || (!callingId && !salesId)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            <span>Assign Selected</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
