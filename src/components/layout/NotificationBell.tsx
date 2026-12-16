import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, BellRing, CheckCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { formatDateTime } from "@/lib/validators";
import type { CrmNotification } from "@/types/database";

const ALERTED_KEY = "turzon-alerted-notifs";

function readAlertedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(ALERTED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return new Set(parsed.slice(-100).map(String));
  } catch {
    // Ignore storage restriction
  }
  return new Set();
}

function saveAlertedIds(ids: Set<string>) {
  try {
    localStorage.setItem(ALERTED_KEY, JSON.stringify([...ids].slice(-100)));
  } catch {
    // Ignore storage restriction
  }
}

async function dispatchBrowserAlert(n: CrmNotification) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(n.title, {
          body: n.message,
          icon: "/images/company-icon.png",
          badge: "/images/company-icon.png",
          tag: n.id,
          data: { url: n.link_path || "/" },
        });
        return;
      }
    }
    const notif = new Notification(n.title, {
      body: n.message,
      icon: "/images/company-icon.png",
      tag: n.id,
    });
    notif.onclick = () => {
      window.focus();
      window.location.href = n.link_path || "/";
    };
  } catch {
    // Non-fatal on restricted webviews
  }
}

export function NotificationBell() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CrmNotification[]>([]);
  const [permState, setPermState] = useState<NotificationPermission | "unsupported">(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });

  const loadNotifications = useCallback(async () => {
    if (!supabase || !profile) return;

    // Sync overdue & upcoming follow-up alerts for this employee
    await supabase.rpc("sync_my_followup_notifications").then(undefined, () => undefined);

    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("recipient_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(20);

    const nextItems = (data as CrmNotification[]) ?? [];
    setItems(nextItems);

    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      const alerted = readAlertedIds();
      let changed = false;
      for (const item of nextItems) {
        if (!item.is_read && !alerted.has(item.id)) {
          alerted.add(item.id);
          changed = true;
          void dispatchBrowserAlert(item);
        }
      }
      if (changed) saveAlertedIds(alerted);
    }
  }, [profile]);

  useEffect(() => {
    void loadNotifications();
    const timer = window.setInterval(() => {
      void loadNotifications();
    }, 60_000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadNotifications]);

  const unreadCount = items.filter((n) => !n.is_read).length;

  const enableBrowserAlerts = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const res = await Notification.requestPermission();
      setPermState(res);
      if (res === "granted") {
        const unread = items.find((x) => !x.is_read);
        if (unread) {
          const alerted = readAlertedIds();
          alerted.add(unread.id);
          saveAlertedIds(alerted);
          void dispatchBrowserAlert(unread);
        } else {
          void dispatchBrowserAlert({
            id: "turzon-alerts-enabled",
            recipient_id: profile?.id ?? "",
            category: "system",
            title: "TRUZON SOLAR Alerts Enabled",
            message: "You will receive browser & phone alerts for overdue follow-ups and assigned leads.",
            link_path: "/followups",
            is_read: false,
            created_by: null,
            created_at: new Date().toISOString(),
          });
        }
      }
    } catch {
      // Ignore permission dialog cancellation
    }
  };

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
          <div
            className="fixed inset-0 z-30 bg-slate-950/25 sm:bg-transparent"
            onClick={() => setOpen(false)}
          />
          <div className="fixed left-3 right-3 top-[70px] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 crm-surface rounded-2xl shadow-2xl z-40 overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <span className="font-display text-sm font-bold">Notifications</span>
              <div className="flex items-center gap-2">
                {permState === "default" && (
                  <button
                    type="button"
                    onClick={() => void enableBrowserAlerts()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-semibold hover:bg-amber-500/25"
                  >
                    <BellRing className="w-3 h-3" />
                    Enable Phone Alerts
                  </button>
                )}
                {permState === "granted" && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                    <BellRing className="w-3 h-3" />
                    Alerts On
                  </span>
                )}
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
            </div>

            {permState === "denied" && (
              <div className="px-4 py-2 bg-amber-500/10 border-b border-[var(--border-subtle)] text-[11px] text-amber-800 dark:text-amber-200">
                Browser notifications are blocked on this device. Allow notifications in browser site settings for phone popup alerts.
              </div>
            )}

            <div className="max-h-[65vh] sm:max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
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
