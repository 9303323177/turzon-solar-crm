import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Download, Loader2, Upload } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { downloadCsvFile, parseCsvText } from "@/lib/csv";
import { normalizeMobileDigits } from "@/lib/leads";
import { supabase } from "@/lib/supabase";
import type { CustomerCategory, LeadPriority, LeadSource } from "@/types/database";

interface ParsedCandidate {
  customer_name: string;
  mobile_number: string;
  whatsapp_number: string;
  email: string;
  state: string;
  city: string;
  full_address: string;
  lead_source: LeadSource;
  customer_category: CustomerCategory;
  solar_capacity_kw: number | null;
  electricity_bill: number | null;
  estimated_budget: number | null;
  property_type: string;
  lead_priority: LeadPriority;
  remarks: string;
  duplicateReason?: string;
}

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  onImported: (count: number) => Promise<void>;
}

const VALID_SOURCES = new Set<LeadSource>([
  "website",
  "facebook",
  "instagram",
  "google",
  "referral",
  "indiamart",
  "walk_in",
  "other",
]);

const VALID_CATEGORIES = new Set<CustomerCategory>(["residential", "commercial", "industrial"]);
const VALID_PRIORITIES = new Set<LeadPriority>(["low", "medium", "high", "urgent"]);

export function CsvImportModal({ open, onClose, userId, onImported }: CsvImportModalProps) {
  const [candidates, setCandidates] = useState<ParsedCandidate[]>([]);
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDownloadTemplate = () => {
    downloadCsvFile(
      "turzon_solar_leads_template.csv",
      [
        "customer_name",
        "mobile_number",
        "whatsapp_number",
        "email",
        "state",
        "city",
        "full_address",
        "lead_source",
        "customer_category",
        "solar_capacity_kw",
        "electricity_bill",
        "estimated_budget",
        "property_type",
        "lead_priority",
        "remarks",
      ],
      [
        [
          "Amit Kulkarni",
          "9876543210",
          "9876543210",
          "amit@example.com",
          "Maharashtra",
          "Pune",
          "Kothrud, Pune 411038",
          "website",
          "residential",
          "5",
          "6500",
          "290000",
          "Independent House",
          "high",
          "Interested in 5kW on-grid rooftop",
        ],
      ]
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !supabase) return;

    setError(null);
    setChecking(true);

    try {
      const text = await file.text();
      const { rows } = parseCsvText(text);
      if (rows.length === 0) {
        setError("CSV file has no data rows.");
        setCandidates([]);
        setChecking(false);
        return;
      }

      const seenInFile = new Set<string>();
      const parsed: ParsedCandidate[] = [];

      for (const r of rows) {
        const name = (r.customer_name || r.name || "").trim();
        const mobile = (r.mobile_number || r.mobile || r.phone || "").trim();
        const norm = normalizeMobileDigits(mobile);

        if (!name || norm.length < 10) continue;

        let duplicateReason: string | undefined;
        if (seenInFile.has(norm)) {
          duplicateReason = "Duplicate inside CSV";
        } else {
          seenInFile.add(norm);
          const { data } = await supabase.rpc("check_duplicate_lead_mobile", {
            p_mobile: mobile,
            p_exclude_id: null,
          });
          const dup = Array.isArray(data) ? data[0] : null;
          if (dup?.exists_duplicate) {
            duplicateReason = `Exists in CRM (${dup.existing_lead_code})`;
          }
        }

        const srcRaw = (r.lead_source || "other").toLowerCase().replace(/\s+/g, "_") as LeadSource;
        const catRaw = (r.customer_category || "residential").toLowerCase() as CustomerCategory;
        const prioRaw = (r.lead_priority || "medium").toLowerCase() as LeadPriority;

        parsed.push({
          customer_name: name,
          mobile_number: mobile,
          whatsapp_number: (r.whatsapp_number || "").trim(),
          email: (r.email || "").trim(),
          state: (r.state || "").trim(),
          city: (r.city || "").trim(),
          full_address: (r.full_address || r.address || "").trim(),
          lead_source: VALID_SOURCES.has(srcRaw) ? srcRaw : "other",
          customer_category: VALID_CATEGORIES.has(catRaw) ? catRaw : "residential",
          solar_capacity_kw: r.solar_capacity_kw ? Number(r.solar_capacity_kw) || null : null,
          electricity_bill: r.electricity_bill ? Number(r.electricity_bill) || null : null,
          estimated_budget: r.estimated_budget ? Number(r.estimated_budget) || null : null,
          property_type: (r.property_type || "Independent House").trim(),
          lead_priority: VALID_PRIORITIES.has(prioRaw) ? prioRaw : "medium",
          remarks: (r.remarks || "").trim(),
          duplicateReason,
        });
      }

      setCandidates(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse CSV file.");
    } finally {
      setChecking(false);
    }
  };

  const validRows = candidates.filter((c) => !c.duplicateReason);
  const duplicateCount = candidates.length - validRows.length;

  const handleImport = async () => {
    if (!supabase || validRows.length === 0) return;
    setImporting(true);
    setError(null);

    const payload = validRows.map((c) => ({
      customer_name: c.customer_name,
      mobile_number: c.mobile_number,
      whatsapp_number: c.whatsapp_number || null,
      email: c.email || null,
      state: c.state,
      city: c.city,
      full_address: c.full_address,
      lead_source: c.lead_source,
      customer_category: c.customer_category,
      solar_capacity_kw: c.solar_capacity_kw,
      electricity_bill: c.electricity_bill,
      estimated_budget: c.estimated_budget,
      property_type: c.property_type,
      lead_priority: c.lead_priority,
      lead_status: "new" as const,
      remarks: c.remarks,
      created_by: userId,
    }));

    const { error: insertErr } = await supabase.from("leads").insert(payload);
    setImporting(false);

    if (insertErr) {
      setError(insertErr.message);
      return;
    }

    await onImported(payload.length);
    setCandidates([]);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import Leads from CSV / Excel"
      subtitle="Save Excel sheets as CSV (UTF-8). Duplicate mobile numbers are detected automatically."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 crm-surface-subtle rounded-xl p-3.5">
          <span className="text-xs text-[var(--text-secondary)]">
            Need the exact column format? Download the official TURZON SOLAR CSV template.
          </span>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)]"
          >
            <Download className="w-3.5 h-3.5" />
            CSV Template
          </button>
        </div>

        <label className="block border-2 border-dashed border-[var(--border-strong)] rounded-2xl p-6 text-center cursor-pointer hover:border-[var(--accent-primary)] transition-colors">
          <Upload className="w-6 h-6 mx-auto text-[var(--accent-primary)] mb-2" />
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            Select a <code>.csv</code> file to validate &amp; preview
          </div>
          <div className="text-xs text-[var(--text-muted)] mt-1">
            Required columns: <code>customer_name</code>, <code>mobile_number</code>
          </div>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
        </label>

        {checking && (
          <div className="text-xs text-[var(--text-muted)] flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Checking rows and duplicate mobile numbers against PostgreSQL...
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {candidates.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-3 text-xs">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" /> {validRows.length} Ready to Import
              </span>
              {duplicateCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                  {duplicateCount} Duplicates Skipped
                </span>
              )}
            </div>

            <div className="max-h-52 overflow-y-auto border border-[var(--border-subtle)] rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-surface-subtle)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="py-2 px-3">Customer</th>
                    <th className="py-2 px-3">Mobile</th>
                    <th className="py-2 px-3">City</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {candidates.slice(0, 50).map((c, idx) => (
                    <tr key={`${c.mobile_number}-${idx}`}>
                      <td className="py-2 px-3 font-medium">{c.customer_name}</td>
                      <td className="py-2 px-3 font-mono">{c.mobile_number}</td>
                      <td className="py-2 px-3">{c.city || "—"}</td>
                      <td className="py-2 px-3">
                        {c.duplicateReason ? (
                          <span className="text-amber-600 dark:text-amber-300 font-semibold">
                            {c.duplicateReason}
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            Valid
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm font-medium text-[var(--text-secondary)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || validRows.length === 0}
            onClick={() => void handleImport()}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold disabled:opacity-50"
          >
            {importing && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Import {validRows.length} Lead{validRows.length === 1 ? "" : "s"}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
