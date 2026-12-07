import json
import os
from datetime import datetime
from typing import Any

from google import genai
from google.genai import types

VALID_RISK_LEVELS = {"Low", "Medium", "High", "Critical"}
VALID_VERDICTS = {"Pass", "Needs Manual Review", "High Fraud Risk"}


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


def _derive_risk_level(score: int) -> str:
    if score >= 75:
        return "Critical"
    if score >= 50:
        return "High"
    if score >= 25:
        return "Medium"
    return "Low"


def _derive_verdict(score: int) -> str:
    if score >= 60:
        return "High Fraud Risk"
    if score >= 30:
        return "Needs Manual Review"
    return "Pass"


def _normalize_result(raw: dict[str, Any], source: str) -> dict[str, Any]:
    try:
        score = int(round(float(raw.get("risk_score", 35))))
    except (TypeError, ValueError):
        score = 35
    score = max(0, min(100, score))

    risk_level = str(raw.get("risk_level", "")).strip()
    if risk_level not in VALID_RISK_LEVELS:
        risk_level = _derive_risk_level(score)

    verdict = str(raw.get("verification_verdict", "")).strip()
    if verdict not in VALID_VERDICTS:
        verdict = _derive_verdict(score)

    factors = []
    for item in raw.get("risk_factors") or []:
        if isinstance(item, dict):
            factors.append(
                {
                    "factor": str(item.get("factor", "Risk Indicator")).strip(),
                    "severity": str(item.get("severity", "Medium")).strip(),
                    "detail": str(item.get("detail", "")).strip(),
                }
            )

    checks = []
    for item in raw.get("verification_checks") or []:
        if isinstance(item, dict):
            checks.append(
                {
                    "check_name": str(item.get("check_name", "Verification Check")).strip(),
                    "status": str(item.get("status", "warning")).strip().lower(),
                    "notes": str(item.get("notes", "")).strip(),
                }
            )

    return {
        "risk_score": score,
        "risk_level": risk_level,
        "verification_verdict": verdict,
        "ai_summary": str(raw.get("ai_summary", "Analysis completed.")).strip(),
        "risk_factors": factors,
        "verification_checks": checks,
        "recommended_action": str(
            raw.get("recommended_action", "Review claim evidence and verify policy coverage.")
        ).strip(),
        "analysis_source": source,
    }


def _build_gemini_prompt(claim: dict[str, Any]) -> str:
    claim_payload = {
        "claim_number": claim.get("claim_number"),
        "policy_number": claim.get("policy_number"),
        "claim_type": claim.get("claim_type"),
        "incident_date": claim.get("incident_date"),
        "reported_date": claim.get("reported_date"),
        "incident_location": claim.get("incident_location"),
        "claimed_amount": claim.get("claimed_amount"),
        "policy_coverage_limit": claim.get("policy_coverage_limit"),
        "policy_start_date": claim.get("policy_start_date"),
        "prior_claims_count": claim.get("prior_claims_count"),
        "incident_description": claim.get("incident_description"),
        "supporting_evidence": claim.get("supporting_evidence"),
        "document_filename": claim.get("document_filename"),
        "document_content": (claim.get("document_content") or "")[:6000],
    }

    return f"""
You are ClaimSense AI, an expert insurance claims verification and fraud risk analyst.
Evaluate the following insurance claim objectively based ONLY on the provided fields. Do not invent facts that are not in the record; if information is missing, note it as missing evidence.

Return a strict JSON object with this exact schema:
{{
  "risk_score": <integer 0-100 where 0 is minimal risk and 100 is extreme fraud/anomaly risk>,
  "risk_level": <"Low" | "Medium" | "High" | "Critical">,
  "verification_verdict": <"Pass" | "Needs Manual Review" | "High Fraud Risk">,
  "ai_summary": <2-4 sentence executive verification and risk assessment>,
  "risk_factors": [
    {{
      "factor": <short title>,
      "severity": <"Low" | "Medium" | "High" | "Critical">,
      "detail": <concise factual explanation citing values from the claim>
    }}
  ],
  "verification_checks": [
    {{
      "check_name": <e.g. "Policy Coverage & Timing", "Amount vs. Limit Ratio", "Narrative Consistency", "Supporting Evidence Completeness", "Prior Claims History">,
      "status": <"passed" | "warning" | "failed">,
      "notes": <concise factual check result>
    }}
  ],
  "recommended_action": <clear operational next step for the claims adjuster>
}}

Claim Record:
{json.dumps(claim_payload, indent=2)}
""".strip()


def analyze_with_rules(claim: dict[str, Any], fallback_reason: str) -> dict[str, Any]:
    """Deterministic verification & risk scoring used when Gemini API is unavailable."""
    score = 12
    risk_factors: list[dict[str, str]] = []
    checks: list[dict[str, str]] = []

    claimed_amount = float(claim.get("claimed_amount") or 0)
    coverage_limit = claim.get("policy_coverage_limit")
    prior_claims = int(claim.get("prior_claims_count") or 0)
    description = (claim.get("incident_description") or "").strip()
    evidence = (claim.get("supporting_evidence") or "").strip()
    doc_content = (claim.get("document_content") or "").strip()

    incident_dt = _parse_date(claim.get("incident_date"))
    reported_dt = _parse_date(claim.get("reported_date"))
    policy_start_dt = _parse_date(claim.get("policy_start_date"))

    # 1. Coverage limit ratio
    if coverage_limit and float(coverage_limit) > 0:
        ratio = claimed_amount / float(coverage_limit)
        if ratio > 1.0:
            score += 28
            risk_factors.append(
                {
                    "factor": "Claim Exceeds Policy Limit",
                    "severity": "Critical",
                    "detail": f"Claimed ${claimed_amount:,.2f} exceeds policy limit of ${float(coverage_limit):,.2f} ({ratio:.0%}).",
                }
            )
            checks.append(
                {
                    "check_name": "Coverage Limit Alignment",
                    "status": "failed",
                    "notes": f"Requested payout exceeds limit by ${claimed_amount - float(coverage_limit):,.2f}.",
                }
            )
        elif ratio >= 0.85:
            score += 14
            risk_factors.append(
                {
                    "factor": "Near-Limit Claim Ratio",
                    "severity": "Medium",
                    "detail": f"Claimed amount is {ratio:.0%} of the ${float(coverage_limit):,.2f} coverage cap.",
                }
            )
            checks.append(
                {
                    "check_name": "Coverage Limit Alignment",
                    "status": "warning",
                    "notes": f"Claim utilizes {ratio:.0%} of total policy limit.",
                }
            )
        else:
            checks.append(
                {
                    "check_name": "Coverage Limit Alignment",
                    "status": "passed",
                    "notes": f"Claim represents {ratio:.0%} of available coverage limit.",
                }
            )
    else:
        score += 6
        checks.append(
            {
                "check_name": "Coverage Limit Alignment",
                "status": "warning",
                "notes": "Policy coverage limit was not provided for verification.",
            }
        )

    # 2. Policy timing & reporting delay
    if policy_start_dt and incident_dt:
        days_since_start = (incident_dt - policy_start_dt).days
        if days_since_start < 0:
            score += 35
            risk_factors.append(
                {
                    "factor": "Incident Before Policy Effective Date",
                    "severity": "Critical",
                    "detail": f"Incident date ({claim.get('incident_date')}) precedes policy start ({claim.get('policy_start_date')}).",
                }
            )
            checks.append(
                {
                    "check_name": "Policy Effective Window",
                    "status": "failed",
                    "notes": "Incident occurred prior to policy inception.",
                }
            )
        elif days_since_start <= 30:
            score += 18
            risk_factors.append(
                {
                    "factor": "Early Policy Claim",
                    "severity": "High",
                    "detail": f"Incident occurred only {days_since_start} day(s) after policy inception.",
                }
            )
            checks.append(
                {
                    "check_name": "Policy Effective Window",
                    "status": "warning",
                    "notes": f"Claim filed {days_since_start} days after policy start.",
                }
            )
        else:
            checks.append(
                {
                    "check_name": "Policy Effective Window",
                    "status": "passed",
                    "notes": f"Policy active for {days_since_start} days prior to incident.",
                }
            )

    if incident_dt and reported_dt:
        report_delay = (reported_dt - incident_dt).days
        if report_delay < 0:
            score += 25
            risk_factors.append(
                {
                    "factor": "Invalid Reporting Timeline",
                    "severity": "High",
                    "detail": "Reported date is earlier than the incident date.",
                }
            )
            checks.append(
                {
                    "check_name": "Reporting Timeliness",
                    "status": "failed",
                    "notes": "Reported date precedes incident date.",
                }
            )
        elif report_delay > 30:
            score += 15
            risk_factors.append(
                {
                    "factor": "Delayed Incident Reporting",
                    "severity": "Medium",
                    "detail": f"Claim was reported {report_delay} days after the incident.",
                }
            )
            checks.append(
                {
                    "check_name": "Reporting Timeliness",
                    "status": "warning",
                    "notes": f"Reported {report_delay} days post-incident (>30 day threshold).",
                }
            )
        else:
            checks.append(
                {
                    "check_name": "Reporting Timeliness",
                    "status": "passed",
                    "notes": f"Reported within {report_delay} day(s) of incident.",
                }
            )

    # 3. Prior claims frequency
    if prior_claims >= 3:
        score += 20
        risk_factors.append(
            {
                "factor": "Elevated Prior Claims Frequency",
                "severity": "High",
                "detail": f"Claimant has {prior_claims} prior claims on record.",
            }
        )
        checks.append(
            {
                "check_name": "Prior Claims History",
                "status": "failed",
                "notes": f"{prior_claims} prior claims exceed standard frequency threshold.",
            }
        )
    elif prior_claims >= 1:
        score += 7
        checks.append(
            {
                "check_name": "Prior Claims History",
                "status": "warning",
                "notes": f"{prior_claims} prior claim(s) recorded.",
            }
        )
    else:
        checks.append(
            {
                "check_name": "Prior Claims History",
                "status": "passed",
                "notes": "No prior claims reported.",
            }
        )

    # 4. Supporting evidence & narrative completeness
    if not evidence and not doc_content:
        score += 16
        risk_factors.append(
            {
                "factor": "Missing Supporting Documentation",
                "severity": "Medium",
                "detail": "No supporting evidence summary or attached document text was provided.",
            }
        )
        checks.append(
            {
                "check_name": "Evidence Completeness",
                "status": "failed",
                "notes": "No receipts, reports, or attachments included.",
            }
        )
    else:
        checks.append(
            {
                "check_name": "Evidence Completeness",
                "status": "passed",
                "notes": "Supporting evidence or document record supplied.",
            }
        )

    if len(description) < 40:
        score += 10
        risk_factors.append(
            {
                "factor": "Sparse Incident Narrative",
                "severity": "Low",
                "detail": "Incident description is brief and lacks detailed factual context.",
            }
        )
        checks.append(
            {
                "check_name": "Narrative Detail",
                "status": "warning",
                "notes": "Incident description is under 40 characters.",
            }
        )
    else:
        checks.append(
            {
                "check_name": "Narrative Detail",
                "status": "passed",
                "notes": "Incident narrative contains sufficient detail for review.",
            }
        )

    score = max(0, min(100, score))
    risk_level = _derive_risk_level(score)
    verdict = _derive_verdict(score)

    if verdict == "High Fraud Risk":
        action = "Escalate to Special Investigations Unit (SIU) and freeze payout pending document authentication."
    elif verdict == "Needs Manual Review":
        action = "Assign to senior claims adjuster to request missing corroborating documents and verify timeline."
    else:
        action = "Proceed with standard settlement verification and disbursement approval."

    summary = (
        f"Rule-based verification scored claim {claim.get('claim_number')} at {score}/100 ({risk_level} risk). "
        f"Verdict: {verdict}. ({fallback_reason})"
    )

    return {
        "risk_score": score,
        "risk_level": risk_level,
        "verification_verdict": verdict,
        "ai_summary": summary,
        "risk_factors": risk_factors,
        "verification_checks": checks,
        "recommended_action": action,
        "analysis_source": "rule-engine-fallback",
    }


def analyze_claim(claim: dict[str, Any]) -> dict[str, Any]:
    """Analyze a claim using Google Gemini AI, falling back to deterministic rules if unconfigured."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return analyze_with_rules(
            claim,
            "GEMINI_API_KEY is not set in backend/.env; used deterministic rule engine.",
        )

    try:
        client = genai.Client(api_key=api_key)
        prompt = _build_gemini_prompt(claim)
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.2,
            ),
        )
        raw_text = (response.text or "").strip()
        if raw_text.startswith("```"):
            raw_text = raw_text.strip("`")
            if raw_text.lower().startswith("json"):
                raw_text = raw_text[4:].strip()
        parsed = json.loads(raw_text)
        return _normalize_result(parsed, source="gemini-2.5-flash")
    except Exception as exc:
        return analyze_with_rules(
            claim,
            f"Gemini API call failed ({type(exc).__name__}); used deterministic rule engine.",
        )
