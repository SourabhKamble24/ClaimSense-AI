import {
  FilePlus2,
  Filter,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import type { Claim } from '../types/claim';
import { formatCurrency } from '../lib/format';
import {
  RiskBadge,
  RiskScoreMeter,
  StatusBadge,
  VerdictBadge,
} from './StatusBadges';

interface ClaimsQueueViewProps {
  claims: Claim[];
  loading: boolean;
  search: string;
  statusFilter: string;
  riskFilter: string;
  typeFilter: string;
  analyzingId: number | null;
  onSearchChange: (val: string) => void;
  onStatusFilterChange: (val: string) => void;
  onRiskFilterChange: (val: string) => void;
  onTypeFilterChange: (val: string) => void;
  onSelectClaim: (claim: Claim) => void;
  onAnalyzeClaim: (id: number) => void;
  onNavigateNewClaim: () => void;
}

export function ClaimsQueueView({
  claims,
  loading,
  search,
  statusFilter,
  riskFilter,
  typeFilter,
  analyzingId,
  onSearchChange,
  onStatusFilterChange,
  onRiskFilterChange,
  onTypeFilterChange,
  onSelectClaim,
  onAnalyzeClaim,
  onNavigateNewClaim,
}: ClaimsQueueViewProps) {
  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search claim #, policy #, claimant, or description..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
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
            <option value="pending">Pending</option>
            <option value="under_review">Under Review</option>
            <option value="verified">Verified</option>
            <option value="flagged">Flagged</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>

          <select
            value={riskFilter}
            onChange={(e) => onRiskFilterChange(e.target.value)}
            className={selectClass}
            aria-label="Filter by risk level"
          >
            <option value="all">All Risk Tiers</option>
            <option value="Low">Low Risk</option>
            <option value="Medium">Medium Risk</option>
            <option value="High">High Risk</option>
            <option value="Critical">Critical Risk</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => onTypeFilterChange(e.target.value)}
            className={selectClass}
            aria-label="Filter by claim type"
          >
            <option value="all">All Claim Types</option>
            <option value="Auto">Auto</option>
            <option value="Health">Health</option>
            <option value="Property">Property</option>
            <option value="Travel">Travel</option>
            <option value="Life">Life</option>
            <option value="Commercial">Commercial</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {loading && claims.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading claims...
          </div>
        ) : claims.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-base font-semibold text-slate-800">
              No claims found
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {search ||
              statusFilter !== 'all' ||
              riskFilter !== 'all' ||
              typeFilter !== 'all'
                ? 'Try clearing or adjusting your active filters.'
                : 'Your SQLite claims table is empty. Submit a claim to begin verification.'}
            </p>
            <button
              type="button"
              onClick={onNavigateNewClaim}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <FilePlus2 className="h-4 w-4" />
              New Claim
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3.5">Claim / Policy</th>
                  <th className="px-4 py-3.5">Claimant</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5 text-right">Amount</th>
                  <th className="px-4 py-3.5">Risk Score</th>
                  <th className="px-4 py-3.5">Verdict</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {claims.map((claim) => (
                  <tr
                    key={claim.id}
                    onClick={() => onSelectClaim(claim)}
                    className="cursor-pointer transition hover:bg-slate-50/90"
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-mono-num text-xs font-semibold text-slate-900">
                        {claim.claim_number}
                      </div>
                      <div className="font-mono-num text-xs text-slate-500">
                        {claim.policy_number}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-900">
                        {claim.claimant_name}
                      </div>
                      <div className="text-xs text-slate-500">
                        Incident: {claim.incident_date}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                        {claim.claim_type}
                      </span>
                    </td>
                    <td className="font-mono-num px-4 py-3.5 text-right font-semibold text-slate-900">
                      {formatCurrency(claim.claimed_amount)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="space-y-1">
                        <RiskScoreMeter score={claim.risk_score} />
                        <RiskBadge level={claim.risk_level} />
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <VerdictBadge verdict={claim.verification_verdict} />
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={claim.status} />
                    </td>
                    <td
                      className="px-4 py-3.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={analyzingId === claim.id}
                        onClick={() => onAnalyzeClaim(claim.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-50"
                      >
                        {analyzingId === claim.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                        )}
                        {claim.risk_score === null ? 'Analyze' : 'Re-verify'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const selectClass =
  'rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none';
