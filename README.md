# ClaimSense AI — Intelligent Insurance Claim Verification & Risk Analysis System

Full-stack insurance claim verification, document extraction, and explainable risk analysis platform built with **Python Flask + SQLite + Google Gemini AI (`google-genai`)** (`backend/`) and **React + TypeScript + Vite + Tailwind CSS + Lucide React + Recharts** (`frontend/`).

## Key Highlights

- **Clean Empty SQLite Database**: Starts with 6 empty SQLite tables (`policies`, `claims`, `claim_documents`, `verification_results`, `risk_analyses`, `audit_logs`) — zero fake or seeded demo data, and no login/registration gate.
- **Role-Based Workspace Without Login**: Open directly into the application shell with a `260px` sidebar and **Role Switcher** (`Insurance Officer`, `Customer`, `Admin`).
- **Gemini AI Document Extraction**: Upload `PDF`, `JPG`, or `PNG` documents and extract structured fields (`policyNumber`, `customerName`, `vehicleRegistration`, `invoiceNumber`, `invoiceDate`, `repairAmount`, `policyValidFrom`, `policyValidTo`, `repairCenter`) using `google-genai` (`gemini-2.5-flash`), with an editable validation form to save corrections.
- **Deterministic SQLite Verification & Explainable Risk**: Compares submitted claims, extracted document fields, and the `policies` table using strictly parameterized SQL queries (`?` placeholders, no SQL string concatenation):
  - Policy number & holder verification
  - Vehicle registration alignment
  - Policy validity dates (`incident_date` between `valid_from` and `valid_to`) & coverage limit
  - Invoice/repair estimate amount comparison
  - Missing supporting document detection (`repair_invoice` vs `damage_photo`)
  - Duplicate invoice detection across `claims` and `claim_documents`
  - Explainable `Low` / `Medium` / `High` review priority with rule codes, points, and evidence (never labels mismatches as confirmed fraud and never auto-approves/rejects).
- **Officer Review & Audit Trail**: Insurance Officers record `Approved`, `Rejected`, or `Additional Documents Required` decisions with mandatory comments, confirmation dialogs, and full `audit_logs` tracking.

---

## Project Structure

```text
backend/
  .env.example
  requirements.txt
  db.py               # 6-table SQLite schema & parameterized helpers
  ai_service.py       # google-genai structured extraction & neutral summary/report
  verification.py     # Deterministic SQLite checks & explainable risk scoring
  app.py              # Flask REST API with CORS enabled
frontend/
  .env.example
  vite.config.ts
  src/
    App.tsx           # 260px sidebar, breadcrumb header, Role Switcher
    types/claim.ts    # TypeScript interfaces
    services/api.ts   # Typed API client using VITE_API_BASE_URL
    lib/format.ts
    components/
      PoliciesView.tsx
      ReportsAuditView.tsx
      ClaimDetailModal.tsx
      ui/
        Badges.tsx
        ConfirmDialog.tsx
        EmptyState.tsx
        Skeleton.tsx
        ToastProvider.tsx
        toastContext.ts
    pages/
      DashboardPage.tsx     # Customer & Admin/Officer dashboards
      NewClaimPage.tsx      # Policy Registry modal + multi-file claim submission
      DocumentsPage.tsx     # PDF/JPG/PNG preview, Gemini extraction & field editor
      VerificationPage.tsx  # Side-by-side comparison & Gemini verification report
      RiskAnalysisPage.tsx  # Explainable risk priority, chart & rule evidence
      OfficerReviewPage.tsx # Searchable/sortable queue, drawer & decision controls
      ReportsPage.tsx       # Recharts analytics, repair-center stats & CSV/JSON export
```

---

## Backend REST API Endpoints

- `GET /api/health` — Backend status, SQLite counts, and `gemini_configured` flag
- `GET /api/policies` & `POST /api/policies` — List and register real policies
- `GET /api/claims` & `POST /api/claims` — Search/filter claims (`search`, `status`, `priority`) and submit new claims
- `GET /api/claims/<id>` — Full claim bundle (`claim`, `policy`, `documents`, `verification`, `risk`, `audit_logs`)
- `POST /api/claims/<id>/documents` & `PATCH /api/claims/<id>/documents/<doc_id>` — Upload `PDF`/`JPG`/`PNG` and save edited extracted fields
- `POST /api/claims/<id>/extract` — Extract structured fields from uploaded documents using Gemini AI
- `POST /api/claims/<id>/verify` & `GET /api/claims/<id>/risk` — Run deterministic checks + Gemini report and retrieve risk breakdown
- `POST /api/claims/<id>/review` & `PATCH /api/claims/<id>/status` — Record officer decisions with mandatory comment and audit logging
- `GET /api/dashboard/stats`, `GET /api/reports`, `GET /api/audit-logs` — Live analytics, reports, and audit trail

---

## Setup & Running Locally

### 1. Backend (`backend/`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# Add your GEMINI_API_KEY in backend/.env to enable Gemini AI extraction & reports
python app.py
```

The Flask server runs on `http://localhost:5000` by default (`FLASK_PORT=5000`).

### 2. Frontend (`frontend/`)

```powershell
cd frontend
npm install
copy .env.example .env
# VITE_API_BASE_URL=http://localhost:5000
npm run dev
```

Open `http://localhost:5173` in your browser.
