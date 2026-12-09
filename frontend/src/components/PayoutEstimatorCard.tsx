import { useState } from 'react';
import { Calculator } from 'lucide-react';
import { formatCurrency } from '../lib/format';

interface PayoutEstimatorCardProps {
  claimAmount: number;
  coverageLimit?: number | null;
}

export function PayoutEstimatorCard({
  claimAmount,
  coverageLimit,
}: PayoutEstimatorCardProps) {
  const [deductible, setDeductible] = useState('500');
  const [depreciationPct, setDepreciationPct] = useState('0');

  const safeDeductible = Math.max(0, Number(deductible) || 0);
  const safeDepreciationPct = Math.max(
    0,
    Math.min(100, Number(depreciationPct) || 0),
  );

  const effectiveLimit =
    typeof coverageLimit === 'number' && coverageLimit > 0
      ? coverageLimit
      : claimAmount;
  const coveredBeforeDeductions = Math.min(claimAmount, effectiveLimit);
  const depreciationAmount =
    (coveredBeforeDeductions * safeDepreciationPct) / 100;
  const estimatedPayable = Math.max(
    0,
    coveredBeforeDeductions - safeDeductible - depreciationAmount,
  );
  const outOfPocket = Math.max(0, claimAmount - estimatedPayable);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-[#0D9488]">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#0F172A]">
              Smart Payout &amp; Deductible Estimator
            </h4>
            <p className="text-[11px] text-slate-500">
              Officer settlement calculation aid (does not auto-approve)
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">
            Policy Deductible ($)
          </span>
          <input
            type="number"
            min="0"
            step="50"
            value={deductible}
            onChange={(e) => setDeductible(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">
            Co-pay / Depreciation (%)
          </span>
          <input
            type="number"
            min="0"
            max="100"
            step="1"
            value={depreciationPct}
            onChange={(e) => setDepreciationPct(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
          />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <SummaryTile
          label="Claimed Amount"
          value={formatCurrency(claimAmount)}
        />
        <SummaryTile
          label="Coverage Cap"
          value={
            typeof coverageLimit === 'number' && coverageLimit > 0
              ? formatCurrency(coverageLimit)
              : 'No policy cap'
          }
        />
        <SummaryTile
          label="Customer Out-of-Pocket"
          value={formatCurrency(outOfPocket)}
        />
        <div className="rounded-xl border border-teal-200 bg-teal-50 p-3">
          <p className="text-[11px] font-semibold text-[#0D9488]">
            Estimated Payable
          </p>
          <p className="font-mono-num mt-1 text-base font-extrabold text-[#0F172A]">
            {formatCurrency(estimatedPayable)}
          </p>
        </div>
      </div>
    </div>
  );
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className="font-mono-num mt-1 text-sm font-bold text-[#0F172A]">
        {value}
      </p>
    </div>
  );
}
