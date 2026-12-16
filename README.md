# NLAMS — Student Prototype (SIH26016)

> **Disclaimer:** Student prototype, not a Government of India website. All data is fictitious. Statutory calculations, multipliers, and legally derived deadlines are intentionally **not** implemented pending legal verification against official India Code text (Decision D4). GeoJSON/JSONB spatial storage is a Windows development fallback and is **not** PostGIS (Decision D2).

## Overview

A student prototype built by **Team SingularityX** for Smart India Hackathon problem statement **SIH26016**, implementing a database-backed essential MVP for land acquisition workflow tracking using:

- **Frontend:** Vanilla HTML5, CSS3, and ES6+ JavaScript (zero frameworks, zero bundlers).
- **Backend:** Node.js, Express 5, `pg` (pure JS), `dotenv`, `helmet`, `cors`, plus Node built-ins (`node:crypto`, `node:test`).
- **Database:** Local PostgreSQL 19 (`land_acquisition_db` / `land_app_user`) with ordered SQL migrations and GeoJSON/JSONB spatial fallback.

## Current Status (16 December 2026)

| Component | Status | Notes |
|---|---|---|
| Environment secret protection | `VERIFIED` | `backend/.env` is ignored via `.gitignore` and never tracked or committed. |
| PostgreSQL 19 pool & ordered migrations | `VERIFIED` | `001_initial_schema.sql` creates 23 tables, partial unique indexes, maker-checker constraints, and append-only triggers. |
| Idempotent fictional seed | `VERIFIED` (domain data) | 7 roles, 38 permissions, 3 proposals (MH/UP/OD), 10 parcels (including `409A`–`413`), owners, assessments, payments, families, R&R, field visits, deadlines, alerts. Demo user accounts require `DEMO_USER_PASSWORD` in `backend/.env`. |
| Auth (`scrypt`), DB sessions, CSRF, RBAC, Audit | `VERIFIED` (unit + PG integration) | `crypto.scrypt` (`N=131072, r=8, p=1`), SHA-256 session tokens, `HttpOnly` cookie, `X-CSRF-Token`, 7-role RBAC + scope checks, SHA-256 hash-chained append-only audit trail. |
| Proposals, Parcels, GeoJSON & Land Records | `VERIFIED` (unit + PG integration) | Canonical 20-stage transition matrix, optimistic concurrency, RFC 7946 GeoJSON validation, versioned RoR records, `100.0000%` ownership share enforcement. |
| Compensation, Payments, Families & R&R | `VERIFIED` (unit + PG integration) | Exact `BigInt` paise arithmetic, maker-checker separation, payment cap enforcement, duplicate R&R entitlement prevention. All figures are manually entered & labelled `ILLUSTRATIVE — NOT A LEGAL DETERMINATION`. |
| Field Visits, Uploads, Deadlines, Dashboard, Reports/CSV | `VERIFIED` (unit + PG integration) | Immutable visits, magic-byte validated PDF/JPG/PNG uploads (`<= 10 MB`, stored outside webroot), D4-safe operational deadlines, live 8-KPI dashboard, 6 reports + UTF-8 BOM formula-safe CSV. |
| Live Frontend Workspace (V1–V6, EN/HI, Mobile) | `IMPLEMENTED — UNVERIFIED` (browser pending) | Preserves original 6 views, SVG map, and D6 fixes; connects via `frontend/js/api.js` and `frontend/js/workspace.js` with mock fallback when signed out. |
| PostGIS (`T2`) | `BLOCKED` (Windows) | Unsigned Windows OSGeo installer blocked by Smart App Control; Linux Mint 22.3 verification pending. |

See [docs/PROJECT_STATE.md](docs/PROJECT_STATE.md) and [docs/DECISIONS.md](docs/DECISIONS.md) for full details.

## Quick Start (PowerShell)

1. Configure `backend/.env` locally (copy from `backend/.env.example`; never commit real credentials). Set at minimum:
   - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL`
   - `DEMO_USER_PASSWORD` (minimum 10 characters, required to seed the 7 demo accounts)
2. From `backend/`, run migrations and seed:
   ```powershell
   cd backend
   npm run db:migrate
   npm run db:seed
   ```
3. Start the server (serves API under `/api/v1` and frontend at `/`):
   ```powershell
   npm start
   ```
4. Open `http://localhost:3000/` and click **Sign In** using any seeded demo username (`demo_admin`, `demo_agency`, `demo_officer`, `demo_field`, `demo_finance`, `demo_reviewer`, `demo_auditor`) and your configured `DEMO_USER_PASSWORD`.

## Running Tests

From `backend/`:

```powershell
# Unit & D6 frontend hardening suites (23 tests)
npm test

# Full PostgreSQL 19 + Express HTTP integration suite (optional live DB flag)
$env:NLAMS_RUN_DB_TESTS='true'
node --test tests/db-integration.test.js
```

## API Endpoints (`/api/v1`)

- **Public:** `GET /api/v1`, `GET /api/v1/health`, `GET /api/v1/health/db`, `POST /api/v1/auth/login`
- **Auth & Identity:** `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/preferences`, `GET /roles`, `GET /users`, `POST /users`, `PATCH /users/:id`
- **Dashboard & Alerts:** `GET /dashboard/summary`, `GET /alerts`
- **Proposals:** `GET /proposals`, `POST /proposals`, `GET /proposals/:id`, `PATCH /proposals/:id`, `POST /proposals/:id/transitions`, `POST /proposals/:id/submit`, `POST /proposals/:id/withdraw`
- **Parcels & Land Records:** `GET /parcels`, `GET /parcels/geojson`, `POST /parcels`, `GET /parcels/:id`, `PUT /parcels/:id/geometry`, `POST /parcels/:id/land-records`, `POST /land-records/:recordId/verify`, `GET /owners`
- **Compensation & Payments:** `GET/POST /compensation/assessments`, `POST /compensation/assessments/:id/verify`, `POST /compensation/assessments/:id/approve`, `GET/POST /payments`, `POST /payments/:id/approve`, `POST /payments/:id/disbursement`
- **Affected Families & R&R:** `GET/POST /rr/families`, `POST /rr/families/:familyId/entitlements`, `PATCH /rr/entitlements/:id`, `GET/POST /rr/milestones`
- **Field, Documents, Deadlines, Reports, Audit:** `GET/POST /field-verifications`, `POST /field-verifications/:id/review`, `GET/POST /documents`, `GET /documents/:id/download`, `GET/POST /deadlines`, `PATCH /deadlines/:id`, `GET /reports/:type` (`?format=csv`), `GET /audit-events`, `GET /audit-events/verify`

## Environment Variable Names

`NODE_ENV`, `PORT`, `APP_NAME`, `API_VERSION`, `CORS_ALLOWED_ORIGINS`, `JSON_BODY_LIMIT`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL`, `DB_POOL_MAX`, `DB_IDLE_TIMEOUT_MS`, `DB_CONN_TIMEOUT_MS`, `DB_STATEMENT_TIMEOUT_MS`, `SESSION_TTL_HOURS`, `COOKIE_SECURE`, `UPLOAD_DIR`, `DEMO_USER_PASSWORD`.

## Team & Disclaimer

Built by **Team SingularityX** for Smart India Hackathon (**SIH26016**). Student prototype only — not affiliated with any government ministry, department, or agency. All data is fictitious.
