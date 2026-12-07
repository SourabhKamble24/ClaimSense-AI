import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  DollarSign,
  FilePlus2,
  FileSearch,
  ShieldAlert,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnalyticsResponse, Claim } from '../types/claim';
import { formatCurrency } from '../lib/format';
import {
  RiskBadge,
  RiskScoreMeter,
  StatusBadge,
} from './StatusBadges';

interface DashboardViewProps {
  analytics: AnalyticsResponse | null;
  loading: boolean;
  onNavigateNewClaim: () => void;
  onNavigateQueue: () => void;
  onSelectClaim: (claim: Claim) => void;
}

const RISK_COLORS: Record<string, string> = {
  Low: '#10b981',
  Medium: '#f59e0b',
  High: '#f97316',
  Critical: '#e11d48',
  Unanalyzed: '#94a3b8',
};

export function DashboardView({
  analytics,
  loading,
  onNavigateNewClaim,
  onNavigateQueue,
  onSelectClaim,
}: DashboardViewProps) {
  if (loading && !analytics) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
          />
        ))}
      </div>
    );
  }

  const summary = analytics?.summary ?? {
    total_claims: 0,
    analyzed_claims: 0,
    average_risk_score: 0,
    total_claimed_amount: 0,
    high_risk_exposure: 0,
    flagged_count: 0,
    cleared_count: 0,
  };

  if (summary.total_claims === 0) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Total Claims"
            value="0"
            subtitle="Clean SQLite database"
            icon={<FileSearch className="h-5 w-5 text-indigo-600" />}
            accent="bg-indigo-50"
          />
          <KpiCard
            title="Avg. Risk Score"
            value="—"
            subtitle="Awaiting first claim analysis"
            icon={<Activity className="h-5 w-5 text-slate-600" />}
            accent="bg-slate-100"
          />
          <KpiCard
            title="Total Claimed Exposure"
            value="$0.00"
            subtitle="No active liabilities"
            icon={<DollarSign className="h-5 w-5 text-emerald-600" />}
            accent="bg-emerald-50"
          />
          <KpiCard
            title="Flagged High Risk"
            value="0"
            subtitle="0 claims requiring SIU review"
            icon={<ShieldAlert className="h-5 w-5 text-rose-600" />}
            accent="bg-rose-50"
          />
        </div>

        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <FilePlus2 className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-slate-900">
            Ready to Verify Your First Insurance Claim
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">
            ClaimSense AI starts with a clean, empty SQLite database—no
            synthetic demo records. Submit an insurance claim to run automated
            policy verification, anomaly detection, and risk scoring.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onNavigateNewClaim}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              <FilePlus2 className="h-4 w-4" />
              Submit First Claim
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Claims"
          value={String(summary.total_claims)}
          subtitle={`${summary.analyzed_claims} AI verified · ${summary.cleared_count} cleared`}
          icon={<FileSearch className="h-5 w-5 text-indigo-600" />}
          accent="bg-indigo-50"
        />
        <KpiCard
          title="Average Risk Score"
          value={`${summary.average_risk_score} / 100`}
          subtitle="Across analyzed claim records"
          icon={<Activity className="h-5 w-5 text-amber-600" />}
          accent="bg-amber-50"
        />
        <KpiCard
          title="Total Claimed Exposure"
          value={formatCurrency(summary.total_claimed_amount)}
          subtitle={`${formatCurrency(summary.high_risk_exposure)} high-risk exposure`}
          icon={<DollarSign className="h-5 w-5 text-emerald-600" />}
          accent="bg-emerald-50"
        />
        <KpiCard
          title="Flagged / High-Risk"
          value={String(summary.flagged_count)}
          subtitle={
            summary.flagged_count > 0
              ? 'Requires adjuster or SIU review'
              : 'No high-risk flags detected'
          }
          icon={
            summary.flagged_count > 0 ? (
              <AlertTriangle className="h-5 w-5 text-rose-600" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            )
          }
          accent={summary.flagged_count > 0 ? 'bg-rose-50' : 'bg-emerald-50'}
        />
      </div>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Risk Distribution */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900">
              Risk Tier Distribution
            </h3>
            <p className="text-xs text-slate-500">
              Breakdown of submitted claims by risk tier
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics?.risk_distribution ?? []}
                  dataKey="count"
                  nameKey="risk_level"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={84}
                  paddingAngle={3}
                >
                  {(analytics?.risk_distribution ?? []).map((entry) => (
                    <Cell
                      key={entry.risk_level}
                      fill={RISK_COLORS[entry.risk_level] ?? '#64748b'}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    `${String(value)} claim(s)`,
                    String(name),
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-3">
            {(analytics?.risk_distribution ?? []).map((item) => (
              <div
                key={item.risk_level}
                className="flex items-center gap-1.5 text-xs text-slate-600"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor: RISK_COLORS[item.risk_level] ?? '#64748b',
                  }}
                />
                <span className="font-medium">{item.risk_level}</span>
                <span className="font-mono-num text-slate-400">
                  ({item.count})
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Claims by Type */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Exposure &amp; Average Risk by Claim Type
              </h3>
              <p className="text-xs text-slate-500">
                Total claimed dollar volume grouped by policy line
              </p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics?.claims_by_type ?? []}
                margin={{ top: 10, right: 16, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="claim_type"
                  tick={{ fontSize: 12, fill: '#475569' }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickFormatter={(val) => `$${Number(val).toLocaleString()}`}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => {
                    if (name === 'amount') {
                      return [formatCurrency(Number(value)), 'Claimed Amount'];
                    }
                    return [String(value), String(name)];
                  }}
                />
                <Bar
                  dataKey="amount"
                  fill="#0f172a"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={52}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Submission Timeline & Top Risk Claims */}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900">
              Daily Risk Score Trend
            </h3>
            <p className="text-xs text-slate-500">
              Average risk score across submission dates
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={analytics?.timeline ?? []}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="riskGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="avg_risk"
                  name="Avg Risk Score"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  fill="url(#riskGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Highest-Risk Claims
              </h3>
              <p className="text-xs text-slate-500">
                Top prioritized cases ordered by AI risk score
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateQueue}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View All Claims
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {analytics?.top_risk_claims && analytics.top_risk_claims.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {analytics.top_risk_claims.map((claim) => (
                <button
                  key={claim.id}
                  type="button"
                  onClick={() => onSelectClaim(claim)}
                  className="flex w-full items-center justify-between gap-4 py-3 text-left transition hover:bg-slate-50/80 rounded-lg px-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-xs font-semibold text-slate-900">
                        {claim.claim_number}
                      </span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="truncate text-sm font-medium text-slate-800">
                        {claim.claimant_name}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {claim.claim_type} · {formatCurrency(claim.claimed_amount)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <RiskScoreMeter score={claim.risk_score} />
                    <RiskBadge level={claim.risk_level} />
                    <StatusBadge status={claim.status} />
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">
              No analyzed claims yet. Run AI verification on a claim to rank risk.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtitle,
  icon,
  accent,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {value}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent}`}
        >
          {icon}
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">{subtitle}</p>
    </div>
  );
}
