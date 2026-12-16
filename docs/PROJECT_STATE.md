# NLAMS — Current Project State (`docs/PROJECT_STATE.md`)

**Project:** National Land Acquisition & Management System (NLAMS) — Student Prototype (`SIH26016`, Team SingularityX)
**Last updated:** 16 December 2026
**Active branch:** `phase-2-foundation` (HEAD `b36f8a3`; uncommitted MVP changes awaiting user review — no commit/push performed)
**Disclaimer:** Student prototype, not a Government of India website or official system. All sample metrics, projects, parcels, landowners, compensation values, R&R entries, deadlines, and reports are fictitious demo data. Legal compliance and statutory formulas remain unimplemented pending official Act verification ([D4](DECISIONS.md#d4--prototype-scope--statutory-verification-gate)).

> **Source-of-truth order (per `AGENTS.md`):** (1) Actual code and current command output, (2) this file and [DECISIONS.md](DECISIONS.md), (3) [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) and [NLAMS_Handoff.md](NLAMS_Handoff.md) (historical snapshots).

---

## 1. Status Labels Used
- **VERIFIED** — Directly verified with current command output or exact file:line inspection.
- **IMPLEMENTED — UNVERIFIED** — Code exists, but runtime/browser/end-to-end verification is incomplete.
- **MOCK** — Hardcoded fictitious UI data or local preview fallback.
- **PLANNED** — Not implemented yet.
- **BLOCKED** — Blocked by an explicit environment or policy constraint.

---

## 2. Feature & Component Matrix (16 December 2026)

| Area | Status | Evidence / Notes |
|---|---|---|
| Environment secrets protection | **VERIFIED** | Root `.gitignore` lines 237–245 ignore `.env`, `.env.*`, `backend/.env`, `backend/.env.*`, `uploads/`. `git ls-files backend/.env` is empty; `git log --all --oneline -- backend/.env` is empty; `git check-ignore -v backend/.env` confirmed `.gitignore:243`. `backend/.env.example` holds placeholders only. |
| PostgreSQL 19 pool & config | **VERIFIED** | `backend/src/config/env.js`, `backend/src/db/pool.js`. Single shared `pg.Pool`, `OID 1082` (`DATE`) returns raw `YYYY-MM-DD`, `OID 1700` (`NUMERIC`) preserved as decimal strings, `withTransaction()` uses single client + `BEGIN`/`COMMIT`/`ROLLBACK` + `finally` release, graceful `closePool()` in `backend/server.js`. Connected live to `PostgreSQL 19.0` (`land_acquisition_db` / `land_app_user`). |
| Ordered SQL migration runner & schema | **VERIFIED** | `backend/src/db/migrate.js`, `database/migrations/001_initial_schema.sql`, `database/migrations/002_test_fixture_isolation.sql`. Advisory lock (`72616016`), `schema_migrations` SHA-256 checksums, transaction per migration. Both migrations applied cleanly (`002` adds non-destructive `is_test_fixture` flags without deleting any rows or audit history). Created **23 public tables** with foreign keys, partial unique indexes, maker-checker `CHECK` constraints, and append-only/immutability triggers. |
| Health endpoints (`/health`, `/health/db`) | **VERIFIED** | `GET /api/v1/health` (`200`) and `GET /api/v1/health/db` (`200`: `connected: true`, `PostgreSQL 19.0`, `latestMigration: 001_initial_schema.sql`, `latencyMs: 142.68`, `spatialMode: GEOJSON_JSONB_FALLBACK_NOT_POSTGIS`). |
| Idempotent fictional demo seed | **VERIFIED** | `database/seeds/seed.js`. Reference/domain seed verified idempotent (`{"roles":7,"permissions":38,"proposals":3,"parcels":10,"families":6}`). All **7 demo accounts** now exist in PostgreSQL (`users: 7` returned via `listUsers()` after user set `DEMO_USER_PASSWORD` in local `backend/.env`). |
| Auth (`scrypt` + HTTP-only DB sessions + CSRF) | **VERIFIED** (API + unit + PG integration) | `backend/src/utils/password.js` (`N=131072, r=8, p=1, keylen=64, saltBytes=16, maxmem=256MB`, `timingSafeEqual`), `backend/src/services/authService.js`, `backend/src/middleware/auth.js`. Sessions store SHA-256 token hash in `user_sessions`, `HttpOnly`, `SameSite=Lax`, `Secure` in HTTPS/prod, logout revocation, CSRF via `X-CSRF-Token`, unauth `401`, wrong pw `401`, missing CSRF `403 CSRF_TOKEN_INVALID`. |
| RBAC (7 roles) & horizontal scope | **VERIFIED** (unit + PG integration) | `backend/src/config/rbac.js`, `backend/src/middleware/auth.js`. Default-deny routes. `SYSTEM_ADMIN` blocked from finance approve (`403`), `AUDITOR` read-only (`403` on writes), `AGENCY` scoped to own `proposing_agency` + `state_code`. |
| Append-only hash-chained audit trail | **VERIFIED** (unit + PG integration) | `backend/src/services/auditService.js`. Transactional SHA-256 chain with `pg_advisory_xact_lock(72616017)`, DB trigger blocks `DELETE`/`UPDATE` (`SQLSTATE 55000`), tamper test detects payload edits, live DB chain verified valid across **48 events** post-integration (`headHash: 2c0481a698bcacc30027594cdcf2476363f8ee4e839624667b0c94adaa8777dc`) and **54 events** post upload round-trip verification. |
| Proposals, 20-stage transition matrix & history | **VERIFIED** (unit + PG integration) | `backend/src/config/workflow.js`, `backend/src/repositories/proposalRepository.js`, `backend/src/services/proposalService.js`. Optimistic concurrency (`version`), canonical 20 stages, invalid jump `DRAFT -> AWARD_DECLARED` returns `409`, written reason required for returns/rejects/withdrawals/stays/lapse, court stay preserves prior stage, operational gate checks before `AWARD_DECLARED`/`POSSESSION_TAKEN`/`CLOSED`. |
| GeoJSON validation & SVG map integration | **VERIFIED** (backend unit + PG integration); **IMPLEMENTED — UNVERIFIED** (browser UI) | `backend/src/utils/geojson.js` (RFC 7946 `Polygon`/`MultiPolygon`, closed rings, self-intersection, bbox check, separate `calculated_geom_area_sqm` preserving `recorded_area_sqm`), `GET /api/v1/parcels/geojson`. Marked `GEOJSON_JSONB_FALLBACK_NOT_POSTGIS` (**not PostGIS**). Existing SVG map preserved; `frontend/js/workspace.js` binds DB features when signed in and falls back to mock SVG when signed out. |
| PostGIS (`T2` spatial target) | **BLOCKED** (on Windows host) | Unsigned OSGeo PostGIS Windows installer blocked by Smart App Control ([D2](DECISIONS.md#d2--spatial-storage-strategy-windows-smart-app-control)). Linux Mint 22.3 PostGIS verification remains mandatory before claiming `T2` complete. |
| Versioned land records & 100% ownership shares | **VERIFIED** (unit + PG integration) | `backend/src/services/parcelService.js`. `land_records` partial unique index enforces one current row, trigger blocks overwriting history/deletes, `BigInt` basis-10000 share validation requires exactly `100.0000%` (`90%` rejected `400`, `60/40` accepted `201`). |
| Compensation assessments & payment ledger | **VERIFIED** (unit + PG integration) | `backend/src/services/financeService.js`, `backend/src/utils/money.js` (`BigInt` paise). Manual entry only (`ILLUSTRATIVE — NOT A LEGAL DETERMINATION`, no statutory formula per D4). `DRAFT -> FINANCE_VERIFIED -> APPROVED`, premature approve `409`, self-approve blocked `403`, payment cap enforced to exact paise (`409 PAYMENT_CAP_EXCEEDED`), retry reference for `FAILED` payments. |
| Affected families & R&R tracking | **VERIFIED** (PG integration) | `backend/src/services/rrService.js`. Manual entitlements only (no auto-calculated statutory eligibility per D4), duplicate `(family_id, entitlement_code)` rejected `409`, separate `rr_infrastructure_milestones`. |
| Field verifications (immutable visits) | **VERIFIED** (PG integration) | `backend/src/services/operationsService.js`. Visit payload immutable via DB trigger, officer self-review blocked `403`. |
| Document uploads (`PDF/JPG/PNG`, `<= 10 MB`) | **VERIFIED** (unit + magic-byte rejection + valid PDF/PNG round-trip) | `backend/src/utils/multipart.js`, `backend/src/services/operationsService.js`. Pure-JS multipart parser; HTML-as-PDF rejected `400 FILE_SIGNATURE_MISMATCH`; valid **PDF & PNG** uploads (`201`) and downloads (`200`) verified byte-exact with SHA-256 match, `X-Content-Type-Options: nosniff`, `attachment` disposition, `401` unauthenticated download blocked, `403` cross-scope download blocked, and storage strictly outside `frontend/` webroot (`backend/uploads/`). Attached to isolated `is_test_fixture = TRUE` proposal so demo Documents view stays clean. |
| Operational deadline tracking (D4-safe) | **VERIFIED** (unit + seeded DB) | `backend/src/utils/dates.js`, `backend/src/services/operationsService.js`. Date-only `Asia/Kolkata` arithmetic, strictly `CONFIGURED_OPERATIONAL` / `USER_RECORDED_EVENT` with non-legal-advice disclaimer; extensions and stays logged to audit trail. |
| Dashboard summary (8 KPI groups) | **VERIFIED** (PG integration) | `GET /api/v1/dashboard/summary` queries PostgreSQL live with scope & filter params (`state`, `district`, `proposalId`, `stage`, `category`), returning all 8 indicator groups (`POSTGRESQL_LIVE_FICTITIOUS_DEMO_DATA`). |
| Reports & safe CSV export | **VERIFIED** (unit + PG integration) | `GET /api/v1/reports/:type` (`portfolio`, `parcels`, `compensation`, `rr`, `deadlines`, `audit`). `backend/src/utils/csv.js`: RFC 4180 quoting, CRLF, UTF-8 BOM (Hindi Excel support), formula-injection neutralization, audit-logged CSV export. |
| Frontend live workspace (`api.js`, `workspace.js`, EN/HI, responsive/high-contrast) | **VERIFIED** (Chrome 1280×800 + 375×812 + 26/26 tests) | Verified live in Chrome signed in as `demo_admin` (`SYSTEM_ADMIN`): `0` app JS errors, `0` failed API calls (`65` requests; `/api/v1/*` = `200`). Fixed `appendChild` nested-array bug, converted **79** `font-size` rules to `rem` (verified `13px`/`14px`/`17px` scaling live in Chrome; `--base-font-size: 14px` restored post-recheck), fixed `body.high-contrast` collisions (verified crisp white-on-dark across header, `h1`, KPIs, alerts, SVG chart live in Chrome), moved GIS `Cartographic Layers` bottom-right (clearing Parcel `411`), docked GIS popup top-left (Parcel `413` clickable while `409A` open), added Indian INR formatting, `Live Demo` ticker, updated footer labels, single-line pill buttons, `Met` deadline text, and compact mobile GIS height (`351×540px`, `0` horizontal overflow at `375×812`). Inline SVG favicon + minor `brand-mark`/`avatar-circle`/popup-label polish applied after 2nd Chrome pass (26/26 tests pass). |
| Automated test suites | **VERIFIED** | `d6-batch1.test.js` + `d6-batch2.test.js` + `unit-core.test.js` + `ui-workspace.test.js`: **26/26 PASS** (sandboxed). `db-integration.test.js`: **1/1 PASS** (`10630.065ms`, exit code `0`, zero `pg` deprecation warnings). |
| Test fixture isolation (`002_test_fixture_isolation.sql`) | **VERIFIED** | Non-destructive `is_test_fixture` column added and applied; `db-integration.test.js` `finally` tags newly created synthetic rows `is_test_fixture = TRUE`. **2** integration-test fixture datasets remain isolated (not deleted): `raw_proposals: 5` (`isolated_proposals: 2`, `isolated_families: 2`). Demo API views return exact clean counts: **3** proposals (`NLAMS-DEMO-PROP-2026-001`..`003`), **10** parcels, **4** assessments, **2** payments, **6** families (`FAM-DEMO-001`..`006`), **3** field visits, **7** demo users. |

---

## 3. Definition-of-Done Targets (`T1`–`T3`)

| Target | Requirement | Status |
|---|---|---|
| `T1` | ≥ 1 project stored persistently in PostgreSQL progressing through stages | **VERIFIED** (3 seeded demo proposals + 1 integration test proposal transitioned via Express API) |
| `T2` | ≥ 5 parcels stored with spatial geometry in **PostGIS** and displayed on GIS view | **BLOCKED / PARTIAL** (10 demo parcels stored with validated GeoJSON/JSONB in PostgreSQL 19; PostGIS verification on Linux Mint 22.3 still required) |
| `T3` | End-to-end workflow via Express API replacing mock data | **VERIFIED (backend API)** / **IMPLEMENTED — UNVERIFIED (live browser walkthrough after `DEMO_USER_PASSWORD` setup)** |

---

## 4. Environment Variables (Names Only — Never Commit Values)

`NODE_ENV`, `PORT`, `APP_NAME`, `API_VERSION`, `CORS_ALLOWED_ORIGINS`, `JSON_BODY_LIMIT`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL`, `DB_POOL_MAX`, `DB_IDLE_TIMEOUT_MS`, `DB_CONN_TIMEOUT_MS`, `DB_STATEMENT_TIMEOUT_MS`, `SESSION_TTL_HOURS`, `COOKIE_SECURE`, `UPLOAD_DIR`, `DEMO_USER_PASSWORD`.

---

## 5. Known Gaps & Remaining Manual Steps

1. **Hard-refresh (`Ctrl+Shift+R`)** `http://localhost:3000/` in Chrome to verify the final 3-line polish (`--base-font-size: 14px` initial load, inline SVG favicon eliminating `/favicon.ico 404`, high-contrast `NLAMS`/`AK` badges, and `₹ 1,36,40,000` single-line popup value).
2. **Sign-out / Sign-in modal / Signed-out Mock UI live Chrome check (`BLOCKED`):** Browser tab was already authenticated as `demo_admin`; sign-out was intentionally skipped so the session was not locked out without credentials. Live auth login/logout API behavior is verified via `db-integration.test.js` (`1/1 PASS`).
3. **Two isolated integration-test fixture datasets (`IT-*`)** remain stored in PostgreSQL with `is_test_fixture = TRUE` (`raw_proposals: 5`, `isolated_proposals: 2`, `isolated_families: 2`) so append-only audit/history rows stay intact without polluting demo views.
4. **Statutory verification (`D4`)** remains partial: no automatic compensation formulas, solatium multipliers, statutory R&R eligibility, or statutory due-date calculations are implemented.
5. **PostGIS (`D2`)** remains unverified on Windows (Smart App Control blocks unsigned installer). Verify on Linux Mint 22.3 before closing `T2`.
6. **Minor remaining polish:** Header brand text, footer links, status badge tokens, and KPI subtitles remain English when `हिन्दी` is toggled; mobile (`375px`) sidebar stays expanded vertically (`~917px` before content) with no collapsible drawer; DevTools reports minor form-label/id `[issue]` hints on static HTML inputs.
7. **Git status:** All changes are uncommitted on `phase-2-foundation`. No commit or push was performed.
