import { useState } from "react";
import { Link } from "react-router-dom";
import { Calculator, FileText, Sun } from "lucide-react";
import { formatCurrencyINR } from "@/lib/validators";

export function SolarEstimatorCard() {
  const [monthlyBill, setMonthlyBill] = useState("6500");
  const bill = Math.max(0, Number(monthlyBill) || 0);

  // Practical Indian rooftop solar benchmark (~₹1,200/month bill ≈ 1 kW system)
  const suggestedKw = bill > 0 ? Math.max(1, Math.round((bill / 1200) * 2) / 2) : 0;
  const roofSqFt = Math.round(suggestedKw * 90);
  const annualUnits = Math.round(suggestedKw * 1450);
  const estBudget = Math.round(suggestedKw * 55000);

  return (
    <div className="crm-surface rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            Instant Sizing Tool
          </div>
          <h3 className="font-display text-base font-bold text-[var(--text-primary)] mt-0.5">
            Solar kW &amp; Bill Estimator
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Enter customer&apos;s monthly electricity bill for quick sales sizing
          </p>
        </div>
        <div className="w-9 h-9 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
          <Calculator className="w-4 h-4" />
        </div>
      </div>

      <div>
        <label
          htmlFor="solar-bill-calc"
          className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
        >
          Monthly Electricity Bill (INR)
        </label>
        <input
          id="solar-bill-calc"
          type="number"
          min={0}
          step="500"
          value={monthlyBill}
          onChange={(e) => setMonthlyBill(e.target.value)}
          className="crm-input w-full rounded-xl px-3.5 py-2 text-sm font-mono"
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="crm-surface-subtle rounded-xl p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Recommended</div>
          <div className="font-display text-base font-extrabold text-[var(--accent-primary)]">
            {suggestedKw} kW
          </div>
        </div>
        <div className="crm-surface-subtle rounded-xl p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Roof Area</div>
          <div className="font-display text-base font-extrabold text-[var(--text-primary)]">
            {roofSqFt} sq ft
          </div>
        </div>
        <div className="crm-surface-subtle rounded-xl p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Est. Generation</div>
          <div className="font-display text-base font-extrabold text-[var(--text-primary)]">
            {annualUnits.toLocaleString("en-IN")} kWh/yr
          </div>
        </div>
        <div className="crm-surface-subtle rounded-xl p-3">
          <div className="text-[11px] text-[var(--text-muted)]">Est. Project Cost</div>
          <div className="font-display text-base font-extrabold text-amber-600 dark:text-amber-400">
            {formatCurrencyINR(estBudget)}
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <Link
          to="/quotations"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A1D37] dark:text-emerald-400 hover:underline"
        >
          <FileText className="w-3.5 h-3.5" />
          Open Solar Quotation Builder →
        </Link>
      </div>
    </div>
  );
}
