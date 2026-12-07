import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileWarning,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { RiskPriority } from '../../types/claim';

export function ClaimStatusBadge({ status }: { status: string }) {
  const normalized = (status || '').toLowerCase();

  if (normalized === 'approved' || normalized === 'verified') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-[#0D9488]">
        <CheckCircle2 className="h-3.5 w-3.5" />
        {status}
      </span>
    );
  }

  if (normalized === 'rejected' || normalized === 'flagged') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
        <XCircle className="h-3.5 w-3.5" />
        {status}
      </span>
    );
  }

  if (normalized === 'additional documents required') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        <FileWarning className="h-3.5 w-3.5" />
        Additional Docs
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
      <Clock className="h-3.5 w-3.5" />
      {status || 'Submitted'}
    </span>
  );
}

export function RiskPriorityBadge({
  priority,
  score,
}: {
  priority: RiskPriority | string | null | undefined;
  score?: number | null;
}) {
  if (!priority) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-500">
        <Clock className="h-3.5 w-3.5" />
        Unscored
      </span>
    );
  }

  const normalized = priority.toLowerCase();
  if (normalized === 'high' || normalized === 'critical') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
        <ShieldAlert className="h-3.5 w-3.5" />
        {priority}
        {typeof score === 'number' ? ` (${score})` : ''}
      </span>
    );
  }

  if (normalized === 'medium') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        <AlertTriangle className="h-3.5 w-3.5" />
        {priority}
        {typeof score === 'number' ? ` (${score})` : ''}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-[#0D9488]">
      <ShieldCheck className="h-3.5 w-3.5" />
      {priority}
      {typeof score === 'number' ? ` (${score})` : ''}
    </span>
  );
}

export function PolicyStatusBadge({ status }: { status: string }) {
  const active = (status || '').toLowerCase() === 'active';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        active
          ? 'border-teal-200 bg-teal-50 text-[#0D9488]'
          : 'border-rose-200 bg-rose-50 text-rose-700'
      }`}
    >
      {active ? (
        <CheckCircle2 className="h-3.5 w-3.5" />
      ) : (
        <AlertOctagon className="h-3.5 w-3.5" />
      )}
      {status}
    </span>
  );
}
