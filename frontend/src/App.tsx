import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  ChevronRight,
  ClipboardList,
  FileBarChart2,
  FileCheck2,
  FilePlus2,
  FileUp,
  ListChecks,
  Menu,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCog,
  X,
} from 'lucide-react';
import { ClaimDetailModal } from './components/ClaimDetailModal';
import { PoliciesView } from './components/PoliciesView';
import { AuditLogsView } from './components/ReportsAuditView';
import { ToastProvider } from './components/ui/ToastProvider';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { NewClaimPage } from './pages/NewClaimPage';
import { OfficerReviewPage } from './pages/OfficerReviewPage';
import { ReportsPage } from './pages/ReportsPage';
import { RiskAnalysisPage } from './pages/RiskAnalysisPage';
import { VerificationPage } from './pages/VerificationPage';
import { api } from './services/api';
import type {
  ActorRole,
  AuditLog,
  Claim,
  DashboardStats,
  HealthResponse,
  Policy,
  ReportsResponse,
} from './types/claim';

type ActiveSection =
  | 'dashboard'
  | 'submit'
  | 'documents'
  | 'verification'
  | 'risk'
  | 'review'
  | 'policies'
  | 'reports'
  | 'audit';

const SECTION_LABELS: Record<ActiveSection, string> = {
  dashboard: 'Executive Overview',
  submit: 'Submit New Claim',
  documents: 'Document Upload & AI Extraction',
  verification: 'AI Claim Verification',
  risk: 'Explainable Risk Analysis',
  review: 'Officer Review Dashboard',
  policies: 'Policies Registry',
  reports: 'Analytics & Reports',
  audit: 'Audit Trail',
};

const ROLES: ActorRole[] = ['Insurance Officer', 'Customer', 'Admin'];

function AppShell() {
  const [section, setSection] = useState<ActiveSection>('dashboard');
  const [actorRole, setActorRole] = useState<ActorRole>('Insurance Officer');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [reports, setReports] = useState<ReportsResponse | null>(null);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [loading, setLoading] = useState(true);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [auditClaimFilter, setAuditClaimFilter] = useState('');
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    const [healthRes, statsRes, reportsRes, claimsRes, policiesRes, auditRes] =
      await Promise.all([
        api.getHealth(),
        api.getDashboardStats(),
        api.getReports(),
        api.listClaims(),
        api.listPolicies(),
        api.getAuditLogs({ claim_id: auditClaimFilter }),
      ]);

    return {
      healthRes,
      statsRes,
      reportsRes,
      claimsRes,
      policiesRes,
      auditRes,
    };
  }, [auditClaimFilter]);

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAll();
      setHealth(res.healthRes);
      setStats(res.statsRes);
      setReports(res.reportsRes);
      setClaims(res.claimsRes.claims);
      setPolicies(res.policiesRes.policies);
      setAuditLogs(res.auditRes.audit_logs);
      setBackendError(null);
    } catch (err) {
      setBackendError(
        err instanceof Error
          ? err.message
          : 'Unable to connect to ClaimSense AI Flask backend.',
      );
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  useEffect(() => {
    let cancelled = false;
    fetchAll()
      .then((res) => {
        if (cancelled) return;
        setHealth(res.healthRes);
        setStats(res.statsRes);
        setReports(res.reportsRes);
        setClaims(res.claimsRes.claims);
        setPolicies(res.policiesRes.policies);
        setAuditLogs(res.auditRes.audit_logs);
        setBackendError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setBackendError(
          err instanceof Error
            ? err.message
            : 'Unable to connect to ClaimSense AI Flask backend.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchAll]);

  const navItems: Array<{
    id: ActiveSection;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'dashboard',
      label: 'Overview',
      icon: <BarChart3 className="h-4 w-4" />,
    },
    {
      id: 'submit',
      label: 'New Claim',
      icon: <FilePlus2 className="h-4 w-4" />,
    },
    {
      id: 'documents',
      label: 'Documents & AI',
      icon: <FileUp className="h-4 w-4" />,
      badge: stats?.documents_count,
    },
    {
      id: 'verification',
      label: 'AI Verification',
      icon: <Scale className="h-4 w-4" />,
    },
    {
      id: 'risk',
      label: 'Risk Analysis',
      icon: <ShieldAlert className="h-4 w-4" />,
    },
    {
      id: 'review',
      label: 'Officer Review',
      icon: <ListChecks className="h-4 w-4" />,
      badge: stats?.total_claims,
    },
    {
      id: 'policies',
      label: 'Policies',
      icon: <FileCheck2 className="h-4 w-4" />,
      badge: stats?.policies_count,
    },
    {
      id: 'reports',
      label: 'Reports',
      icon: <FileBarChart2 className="h-4 w-4" />,
    },
    {
      id: 'audit',
      label: 'Audit Logs',
      icon: <ClipboardList className="h-4 w-4" />,
    },
  ];

  const handleNavigate = (target: ActiveSection) => {
    setSection(target);
    setSidebarOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-[#0F172A]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* 260px Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[260px] shrink-0 flex-col bg-[#0F172A] text-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D9488] text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-white">
                ClaimSense AI
              </p>
              <p className="text-[11px] text-slate-400">
                Verification &amp; Risk Suite
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Role Switcher */}
        <div className="border-b border-white/10 px-4 py-4">
          <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <UserCog className="h-3.5 w-3.5 text-[#0D9488]" />
            Active Role View
          </label>
          <select
            value={actorRole}
            onChange={(e) => setActorRole(e.target.value as ActorRole)}
            className="w-full rounded-xl border border-white/15 bg-slate-800/90 px-3 py-2 text-xs font-semibold text-white focus:border-[#0D9488] focus:outline-none"
            aria-label="Role Switcher"
          >
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#0D9488] text-white shadow-xs'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {typeof item.badge === 'number' && (
                  <span
                    className={`font-mono-num rounded-full px-2 py-0.5 text-[10px] ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Status */}
        <div className="border-t border-white/10 px-4 py-3.5 text-[11px] text-slate-400">
          <div className="flex items-center justify-between">
            <span>SQLite Storage</span>
            <span className="font-semibold text-teal-400">
              {health ? 'Connected' : 'Offline'}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span>Gemini AI</span>
            <span
              className={`font-semibold ${
                health?.gemini_configured ? 'text-teal-400' : 'text-amber-400'
              }`}
            >
              {health?.gemini_configured ? 'Configured' : 'Key Unset'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-[#0F172A] hover:bg-slate-50 lg:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs"
            >
              <span className="font-semibold text-slate-400">
                ClaimSense AI
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-bold text-[#0F172A]">
                {SECTION_LABELS[section]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-[#0F172A] sm:inline-flex">
              <Sparkles className="h-3.5 w-3.5 text-[#0D9488]" />
              {actorRole}
            </span>
            <button
              type="button"
              onClick={refreshData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          {backendError && (
            <div className="mb-5 flex items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>
                  {backendError} (API:{' '}
                  <code className="font-mono">
                    {import.meta.env.VITE_API_BASE_URL ||
                      'http://localhost:5000'}
                  </code>
                  )
                </span>
              </div>
              <button
                type="button"
                onClick={refreshData}
                className="rounded-lg border border-rose-300 bg-white px-3 py-1 font-semibold text-rose-700 hover:bg-rose-50"
              >
                Retry
              </button>
            </div>
          )}

          {section === 'dashboard' && (
            <DashboardPage
              actorRole={actorRole}
              claims={claims}
              stats={stats}
              auditLogs={auditLogs}
              loading={loading}
              onNavigateNewClaim={() => handleNavigate('submit')}
              onNavigateClaims={() => handleNavigate('review')}
              onSelectClaim={(id) => setSelectedClaimId(id)}
            />
          )}

          {section === 'submit' && (
            <NewClaimPage
              actorRole={actorRole}
              policies={policies}
              onPolicyCreated={refreshData}
              onClaimCreated={async (newClaimId) => {
                await refreshData();
                setSection('review');
                setSelectedClaimId(newClaimId);
              }}
              onCancel={() => handleNavigate('dashboard')}
            />
          )}

          {section === 'documents' && (
            <DocumentsPage
              actorRole={actorRole}
              claims={claims}
              onNavigateNewClaim={() => handleNavigate('submit')}
              onDataChanged={refreshData}
            />
          )}

          {section === 'verification' && (
            <VerificationPage
              actorRole={actorRole}
              claims={claims}
              onNavigateNewClaim={() => handleNavigate('submit')}
              onDataChanged={refreshData}
            />
          )}

          {section === 'risk' && (
            <RiskAnalysisPage
              actorRole={actorRole}
              claims={claims}
              onNavigateNewClaim={() => handleNavigate('submit')}
              onDataChanged={refreshData}
            />
          )}

          {section === 'review' && (
            <OfficerReviewPage
              actorRole={actorRole}
              claims={claims}
              loading={loading}
              onDataChanged={refreshData}
            />
          )}

          {section === 'policies' && (
            <PoliciesView
              policies={policies}
              loading={loading}
              actorRole={actorRole}
              onPolicyCreated={refreshData}
            />
          )}

          {section === 'reports' && (
            <ReportsPage claims={claims} stats={stats} reports={reports} />
          )}

          {section === 'audit' && (
            <AuditLogsView
              logs={auditLogs}
              loading={loading}
              claimFilter={auditClaimFilter}
              onClaimFilterChange={setAuditClaimFilter}
            />
          )}
        </main>
      </div>

      <ClaimDetailModal
        claimId={selectedClaimId}
        actorRole={actorRole}
        onClose={() => setSelectedClaimId(null)}
        onUpdated={refreshData}
      />
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}

export default App;
