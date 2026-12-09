import type {
  ActorRole,
  AuditLog,
  Claim,
  ClaimBundle,
  ClaimDocument,
  CreateClaimPayload,
  CreatePolicyPayload,
  DamageInspection,
  DashboardStats,
  ExtractedFields,
  HealthResponse,
  Policy,
  ReportsResponse,
  RiskAnalysis,
} from '../types/claim';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'
).replace(/\/+$/, '');

async function request<T>(
  path: string,
  init?: RequestInit & { actorRole?: ActorRole },
): Promise<T> {
  const { actorRole, headers, ...rest } = init ?? {};
  const isFormData = rest.body instanceof FormData;

  const finalHeaders: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(actorRole ? { 'X-Actor-Role': actorRole } : {}),
    ...((headers as Record<string, string>) ?? {}),
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: finalHeaders,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof data?.error === 'string'
        ? data.error
        : `Request failed with status ${response.status}`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  getHealth(): Promise<HealthResponse> {
    return request<HealthResponse>('/api/health');
  },

  listPolicies(filters?: {
    search?: string;
    status?: string;
  }): Promise<{ policies: Policy[] }> {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.status && filters.status !== 'all') {
      params.set('status', filters.status);
    }
    const qs = params.toString();
    return request<{ policies: Policy[] }>(`/api/policies${qs ? `?${qs}` : ''}`);
  },

  createPolicy(
    payload: CreatePolicyPayload,
    actorRole: ActorRole,
  ): Promise<{ policy: Policy }> {
    return request<{ policy: Policy }>('/api/policies', {
      method: 'POST',
      actorRole,
      body: JSON.stringify({ ...payload, actorRole }),
    });
  },

  listClaims(filters?: {
    search?: string;
    status?: string;
    priority?: string;
  }): Promise<{ claims: Claim[] }> {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.status && filters.status !== 'all') {
      params.set('status', filters.status);
    }
    if (filters?.priority && filters.priority !== 'all') {
      params.set('priority', filters.priority);
    }
    const qs = params.toString();
    return request<{ claims: Claim[] }>(`/api/claims${qs ? `?${qs}` : ''}`);
  },

  createClaim(
    payload: CreateClaimPayload,
    actorRole: ActorRole,
  ): Promise<ClaimBundle> {
    return request<ClaimBundle>('/api/claims', {
      method: 'POST',
      actorRole,
      body: JSON.stringify({ ...payload, actorRole }),
    });
  },

  getClaimBundle(claimId: string): Promise<ClaimBundle> {
    return request<ClaimBundle>(`/api/claims/${encodeURIComponent(claimId)}`);
  },

  uploadDocument(
    claimId: string,
    file: File,
    actorRole: ActorRole,
    rawText?: string,
  ): Promise<{ document: ClaimDocument; claim_bundle: ClaimBundle }> {
    const formData = new FormData();
    formData.append('file', file);
    if (rawText?.trim()) {
      formData.append('raw_text', rawText.trim());
    }
    return request<{ document: ClaimDocument; claim_bundle: ClaimBundle }>(
      `/api/claims/${encodeURIComponent(claimId)}/documents`,
      {
        method: 'POST',
        actorRole,
        body: formData,
      },
    );
  },

  extractDocument(
    claimId: string,
    documentId: number,
    actorRole: ActorRole,
  ): Promise<{ document: ClaimDocument | null; extracted: ExtractedFields }> {
    return request<{
      document: ClaimDocument | null;
      extracted: ExtractedFields;
    }>(`/api/claims/${encodeURIComponent(claimId)}/extract`, {
      method: 'POST',
      actorRole,
      body: JSON.stringify({ document_id: documentId, actorRole }),
    });
  },

  updateDocument(
    claimId: string,
    docId: number,
    payload: {
      extracted?: ExtractedFields;
      raw_text?: string;
      processing_status?: string;
    },
    actorRole: ActorRole,
  ): Promise<{ document: ClaimDocument; claim_bundle: ClaimBundle }> {
    return request<{ document: ClaimDocument; claim_bundle: ClaimBundle }>(
      `/api/claims/${encodeURIComponent(claimId)}/documents/${docId}`,
      {
        method: 'PATCH',
        actorRole,
        body: JSON.stringify({ ...payload, actorRole }),
      },
    );
  },

  verifyClaim(claimId: string, actorRole: ActorRole): Promise<ClaimBundle> {
    return request<ClaimBundle>(
      `/api/claims/${encodeURIComponent(claimId)}/verify`,
      {
        method: 'POST',
        actorRole,
        body: JSON.stringify({ actorRole }),
      },
    );
  },

  getClaimRisk(claimId: string): Promise<{ risk: RiskAnalysis }> {
    return request<{ risk: RiskAnalysis }>(
      `/api/claims/${encodeURIComponent(claimId)}/risk`,
    );
  },

  askClaimCopilot(
    claimId: string,
    question: string,
    actorRole: ActorRole,
  ): Promise<{ claim_id: string; answer: string }> {
    return request<{ claim_id: string; answer: string }>(
      `/api/claims/${encodeURIComponent(claimId)}/copilot`,
      {
        method: 'POST',
        actorRole,
        body: JSON.stringify({ question, actorRole }),
      },
    );
  },

  inspectDamagePhoto(
    claimId: string,
    documentId: number,
    actorRole: ActorRole,
  ): Promise<{ document: ClaimDocument; inspection: DamageInspection }> {
    return request<{ document: ClaimDocument; inspection: DamageInspection }>(
      `/api/claims/${encodeURIComponent(claimId)}/inspect-photo`,
      {
        method: 'POST',
        actorRole,
        body: JSON.stringify({ document_id: documentId, actorRole }),
      },
    );
  },

  reviewClaim(
    claimId: string,
    payload: {
      decision: 'Approved' | 'Rejected' | 'Additional Documents Required';
      comment: string;
    },
    actorRole: ActorRole,
  ): Promise<ClaimBundle> {
    return request<ClaimBundle>(
      `/api/claims/${encodeURIComponent(claimId)}/review`,
      {
        method: 'POST',
        actorRole,
        body: JSON.stringify({ ...payload, actorRole }),
      },
    );
  },

  updateClaimStatus(
    claimId: string,
    payload: {
      status: 'Approved' | 'Rejected' | 'Additional Documents Required';
      comment: string;
    },
    actorRole: ActorRole,
  ): Promise<ClaimBundle> {
    return request<ClaimBundle>(
      `/api/claims/${encodeURIComponent(claimId)}/status`,
      {
        method: 'PATCH',
        actorRole,
        body: JSON.stringify({ ...payload, actorRole }),
      },
    );
  },

  getDashboardStats(): Promise<DashboardStats> {
    return request<DashboardStats>('/api/dashboard/stats');
  },

  getReports(): Promise<ReportsResponse> {
    return request<ReportsResponse>('/api/reports');
  },

  getAuditLogs(params?: {
    claim_id?: string;
    limit?: number;
  }): Promise<{ audit_logs: AuditLog[] }> {
    const qs = new URLSearchParams();
    if (params?.claim_id?.trim()) qs.set('claim_id', params.claim_id.trim());
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString();
    return request<{ audit_logs: AuditLog[] }>(
      `/api/audit-logs${suffix ? `?${suffix}` : ''}`,
    );
  },
};
