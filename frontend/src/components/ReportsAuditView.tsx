import { ClipboardList, FileBarChart2, Search } from 'lucide-react';
import { formatCurrency, formatDateTime } from '../lib/format';
import type { AuditLog, ReportsResponse } from '../types/claim';
import { ClaimStatusBadge, RiskPriorityBadge } from './ui/Badges';
import { EmptyState } from './ui/EmptyState';
import { TableSkeleton } from './ui/Skeleton';

export function ReportsView({
  reports,
  loading,
  onSelectClaim,
}: {
  reports: ReportsResponse | null;
  loading: boolean;
  onSelectClaim: (claimId: string) => void;
}) {
  if (loading && !reports) {
    return <TableSkeleton rows={5} />;
  }

  const rows = reports?.verification_reports ?? [];
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<FileBarChart2 className="h-6 w-6" />}
        title="No Verification Reports Yet"
        description="Once claims are submitted and verified, structured verification summaries and risk scores appear here."
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="border-b border-slate-100 px-5 py-4">
        <h3 className="text-sm font-bold text-[#0F172A]">
          Claim Verification Reports
        </h3>
        <p className="text-xs text-slate-500">
          Consolidated verification checks ordered by risk score
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-4 py-3">Claim</th>
              <th className="px-4 py-3">Customer / Policy</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Policy Match</th>
              <th className="px-4 py-3">Risk</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr
                key={row.claim_id}
                onClick={() => onSelectClaim(row.claim_id)}
                className="cursor-pointer hover:bg-slate-50"
              >
                <td className="font-mono-num px-4 py-3 text-xs font-bold text-[#0F172A]">
                  {row.claim_id}
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-[#0F172A]">
                    {row.customer_name}
                  </div>
                  <div className="font-mono-num text-xs text-slate-500">
                    {row.policy_number}
                  </div>
                </td>
                <td className="font-mono-num px-4 py-3 text-right font-semibold text-[#0F172A]">
                  {formatCurrency(row.claim_amount)}
                </td>
                <td className="px-4 py-3 text-xs">
                  {row.policy_match ? (
                    <span className="font-semibold text-[#0D9488]">
                      Matched ({row.policy_validity_check})
                    </span>
                  ) : (
                    <span className="font-semibold text-rose-600">
                      Not Matched
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <RiskPriorityBadge
                    priority={row.priority}
                    score={row.score}
                  />
                </td>
                <td className="px-4 py-3">
                  <ClaimStatusBadge status={row.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AuditLogsView({
  logs,
  loading,
  claimFilter,
  onClaimFilterChange,
}: {
  logs: AuditLog[];
  loading: boolean;
  claimFilter: string;
  onClaimFilterChange: (val: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={claimFilter}
            onChange={(e) => onClaimFilterChange(e.target.value)}
            placeholder="Filter audit logs by Claim ID (e.g. CLM-2026-0001)..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {loading && logs.length === 0 ? (
        <TableSkeleton rows={6} />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title="No Audit Entries Found"
          description="Every policy creation, claim submission, document extraction, verification run, and officer decision is recorded here."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor Role</th>
                  <th className="px-4 py-3">Claim ID</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(log.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-[#0F172A]">
                        {log.actor_role}
                      </span>
                    </td>
                    <td className="font-mono-num px-4 py-3 text-xs font-semibold text-[#0D9488]">
                      {log.claim_id || '—'}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-xs font-semibold text-[#0F172A]">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {log.details || '—'}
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
