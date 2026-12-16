import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Search, X } from "lucide-react";
import { CRM_NAVIGATION } from "@/config/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";

interface SearchHit {
  id: string;
  label: string;
  sublabel: string;
  path: string;
  type: "Module" | "Lead" | "Customer";
}

export function GlobalSearch() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [dbHits, setDbHits] = useState<SearchHit[]>([]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open || !supabase || query.trim().length < 2) {
      setDbHits([]);
      return;
    }

    const q = query.trim();
    const timer = setTimeout(async () => {
      if (!supabase) return;
      const results: SearchHit[] = [];

      if (can("leads", "view")) {
        const { data: leadRows } = await supabase
          .from("leads")
          .select("id, lead_code, customer_name, mobile_number")
          .or(`customer_name.ilike.%${q}%,lead_code.ilike.%${q}%,mobile_number.ilike.%${q}%`)
          .limit(5);
        leadRows?.forEach((l) => {
          results.push({
            id: `lead-${l.id}`,
            label: l.customer_name,
            sublabel: `${l.lead_code} · ${l.mobile_number}`,
            path: `/leads/${l.id}`,
            type: "Lead",
          });
        });
      }

      if (can("customers", "view")) {
        const { data: custRows } = await supabase
          .from("customers")
          .select("id, customer_code, full_name, phone")
          .or(`full_name.ilike.%${q}%,customer_code.ilike.%${q}%,phone.ilike.%${q}%`)
          .limit(4);
        custRows?.forEach((c) => {
          results.push({
            id: `cust-${c.id}`,
            label: c.full_name,
            sublabel: `${c.customer_code} · ${c.phone}`,
            path: "/customers",
            type: "Customer",
          });
        });
      }

      setDbHits(results);
    }, 250);

    return () => clearTimeout(timer);
  }, [open, query, can]);

  const moduleHits: SearchHit[] = CRM_NAVIGATION.filter(
    (item) =>
      can(item.moduleKey, "view") &&
      (!query.trim() || item.label.toLowerCase().includes(query.trim().toLowerCase()))
  )
    .slice(0, 6)
    .map((m) => ({
      id: `mod-${m.path}`,
      label: m.label,
      sublabel: m.group,
      path: m.path,
      type: "Module",
    }));

  const combined = [...dbHits, ...moduleHits];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
      >
        <Search className="w-3.5 h-3.5" />
        <span>Quick Search...</span>
        <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] font-mono">
          Ctrl K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-slate-950/60 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="crm-surface w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-subtle)]">
              <Search className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search leads, customers, phone numbers, or modules..."
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
              {combined.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                  No matching records or modules found.
                </div>
              ) : (
                combined.map((hit) => (
                  <button
                    key={hit.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setQuery("");
                      navigate(hit.path);
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-[var(--bg-surface-subtle)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {hit.label}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] truncate">{hit.sublabel}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        {hit.type}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
