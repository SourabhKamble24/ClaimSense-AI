export type ActorRole = 'Customer' | 'Insurance Officer' | 'Admin';

export type RiskPriority = 'Low' | 'Medium' | 'High';

export interface Policy {
  policy_number: string;
  holder_name: string;
  holder_email: string | null;
  insurance_type: string;
  vehicle_registration: string | null;
  vehicle_model: string | null;
  valid_from: string;
  valid_to: string;
  coverage_limit: number;
  status: string;
}

export interface CreatePolicyPayload {
  policy_number: string;
  holder_name: string;
  holder_email?: string;
  insurance_type: string;
  vehicle_registration?: string;
  vehicle_model?: string;
  valid_from: string;
  valid_to: string;
  coverage_limit: number;
  status?: string;
}

export interface Claim {
  id: string;
  customer_name: string;
  customer_email: string | null;
  policy_number: string;
  insurance_type: string;
  vehicle_registration: string | null;
  incident_date: string;
  incident_description: string;
  claim_amount: number;
  status: string;
  repair_center: string | null;
  invoice_number: string | null;
  submitted_at: string;
  updated_at: string;
  officer_comment: string | null;
  risk_priority?: RiskPriority | null;
  risk_score?: number | null;
  policy_match?: boolean | null;
  duplicate_invoice_detected?: boolean;
}

export interface CreateClaimPayload {
  customer_name: string;
  customer_email?: string;
  policy_number: string;
  insurance_type: string;
  vehicle_registration?: string;
  incident_date: string;
  incident_description: string;
  claim_amount: number;
  repair_center?: string;
  invoice_number?: string;
  actorRole?: ActorRole;
}

export interface DamageInspection {
  visibleDamage: string;
  affectedParts: string[];
  severity: 'Minor' | 'Moderate' | 'Severe' | 'Unclear' | string;
  matchesDescription: boolean | null;
  consistencyNote: string;
}

export interface ExtractedFields {
  policyNumber?: string | null;
  customerName?: string | null;
  vehicleRegistration?: string | null;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  repairAmount?: number | null;
  policyValidFrom?: string | null;
  policyValidTo?: string | null;
  repairCenter?: string | null;
  damageInspection?: DamageInspection;
  [key: string]: unknown;
}

export interface ClaimDocument {
  id: number;
  claim_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  file_path_or_base64: string;
  upload_status: string;
  processing_status: string;
  raw_text: string | null;
  extracted_json: string | null;
  extracted: ExtractedFields;
  uploaded_at: string;
}

export interface VerificationFinding {
  rule_code: string;
  check: string;
  status: 'passed' | 'warning' | 'mismatch' | string;
  detail: string;
}

export interface VerificationResult {
  claim_id: string;
  policy_match: boolean;
  vehicle_match: boolean | null;
  policy_validity_check: string;
  invoice_amount_match: boolean | null;
  missing_documents: string[];
  duplicate_invoice_detected: boolean;
  duplicate_claim_ids: string[];
  findings: VerificationFinding[];
  ai_summary: string | null;
  ai_report: string | null;
  verified_at: string;
}

export interface RiskIndicator {
  rule_code: string;
  points: number;
  description: string;
  evidence: Record<string, unknown>;
}

export interface RiskAnalysis {
  claim_id: string;
  priority: RiskPriority;
  score: number;
  indicators: RiskIndicator[];
  explanation: string | null;
  analyzed_at: string;
}

export interface AuditLog {
  id: number;
  claim_id: string | null;
  actor_role: string;
  action: string;
  details: string | null;
  created_at: string;
}

export interface ClaimBundle {
  claim: Claim;
  policy: Policy | null;
  documents: ClaimDocument[];
  verification: VerificationResult | null;
  risk: RiskAnalysis | null;
  audit_logs: AuditLog[];
}

export interface HealthResponse {
  status: string;
  service: string;
  gemini_configured: boolean;
  claims_count: number;
  policies_count: number;
}

export interface DashboardStats {
  total_claims: number;
  total_claimed_amount: number;
  approved_or_verified_count: number;
  flagged_or_rejected_count: number;
  average_risk_score: number;
  high_priority_count: number;
  policies_count: number;
  documents_count: number;
  duplicate_invoices_count: number;
  priority_breakdown: Array<{ priority: string; count: number }>;
  status_breakdown: Array<{ status: string; count: number; amount: number }>;
}

export interface ReportsResponse {
  claims_by_insurance_type: Array<{
    insurance_type: string;
    claim_count: number;
    total_amount: number;
    avg_risk_score: number;
  }>;
  verification_reports: Array<{
    claim_id: string;
    customer_name: string;
    policy_number: string;
    insurance_type: string;
    claim_amount: number;
    status: string;
    policy_match: number | null;
    vehicle_match: number | null;
    policy_validity_check: string | null;
    invoice_amount_match: number | null;
    duplicate_invoice_detected: number | null;
    ai_summary: string | null;
    ai_report: string | null;
    verified_at: string | null;
    priority: RiskPriority | null;
    score: number | null;
  }>;
}
