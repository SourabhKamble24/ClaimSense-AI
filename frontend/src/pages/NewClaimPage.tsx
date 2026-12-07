import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { PolicyStatusBadge } from '../components/ui/Badges';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/toastContext';
import { formatCurrency } from '../lib/format';
import { api } from '../services/api';
import type { ActorRole, Policy } from '../types/claim';

interface NewClaimPageProps {
  actorRole: ActorRole;
  policies: Policy[];
  onPolicyCreated: () => Promise<void> | void;
  onClaimCreated: (claimId: string) => Promise<void> | void;
  onCancel: () => void;
}

const INSURANCE_TYPES = ['Motor', 'Auto', 'Health', 'Property', 'Travel'];

export function NewClaimPage({
  actorRole,
  policies,
  onPolicyCreated,
  onClaimCreated,
  onCancel,
}: NewClaimPageProps) {
  const { notify } = useToast();

  // Policy Modal State
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [polNumber, setPolNumber] = useState('POL-2026-');
  const [polHolder, setPolHolder] = useState('');
  const [polEmail, setPolEmail] = useState('');
  const [polType, setPolType] = useState('Motor');
  const [polVehicleReg, setPolVehicleReg] = useState('');
  const [polVehicleModel, setPolVehicleModel] = useState('');
  const [polValidFrom, setPolValidFrom] = useState('2026-01-01');
  const [polValidTo, setPolValidTo] = useState('2026-12-31');
  const [polCoverage, setPolCoverage] = useState('25000');
  const [polStatus, setPolStatus] = useState('active');

  // Claim Form State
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
  const [files, setFiles] = useState<File[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSelectPolicy = (pol: Policy) => {
    setPolicyNumber(pol.policy_number);
    setInsuranceType(pol.insurance_type || 'Motor');
    if (pol.vehicle_registration) {
      setVehicleRegistration(pol.vehicle_registration);
    }
    if (!customerName && pol.holder_name) {
      setCustomerName(pol.holder_name);
    }
    if (!customerEmail && pol.holder_email) {
      setCustomerEmail(pol.holder_email);
    }
    notify({
      type: 'info',
      title: `Selected Policy ${pol.policy_number}`,
      description: 'Policy number and vehicle details populated in the form.',
    });
  };

  const handleCreatePolicy = async (e: FormEvent) => {
    e.preventDefault();
    const limitNum = Number(polCoverage);
    if (!polNumber.trim() || !polHolder.trim()) {
      notify({
        type: 'error',
        title: 'Missing Policy Fields',
        description: 'Policy number and holder name are required.',
      });
      return;
    }
    if (!Number.isFinite(limitNum) || limitNum <= 0) {
      notify({
        type: 'error',
        title: 'Invalid Coverage Limit',
        description: 'Coverage limit must be greater than zero.',
      });
      return;
    }

    setSavingPolicy(true);
    try {
      const res = await api.createPolicy(
        {
          policy_number: polNumber.trim(),
          holder_name: polHolder.trim(),
          holder_email: polEmail.trim() || undefined,
          insurance_type: polType,
          vehicle_registration: polVehicleReg.trim() || undefined,
          vehicle_model: polVehicleModel.trim() || undefined,
          valid_from: polValidFrom,
          valid_to: polValidTo,
          coverage_limit: limitNum,
          status: polStatus,
        },
        actorRole,
      );
      await onPolicyCreated();
      handleSelectPolicy(res.policy);
      setPolicyModalOpen(false);
      setPolNumber('POL-2026-');
      setPolHolder('');
      setPolEmail('');
      setPolVehicleReg('');
      setPolVehicleModel('');
      notify({
        type: 'success',
        title: `Policy ${res.policy.policy_number} Created`,
        description: 'Stored in SQLite policies table for real verification.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Policy Creation Failed',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleFilesSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length === 0) return;

    const validFiles: File[] = [];
    for (const file of selected) {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      if (!['pdf', 'jpg', 'jpeg', 'png'].includes(ext)) {
        notify({
          type: 'error',
          title: `Skipped ${file.name}`,
          description: 'Only PDF, JPG, and PNG files are allowed.',
        });
        continue;
      }
      validFiles.push(file);
    }

    setFiles((prev) => [...prev, ...validFiles]);
    e.target.value = '';
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const validateClaimForm = (): boolean => {
    const errs: Record<string, string> = {};
    if (!customerName.trim()) errs.customerName = 'Customer name is required.';
    if (
      customerEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())
    ) {
      errs.customerEmail = 'Enter a valid email address.';
    }
    if (!policyNumber.trim()) errs.policyNumber = 'Policy number is required.';
    if (!incidentDate) errs.incidentDate = 'Incident date is required.';
    const amountNum = Number(claimAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      errs.claimAmount = 'Claim amount must be greater than $0.';
    }
    if (incidentDescription.trim().length < 10) {
      errs.incidentDescription =
        'Provide at least 10 characters describing the incident.';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handlePreSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!validateClaimForm()) {
      notify({
        type: 'warning',
        title: 'Validation Error',
        description: 'Please fix the highlighted fields before submitting.',
      });
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmSubmit = async () => {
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
          claim_amount: Number(claimAmount),
          repair_center: repairCenter.trim() || undefined,
          invoice_number: invoiceNumber.trim() || undefined,
        },
        actorRole,
      );

      for (const file of files) {
        await api.uploadDocument(bundle.claim.id, file, actorRole);
      }

      setConfirmOpen(false);
      notify({
        type: 'success',
        title: `Claim ${bundle.claim.id} Created`,
        description:
          files.length > 0
            ? `Uploaded ${files.length} supporting document(s).`
            : 'Initial verification checks completed.',
      });
      await onClaimCreated(bundle.claim.id);
    } catch (err) {
      notify({
        type: 'error',
        title: 'Claim Submission Failed',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Policy Registry Quick Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
              <Shield className="h-4 w-4 text-[#0D9488]" />
              Policy Registry ({policies.length})
            </h2>
            <p className="text-xs text-slate-500">
              Add real policies to SQLite or click an existing policy to
              populate the claim form.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPolicyModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5 text-[#0D9488]" />
            Add Real Policy
          </button>
        </div>

        {policies.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
            No policies in SQLite yet. Add a policy (e.g.{' '}
            <code className="font-mono">POL-2026-1001</code>) so verification
            can validate holder, dates, vehicle registration, and coverage limit.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {policies.map((pol) => {
              const selected = policyNumber === pol.policy_number;
              return (
                <button
                  key={pol.policy_number}
                  type="button"
                  onClick={() => handleSelectPolicy(pol)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                    selected
                      ? 'border-[#0D9488] bg-teal-50/70'
                      : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-num font-bold text-[#0F172A]">
                        {pol.policy_number}
                      </span>
                      <PolicyStatusBadge status={pol.status} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {pol.holder_name} · {formatCurrency(pol.coverage_limit)}
                      {pol.vehicle_registration
                        ? ` · ${pol.vehicle_registration}`
                        : ''}
                    </p>
                  </div>
                  {selected && (
                    <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Claim Submission Form */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-6 border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-[#0F172A]">
            New Insurance Claim Submission
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Submitting as <span className="font-semibold">{actorRole}</span>.
            Attach one or more PDF, JPG, or PNG supporting documents.
          </p>
        </div>

        <form onSubmit={handlePreSubmit} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Customer Name" error={fieldErrors.customerName} required>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Full legal name"
                className={inputClass}
              />
            </Field>
            <Field label="Customer Email" error={fieldErrors.customerEmail}>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="customer@example.com"
                className={inputClass}
              />
            </Field>
            <Field label="Policy Number" error={fieldErrors.policyNumber} required>
              <input
                type="text"
                value={policyNumber}
                onChange={(e) => setPolicyNumber(e.target.value)}
                placeholder="POL-2026-1001"
                className={inputClass}
              />
            </Field>
            <Field label="Insurance Type" required>
              <select
                value={insuranceType}
                onChange={(e) => setInsuranceType(e.target.value)}
                className={inputClass}
              >
                {INSURANCE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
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
            <Field label="Incident Date" error={fieldErrors.incidentDate} required>
              <input
                type="date"
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Claim Amount ($)" error={fieldErrors.claimAmount} required>
              <input
                type="number"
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
                placeholder="Workshop or clinic name"
                className={inputClass}
              />
            </Field>
            <Field label="Invoice Number">
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g. INV-2026-441"
                className={inputClass}
              />
            </Field>
          </div>

          <Field
            label="Incident Description"
            error={fieldErrors.incidentDescription}
            required
          >
            <textarea
              rows={3}
              value={incidentDescription}
              onChange={(e) => setIncidentDescription(e.target.value)}
              placeholder="Describe the incident, damages, and circumstances..."
              className={inputClass}
            />
          </Field>

          {/* Multi-file Upload */}
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#0F172A]">
                  Supporting Documents (PDF, JPG, PNG — Multiple Allowed)
                </p>
                <p className="text-[11px] text-slate-500">
                  Attach repair invoices, cost estimates, and damage photos
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-xs transition hover:border-[#0D9488] hover:text-[#0D9488]">
                <FileUp className="h-4 w-4" />
                Select Files
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleFilesSelected}
                  className="hidden"
                />
              </label>
            </div>

            {files.length > 0 && (
              <div className="mt-3 space-y-2">
                {files.map((file, idx) => (
                  <div
                    key={`${file.name}-${idx}`}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <span className="flex items-center gap-2 truncate font-medium text-[#0F172A]">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
                      <span className="truncate">{file.name}</span>
                      <span className="font-mono-num text-[11px] text-slate-400">
                        ({Math.round(file.size / 1024)} KB)
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Remove ${file.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-700"
            >
              <ShieldCheck className="h-4 w-4" />
              Review &amp; Submit Claim
            </button>
          </div>
        </form>
      </div>

      {/* Add Policy Modal */}
      {policyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => setPolicyModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-[#0F172A]">
                Add Policy to SQLite
              </h3>
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePolicy} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Policy Number" required>
                  <input
                    type="text"
                    required
                    value={polNumber}
                    onChange={(e) => setPolNumber(e.target.value)}
                    placeholder="POL-2026-1001"
                    className={inputClass}
                  />
                </Field>
                <Field label="Holder Name" required>
                  <input
                    type="text"
                    required
                    value={polHolder}
                    onChange={(e) => setPolHolder(e.target.value)}
                    placeholder="Policyholder full name"
                    className={inputClass}
                  />
                </Field>
                <Field label="Holder Email">
                  <input
                    type="email"
                    value={polEmail}
                    onChange={(e) => setPolEmail(e.target.value)}
                    placeholder="holder@example.com"
                    className={inputClass}
                  />
                </Field>
                <Field label="Insurance Type" required>
                  <select
                    value={polType}
                    onChange={(e) => setPolType(e.target.value)}
                    className={inputClass}
                  >
                    {INSURANCE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Vehicle Registration">
                  <input
                    type="text"
                    value={polVehicleReg}
                    onChange={(e) => setPolVehicleReg(e.target.value)}
                    placeholder="MH-12-AB-1234"
                    className={inputClass}
                  />
                </Field>
                <Field label="Vehicle Model">
                  <input
                    type="text"
                    value={polVehicleModel}
                    onChange={(e) => setPolVehicleModel(e.target.value)}
                    placeholder="e.g. Honda City 2024"
                    className={inputClass}
                  />
                </Field>
                <Field label="Valid From" required>
                  <input
                    type="date"
                    required
                    value={polValidFrom}
                    onChange={(e) => setPolValidFrom(e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Valid To" required>
                  <input
                    type="date"
                    required
                    value={polValidTo}
                    onChange={(e) => setPolValidTo(e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Coverage Limit ($)" required>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={polCoverage}
                    onChange={(e) => setPolCoverage(e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Status">
                  <select
                    value={polStatus}
                    onChange={(e) => setPolStatus(e.target.value)}
                    className={inputClass}
                  >
                    <option value="active">active</option>
                    <option value="expired">expired</option>
                    <option value="cancelled">cancelled</option>
                  </select>
                </Field>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setPolicyModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPolicy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
                >
                  {savingPolicy && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Save Policy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Claim Submission"
        description={`Submit claim for ${customerName} under policy ${policyNumber} (${formatCurrency(Number(claimAmount))}) with ${files.length} attached document(s)?`}
        confirmLabel="Submit Claim"
        variant="teal"
        loading={submitting}
        onConfirm={handleConfirmSubmit}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none';

function Field({
  label,
  error,
  required,
  children,
}: {
  label: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="block text-xs font-semibold text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>
      {children}
      {error && <span className="block text-[11px] text-rose-600">{error}</span>}
    </label>
  );
}
