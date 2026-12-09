import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  Clock,
  FileWarning,
  Filter,
  History,
  Search,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { ClaimCopilotPanel } from '../components/ClaimCopilotPanel';
import { PayoutEstimatorCard } from '../components/PayoutEstimatorCard';
import { ClaimStatusBadge, RiskPriorityBadge } from '../components/ui/Badges';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { DetailSkeleton, TableSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/toastContext';
import { formatCurrency, formatDateTime } from '../lib/format';
import { api } from '../services/api';
import type { ActorRole, Claim, ClaimBundle } from '../types/claim';

interface OfficerReviewPageProps {
  actorRole: ActorRole;
  claims: Claim[];
  loading: boolean;
  onDataChanged: () => Promise<void> | void;
}

type SortKey = 'id' | 'claim_amount' | 'risk_score' | 'submitted_at';
type OfficerDecision =
  | 'Approved'
  | 'Rejected'
  | 'Additional Documents Required';

export function OfficerReviewPage({
  actorRole,
  claims,
  loading,
  onDataChanged,
}: OfficerReviewPageProps) {
  const { notify } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('submitted_at');
  const [sortAsc, setSortAsc] = useState(false);

  const [drawerClaimId, setDrawerClaimId] = useState<string | null>(null);
  const [bundle, setBundle] = useState<ClaimBundle | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  const [comment, setComment] = useState('');
  const [pendingDecision, setPendingDecision] =
    useState<OfficerDecision | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!drawerClaimId) return;
    let cancelled = false;
    api
      .getClaimBundle(drawerClaimId)
      .then((res) => {
        if (cancelled) return;
        setBundle(res);
        setComment(res.claim.officer_comment ?? '');
      })
      .catch((err) => {
        if (!cancelled) {
          notify({
            type: 'error',
            title: 'Failed to Load Claim',
            description: err instanceof Error ? err.message : 'Unexpected error',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setDrawerLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [drawerClaimId, notify]);

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = claims.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && c.risk_priority !== priorityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.customer_name.toLowerCase().includes(q) ||
        c.policy_number.toLowerCase().includes(q) ||
        (c.invoice_number ?? '').toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'claim_amount') {
        cmp = a.claim_amount - b.claim_amount;
      } else if (sortKey === 'risk_score') {
        cmp = (a.risk_score ?? 0) - (b.risk_score ?? 0);
      } else if (sortKey === 'id') {
        cmp = a.id.localeCompare(b.id);
      } else {
        cmp = (a.submitted_at || '').localeCompare(b.submitted_at || '');
      }
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [claims, search, statusFilter, priorityFilter, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const openDrawer = (claimId: string) => {
    setDrawerLoading(true);
    setDrawerClaimId(claimId);
  };

  const isOfficer = actorRole === 'Insurance Officer';

  const requestDecision = (decision: OfficerDecision) => {
    if (!isOfficer) {
      notify({
        type: 'warning',
        title: 'Officer Mode Required',
        description:
          'Switch the sidebar role to Insurance Officer to record decisions.',
      });
      return;
    }
    if (!comment.trim()) {
      notify({
        type: 'warning',
        title: 'Comment Mandatory',
        description:
          'Enter an officer review comment before submitting your decision.',
      });
      return;
    }
    setPendingDecision(decision);
  };

  const confirmDecision = async () => {
    if (!drawerClaimId || !pendingDecision) return;
    setSubmitting(true);
    try {
      const updated = await api.reviewClaim(
        drawerClaimId,
        { decision: pendingDecision, comment: comment.trim() },
        actorRole,
      );
      setBundle(updated);
      setPendingDecision(null);
      await onDataChanged();
      notify({
        type: 'success',
        title: `Claim ${drawerClaimId} Updated`,
        description: `Recorded decision: ${pendingDecision}`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Decision Failed',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {!isOfficer && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Viewing in <span className="font-bold">{actorRole}</span> mode.
            Approval, Rejection, and Additional Document requests are restricted
            to <span className="font-bold">Insurance Officer</span> mode.
          </span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search claims by ID, customer, policy #, or invoice..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-slate-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={selectClass}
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
            onChange={(e) => setPriorityFilter(e.target.value)}
            className={selectClass}
          >
            <option value="all">All Priorities</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
          </select>
        </div>
      </div>

      {loading && claims.length === 0 ? (
        <TableSkeleton rows={5} />
      ) : filteredAndSorted.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6" />}
          title="No Claims in Review Queue"
          description="No claims match your current search or filter criteria."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('id')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Claim ID <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Customer / Policy</th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('claim_amount')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Amount <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('risk_score')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Priority <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('submitted_at')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                    >
                      Submitted <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAndSorted.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => openDrawer(c.id)}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="font-mono-num px-4 py-3 text-xs font-bold text-[#0F172A]">
                      {c.id}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#0F172A]">
                        {c.customer_name}
                      </div>
                      <div className="font-mono-num text-xs text-slate-500">
                        {c.policy_number}
                      </div>
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right font-semibold text-[#0F172A]">
                      {formatCurrency(c.claim_amount)}
                    </td>
                    <td className="px-4 py-3">
                      <RiskPriorityBadge
                        priority={c.risk_priority}
                        score={c.risk_score}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <ClaimStatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-500">
                      {formatDateTime(c.submitted_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Officer Detail Drawer */}
      {drawerClaimId && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px]"
          onClick={() => setDrawerClaimId(null)}
        >
          <div
            className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F172A] px-6 py-4 text-white">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-sm font-bold">
                    {drawerClaimId}
                  </span>
                  {bundle && <ClaimStatusBadge status={bundle.claim.status} />}
                  {bundle?.risk && (
                    <RiskPriorityBadge
                      priority={bundle.risk.priority}
                      score={bundle.risk.score}
                    />
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-300">
                  Officer Review Drawer
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerClaimId(null)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-slate-50 p-6 space-y-5">
              {drawerLoading || !bundle ? (
                <DetailSkeleton />
              ) : (
                <>
                  {/* Documents */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                      Documents ({bundle.documents.length})
                    </h4>
                    {bundle.documents.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No documents attached.
                      </p>
                    ) : (
                      <ul className="space-y-1.5 text-xs">
                        {bundle.documents.map((d) => (
                          <li
                            key={d.id}
                            className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
                          >
                            <span className="font-semibold text-[#0F172A]">
                              {d.file_name}
                            </span>
                            <span className="text-slate-500">
                              {d.processing_status}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* AI Findings */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Verification Findings
                    </h4>
                    {bundle.verification?.ai_summary && (
                      <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                        {bundle.verification.ai_summary}
                      </p>
                    )}
                    <div className="space-y-1.5">
                      {(bundle.verification?.findings ?? []).map((f, idx) => (
                        <div
                          key={`${f.rule_code}-${idx}`}
                          className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs"
                        >
                          <span className="font-bold text-[#0F172A]">
                            {f.check}:{' '}
                          </span>
                          <span className="text-slate-600">{f.detail}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Payout & Deductible Estimator */}
                  <PayoutEstimatorCard
                    claimAmount={bundle.claim.claim_amount}
                    coverageLimit={bundle.policy?.coverage_limit}
                  />

                  {/* Decision Controls */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Officer Decision (Restricted to Insurance Officer)
                    </h4>
                    <textarea
                      rows={3}
                      disabled={!isOfficer}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Mandatory officer review comment..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none disabled:opacity-60"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!isOfficer}
                        onClick={() => requestDecision('Approved')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={!isOfficer}
                        onClick={() =>
                          requestDecision('Additional Documents Required')
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-50"
                      >
                        <FileWarning className="h-3.5 w-3.5" />
                        Request Additional Documents
                      </button>
                      <button
                        type="button"
                        disabled={!isOfficer}
                        onClick={() => requestDecision('Rejected')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>

                  {/* AI Officer Copilot */}
                  <ClaimCopilotPanel
                    key={drawerClaimId}
                    claimId={drawerClaimId}
                    actorRole={actorRole}
                  />

                  {/* Audit History */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <History className="h-3.5 w-3.5" />
                      Audit History
                    </h4>
                    <div className="space-y-2">
                      {bundle.audit_logs.map((log) => (
                        <div
                          key={log.id}
                          className="flex items-start justify-between gap-2 border-l-2 border-[#0D9488] pl-2.5 text-xs"
                        >
                          <div>
                            <p className="font-bold text-[#0F172A]">
                              {log.action} ({log.actor_role})
                            </p>
                            <p className="text-slate-600">{log.details}</p>
                          </div>
                          <span className="flex shrink-0 items-center gap-1 text-[10px] text-slate-400">
                            <Clock className="h-3 w-3" />
                            {formatDateTime(log.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDecision !== null}
        title={`Confirm ${pendingDecision ?? ''}`}
        description={`Record "${pendingDecision ?? ''}" for claim ${drawerClaimId ?? ''} with your review comment? This is logged permanently in audit_logs.`}
        confirmLabel={`Confirm ${pendingDecision ?? ''}`}
        variant={pendingDecision === 'Rejected' ? 'danger' : 'teal'}
        loading={submitting}
        onConfirm={confirmDecision}
        onCancel={() => setPendingDecision(null)}
      />
    </div>
  );
}

const selectClass =
  'rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none';
