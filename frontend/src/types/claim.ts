export type ClaimStatus =
  | 'pending'
  | 'under_review'
  | 'verified'
  | 'flagged'
  | 'approved'
  | 'rejected';

export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export type VerificationVerdict =
  | 'Pass'
  | 'Needs Manual Review'
  | 'High Fraud Risk';

export interface RiskFactor {
  factor: string;
  severity: string;
  detail: string;
}

export interface VerificationCheck {
  check_name: string;
  status: 'passed' | 'warning' | 'failed' | string;
  notes: string;
}

export interface Claim {
  id: number;
  claim_number: string;
  policy_number: string;
  claimant_name: string;
  claimant_email: string | null;
  claimant_phone: string | null;
  claim_type: string;
  incident_date: string;
  reported_date: string;
  incident_location: string | null;
  claimed_amount: number;
  policy_coverage_limit: number | null;
  policy_start_date: string | null;
  prior_claims_count: number;
  incident_description: string;
  supporting_evidence: string | null;
  document_filename: string | null;
  document_content: string | null;
  status: ClaimStatus;
  risk_score: number | null;
  risk_level: RiskLevel | null;
  verification_verdict: VerificationVerdict | null;
  ai_summary: string | null;
  risk_factors: RiskFactor[];
  verification_checks: VerificationCheck[];
  recommended_action: string | null;
  analysis_source: string | null;
  reviewer_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: number;
  claim_id: number;
  action: string;
  details: string | null;
  created_at: string;
}

export interface CreateClaimPayload {
  policy_number: string;
  claimant_name: string;
  claimant_email?: string;
  claimant_phone?: string;
  claim_type: string;
  incident_date: string;
  reported_date?: string;
  incident_location?: string;
  claimed_amount: number;
  policy_coverage_limit?: number | null;
  policy_start_date?: string;
  prior_claims_count?: number;
  incident_description: string;
  supporting_evidence?: string;
  document_filename?: string;
  document_content?: string;
  auto_analyze?: boolean;
}

export interface HealthResponse {
  status: string;
  service: string;
  gemini_configured: boolean;
  claims_count: number;
}

export interface AnalyticsResponse {
  summary: {
    total_claims: number;
    analyzed_claims: number;
    average_risk_score: number;
    total_claimed_amount: number;
    high_risk_exposure: number;
    flagged_count: number;
    cleared_count: number;
  };
  status_breakdown: Array<{
    status: string;
    count: number;
    amount: number;
  }>;
  risk_distribution: Array<{
    risk_level: string;
    count: number;
    amount: number;
  }>;
  claims_by_type: Array<{
    claim_type: string;
    count: number;
    amount: number;
    avg_risk: number;
  }>;
  timeline: Array<{
    date: string;
    claims: number;
    avg_risk: number;
    total_amount: number;
  }>;
  top_risk_claims: Claim[];
}
