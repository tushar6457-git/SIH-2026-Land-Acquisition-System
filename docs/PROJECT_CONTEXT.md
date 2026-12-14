# Project Context — NLAMS Prototype (SIH26016)

> **Disclaimer:** Student prototype, not a Government of India website. All data is fictitious.

## Context

- **Project:** National Land Acquisition & Management System (NLAMS) — Student Prototype
- **Event / Problem Statement:** Smart India Hackathon — `SIH26016`
- **Team:** SingularityX
- **Domain:** Land acquisition lifecycle modeling under the Right to Fair Compensation and Transparency in Land Acquisition, Rehabilitation and Resettlement (RFCTLARR) Act, 2013.
- **Current Stack:**
  - **Frontend:** Vanilla HTML5, CSS3, and ES6+ JavaScript (no framework, no build step).
  - **Backend:** Node.js with Express 5, `dotenv`, `helmet`, and `cors`.
  - **Database (Planned):** PostgreSQL with PostGIS (not yet configured or connected).
- **Data:** All metrics, proposals, parcels, landowner records, R&R entries, and report items are hardcoded fictitious mock data.

## Working vs Planned

| Area | Status | Notes |
| --- | --- | --- |
| Express HTTP server (`backend/server.js`) | Working | Serves `/frontend` safely with path-traversal guards, `helmet` headers, conservative same-origin CORS, JSON parsing, and centralized error handling. |
| API metadata & health endpoints | Working | `GET /api/v1` and `GET /api/v1/health` return JSON status payloads. |
| Static UI shell (6 views) | Working (mock data) | Dashboard, Proposals wizard UI, SVG GIS Map, Land Records table, R&R Tracking cards, Reports list, accessibility/font/contrast toggles, and partial English/Hindi labels. |
| Demo role picker | Working (UI simulation only) | Header selector and modal switch between Demo Central/State/District User display labels. No real authentication or access control exists. |
| Proposal submission & drafts | Planned | Wizard form shows local alerts/toasts only; nothing is validated end-to-end, uploaded, or saved. |
| Land records search/filter/export | Planned | Controls exist in the markup but are not wired to data or exports. |
| GIS spatial backend | Planned | Currently inline SVG polygons with hardcoded data; PostGIS/GeoJSON API is not built. |
| R&R & compensation ledger | Planned | Static summary cards and sample text only. |
| Reports & PDF downloads | Planned | Static list with non-functional buttons. |
| Database (PostgreSQL/PostGIS) | Planned | `database/` contains only `.gitkeep`. |
| Authentication & RBAC | Planned | No user accounts, passwords, sessions, JWTs, or server-side authorization. |
| File uploads & audit logs | Planned | Not implemented. |

## Definition of Done

The prototype is considered end-to-end complete when it demonstrates:

- **1 project** stored persistently in PostgreSQL (proposal creation through statutory stages).
- **5 parcels** stored with spatial geometry in PostGIS and displayed on the GIS view.
- **End-to-end workflow** from proposal submission through status transitions, parcel/record inspection, compensation and R&R tracking, and final closure via the Express API — without hardcoded mock data replacing persistence.

## Working Rules

1. **Keep diffs small:** Change only what the current task asks for; avoid broad refactors or speculative abstractions.
2. **Stay honest about status:** Never describe unbuilt, mocked, or planned features as working, live, authenticated, or official.
3. **No secrets in git:** Keep `.env`, credentials, tokens, and API keys out of version control; commit only safe templates such as `backend/.env.example`.
4. **Verify before reporting:** Run the app and test endpoints/views relevant to each change before claiming they work.
