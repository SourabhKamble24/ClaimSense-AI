import json
import sqlite3
from datetime import datetime
from typing import Any

from ai_service import (
    GeminiConfigurationError,
    GeminiServiceError,
    generate_verification_report_with_gemini,
)
from db import (
    add_audit_log,
    serialize_claim,
    serialize_document,
    serialize_policy,
    utc_now_iso,
)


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


def _normalize_token(value: str | None) -> str:
    return (value or "").strip().upper()


def _detect_document_roles(documents: list[dict[str, Any]]) -> dict[str, bool]:
    """Detect whether uploaded documents cover repair invoice and damage photo."""
    has_repair_invoice = False
    has_damage_photo = False

    for doc in documents:
        file_name = (doc.get("file_name") or "").lower()
        file_type = (doc.get("file_type") or "").lower()
        extracted = doc.get("extracted") or {}
        if not isinstance(extracted, dict):
            extracted = {}

        if (
            extracted.get("invoiceNumber")
            or extracted.get("repairAmount") is not None
            or "invoice" in file_name
            or "bill" in file_name
            or "estimate" in file_name
            or file_type == "application/pdf"
        ):
            has_repair_invoice = True

        if (
            "damage" in file_name
            or "photo" in file_name
            or "img" in file_name
            or file_type.startswith("image/")
        ):
            has_damage_photo = True

    return {
        "has_repair_invoice": has_repair_invoice,
        "has_damage_photo": has_damage_photo,
    }


def _find_duplicate_invoices(
    conn: sqlite3.Connection,
    claim: dict[str, Any],
    documents: list[dict[str, Any]],
) -> list[str]:
    """Query stored claims and claim_documents in SQLite for duplicate invoice numbers."""
    claim_id = claim["id"]
    invoice_candidates: set[str] = set()

    claim_inv = _normalize_token(claim.get("invoice_number"))
    if claim_inv:
        invoice_candidates.add(claim_inv)

    for doc in documents:
        extracted = doc.get("extracted") or {}
        if isinstance(extracted, dict):
            doc_inv = _normalize_token(
                extracted.get("invoiceNumber") or extracted.get("invoice_number")
            )
            if doc_inv:
                invoice_candidates.add(doc_inv)

    if not invoice_candidates:
        return []

    duplicate_ids: set[str] = set()

    for inv in invoice_candidates:
        claim_rows = conn.execute(
            """
            SELECT id FROM claims
            WHERE UPPER(TRIM(COALESCE(invoice_number, ''))) = ?
              AND id != ?;
            """,
            (inv, claim_id),
        ).fetchall()
        for row in claim_rows:
            duplicate_ids.add(row["id"])

        other_docs = conn.execute(
            """
            SELECT claim_id, extracted_json
            FROM claim_documents
            WHERE claim_id != ? AND extracted_json IS NOT NULL;
            """,
            (claim_id,),
        ).fetchall()
        for doc_row in other_docs:
            try:
                parsed = json.loads(doc_row["extracted_json"] or "{}")
            except (TypeError, json.JSONDecodeError):
                parsed = {}
            if isinstance(parsed, dict):
                other_inv = _normalize_token(
                    parsed.get("invoiceNumber") or parsed.get("invoice_number")
                )
                if other_inv and other_inv == inv:
                    duplicate_ids.add(doc_row["claim_id"])

    return sorted(duplicate_ids)


def run_deterministic_checks(
    conn: sqlite3.Connection, claim_id: str
) -> dict[str, Any] | None:
    """Execute deterministic SQLite verification checks and compute explainable risk."""
    claim_row = conn.execute(
        "SELECT * FROM claims WHERE id = ?;", (claim_id,)
    ).fetchone()
    if not claim_row:
        return None
    claim = serialize_claim(claim_row)

    policy_row = conn.execute(
        "SELECT * FROM policies WHERE policy_number = ?;",
        (claim["policy_number"],),
    ).fetchone()
    policy = serialize_policy(policy_row)

    doc_rows = conn.execute(
        "SELECT * FROM claim_documents WHERE claim_id = ? ORDER BY id ASC;",
        (claim_id,),
    ).fetchall()
    documents = [serialize_document(r) for r in doc_rows]

    findings: list[dict[str, Any]] = []
    indicators: list[dict[str, Any]] = []
    total_points = 0

    # a) Policy number comparison (claim vs policies table & extracted documents)
    policy_match = policy is not None
    extracted_policy_numbers = [
        _normalize_token(
            (doc.get("extracted") or {}).get("policyNumber")
            or (doc.get("extracted") or {}).get("policy_number")
        )
        for doc in documents
        if isinstance(doc.get("extracted"), dict)
    ]
    extracted_policy_numbers = [p for p in extracted_policy_numbers if p]

    if not policy_match:
        total_points += 35
        findings.append(
            {
                "rule_code": "RULE_POLICY_NOT_FOUND",
                "check": "Policy Number Comparison",
                "status": "mismatch",
                "detail": f"Submitted policy number '{claim['policy_number']}' was not found in policies table.",
            }
        )
        indicators.append(
            {
                "rule_code": "RULE_POLICY_NOT_FOUND",
                "points": 35,
                "description": "Submitted policy number does not match an existing policy record.",
                "evidence": {
                    "claim_policy_number": claim["policy_number"],
                    "matched_policy": None,
                },
            }
        )
    else:
        findings.append(
            {
                "rule_code": "RULE_POLICY_MATCHED",
                "check": "Policy Number Comparison",
                "status": "passed",
                "detail": f"Policy '{policy['policy_number']}' matched holder '{policy['holder_name']}'.",
            }
        )
        mismatched_doc_policies = [
            p
            for p in extracted_policy_numbers
            if p != _normalize_token(policy["policy_number"])
        ]
        if mismatched_doc_policies:
            total_points += 20
            findings.append(
                {
                    "rule_code": "RULE_DOC_POLICY_MISMATCH",
                    "check": "Document Policy Number Comparison",
                    "status": "mismatch",
                    "detail": f"Extracted document policy number(s) {mismatched_doc_policies} differ from '{policy['policy_number']}'.",
                }
            )
            indicators.append(
                {
                    "rule_code": "RULE_DOC_POLICY_MISMATCH",
                    "points": 20,
                    "description": "Policy number extracted from uploaded document differs from claim policy.",
                    "evidence": {
                        "claim_policy_number": policy["policy_number"],
                        "document_policy_numbers": mismatched_doc_policies,
                    },
                }
            )

    # b) Vehicle registration comparison
    claim_reg = _normalize_token(claim.get("vehicle_registration"))
    policy_reg = _normalize_token(policy.get("vehicle_registration")) if policy else ""
    doc_regs = [
        _normalize_token(
            (doc.get("extracted") or {}).get("vehicleRegistration")
            or (doc.get("extracted") or {}).get("vehicle_registration")
        )
        for doc in documents
        if isinstance(doc.get("extracted"), dict)
    ]
    doc_regs = [r for r in doc_regs if r]

    vehicle_match: bool | None = None
    if policy_reg or claim_reg or doc_regs:
        target_reg = policy_reg or claim_reg
        claim_vs_policy_ok = (not policy_reg or not claim_reg) or (claim_reg == policy_reg)
        doc_vs_target_ok = all(r == target_reg for r in doc_regs) if (target_reg and doc_regs) else True
        vehicle_match = claim_vs_policy_ok and doc_vs_target_ok

        if not vehicle_match:
            total_points += 25
            findings.append(
                {
                    "rule_code": "RULE_VEHICLE_MISMATCH",
                    "check": "Vehicle Registration Comparison",
                    "status": "mismatch",
                    "detail": f"Vehicle registration discrepancy detected (claim: '{claim_reg or 'N/A'}', policy: '{policy_reg or 'N/A'}', docs: {doc_regs or ['N/A']}).",
                }
            )
            indicators.append(
                {
                    "rule_code": "RULE_VEHICLE_MISMATCH",
                    "points": 25,
                    "description": "Vehicle registration differs across claim, policy, or uploaded documents.",
                    "evidence": {
                        "claim_vehicle_registration": claim_reg or None,
                        "policy_vehicle_registration": policy_reg or None,
                        "document_vehicle_registrations": doc_regs,
                    },
                }
            )
        else:
            findings.append(
                {
                    "rule_code": "RULE_VEHICLE_MATCHED",
                    "check": "Vehicle Registration Comparison",
                    "status": "passed",
                    "detail": f"Vehicle registration '{target_reg}' is consistent across records.",
                }
            )

    # c) Policy validity date check (incident_date between valid_from and valid_to)
    policy_validity_check = "policy_not_found"
    if policy is not None:
        incident_dt = _parse_date(claim.get("incident_date"))
        valid_from_dt = _parse_date(policy.get("valid_from"))
        valid_to_dt = _parse_date(policy.get("valid_to"))

        if str(policy.get("status", "")).lower() != "active":
            total_points += 30
            policy_validity_check = "policy_inactive"
            findings.append(
                {
                    "rule_code": "RULE_POLICY_INACTIVE",
                    "check": "Policy Validity Date & Status Check",
                    "status": "mismatch",
                    "detail": f"Policy status is '{policy.get('status')}' rather than 'active'.",
                }
            )
            indicators.append(
                {
                    "rule_code": "RULE_POLICY_INACTIVE",
                    "points": 30,
                    "description": "Policy is not in active status.",
                    "evidence": {"policy_status": policy.get("status")},
                }
            )
        elif incident_dt and valid_from_dt and valid_to_dt:
            if not (valid_from_dt <= incident_dt <= valid_to_dt):
                total_points += 30
                policy_validity_check = "outside_validity_dates"
                findings.append(
                    {
                        "rule_code": "RULE_OUTSIDE_VALIDITY",
                        "check": "Policy Validity Date & Status Check",
                        "status": "mismatch",
                        "detail": f"Incident date '{claim['incident_date']}' is outside policy validity ({policy['valid_from']} to {policy['valid_to']}).",
                    }
                )
                indicators.append(
                    {
                        "rule_code": "RULE_OUTSIDE_VALIDITY",
                        "points": 30,
                        "description": "Incident date falls outside the policy effective date range.",
                        "evidence": {
                            "incident_date": claim["incident_date"],
                            "valid_from": policy["valid_from"],
                            "valid_to": policy["valid_to"],
                        },
                    }
                )
            else:
                policy_validity_check = "valid"
                findings.append(
                    {
                        "rule_code": "RULE_VALIDITY_PASSED",
                        "check": "Policy Validity Date & Status Check",
                        "status": "passed",
                        "detail": f"Incident date '{claim['incident_date']}' is within {policy['valid_from']} to {policy['valid_to']}.",
                    }
                )
        else:
            policy_validity_check = "unparseable_dates"
            total_points += 10
            findings.append(
                {
                    "rule_code": "RULE_DATE_PARSE_WARNING",
                    "check": "Policy Validity Date & Status Check",
                    "status": "warning",
                    "detail": "Could not parse incident or policy validity dates for comparison.",
                }
            )

        # Coverage limit check
        claim_amount = float(claim.get("claim_amount") or 0)
        coverage_limit = float(policy.get("coverage_limit") or 0)
        if coverage_limit > 0 and claim_amount > coverage_limit:
            total_points += 20
            findings.append(
                {
                    "rule_code": "RULE_OVER_COVERAGE_LIMIT",
                    "check": "Coverage Limit Check",
                    "status": "mismatch",
                    "detail": f"Claimed amount (${claim_amount:,.2f}) exceeds policy coverage limit (${coverage_limit:,.2f}).",
                }
            )
            indicators.append(
                {
                    "rule_code": "RULE_OVER_COVERAGE_LIMIT",
                    "points": 20,
                    "description": "Claimed amount exceeds policy coverage limit.",
                    "evidence": {
                        "claim_amount": claim_amount,
                        "coverage_limit": coverage_limit,
                    },
                }
            )

    # d) Invoice & repair estimate amount comparison
    extracted_amounts: list[float] = []
    for doc in documents:
        extracted = doc.get("extracted") or {}
        if isinstance(extracted, dict):
            raw_amt = extracted.get("repairAmount")
            if raw_amt is None:
                raw_amt = extracted.get("invoice_amount")
            if raw_amt not in (None, ""):
                try:
                    extracted_amounts.append(float(raw_amt))
                except (TypeError, ValueError):
                    pass

    invoice_amount_match: bool | None = None
    if extracted_amounts:
        claim_amount = float(claim.get("claim_amount") or 0)
        doc_total = sum(extracted_amounts)
        invoice_amount_match = abs(doc_total - claim_amount) <= max(
            1.0, 0.02 * claim_amount
        )
        if not invoice_amount_match:
            total_points += 20
            findings.append(
                {
                    "rule_code": "RULE_AMOUNT_DISCREPANCY",
                    "check": "Invoice & Repair Estimate Amount Comparison",
                    "status": "mismatch",
                    "detail": f"Extracted repair/invoice amount (${doc_total:,.2f}) differs from claimed amount (${claim_amount:,.2f}).",
                }
            )
            indicators.append(
                {
                    "rule_code": "RULE_AMOUNT_DISCREPANCY",
                    "points": 20,
                    "description": "Claimed amount differs from extracted repair/invoice amount.",
                    "evidence": {
                        "claim_amount": claim_amount,
                        "extracted_repair_amounts": extracted_amounts,
                        "extracted_total": doc_total,
                    },
                }
            )
        else:
            findings.append(
                {
                    "rule_code": "RULE_AMOUNT_MATCHED",
                    "check": "Invoice & Repair Estimate Amount Comparison",
                    "status": "passed",
                    "detail": f"Extracted repair/invoice amount (${doc_total:,.2f}) aligns with claimed amount.",
                }
            )
    else:
        findings.append(
            {
                "rule_code": "RULE_AMOUNT_UNEXTRACTED",
                "check": "Invoice & Repair Estimate Amount Comparison",
                "status": "warning",
                "detail": "No extracted repair/invoice amount available yet to compare against claimed amount.",
            }
        )

    # e) Missing supporting document detection (repair invoice vs damage photo)
    doc_roles = _detect_document_roles(documents)
    missing_documents: list[str] = []
    if not doc_roles["has_repair_invoice"]:
        missing_documents.append("repair_invoice")
        total_points += 12
        indicators.append(
            {
                "rule_code": "RULE_MISSING_INVOICE",
                "points": 12,
                "description": "Missing repair invoice or cost estimate document.",
                "evidence": {"uploaded_document_count": len(documents)},
            }
        )
    if not doc_roles["has_damage_photo"]:
        missing_documents.append("damage_photo")
        total_points += 8
        indicators.append(
            {
                "rule_code": "RULE_MISSING_DAMAGE_PHOTO",
                "points": 8,
                "description": "Missing damage photo evidence.",
                "evidence": {"uploaded_document_count": len(documents)},
            }
        )

    if missing_documents:
        findings.append(
            {
                "rule_code": "RULE_MISSING_DOCUMENTS",
                "check": "Supporting Document Completeness",
                "status": "warning",
                "detail": f"Missing supporting document(s): {', '.join(missing_documents)}.",
            }
        )
    else:
        findings.append(
            {
                "rule_code": "RULE_DOCUMENTS_COMPLETE",
                "check": "Supporting Document Completeness",
                "status": "passed",
                "detail": "Both repair invoice and damage photo evidence are present.",
            }
        )

    # f) Duplicate invoice detection
    duplicate_claim_ids = _find_duplicate_invoices(conn, claim, documents)
    duplicate_invoice_detected = len(duplicate_claim_ids) > 0
    if duplicate_invoice_detected:
        total_points += 35
        findings.append(
            {
                "rule_code": "RULE_DUPLICATE_INVOICE",
                "check": "Duplicate Invoice Detection",
                "status": "mismatch",
                "detail": f"Invoice number matches existing claim(s): {', '.join(duplicate_claim_ids)}. Requires officer review.",
            }
        )
        indicators.append(
            {
                "rule_code": "RULE_DUPLICATE_INVOICE",
                "points": 35,
                "description": "Invoice number also appears in another stored claim or document.",
                "evidence": {
                    "claim_invoice_number": claim.get("invoice_number"),
                    "duplicate_claim_ids": duplicate_claim_ids,
                },
            }
        )
    else:
        findings.append(
            {
                "rule_code": "RULE_NO_DUPLICATE_INVOICE",
                "check": "Duplicate Invoice Detection",
                "status": "passed",
                "detail": "No duplicate invoice number found across stored claims or documents.",
            }
        )

    score = max(0, min(100, total_points))
    priority = "High" if score >= 60 else ("Medium" if score >= 25 else "Low")

    explanation = (
        f"Risk priority '{priority}' (score {score}/100) computed from {len(indicators)} triggered rule(s): "
        + (
            ", ".join(f"{ind['rule_code']} (+{ind['points']})" for ind in indicators)
            if indicators
            else "no discrepancy rules triggered"
        )
        + "."
    )

    return {
        "claim": claim,
        "policy": policy,
        "documents": documents,
        "verification": {
            "policy_match": policy_match,
            "vehicle_match": vehicle_match,
            "policy_validity_check": policy_validity_check,
            "invoice_amount_match": invoice_amount_match,
            "missing_documents": missing_documents,
            "duplicate_invoice_detected": duplicate_invoice_detected,
            "duplicate_claim_ids": duplicate_claim_ids,
            "findings": findings,
        },
        "risk": {
            "priority": priority,
            "score": score,
            "indicators": indicators,
            "explanation": explanation,
        },
    }


def verify_and_persist_claim(
    conn: sqlite3.Connection,
    claim_id: str,
    actor_role: str = "system",
    use_gemini_report: bool = True,
) -> dict[str, Any] | None:
    """Run deterministic checks, optionally generate Gemini report, and persist results."""
    bundle = run_deterministic_checks(conn, claim_id)
    if bundle is None:
        return None

    verif = bundle["verification"]
    risk = bundle["risk"]
    now = utc_now_iso()

    ai_summary = ""
    ai_report = ""

    if use_gemini_report:
        try:
            report_data = generate_verification_report_with_gemini(
                bundle["claim"], bundle["policy"], verif, risk
            )
            ai_summary = report_data["ai_summary"]
            ai_report = report_data["ai_report"]
        except (GeminiConfigurationError, GeminiServiceError) as exc:
            ai_summary = (
                f"Deterministic verification completed ({risk['priority']} priority, {risk['score']}/100). "
                f"Gemini narrative unavailable: {exc}"
            )
            ai_report = "\n".join(
                f"- [{f['status'].upper()}] {f['check']} ({f['rule_code']}): {f['detail']}"
                for f in verif["findings"]
            )
    else:
        ai_summary = (
            f"Deterministic verification completed: {risk['priority']} priority ({risk['score']}/100), "
            f"policy match={verif['policy_match']}, duplicate invoice={verif['duplicate_invoice_detected']}."
        )
        ai_report = "\n".join(
            f"- [{f['status'].upper()}] {f['check']} ({f['rule_code']}): {f['detail']}"
            for f in verif["findings"]
        )

    conn.execute(
        """
        INSERT INTO verification_results (
            claim_id, policy_match, vehicle_match, policy_validity_check,
            invoice_amount_match, missing_documents_json,
            duplicate_invoice_detected, duplicate_claim_ids_json,
            findings_json, ai_summary, ai_report, verified_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(claim_id) DO UPDATE SET
            policy_match = excluded.policy_match,
            vehicle_match = excluded.vehicle_match,
            policy_validity_check = excluded.policy_validity_check,
            invoice_amount_match = excluded.invoice_amount_match,
            missing_documents_json = excluded.missing_documents_json,
            duplicate_invoice_detected = excluded.duplicate_invoice_detected,
            duplicate_claim_ids_json = excluded.duplicate_claim_ids_json,
            findings_json = excluded.findings_json,
            ai_summary = excluded.ai_summary,
            ai_report = excluded.ai_report,
            verified_at = excluded.verified_at;
        """,
        (
            claim_id,
            1 if verif["policy_match"] else 0,
            None if verif["vehicle_match"] is None else (1 if verif["vehicle_match"] else 0),
            verif["policy_validity_check"],
            None
            if verif["invoice_amount_match"] is None
            else (1 if verif["invoice_amount_match"] else 0),
            json.dumps(verif["missing_documents"]),
            1 if verif["duplicate_invoice_detected"] else 0,
            json.dumps(verif["duplicate_claim_ids"]),
            json.dumps(verif["findings"]),
            ai_summary,
            ai_report,
            now,
        ),
    )

    conn.execute(
        """
        INSERT INTO risk_analyses (
            claim_id, priority, score, indicators_json, explanation, analyzed_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(claim_id) DO UPDATE SET
            priority = excluded.priority,
            score = excluded.score,
            indicators_json = excluded.indicators_json,
            explanation = excluded.explanation,
            analyzed_at = excluded.analyzed_at;
        """,
        (
            claim_id,
            risk["priority"],
            risk["score"],
            json.dumps(risk["indicators"]),
            risk["explanation"],
            now,
        ),
    )

    add_audit_log(
        conn,
        claim_id,
        actor_role,
        "CLAIM_VERIFIED",
        f"Verification completed: priority={risk['priority']} (score={risk['score']}), policy_match={verif['policy_match']}, duplicate_invoice={verif['duplicate_invoice_detected']}.",
    )

    return {
        **verif,
        "ai_summary": ai_summary,
        "ai_report": ai_report,
        "verified_at": now,
        "risk": {**risk, "analyzed_at": now},
    }
