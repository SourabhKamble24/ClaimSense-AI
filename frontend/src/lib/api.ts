import type {
  AnalyticsResponse,
  AuditLog,
  Claim,
  ClaimStatus,
  CreateClaimPayload,
  HealthResponse,
} from '../types/claim';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'
).replace(/\/+$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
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

  listClaims(filters?: {
    status?: string;
    risk_level?: string;
    claim_type?: string;
    search?: string;
  }): Promise<{ claims: Claim[] }> {
    const params = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') {
      params.set('status', filters.status);
    }
    if (filters?.risk_level && filters.risk_level !== 'all') {
      params.set('risk_level', filters.risk_level);
    }
    if (filters?.claim_type && filters.claim_type !== 'all') {
      params.set('claim_type', filters.claim_type);
    }
    if (filters?.search?.trim()) {
      params.set('search', filters.search.trim());
    }
    const qs = params.toString();
    return request<{ claims: Claim[] }>(`/api/claims${qs ? `?${qs}` : ''}`);
  },

  createClaim(
    payload: CreateClaimPayload,
  ): Promise<{ claim: Claim; audit_logs: AuditLog[] }> {
    return request<{ claim: Claim; audit_logs: AuditLog[] }>('/api/claims', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getClaim(id: number): Promise<{ claim: Claim; audit_logs: AuditLog[] }> {
    return request<{ claim: Claim; audit_logs: AuditLog[] }>(`/api/claims/${id}`);
  },

  analyzeClaim(id: number): Promise<{ claim: Claim; audit_logs: AuditLog[] }> {
    return request<{ claim: Claim; audit_logs: AuditLog[] }>(
      `/api/claims/${id}/analyze`,
      {
        method: 'POST',
      },
    );
  },

  updateClaim(
    id: number,
    payload: { status?: ClaimStatus; reviewer_notes?: string },
  ): Promise<{ claim: Claim; audit_logs: AuditLog[] }> {
    return request<{ claim: Claim; audit_logs: AuditLog[] }>(`/api/claims/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteClaim(id: number): Promise<{ deleted: boolean; id: number }> {
    return request<{ deleted: boolean; id: number }>(`/api/claims/${id}`, {
      method: 'DELETE',
    });
  },

  getAnalytics(): Promise<AnalyticsResponse> {
    return request<AnalyticsResponse>('/api/analytics');
  },
};
