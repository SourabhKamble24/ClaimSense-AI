import json
import os
import secrets
from datetime import datetime, timezone

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS

from analyzer import analyze_claim, is_gemini_configured
from db import add_audit_log, get_connection, init_db, serialize_claim, utc_now_iso

load_dotenv()

app = Flask(__name__)
CORS(app)

init_db()

VALID_STATUSES = {
    "pending",
    "under_review",
    "verified",
    "flagged",
    "approved",
    "rejected",
}


def _generate_claim_number() -> str:
    date_part = datetime.now(timezone.utc).strftime("%Y%m%d")
    suffix = secrets.token_hex(2).upper()
    return f"CLM-{date_part}-{suffix}"


def _status_from_verdict(verdict: str) -> str:
    if verdict == "High Fraud Risk":
        return "flagged"
    if verdict == "Pass":
        return "verified"
    return "under_review"


def _persist_analysis(conn, claim_id: int, analysis: dict) -> dict:
    now = utc_now_iso()
    new_status = _status_from_verdict(analysis["verification_verdict"])

    conn.execute(
        """
        UPDATE claims
        SET risk_score = ?,
            risk_level = ?,
            verification_verdict = ?,
            ai_summary = ?,
            risk_factors_json = ?,
            verification_checks_json = ?,
            recommended_action = ?,
            analysis_source = ?,
            status = ?,
            updated_at = ?
        WHERE id = ?;
        """,
        (
            analysis["risk_score"],
            analysis["risk_level"],
            analysis["verification_verdict"],
            analysis["ai_summary"],
            json.dumps(analysis["risk_factors"]),
            json.dumps(analysis["verification_checks"]),
            analysis["recommended_action"],
            analysis["analysis_source"],
            new_status,
            now,
            claim_id,
        ),
    )

    add_audit_log(
        conn,
        claim_id,
        "AI_ANALYSIS_COMPLETED",
        f"Score: {analysis['risk_score']}/100 ({analysis['risk_level']}), Verdict: {analysis['verification_verdict']}, Source: {analysis['analysis_source']}",
    )
    conn.commit()
    row = conn.execute("SELECT * FROM claims WHERE id = ?;", (claim_id,)).fetchone()
    return serialize_claim(row)


@app.get("/api/health")
def health_check():
    with get_connection() as conn:
        count = conn.execute("SELECT COUNT(*) FROM claims;").fetchone()[0]
    return jsonify(
        {
            "status": "ok",
            "service": "ClaimSense AI Backend",
            "gemini_configured": is_gemini_configured(),
            "claims_count": count,
        }
    )


@app.get("/api/claims")
def list_claims():
    status_filter = request.args.get("status", "").strip()
    risk_filter = request.args.get("risk_level", "").strip()
    type_filter = request.args.get("claim_type", "").strip()
    search = request.args.get("search", "").strip()

    query = "SELECT * FROM claims WHERE 1=1"
    params: list = []

    if status_filter and status_filter != "all":
        query += " AND status = ?"
        params.append(status_filter)

    if risk_filter and risk_filter != "all":
        query += " AND risk_level = ?"
        params.append(risk_filter)

    if type_filter and type_filter != "all":
        query += " AND claim_type = ?"
        params.append(type_filter)

    if search:
        like_term = f"%{search}%"
        query += (
            " AND (claim_number LIKE ? OR policy_number LIKE ? "
            "OR claimant_name LIKE ? OR incident_description LIKE ?)"
        )
        params.extend([like_term, like_term, like_term, like_term])

    query += " ORDER BY datetime(created_at) DESC, id DESC;"

    with get_connection() as conn:
        rows = conn.execute(query, params).fetchall()
    return jsonify({"claims": [serialize_claim(row) for row in rows]})


@app.post("/api/claims")
def create_claim():
    payload = request.get_json(silent=True) or {}

    required_fields = [
        "policy_number",
        "claimant_name",
        "claim_type",
        "incident_date",
        "claimed_amount",
        "incident_description",
    ]
    missing = [
        field
        for field in required_fields
        if payload.get(field) is None or str(payload.get(field)).strip() == ""
    ]
    if missing:
        return (
            jsonify(
                {
                    "error": f"Missing required field(s): {', '.join(missing)}",
                }
            ),
            400,
        )

    try:
        claimed_amount = float(payload["claimed_amount"])
        if claimed_amount <= 0:
            return jsonify({"error": "claimed_amount must be greater than 0"}), 400
    except (TypeError, ValueError):
        return jsonify({"error": "claimed_amount must be a valid number"}), 400

    policy_coverage_limit = payload.get("policy_coverage_limit")
    if policy_coverage_limit not in (None, ""):
        try:
            policy_coverage_limit = float(policy_coverage_limit)
            if policy_coverage_limit < 0:
                return (
                    jsonify({"error": "policy_coverage_limit cannot be negative"}),
                    400,
                )
        except (TypeError, ValueError):
            return (
                jsonify({"error": "policy_coverage_limit must be a valid number"}),
                400,
            )
    else:
        policy_coverage_limit = None

    try:
        prior_claims_count = int(payload.get("prior_claims_count") or 0)
        if prior_claims_count < 0:
            prior_claims_count = 0
    except (TypeError, ValueError):
        return jsonify({"error": "prior_claims_count must be an integer"}), 400

    now = utc_now_iso()
    reported_date = (
        str(payload.get("reported_date") or "").strip()
        or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    )
    claim_number = (
        str(payload.get("claim_number") or "").strip() or _generate_claim_number()
    )

    with get_connection() as conn:
        existing = conn.execute(
            "SELECT id FROM claims WHERE claim_number = ?;", (claim_number,)
        ).fetchone()
        if existing:
            claim_number = _generate_claim_number()

        cursor = conn.execute(
            """
            INSERT INTO claims (
                claim_number, policy_number, claimant_name, claimant_email,
                claimant_phone, claim_type, incident_date, reported_date,
                incident_location, claimed_amount, policy_coverage_limit,
                policy_start_date, prior_claims_count, incident_description,
                supporting_evidence, document_filename, document_content,
                status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?);
            """,
            (
                claim_number,
                str(payload["policy_number"]).strip(),
                str(payload["claimant_name"]).strip(),
                str(payload.get("claimant_email") or "").strip() or None,
                str(payload.get("claimant_phone") or "").strip() or None,
                str(payload["claim_type"]).strip(),
                str(payload["incident_date"]).strip(),
                reported_date,
                str(payload.get("incident_location") or "").strip() or None,
                claimed_amount,
                policy_coverage_limit,
                str(payload.get("policy_start_date") or "").strip() or None,
                prior_claims_count,
                str(payload["incident_description"]).strip(),
                str(payload.get("supporting_evidence") or "").strip() or None,
                str(payload.get("document_filename") or "").strip() or None,
                str(payload.get("document_content") or "").strip() or None,
                now,
                now,
            ),
        )
        claim_id = cursor.lastrowid
        add_audit_log(
            conn,
            claim_id,
            "CLAIM_CREATED",
            f"Submitted {claim_number} for ${claimed_amount:,.2f} ({payload['claim_type']}).",
        )
        conn.commit()

        row = conn.execute("SELECT * FROM claims WHERE id = ?;", (claim_id,)).fetchone()
        claim_dict = serialize_claim(row)

        auto_analyze = payload.get("auto_analyze", True)
        if auto_analyze:
            analysis = analyze_claim(claim_dict)
            claim_dict = _persist_analysis(conn, claim_id, analysis)

        logs = conn.execute(
            "SELECT * FROM audit_logs WHERE claim_id = ? ORDER BY id DESC;",
            (claim_id,),
        ).fetchall()

    return (
        jsonify(
            {
                "claim": claim_dict,
                "audit_logs": [dict(log) for log in logs],
            }
        ),
        201,
    )


@app.get("/api/claims/<int:claim_id>")
def get_claim(claim_id: int):
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM claims WHERE id = ?;", (claim_id,)).fetchone()
        if not row:
            return jsonify({"error": "Claim not found"}), 404
        logs = conn.execute(
            "SELECT * FROM audit_logs WHERE claim_id = ? ORDER BY id DESC;",
            (claim_id,),
        ).fetchall()
    return jsonify(
        {
            "claim": serialize_claim(row),
            "audit_logs": [dict(log) for log in logs],
        }
    )


@app.post("/api/claims/<int:claim_id>/analyze")
def analyze_existing_claim(claim_id: int):
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM claims WHERE id = ?;", (claim_id,)).fetchone()
        if not row:
            return jsonify({"error": "Claim not found"}), 404
        claim_dict = serialize_claim(row)
        analysis = analyze_claim(claim_dict)
        updated_claim = _persist_analysis(conn, claim_id, analysis)
        logs = conn.execute(
            "SELECT * FROM audit_logs WHERE claim_id = ? ORDER BY id DESC;",
            (claim_id,),
        ).fetchall()
    return jsonify(
        {
            "claim": updated_claim,
            "audit_logs": [dict(log) for log in logs],
        }
    )


@app.patch("/api/claims/<int:claim_id>")
def update_claim(claim_id: int):
    payload = request.get_json(silent=True) or {}
    new_status = payload.get("status")
    reviewer_notes = payload.get("reviewer_notes")

    if new_status is not None and new_status not in VALID_STATUSES:
        return (
            jsonify(
                {
                    "error": f"Invalid status. Must be one of: {', '.join(sorted(VALID_STATUSES))}",
                }
            ),
            400,
        )

    with get_connection() as conn:
        existing = conn.execute(
            "SELECT * FROM claims WHERE id = ?;", (claim_id,)
        ).fetchone()
        if not existing:
            return jsonify({"error": "Claim not found"}), 404

        updates = []
        params: list = []

        if new_status is not None:
            updates.append("status = ?")
            params.append(new_status)

        if reviewer_notes is not None:
            updates.append("reviewer_notes = ?")
            params.append(str(reviewer_notes).strip())

        if not updates:
            return jsonify({"error": "No valid fields provided to update"}), 400

        updates.append("updated_at = ?")
        params.append(utc_now_iso())
        params.append(claim_id)

        conn.execute(
            f"UPDATE claims SET {', '.join(updates)} WHERE id = ?;",
            params,
        )

        if new_status is not None and new_status != existing["status"]:
            add_audit_log(
                conn,
                claim_id,
                "STATUS_UPDATED",
                f"Status changed from '{existing['status']}' to '{new_status}'.",
            )
        if reviewer_notes is not None and str(reviewer_notes).strip() != (
            existing["reviewer_notes"] or ""
        ):
            add_audit_log(
                conn,
                claim_id,
                "REVIEWER_NOTE_UPDATED",
                "Adjuster updated reviewer notes.",
            )

        conn.commit()
        row = conn.execute("SELECT * FROM claims WHERE id = ?;", (claim_id,)).fetchone()
        logs = conn.execute(
            "SELECT * FROM audit_logs WHERE claim_id = ? ORDER BY id DESC;",
            (claim_id,),
        ).fetchall()

    return jsonify(
        {
            "claim": serialize_claim(row),
            "audit_logs": [dict(log) for log in logs],
        }
    )


@app.delete("/api/claims/<int:claim_id>")
def delete_claim(claim_id: int):
    with get_connection() as conn:
        existing = conn.execute(
            "SELECT id FROM claims WHERE id = ?;", (claim_id,)
        ).fetchone()
        if not existing:
            return jsonify({"error": "Claim not found"}), 404
        conn.execute("DELETE FROM claims WHERE id = ?;", (claim_id,))
        conn.commit()
    return jsonify({"deleted": True, "id": claim_id})


@app.get("/api/analytics")
def get_analytics():
    with get_connection() as conn:
        summary_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_claims,
                COUNT(risk_score) AS analyzed_claims,
                COALESCE(AVG(risk_score), 0) AS average_risk_score,
                COALESCE(SUM(claimed_amount), 0) AS total_claimed_amount,
                COALESCE(SUM(CASE WHEN status = 'flagged' OR risk_level IN ('High', 'Critical') THEN claimed_amount ELSE 0 END), 0) AS high_risk_exposure,
                COALESCE(SUM(CASE WHEN status IN ('flagged') OR risk_level IN ('High', 'Critical') THEN 1 ELSE 0 END), 0) AS flagged_count,
                COALESCE(SUM(CASE WHEN status IN ('verified', 'approved') THEN 1 ELSE 0 END), 0) AS cleared_count
            FROM claims;
            """
        ).fetchone()

        status_rows = conn.execute(
            """
            SELECT status, COUNT(*) AS count, COALESCE(SUM(claimed_amount), 0) AS amount
            FROM claims
            GROUP BY status
            ORDER BY count DESC;
            """
        ).fetchall()

        risk_rows = conn.execute(
            """
            SELECT COALESCE(risk_level, 'Unanalyzed') AS risk_level, COUNT(*) AS count, COALESCE(SUM(claimed_amount), 0) AS amount
            FROM claims
            GROUP BY COALESCE(risk_level, 'Unanalyzed');
            """
        ).fetchall()

        type_rows = conn.execute(
            """
            SELECT claim_type, COUNT(*) AS count, COALESCE(SUM(claimed_amount), 0) AS amount, COALESCE(AVG(risk_score), 0) AS avg_risk
            FROM claims
            GROUP BY claim_type
            ORDER BY count DESC;
            """
        ).fetchall()

        timeline_rows = conn.execute(
            """
            SELECT substr(created_at, 1, 10) AS date,
                   COUNT(*) AS claims,
                   COALESCE(AVG(risk_score), 0) AS avg_risk,
                   COALESCE(SUM(claimed_amount), 0) AS total_amount
            FROM claims
            GROUP BY substr(created_at, 1, 10)
            ORDER BY date ASC
            LIMIT 30;
            """
        ).fetchall()

        top_risk_rows = conn.execute(
            """
            SELECT * FROM claims
            WHERE risk_score IS NOT NULL
            ORDER BY risk_score DESC, claimed_amount DESC
            LIMIT 5;
            """
        ).fetchall()

    return jsonify(
        {
            "summary": {
                "total_claims": summary_row["total_claims"],
                "analyzed_claims": summary_row["analyzed_claims"],
                "average_risk_score": round(float(summary_row["average_risk_score"]), 1),
                "total_claimed_amount": round(float(summary_row["total_claimed_amount"]), 2),
                "high_risk_exposure": round(float(summary_row["high_risk_exposure"]), 2),
                "flagged_count": summary_row["flagged_count"],
                "cleared_count": summary_row["cleared_count"],
            },
            "status_breakdown": [dict(r) for r in status_rows],
            "risk_distribution": [dict(r) for r in risk_rows],
            "claims_by_type": [
                {
                    "claim_type": r["claim_type"],
                    "count": r["count"],
                    "amount": round(float(r["amount"]), 2),
                    "avg_risk": round(float(r["avg_risk"]), 1),
                }
                for r in type_rows
            ],
            "timeline": [
                {
                    "date": r["date"],
                    "claims": r["claims"],
                    "avg_risk": round(float(r["avg_risk"]), 1),
                    "total_amount": round(float(r["total_amount"]), 2),
                }
                for r in timeline_rows
            ],
            "top_risk_claims": [serialize_claim(r) for r in top_risk_rows],
        }
    )


if __name__ == "__main__":
    port = int(os.getenv("FLASK_PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=True)
