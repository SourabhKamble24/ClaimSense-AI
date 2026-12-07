import {
  Activity,
  CopyCheck,
  DollarSign,
  FilePlus2,
  FileText,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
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
import { formatCurrency } from '../lib/format';
import type { ActorRole, DashboardStats, ReportsResponse } from '../types/claim';
import { EmptyState } from './ui/EmptyState';
import { KpiSkeletonGrid } from './ui/Skeleton';

interface DashboardViewProps {
  stats: DashboardStats | null;
  reports: ReportsResponse | null;
  loading: boolean;
  actorRole: ActorRole;
  onNavigateSubmit: () => void;
  onNavigatePolicies: () => void;
  onNavigateClaims: () => void;
}

const PRIORITY_COLORS: Record<string, string> = {
  Low: '#0D9488',
  Medium: '#f59e0b',
  High: '#e11d48',
  Critical: '#be123c',
};

export function DashboardView({
  stats,
  reports,
  loading,
  actorRole,
  onNavigateSubmit,
  onNavigatePolicies,
  onNavigateClaims,
}: DashboardViewProps) {
  if (loading && !stats) {
    return <KpiSkeletonGrid />;
  }

  const s = stats ?? {
    total_claims: 0,
    total_claimed_amount: 0,
    approved_or_verified_count: 0,
    flagged_or_rejected_count: 0,
    average_risk_score: 0,
    high_priority_count: 0,
    policies_count: 0,
    documents_count: 0,
    duplicate_invoices_count: 0,
    priority_breakdown: [],
    status_breakdown: [],
  };

  if (s.total_claims === 0) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Total Claims"
            value="0"
            subtitle={`${s.policies_count} active policy record(s)`}
            icon={<FileText className="h-5 w-5 text-[#0F172A]" />}
          />
          <KpiCard
            title="Avg. Risk Score"
            value="0.0 / 100"
            subtitle="No claims scored yet"
            icon={<Activity className="h-5 w-5 text-[#0D9488]" />}
          />
          <KpiCard
            title="Claimed Exposure"
            value="$0.00"
            subtitle="0 documents uploaded"
            icon={<DollarSign className="h-5 w-5 text-[#0F172A]" />}
          />
          <KpiCard
            title="High Priority"
            value="0"
            subtitle="0 duplicate invoices detected"
            icon={<ShieldAlert className="h-5 w-5 text-rose-600" />}
          />
        </div>

        <EmptyState
          icon={<FilePlus2 className="h-6 w-6" />}
          title="No Claims Submitted Yet"
          description={`Signed in as ${actorRole}. ClaimSense AI starts with clean empty SQLite tables. Add a policy record first, then submit an insurance claim to run document extraction and rule-based verification.`}
          actionLabel="Add Policy Record"
          onAction={onNavigatePolicies}
          secondaryLabel="Submit New Claim"
          onSecondaryAction={onNavigateSubmit}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Claims"
          value={String(s.total_claims)}
          subtitle={`${s.approved_or_verified_count} approved/verified · ${s.policies_count} policies`}
          icon={<FileText className="h-5 w-5 text-[#0F172A]" />}
        />
        <KpiCard
          title="Avg. Risk Score"
          value={`${s.average_risk_score} / 100`}
          subtitle={`${s.documents_count} supporting document(s)`}
          icon={<Activity className="h-5 w-5 text-[#0D9488]" />}
        />
        <KpiCard
          title="Claimed Exposure"
          value={formatCurrency(s.total_claimed_amount)}
          subtitle={`${s.flagged_or_rejected_count} flagged or rejected`}
          icon={<DollarSign className="h-5 w-5 text-[#0F172A]" />}
        />
        <KpiCard
          title="High Priority & Duplicates"
          value={String(s.high_priority_count)}
          subtitle={`${s.duplicate_invoices_count} duplicate invoice(s) flagged`}
          icon={
            s.high_priority_count > 0 ? (
              <ShieldAlert className="h-5 w-5 text-rose-600" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-[#0D9488]" />
            )
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Risk Priority Distribution
              </h3>
              <p className="text-xs text-slate-500">
                Explainable rule-engine scoring tiers
              </p>
            </div>
            <CopyCheck className="h-4 w-4 text-[#0D9488]" />
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={s.priority_breakdown}
                  dataKey="count"
                  nameKey="priority"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {s.priority_breakdown.map((entry) => (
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
          <div className="mt-2 flex flex-wrap gap-3">
            {s.priority_breakdown.map((item) => (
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
                <span className="font-medium">{item.priority}</span>
                <span className="font-mono-num text-slate-400">
                  ({item.count})
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                Claim Volume by Insurance Type
              </h3>
              <p className="text-xs text-slate-500">
                Total claimed dollar exposure grouped by policy line
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateClaims}
              className="text-xs font-semibold text-[#0D9488] hover:underline"
            >
              Open Claims Queue
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reports?.claims_by_insurance_type ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="insurance_type"
                  tick={{ fontSize: 12, fill: '#475569' }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickFormatter={(v) => `$${Number(v).toLocaleString()}`}
                />
                <Tooltip
                  formatter={(value: unknown) => [
                    formatCurrency(Number(value)),
                    'Total Claimed',
                  ]}
                />
                <Bar
                  dataKey="total_amount"
                  fill="#0F172A"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={52}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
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
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <p className="font-mono-num mt-2 text-2xl font-bold text-[#0F172A]">
            {value}
          </p>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100">
          {icon}
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">{subtitle}</p>
    </div>
  );
}
