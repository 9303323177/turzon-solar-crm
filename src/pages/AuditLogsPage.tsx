import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, History, Loader2, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { formatDateTime } from "@/lib/validators";
import type { ActivityLog } from "@/types/database";

const PAGE_SIZE = 25;

export function AuditLogsPage() {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");

  const loadLogs = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);

    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    let query = supabase
      .from("activity_logs")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, to);

    if (search.trim()) {
      const term = `%${search.trim()}%`;
      query = query.or(`action.ilike.${term},actor_name.ilike.${term},entity_type.ilike.${term}`);
    }

    const { data, count } = await query;
    setLogs((data as ActivityLog[]) ?? []);
    setTotalCount(count ?? 0);
    setLoading(false);
  }, [page, search]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
          Security &amp; Activity Audit Logs
        </h2>
        <p className="text-xs sm:text-sm text-[var(--text-muted)]">
          Immutable trail of logins, employee creation, access changes, and configuration updates.
        </p>
      </div>

      <div className="crm-surface rounded-2xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(0);
              setSearch(e.target.value);
            }}
            placeholder="Filter by action, actor, or entity..."
            className="crm-input w-full rounded-xl pl-10 pr-4 py-2 text-sm"
          />
        </div>
      </div>

      <div className="crm-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="py-3.5 px-4">Timestamp</th>
                <th className="py-3.5 px-4">Actor</th>
                <th className="py-3.5 px-4">Action</th>
                <th className="py-3.5 px-4">Entity</th>
                <th className="py-3.5 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-[var(--text-muted)]">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    Loading audit logs...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-[var(--text-muted)]">
                    <History className="w-5 h-5 inline mr-2 opacity-60" />
                    No audit records found.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--bg-surface-subtle)]">
                    <td className="py-3 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                      {formatDateTime(log.created_at)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        {log.actor_name ?? "System"}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {log.actor_role ?? "—"}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#0B1F3A]/10 dark:bg-sky-400/15 text-[#0B1F3A] dark:text-sky-300 font-semibold">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-[var(--text-secondary)]">
                      {log.entity_type}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[var(--text-muted)] max-w-xs truncate">
                      {JSON.stringify(log.details)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>
            Showing page {page + 1} of {totalPages} ({totalCount} events)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
