import { Eye, FilePlus2, Filter, Search, ShieldCheck } from 'lucide-react';
import { formatCurrency } from '../lib/format';
import type { Claim } from '../types/claim';
import { ClaimStatusBadge, RiskPriorityBadge } from './ui/Badges';
import { EmptyState } from './ui/EmptyState';
import { TableSkeleton } from './ui/Skeleton';

interface ClaimsQueueViewProps {
  claims: Claim[];
  loading: boolean;
  search: string;
  statusFilter: string;
  priorityFilter: string;
  onSearchChange: (val: string) => void;
  onStatusFilterChange: (val: string) => void;
  onPriorityFilterChange: (val: string) => void;
  onSelectClaim: (claimId: string) => void;
  onNavigateSubmit: () => void;
}

export function ClaimsQueueView({
  claims,
  loading,
  search,
  statusFilter,
  priorityFilter,
  onSearchChange,
  onStatusFilterChange,
  onPriorityFilterChange,
  onSelectClaim,
  onNavigateSubmit,
}: ClaimsQueueViewProps) {
  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by claim ID, customer, policy #, invoice #, or description..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-4 w-4 text-slate-400" />
          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className={selectClass}
            aria-label="Filter by status"
          >
            <option value="all">All Statuses</option>
            <option value="submitted">Submitted</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Additional Documents Required">
              Additional Documents Required
            </option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => onPriorityFilterChange(e.target.value)}
            className={selectClass}
            aria-label="Filter by risk priority"
          >
            <option value="all">All Priorities</option>
            <option value="Low">Low Risk</option>
            <option value="Medium">Medium Risk</option>
            <option value="High">High Risk</option>
          </select>
        </div>
      </div>

      {loading && claims.length === 0 ? (
        <TableSkeleton rows={5} />
      ) : claims.length === 0 ? (
        <EmptyState
          icon={<FilePlus2 className="h-6 w-6" />}
          title="No Claims Found"
          description={
            search || statusFilter !== 'all' || priorityFilter !== 'all'
              ? 'No claims match the active search or filter criteria.'
              : 'No claims have been submitted yet. Submit a claim to begin AI extraction and rule-based verification.'
          }
          actionLabel="Submit New Claim"
          onAction={onNavigateSubmit}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3.5">Claim ID / Policy</th>
                  <th className="px-4 py-3.5">Customer</th>
                  <th className="px-4 py-3.5">Type &amp; Vehicle</th>
                  <th className="px-4 py-3.5 text-right">Claim Amount</th>
                  <th className="px-4 py-3.5">Risk Priority</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {claims.map((claim) => (
                  <tr
                    key={claim.id}
                    onClick={() => onSelectClaim(claim.id)}
                    className="cursor-pointer transition hover:bg-slate-50"
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-mono-num text-xs font-bold text-[#0F172A]">
                        {claim.id}
                      </div>
                      <div className="font-mono-num text-xs text-slate-500">
                        {claim.policy_number}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-[#0F172A]">
                        {claim.customer_name}
                      </div>
                      <div className="text-xs text-slate-500">
                        Incident: {claim.incident_date}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-[#0F172A]">
                        {claim.insurance_type}
                      </span>
                      {claim.vehicle_registration && (
                        <div className="font-mono-num mt-1 text-xs text-slate-500">
                          {claim.vehicle_registration}
                        </div>
                      )}
                    </td>
                    <td className="font-mono-num px-4 py-3.5 text-right font-semibold text-[#0F172A]">
                      {formatCurrency(claim.claim_amount)}
                      {claim.duplicate_invoice_detected && (
                        <div className="mt-0.5 text-[11px] font-semibold text-rose-600">
                          Duplicate Invoice
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <RiskPriorityBadge
                        priority={claim.risk_priority}
                        score={claim.risk_score}
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <ClaimStatusBadge status={claim.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectClaim(claim.id);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#0D9488] hover:text-[#0D9488]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-500">
            <span>Showing {claims.length} claim(s)</span>
            <span className="inline-flex items-center gap-1 text-[#0D9488] font-medium">
              <ShieldCheck className="h-3.5 w-3.5" />
              Click any row to extract documents &amp; review verification
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

const selectClass =
  'rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none';
