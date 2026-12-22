# ResumeForge ↔ SkillMap X Integration Architecture (Contract v1.0)

## Overview

ResumeForge (ATS resume builder, Master Profile, Job Match Radar, Application Pipeline) and SkillMap X (Prerequisite Skill Graph DAG, Rubric Assessments, Evidence Verification, Adaptive Learning Plans, Proof-of-Work Projects) are now connected through a **bidirectional, privacy-first, verification-safe bridge**.

```mermaid
flowchart LR
    RF["ResumeForge (port 3000)\nMasterProfile / Job Match Radar / Upskilling"]
    SMX_FE["SkillMap X Web (port 5173)\n/bridge, /learn, /roadmap, /skill-map"]
    SMX_API["SkillMap X FastAPI (port 8000)\n/api/v1/integrations/*"]
    DB["SkillMap X DB\n(SQLite dev / Supabase PG prod)"]

    RF -- "1. Deep-link + UTF-8 Base64URL payload\n(/bridge?source=resumeforge&payload=...)" --> SMX_FE
    RF -- "Health probe\nGET /api/v1/integrations/status" --> SMX_API
    SMX_FE -- "POST /api/v1/integrations/resumeforge/import\n(known skills -> self_reported only)" --> SMX_API
    SMX_API <--> DB
    SMX_API -- "GET /api/v1/integrations/resumeforge/export\n(verified skills, projects, readiness)" --> SMX_FE
    SMX_FE -- "2. Deep-link + Base64URL payload\n(/skillmap-bridge?source=skillmapx&payload=...)" --> RF
```

## Key Architectural Improvements Made

1. **Fixed Broken Routes & Port Collisions:**
   - ResumeForge previously linked to `/learn` and `/roadmap`, which did not exist in SkillMap X, and hardcoded `http://localhost:5173/learn` in `Footer.tsx`.
   - ResumeForge runs on `http://localhost:3000`, SkillMap X frontend runs on `http://localhost:5173`, SkillMap X API runs on `http://localhost:8000/api/v1`.
   - SkillMap X now exposes `/bridge` plus backward-compatible `/learn` and `/roadmap` alias routes that preserve all query parameters.
2. **CORS & Auth Round-Trip Preservation:**
   - SkillMap X backend CORS defaults now allow `http://localhost:3000` and `http://127.0.0.1:3000`.
   - SkillMap X `<ProtectedRoute>` and `LoginPage` now preserve safe relative `?next=` redirect URLs so deep-link payloads never get dropped during sign-in.
   - ResumeForge `LoginPage` now preserves `location.state.from.search` alongside `pathname` so returning SkillMap X payloads survive login.
3. **Deterministic Verification Integrity:**
   - Imported resume skills are mapped via canonical alias tables (`SKILL_ALIAS_MAP`, `CAREER_KEYWORD_TO_SLUG`) and saved strictly as `self_reported` (`verified_proficiency = 0.0`).
   - Only SkillMap X rubric assessments, verified learning submissions, and completed proof-of-work projects elevate `verified_proficiency` and `overall_readiness`.
4. **Opt-in Local Development Auth (Zero Prod Impact):**
   - When `APP_ENV=development` and `ENABLE_LOCAL_DEV_AUTH=true`, SkillMap X provides `POST /api/v1/auth/dev-session` so the full-stack ecosystem runs locally end-to-end without requiring Supabase credentials. Outside development it strictly returns `403 dev_auth_disabled`.
5. **User-Confirmed Merge on Return:**
   - ResumeForge `/skillmap-bridge` displays an explicit preview with checkboxes (Verified Skills, Completed Projects, Public Links) before merging into `MasterProfile` and recording a `SkillMapSyncSnapshot`.

## Running Both Websites Together Locally

```bash
# Terminal 1 — SkillMap X Backend (http://localhost:8000)
cd SkillMapX/backend
APP_ENV=development ENABLE_LOCAL_DEV_AUTH=true .venv/bin/uvicorn app.main:app --port 8000 --reload

# Terminal 2 — SkillMap X Frontend (http://localhost:5173)
cd SkillMapX/frontend
npm run dev

# Terminal 3 — ResumeForge (http://localhost:3000)
cd ResumeForge
npm run dev
```

*(Note: Seed the local SkillMap X SQLite database once with `SkillMapX/backend/.venv/bin/python SkillMapX/database/seed/catalog_seed.py` before starting the backend.)*

## Contract v1.0 Endpoints

| Endpoint | Auth | Purpose |
| :--- | :--- | :--- |
| `GET /api/v1/integrations/status` | Public | Health check, bridge version, catalog counts, local dev flag |
| `POST /api/v1/integrations/resumeforge/import` | Bearer JWT | Map ResumeForge target role, known skills, and missing gaps into SkillMap X |
| `GET /api/v1/integrations/resumeforge/export` | Bearer JWT | Export verified skills, completed projects, evidence highlights, and readiness |
