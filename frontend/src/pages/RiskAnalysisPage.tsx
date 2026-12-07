import { useEffect, useState } from 'react';
import { Info, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RiskPriorityBadge } from '../components/ui/Badges';
import { EmptyState } from '../components/ui/EmptyState';
import { DetailSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/toastContext';
import { api } from '../services/api';
import type { ActorRole, Claim, RiskAnalysis } from '../types/claim';

interface RiskAnalysisPageProps {
  actorRole: ActorRole;
  claims: Claim[];
  onNavigateNewClaim: () => void;
  onDataChanged: () => Promise<void> | void;
}

export function RiskAnalysisPage({
  actorRole,
  claims,
  onNavigateNewClaim,
  onDataChanged,
}: RiskAnalysisPageProps) {
  const { notify } = useToast();
  const [selectedId, setSelectedId] = useState<string>(
    () => claims[0]?.id ?? '',
  );
  const activeClaimId =
    selectedId && claims.some((c) => c.id === selectedId)
      ? selectedId
      : (claims[0]?.id ?? '');

  const [risk, setRisk] = useState<RiskAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [scoring, setScoring] = useState(false);

  useEffect(() => {
    if (!activeClaimId) return;
    let cancelled = false;
    api
      .getClaimRisk(activeClaimId)
      .then((res) => {
        if (!cancelled) setRisk(res.risk);
      })
      .catch(() => {
        if (!cancelled) setRisk(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeClaimId]);

  const handleRunVerification = async () => {
    if (!activeClaimId) return;
    setScoring(true);
    try {
      const updated = await api.verifyClaim(activeClaimId, actorRole);
      setRisk(updated.risk);
      await onDataChanged();
      notify({
        type: 'success',
        title: 'Risk Score Updated',
        description: `Priority: ${updated.risk?.priority ?? 'Low'} (${updated.risk?.score ?? 0}/100)`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Risk Analysis Failed',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setScoring(false);
    }
  };

  if (claims.length === 0) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6" />}
        title="No Claims for Risk Analysis"
        description="Submit a claim to view explainable risk priority, rule point contributions, and supporting evidence."
        actionLabel="Submit New Claim"
        onAction={onNavigateNewClaim}
      />
    );
  }

  const activeRisk = activeClaimId ? risk : null;
  const chartData = (activeRisk?.indicators ?? []).map((ind) => ({
    rule: ind.rule_code.replace('RULE_', ''),
    points: ind.points,
  }));

  return (
    <div className="space-y-6">
      {/* Neutral Guidance Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs text-[#0F172A]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
        <p>
          <span className="font-bold">Explainable Review Guidance: </span>
          Risk indicators and priority tiers (Low, Medium, High) exist strictly
          to prioritize manual officer review. Triggered rules highlight
          discrepancies or missing evidence and do{' '}
          <span className="font-semibold">not</span> constitute an accusation or
          confirmation of fraud.
        </p>
      </div>

      {/* Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-bold text-[#0F172A]">Claim:</label>
          <select
            value={activeClaimId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0D9488] focus:bg-white focus:outline-none"
          >
            {claims.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id} — {c.customer_name}
              </option>
            ))}
          </select>
          {activeRisk && (
            <RiskPriorityBadge
              priority={activeRisk.priority}
              score={activeRisk.score}
            />
          )}
        </div>

        <button
          type="button"
          disabled={scoring || !activeClaimId}
          onClick={handleRunVerification}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          {scoring ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
          )}
          Re-calculate Risk Score
        </button>
      </div>

      {loading ? (
        <DetailSkeleton />
      ) : !activeRisk ? (
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6" />}
          title="Risk Analysis Not Yet Computed"
          description="Run verification on this claim to calculate its explainable risk score and triggered rule indicators."
          actionLabel="Calculate Risk Score"
          onAction={handleRunVerification}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Score & Point Contribution Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Review Priority Score
                </p>
                <p className="font-mono-num mt-1 text-3xl font-extrabold text-[#0F172A]">
                  {activeRisk.score}{' '}
                  <span className="text-base font-normal text-slate-400">
                    / 100
                  </span>
                </p>
              </div>
              <RiskPriorityBadge priority={activeRisk.priority} />
            </div>

            {activeRisk.explanation && (
              <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                {activeRisk.explanation}
              </p>
            )}

            <div className="mt-5">
              <h4 className="mb-2 text-xs font-bold text-[#0F172A]">
                Point Contribution by Rule
              </h4>
              {chartData.length === 0 ? (
                <p className="rounded-xl bg-teal-50 p-4 text-center text-xs text-[#0D9488]">
                  0 discrepancy rule points triggered.
                </p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      layout="vertical"
                      margin={{ left: 16, right: 16 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="rule"
                        width={115}
                        tick={{ fontSize: 10, fill: '#0F172A' }}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="points"
                        fill="#0D9488"
                        radius={[0, 6, 6, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Triggered Rules & Evidence */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
            <h3 className="mb-4 text-sm font-bold text-[#0F172A]">
              Triggered Rule Codes &amp; Evidence (
              {activeRisk.indicators.length})
            </h3>
            {activeRisk.indicators.length === 0 ? (
              <div className="rounded-xl border border-teal-200 bg-teal-50 p-6 text-center text-xs text-[#0D9488]">
                No discrepancy rules were triggered for this claim.
              </div>
            ) : (
              <div className="space-y-3">
                {activeRisk.indicators.map((ind, idx) => (
                  <div
                    key={`${ind.rule_code}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-bold text-[#0F172A]">
                        {ind.rule_code}
                      </span>
                      <span className="font-mono-num rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                        +{ind.points} points
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-700">
                      {ind.description}
                    </p>
                    {ind.evidence && Object.keys(ind.evidence).length > 0 && (
                      <div className="mt-2.5 rounded-lg border border-slate-200 bg-white p-2.5">
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Evidence Fields
                        </p>
                        <pre className="overflow-x-auto font-mono text-[11px] text-slate-700">
                          {JSON.stringify(ind.evidence, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
