import { useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  FileUp,
  History,
  Loader2,
  Save,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { formatCurrency, formatDateTime } from '../lib/format';
import { api } from '../services/api';
import type {
  ActorRole,
  ClaimBundle,
  ClaimDocument,
  ExtractedFields,
} from '../types/claim';
import { ClaimStatusBadge, RiskPriorityBadge } from './ui/Badges';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { DetailSkeleton } from './ui/Skeleton';
import { useToast } from './ui/toastContext';

interface ClaimDetailModalProps {
  claimId: string | null;
  actorRole: ActorRole;
  onClose: () => void;
  onUpdated: () => void;
}

const EXTRACT_KEYS: Array<{ key: keyof ExtractedFields; label: string }> = [
  { key: 'policyNumber', label: 'Policy Number' },
  { key: 'customerName', label: 'Customer Name' },
  { key: 'vehicleRegistration', label: 'Vehicle Registration' },
  { key: 'invoiceNumber', label: 'Invoice Number' },
  { key: 'invoiceDate', label: 'Invoice Date' },
  { key: 'repairAmount', label: 'Repair Amount ($)' },
  { key: 'policyValidFrom', label: 'Policy Valid From' },
  { key: 'policyValidTo', label: 'Policy Valid To' },
  { key: 'repairCenter', label: 'Repair Center' },
];

type OfficerDecision =
  | 'Approved'
  | 'Rejected'
  | 'Additional Documents Required';

export function ClaimDetailModal({
  claimId,
  actorRole,
  onClose,
  onUpdated,
}: ClaimDetailModalProps) {
  if (!claimId) return null;
  return (
    <ClaimDetailPanel
      key={claimId}
      claimId={claimId}
      actorRole={actorRole}
      onClose={onClose}
      onUpdated={onUpdated}
    />
  );
}

function ClaimDetailPanel({
  claimId,
  actorRole,
  onClose,
  onUpdated,
}: {
  claimId: string;
  actorRole: ActorRole;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const { notify } = useToast();
  const [bundle, setBundle] = useState<ClaimBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [extractingDocId, setExtractingDocId] = useState<number | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [editingDocId, setEditingDocId] = useState<number | null>(null);
  const [editFields, setEditFields] = useState<ExtractedFields>({});
  const [savingDoc, setSavingDoc] = useState(false);

  const [decision, setDecision] = useState<OfficerDecision>('Approved');
  const [comment, setComment] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadBundle = async () => {
    try {
      const data = await api.getClaimBundle(claimId);
      setBundle(data);
      if (data.claim.officer_comment) {
        setComment(data.claim.officer_comment);
      }
    } catch (err) {
      notify({
        type: 'error',
        title: 'Failed to Load Claim',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    api
      .getClaimBundle(claimId)
      .then((data) => {
        if (cancelled) return;
        setBundle(data);
        if (data.claim.officer_comment) {
          setComment(data.claim.officer_comment);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        notify({
          type: 'error',
          title: 'Failed to Load Claim',
          description: err instanceof Error ? err.message : 'Unexpected error',
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [claimId, notify]);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await api.uploadDocument(claimId, file, actorRole);
      setBundle(res.claim_bundle);
      onUpdated();
      notify({
        type: 'success',
        title: 'Document Uploaded',
        description: `${file.name} attached to ${claimId}.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Upload Failed',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleExtract = async (doc: ClaimDocument) => {
    setExtractingDocId(doc.id);
    try {
      await api.extractDocument(claimId, doc.id, actorRole);
      await loadBundle();
      onUpdated();
      notify({
        type: 'success',
        title: 'Gemini Extraction Complete',
        description: `Structured fields extracted from ${doc.file_name}. Review and edit if needed.`,
      });
    } catch (err) {
      await loadBundle();
      notify({
        type: 'error',
        title: 'AI Extraction Error',
        description:
          err instanceof Error
            ? err.message
            : 'Gemini extraction failed. Check GEMINI_API_KEY in backend/.env.',
      });
    } finally {
      setExtractingDocId(null);
    }
  };

  const startEditDoc = (doc: ClaimDocument) => {
    setEditingDocId(doc.id);
    setEditFields({ ...(doc.extracted ?? {}) });
  };

  const handleSaveDoc = async (docId: number) => {
    setSavingDoc(true);
    try {
      const payloadFields: ExtractedFields = { ...editFields };
      if (
        payloadFields.repairAmount !== undefined &&
        payloadFields.repairAmount !== null &&
        String(payloadFields.repairAmount).trim() !== ''
      ) {
        const parsed = Number(payloadFields.repairAmount);
        payloadFields.repairAmount = Number.isFinite(parsed) ? parsed : null;
      } else {
        payloadFields.repairAmount = null;
      }

      const res = await api.updateDocument(
        claimId,
        docId,
        { extracted: payloadFields, processing_status: 'edited' },
        actorRole,
      );
      setBundle(res.claim_bundle);
      setEditingDocId(null);
      onUpdated();
      notify({
        type: 'success',
        title: 'Extracted Fields Saved',
        description: 'Document fields updated. Run verification to refresh checks.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Save Failed',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setSavingDoc(false);
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const updated = await api.verifyClaim(claimId, actorRole);
      setBundle(updated);
      onUpdated();
      notify({
        type: 'success',
        title: 'Verification Completed',
        description: `Risk priority: ${updated.risk?.priority ?? 'Scored'} (${updated.risk?.score ?? 0}/100).`,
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

  const handleRequestReviewConfirm = () => {
    if (!comment.trim()) {
      notify({
        type: 'warning',
        title: 'Comment Required',
        description:
          'Insurance Officers must enter a mandatory comment before recording a decision.',
      });
      return;
    }
    setConfirmOpen(true);
  };

  const handleSubmitReview = async () => {
    setSubmittingReview(true);
    try {
      const updated = await api.reviewClaim(
        claimId,
        { decision, comment: comment.trim() },
        actorRole,
      );
      setBundle(updated);
      setConfirmOpen(false);
      onUpdated();
      notify({
        type: 'success',
        title: `Decision Recorded: ${decision}`,
        description: `Logged under role ${actorRole} in audit trail.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Review Submission Failed',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  const canReview = actorRole === 'Insurance Officer' || actorRole === 'Admin';

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px]"
        onClick={onClose}
      >
        <div
          className="flex h-full w-full max-w-4xl flex-col bg-white shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F172A] px-6 py-4 text-white">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono-num text-sm font-bold">
                  {claimId}
                </span>
                {bundle && <ClaimStatusBadge status={bundle.claim.status} />}
                {bundle?.risk && (
                  <RiskPriorityBadge
                    priority={bundle.risk.priority}
                    score={bundle.risk.score}
                  />
                )}
              </div>
              {bundle && (
                <p className="mt-1 text-xs text-slate-300">
                  {bundle.claim.customer_name} · Policy{' '}
                  {bundle.claim.policy_number} · {bundle.claim.insurance_type}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
              aria-label="Close inspector"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50">
            {loading || !bundle ? (
              <DetailSkeleton />
            ) : (
              <>
                {/* Claim & Policy Summary */}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                      Submitted Claim
                    </h4>
                    <dl className="grid grid-cols-2 gap-3 text-xs">
                      <Item
                        label="Claim Amount"
                        value={formatCurrency(bundle.claim.claim_amount)}
                        mono
                      />
                      <Item
                        label="Incident Date"
                        value={bundle.claim.incident_date}
                      />
                      <Item
                        label="Vehicle Reg."
                        value={bundle.claim.vehicle_registration || 'N/A'}
                        mono
                      />
                      <Item
                        label="Invoice #"
                        value={bundle.claim.invoice_number || 'N/A'}
                        mono
                      />
                      <Item
                        label="Repair Center"
                        value={bundle.claim.repair_center || 'N/A'}
                      />
                      <Item
                        label="Submitted"
                        value={formatDateTime(bundle.claim.submitted_at)}
                      />
                    </dl>
                    <p className="mt-3 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-700">
                      {bundle.claim.incident_description}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                      Matched Policy Record
                    </h4>
                    {bundle.policy ? (
                      <dl className="grid grid-cols-2 gap-3 text-xs">
                        <Item
                          label="Policy #"
                          value={bundle.policy.policy_number}
                          mono
                        />
                        <Item
                          label="Holder"
                          value={bundle.policy.holder_name}
                        />
                        <Item
                          label="Validity"
                          value={`${bundle.policy.valid_from} → ${bundle.policy.valid_to}`}
                          mono
                        />
                        <Item
                          label="Coverage Limit"
                          value={formatCurrency(bundle.policy.coverage_limit)}
                          mono
                        />
                        <Item
                          label="Vehicle Reg."
                          value={bundle.policy.vehicle_registration || 'N/A'}
                          mono
                        />
                        <Item
                          label="Policy Status"
                          value={bundle.policy.status}
                        />
                      </dl>
                    ) : (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                        Policy <span className="font-mono-num font-bold">{bundle.claim.policy_number}</span>{' '}
                        was not found in the <code className="font-mono">policies</code> table.
                      </div>
                    )}
                  </div>
                </div>

                {/* Documents & AI Extraction */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Supporting Documents &amp; Gemini Extraction
                      </h4>
                      <p className="text-xs text-slate-500">
                        Upload PDF, JPG, or PNG files, extract fields with
                        Gemini, and edit before verification
                      </p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800">
                      {uploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileUp className="h-3.5 w-3.5" />
                      )}
                      {uploading ? 'Uploading...' : 'Upload Document'}
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        disabled={uploading}
                        onChange={handleUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {bundle.documents.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                      No documents uploaded for this claim yet.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {bundle.documents.map((doc) => {
                        const isEditing = editingDocId === doc.id;
                        return (
                          <div
                            key={doc.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5">
                                <FileText className="h-4 w-4 text-[#0D9488]" />
                                <div>
                                  <p className="text-xs font-bold text-[#0F172A]">
                                    {doc.file_name}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {doc.file_type} ·{' '}
                                    {Math.round(doc.file_size / 1024)} KB ·
                                    Status: {doc.processing_status}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={extractingDocId === doc.id}
                                  onClick={() => handleExtract(doc)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D9488] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
                                >
                                  {extractingDocId === doc.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Sparkles className="h-3.5 w-3.5" />
                                  )}
                                  Extract with AI
                                </button>
                                {!isEditing && (
                                  <button
                                    type="button"
                                    onClick={() => startEditDoc(doc)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                    Edit Fields
                                  </button>
                                )}
                              </div>
                            </div>

                            {isEditing ? (
                              <div className="mt-4 space-y-3 border-t border-slate-200 pt-3">
                                <div className="grid gap-2.5 sm:grid-cols-3">
                                  {EXTRACT_KEYS.map(({ key, label }) => (
                                    <label key={String(key)} className="space-y-1">
                                      <span className="text-[11px] font-semibold text-slate-600">
                                        {label}
                                      </span>
                                      <input
                                        type={
                                          key === 'repairAmount'
                                            ? 'number'
                                            : 'text'
                                        }
                                        step={
                                          key === 'repairAmount'
                                            ? '0.01'
                                            : undefined
                                        }
                                        value={
                                          editFields[key] === null ||
                                          editFields[key] === undefined
                                            ? ''
                                            : String(editFields[key])
                                        }
                                        onChange={(e) =>
                                          setEditFields((prev) => ({
                                            ...prev,
                                            [key]: e.target.value,
                                          }))
                                        }
                                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
                                      />
                                    </label>
                                  ))}
                                </div>
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingDocId(null)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingDoc}
                                    onClick={() => handleSaveDoc(doc.id)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                                  >
                                    {savingDoc ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Save className="h-3.5 w-3.5" />
                                    )}
                                    Save Fields
                                  </button>
                                </div>
                              </div>
                            ) : (
                              doc.extracted &&
                              Object.keys(doc.extracted).length > 0 && (
                                <div className="mt-3 grid gap-2 border-t border-slate-200 pt-3 sm:grid-cols-3">
                                  {EXTRACT_KEYS.map(({ key, label }) => {
                                    const val = doc.extracted[key];
                                    return (
                                      <div key={String(key)} className="text-xs">
                                        <span className="text-slate-500">
                                          {label}:{' '}
                                        </span>
                                        <span className="font-mono-num font-semibold text-[#0F172A]">
                                          {val !== null &&
                                          val !== undefined &&
                                          val !== ''
                                            ? String(val)
                                            : '—'}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Verification & Risk Analysis */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Verification Checks &amp; Explainable Risk
                      </h4>
                      <p className="text-xs text-slate-500">
                        Deterministic SQLite checks + neutral AI summary
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={verifying}
                      onClick={handleVerify}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-700 disabled:opacity-60"
                    >
                      {verifying ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      )}
                      {verifying ? 'Verifying...' : 'Run Verification'}
                    </button>
                  </div>

                  {bundle.verification?.ai_summary && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                      <p className="text-xs font-bold text-[#0F172A]">
                        Verification Summary
                      </p>
                      <p className="text-xs leading-relaxed text-slate-700">
                        {bundle.verification.ai_summary}
                      </p>
                      {bundle.verification.ai_report && (
                        <pre className="whitespace-pre-wrap pt-2 text-xs text-slate-600 font-sans">
                          {bundle.verification.ai_report}
                        </pre>
                      )}
                    </div>
                  )}

                  {bundle.verification?.duplicate_invoice_detected && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                      <span className="font-bold">Duplicate Invoice Alert: </span>
                      Matches existing claim(s):{' '}
                      <span className="font-mono-num font-bold">
                        {bundle.verification.duplicate_claim_ids.join(', ')}
                      </span>
                    </div>
                  )}

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-700">
                        Deterministic Rule Checks
                      </p>
                      {(bundle.verification?.findings ?? []).map((f, idx) => (
                        <div
                          key={`${f.rule_code}-${idx}`}
                          className="flex items-start gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs"
                        >
                          {f.status === 'passed' ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                          ) : f.status === 'mismatch' ? (
                            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                          ) : (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          )}
                          <div>
                            <p className="font-semibold text-[#0F172A]">
                              {f.check}{' '}
                              <span className="font-mono-num text-[10px] text-slate-400">
                                ({f.rule_code})
                              </span>
                            </p>
                            <p className="text-slate-600">{f.detail}</p>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-700">
                        Risk Indicators ({bundle.risk?.priority ?? 'N/A'} ·{' '}
                        {bundle.risk?.score ?? 0}/100)
                      </p>
                      {(bundle.risk?.indicators ?? []).length === 0 ? (
                        <p className="rounded-xl bg-teal-50 p-3 text-xs text-[#0D9488]">
                          No risk indicators triggered.
                        </p>
                      ) : (
                        (bundle.risk?.indicators ?? []).map((ind, idx) => (
                          <div
                            key={`${ind.rule_code}-${idx}`}
                            className="rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono-num font-bold text-[#0F172A]">
                                {ind.rule_code}
                              </span>
                              <span className="rounded bg-white px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-rose-700 border border-slate-200">
                                +{ind.points} pts
                              </span>
                            </div>
                            <p className="mt-1 text-slate-700">
                              {ind.description}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Officer Decision Panel */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Insurance Officer Decision
                    </h4>
                    <span className="text-xs text-slate-500">
                      Active role:{' '}
                      <span className="font-semibold text-[#0F172A]">
                        {actorRole}
                      </span>
                    </span>
                  </div>

                  {!canReview ? (
                    <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                      Switch your sidebar role to{' '}
                      <span className="font-semibold">Insurance Officer</span>{' '}
                      or <span className="font-semibold">Admin</span> to record
                      a final claim decision.
                    </p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                          Decision
                        </label>
                        <select
                          value={decision}
                          onChange={(e) =>
                            setDecision(e.target.value as OfficerDecision)
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
                        >
                          <option value="Approved">Approved</option>
                          <option value="Rejected">Rejected</option>
                          <option value="Additional Documents Required">
                            Additional Documents Required
                          </option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                          Mandatory Officer Comment*
                        </label>
                        <textarea
                          rows={2}
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                          placeholder="Document your verification rationale..."
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-3 flex justify-end">
                        <button
                          type="button"
                          onClick={handleRequestReviewConfirm}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                        >
                          <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
                          Record Officer Decision
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Audit Trail */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h4 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <History className="h-3.5 w-3.5" />
                    Claim Audit Trail
                  </h4>
                  <div className="space-y-3">
                    {bundle.audit_logs.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-start justify-between gap-4 border-l-2 border-[#0D9488] pl-3"
                      >
                        <div>
                          <p className="text-xs font-bold text-[#0F172A]">
                            {log.action}{' '}
                            <span className="font-normal text-slate-500">
                              ({log.actor_role})
                            </span>
                          </p>
                          {log.details && (
                            <p className="text-xs text-slate-600">
                              {log.details}
                            </p>
                          )}
                        </div>
                        <span className="flex shrink-0 items-center gap-1 text-[11px] text-slate-400">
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

      <ConfirmDialog
        open={confirmOpen}
        title={`Confirm Decision: ${decision}`}
        description={`You are recording "${decision}" for claim ${claimId} as ${actorRole}. This action will be permanently logged in the audit trail.`}
        confirmLabel={`Confirm ${decision}`}
        variant={decision === 'Rejected' ? 'danger' : 'teal'}
        loading={submittingReview}
        onConfirm={handleSubmitReview}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}

function Item({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd
        className={`mt-0.5 font-semibold text-[#0F172A] ${
          mono ? 'font-mono-num' : ''
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
