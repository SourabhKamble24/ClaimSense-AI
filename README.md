# ClaimSense AI — Intelligent Insurance Claim Verification & Risk Analysis System

Full-stack insurance claim verification and fraud risk analysis platform powered by **Python Flask + SQLite + Google Gemini AI** (`backend/`) and **React + TypeScript + Vite + Tailwind CSS + Lucide React + Recharts** (`frontend/`).

## Features

- **Clean Empty Database Initialization**: Starts with empty SQLite tables (`claims`, `audit_logs`) — zero synthetic or seeded demo data, and no authentication gate.
- **AI Claim Verification & Risk Scoring**: Uses the `google-genai` SDK (`gemini-2.5-flash`) via `GEMINI_API_KEY` on the backend to evaluate policy timing, coverage-to-claim ratio, narrative consistency, evidence completeness, and prior claims history. Includes a transparent deterministic rule-engine fallback when `GEMINI_API_KEY` is unset.
- **Claims Queue & Inspector**: Filter and search claims by status, risk tier, or policy line; inspect structured verification checks, risk factors, adjuster decision controls, and full audit trails.
- **Real-Time Risk Analytics**: KPI metrics and interactive Recharts visualizations computed directly from live SQLite records.

## Project Structure

```text
backend/
  .env.example
  requirements.txt
  db.py
  analyzer.py
  app.py
frontend/
  .env.example
  vite.config.ts
  src/
    App.tsx
    types/claim.ts
    lib/api.ts
    components/
      DashboardView.tsx
      ClaimsQueueView.tsx
      SubmitClaimView.tsx
      ClaimDetailModal.tsx
      StatusBadges.tsx
```

## Setup & Running

### 1. Backend (`backend/`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# Add your GEMINI_API_KEY in backend/.env (optional; rule-engine fallback runs if omitted)
python app.py
```

The backend runs on `http://localhost:5000` by default (configurable via `FLASK_PORT`).

### 2. Frontend (`frontend/`)

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open the Vite URL (typically `http://localhost:5173`) in your browser.
