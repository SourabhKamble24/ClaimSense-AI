import base64
import json
import os

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS

from analyzer import (
    extract_document_fields,
    is_gemini_configured,
    verify_and_score_claim,
)
from db import (
    add_audit_log,
    generate_claim_id,
    get_connection,
    init_db,
    serialize_audit_log,
    serialize_claim,
    serialize_document,
    serialize_policy,
    serialize_risk,
    serialize_verification,
    utc_now_iso,
)

load_dotenv()

app = Flask(__name__)
CORS(app)

init_db()

ALLOWED_DOC_EXTENSIONS = {"pdf", "jpg", "jpeg", "png"}
ALLOWED_MIME_BY_EXT = {
    "pdf": "application/pdf",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "png": "image/png",
}


def _run_verification_pipeline(conn, claim_id: str, actor_role: str = "system") -> None:
    """Recompute verification_results and risk_analyses for a claim."""
    claim_row = conn.execute(
        "SELECT * FROM claims WHERE id = ?;", (claim_id,)
    ).fetchone()
    if not claim_row:
        return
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
    documents = [serialize_document(row) for row in doc_rows]

    duplicate_claim_ids: list[str] = []
    invoice_num = (claim.get("invoice_number") or "").strip()
    if invoice_num:
        dup_rows = conn.execute(
            """
            SELECT id FROM claims
            WHERE invoice_number = ? AND id != ?
            ORDER BY id ASC;
            """,
            (invoice_num, claim_id),
        ).fetchall()
        duplicate_claim_ids = [row["id"] for row in dup_rows]

    result = verify_and_score_claim(claim, policy, documents, duplicate_claim_ids)
    now = utc_now_iso()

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
            1 if result["policy_match"] else 0,
            None if result["vehicle_match"] is None else (1 if result["vehicle_match"] else 0),
            result["policy_validity_check"],
            None
            if result["invoice_amount_match"] is None
            else (1 if result["invoice_amount_match"] else 0),
            json.dumps(result["missing_documents"]),
            1 if result["duplicate_invoice_detected"] else 0,
            json.dumps(result["duplicate_claim_ids"]),
            json.dumps(result["findings"]),
            result["ai_summary"],
            result["ai_report"],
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
            result["priority"],
            result["score"],
            json.dumps(result["indicators"]),
            result["explanation"],
            now,
        ),
    )

    add_audit_log(
        conn,
        claim_id,
        actor_role,
        "VERIFICATION_COMPLETED",
        f"Priority: {result['priority']} (score {result['score']}/100), Policy match: {result['policy_match']}.",
    )


def _fetch_full_claim_bundle(conn, claim_id: str) -> dict | None:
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
    doc_rows = conn.execute(
        "SELECT * FROM claim_documents WHERE claim_id = ? ORDER BY id ASC;",
        (claim_id,),
    ).fetchall()
    verif_row = conn.execute(
        "SELECT * FROM verification_results WHERE claim_id = ?;", (claim_id,)
    ).fetchone()
    risk_row = conn.execute(
        "SELECT * FROM risk_analyses WHERE claim_id = ?;", (claim_id,)
    ).fetchone()
    log_rows = conn.execute(
        "SELECT * FROM audit_logs WHERE claim_id = ? ORDER BY id DESC;",
        (claim_id,),
    ).fetchall()

    return {
        "claim": claim,
        "policy": serialize_policy(policy_row),
        "documents": [serialize_document(r) for r in doc_rows],
        "verification": serialize_verification(verif_row),
        "risk": serialize_risk(risk_row),
        "audit_logs": [serialize_audit_log(r) for r in log_rows],
    }


@app.get("/api/health")
def health_check():
    with get_connection() as conn:
        claims_count = conn.execute("SELECT COUNT(*) FROM claims;").fetchone()[0]
        policies_count = conn.execute("SELECT COUNT(*) FROM policies;").fetchone()[0]
    return jsonify(
        {
            "status": "ok",
            "service": "ClaimSense AI Backend",
            "gemini_configured": is_gemini_configured(),
            "claims_count": claims_count,
            "policies_count": policies_count,
        }
    )


@app.get("/api/policies")
def list_policies():
    search = request.args.get("search", "").strip()
    status_filter = request.args.get("status", "").strip()
    like_term = f"%{search}%"

    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT * FROM policies
            WHERE (? = '' OR status = ?)
              AND (? = '' OR policy_number LIKE ? OR holder_name LIKE ? OR vehicle_registration LIKE ?)
            ORDER BY policy_number ASC;
            """,
            (
                status_filter,
                status_filter,
                search,
                like_term,
                like_term,
                like_term,
            ),
        ).fetchall()
    return jsonify({"policies": [serialize_policy(r) for r in rows]})


@app.post("/api/policies")
def create_policy():
    payload = request.get_json(silent=True) or {}
    required = [
        "policy_number",
        "holder_name",
        "insurance_type",
        "valid_from",
        "valid_to",
        "coverage_limit",
    ]
    missing = [
        f
        for f in required
        if payload.get(f) is None or str(payload.get(f)).strip() == ""
    ]
    if missing:
        return (
            jsonify({"error": f"Missing required field(s): {', '.join(missing)}"}),
            400,
        )

    try:
        coverage_limit = float(payload["coverage_limit"])
        if coverage_limit <= 0:
            return jsonify({"error": "coverage_limit must be greater than 0"}), 400
    except (TypeError, ValueError):
        return jsonify({"error": "coverage_limit must be a valid number"}), 400

    policy_number = str(payload["policy_number"]).strip()
    status = str(payload.get("status") or "active").strip()

    with get_connection() as conn:
        existing = conn.execute(
            "SELECT policy_number FROM policies WHERE policy_number = ?;",
            (policy_number,),
        ).fetchone()
        if existing:
            return (
                jsonify({"error": f"Policy '{policy_number}' already exists."}),
                409,
            )

        conn.execute(
            """
            INSERT INTO policies (
                policy_number, holder_name, holder_email, insurance_type,
                vehicle_registration, vehicle_model, valid_from, valid_to,
                coverage_limit, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
            """,
            (
                policy_number,
                str(payload["holder_name"]).strip(),
                str(payload.get("holder_email") or "").strip() or None,
                str(payload["insurance_type"]).strip(),
                str(payload.get("vehicle_registration") or "").strip() or None,
                str(payload.get("vehicle_model") or "").strip() or None,
                str(payload["valid_from"]).strip(),
                str(payload["valid_to"]).strip(),
                coverage_limit,
                status,
            ),
        )
        add_audit_log(
            conn,
            None,
            "admin",
            "POLICY_CREATED",
            f"Added policy {policy_number} for {payload['holder_name']}.",
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM policies WHERE policy_number = ?;", (policy_number,)
        ).fetchone()

    return jsonify({"policy": serialize_policy(row)}), 201


@app.get("/api/claims")
def list_claims():
    search = request.args.get("search", "").strip()
    status_filter = request.args.get("status", "").strip()
    priority_filter = request.args.get("priority", "").strip()

    if status_filter == "all":
        status_filter = ""
    if priority_filter == "all":
        priority_filter = ""

    like_term = f"%{search}%"

    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT c.*,
                   r.priority AS risk_priority,
                   r.score AS risk_score,
                   v.policy_match AS policy_match,
                   v.duplicate_invoice_detected AS duplicate_invoice_detected
            FROM claims c
            LEFT JOIN risk_analyses r ON r.claim_id = c.id
            LEFT JOIN verification_results v ON v.claim_id = c.id
            WHERE (? = '' OR c.status = ?)
              AND (? = '' OR r.priority = ?)
              AND (
                  ? = ''
                  OR c.id LIKE ?
                  OR c.customer_name LIKE ?
                  OR c.policy_number LIKE ?
                  OR COALESCE(c.invoice_number, '') LIKE ?
                  OR c.incident_description LIKE ?
              )
            ORDER BY c.submitted_at DESC, c.id DESC;
            """,
            (
                status_filter,
                status_filter,
                priority_filter,
                priority_filter,
                search,
                like_term,
                like_term,
                like_term,
                like_term,
                like_term,
            ),
        ).fetchall()

    claims = []
    for row in rows:
        item = dict(row)
        item["policy_match"] = (
            None if item.get("policy_match") is None else bool(item["policy_match"])
        )
        item["duplicate_invoice_detected"] = bool(
            item.get("duplicate_invoice_detected")
        )
        claims.append(item)

    return jsonify({"claims": claims})


@app.post("/api/claims")
def create_claim():
    payload = request.get_json(silent=True) or {}
    required = [
        "customer_name",
        "policy_number",
        "insurance_type",
        "incident_date",
        "incident_description",
        "claim_amount",
    ]
    missing = [
        f
        for f in required
        if payload.get(f) is None or str(payload.get(f)).strip() == ""
    ]
    if missing:
        return (
            jsonify({"error": f"Missing required field(s): {', '.join(missing)}"}),
            400,
        )

    try:
        claim_amount = float(payload["claim_amount"])
        if claim_amount <= 0:
            return jsonify({"error": "claim_amount must be greater than 0"}), 400
    except (TypeError, ValueError):
        return jsonify({"error": "claim_amount must be a valid number"}), 400

    now = utc_now_iso()
    status = str(payload.get("status") or "submitted").strip()

    with get_connection() as conn:
        claim_id = str(payload.get("id") or "").strip() or generate_claim_id(conn)
        existing = conn.execute(
            "SELECT id FROM claims WHERE id = ?;", (claim_id,)
        ).fetchone()
        if existing:
            claim_id = generate_claim_id(conn)

        conn.execute(
            """
            INSERT INTO claims (
                id, customer_name, customer_email, policy_number,
                insurance_type, vehicle_registration, incident_date,
                incident_description, claim_amount, status, repair_center,
                invoice_number, submitted_at, updated_at, officer_comment
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
            """,
            (
                claim_id,
                str(payload["customer_name"]).strip(),
                str(payload.get("customer_email") or "").strip() or None,
                str(payload["policy_number"]).strip(),
                str(payload["insurance_type"]).strip(),
                str(payload.get("vehicle_registration") or "").strip() or None,
                str(payload["incident_date"]).strip(),
                str(payload["incident_description"]).strip(),
                claim_amount,
                status,
                str(payload.get("repair_center") or "").strip() or None,
                str(payload.get("invoice_number") or "").strip() or None,
                now,
                now,
                str(payload.get("officer_comment") or "").strip() or None,
            ),
        )
        add_audit_log(
            conn,
            claim_id,
            "claimant",
            "CLAIM_SUBMITTED",
            f"Submitted {claim_id} under policy {payload['policy_number']} for ${claim_amount:,.2f}.",
        )
        _run_verification_pipeline(conn, claim_id, actor_role="system")
        conn.commit()
        bundle = _fetch_full_claim_bundle(conn, claim_id)

    return jsonify(bundle), 201


@app.get("/api/claims/<claim_id>")
def get_claim(claim_id: str):
    with get_connection() as conn:
        bundle = _fetch_full_claim_bundle(conn, claim_id)
    if bundle is None:
        return jsonify({"error": "Claim not found"}), 404
    return jsonify(bundle)


@app.patch("/api/claims/<claim_id>")
def update_claim(claim_id: str):
    payload = request.get_json(silent=True) or {}
    new_status = payload.get("status")
    officer_comment = payload.get("officer_comment")

    if new_status is None and officer_comment is None:
        return jsonify({"error": "Provide status or officer_comment to update"}), 400

    with get_connection() as conn:
        existing = conn.execute(
            "SELECT * FROM claims WHERE id = ?;", (claim_id,)
        ).fetchone()
        if not existing:
            return jsonify({"error": "Claim not found"}), 404

        status_val = (
            str(new_status).strip() if new_status is not None else existing["status"]
        )
        comment_val = (
            str(officer_comment).strip()
            if officer_comment is not None
            else existing["officer_comment"]
        )

        conn.execute(
            """
            UPDATE claims
            SET status = ?, officer_comment = ?, updated_at = ?
            WHERE id = ?;
            """,
            (status_val, comment_val, utc_now_iso(), claim_id),
        )

        if new_status is not None and status_val != existing["status"]:
            add_audit_log(
                conn,
                claim_id,
                "officer",
                "STATUS_UPDATED",
                f"Status changed from '{existing['status']}' to '{status_val}'.",
            )
        if officer_comment is not None:
            add_audit_log(
                conn,
                claim_id,
                "officer",
                "OFFICER_COMMENT_UPDATED",
                "Officer updated claim review comment.",
            )

        conn.commit()
        bundle = _fetch_full_claim_bundle(conn, claim_id)

    return jsonify(bundle)


@app.post("/api/claims/<claim_id>/documents")
def upload_claim_document(claim_id: str):
    with get_connection() as conn:
        existing = conn.execute(
            "SELECT id FROM claims WHERE id = ?;", (claim_id,)
        ).fetchone()
        if not existing:
            return jsonify({"error": "Claim not found"}), 404

    file_name = ""
    file_bytes = b""
    file_type = ""
    encoded_data = ""

    if "file" in request.files:
        uploaded = request.files["file"]
        file_name = (uploaded.filename or "").strip()
        if not file_name:
            return jsonify({"error": "Uploaded file must have a filename"}), 400
        ext = file_name.rsplit(".", 1)[-1].lower() if "." in file_name else ""
        if ext not in ALLOWED_DOC_EXTENSIONS:
            return (
                jsonify({"error": "Only PDF, JPG, and PNG documents are supported."}),
                400,
            )
        file_bytes = uploaded.read()
        file_type = uploaded.mimetype or ALLOWED_MIME_BY_EXT[ext]
        b64 = base64.b64encode(file_bytes).decode("ascii")
        encoded_data = f"data:{file_type};base64,{b64}"
    else:
        payload = request.get_json(silent=True) or {}
        file_name = str(payload.get("file_name") or "").strip()
        raw_b64 = str(payload.get("file_path_or_base64") or "").strip()
        if not file_name or not raw_b64:
            return (
                jsonify(
                    {
                        "error": "Provide a multipart 'file' or JSON 'file_name' and 'file_path_or_base64'."
                    }
                ),
                400,
            )
        ext = file_name.rsplit(".", 1)[-1].lower() if "." in file_name else ""
        if ext not in ALLOWED_DOC_EXTENSIONS:
            return (
                jsonify({"error": "Only PDF, JPG, and PNG documents are supported."}),
                400,
            )
        file_type = str(payload.get("file_type") or ALLOWED_MIME_BY_EXT[ext]).strip()
        b64_payload = raw_b64.split(",", 1)[-1] if "," in raw_b64 else raw_b64
        try:
            file_bytes = base64.b64decode(b64_payload, validate=True)
        except Exception:
            return jsonify({"error": "Invalid base64 document payload"}), 400
        encoded_data = raw_b64

    file_size = len(file_bytes)
    extraction = extract_document_fields(file_bytes, file_type, file_name)
    now = utc_now_iso()

    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO claim_documents (
                claim_id, file_name, file_type, file_size,
                file_path_or_base64, upload_status, processing_status,
                raw_text, extracted_json, uploaded_at
            ) VALUES (?, ?, ?, ?, ?, 'uploaded', ?, ?, ?, ?);
            """,
            (
                claim_id,
                file_name,
                file_type,
                file_size,
                encoded_data,
                extraction["processing_status"],
                extraction["raw_text"],
                json.dumps(extraction["extracted_json"]),
                now,
            ),
        )
        doc_id = cursor.lastrowid
        add_audit_log(
            conn,
            claim_id,
            "claimant",
            "DOCUMENT_UPLOADED",
            f"Uploaded {file_name} ({file_size} bytes, status: {extraction['processing_status']}).",
        )
        _run_verification_pipeline(conn, claim_id, actor_role="system")
        conn.commit()
        doc_row = conn.execute(
            "SELECT * FROM claim_documents WHERE id = ?;", (doc_id,)
        ).fetchone()
        bundle = _fetch_full_claim_bundle(conn, claim_id)

    return (
        jsonify(
            {
                "document": serialize_document(doc_row),
                "claim_bundle": bundle,
            }
        ),
        201,
    )


@app.patch("/api/claims/<claim_id>/documents/<int:doc_id>")
def update_claim_document(claim_id: str, doc_id: int):
    payload = request.get_json(silent=True) or {}

    with get_connection() as conn:
        doc_row = conn.execute(
            "SELECT * FROM claim_documents WHERE id = ? AND claim_id = ?;",
            (doc_id, claim_id),
        ).fetchone()
        if not doc_row:
            return jsonify({"error": "Document not found for this claim"}), 404

        raw_text = (
            str(payload["raw_text"])
            if "raw_text" in payload and payload["raw_text"] is not None
            else doc_row["raw_text"]
        )
        processing_status = (
            str(payload["processing_status"]).strip()
            if payload.get("processing_status")
            else "edited"
        )

        if "extracted_json" in payload:
            val = payload["extracted_json"]
            extracted_str = val if isinstance(val, str) else json.dumps(val)
        elif "extracted" in payload:
            extracted_str = json.dumps(payload["extracted"])
        else:
            extracted_str = doc_row["extracted_json"]

        conn.execute(
            """
            UPDATE claim_documents
            SET raw_text = ?, extracted_json = ?, processing_status = ?
            WHERE id = ? AND claim_id = ?;
            """,
            (raw_text, extracted_str, processing_status, doc_id, claim_id),
        )
        add_audit_log(
            conn,
            claim_id,
            "officer",
            "DOCUMENT_FIELDS_EDITED",
            f"Updated extracted fields for document #{doc_id} ({doc_row['file_name']}).",
        )
        _run_verification_pipeline(conn, claim_id, actor_role="system")
        conn.commit()

        updated_doc = conn.execute(
            "SELECT * FROM claim_documents WHERE id = ?;", (doc_id,)
        ).fetchone()
        bundle = _fetch_full_claim_bundle(conn, claim_id)

    return jsonify(
        {
            "document": serialize_document(updated_doc),
            "claim_bundle": bundle,
        }
    )


@app.get("/api/dashboard/stats")
def dashboard_stats():
    with get_connection() as conn:
        summary = conn.execute(
            """
            SELECT
                COUNT(*) AS total_claims,
                COALESCE(SUM(claim_amount), 0) AS total_claimed_amount,
                COALESCE(SUM(CASE WHEN status IN ('approved', 'verified') THEN 1 ELSE 0 END), 0) AS approved_or_verified_count,
                COALESCE(SUM(CASE WHEN status IN ('flagged', 'rejected') THEN 1 ELSE 0 END), 0) AS flagged_or_rejected_count
            FROM claims;
            """
        ).fetchone()

        risk_summary = conn.execute(
            """
            SELECT
                COALESCE(AVG(score), 0) AS average_risk_score,
                COALESCE(SUM(CASE WHEN priority IN ('High', 'Critical') THEN 1 ELSE 0 END), 0) AS high_priority_count
            FROM risk_analyses;
            """
        ).fetchone()

        policies_count = conn.execute("SELECT COUNT(*) FROM policies;").fetchone()[0]
        documents_count = conn.execute(
            "SELECT COUNT(*) FROM claim_documents;"
        ).fetchone()[0]
        duplicate_count = conn.execute(
            "SELECT COUNT(*) FROM verification_results WHERE duplicate_invoice_detected = 1;"
        ).fetchone()[0]

        priority_rows = conn.execute(
            """
            SELECT priority, COUNT(*) AS count
            FROM risk_analyses
            GROUP BY priority;
            """
        ).fetchall()

        status_rows = conn.execute(
            """
            SELECT status, COUNT(*) AS count, COALESCE(SUM(claim_amount), 0) AS amount
            FROM claims
            GROUP BY status;
            """
        ).fetchall()

    return jsonify(
        {
            "total_claims": summary["total_claims"],
            "total_claimed_amount": round(float(summary["total_claimed_amount"]), 2),
            "approved_or_verified_count": summary["approved_or_verified_count"],
            "flagged_or_rejected_count": summary["flagged_or_rejected_count"],
            "average_risk_score": round(float(risk_summary["average_risk_score"]), 1),
            "high_priority_count": risk_summary["high_priority_count"],
            "policies_count": policies_count,
            "documents_count": documents_count,
            "duplicate_invoices_count": duplicate_count,
            "priority_breakdown": [dict(r) for r in priority_rows],
            "status_breakdown": [dict(r) for r in status_rows],
        }
    )


@app.get("/api/reports")
def get_reports():
    with get_connection() as conn:
        claims_by_type = conn.execute(
            """
            SELECT c.insurance_type,
                   COUNT(*) AS claim_count,
                   COALESCE(SUM(c.claim_amount), 0) AS total_amount,
                   COALESCE(AVG(r.score), 0) AS avg_risk_score
            FROM claims c
            LEFT JOIN risk_analyses r ON r.claim_id = c.id
            GROUP BY c.insurance_type
            ORDER BY claim_count DESC;
            """
        ).fetchall()

        verification_reports = conn.execute(
            """
            SELECT c.id AS claim_id,
                   c.customer_name,
                   c.policy_number,
                   c.insurance_type,
                   c.claim_amount,
                   c.status,
                   v.policy_match,
                   v.vehicle_match,
                   v.policy_validity_check,
                   v.invoice_amount_match,
                   v.duplicate_invoice_detected,
                   v.ai_summary,
                   v.ai_report,
                   v.verified_at,
                   r.priority,
                   r.score
            FROM claims c
            LEFT JOIN verification_results v ON v.claim_id = c.id
            LEFT JOIN risk_analyses r ON r.claim_id = c.id
            ORDER BY COALESCE(r.score, 0) DESC, c.submitted_at DESC;
            """
        ).fetchall()

    return jsonify(
        {
            "claims_by_insurance_type": [
                {
                    "insurance_type": r["insurance_type"],
                    "claim_count": r["claim_count"],
                    "total_amount": round(float(r["total_amount"]), 2),
                    "avg_risk_score": round(float(r["avg_risk_score"]), 1),
                }
                for r in claims_by_type
            ],
            "verification_reports": [dict(r) for r in verification_reports],
        }
    )


@app.get("/api/audit-logs")
def list_audit_logs():
    claim_id = request.args.get("claim_id", "").strip()
    limit_raw = request.args.get("limit", "100").strip()
    try:
        limit = max(1, min(500, int(limit_raw)))
    except ValueError:
        limit = 100

    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT * FROM audit_logs
            WHERE (? = '' OR claim_id = ?)
            ORDER BY id DESC
            LIMIT ?;
            """,
            (claim_id, claim_id, limit),
        ).fetchall()

    return jsonify({"audit_logs": [serialize_audit_log(r) for r in rows]})


if __name__ == "__main__":
    port = int(os.getenv("FLASK_PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=True)
