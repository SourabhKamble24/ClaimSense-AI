import json
import os
from typing import Any

from google import genai
from google.genai import types

EXTRACTION_FIELDS = (
    "policyNumber",
    "customerName",
    "vehicleRegistration",
    "invoiceNumber",
    "invoiceDate",
    "repairAmount",
    "policyValidFrom",
    "policyValidTo",
    "repairCenter",
)


class GeminiConfigurationError(RuntimeError):
    """Raised when GEMINI_API_KEY is missing or empty."""


class GeminiServiceError(RuntimeError):
    """Raised when a Gemini API call fails."""


def is_gemini_configured() -> bool:
    """Return True if a non-empty GEMINI_API_KEY is present in the environment."""
    return bool(os.getenv("GEMINI_API_KEY", "").strip())


def _get_client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise GeminiConfigurationError(
            "GEMINI_API_KEY is not configured in backend/.env. Set a valid Gemini API key to run AI extraction."
        )
    return genai.Client(api_key=api_key)


def _get_model_name() -> str:
    return os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"


def _strip_json_fence(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:].strip()
    return text


def extract_document_with_gemini(
    file_bytes: bytes | None = None,
    mime_type: str | None = None,
    raw_text: str | None = None,
    file_name: str = "",
) -> dict[str, Any]:
    """Extract structured claim fields from a PDF/JPG/PNG or text using Gemini.

    Raises GeminiConfigurationError if GEMINI_API_KEY is missing, or
    GeminiServiceError if the API call fails. Never fakes AI output.
    """
    client = _get_client()

    contents: list[Any] = []
    if file_bytes and mime_type:
        contents.append(types.Part.from_bytes(data=file_bytes, mime_type=mime_type))

    text_context = (raw_text or "").strip()
    prompt = f"""
You are a document data extraction assistant for an insurance claims system.
Extract ONLY facts explicitly visible in the provided document{' (' + file_name + ')' if file_name else ''} or text.
If a field is not present or cannot be read with confidence, set it to null.

Return a JSON object with these exact keys:
- policyNumber (string or null)
- customerName (string or null)
- vehicleRegistration (string or null)
- invoiceNumber (string or null)
- invoiceDate (YYYY-MM-DD string or null)
- repairAmount (number or null)
- policyValidFrom (YYYY-MM-DD string or null)
- policyValidTo (YYYY-MM-DD string or null)
- repairCenter (string or null)
""".strip()

    if text_context:
        prompt = f"{prompt}\n\nDocument Text:\n{text_context[:12000]}"

    contents.append(prompt)

    schema = types.Schema(
        type=types.Type.OBJECT,
        properties={
            "policyNumber": types.Schema(type=types.Type.STRING, nullable=True),
            "customerName": types.Schema(type=types.Type.STRING, nullable=True),
            "vehicleRegistration": types.Schema(type=types.Type.STRING, nullable=True),
            "invoiceNumber": types.Schema(type=types.Type.STRING, nullable=True),
            "invoiceDate": types.Schema(type=types.Type.STRING, nullable=True),
            "repairAmount": types.Schema(type=types.Type.NUMBER, nullable=True),
            "policyValidFrom": types.Schema(type=types.Type.STRING, nullable=True),
            "policyValidTo": types.Schema(type=types.Type.STRING, nullable=True),
            "repairCenter": types.Schema(type=types.Type.STRING, nullable=True),
        },
        required=list(EXTRACTION_FIELDS),
    )

    try:
        response = client.models.generate_content(
            model=_get_model_name(),
            contents=contents,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=schema,
                temperature=0.0,
            ),
        )
        raw_response = _strip_json_fence(response.text or "")
        parsed = json.loads(raw_response)
        if not isinstance(parsed, dict):
            raise GeminiServiceError("Gemini returned a non-object JSON payload.")

        normalized: dict[str, Any] = {}
        for key in EXTRACTION_FIELDS:
            val = parsed.get(key)
            if key == "repairAmount" and val is not None:
                try:
                    val = float(val)
                except (TypeError, ValueError):
                    val = None
            elif isinstance(val, str):
                val = val.strip() or None
            normalized[key] = val
        return normalized
    except GeminiConfigurationError:
        raise
    except Exception as exc:
        raise GeminiServiceError(
            f"Gemini document extraction failed: {type(exc).__name__}: {exc}"
        ) from exc


def generate_verification_report_with_gemini(
    claim: dict[str, Any],
    policy: dict[str, Any] | None,
    verification_facts: dict[str, Any],
    risk_assessment: dict[str, Any],
) -> dict[str, str]:
    """Generate a neutral summary and human-readable verification report via Gemini.

    Never labels a mismatch as confirmed fraud and never auto-approves or auto-rejects.
    """
    client = _get_client()

    prompt = f"""
You are ClaimSense AI, assisting an Insurance Officer with claim verification.
Based strictly on the factual checks below, write:
1. "ai_summary": A concise, neutral 2-3 sentence overview of verification status and any discrepancies or missing items.
2. "ai_report": A clear, human-readable verification report with bullet points explaining policy checks, vehicle checks, amount alignment, missing documents, and duplicate invoice checks.

STRICT RULES:
- Maintain a neutral, objective tone.
- NEVER label any mismatch or discrepancy as "confirmed fraud" or "fraudulent". Refer to discrepancies neutrally (e.g., "mismatch requiring officer review").
- NEVER auto-approve or auto-reject the claim or state a final approval/rejection decision.

Return strict JSON:
{{
  "ai_summary": "...",
  "ai_report": "..."
}}

Claim Record: {json.dumps(claim, default=str)}
Policy Record: {json.dumps(policy, default=str)}
Deterministic Checks: {json.dumps(verification_facts, default=str)}
Risk Assessment: {json.dumps(risk_assessment, default=str)}
""".strip()

    schema = types.Schema(
        type=types.Type.OBJECT,
        properties={
            "ai_summary": types.Schema(type=types.Type.STRING),
            "ai_report": types.Schema(type=types.Type.STRING),
        },
        required=["ai_summary", "ai_report"],
    )

    try:
        response = client.models.generate_content(
            model=_get_model_name(),
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=schema,
                temperature=0.2,
            ),
        )
        parsed = json.loads(_strip_json_fence(response.text or ""))
        return {
            "ai_summary": str(parsed.get("ai_summary") or "").strip(),
            "ai_report": str(parsed.get("ai_report") or "").strip(),
        }
    except Exception as exc:
        raise GeminiServiceError(
            f"Gemini report generation failed: {type(exc).__name__}: {exc}"
        ) from exc


def ask_claim_copilot_with_gemini(
    claim_bundle: dict[str, Any], question: str
) -> str:
    """Answer an officer's question or draft a communication using strictly the claim record."""
    client = _get_client()

    safe_docs = [
        {
            "id": d.get("id"),
            "file_name": d.get("file_name"),
            "file_type": d.get("file_type"),
            "processing_status": d.get("processing_status"),
            "extracted": d.get("extracted"),
        }
        for d in (claim_bundle.get("documents") or [])
    ]

    context_payload = {
        "claim": claim_bundle.get("claim"),
        "policy": claim_bundle.get("policy"),
        "documents": safe_docs,
        "verification": claim_bundle.get("verification"),
        "risk": claim_bundle.get("risk"),
    }

    prompt = f"""
You are ClaimSense AI Copilot, an assistant for Insurance Officers.
Answer the user's request based ONLY on the factual claim bundle below.

RULES:
- Be concise, accurate, and neutral.
- Cite exact field values, rule codes, or findings from the record when relevant.
- Never label any discrepancy as confirmed fraud, and never auto-approve or auto-reject the claim.
- If the request asks to draft an email (e.g., to the customer or repair center), write a polite, clear, ready-to-send email with a Subject line.
- If a fact is not in the claim bundle, state clearly that it is not recorded.

Officer Request: {question.strip()}

Claim Bundle:
{json.dumps(context_payload, default=str)}
""".strip()

    try:
        response = client.models.generate_content(
            model=_get_model_name(),
            contents=prompt,
            config=types.GenerateContentConfig(temperature=0.2),
        )
        answer = (response.text or "").strip()
        if not answer:
            raise GeminiServiceError("Gemini returned an empty copilot response.")
        return answer
    except GeminiConfigurationError:
        raise
    except Exception as exc:
        raise GeminiServiceError(
            f"Gemini copilot failed: {type(exc).__name__}: {exc}"
        ) from exc


def inspect_damage_photo_with_gemini(
    file_bytes: bytes,
    mime_type: str,
    incident_description: str,
    vehicle_registration: str | None = None,
    file_name: str = "",
) -> dict[str, Any]:
    """Inspect a claim damage photo using Gemini Vision and compare with incident description."""
    client = _get_client()

    prompt = f"""
You are a visual insurance claim damage inspector.
Inspect the attached image{' (' + file_name + ')' if file_name else ''} and compare it objectively with the claimant's incident description.

Claimant Incident Description: {incident_description}
Claimant Vehicle Registration: {vehicle_registration or 'Not specified'}

Return a strict JSON object with:
{{
  "visibleDamage": <concise 1-2 sentence description of what damage is visibly present in the photo>,
  "affectedParts": <array of short strings naming damaged parts, e.g. ["rear bumper", "taillight"]>,
  "severity": <"Minor" | "Moderate" | "Severe" | "Unclear">,
  "matchesDescription": <true if photo is consistent with the incident description, false if inconsistent, null if unclear>,
  "consistencyNote": <1-2 sentence neutral observation explaining why it matches or needs officer review>
}}

Never accuse the claimant of fraud; keep observations strictly factual and neutral.
""".strip()

    schema = types.Schema(
        type=types.Type.OBJECT,
        properties={
            "visibleDamage": types.Schema(type=types.Type.STRING),
            "affectedParts": types.Schema(
                type=types.Type.ARRAY,
                items=types.Schema(type=types.Type.STRING),
            ),
            "severity": types.Schema(type=types.Type.STRING),
            "matchesDescription": types.Schema(
                type=types.Type.BOOLEAN, nullable=True
            ),
            "consistencyNote": types.Schema(type=types.Type.STRING),
        },
        required=[
            "visibleDamage",
            "affectedParts",
            "severity",
            "matchesDescription",
            "consistencyNote",
        ],
    )

    try:
        response = client.models.generate_content(
            model=_get_model_name(),
            contents=[
                types.Part.from_bytes(data=file_bytes, mime_type=mime_type),
                prompt,
            ],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=schema,
                temperature=0.1,
            ),
        )
        parsed = json.loads(_strip_json_fence(response.text or ""))
        severity = str(parsed.get("severity") or "Unclear").strip()
        if severity not in {"Minor", "Moderate", "Severe", "Unclear"}:
            severity = "Unclear"
        parts = [
            str(p).strip()
            for p in (parsed.get("affectedParts") or [])
            if str(p).strip()
        ]
        return {
            "visibleDamage": str(parsed.get("visibleDamage") or "").strip(),
            "affectedParts": parts,
            "severity": severity,
            "matchesDescription": parsed.get("matchesDescription"),
            "consistencyNote": str(parsed.get("consistencyNote") or "").strip(),
        }
    except GeminiConfigurationError:
        raise
    except Exception as exc:
        raise GeminiServiceError(
            f"Gemini photo inspection failed: {type(exc).__name__}: {exc}"
        ) from exc
