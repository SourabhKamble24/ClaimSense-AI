import json
import os
import sqlite3
from datetime import datetime, timezone

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "claimsense.db")


def utc_now_iso() -> str:
    """Return the current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    """Create a SQLite connection with row factory and foreign keys enabled."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    """Initialize empty SQLite tables if they do not already exist."""
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS claims (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                claim_number TEXT NOT NULL UNIQUE,
                policy_number TEXT NOT NULL,
                claimant_name TEXT NOT NULL,
                claimant_email TEXT,
                claimant_phone TEXT,
                claim_type TEXT NOT NULL,
                incident_date TEXT NOT NULL,
                reported_date TEXT NOT NULL,
                incident_location TEXT,
                claimed_amount REAL NOT NULL,
                policy_coverage_limit REAL,
                policy_start_date TEXT,
                prior_claims_count INTEGER NOT NULL DEFAULT 0,
                incident_description TEXT NOT NULL,
                supporting_evidence TEXT,
                document_filename TEXT,
                document_content TEXT,
                status TEXT NOT NULL DEFAULT 'pending',
                risk_score INTEGER,
                risk_level TEXT,
                verification_verdict TEXT,
                ai_summary TEXT,
                risk_factors_json TEXT,
                verification_checks_json TEXT,
                recommended_action TEXT,
                analysis_source TEXT,
                reviewer_notes TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                claim_id INTEGER NOT NULL,
                action TEXT NOT NULL,
                details TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (claim_id) REFERENCES claims(id) ON DELETE CASCADE
            );
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_claims_risk_level ON claims(risk_level);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_audit_claim_id ON audit_logs(claim_id);"
        )
        conn.commit()


def serialize_claim(row: sqlite3.Row) -> dict:
    """Convert a SQLite claim row into a JSON-serializable dictionary."""
    data = dict(row)
    raw_factors = data.pop("risk_factors_json", None)
    raw_checks = data.pop("verification_checks_json", None)

    try:
        data["risk_factors"] = json.loads(raw_factors) if raw_factors else []
    except (TypeError, json.JSONDecodeError):
        data["risk_factors"] = []

    try:
        data["verification_checks"] = json.loads(raw_checks) if raw_checks else []
    except (TypeError, json.JSONDecodeError):
        data["verification_checks"] = []

    return data


def add_audit_log(
    conn: sqlite3.Connection, claim_id: int, action: str, details: str = ""
) -> None:
    """Insert an audit trail entry for a claim."""
    conn.execute(
        """
        INSERT INTO audit_logs (claim_id, action, details, created_at)
        VALUES (?, ?, ?, ?);
        """,
        (claim_id, action, details, utc_now_iso()),
    )
