import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  FileSpreadsheet,
  Loader2,
  Monitor,
  Moon,
  Save,
  Sun,
} from "lucide-react";
import { ThemePaletteGrid } from "@/components/ThemePaletteGrid";
import { useAuth } from "@/contexts/AuthContext";
import { ACCENT_THEMES, useTheme, type ThemePreference } from "@/contexts/ThemeContext";
import { GOOGLE_APPS_SCRIPT_TEMPLATE, isValidGoogleScriptUrl } from "@/lib/googleSheetsSync";
import { supabase } from "@/lib/supabase";

export function SettingsPage() {
  const { profile, companySettings, refreshAuthData, can } = useAuth();
  const { preference, setThemePreference } = useTheme();
  const canEdit = can("settings", "edit");

  const [companyName, setCompanyName] = useState("TURZON SOLAR");
  const [tagline, setTagline] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [officeAddress, setOfficeAddress] = useState("");
  const [defaultTaxPercent, setDefaultTaxPercent] = useState("13.80");
  const [validityDays, setValidityDays] = useState("15");
  const [quotationTerms, setQuotationTerms] = useState("");
  const [sheetsWebhookUrl, setSheetsWebhookUrl] = useState("");
  const [copiedScript, setCopiedScript] = useState(false);
  const [showScript, setShowScript] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!companySettings) return;
    setCompanyName(companySettings.company_name);
    setTagline(companySettings.tagline);
    setSupportEmail(companySettings.support_email);
    setSupportPhone(companySettings.support_phone);
    setGstNumber(companySettings.gst_number);
    setOfficeAddress(companySettings.office_address);
    setDefaultTaxPercent(String(companySettings.default_tax_percent));
    setValidityDays(String(companySettings.quotation_validity_days));
    setQuotationTerms(companySettings.quotation_terms);
    setSheetsWebhookUrl(companySettings.google_sheets_webhook_url ?? "");
  }, [companySettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile || !companySettings || !canEdit) return;

    if (!isValidGoogleScriptUrl(sheetsWebhookUrl)) {
      setError("Google Sheets Web App URL must start with https://script.google.com/macros/...");
      return;
    }

    setSaving(true);
    setError(null);
    setSavedMsg(null);

    const { error: updateErr } = await supabase
      .from("company_settings")
      .update({
        company_name: companyName.trim(),
        tagline: tagline.trim(),
        support_email: supportEmail.trim(),
        support_phone: supportPhone.trim(),
        gst_number: gstNumber.trim().toUpperCase(),
        office_address: officeAddress.trim(),
        default_tax_percent: Number(defaultTaxPercent) || 0,
        quotation_validity_days: Number(validityDays) || 15,
        quotation_terms: quotationTerms.trim(),
        google_sheets_webhook_url: sheetsWebhookUrl.trim(),
        updated_by: profile.id,
      })
      .eq("id", companySettings.id);

    if (updateErr) {
      setError(updateErr.message);
      setSaving(false);
      return;
    }

    await supabase.from("activity_logs").insert({
      actor_id: profile.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: "COMPANY_SETTINGS_UPDATED",
      entity_type: "company_settings",
      entity_id: companySettings.id,
      details: { company_name: companyName.trim() },
    });

    await refreshAuthData();
    setSaving(false);
    setSavedMsg("Company settings saved to PostgreSQL.");
  };

  const themeOptions: { value: ThemePreference; label: string; desc: string; icon: typeof Sun }[] = [
    { value: "system", label: "System Default", desc: "Matches device OS preference", icon: Monitor },
    { value: "light", label: "Light Mode", desc: "Crisp white & light grey surfaces", icon: Sun },
    { value: "dark", label: "Dark Mode", desc: "Deep solar navy night mode", icon: Moon },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
          Company &amp; System Settings
        </h2>
        <p className="text-xs sm:text-sm text-[var(--text-muted)]">
          Configure TURZON SOLAR organization defaults, GST/tax rate, and appearance.
        </p>
      </div>

      {/* Appearance Theme Control (3-state explicit setting per modern web guidance) */}
      <section className="crm-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
            Interface Appearance
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Choose Light Mode, Dark Mode, or follow your operating system automatically.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const active = preference === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setThemePreference(opt.value)}
                className={`text-left rounded-xl p-3.5 border transition-colors ${
                  active
                    ? "border-[var(--accent-primary)] bg-emerald-500/10"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm text-[var(--text-primary)]">
                  <Icon className="w-4 h-4 text-[var(--accent-primary)]" />
                  {opt.label}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1">{opt.desc}</div>
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-[var(--border-subtle)]">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2.5">
            Brand Accent Palette ({ACCENT_THEMES.length} Presets)
          </div>
          <ThemePaletteGrid />
        </div>
      </section>

      {/* Organization Profile Form */}
      <form onSubmit={handleSave} className="crm-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Organization &amp; Quotation Defaults
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Used across CRM headers and generated solar quotations.
            </p>
          </div>
          {canEdit && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Settings</span>
            </button>
          )}
        </div>

        {savedMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Company Name
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Tagline
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Support Email
            </label>
            <input
              type="email"
              disabled={!canEdit}
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Support Phone
            </label>
            <input
              type="tel"
              disabled={!canEdit}
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              GST Number
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={gstNumber}
              onChange={(e) => setGstNumber(e.target.value)}
              placeholder="27AAAAA0000A1Z5"
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm font-mono uppercase disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Default Tax (%)
              </label>
              <input
                type="number"
                step="0.01"
                disabled={!canEdit}
                value={defaultTaxPercent}
                onChange={(e) => setDefaultTaxPercent(e.target.value)}
                className="crm-input w-full rounded-xl px-3.5 py-2 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Quote Validity (Days)
              </label>
              <input
                type="number"
                min={1}
                disabled={!canEdit}
                value={validityDays}
                onChange={(e) => setValidityDays(e.target.value)}
                className="crm-input w-full rounded-xl px-3.5 py-2 text-sm disabled:opacity-60"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Head Office Address
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={officeAddress}
              onChange={(e) => setOfficeAddress(e.target.value)}
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm disabled:opacity-60"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Default Quotation Payment Terms
            </label>
            <textarea
              rows={3}
              disabled={!canEdit}
              value={quotationTerms}
              onChange={(e) => setQuotationTerms(e.target.value)}
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm disabled:opacity-60"
            />
          </div>

          <div className="sm:col-span-2 pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                  Google Drive / Google Sheets Direct Sync (₹0 Setup)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
                    setCopiedScript(true);
                    window.setTimeout(() => setCopiedScript(false), 2500);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                >
                  {copiedScript ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedScript ? "Script Copied!" : "Copy Apps Script"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowScript((s) => !s)}
                  className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                >
                  {showScript ? "Hide setup" : "Show 3-step setup"}
                </button>
              </div>
            </div>

            <input
              type="url"
              disabled={!canEdit}
              value={sheetsWebhookUrl}
              onChange={(e) => setSheetsWebhookUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              className="crm-input w-full rounded-xl px-3.5 py-2 text-sm font-mono disabled:opacity-60"
            />

            <p className="text-[11px] text-[var(--text-muted)]">
              Paste your Google Sheet Web App URL and click Save Settings — then use{" "}
              <strong>Sync to Google Sheet</strong> on the Reports page to push all CRM tables straight into Google Drive.
            </p>

            {showScript && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5 space-y-2 text-xs">
                <ol className="list-decimal list-inside space-y-1 text-[var(--text-secondary)]">
                  <li>
                    Open Google Drive → create a new <strong>Google Sheet</strong> (e.g.{" "}
                    <em>TRUZON SOLAR CRM Backup</em>).
                  </li>
                  <li>
                    Open <strong>Extensions → Apps Script</strong>, delete existing code, click{" "}
                    <strong>Copy Apps Script</strong> above and paste it in.
                  </li>
                  <li>
                    Click <strong>Deploy → New deployment → Web app</strong> (Execute as:{" "}
                    <em>Me</em>, Who has access: <em>Anyone</em>), authorize once, and paste the{" "}
                    <code>/exec</code> URL above.
                  </li>
                </ol>
                <pre className="max-h-40 overflow-auto rounded-lg bg-slate-950 text-slate-100 p-2.5 text-[11px] font-mono">
                  {GOOGLE_APPS_SCRIPT_TEMPLATE}
                </pre>
              </div>
            )}
          </div>
        </div>
      </form>

      {/* Zero-Cost Infrastructure & Backup Reminder */}
      <section className="crm-surface rounded-2xl p-5 sm:p-6 flex items-start gap-3.5">
        <Database className="w-5 h-5 text-[var(--accent-primary)] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs sm:text-sm text-[var(--text-secondary)]">
          <div className="font-bold text-[var(--text-primary)]">
            Free-Tier Infrastructure &amp; Manual Backup Reminder
          </div>
          <p>
            Running on ₹0 free-tier infrastructure (Supabase PostgreSQL + Auth + Storage +
            Cloudflare Pages). Because Supabase Free Tier does not include automated backups, run a
            weekly <code>pg_dump</code> or CSV export following <code>docs/BACKUP_AND_RESTORE.md</code>.
          </p>
        </div>
      </section>
    </div>
  );
}
