import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { ClaimCopilotPanel } from '../components/ClaimCopilotPanel';
import { PayoutEstimatorCard } from '../components/PayoutEstimatorCard';
import { ClaimStatusBadge, RiskPriorityBadge } from '../components/ui/Badges';
import { EmptyState } from '../components/ui/EmptyState';
import { DetailSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/toastContext';
import { formatCurrency } from '../lib/format';
import { api } from '../services/api';
import type { ActorRole, Claim, ClaimBundle } from '../types/claim';

interface VerificationPageProps {
  actorRole: ActorRole;
  claims: Claim[];
  onNavigateNewClaim: () => void;
  onDataChanged: () => Promise<void> | void;
}

export function VerificationPage({
  actorRole,
  claims,
  onNavigateNewClaim,
  onDataChanged,
}: VerificationPageProps) {
  const { notify } = useToast();
  const [selectedId, setSelectedId] = useState<string>(
    () => claims[0]?.id ?? '',
  );
  const activeClaimId =
    selectedId && claims.some((c) => c.id === selectedId)
      ? selectedId
      : (claims[0]?.id ?? '');

  const [bundle, setBundle] = useState<ClaimBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (!activeClaimId) return;
    let cancelled = false;
    api
      .getClaimBundle(activeClaimId)
      .then((res) => {
        if (!cancelled) setBundle(res);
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
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeClaimId, notify]);

  const handleRunVerify = async () => {
    if (!activeClaimId) return;
    setVerifying(true);
    try {
      const updated = await api.verifyClaim(activeClaimId, actorRole);
      setBundle(updated);
      await onDataChanged();
      notify({
        type: 'success',
        title: `Verification Complete for ${activeClaimId}`,
        description: `Priority: ${updated.risk?.priority ?? 'Scored'} (${updated.risk?.score ?? 0}/100)`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Verification Failed',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setVerifying(false);
    }
  };

  if (claims.length === 0) {
    return (
      <EmptyState
        icon={<ShieldCheck className="h-6 w-6" />}
        title="No Claims to Verify"
        description="Submit a claim first to run deterministic SQLite checks and generate a neutral Gemini verification report."
        actionLabel="Submit New Claim"
        onAction={onNavigateNewClaim}
      />
    );
  }

  const activeBundle = activeClaimId ? bundle : null;
  const docExtracted = activeBundle?.documents[0]?.extracted ?? {};
  const verif = activeBundle?.verification;

  const comparisonRows = activeBundle
    ? [
        {
          field: 'Policy Number',
          submitted: activeBundle.claim.policy_number,
          document:
            (docExtracted.policyNumber as string | null) ?? 'Not extracted',
          policy: activeBundle.policy?.policy_number ?? 'Not found in policies',
          status: verif?.policy_match ? 'passed' : 'mismatch',
        },
        {
          field: 'Vehicle Registration',
          submitted: activeBundle.claim.vehicle_registration || 'N/A',
          document:
            (docExtracted.vehicleRegistration as string | null) ??
            'Not extracted',
          policy: activeBundle.policy?.vehicle_registration || 'N/A',
          status:
            verif?.vehicle_match === null || verif?.vehicle_match === undefined
              ? 'warning'
              : verif.vehicle_match
                ? 'passed'
                : 'mismatch',
        },
        {
          field: 'Policy Validity Window',
          submitted: `Incident: ${activeBundle.claim.incident_date}`,
          document:
            docExtracted.policyValidFrom && docExtracted.policyValidTo
              ? `${docExtracted.policyValidFrom} → ${docExtracted.policyValidTo}`
              : 'Not extracted',
          policy: activeBundle.policy
            ? `${activeBundle.policy.valid_from} → ${activeBundle.policy.valid_to} (${activeBundle.policy.status})`
            : 'N/A',
          status:
            verif?.policy_validity_check === 'valid' ? 'passed' : 'mismatch',
        },
        {
          field: 'Invoice & Repair Amount',
          submitted: formatCurrency(activeBundle.claim.claim_amount),
          document:
            docExtracted.repairAmount !== undefined &&
            docExtracted.repairAmount !== null
              ? formatCurrency(Number(docExtracted.repairAmount))
              : 'Not extracted',
          policy: activeBundle.policy
            ? `Limit: ${formatCurrency(activeBundle.policy.coverage_limit)}`
            : 'N/A',
          status:
            verif?.invoice_amount_match === null ||
            verif?.invoice_amount_match === undefined
              ? 'warning'
              : verif.invoice_amount_match
                ? 'passed'
                : 'mismatch',
        },
        {
          field: 'Supporting Documents',
          submitted: `${activeBundle.documents.length} file(s) uploaded`,
          document:
            activeBundle.documents.map((d) => d.file_name).join(', ') || 'None',
          policy: 'Expected: repair_invoice, damage_photo',
          status:
            (verif?.missing_documents?.length ?? 0) === 0
              ? 'passed'
              : 'warning',
        },
        {
          field: 'Duplicate Invoice Check',
          submitted: activeBundle.claim.invoice_number || 'No invoice #',
          document:
            (docExtracted.invoiceNumber as string | null) ?? 'Not extracted',
          policy: verif?.duplicate_invoice_detected
            ? `Conflicts: ${verif.duplicate_claim_ids.join(', ')}`
            : 'No conflicting claims',
          status: verif?.duplicate_invoice_detected ? 'mismatch' : 'passed',
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-bold text-[#0F172A]">
            Inspect Claim:
          </label>
          <select
            value={activeClaimId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
          >
            {claims.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id} — {c.customer_name} ({c.policy_number})
              </option>
            ))}
          </select>
          {activeBundle && (
            <>
              <ClaimStatusBadge status={activeBundle.claim.status} />
              {activeBundle.risk && (
                <RiskPriorityBadge
                  priority={activeBundle.risk.priority}
                  score={activeBundle.risk.score}
                />
              )}
            </>
          )}
        </div>

        <button
          type="button"
          disabled={verifying || !activeClaimId}
          onClick={handleRunVerify}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-700 disabled:opacity-60"
        >
          {verifying ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}
          {verifying ? 'Running Verification...' : 'Run Verification'}
        </button>
      </div>

      {loading || !activeBundle ? (
        <DetailSkeleton />
      ) : (
        <>
          {/* Side-by-side Comparison Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-bold text-[#0F172A]">
                Side-by-Side Verification Comparison
              </h3>
              <p className="text-xs text-slate-500">
                Comparing Submitted Claim vs Extracted Document vs Policy Record
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Verification Check</th>
                    <th className="px-4 py-3">Submitted Value</th>
                    <th className="px-4 py-3">Document Value</th>
                    <th className="px-4 py-3">Policy / SQLite Record</th>
                    <th className="px-4 py-3">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {comparisonRows.map((row) => (
                    <tr key={row.field} className="hover:bg-slate-50">
                      <td className="px-4 py-3.5 font-bold text-[#0F172A]">
                        {row.field}
                      </td>
                      <td className="font-mono-num px-4 py-3.5 text-slate-700">
                        {row.submitted}
                      </td>
                      <td className="font-mono-num px-4 py-3.5 text-slate-700">
                        {row.document}
                      </td>
                      <td className="font-mono-num px-4 py-3.5 text-slate-700">
                        {row.policy}
                      </td>
                      <td className="px-4 py-3.5">
                        {row.status === 'passed' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#0D9488]">
                            <CheckCircle2 className="h-4 w-4" />
                            Match
                          </span>
                        ) : row.status === 'mismatch' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
                            <XCircle className="h-4 w-4" />
                            Mismatch
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                            <AlertTriangle className="h-4 w-4" />
                            Review
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Gemini Summary & Report */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Neutral Verification Summary &amp; Report
            </h3>
            {verif?.ai_summary ? (
              <>
                <p className="rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-[#0F172A]">
                  {verif.ai_summary}
                </p>
                {verif.ai_report && (
                  <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 font-sans text-xs leading-relaxed text-slate-700">
                    {verif.ai_report}
                  </pre>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-500">
                Click &ldquo;Run Verification&rdquo; to generate the AI summary
                and report.
              </p>
            )}
          </div>
          {/* Payout & Deductible Estimator */}
          <PayoutEstimatorCard
            claimAmount={activeBundle.claim.claim_amount}
            coverageLimit={activeBundle.policy?.coverage_limit}
          />

          {/* AI Officer Copilot */}
          <ClaimCopilotPanel
            key={activeClaimId}
            claimId={activeClaimId}
            actorRole={actorRole}
          />
        </>
      )}
    </div>
  );
}
