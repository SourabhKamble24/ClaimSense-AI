import { useState, type FormEvent } from 'react';
import { FileCheck2, Loader2, Plus, Search, Shield } from 'lucide-react';
import { formatCurrency } from '../lib/format';
import { api } from '../services/api';
import type { ActorRole, Policy } from '../types/claim';
import { PolicyStatusBadge } from './ui/Badges';
import { EmptyState } from './ui/EmptyState';
import { TableSkeleton } from './ui/Skeleton';
import { useToast } from './ui/toastContext';

interface PoliciesViewProps {
  policies: Policy[];
  loading: boolean;
  actorRole: ActorRole;
  onPolicyCreated: () => void;
}

export function PoliciesView({
  policies,
  loading,
  actorRole,
  onPolicyCreated,
}: PoliciesViewProps) {
  const { notify } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [policyNumber, setPolicyNumber] = useState('');
  const [holderName, setHolderName] = useState('');
  const [holderEmail, setHolderEmail] = useState('');
  const [insuranceType, setInsuranceType] = useState('Motor');
  const [vehicleRegistration, setVehicleRegistration] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [validFrom, setValidFrom] = useState('2026-01-01');
  const [validTo, setValidTo] = useState('2026-12-31');
  const [coverageLimit, setCoverageLimit] = useState('25000');
  const [status, setStatus] = useState('active');

  const filtered = policies.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.policy_number.toLowerCase().includes(q) ||
      p.holder_name.toLowerCase().includes(q) ||
      (p.vehicle_registration ?? '').toLowerCase().includes(q)
    );
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const limitNum = Number(coverageLimit);
    if (!Number.isFinite(limitNum) || limitNum <= 0) {
      notify({
        type: 'error',
        title: 'Invalid Coverage Limit',
        description: 'Coverage limit must be greater than zero.',
      });
      return;
    }

    setSubmitting(true);
    try {
      await api.createPolicy(
        {
          policy_number: policyNumber.trim(),
          holder_name: holderName.trim(),
          holder_email: holderEmail.trim() || undefined,
          insurance_type: insuranceType,
          vehicle_registration: vehicleRegistration.trim() || undefined,
          vehicle_model: vehicleModel.trim() || undefined,
          valid_from: validFrom,
          valid_to: validTo,
          coverage_limit: limitNum,
          status,
        },
        actorRole,
      );
      notify({
        type: 'success',
        title: `Policy ${policyNumber.trim()} Added`,
        description: 'Claims referencing this policy can now be verified against it.',
      });
      setPolicyNumber('');
      setHolderName('');
      setHolderEmail('');
      setVehicleRegistration('');
      setVehicleModel('');
      setShowForm(false);
      onPolicyCreated();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Failed to Create Policy',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search policies by number, holder, or vehicle registration..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-700"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Hide Form' : 'Add Policy'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Shield className="h-4 w-4 text-[#0D9488]" />
            <h3 className="text-sm font-bold text-[#0F172A]">
              Register Insurance Policy
            </h3>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <input
              type="text"
              required
              value={policyNumber}
              onChange={(e) => setPolicyNumber(e.target.value)}
              placeholder="Policy Number (e.g. POL-2026-1001)*"
              className={inputClass}
            />
            <input
              type="text"
              required
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
              placeholder="Holder Full Name*"
              className={inputClass}
            />
            <input
              type="email"
              value={holderEmail}
              onChange={(e) => setHolderEmail(e.target.value)}
              placeholder="Holder Email"
              className={inputClass}
            />
            <select
              value={insuranceType}
              onChange={(e) => setInsuranceType(e.target.value)}
              className={inputClass}
            >
              <option value="Motor">Motor</option>
              <option value="Auto">Auto</option>
              <option value="Health">Health</option>
              <option value="Property">Property</option>
              <option value="Travel">Travel</option>
            </select>
            <input
              type="text"
              value={vehicleRegistration}
              onChange={(e) => setVehicleRegistration(e.target.value)}
              placeholder="Vehicle Registration (optional)"
              className={inputClass}
            />
            <input
              type="text"
              value={vehicleModel}
              onChange={(e) => setVehicleModel(e.target.value)}
              placeholder="Vehicle Model (optional)"
              className={inputClass}
            />
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600">
                Valid From*
              </span>
              <input
                type="date"
                required
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600">
                Valid To*
              </span>
              <input
                type="date"
                required
                value={validTo}
                onChange={(e) => setValidTo(e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600">
                Coverage Limit ($)*
              </span>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={coverageLimit}
                onChange={(e) => setCoverageLimit(e.target.value)}
                className={inputClass}
              />
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={inputClass}
            >
              <option value="active">active</option>
              <option value="expired">expired</option>
              <option value="cancelled">cancelled</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Policy
            </button>
          </div>
        </form>
      )}

      {loading && policies.length === 0 ? (
        <TableSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 className="h-6 w-6" />}
          title="No Policies Registered"
          description="Add a policy record to SQLite so submitted claims can be verified against holder details, vehicle registration, validity dates, and coverage limits."
          actionLabel="Add Policy"
          onAction={() => setShowForm(true)}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3.5">Policy #</th>
                  <th className="px-4 py-3.5">Holder</th>
                  <th className="px-4 py-3.5">Type &amp; Vehicle</th>
                  <th className="px-4 py-3.5">Validity Window</th>
                  <th className="px-4 py-3.5 text-right">Coverage Limit</th>
                  <th className="px-4 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((pol) => (
                  <tr key={pol.policy_number} className="hover:bg-slate-50">
                    <td className="font-mono-num px-4 py-3.5 text-xs font-bold text-[#0F172A]">
                      {pol.policy_number}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-[#0F172A]">
                        {pol.holder_name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {pol.holder_email || 'No email'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="text-xs font-medium text-[#0F172A]">
                        {pol.insurance_type}
                      </div>
                      {pol.vehicle_registration && (
                        <div className="font-mono-num text-xs text-slate-500">
                          {pol.vehicle_registration}
                          {pol.vehicle_model ? ` · ${pol.vehicle_model}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="font-mono-num px-4 py-3.5 text-xs text-slate-600">
                      {pol.valid_from} → {pol.valid_to}
                    </td>
                    <td className="font-mono-num px-4 py-3.5 text-right font-semibold text-[#0F172A]">
                      {formatCurrency(pol.coverage_limit)}
                    </td>
                    <td className="px-4 py-3.5">
                      <PolicyStatusBadge status={pol.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none';
