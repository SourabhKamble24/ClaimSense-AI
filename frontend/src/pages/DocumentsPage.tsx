import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Save,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { DetailSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/toastContext';
import { api } from '../services/api';
import type {
  ActorRole,
  Claim,
  ClaimBundle,
  ClaimDocument,
  ExtractedFields,
} from '../types/claim';

interface DocumentsPageProps {
  actorRole: ActorRole;
  claims: Claim[];
  onNavigateNewClaim: () => void;
  onDataChanged: () => Promise<void> | void;
}

const EXTRACT_FORM_FIELDS: Array<{
  key: keyof ExtractedFields;
  label: string;
  type?: 'text' | 'number' | 'date';
}> = [
    { key: 'policyNumber', label: 'Policy Number' },
    { key: 'customerName', label: 'Customer Name' },
    { key: 'vehicleRegistration', label: 'Vehicle Registration' },
    { key: 'invoiceNumber', label: 'Invoice Number' },
    { key: 'invoiceDate', label: 'Invoice Date', type: 'date' },
    { key: 'repairAmount', label: 'Repair Amount ($)', type: 'number' },
    { key: 'policyValidFrom', label: 'Policy Valid From', type: 'date' },
    { key: 'policyValidTo', label: 'Policy Valid To', type: 'date' },
    { key: 'repairCenter', label: 'Repair Center' },
  ];

export function DocumentsPage({
  actorRole,
  claims,
  onNavigateNewClaim,
  onDataChanged,
}: DocumentsPageProps) {
  const { notify } = useToast();

  const [selectedClaimId, setSelectedClaimId] = useState<string>(
    () => claims[0]?.id ?? '',
  );
  const activeClaimId =
    selectedClaimId && claims.some((c) => c.id === selectedClaimId)
      ? selectedClaimId
      : (claims[0]?.id ?? '');

  const [bundle, setBundle] = useState<ClaimBundle | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);
  const [loadingBundle, setLoadingBundle] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [inspectingPhoto, setInspectingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const [formFields, setFormFields] = useState<ExtractedFields>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeClaimId) {
      return;
    }

    let cancelled = false;
    api
      .getClaimBundle(activeClaimId)
      .then((res) => {
        if (cancelled) return;
        setBundle(res);
        const firstDoc = res.documents[0] ?? null;
        setSelectedDocId(firstDoc?.id ?? null);
        setFormFields({ ...(firstDoc?.extracted ?? {}) });
      })
      .catch((err) => {
        if (cancelled) return;
        notify({
          type: 'error',
          title: 'Failed to Load Claim Documents',
          description: err instanceof Error ? err.message : 'Unexpected error',
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingBundle(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeClaimId, notify]);

  const activeBundle = activeClaimId ? bundle : null;

  const activeDoc: ClaimDocument | null =
    activeBundle?.documents.find((d) => d.id === selectedDocId) ??
    activeBundle?.documents[0] ??
    null;

  const handleSelectDoc = (doc: ClaimDocument) => {
    setSelectedDocId(doc.id);
    setFormFields({ ...(doc.extracted ?? {}) });
    setFormError(null);
  };

  const reloadBundle = async (preferDocId?: number) => {
    if (!activeClaimId) return;
    const res = await api.getClaimBundle(activeClaimId);
    setBundle(res);
    const target =
      res.documents.find((d) => d.id === preferDocId) ??
      res.documents[res.documents.length - 1] ??
      null;
    setSelectedDocId(target?.id ?? null);
    setFormFields({ ...(target?.extracted ?? {}) });
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!activeClaimId || files.length === 0) return;

    setUploading(true);
    try {
      let lastDocId: number | undefined;
      for (const file of files) {
        const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
        if (!['pdf', 'jpg', 'jpeg', 'png'].includes(ext)) {
          notify({
            type: 'error',
            title: `Unsupported File: ${file.name}`,
            description: 'Only PDF, JPG, and PNG documents are supported.',
          });
          continue;
        }
        const res = await api.uploadDocument(activeClaimId, file, actorRole);
        lastDocId = res.document.id;
      }
      await reloadBundle(lastDocId);
      await onDataChanged();
      notify({
        type: 'success',
        title: 'Document(s) Uploaded',
        description: `Attached to claim ${activeClaimId}.`,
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

  const handleExtract = async () => {
    if (!activeClaimId || !activeDoc) return;
    setExtracting(true);
    try {
      const res = await api.extractDocument(
        activeClaimId,
        activeDoc.id,
        actorRole,
      );
      await reloadBundle(activeDoc.id);
      setFormFields({ ...(res.extracted ?? {}) });
      await onDataChanged();
      notify({
        type: 'success',
        title: 'Gemini AI Extraction Complete',
        description: 'Review and edit the extracted fields below before saving.',
      });
    } catch (err) {
      await reloadBundle(activeDoc.id);
      notify({
        type: 'error',
        title: 'Gemini Extraction Error',
        description:
          err instanceof Error
            ? err.message
            : 'Check GEMINI_API_KEY in backend/.env.',
      });
    } finally {
      setExtracting(false);
    }
  };

  const handleInspectPhoto = async () => {
    if (!activeClaimId || !activeDoc) return;
    setInspectingPhoto(true);
    try {
      const res = await api.inspectDamagePhoto(
        activeClaimId,
        activeDoc.id,
        actorRole,
      );
      await reloadBundle(activeDoc.id);
      await onDataChanged();
      notify({
        type: 'success',
        title: `Damage Photo Inspected (${res.inspection.severity})`,
        description: res.inspection.visibleDamage,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Photo Inspection Failed',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setInspectingPhoto(false);
    }
  };

  const handleSaveExtracted = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeClaimId || !activeDoc) return;
    setFormError(null);

    const payloadFields: ExtractedFields = { ...formFields };
    if (
      payloadFields.repairAmount !== undefined &&
      payloadFields.repairAmount !== null &&
      String(payloadFields.repairAmount).trim() !== ''
    ) {
      const parsed = Number(payloadFields.repairAmount);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setFormError('Repair Amount must be a valid non-negative number.');
        return;
      }
      payloadFields.repairAmount = parsed;
    } else {
      payloadFields.repairAmount = null;
    }

    setSaving(true);
    try {
      await api.updateDocument(
        activeClaimId,
        activeDoc.id,
        { extracted: payloadFields, processing_status: 'edited' },
        actorRole,
      );
      await reloadBundle(activeDoc.id);
      await onDataChanged();
      notify({
        type: 'success',
        title: 'Corrected Fields Saved',
        description: `Saved to SQLite for ${activeDoc.file_name}.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Failed to Save Fields',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyClaim = async () => {
    if (!activeClaimId) return;
    setVerifying(true);
    try {
      const updated = await api.verifyClaim(activeClaimId, actorRole);
      setBundle(updated);
      await onDataChanged();
      notify({
        type: 'success',
        title: 'Claim Re-Verified',
        description: `Risk Priority: ${updated.risk?.priority ?? 'Scored'} (${updated.risk?.score ?? 0}/100).`,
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
        icon={<FileText className="h-6 w-6" />}
        title="No Claims Available for Document Extraction"
        description="Submit a claim first so you can upload PDF, JPG, or PNG documents and run Gemini AI extraction."
        actionLabel="Submit New Claim"
        onAction={onNavigateNewClaim}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Claim Selector & Upload Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-bold text-[#0F172A]">
            Select Claim:
          </label>
          <select
            value={activeClaimId}
            onChange={(e) => setSelectedClaimId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
          >
            {claims.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id} — {c.customer_name} ({c.policy_number})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800">
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileUp className="h-4 w-4 text-[#0D9488]" />
            )}
            {uploading ? 'Uploading...' : 'Upload PDF / JPG / PNG'}
            <input
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png"
              disabled={uploading}
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          <button
            type="button"
            disabled={verifying || !activeClaimId}
            onClick={handleVerifyClaim}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#0D9488] bg-teal-50 px-3.5 py-2 text-xs font-semibold text-[#0D9488] transition hover:bg-teal-100 disabled:opacity-50"
          >
            {verifying ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" />
            )}
            Re-run Verification
          </button>
        </div>
      </div>

      {loadingBundle ? (
        <DetailSkeleton />
      ) : !activeBundle || activeBundle.documents.length === 0 ? (
        <EmptyState
          icon={<FileUp className="h-6 w-6" />}
          title={`No Documents Uploaded for ${activeClaimId}`}
          description="Upload a repair invoice, cost estimate, or damage photo (PDF, JPG, PNG) to preview it and extract structured fields with Gemini AI."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Document List + Preview */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                Uploaded Documents ({activeBundle.documents.length})
              </h3>
              <div className="space-y-2">
                {activeBundle.documents.map((doc) => {
                  const selected = doc.id === activeDoc?.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleSelectDoc(doc)}
                      className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-xs transition ${selected
                          ? 'border-[#0D9488] bg-teal-50/70'
                          : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                        }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#0F172A]">
                          {doc.file_name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Upload: {doc.upload_status} · Processing:{' '}
                          <span className="font-semibold text-[#0D9488]">
                            {doc.processing_status}
                          </span>
                        </p>
                      </div>
                      {selected && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D9488]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeDoc && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Document Preview
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeDoc.file_type.startsWith('image/') && (
                      <button
                        type="button"
                        disabled={inspectingPhoto}
                        onClick={handleInspectPhoto}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                      >
                        {inspectingPhoto ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Camera className="h-3.5 w-3.5 text-[#0D9488]" />
                        )}
                        {inspectingPhoto
                          ? 'Inspecting...'
                          : 'Inspect Damage Photo'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={extracting}
                      onClick={handleExtract}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-60"
                    >
                      {extracting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {extracting ? 'Extracting...' : 'Extract with Gemini AI'}
                    </button>
                  </div>
                </div>

                {activeDoc.file_type.startsWith('image/') ? (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                    <img
                      src={activeDoc.file_path_or_base64}
                      alt={activeDoc.file_name}
                      className="max-h-80 w-full object-contain"
                    />
                  </div>
                ) : activeDoc.file_type === 'application/pdf' ? (
                  <iframe
                    title={activeDoc.file_name}
                    src={activeDoc.file_path_or_base64}
                    className="h-80 w-full rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500">
                    Preview unavailable for {activeDoc.file_type}.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Structured JSON Output & Editable Form */}
          <div className="space-y-4 lg:col-span-7">
            {activeDoc && (
              <>
                <form
                  onSubmit={handleSaveExtracted}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Extracted Fields Editor
                      </h3>
                      <p className="text-xs text-slate-500">
                        Review AI-extracted fields and save corrections to
                        SQLite
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                    >
                      {saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5 text-[#0D9488]" />
                      )}
                      {saving ? 'Saving...' : 'Save Corrected Fields'}
                    </button>
                  </div>

                  {formError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {formError}
                    </div>
                  )}

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    {EXTRACT_FORM_FIELDS.map(({ key, label, type }) => (
                      <label key={String(key)} className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">
                          {label}
                        </span>
                        <input
                          type={type ?? 'text'}
                          step={type === 'number' ? '0.01' : undefined}
                          value={
                            formFields[key] === null ||
                              formFields[key] === undefined
                              ? ''
                              : String(formFields[key])
                          }
                          onChange={(e) =>
                            setFormFields((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          placeholder="—"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                </form>

                {activeDoc.extracted?.damageInspection && (
                  <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-5 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                        <Camera className="h-4 w-4 text-[#0D9488]" />
                        AI Damage Photo Inspection
                      </h3>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-bold text-[#0F172A]">
                          Severity: {activeDoc.extracted.damageInspection.severity}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            activeDoc.extracted.damageInspection
                              .matchesDescription === true
                              ? 'bg-teal-100 text-[#0D9488]'
                              : activeDoc.extracted.damageInspection
                                    .matchesDescription === false
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {activeDoc.extracted.damageInspection
                            .matchesDescription === true
                            ? 'Matches Description'
                            : activeDoc.extracted.damageInspection
                                  .matchesDescription === false
                              ? 'Mismatch Review'
                              : 'Unclear Match'}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[#0F172A]">
                      {activeDoc.extracted.damageInspection.visibleDamage}
                    </p>
                    {activeDoc.extracted.damageInspection.affectedParts.length >
                      0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {activeDoc.extracted.damageInspection.affectedParts.map(
                          (part) => (
                            <span
                              key={part}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A]"
                            >
                              {part}
                            </span>
                          ),
                        )}
                      </div>
                    )}
                    <p className="text-xs text-slate-600">
                      {activeDoc.extracted.damageInspection.consistencyNote}
                    </p>
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Structured JSON Output
                  </h3>
                  <pre className="max-h-60 overflow-auto rounded-xl bg-[#0F172A] p-4 font-mono text-xs text-teal-300">
                    {JSON.stringify(activeDoc.extracted ?? {}, null, 2)}
                  </pre>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
