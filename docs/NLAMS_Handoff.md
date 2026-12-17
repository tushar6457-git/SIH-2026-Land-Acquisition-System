# NLAMS Project Handoff — Dedicated AI Assistant Context

**Last checked:** 17 December 2026 (see [PROJECT_STATE.md](PROJECT_STATE.md) for current Phase 3 status; sections 3–11 below retain historical 14 Dec 2026 snapshot notes)
**Project:** National Land Acquisition & Management System (NLAMS) — SIH26016
**Team:** SingularityX
**GitHub:** https://github.com/tushar6457-git/SIH-2026-Land-Acquisition-System

> **17 December 2026 Phase 3 Public Reference Data Sync (Final Verified):** On branch `phase-3-public-reference-data` (branched from `phase-2-foundation` commit `12b6061`), added isolated read-only public reference tables via `003_public_reference_schema.sql` (plus rollback script in `database/migrations/rollback/`), idempotent canonical JSON importer `npm run seed:public-ref` (`3` projects, `19` events, `20` parcel/station aggregates, `2` R&R summaries; `1` manifest + `1` `PUBLIC_REF_IMPORTED` audit event; repeat run skipped idempotently), strictly `GET`-only `/api/v1/public-reference/*` endpoints, and 7th bilingual zero-`innerHTML` `#public-ref` frontend view (`frontend/js/publicRef.js`). Verified: **28/28** non-DB tests pass (`1` DB-gated skip), **4/4** live PostgreSQL 19 integration tests pass (`db-integration.test.js` `1/1`, `public-ref.test.js` `3/3`), both `pubref_test_*` users isolated (`demo_users: 7`, `is_demo_true_users: 7`), audit chain `VALID` across **139** events, and live Chrome verified signed in as `demo_admin` on `#public-ref`, `#dashboard`, and `#proposals` (`0` console errors, `0` failed requests, `375×812` `overflow: false`, high-contrast `19.8:1` after fixing `.wizard-draft-banner`, `toggleLanguage()` title/breadcrumb revert, and `.gazette-ticker-bar` wrap). Pending: PostGIS on Linux Mint (`D2`), statutory rules (`D4`), Chrome Sign-Out click check (skipped to preserve session; API logout verified in tests), and minor `#public-ref` subtitle/sub-label i18n polish. No commit/push performed.

> Use this document as the starting context for an AI assistant dedicated only to this project. It records the known project state and prior work. It is not permission to modify code, merge branches, install software, or push commits without the user's approval.

---

## 1. How to use this file

This file records project state only. How you must behave is set in your instructions. If this file conflicts with current code or command output, the code and output win.

---

## 2. Project identity and purpose

NLAMS stands for **National Land Acquisition & Management System**. It is a student prototype developed by **Team SingularityX** for Smart India Hackathon problem statement **SIH26016**.

The intended domain is the land-acquisition lifecycle under the **Right to Fair Compensation and Transparency in Land Acquisition, Rehabilitation and Resettlement (RFCTLARR) Act, 2013**.

The concept is a unified digital platform for tracking a project through land acquisition stages, including project proposals, parcels, land records, GIS views, compensation and rehabilitation/resettlement (R&R), reports, and final closure.

**Important disclaimer:** This is a student prototype, not an official Government of India website or government system. All current sample metrics, projects, parcels, landowners, R&R records, and reports are fictitious mock data. Never present mock data as official, verified, or live government data.

### End-to-end prototype target recorded in the repository

The definition of done in `docs/PROJECT_CONTEXT.md` is to demonstrate:

- At least **one project** stored persistently in PostgreSQL, progressing through statutory workflow stages.
- At least **five parcels** stored with spatial geometry in PostGIS and displayed in the GIS view.
- An end-to-end flow from proposal creation/submission through status transitions, parcel and land-record inspection, compensation and R&R tracking, and final closure through the Express API.
- Persistent backend data must replace hardcoded mock data for the demonstrated workflow.

This is a prototype target, not a claim that these features are already implemented.

---

## 3. Current GitHub repository state — checked 14 December 2026

**Repository:** https://github.com/tushar6457-git/SIH-2026-Land-Acquisition-System

### Current branch facts

The repository contains these branches:

- `main`
- `phase-1`
- `backend-development`
- `dev-RishurajPandey`
- `dev-prashantpandey99`

The important recent event:

- Pull request **#3 — “Phase 1”** was merged on **14 December 2026**.
- PR: https://github.com/tushar6457-git/SIH-2026-Land-Acquisition-System/pull/3
- The merge commit on `main` is `071094eb479a16fb0489d11418af7cc276d84a15`.
- The pre-merge `phase-1` commit is `33460cd0a98c349ca75d76a155e6c4c9fdba3ff6`.
- A GitHub compare confirmed that `main` is one commit ahead of `phase-1`; `phase-1` is behind `main` by the merge commit.

Other historical pull requests visible in the repository:

- PR #1: “feat: built vanilla HTML/CSS layout for the national land dashboard” — merged.
- PR #2: “Added Document in docs” — merged.
- PR #3: “Phase 1” — merged on 14 December 2026.

### Local checkout facts from the user's last reported terminal state

The user's Windows local repository was previously reported as:

- Path: `C:\Developer\SIH-2026-Land-Acquisition-System`
- Current branch: `phase-1`
- Tracking: `origin/phase-1`
- Last reported local status: clean and up to date with `origin/phase-1`
- Last reported local commit: `33460cd` (`Describe your changes`)

That local state predates the PR #3 merge into `main`. Therefore, **do not assume the local checkout includes the latest `main` merge**. Before any coding, verify with `git fetch origin`, `git status --short --branch`, `git branch -vv`, and `git log --oneline --decorate -8 --all`.

Likely safe working approach: start from the updated `main` or create a new feature branch from updated `main`, but first inspect local changes and ask the user before switching branches or changing their working tree. Do not continue developing on stale `phase-1` by assumption.

### Current `main` repository facts

The current `main` README and `docs/PROJECT_CONTEXT.md` document Phase 1 as a **static UI plus foundational Express server**. The live `main` backend package currently lists only:

- `express` `^5.3.0`
- `dotenv` `^18.0.10`
- `helmet` `^9.0.0`
- `cors` `^2.8.6`

There is currently **no `pg` dependency** in `backend/package.json` or the committed lockfile. There is no PostgreSQL connection pool, no database health integration, and no SQL schema/migration in the repository at the time of this check.

The GitHub `main` branch's `backend/.env.example` contains only server/app/security settings. It does not contain database configuration.

Useful repository links:

- Repository: https://github.com/tushar6457-git/SIH-2026-Land-Acquisition-System
- Current merge commit: https://github.com/tushar6457-git/SIH-2026-Land-Acquisition-System/commit/071094eb479a16fb0489d11418af7cc276d84a15
- PR #3: https://github.com/tushar6457-git/SIH-2026-Land-Acquisition-System/pull/3
- README: https://github.com/tushar6457-git/SIH-2026-Land-Acquisition-System/blob/main/README.md
- Project context: https://github.com/tushar6457-git/SIH-2026-Land-Acquisition-System/blob/main/docs/PROJECT_CONTEXT.md
- Problem statement PDF in repo: `docs/Land-Acquisiton-System.pdf` (note the spelling in the filename).

---

## 4. Existing frontend — preserve it

### Stack

- Vanilla HTML5
- CSS3
- ES6+ browser JavaScript
- No frontend framework and no build/bundling step
- Existing frontend was developed as a static prototype and should be preserved while backend functionality is added.

### Main frontend files

- `frontend/index.html` — current `main` version is approximately 1,285 lines.
- `frontend/css/styles.css` — main stylesheet; earlier inspection found approximately 1,900 lines.
- `frontend/js/app.js` — current `main` version is approximately 737 lines.
- `frontend/images/emblem.png` and `frontend/server.js` were deleted in Phase 1. Do not restore them. Express serves the frontend.

### Existing UI areas

The SPA has six main functional views/panels:

1. Dashboard
2. Proposal wizard (four-step UI)
3. GIS Map (inline SVG with sample parcel polygons)
4. Land Records (RoR/Khasra-style table)
5. R&R Tracking (sample cards)
6. Reports / Gazette list

It also has a header/sidebar, role/demo-user selector and modal, footer, accessibility controls (font size and contrast), and partial English/Hindi language toggles.

### What works today vs what is only a mock

- The UI shell and navigation/views render as a static prototype.
- Dashboard metrics and examples are hardcoded fictitious data.
- The proposal wizard is a frontend-only flow. It does not persist proposals to a database.
- The GIS view uses inline SVG and hardcoded parcel features, not a live spatial API.
- The land-record table is not backed by a real database.
- The role selector only changes demo display labels; it is not authentication or authorization.
- R&R cards and report items are sample content.
- Search/filter/export/report buttons and other UI controls have been identified as partially or not wired to real backend behavior.
- No live notifications, persistent file uploads, real PDF report generation, or audit trail have been implemented.

### Checked on `main` (14 December 2026)

- Fixed: pressing Enter on proposal step 1 no longer submits the proposal (retested).
- Open: `frontend/index.html` still says "Solatium Disbursed" near lines 491 and 989. Solatium is one part of compensation.

### Previously identified frontend review items

An earlier inspection reported the following items for later review. Re-check each in the current source before fixing; do not assume every item remains unchanged:

- Potential unsafe `innerHTML` interpolation/XSS surfaces.
- Demo role selector/modal is not real authentication or RBAC.
- A GIS polygon/parcel code mapping appeared incorrect (413 vs 409B).
- A status-badge CSS class inconsistency.
- Some hash links did not switch views as expected.
- Search, export, and report buttons were not fully wired.
- Proposal wizard validation was incomplete.
- English/Hindi translations were partial.
- One displayed timestamp was static.
- SVG map scaling/stretching needed review.
- Google Fonts are loaded externally; review offline/resilient behavior and CSP before changing.

Do not conduct a broad redesign as an incidental part of backend work. Preserve the current visual structure unless the user explicitly asks for a UI change.

---

## 5. Existing backend — Phase 1 foundation

### Stack

- Node.js
- Express 5
- `dotenv`
- `helmet`
- `cors`

### Committed backend structure

```text
backend/
├── package.json
├── package-lock.json
├── .env.example
├── server.js
└── src/
    ├── app.js
    ├── config/
    │   └── env.js
    ├── middleware/
    │   ├── security.js
    │   ├── staticFrontend.js
    │   └── errorHandler.js
    ├── routes/
    │   └── index.js
    ├── controllers/
    │   └── systemController.js
    ├── services/
    │   └── systemService.js
    └── utils/
        └── AppError.js
```

### Implemented backend behavior

- `backend/server.js` starts the Express app on the configured port and has graceful shutdown handlers for SIGINT/SIGTERM.
- `backend/src/app.js` applies Helmet, conservative CORS, JSON body parsing, API v1 routes, safe frontend static hosting, 404 handling, and centralized error handling.
- `GET /api/v1` returns application metadata.
- `GET /api/v1/health` returns basic process/application health data such as status, environment, uptime, and timestamp.
- Unknown `/api/...` routes return a structured API error.
- Malformed JSON is converted to a structured 400 response.
- Static hosting is rooted at the frontend directory and includes path-traversal/backslash/null-byte protections, dotfile denial, and blocking of `/server.js`.
- Helmet security headers and same-origin-by-default CORS policy are configured. Cross-origin browser access requires explicit origins in `CORS_ALLOWED_ORIGINS`.
- Existing frontend source files were not replaced during Phase 1.

### Current API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1` | API/application metadata |
| GET | `/api/v1/health` | Basic API/process health |
| GET | `/` | Serves the existing static frontend |

No domain CRUD endpoints currently exist for proposals, parcels, land records, compensation, R&R, reports, users, or uploads.

### Backend scripts

Run from `backend/`:

```powershell
npm install
npm start
```

Development watch mode:

```powershell
npm run dev
```

The default port is `3000`; frontend and API are served from the same Express server.

### Environment configuration currently committed

`backend/.env.example` currently contains:

```dotenv
# Server
NODE_ENV=development
PORT=3000

# Application Metadata
APP_NAME=National Land Acquisition & Management System (NLAMS)
API_VERSION=v1

# Security & Request Limits
# Leave empty for strict same-origin deployment; comma-separated list for explicit origins
CORS_ALLOWED_ORIGINS=
JSON_BODY_LIMIT=1mb
```

`backend/src/config/env.js` loads dotenv from `backend/.env` and parses the server/application settings. It currently has no database settings.

The root `.gitignore` ignores `.env` and `.env.*` while explicitly allowing `.env.example`. Keep it that way or improve it carefully; do not weaken secret protection.

---

## 6. Previous Phase 1 verification

Antigravity previously reported manual smoke tests with these results:

- API root and health endpoint: HTTP 200.
- Unknown API route: HTTP 404.
- Malformed JSON: HTTP 400.
- Frontend root, CSS, and JavaScript static assets: HTTP 200.
- Path traversal attempt: HTTP 403.
- Request for `/server.js`: HTTP 404.
- Untrusted Origin: no `Access-Control-Allow-Origin` header.

The original testing run had a sandbox/network limitation, and tests were rerun outside the sandbox according to the earlier report. Treat these as **previously reported Phase 1 smoke-test results**, not as proof that the current local checkout or current `main` has just been retested.

The current `backend/package.json` exposes only `start` and `dev` scripts; no automated test script or committed automated test suite was visible in the inspected package.

A new assistant must rerun relevant checks after synchronizing the local checkout and before claiming the current version works.

---

## 7. Local development environment

The user's known setup:

- Windows 11.
- Linux Mint 22.3 Cinnamon dual boot also exists, but recent development is happening on Windows.
- Laptop: Dell Inspiron 15 3525, Ryzen 3 3250U, 8 GB RAM, 256 GB NVMe, integrated AMD graphics.
- Workspace root: `C:\Developer`.
- NLAMS local project: `C:\Developer\SIH-2026-Land-Acquisition-System`.
- Antigravity IDE standalone version 2.10.0.
- Node.js `v26.15.0` installed; npm `11.21.3`.
- Git for Windows and Git Credential Manager are installed.
- GitHub HTTPS authentication via Git Credential Manager works. An SSH key is not required for the current HTTPS workflow.

### Terminal limitation

Antigravity's integrated terminal previously failed to launch because Windows Application Control / Smart App Control blocked its `node-pty` `conpty.node` component. External Windows PowerShell works and is the known workaround.

Give PowerShell-compatible commands and run them in an external PowerShell window when the integrated terminal fails. Do not casually recommend disabling Smart App Control or Defender.

---

## 8. Local PostgreSQL setup — created, but not connected to NLAMS

The user has reported completing the following local setup:

- PostgreSQL **19.0** installed on Windows.
- Installation directory: `C:\Program Files\PostgreSQL\19`.
- `psql.exe` exists at `C:\Program Files\PostgreSQL\19\bin\psql.exe`.
- Windows service `postgresql-x64-19` was confirmed Running.
- `psql --version` reported `psql (PostgreSQL) 19.0`.
- A login role named `land_app_user` was created.
- A database named `land_acquisition_db` was created and assigned to `land_app_user`.
- The user reported completing the role/database creation and has set a password privately.

**Never ask for or display the user's database password.**

Important distinction:

- PostgreSQL is installed and the database/role were reportedly created on the user's computer.
- The NLAMS Node application is **not yet connected** to that database in the current GitHub `main` code.
- The `pg` Node package has not been confirmed installed. The next suggested command was `npm install pg`, but the user only pasted the `.env.example` and `src/config/env.js` contents afterward. Do not assume the install succeeded.
- There is no confirmed table/schema/migration yet.
- Database credentials must go into the ignored local `backend/.env` file, never into chat or GitHub.

### PostGIS installer caution

The user downloaded an OSGeo/PostGIS bundle for PostgreSQL 19 (`postgis-bundle-pg19x64-setup-3.7.0-4.exe`). Windows Smart App Control blocked it. The file was not Authenticode-signed (`Status: NotSigned`). Its MD5 matched the checksum published on the OSGeo download site, but that only confirms the downloaded file matched that published checksum; it does not cryptographically establish publisher identity.

The safe decision at the time was **not to force-run the installer and not to disable Smart App Control**. Continue development without forcing this installer. If PostGIS cannot be safely installed, the assistant may propose a temporary GeoJSON/JSONB or coordinate-based implementation, clearly documenting that it is not equivalent to full PostGIS spatial querying. Revisit PostGIS through a trusted, approved installation route before claiming the spatial database target is complete.

---

## 9. Current precise status snapshot

| Area | Actual status at last check |
|---|---|
| Existing frontend | Static UI is present; most domain data is mock data |
| Frontend framework | Vanilla HTML/CSS/JS; no framework/build system |
| Express backend foundation | Committed to GitHub `main` through merged PR #3 |
| Static frontend hosting through Express | Implemented |
| API root and basic health endpoints | Implemented |
| Security middleware / conservative CORS / centralized errors | Implemented in Phase 1 |
| Domain APIs | Not implemented |
| PostgreSQL installed locally | Yes, user-reported and version/service verified |
| `land_app_user` role | User reported created |
| `land_acquisition_db` database | User reported created |
| Node `pg` dependency | Not present in current GitHub `main`; local install not confirmed |
| Node-to-PostgreSQL connection pool | Not implemented |
| Database schema/migrations | Not implemented/confirmed |
| PostGIS extension | Not installed/confirmed; installer was blocked |
| Real authentication/RBAC | Not implemented |
| Persistent project/proposal workflow | Not implemented |
| Live GIS / spatial queries | Not implemented |
| Real land-record integration | Not implemented; sample/mock UI only |
| Real compensation/R&R ledger | Not implemented; sample/mock UI only |
| Real reports/PDF generation | Not implemented |
| File uploads/audit trail/notifications | Not implemented |
| Automated backend test suite | Not visible in current package scripts/repository inspection |

---

## 10. Suggested development sequence — planning only, not authorization to start

Do not start these tasks automatically. Use them as a possible roadmap after the user has reviewed the current state and approved the next phase.

1. **Synchronize and verify Git state.** Fetch remote, inspect branches, safely move the local work to the updated `main` or a feature branch created from it after user approval. Confirm clean working tree.
2. **Database connectivity foundation.** Add the `pg` dependency; add validated database configuration to `backend/.env.example` and `src/config/env.js`; implement a reusable PostgreSQL pool, connection error handling, graceful pool shutdown, and a database connectivity check. Keep local credentials in ignored `backend/.env` only.
3. **Database schema.** Agree the minimum viable relational model before creating tables. Include a documented migration/schema file rather than undocumented manual-only database edits. Decide how spatial data is represented based on whether PostGIS can be installed safely.
4. **Domain API design.** Define the minimum end-to-end entities and status transitions before building routes. Avoid implementing every possible feature at once.
5. **Persistent proposal workflow.** Connect the existing wizard to a real backend endpoint and PostgreSQL without replacing the current frontend design.
6. **Parcels and GIS.** Store and retrieve at least five demo parcels; use PostGIS when available and clearly identify any GeoJSON-only fallback.
7. **Land records and R&R.** Replace mock content for the demonstrated end-to-end workflow with persistent, clearly fictitious demo records.
8. **Authentication/RBAC, audit, uploads, reporting.** Implement only after the core workflow and user roles are clearly designed and tested.

At every stage: small diff, explain changed files, validate behavior, protect secrets, and wait for user approval before Git push/merge.

---

## 11. Git and PowerShell operating procedure

Before doing anything to the repository, use external PowerShell and run:

```powershell
cd C:\Developer\SIH-2026-Land-Acquisition-System
git status --short --branch
git fetch origin
git branch -vv
git log --oneline --decorate -8 --all
```

Inspect the output before deciding which branch to use. In particular, confirm whether local `phase-1` is still at `33460cd` and whether `origin/main` is at `071094e` or a later commit.

When changes are eventually approved:

```powershell
cd C:\Developer\SIH-2026-Land-Acquisition-System
git status --short
# inspect changed files and secrets before staging
 git diff
 git diff --check
```

Then stage only intended files, inspect staged changes, commit, and push only after the user approves. Do not blindly use `git add .` if there is any chance `.env`, credentials, generated files, or unrelated work may be present.

---

**End of handoff.** When in doubt, trust the actual source code and Git history over old notes in this document. Re-verify anything that may have changed after 14 December 2026.
