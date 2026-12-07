import json
import os
from datetime import datetime
from typing import Any

from google import genai
from google.genai import types

VALID_PRIORITIES = {"Low", "Medium", "High", "Critical"}


def is_gemini_configured() -> bool:
    """Return True if a non-empty GEMINI_API_KEY is present in the environment."""
    return bool(os.getenv("GEMINI_API_KEY", "").strip())


def _parse_date(value: str | None) -> datetime | None:
    if not value:
        return None
    cleaned = value.strip()
    for fmt in ("%Y-%m-%d", "%Y/%m/%d"):
        try:
            return datetime.strptime(cleaned[:10], fmt)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(cleaned.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        return None


def _strip_json_fence(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:].strip()
    return text


def _priority_from_score(score: int) -> str:
    if score >= 75:
        return "Critical"
    if score >= 50:
        return "High"
    if score >= 25:
        return "Medium"
    return "Low"


def extract_document_fields(
    file_bytes: bytes, mime_type: str, file_name: str
) -> dict[str, Any]:
    """Extract raw text and structured fields from PDF/JPG/PNG using Gemini if configured."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return {
            "processing_status": "manual_review",
            "raw_text": "",
            "extracted_json": {
                "document_category": "unclassified",
                "file_name": file_name,
                "note": "GEMINI_API_KEY not configured; edit extracted fields manually.",
            },
        }

    prompt = """
Extract structured insurance claim document details from the attached file.
Return a strict JSON object with:
{
  "raw_text": <transcribed text or key content from the document>,
  "extracted": {
    "document_category": <"repair_invoice" | "police_report" | "medical_bill" | "damage_photo" | "policy_document" | "other">,
    "invoice_number": <string or null>,
    "invoice_amount": <number or null>,
    "repair_center": <string or null>,
    "vehicle_registration": <string or null>,
    "incident_date": <YYYY-MM-DD or null>,
    "summary": <1-2 sentence summary of what the document shows>
  }
}
Only extract facts visibly present in the document.
""".strip()

    try:
        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=[
                types.Part.from_bytes(data=file_bytes, mime_type=mime_type),
                prompt,
            ],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.1,
            ),
        )
        parsed = json.loads(_strip_json_fence(response.text or "{}"))
        raw_text = str(parsed.get("raw_text") or "")
        extracted = parsed.get("extracted")
        if not isinstance(extracted, dict):
            extracted = {}
        return {
            "processing_status": "completed",
            "raw_text": raw_text,
            "extracted_json": extracted,
        }
    except Exception as exc:
        return {
            "processing_status": "failed",
            "raw_text": "",
            "extracted_json": {
                "error": f"Document extraction failed ({type(exc).__name__})",
                "file_name": file_name,
            },
        }


def _expected_documents_for_type(insurance_type: str) -> list[str]:
    normalized = (insurance_type or "").strip().lower()
    if normalized in {"auto", "motor", "vehicle", "car"}:
        return ["repair_invoice", "damage_photo"]
    if normalized in {"health", "medical"}:
        return ["medical_bill"]
    if normalized in {"property", "home"}:
        return ["damage_photo", "repair_invoice"]
    return ["supporting_document"]


def _compute_deterministic_checks(
    claim: dict[str, Any],
    policy: dict[str, Any] | None,
    documents: list[dict[str, Any]],
    duplicate_claim_ids: list[str],
) -> dict[str, Any]:
    findings: list[dict[str, str]] = []
    indicators: list[dict[str, str]] = []
    score = 10

    # 1. Policy existence & validity
    policy_match = policy is not None
    vehicle_match: bool | None = None
    policy_validity_check = "policy_not_found"

    if policy is None:
        score += 35
        findings.append(
            {
                "check": "Policy Lookup",
                "status": "failed",
                "detail": f"Policy '{claim.get('policy_number')}' was not found in policies table.",
            }
        )
        indicators.append(
            {
                "indicator": "Unverified Policy Number",
                "severity": "Critical",
                "detail": "Submitted policy number does not match any policy on record.",
            }
        )
    else:
        findings.append(
            {
                "check": "Policy Lookup",
                "status": "passed",
                "detail": f"Matched policy {policy['policy_number']} ({policy['holder_name']}).",
            }
        )

        # Policy status & dates
        incident_dt = _parse_date(claim.get("incident_date"))
        valid_from_dt = _parse_date(policy.get("valid_from"))
        valid_to_dt = _parse_date(policy.get("valid_to"))

        if str(policy.get("status", "")).lower() != "active":
            score += 30
            policy_validity_check = "inactive_policy"
            findings.append(
                {
                    "check": "Policy Status",
                    "status": "failed",
                    "detail": f"Policy status is '{policy.get('status')}', not 'active'.",
                }
            )
            indicators.append(
                {
                    "indicator": "Inactive Policy",
                    "severity": "Critical",
                    "detail": f"Policy status is '{policy.get('status')}'.",
                }
            )
        elif incident_dt and valid_from_dt and valid_to_dt:
            if not (valid_from_dt <= incident_dt <= valid_to_dt):
                score += 32
                policy_validity_check = "outside_coverage_dates"
                findings.append(
                    {
                        "check": "Policy Coverage Dates",
                        "status": "failed",
                        "detail": f"Incident date {claim.get('incident_date')} is outside {policy['valid_from']} to {policy['valid_to']}.",
                    }
                )
                indicators.append(
                    {
                        "indicator": "Incident Outside Policy Window",
                        "severity": "Critical",
                        "detail": "Incident occurred outside policy active dates.",
                    }
                )
            else:
                policy_validity_check = "valid"
                findings.append(
                    {
                        "check": "Policy Coverage Dates",
                        "status": "passed",
                        "detail": f"Incident date falls within {policy['valid_from']} to {policy['valid_to']}.",
                    }
                )
        else:
            policy_validity_check = "valid"

        # Coverage limit check
        claim_amount = float(claim.get("claim_amount") or 0)
        coverage_limit = float(policy.get("coverage_limit") or 0)
        if coverage_limit > 0 and claim_amount > coverage_limit:
            score += 22
            if policy_validity_check == "valid":
                policy_validity_check = "exceeds_coverage_limit"
            findings.append(
                {
                    "check": "Coverage Limit",
                    "status": "failed",
                    "detail": f"Claimed ${claim_amount:,.2f} exceeds policy limit of ${coverage_limit:,.2f}.",
                }
            )
            indicators.append(
                {
                    "indicator": "Exceeds Coverage Limit",
                    "severity": "High",
                    "detail": f"Claim exceeds policy coverage cap by ${claim_amount - coverage_limit:,.2f}.",
                }
            )
        elif coverage_limit > 0 and claim_amount >= 0.85 * coverage_limit:
            score += 10
            findings.append(
                {
                    "check": "Coverage Limit",
                    "status": "warning",
                    "detail": f"Claimed ${claim_amount:,.2f} is close to coverage limit (${coverage_limit:,.2f}).",
                }
            )

        # Vehicle registration match
        policy_reg = (policy.get("vehicle_registration") or "").strip().upper()
        claim_reg = (claim.get("vehicle_registration") or "").strip().upper()
        if policy_reg or claim_reg:
            vehicle_match = bool(policy_reg and claim_reg and policy_reg == claim_reg)
            if not vehicle_match:
                score += 24
                findings.append(
                    {
                        "check": "Vehicle Registration Match",
                        "status": "failed",
                        "detail": f"Claim vehicle '{claim_reg or 'N/A'}' does not match policy vehicle '{policy_reg or 'N/A'}'.",
                    }
                )
                indicators.append(
                    {
                        "indicator": "Vehicle Registration Mismatch",
                        "severity": "High",
                        "detail": "Submitted vehicle registration differs from policy record.",
                    }
                )
            else:
                findings.append(
                    {
                        "check": "Vehicle Registration Match",
                        "status": "passed",
                        "detail": f"Vehicle registration {claim_reg} matches policy.",
                    }
                )

    # 2. Duplicate invoice detection
    duplicate_invoice_detected = len(duplicate_claim_ids) > 0
    if duplicate_invoice_detected:
        score += 35
        findings.append(
            {
                "check": "Duplicate Invoice Check",
                "status": "failed",
                "detail": f"Invoice '{claim.get('invoice_number')}' already appears on claim(s): {', '.join(duplicate_claim_ids)}.",
            }
        )
        indicators.append(
            {
                "indicator": "Duplicate Invoice Number",
                "severity": "Critical",
                "detail": f"Shared invoice number with {', '.join(duplicate_claim_ids)}.",
            }
        )
    elif claim.get("invoice_number"):
        findings.append(
            {
                "check": "Duplicate Invoice Check",
                "status": "passed",
                "detail": f"Invoice '{claim.get('invoice_number')}' is unique across claims.",
            }
        )

    # 3. Document & invoice amount check
    extracted_amounts: list[float] = []
    present_categories: set[str] = set()
    for doc in documents:
        extracted = doc.get("extracted") or {}
        if isinstance(extracted, dict):
            cat = str(extracted.get("document_category") or "").strip().lower()
            if cat:
                present_categories.add(cat)
            raw_amt = extracted.get("invoice_amount")
            if raw_amt not in (None, ""):
                try:
                    extracted_amounts.append(float(raw_amt))
                except (TypeError, ValueError):
                    pass

    invoice_amount_match: bool | None = None
    if extracted_amounts:
        claim_amount = float(claim.get("claim_amount") or 0)
        total_extracted = sum(extracted_amounts)
        invoice_amount_match = abs(total_extracted - claim_amount) <= max(
            1.0, 0.02 * claim_amount
        )
        if not invoice_amount_match:
            score += 18
            findings.append(
                {
                    "check": "Invoice Amount Match",
                    "status": "failed",
                    "detail": f"Extracted document amount (${total_extracted:,.2f}) differs from claimed amount (${claim_amount:,.2f}).",
                }
            )
            indicators.append(
                {
                    "indicator": "Invoice Amount Discrepancy",
                    "severity": "High",
                    "detail": f"Extracted ${total_extracted:,.2f} vs claimed ${claim_amount:,.2f}.",
                }
            )
        else:
            findings.append(
                {
                    "check": "Invoice Amount Match",
                    "status": "passed",
                    "detail": f"Extracted document amount (${total_extracted:,.2f}) aligns with claimed amount.",
                }
            )

    # 4. Missing documents check
    expected_docs = _expected_documents_for_type(claim.get("insurance_type", ""))
    if not documents:
        missing_documents = expected_docs
        score += 14
        findings.append(
            {
                "check": "Supporting Documents",
                "status": "warning",
                "detail": f"No documents uploaded yet. Expected: {', '.join(expected_docs)}.",
            }
        )
        indicators.append(
            {
                "indicator": "Missing Supporting Documents",
                "severity": "Medium",
                "detail": "Claim currently has zero uploaded supporting documents.",
            }
        )
    else:
        missing_documents = [
            doc_type
            for doc_type in expected_docs
            if present_categories and doc_type not in present_categories
        ]
        if missing_documents:
            score += 8
            findings.append(
                {
                    "check": "Supporting Documents",
                    "status": "warning",
                    "detail": f"Missing expected document type(s): {', '.join(missing_documents)}.",
                }
            )
        else:
            findings.append(
                {
                    "check": "Supporting Documents",
                    "status": "passed",
                    "detail": f"{len(documents)} document(s) attached to claim.",
                }
            )

    score = max(0, min(100, score))
    priority = _priority_from_score(score)

    return {
        "policy_match": policy_match,
        "vehicle_match": vehicle_match,
        "policy_validity_check": policy_validity_check,
        "invoice_amount_match": invoice_amount_match,
        "missing_documents": missing_documents,
        "duplicate_invoice_detected": duplicate_invoice_detected,
        "duplicate_claim_ids": duplicate_claim_ids,
        "findings": findings,
        "indicators": indicators,
        "score": score,
        "priority": priority,
    }


def verify_and_score_claim(
    claim: dict[str, Any],
    policy: dict[str, Any] | None,
    documents: list[dict[str, Any]],
    duplicate_claim_ids: list[str],
) -> dict[str, Any]:
    """Run factual verification checks and generate AI (or rule-engine) summary & risk analysis."""
    base = _compute_deterministic_checks(claim, policy, documents, duplicate_claim_ids)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()

    if api_key:
        try:
            client = genai.Client(api_key=api_key)
            prompt = f"""
You are ClaimSense AI, an insurance claim verification and fraud risk analyst.
Given the factual database checks and claim record below, produce a concise executive summary, detailed verification report, and refined risk explanation.

Return strict JSON:
{{
  "ai_summary": <2-3 sentence verification summary>,
  "ai_report": <structured multi-point assessment covering policy match, vehicle/coverage alignment, document completeness, and duplicate checks>,
  "priority": <"Low" | "Medium" | "High" | "Critical">,
  "score": <integer 0-100>,
  "explanation": <2-3 sentence risk score justification>
}}

Claim: {json.dumps(claim, default=str)}
Policy: {json.dumps(policy, default=str)}
Factual Checks: {json.dumps(base, default=str)}
""".strip()

            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.2,
                ),
            )
            parsed = json.loads(_strip_json_fence(response.text or "{}"))
            score = int(round(float(parsed.get("score", base["score"]))))
            score = max(0, min(100, score))
            priority = str(parsed.get("priority", "")).strip()
            if priority not in VALID_PRIORITIES:
                priority = _priority_from_score(score)

            return {
                **base,
                "score": score,
                "priority": priority,
                "ai_summary": str(parsed.get("ai_summary") or "").strip()
                or f"Claim {claim['id']} verified with {priority} risk ({score}/100).",
                "ai_report": str(parsed.get("ai_report") or "").strip()
                or "Gemini verification completed.",
                "explanation": str(parsed.get("explanation") or "").strip()
                or f"Risk score {score}/100 assigned by Gemini AI based on policy and document checks.",
            }
        except Exception:
            pass

    ai_summary = (
        f"Claim {claim['id']} evaluated via deterministic verification engine: "
        f"Policy Match={'Yes' if base['policy_match'] else 'No'}, "
        f"Validity={base['policy_validity_check']}, "
        f"Duplicate Invoice={'Detected' if base['duplicate_invoice_detected'] else 'None'}, "
        f"Risk={base['priority']} ({base['score']}/100)."
    )
    ai_report = "\n".join(
        f"- [{f['status'].upper()}] {f['check']}: {f['detail']}"
        for f in base["findings"]
    )
    explanation = (
        f"Assigned {base['priority']} priority (score {base['score']}/100) from "
        f"{len(base['indicators'])} risk indicator(s) across policy, vehicle, document, and duplicate checks."
    )

    return {
        **base,
        "ai_summary": ai_summary,
        "ai_report": ai_report,
        "explanation": explanation,
    }
