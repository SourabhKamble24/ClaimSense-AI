import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  FilePlus2,
  ListChecks,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ClaimDetailModal } from './components/ClaimDetailModal';
import { ClaimsQueueView } from './components/ClaimsQueueView';
import { DashboardView } from './components/DashboardView';
import { SubmitClaimView } from './components/SubmitClaimView';
import { api } from './lib/api';
import type { AnalyticsResponse, Claim, HealthResponse } from './types/claim';

type ActiveTab = 'dashboard' | 'claims' | 'submit';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzingId, setAnalyzingId] = useState<number | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const [selectedClaimId, setSelectedClaimId] = useState<number | null>(null);

  const fetchAllData = useCallback(async () => {
    const [healthRes, analyticsRes, claimsRes] = await Promise.all([
      api.getHealth(),
      api.getAnalytics(),
      api.listClaims({
        search,
        status: statusFilter,
        risk_level: riskFilter,
        claim_type: typeFilter,
      }),
    ]);
    return { healthRes, analyticsRes, claimsRes };
  }, [search, statusFilter, riskFilter, typeFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setBackendError(null);
    try {
      const { healthRes, analyticsRes, claimsRes } = await fetchAllData();
      setHealth(healthRes);
      setAnalytics(analyticsRes);
      setClaims(claimsRes.claims);
    } catch (err) {
      setBackendError(
        err instanceof Error
          ? err.message
          : 'Unable to reach ClaimSense AI backend API.',
      );
    } finally {
      setLoading(false);
    }
  }, [fetchAllData]);

  useEffect(() => {
    let cancelled = false;
    fetchAllData()
      .then(({ healthRes, analyticsRes, claimsRes }) => {
        if (cancelled) return;
        setHealth(healthRes);
        setAnalytics(analyticsRes);
        setClaims(claimsRes.claims);
        setBackendError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setBackendError(
          err instanceof Error
            ? err.message
            : 'Unable to reach ClaimSense AI backend API.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchAllData]);

  const handleAnalyzeClaim = async (id: number) => {
    setAnalyzingId(id);
    try {
      await api.analyzeClaim(id);
      await loadData();
    } catch (err) {
      setBackendError(
        err instanceof Error ? err.message : 'Claim verification failed.',
      );
    } finally {
      setAnalyzingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                ClaimSense AI
              </h1>
              <p className="text-xs text-slate-500">
                Intelligent Insurance Claim Verification &amp; Risk Analysis
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
            <TabButton
              active={activeTab === 'dashboard'}
              onClick={() => setActiveTab('dashboard')}
              icon={<BarChart3 className="h-4 w-4" />}
              label="Analytics"
            />
            <TabButton
              active={activeTab === 'claims'}
              onClick={() => setActiveTab('claims')}
              icon={<ListChecks className="h-4 w-4" />}
              label={`Claims (${analytics?.summary.total_claims ?? claims.length})`}
            />
            <TabButton
              active={activeTab === 'submit'}
              onClick={() => setActiveTab('submit')}
              icon={<FilePlus2 className="h-4 w-4" />}
              label="New Claim"
            />
          </nav>

          <div className="flex items-center gap-2.5">
            {health ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                  health.gemini_configured
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {health.gemini_configured
                  ? 'Gemini AI Connected'
                  : 'Rule Fallback (No API Key)'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                Connecting...
              </span>
            )}
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              title="Refresh data"
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {backendError && (
          <div className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>
                {backendError} Make sure the Flask backend is running on{' '}
                <code className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-xs">
                  {import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'}
                </code>
                .
              </span>
            </div>
            <button
              type="button"
              onClick={loadData}
              className="shrink-0 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            >
              Retry
            </button>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            analytics={analytics}
            loading={loading}
            onNavigateNewClaim={() => setActiveTab('submit')}
            onNavigateQueue={() => setActiveTab('claims')}
            onSelectClaim={(claim) => setSelectedClaimId(claim.id)}
          />
        )}

        {activeTab === 'claims' && (
          <ClaimsQueueView
            claims={claims}
            loading={loading}
            search={search}
            statusFilter={statusFilter}
            riskFilter={riskFilter}
            typeFilter={typeFilter}
            analyzingId={analyzingId}
            onSearchChange={setSearch}
            onStatusFilterChange={setStatusFilter}
            onRiskFilterChange={setRiskFilter}
            onTypeFilterChange={setTypeFilter}
            onSelectClaim={(claim) => setSelectedClaimId(claim.id)}
            onAnalyzeClaim={handleAnalyzeClaim}
            onNavigateNewClaim={() => setActiveTab('submit')}
          />
        )}

        {activeTab === 'submit' && (
          <SubmitClaimView
            geminiConfigured={Boolean(health?.gemini_configured)}
            onClaimCreated={async (created) => {
              await loadData();
              setActiveTab('claims');
              setSelectedClaimId(created.id);
            }}
            onCancel={() => setActiveTab('dashboard')}
          />
        )}
      </main>

      <ClaimDetailModal
        claimId={selectedClaimId}
        onClose={() => setSelectedClaimId(null)}
        onClaimUpdated={() => {
          loadData();
        }}
        onClaimDeleted={() => {
          loadData();
        }}
      />
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
        active
          ? 'bg-white text-slate-900 shadow-xs'
          : 'text-slate-600 hover:text-slate-900'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

export default App;
