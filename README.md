<div align="center">

# 🛡️ ClaimSense AI

### Intelligent Insurance Claim Verification & Explainable Risk Analysis System

[![React](https://img.shields.io/badge/React-19-0F172A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-0F172A?style=for-the-badge&logo=typescript&logoColor=3178C6)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-0F172A?style=for-the-badge&logo=tailwindcss&logoColor=06B6D4)](https://tailwindcss.com/)
[![Python](https://img.shields.io/badge/Python-3.10+-0F172A?style=for-the-badge&logo=python&logoColor=3776AB)](https://www.python.org/)
[![Flask](https://img.shields.io/badge/Flask-3-0F172A?style=for-the-badge&logo=flask&logoColor=white)](https://flask.palletsprojects.com/)
[![SQLite](https://img.shields.io/badge/SQLite-Built--in-0D9488?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Gemini AI](https://img.shields.io/badge/Google_Gemini-AI_Extraction-0D9488?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)

A full-stack InsurTech platform that automates **document data extraction**, runs **deterministic policy & duplicate-invoice verification**, and produces **explainable risk scores** to help insurance officers review claims faster and more accurately.

[Features](#-features) • [Workflow](#-how-it-works) • [Quick Start](#-quick-start) • [API Reference](#-rest-api-reference) • [Project Structure](#-project-structure)

</div>

---

## ✨ Features

- **Zero Demo Data, Zero Login Friction** — Starts with 6 clean, empty SQLite tables and opens directly into the app with a **Role Switcher** (`Insurance Officer`, `Customer`, `Admin`).
- **Real Policy Registry** — Add and manage real insurance policies (`POL-...`), holder details, vehicle registrations, validity dates, and coverage limits.
- **Multi-File Document Upload & Preview** — Upload `PDF`, `JPG`, and `PNG` claim documents (invoices, estimates, damage photos) with live in-app preview.
- **Gemini AI Structured Extraction** — Uses `google-genai` (`gemini-2.5-flash`) to extract `policyNumber`, `customerName`, `vehicleRegistration`, `invoiceNumber`, `invoiceDate`, `repairAmount`, `policyValidFrom`, `policyValidTo`, and `repairCenter` into an editable form.
- **Deterministic Verification Engine** — Runs parameterized SQLite checks comparing the submitted claim, extracted document fields, and policy record:
  - Policy number & holder match
  - Vehicle registration alignment
  - Incident date within policy validity & coverage limit
  - Invoice & repair estimate amount check
  - Missing supporting document detection (`repair_invoice` vs `damage_photo`)
  - Duplicate invoice detection across all stored claims and documents
- **Explainable Risk Scoring (`Low` / `Medium` / `High`)** — Shows exact rule codes, point contributions, and evidence fields to guide manual review (never accuses customers of fraud or auto-approves/rejects).
- **Officer Review & Audit Trail** — Approve, Reject, or Request Additional Documents with mandatory comments, confirmation modals, and a complete `audit_logs` history.
- **Analytics & Exports** — Interactive Recharts dashboards with **CSV** and **JSON** report downloads.

---

## 🔄 How It Works

```mermaid
flowchart LR
    A["1. Register Policy"] --> B["2. Submit Claim + Docs"]
    B --> C["3. Gemini AI Extraction"]
    C --> D["4. Deterministic SQLite Checks"]
    D --> E["5. Explainable Risk & Officer Review"]
```

---

## 🧰 Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React, Recharts |
| **Backend** | Python, Flask, Flask-CORS, `python-dotenv` |
| **Database** | Built-in `sqlite3` (`claimsense.db`, strictly parameterized queries) |
| **AI Engine** | Google Gemini API via `google-genai` (`gemini-2.5-flash`) |

---

## 🚀 Quick Start

### 1️⃣ Start the Backend (`backend/`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Open `backend/.env` and add your Gemini API key:

```env
GEMINI_API_KEY=your_gemini_api_key_here
FLASK_PORT=5000
```

Run Flask:

```powershell
python app.py
```

> Backend runs at `http://localhost:5000`

### 2️⃣ Start the Frontend (`frontend/`)

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

> Open **`http://localhost:5173`** in your browser.

---

## 📡 REST API Reference

| Method & Endpoint | Purpose |
| :--- | :--- |
| `GET /api/health` | Service health, DB counts, and Gemini status |
| `GET /api/policies` & `POST /api/policies` | List and register insurance policies |
| `GET /api/claims` & `POST /api/claims` | Search/filter claims (`search`, `status`, `priority`) and submit claims |
| `GET /api/claims/<id>` | Full claim bundle (claim, policy, documents, verification, risk, audit logs) |
| `POST /api/claims/<id>/documents` | Upload `PDF`, `JPG`, or `PNG` supporting documents |
| `PATCH /api/claims/<id>/documents/<doc_id>` | Save edited extracted document fields |
| `POST /api/claims/<id>/extract` | Extract structured JSON fields via Gemini AI |
| `POST /api/claims/<id>/verify` | Run deterministic checks + generate neutral verification report |
| `GET /api/claims/<id>/risk` | Retrieve explainable risk priority, score, and rule evidence |
| `POST /api/claims/<id>/review` & `PATCH /api/claims/<id>/status` | Record officer decision (`Approved`, `Rejected`, `Additional Documents Required`) |
| `GET /api/dashboard/stats` & `GET /api/reports` | Dashboard KPIs, verification reports, and aggregations |
| `GET /api/audit-logs` | Full system audit trail |

---

## 📂 Project Structure

```text
ClaimSense-AI/
├── backend/
│   ├── app.py              # Flask REST API & CORS
│   ├── db.py               # 6-table SQLite schema & parameterized queries
│   ├── ai_service.py       # Gemini AI structured extraction & summary
│   ├── verification.py     # Rule-based checks & explainable risk scoring
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── App.tsx         # 260px sidebar, breadcrumb header, Role Switcher
    │   ├── services/api.ts # Typed API client (VITE_API_BASE_URL)
    │   ├── components/     # Reusable UI (Toasts, ConfirmDialog, Badges, Skeletons)
    │   └── pages/          # Dashboard, NewClaim, Documents, Verification, Risk, Review, Reports
    └── .env.example
```
