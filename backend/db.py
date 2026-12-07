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
    """Initialize all six empty SQLite tables on startup."""
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS policies (
                policy_number TEXT PRIMARY KEY,
                holder_name TEXT NOT NULL,
                holder_email TEXT,
                insurance_type TEXT NOT NULL,
                vehicle_registration TEXT,
                vehicle_model TEXT,
                valid_from TEXT NOT NULL,
                valid_to TEXT NOT NULL,
                coverage_limit REAL NOT NULL,
                status TEXT NOT NULL DEFAULT 'active'
            );
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS claims (
                id TEXT PRIMARY KEY,
                customer_name TEXT NOT NULL,
                customer_email TEXT,
                policy_number TEXT NOT NULL,
                insurance_type TEXT NOT NULL,
                vehicle_registration TEXT,
                incident_date TEXT NOT NULL,
                incident_description TEXT NOT NULL,
                claim_amount REAL NOT NULL,
                status TEXT NOT NULL DEFAULT 'submitted',
                repair_center TEXT,
                invoice_number TEXT,
                submitted_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                officer_comment TEXT
            );
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS claim_documents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                claim_id TEXT NOT NULL,
                file_name TEXT NOT NULL,
                file_type TEXT NOT NULL,
                file_size INTEGER NOT NULL,
                file_path_or_base64 TEXT NOT NULL,
                upload_status TEXT NOT NULL DEFAULT 'uploaded',
                processing_status TEXT NOT NULL DEFAULT 'pending',
                raw_text TEXT,
                extracted_json TEXT,
                uploaded_at TEXT NOT NULL,
                FOREIGN KEY (claim_id) REFERENCES claims(id) ON DELETE CASCADE
            );
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS verification_results (
                claim_id TEXT PRIMARY KEY,
                policy_match INTEGER NOT NULL DEFAULT 0,
                vehicle_match INTEGER,
                policy_validity_check TEXT NOT NULL,
                invoice_amount_match INTEGER,
                missing_documents_json TEXT NOT NULL DEFAULT '[]',
                duplicate_invoice_detected INTEGER NOT NULL DEFAULT 0,
                duplicate_claim_ids_json TEXT NOT NULL DEFAULT '[]',
                findings_json TEXT NOT NULL DEFAULT '[]',
                ai_summary TEXT,
                ai_report TEXT,
                verified_at TEXT NOT NULL,
                FOREIGN KEY (claim_id) REFERENCES claims(id) ON DELETE CASCADE
            );
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS risk_analyses (
                claim_id TEXT PRIMARY KEY,
                priority TEXT NOT NULL,
                score INTEGER NOT NULL,
                indicators_json TEXT NOT NULL DEFAULT '[]',
                explanation TEXT,
                analyzed_at TEXT NOT NULL,
                FOREIGN KEY (claim_id) REFERENCES claims(id) ON DELETE CASCADE
            );
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                claim_id TEXT,
                actor_role TEXT NOT NULL,
                action TEXT NOT NULL,
                details TEXT,
                created_at TEXT NOT NULL
            );
            """
        )

        conn.execute("CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status);")
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_claims_policy ON claims(policy_number);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_claims_invoice ON claims(invoice_number);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_docs_claim_id ON claim_documents(claim_id);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_risk_priority ON risk_analyses(priority);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_audit_claim_id ON audit_logs(claim_id);"
        )
        conn.commit()


def _safe_json_loads(raw: str | None, default):
    if not raw:
        return default
    try:
        return json.loads(raw)
    except (TypeError, json.JSONDecodeError):
        return default


def generate_claim_id(conn: sqlite3.Connection) -> str:
    """Generate a sequential claim ID like CLM-2026-0001."""
    year = datetime.now(timezone.utc).year
    prefix = f"CLM-{year}-"
    row = conn.execute(
        "SELECT id FROM claims WHERE id LIKE ? ORDER BY id DESC LIMIT 1;",
        (f"{prefix}%",),
    ).fetchone()
    next_num = 1
    if row and row["id"]:
        tail = str(row["id"]).replace(prefix, "", 1)
        if tail.isdigit():
            next_num = int(tail) + 1
    return f"{prefix}{next_num:04d}"


def add_audit_log(
    conn: sqlite3.Connection,
    claim_id: str | None,
    actor_role: str,
    action: str,
    details: str = "",
) -> None:
    """Insert an audit trail entry using a parameterized query."""
    conn.execute(
        """
        INSERT INTO audit_logs (claim_id, actor_role, action, details, created_at)
        VALUES (?, ?, ?, ?, ?);
        """,
        (claim_id, actor_role, action, details, utc_now_iso()),
    )


def serialize_policy(row: sqlite3.Row | None) -> dict | None:
    if row is None:
        return None
    return dict(row)


def serialize_claim(row: sqlite3.Row | None) -> dict | None:
    if row is None:
        return None
    return dict(row)


def serialize_document(row: sqlite3.Row) -> dict:
    data = dict(row)
    data["extracted"] = _safe_json_loads(data.get("extracted_json"), {})
    return data


def serialize_verification(row: sqlite3.Row | None) -> dict | None:
    if row is None:
        return None
    data = dict(row)
    data["policy_match"] = bool(data.get("policy_match"))
    data["vehicle_match"] = (
        None if data.get("vehicle_match") is None else bool(data["vehicle_match"])
    )
    data["invoice_amount_match"] = (
        None
        if data.get("invoice_amount_match") is None
        else bool(data["invoice_amount_match"])
    )
    data["duplicate_invoice_detected"] = bool(data.get("duplicate_invoice_detected"))
    data["missing_documents"] = _safe_json_loads(
        data.pop("missing_documents_json", None), []
    )
    data["duplicate_claim_ids"] = _safe_json_loads(
        data.pop("duplicate_claim_ids_json", None), []
    )
    data["findings"] = _safe_json_loads(data.pop("findings_json", None), [])
    return data


def serialize_risk(row: sqlite3.Row | None) -> dict | None:
    if row is None:
        return None
    data = dict(row)
    data["indicators"] = _safe_json_loads(data.pop("indicators_json", None), [])
    return data


def serialize_audit_log(row: sqlite3.Row) -> dict:
    return dict(row)
