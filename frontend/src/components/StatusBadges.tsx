import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ClaimStatus, RiskLevel, VerificationVerdict } from '../types/claim';

export function StatusBadge({ status }: { status: ClaimStatus | string }) {
  const styles: Record<string, string> = {
    pending: 'bg-slate-100 text-slate-700 border-slate-200',
    under_review: 'bg-amber-50 text-amber-800 border-amber-200',
    verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    flagged: 'bg-rose-50 text-rose-700 border-rose-200',
    approved: 'bg-teal-50 text-teal-800 border-teal-200',
    rejected: 'bg-red-50 text-red-800 border-red-200',
  };

  const labels: Record<string, string> = {
    pending: 'Pending',
    under_review: 'Under Review',
    verified: 'Verified',
    flagged: 'Flagged',
    approved: 'Approved',
    rejected: 'Rejected',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        styles[status] ?? 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {status === 'verified' || status === 'approved' ? (
        <CheckCircle2 className="h-3.5 w-3.5" />
      ) : status === 'flagged' ? (
        <AlertOctagon className="h-3.5 w-3.5" />
      ) : status === 'rejected' ? (
        <XCircle className="h-3.5 w-3.5" />
      ) : status === 'under_review' ? (
        <AlertTriangle className="h-3.5 w-3.5" />
      ) : (
        <Clock className="h-3.5 w-3.5" />
      )}
      {labels[status] ?? status}
    </span>
  );
}

export function RiskBadge({ level }: { level: RiskLevel | string | null }) {
  if (!level) {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-500">
        Unanalyzed
      </span>
    );
  }

  const styles: Record<string, string> = {
    Low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Medium: 'bg-amber-50 text-amber-800 border-amber-200',
    High: 'bg-orange-50 text-orange-800 border-orange-200',
    Critical: 'bg-rose-50 text-rose-800 border-rose-200',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        styles[level] ?? 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {level} Risk
    </span>
  );
}

export function VerdictBadge({
  verdict,
}: {
  verdict: VerificationVerdict | string | null;
}) {
  if (!verdict) {
    return <span className="text-xs text-slate-400">Pending analysis</span>;
  }

  if (verdict === 'Pass') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
        <ShieldCheck className="h-4 w-4 text-emerald-600" />
        Pass
      </span>
    );
  }

  if (verdict === 'High Fraud Risk') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
        <ShieldAlert className="h-4 w-4 text-rose-600" />
        High Fraud Risk
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
      <AlertTriangle className="h-4 w-4 text-amber-600" />
      Needs Manual Review
    </span>
  );
}

export function RiskScoreMeter({ score }: { score: number | null }) {
  if (score === null || score === undefined) {
    return <span className="font-mono-num text-xs text-slate-400">—</span>;
  }

  const barColor =
    score >= 75
      ? 'bg-rose-600'
      : score >= 50
        ? 'bg-orange-500'
        : score >= 25
          ? 'bg-amber-500'
          : 'bg-emerald-500';

  return (
    <div className="flex items-center gap-2.5">
      <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${Math.max(4, Math.min(100, score))}%` }}
        />
      </div>
      <span className="font-mono-num text-xs font-semibold text-slate-800">
        {score}
      </span>
    </div>
  );
}
