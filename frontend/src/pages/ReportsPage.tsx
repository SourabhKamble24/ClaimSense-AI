import { useMemo } from 'react';
import { Download, FileBarChart2, FileJson } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/toastContext';
import { formatCurrency } from '../lib/format';
import type { Claim, DashboardStats, ReportsResponse } from '../types/claim';

interface ReportsPageProps {
  claims: Claim[];
  stats: DashboardStats | null;
  reports: ReportsResponse | null;
}

export function ReportsPage({ claims, stats, reports }: ReportsPageProps) {
  const { notify } = useToast();

  const monthlyData = useMemo(() => {
    const map = new Map<
      string,
      { month: string; submissions: number; amount: number }
    >();
    for (const c of claims) {
      const month = (c.submitted_at || '').slice(0, 7) || 'Unknown';
      const cur = map.get(month) ?? { month, submissions: 0, amount: 0 };
      cur.submissions += 1;
      cur.amount += Number(c.claim_amount || 0);
      map.set(month, cur);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.month.localeCompare(b.month),
    );
  }, [claims]);

  const mismatchData = useMemo(() => {
    const counts = {
      'Policy Mismatch': 0,
      'Vehicle Mismatch': 0,
      'Invalid Dates': 0,
      'Amount Mismatch': 0,
      'Duplicate Invoice': 0,
    };

    for (const r of reports?.verification_reports ?? []) {
      if (r.policy_match === 0) counts['Policy Mismatch'] += 1;
      if (r.vehicle_match === 0) counts['Vehicle Mismatch'] += 1;
      if (
        r.policy_validity_check &&
        r.policy_validity_check !== 'valid' &&
        r.policy_validity_check !== 'policy_not_found'
      ) {
        counts['Invalid Dates'] += 1;
      }
      if (r.invoice_amount_match === 0) counts['Amount Mismatch'] += 1;
      if (r.duplicate_invoice_detected === 1) counts['Duplicate Invoice'] += 1;
    }

    return Object.entries(counts).map(([name, count]) => ({ name, count }));
  }, [reports]);

  const repairCenters = useMemo(() => {
    const map = new Map<
      string,
      {
        repair_center: string;
        claim_count: number;
        total_amount: number;
        risk_sum: number;
        scored_count: number;
      }
    >();

    for (const c of claims) {
      const name = (c.repair_center || 'Unspecified').trim();
      const cur = map.get(name) ?? {
        repair_center: name,
        claim_count: 0,
        total_amount: 0,
        risk_sum: 0,
        scored_count: 0,
      };
      cur.claim_count += 1;
      cur.total_amount += Number(c.claim_amount || 0);
      if (typeof c.risk_score === 'number') {
        cur.risk_sum += c.risk_score;
        cur.scored_count += 1;
      }
      map.set(name, cur);
    }

    return Array.from(map.values())
      .map((item) => ({
        repair_center: item.repair_center,
        claim_count: item.claim_count,
        total_amount: item.total_amount,
        avg_risk:
          item.scored_count > 0
            ? Math.round((item.risk_sum / item.scored_count) * 10) / 10
            : 0,
      }))
      .sort((a, b) => b.claim_count - a.claim_count);
  }, [claims]);

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      stats,
      reports,
      repair_center_stats: repairCenters,
    };
    downloadBlob(
      JSON.stringify(payload, null, 2),
      `claimsense-report-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json',
    );
    notify({
      type: 'success',
      title: 'JSON Report Exported',
      description: 'Downloaded structured analytics & verification report.',
    });
  };

  const handleExportCsv = () => {
    const headers = [
      'claim_id',
      'customer_name',
      'policy_number',
      'insurance_type',
      'claim_amount',
      'status',
      'priority',
      'score',
      'policy_match',
      'vehicle_match',
      'policy_validity_check',
      'duplicate_invoice_detected',
    ];
    const rows = (reports?.verification_reports ?? []).map((r) =>
      [
        r.claim_id,
        r.customer_name,
        r.policy_number,
        r.insurance_type,
        r.claim_amount,
        r.status,
        r.priority ?? '',
        r.score ?? '',
        r.policy_match ?? '',
        r.vehicle_match ?? '',
        r.policy_validity_check ?? '',
        r.duplicate_invoice_detected ?? '',
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    downloadBlob(
      csv,
      `claimsense-report-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;',
    );
    notify({
      type: 'success',
      title: 'CSV Report Exported',
      description: `Exported ${rows.length} claim verification row(s).`,
    });
  };

  if (claims.length === 0) {
    return (
      <EmptyState
        icon={<FileBarChart2 className="h-6 w-6" />}
        title="No Analytics Data to Report"
        description="Submit claims and run verification to unlock status charts, monthly trends, mismatch breakdowns, repair-center statistics, and CSV/JSON exports."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <h2 className="text-sm font-bold text-[#0F172A]">
            Analytics &amp; Verification Reports
          </h2>
          <p className="text-xs text-slate-500">
            Live SQLite metrics across {claims.length} claim(s)
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <FileJson className="h-3.5 w-3.5 text-[#0D9488]" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Claims by Status"
          subtitle="Distribution across submitted and officer-reviewed statuses"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats?.status_breakdown ?? []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="status" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#0F172A" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Monthly Submissions & Amount Trends"
          subtitle="Claim volume and dollar exposure per month"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis
                tick={{ fontSize: 11 }}
                tickFormatter={(v) => `$${Number(v).toLocaleString()}`}
              />
              <Tooltip
                formatter={(val: unknown, name: unknown) =>
                  name === 'amount'
                    ? [formatCurrency(Number(val)), 'Claim Amount']
                    : [String(val), 'Submissions']
                }
              />
              <Area
                type="monotone"
                dataKey="amount"
                stroke="#0D9488"
                fill="#0D9488"
                fillOpacity={0.2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Common Verification Mismatches"
          subtitle="Frequency of deterministic discrepancy checks"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={mismatchData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#e11d48" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Repair-Center Statistics Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#0F172A]">
            Repair-Center Statistics
          </h3>
          <p className="mb-3 text-xs text-slate-500">
            Aggregated claim counts, total amount, and average risk score
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-3 py-2.5">Repair Center</th>
                  <th className="px-3 py-2.5 text-right">Claims</th>
                  <th className="px-3 py-2.5 text-right">Total Amount</th>
                  <th className="px-3 py-2.5 text-right">Avg Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {repairCenters.map((rc) => (
                  <tr key={rc.repair_center}>
                    <td className="px-3 py-2.5 font-semibold text-[#0F172A]">
                      {rc.repair_center}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-right">
                      {rc.claim_count}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-right font-semibold">
                      {formatCurrency(rc.total_amount)}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-right">
                      {rc.avg_risk}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h3 className="text-sm font-bold text-[#0F172A]">{title}</h3>
      <p className="mb-4 text-xs text-slate-500">{subtitle}</p>
      <div className="h-60">{children}</div>
    </div>
  );
}
