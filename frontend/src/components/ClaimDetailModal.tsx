import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Loader2,
  Save,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, formatDateTime } from '../lib/format';
import type { AuditLog, Claim, ClaimStatus } from '../types/claim';
import {
  RiskBadge,
  RiskScoreMeter,
  StatusBadge,
  VerdictBadge,
} from './StatusBadges';

interface ClaimDetailModalProps {
  claimId: number | null;
  onClose: () => void;
  onClaimUpdated: (claim: Claim) => void;
  onClaimDeleted: (claimId: number) => void;
}

const STATUS_OPTIONS: Array<{ value: ClaimStatus; label: string }> = [
  { value: 'pending', label: 'Pending' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'verified', label: 'Verified' },
  { value: 'flagged', label: 'Flagged' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];

export function ClaimDetailModal({
  claimId,
  onClose,
  onClaimUpdated,
  onClaimDeleted,
}: ClaimDetailModalProps) {
  if (claimId === null) return null;
  return (
    <ClaimDetailPanel
      key={claimId}
      claimId={claimId}
      onClose={onClose}
      onClaimUpdated={onClaimUpdated}
      onClaimDeleted={onClaimDeleted}
    />
  );
}

function ClaimDetailPanel({
  claimId,
  onClose,
  onClaimUpdated,
  onClaimDeleted,
}: {
  claimId: number;
  onClose: () => void;
  onClaimUpdated: (claim: Claim) => void;
  onClaimDeleted: (claimId: number) => void;
}) {
  const [claim, setClaim] = useState<Claim | null>(null);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [statusInput, setStatusInput] = useState<ClaimStatus>('pending');
  const [notesInput, setNotesInput] = useState('');

  useEffect(() => {
    let cancelled = false;

    api
      .getClaim(claimId)
      .then((res) => {
        if (cancelled) return;
        setClaim(res.claim);
        setLogs(res.audit_logs);
        setStatusInput(res.claim.status);
        setNotesInput(res.claim.reviewer_notes ?? '');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load claim');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [claimId]);

  const handleAnalyze = async () => {
    if (!claim) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await api.analyzeClaim(claim.id);
      setClaim(res.claim);
      setLogs(res.audit_logs);
      setStatusInput(res.claim.status);
      onClaimUpdated(res.claim);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveDecision = async () => {
    if (!claim) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateClaim(claim.id, {
        status: statusInput,
        reviewer_notes: notesInput,
      });
      setClaim(res.claim);
      setLogs(res.audit_logs);
      onClaimUpdated(res.claim);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!claim) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteClaim(claim.id);
      onClaimDeleted(claim.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete claim');
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono-num text-sm font-bold text-slate-900">
                {claim?.claim_number ?? `Claim #${claimId}`}
              </span>
              {claim && <StatusBadge status={claim.status} />}
              {claim && <RiskBadge level={claim.risk_level} />}
            </div>
            {claim && (
              <p className="mt-0.5 text-xs text-slate-500">
                Policy {claim.policy_number} · {claim.claimant_name} ·{' '}
                {claim.claim_type}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close claim inspector"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {loading || !claim ? (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading claim inspection report...
            </div>
          ) : (
            <>
              {/* AI Verification Summary Card */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      AI Verification &amp; Risk Assessment
                    </span>
                    <div className="mt-1.5 flex flex-wrap items-center gap-4">
                      <RiskScoreMeter score={claim.risk_score} />
                      <VerdictBadge verdict={claim.verification_verdict} />
                      {claim.analysis_source && (
                        <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
                          Source: {claim.analysis_source}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={handleAnalyze}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {analyzing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {claim.risk_score === null
                      ? 'Run AI Verification'
                      : 'Re-run Analysis'}
                  </button>
                </div>

                {claim.ai_summary ? (
                  <div className="mt-4 space-y-3">
                    <p className="text-sm leading-relaxed text-slate-800">
                      {claim.ai_summary}
                    </p>
                    {claim.recommended_action && (
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-950">
                        <span className="font-semibold">Recommended Action: </span>
                        {claim.recommended_action}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-slate-500">
                    This claim has not been analyzed yet. Click &ldquo;Run AI
                    Verification&rdquo; to evaluate policy consistency,
                    financial anomalies, and fraud indicators.
                  </p>
                )}
              </div>

              {/* Verification Checks & Risk Factors */}
              {(claim.verification_checks.length > 0 ||
                claim.risk_factors.length > 0) && (
                <div className="grid gap-5 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Verification Checks
                    </h4>
                    <div className="space-y-2.5">
                      {claim.verification_checks.map((chk, idx) => (
                        <div
                          key={`${chk.check_name}-${idx}`}
                          className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-2.5"
                        >
                          {chk.status === 'passed' ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          ) : chk.status === 'failed' ? (
                            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                          ) : (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          )}
                          <div>
                            <p className="text-xs font-semibold text-slate-800">
                              {chk.check_name}
                            </p>
                            <p className="text-xs text-slate-600">{chk.notes}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Detected Risk Factors
                    </h4>
                    {claim.risk_factors.length === 0 ? (
                      <p className="rounded-xl bg-emerald-50/70 p-3 text-xs text-emerald-800">
                        No elevated fraud or anomaly indicators flagged.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {claim.risk_factors.map((rf, idx) => (
                          <div
                            key={`${rf.factor}-${idx}`}
                            className="rounded-xl border border-slate-100 bg-slate-50 p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                                <AlertOctagon className="h-3.5 w-3.5 text-orange-600" />
                                {rf.factor}
                              </span>
                              <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 border border-slate-200">
                                {rf.severity}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-600">
                              {rf.detail}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Claim & Policy Metadata */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Submitted Claim Record
                </h4>
                <div className="grid gap-3 text-sm sm:grid-cols-3">
                  <MetaItem
                    label="Claimed Amount"
                    value={formatCurrency(claim.claimed_amount)}
                    mono
                  />
                  <MetaItem
                    label="Coverage Limit"
                    value={
                      claim.policy_coverage_limit !== null
                        ? formatCurrency(claim.policy_coverage_limit)
                        : 'Not specified'
                    }
                    mono
                  />
                  <MetaItem
                    label="Prior Claims"
                    value={String(claim.prior_claims_count)}
                    mono
                  />
                  <MetaItem label="Incident Date" value={claim.incident_date} />
                  <MetaItem label="Reported Date" value={claim.reported_date} />
                  <MetaItem
                    label="Policy Start"
                    value={claim.policy_start_date || 'Not specified'}
                  />
                  <MetaItem
                    label="Location"
                    value={claim.incident_location || 'Not specified'}
                  />
                  <MetaItem
                    label="Email"
                    value={claim.claimant_email || 'Not provided'}
                  />
                  <MetaItem
                    label="Phone"
                    value={claim.claimant_phone || 'Not provided'}
                  />
                </div>

                <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      Incident Description
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                      {claim.incident_description}
                    </p>
                  </div>
                  {claim.supporting_evidence && (
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        Supporting Evidence Summary
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                        {claim.supporting_evidence}
                      </p>
                    </div>
                  )}
                  {(claim.document_filename || claim.document_content) && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <FileText className="h-3.5 w-3.5" />
                        {claim.document_filename || 'Attached Document Text'}
                      </div>
                      {claim.document_content && (
                        <pre className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap font-mono text-xs text-slate-600">
                          {claim.document_content}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Adjuster Decision Controls */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Adjuster Decision &amp; Notes
                </h4>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Claim Status
                    </label>
                    <select
                      value={statusInput}
                      onChange={(e) =>
                        setStatusInput(e.target.value as ClaimStatus)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Reviewer Notes
                    </label>
                    <textarea
                      rows={2}
                      value={notesInput}
                      onChange={(e) => setNotesInput(e.target.value)}
                      placeholder="Add adjuster verification notes or SIU referral details..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  {confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-rose-700">
                        Delete this claim permanently?
                      </span>
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={handleDelete}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        {deleting ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Claim
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveDecision}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    Save Decision
                  </button>
                </div>
              </div>

              {/* Audit Log */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h4 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <History className="h-3.5 w-3.5" />
                  Audit Trail
                </h4>
                {logs.length === 0 ? (
                  <p className="text-xs text-slate-500">No audit entries yet.</p>
                ) : (
                  <div className="space-y-3">
                    {logs.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-start justify-between gap-4 border-l-2 border-indigo-200 pl-3"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-800">
                            {entry.action}
                          </p>
                          {entry.details && (
                            <p className="text-xs text-slate-600">
                              {entry.details}
                            </p>
                          )}
                        </div>
                        <span className="flex shrink-0 items-center gap-1 text-[11px] text-slate-400">
                          <Clock className="h-3 w-3" />
                          {formatDateTime(entry.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function MetaItem({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-xl bg-slate-50 p-2.5">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p
        className={`mt-0.5 text-xs font-semibold text-slate-900 ${
          mono ? 'font-mono-num' : ''
        }`}
      >
        {value}
      </p>
    </div>
  );
}
