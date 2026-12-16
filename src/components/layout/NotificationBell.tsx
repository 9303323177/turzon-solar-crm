import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { formatDateTime } from "@/lib/validators";
import type { CrmNotification } from "@/types/database";

export function NotificationBell() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CrmNotification[]>([]);

  const loadNotifications = useCallback(async () => {
    if (!supabase || !profile) return;
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("recipient_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(15);
    setItems((data as CrmNotification[]) ?? []);
  }, [profile]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const unreadCount = items.filter((n) => !n.is_read).length;

  const markReadAndGo = async (n: CrmNotification) => {
    if (!supabase) return;
    if (!n.is_read) {
      await supabase.from("notifications").update({ is_read: true }).eq("id", n.id);
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
    }
    setOpen(false);
    navigate(n.link_path || "/");
  };

  const markAllRead = async () => {
    if (!supabase || !profile || unreadCount === 0) return;
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("recipient_id", profile.id)
      .eq("is_read", false);
    setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          void loadNotifications();
        }}
        className="relative p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-80 sm:w-96 crm-surface rounded-2xl shadow-2xl z-40 overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <span className="font-display text-sm font-bold">Notifications</span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
              {items.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                  No notifications yet.
                </div>
              ) : (
                items.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => void markReadAndGo(n)}
                    className={`w-full text-left px-4 py-3 hover:bg-[var(--bg-surface-subtle)] transition-colors ${
                      !n.is_read ? "bg-emerald-500/5" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {n.title}
                      </span>
                      {!n.is_read && <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                      {n.message}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-1">
                      {formatDateTime(n.created_at)}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
