import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AuditLog, Claim } from '../types/claim';

interface SubmitClaimViewProps {
  geminiConfigured: boolean;
  onClaimCreated: (claim: Claim, logs: AuditLog[]) => void;
  onCancel: () => void;
}

const CLAIM_TYPES = [
  'Auto',
  'Health',
  'Property',
  'Travel',
  'Life',
  'Commercial',
];

export function SubmitClaimView({
  geminiConfigured,
  onClaimCreated,
  onCancel,
}: SubmitClaimViewProps) {
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const [policyNumber, setPolicyNumber] = useState('');
  const [claimantName, setClaimantName] = useState('');
  const [claimantEmail, setClaimantEmail] = useState('');
  const [claimantPhone, setClaimantPhone] = useState('');
  const [claimType, setClaimType] = useState('Auto');
  const [incidentDate, setIncidentDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [reportedDate, setReportedDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [incidentLocation, setIncidentLocation] = useState('');
  const [claimedAmount, setClaimedAmount] = useState('');
  const [policyCoverageLimit, setPolicyCoverageLimit] = useState('');
  const [policyStartDate, setPolicyStartDate] = useState('');
  const [priorClaimsCount, setPriorClaimsCount] = useState('0');
  const [incidentDescription, setIncidentDescription] = useState('');
  const [supportingEvidence, setSupportingEvidence] = useState('');
  const [documentFilename, setDocumentFilename] = useState('');
  const [documentContent, setDocumentContent] = useState('');
  const [autoAnalyze, setAutoAnalyze] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setDocumentFilename(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setDocumentContent(result.slice(0, 12000));
    };
    reader.onerror = () => {
      setError('Could not read the selected text file.');
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = Number(claimedAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Claimed amount must be a positive number.');
      return;
    }

    const parsedLimit =
      policyCoverageLimit.trim() !== '' ? Number(policyCoverageLimit) : null;
    if (
      parsedLimit !== null &&
      (!Number.isFinite(parsedLimit) || parsedLimit < 0)
    ) {
      setError('Policy coverage limit must be zero or positive.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.createClaim({
        policy_number: policyNumber.trim(),
        claimant_name: claimantName.trim(),
        claimant_email: claimantEmail.trim() || undefined,
        claimant_phone: claimantPhone.trim() || undefined,
        claim_type: claimType,
        incident_date: incidentDate,
        reported_date: reportedDate || today,
        incident_location: incidentLocation.trim() || undefined,
        claimed_amount: parsedAmount,
        policy_coverage_limit: parsedLimit,
        policy_start_date: policyStartDate || undefined,
        prior_claims_count: Number(priorClaimsCount) || 0,
        incident_description: incidentDescription.trim(),
        supporting_evidence: supportingEvidence.trim() || undefined,
        document_filename: documentFilename || undefined,
        document_content: documentContent.trim() || undefined,
        auto_analyze: autoAnalyze,
      });
      onClaimCreated(result.claim, result.audit_logs);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to submit insurance claim.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Submit Insurance Claim for Verification
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter policy, claimant, and incident details. ClaimSense AI stores
              the record in SQLite and runs risk &amp; fraud verification.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              geminiConfigured
                ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {geminiConfigured
              ? 'Gemini AI Engine Active'
              : 'Rule-Engine Fallback (GEMINI_API_KEY unset)'}
          </span>
        </div>

        {error && (
          <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-7">
          {/* Section 1: Policy & Claimant */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Policy &amp; Claimant Information
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Policy Number" required>
                <input
                  type="text"
                  required
                  value={policyNumber}
                  onChange={(e) => setPolicyNumber(e.target.value)}
                  placeholder="e.g. POL-2026-88412"
                  className={inputClass}
                />
              </Field>
              <Field label="Claimant Full Name" required>
                <input
                  type="text"
                  required
                  value={claimantName}
                  onChange={(e) => setClaimantName(e.target.value)}
                  placeholder="Full legal name"
                  className={inputClass}
                />
              </Field>
              <Field label="Claimant Email">
                <input
                  type="email"
                  value={claimantEmail}
                  onChange={(e) => setClaimantEmail(e.target.value)}
                  placeholder="name@example.com"
                  className={inputClass}
                />
              </Field>
              <Field label="Claimant Phone">
                <input
                  type="tel"
                  value={claimantPhone}
                  onChange={(e) => setClaimantPhone(e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className={inputClass}
                />
              </Field>
              <Field label="Policy Start Date">
                <input
                  type="date"
                  value={policyStartDate}
                  onChange={(e) => setPolicyStartDate(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Policy Coverage Limit ($)">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={policyCoverageLimit}
                  onChange={(e) => setPolicyCoverageLimit(e.target.value)}
                  placeholder="e.g. 50000"
                  className={inputClass}
                />
              </Field>
            </div>
          </section>

          {/* Section 2: Incident & Financial Details */}
          <section className="space-y-4 border-t border-slate-100 pt-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              2. Incident &amp; Claim Details
            </h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Claim Type" required>
                <select
                  value={claimType}
                  onChange={(e) => setClaimType(e.target.value)}
                  className={inputClass}
                >
                  {CLAIM_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Claimed Amount ($)" required>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={claimedAmount}
                  onChange={(e) => setClaimedAmount(e.target.value)}
                  placeholder="0.00"
                  className={inputClass}
                />
              </Field>
              <Field label="Prior Claims Count">
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={priorClaimsCount}
                  onChange={(e) => setPriorClaimsCount(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Incident Date" required>
                <input
                  type="date"
                  required
                  value={incidentDate}
                  onChange={(e) => setIncidentDate(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Reported Date">
                <input
                  type="date"
                  value={reportedDate}
                  onChange={(e) => setReportedDate(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Incident Location">
                <input
                  type="text"
                  value={incidentLocation}
                  onChange={(e) => setIncidentLocation(e.target.value)}
                  placeholder="City, State or Address"
                  className={inputClass}
                />
              </Field>
            </div>

            <Field label="Incident Description" required>
              <textarea
                required
                rows={4}
                value={incidentDescription}
                onChange={(e) => setIncidentDescription(e.target.value)}
                placeholder="Describe what happened, timeline, involved parties, and damages..."
                className={inputClass}
              />
            </Field>
          </section>

          {/* Section 3: Supporting Evidence & Documents */}
          <section className="space-y-4 border-t border-slate-100 pt-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              3. Supporting Evidence &amp; Document Record
            </h3>

            <Field label="Supporting Evidence Summary (Police report #, invoice IDs, witness info)">
              <textarea
                rows={2}
                value={supportingEvidence}
                onChange={(e) => setSupportingEvidence(e.target.value)}
                placeholder="List reference numbers, repair estimates, medical invoices, or witness statements..."
                className={inputClass}
              />
            </Field>

            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-600">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      Attach Claim Document Text (optional)
                    </p>
                    <p className="text-xs text-slate-500">
                      Upload a `.txt`, `.csv`, `.json`, or `.md` report for AI
                      cross-verification
                    </p>
                  </div>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" />
                  {documentFilename ? 'Replace File' : 'Upload Text File'}
                  <input
                    type="file"
                    accept=".txt,.csv,.json,.md,.log"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
              {documentFilename && (
                <p className="mt-2.5 text-xs font-medium text-indigo-700">
                  Attached: {documentFilename} ({documentContent.length} chars)
                </p>
              )}
              <textarea
                rows={3}
                value={documentContent}
                onChange={(e) => setDocumentContent(e.target.value)}
                placeholder="Or paste invoice / police report / adjuster transcript text directly here..."
                className={`${inputClass} mt-3 bg-white`}
              />
            </div>
          </section>

          {/* Auto Analyze Toggle & Submit */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={autoAnalyze}
                onChange={(e) => setAutoAnalyze(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="font-medium">
                Run AI Verification &amp; Risk Analysis immediately upon submission
              </span>
            </label>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onCancel}
                disabled={submitting}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying Claim...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Submit &amp; Verify Claim
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15';

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>
      {children}
    </label>
  );
}
