import { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  FilePlus2,
  FileText,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ClaimStatusBadge, RiskPriorityBadge } from '../components/ui/Badges';
import { EmptyState } from '../components/ui/EmptyState';
import { KpiSkeletonGrid } from '../components/ui/Skeleton';
import { formatCurrency, formatDateTime } from '../lib/format';
import type {
  ActorRole,
  AuditLog,
  Claim,
  DashboardStats,
} from '../types/claim';

interface DashboardPageProps {
  actorRole: ActorRole;
  claims: Claim[];
  stats: DashboardStats | null;
  auditLogs: AuditLog[];
  loading: boolean;
  onNavigateNewClaim: () => void;
  onNavigateClaims: () => void;
  onSelectClaim: (claimId: string) => void;
}

const PRIORITY_COLORS: Record<string, string> = {
  Low: '#0D9488',
  Medium: '#f59e0b',
  High: '#e11d48',
};

export function DashboardPage({
  actorRole,
  claims,
  stats,
  auditLogs,
  loading,
  onNavigateNewClaim,
  onNavigateClaims,
  onSelectClaim,
}: DashboardPageProps) {
  const counts = useMemo(() => {
    let submitted = 0;
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    let manualReview = 0;

    for (const c of claims) {
      const st = (c.status || '').toLowerCase();
      if (st === 'approved') {
        approved += 1;
      } else if (st === 'rejected') {
        rejected += 1;
      } else if (st === 'additional documents required') {
        manualReview += 1;
        pending += 1;
      } else {
        submitted += 1;
        pending += 1;
        if (c.risk_priority === 'High' || c.risk_priority === 'Medium') {
          manualReview += 1;
        }
      }
    }

    return {
      total: claims.length,
      submitted,
      pending,
      approved,
      rejected,
      manualReview,
    };
  }, [claims]);

  const monthlyTrends = useMemo(() => {
    const map = new Map<
      string,
      { month: string; claims: number; amount: number }
    >();
    for (const c of claims) {
      const month = (c.submitted_at || '').slice(0, 7) || 'Unknown';
      const existing = map.get(month) ?? { month, claims: 0, amount: 0 };
      existing.claims += 1;
      existing.amount += Number(c.claim_amount || 0);
      map.set(month, existing);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.month.localeCompare(b.month),
    );
  }, [claims]);

  if (loading && !stats) {
    return <KpiSkeletonGrid />;
  }

  // Customer View
  if (actorRole === 'Customer') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#0F172A] p-6 text-white shadow-sm">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-teal-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Customer Claims Portal
            </span>
            <h2 className="mt-3 text-xl font-extrabold tracking-tight">
              Welcome to ClaimSense AI
            </h2>
            <p className="mt-1 max-w-xl text-sm text-slate-300">
              Submit new insurance claims, upload supporting repair invoices or
              damage photos, and track real-time verification progress.
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateNewClaim}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-5 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
          >
            <FilePlus2 className="h-4 w-4" />
            Submit New Claim
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            title="Submitted"
            value={String(counts.submitted)}
            subtitle="Initial intake & verification"
            icon={<FileText className="h-5 w-5 text-[#0F172A]" />}
          />
          <MetricCard
            title="Pending Review"
            value={String(counts.pending)}
            subtitle="Awaiting officer decision"
            icon={<Clock className="h-5 w-5 text-amber-600" />}
          />
          <MetricCard
            title="Approved"
            value={String(counts.approved)}
            subtitle="Cleared for settlement"
            icon={<CheckCircle2 className="h-5 w-5 text-[#0D9488]" />}
          />
          <MetricCard
            title="Rejected"
            value={String(counts.rejected)}
            subtitle="Closed with officer notes"
            icon={<XCircle className="h-5 w-5 text-rose-600" />}
          />
        </div>

        {claims.length === 0 ? (
          <EmptyState
            icon={<FilePlus2 className="h-6 w-6" />}
            title="No Claims in Your History"
            description="Submit your first claim along with your policy number and supporting documents to start verification."
            actionLabel="Submit New Claim"
            onAction={onNavigateNewClaim}
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Claim History
              </h3>
              <button
                type="button"
                onClick={onNavigateClaims}
                className="text-xs font-semibold text-[#0D9488] hover:underline"
              >
                View Full Queue
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Claim ID</th>
                    <th className="px-4 py-3">Policy #</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {claims.map((claim) => (
                    <tr
                      key={claim.id}
                      onClick={() => onSelectClaim(claim.id)}
                      className="cursor-pointer hover:bg-slate-50"
                    >
                      <td className="font-mono-num px-4 py-3 text-xs font-bold text-[#0F172A]">
                        {claim.id}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-xs text-slate-600">
                        {claim.policy_number}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {claim.insurance_type}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-right font-semibold text-[#0F172A]">
                        {formatCurrency(claim.claim_amount)}
                      </td>
                      <td className="px-4 py-3">
                        <ClaimStatusBadge status={claim.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectClaim(claim.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:border-[#0D9488] hover:text-[#0D9488]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Admin & Insurance Officer View
  const totalAmount = stats?.total_claimed_amount ?? 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <MetricCard
          title="Total Claims"
          value={String(stats?.total_claims ?? counts.total)}
          subtitle={`${stats?.policies_count ?? 0} policies registered`}
          icon={<FileText className="h-4 w-4 text-[#0F172A]" />}
        />
        <MetricCard
          title="Pending"
          value={String(counts.pending)}
          subtitle="Awaiting final decision"
          icon={<Clock className="h-4 w-4 text-amber-600" />}
        />
        <MetricCard
          title="Approved"
          value={String(counts.approved)}
          subtitle="Approved by officer"
          icon={<CheckCircle2 className="h-4 w-4 text-[#0D9488]" />}
        />
        <MetricCard
          title="Rejected"
          value={String(counts.rejected)}
          subtitle="Rejected by officer"
          icon={<XCircle className="h-4 w-4 text-rose-600" />}
        />
        <MetricCard
          title="Manual Review"
          value={String(counts.manualReview)}
          subtitle="Medium/High or docs needed"
          icon={<AlertTriangle className="h-4 w-4 text-amber-600" />}
        />
        <MetricCard
          title="Total Claimed"
          value={formatCurrency(totalAmount)}
          subtitle={`Avg risk ${stats?.average_risk_score ?? 0}/100`}
          icon={<DollarSign className="h-4 w-4 text-[#0D9488]" />}
        />
      </div>

      {claims.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-6 w-6" />}
          title="No Claims Data Yet"
          description="Database tables are empty. Add a policy record and submit a claim to populate monthly trends, risk distributions, and recent activity."
          actionLabel="Submit New Claim"
          onAction={onNavigateNewClaim}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Monthly Trends Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Monthly Claim Trends
                </h3>
                <p className="text-xs text-slate-500">
                  Claimed dollar volume and submissions by month
                </p>
              </div>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyTrends}>
                  <defs>
                    <linearGradient id="tealGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor="#0D9488"
                        stopOpacity={0.28}
                      />
                      <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 12, fill: '#475569' }}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#475569' }}
                    tickFormatter={(v) => `$${Number(v).toLocaleString()}`}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) =>
                      name === 'amount'
                        ? [formatCurrency(Number(value)), 'Claim Amount']
                        : [String(value), 'Claims']
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    stroke="#0D9488"
                    strokeWidth={2.5}
                    fill="url(#tealGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Risk Priority Breakdown */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Risk Priority Breakdown
            </h3>
            <p className="text-xs text-slate-500">
              Distribution of scored claims
            </p>
            <div className="mt-2 h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats?.priority_breakdown ?? []}
                    dataKey="count"
                    nameKey="priority"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={76}
                    paddingAngle={3}
                  >
                    {(stats?.priority_breakdown ?? []).map((entry) => (
                      <Cell
                        key={entry.priority}
                        fill={PRIORITY_COLORS[entry.priority] ?? '#0F172A'}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-3">
              {(stats?.priority_breakdown ?? []).map((item) => (
                <div
                  key={item.priority}
                  className="flex items-center gap-1.5 text-xs text-slate-600"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{
                      backgroundColor:
                        PRIORITY_COLORS[item.priority] ?? '#0F172A',
                    }}
                  />
                  <span>{item.priority}</span>
                  <span className="font-mono-num text-slate-400">
                    ({item.count})
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Recent Activity Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-sm font-bold text-[#0F172A]">
              Recent Activity &amp; Claim Priority
            </h3>
            <p className="text-xs text-slate-500">
              Latest audit events and claim statuses
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateClaims}
            className="text-xs font-semibold text-[#0D9488] hover:underline"
          >
            View All Claims
          </button>
        </div>
        {auditLogs.length === 0 && claims.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-slate-500">
            No recent activity recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Claim ID</th>
                  <th className="px-4 py-3">Customer / Actor</th>
                  <th className="px-4 py-3">Event / Risk</th>
                  <th className="px-4 py-3">Details</th>
                  <th className="px-4 py-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.slice(0, 8).map((log) => {
                  const matchedClaim = claims.find(
                    (c) => c.id === log.claim_id,
                  );
                  return (
                    <tr
                      key={log.id}
                      onClick={() => log.claim_id && onSelectClaim(log.claim_id)}
                      className={
                        log.claim_id
                          ? 'cursor-pointer hover:bg-slate-50'
                          : undefined
                      }
                    >
                      <td className="font-mono-num px-4 py-3 font-bold text-[#0F172A]">
                        {log.claim_id || 'System'}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <span className="font-semibold">{log.actor_role}</span>
                        {matchedClaim
                          ? ` · ${matchedClaim.customer_name}`
                          : ''}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num font-semibold text-[#0F172A]">
                            {log.action}
                          </span>
                          {matchedClaim && (
                            <RiskPriorityBadge
                              priority={matchedClaim.risk_priority}
                              score={matchedClaim.risk_score}
                            />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {log.details || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-slate-400">
                        {formatDateTime(log.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function MetricCard({
  title,
  value,
  subtitle,
  icon,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <p className="font-mono-num mt-1.5 text-xl font-bold text-[#0F172A]">
            {value}
          </p>
        </div>
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100">
          {icon}
        </div>
      </div>
      <p className="mt-1.5 text-[11px] text-slate-500">{subtitle}</p>
    </div>
  );
}
