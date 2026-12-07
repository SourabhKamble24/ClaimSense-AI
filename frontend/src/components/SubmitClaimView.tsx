import { useState, type ChangeEvent, type FormEvent } from 'react';
import { FileUp, Loader2, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import type { ActorRole } from '../types/claim';
import { useToast } from './ui/toastContext';

interface SubmitClaimViewProps {
  actorRole: ActorRole;
  onClaimCreated: (claimId: string) => void;
  onCancel: () => void;
}

const INSURANCE_TYPES = ['Motor', 'Auto', 'Health', 'Property', 'Travel'];

export function SubmitClaimView({
  actorRole,
  onClaimCreated,
  onCancel,
}: SubmitClaimViewProps) {
  const { notify } = useToast();

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [insuranceType, setInsuranceType] = useState('Motor');
  const [vehicleRegistration, setVehicleRegistration] = useState('');
  const [incidentDate, setIncidentDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [claimAmount, setClaimAmount] = useState('');
  const [repairCenter, setRepairCenter] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [incidentDescription, setIncidentDescription] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setAttachedFile(null);
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['pdf', 'jpg', 'jpeg', 'png'].includes(ext)) {
      notify({
        type: 'error',
        title: 'Unsupported File Type',
        description: 'Only PDF, JPG, and PNG documents are supported.',
      });
      e.target.value = '';
      return;
    }
    setAttachedFile(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const amountNum = Number(claimAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      notify({
        type: 'error',
        title: 'Invalid Claim Amount',
        description: 'Claim amount must be greater than zero.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const bundle = await api.createClaim(
        {
          customer_name: customerName.trim(),
          customer_email: customerEmail.trim() || undefined,
          policy_number: policyNumber.trim(),
          insurance_type: insuranceType,
          vehicle_registration: vehicleRegistration.trim() || undefined,
          incident_date: incidentDate,
          incident_description: incidentDescription.trim(),
          claim_amount: amountNum,
          repair_center: repairCenter.trim() || undefined,
          invoice_number: invoiceNumber.trim() || undefined,
        },
        actorRole,
      );

      if (attachedFile) {
        await api.uploadDocument(bundle.claim.id, attachedFile, actorRole);
      }

      notify({
        type: 'success',
        title: `Claim ${bundle.claim.id} Submitted`,
        description: attachedFile
          ? 'Claim and supporting document uploaded. Open Inspector to extract & verify.'
          : 'Claim stored in SQLite and initial verification checks completed.',
      });
      onClaimCreated(bundle.claim.id);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Submission Failed',
        description:
          err instanceof Error ? err.message : 'Could not create claim.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-6 border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-[#0F172A]">
            Submit New Insurance Claim
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Submitting as <span className="font-semibold">{actorRole}</span>.
            Attach a PDF, JPG, or PNG invoice/photo for Gemini AI extraction.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer Name" required>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Full name"
                className={inputClass}
              />
            </Field>
            <Field label="Customer Email">
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="customer@example.com"
                className={inputClass}
              />
            </Field>
            <Field label="Policy Number" required>
              <input
                type="text"
                required
                value={policyNumber}
                onChange={(e) => setPolicyNumber(e.target.value)}
                placeholder="e.g. POL-2026-1001"
                className={inputClass}
              />
            </Field>
            <Field label="Insurance Type" required>
              <select
                value={insuranceType}
                onChange={(e) => setInsuranceType(e.target.value)}
                className={inputClass}
              >
                {INSURANCE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Vehicle Registration">
              <input
                type="text"
                value={vehicleRegistration}
                onChange={(e) => setVehicleRegistration(e.target.value)}
                placeholder="e.g. MH-12-AB-1234"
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
            <Field label="Claim Amount ($)" required>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={claimAmount}
                onChange={(e) => setClaimAmount(e.target.value)}
                placeholder="0.00"
                className={inputClass}
              />
            </Field>
            <Field label="Repair Center">
              <input
                type="text"
                value={repairCenter}
                onChange={(e) => setRepairCenter(e.target.value)}
                placeholder="Authorized workshop or hospital"
                className={inputClass}
              />
            </Field>
            <Field label="Invoice Number">
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g. INV-9901"
                className={inputClass}
              />
            </Field>
            <Field label="Supporting Document (PDF, JPG, PNG)">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 transition hover:border-[#0D9488] hover:bg-teal-50/40">
                <span className="truncate font-medium">
                  {attachedFile
                    ? `${attachedFile.name} (${Math.round(attachedFile.size / 1024)} KB)`
                    : 'Choose PDF, JPG, or PNG...'}
                </span>
                <FileUp className="h-4 w-4 shrink-0 text-[#0D9488]" />
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </Field>
          </div>

          <Field label="Incident Description" required>
            <textarea
              required
              rows={4}
              value={incidentDescription}
              onChange={(e) => setIncidentDescription(e.target.value)}
              placeholder="Describe the incident, damages, and supporting context..."
              className={inputClass}
            />
          </Field>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-700 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              {submitting ? 'Submitting...' : 'Submit Claim'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-500/15';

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
      <span className="block text-xs font-semibold text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>
      {children}
    </label>
  );
}
