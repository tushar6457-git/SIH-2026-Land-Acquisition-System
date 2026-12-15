# NLAMS — Current Project State (`docs/PROJECT_STATE.md`)

**Project:** National Land Acquisition & Management System (NLAMS) — Student Prototype (`SIH26016`, Team SingularityX)
**Last updated:** 15 December 2026
**Active branch:** `phase-2-foundation` (branched from `origin/main` at `071094e`, `--no-track`)
**Disclaimer:** Student prototype, not a Government of India website or official system. All sample metrics, projects, parcels, landowners, R&R entries, and reports are fictitious mock data.

> **Source-of-truth order (per `AGENTS.md`):** (1) Actual code and current command output, (2) this file and [DECISIONS.md](DECISIONS.md), (3) [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) and [NLAMS_Handoff.md](NLAMS_Handoff.md) (historical snapshots).

---

## 1. Status Labels Used
- **VERIFIED** — Directly verified with current command output or exact file:line inspection.
- **IMPLEMENTED-UNVERIFIED** — Code exists, but runtime/browser/end-to-end verification is incomplete.
- **MOCK** — Hardcoded fictitious UI data or local alert/toast simulation; no persistence.
- **PLANNED / MISSING** — Not implemented yet.

---

## 2. Current Feature & Component Matrix

| Area | Status | Evidence / Notes |
|---|---|---|
| Express 5 backend server & static hosting | **VERIFIED** (foundation) | `backend/server.js`, `backend/src/app.js`, `backend/src/middleware/staticFrontend.js`. In-process `app(req, res)` check on 15 Dec 2026 returned `200` on `/`, `/css/styles.css`, `/js/app.js`, `/api/v1`, `/api/v1/health`; `404` on `/api/v1/unknown` and `/server.js`; `403` (`FORBIDDEN_PATH`) on `/%2e%2e/backend/package.json`; and `400` (`INVALID_JSON`) on malformed JSON. |
| Security middleware (Helmet CSP, conservative CORS) & error handler | **VERIFIED** (`helmetMiddleware` & `errorHandler` unit-tested; `corsMiddleware` inspected) | `backend/src/middleware/security.js:10` (`scriptSrcAttr: ["'none'"]` after verifying zero inline `on*` handlers in `frontend/index.html`); `backend/src/middleware/errorHandler.js:25` now checks `config.nodeEnv === 'production'`. `helmetMiddleware` CSP and `errorHandler` production masking are verified via `backend/tests/d6-batch1.test.js` (`node --test`); `corsMiddleware` is verified by code inspection only. |
| `pg` PostgreSQL driver | **IMPLEMENTED-UNVERIFIED** (installed, uncommitted) | `pg` `^8.23.1` (pure JS; no `pg-native`) added in uncommitted `backend/package.json` and `backend/package-lock.json`. `require('./backend/node_modules/pg').Pool` returned `function` on Node `v26.15.0`. **Not yet connected** to PostgreSQL; no pool, DB env vars, or SQL migrations exist. |
| Local PostgreSQL 19 (`land_acquisition_db` / `land_app_user`) | **IMPLEMENTED-UNVERIFIED** (user-reported) | Reported in `docs/NLAMS_Handoff.md` lines 318–327. Not re-probed in this session because `backend/.env` does not exist locally (`Test-Path backend\.env` returned `False`). |
| PostGIS (`T2` spatial target) | **MISSING** | Unsigned OSGeo Windows installer was blocked by Smart App Control (handoff line 341). Per [D2](DECISIONS.md#d2--spatial-storage-strategy-windows-smart-app-control), GeoJSON/JSONB will be used temporarily on Windows and explicitly labelled **not PostGIS**. Real PostGIS verification on Linux Mint 22.3 remains mandatory for `T2`. |
| Database schema, migrations & seeds | **MISSING** | `database/` contains only `.gitkeep`. |
| Domain REST APIs (proposals, parcels, records, R&R, reports, audit) | **MISSING** | `backend/src/routes/index.js` exposes only `GET /api/v1` and `GET /api/v1/health`. |
| Authentication, sessions & RBAC (`R22`) | **MISSING** | UI has Demo Role Picker labels only (`frontend/index.html:69-76, 1247-1278`; `frontend/js/app.js:231-279, 1340-1377`). Planned via `node:crypto.scrypt` + HTTP-only sessions + CSRF + server RBAC per [D5](DECISIONS.md#d5--authentication-sessions--rbac). |
| Dashboard metrics & state bar chart | **MOCK** (D6 Batch 1 hardened) | Single data source `STATE_ACQUISITION_DATA` (`frontend/js/app.js:324-365`) drives both KPIs (`1,42,820 Ha` notified, `98,420 Ha` acquired, `68.9%`) and chart bars, resolving the 30 Ha mismatch (`142,850` vs `142,820`). `tooltip` (`app.js:548-587`) and `toast` (`app.js:281-319`) now use `document.createElement` + `textContent` instead of `innerHTML`. Unverified solatium claims neutralised (`index.html:220, 363-366, 436-492`). |
| Proposal submission wizard (4 steps) | **MOCK** (D6 Batch 2 P1 wired) | Local form UI (`frontend/index.html:500-799`). `Enter` in Steps 1–3 now validates and advances steps; Step 1 validates all 5 mandatory `*` fields; stepper tabs enforce forward validation and update `aria-selected`; Steps 2–4 inputs have matching `for`/`id`/`name`; `Save Local Demo Draft` persists/restores browser `localStorage` draft (`nlams_demo_proposal_draft_v1`, file inputs excluded, cleared on cancel/submit); Step 4 submit records sequential `NLAMS-DEMO-PROP-2026-001`. **Still missing:** backend API persistence & file upload storage. |
| GIS map view | **MOCK** (D6 Batch 2 P1 wired) | Static inline SVG (`frontend/index.html:826-907`) with `preserveAspectRatio="xMidYMid meet"`. `#gis-parcel-popup` starts hidden (`styles.css:1612`), polygons have `tabindex="0"`/`role="button"`/`Enter`+`Space` support, `#toggle-acquired` hides both acquired polygons and their `.parcel-text` labels, `"View GIS"` links jump to `#view-gis` and select the target parcel, and mobile (`<=768px`) stacks overlays cleanly (`styles.css:1939-1962`). **Still planned:** Leaflet offline replacement per [D3](DECISIONS.md#d3--gis-map-viewer). |
| Land records table, search, filter & export | **MOCK** (D6 Batch 2 P1 wired) | 6 static rows (`409A`–`413`); village filter defaults to `All Villages` (`index.html:1023`), live search + village filter update `#records-filter-status` and empty state (`app.js`), CSV export (`btn-export-records-csv`) exports filtered rows with formula-injection protection (`sanitizeCsvCell`), and all 6 `"View GIS"` links jump to `#view-gis` and open the matching parcel popup. **Still pending (P2):** horizontal table scroll wrapper on `<768px`. |
| R&R tracking & reports / Gazette | **MOCK** (D6 Batch 2 P1 wired) | Static R&R cards (`index.html:1120-1191`) remain mock; Reports buttons (`gazette-492`, `sia-eval-demo`) now open a clearly labelled prototype report preview (`#report-preview-panel`) with `Print / Save as PDF` (`@media print`) and `.txt` download (`app.js`), explicitly stating entries are fictitious and not official government or TISS documents. |
| Statutory deadline indicators, CSV export & print-to-PDF | **MISSING** | Planned per [D8](DECISIONS.md#d8--analytics--reporting) after verifying official India Code Act text per [D4](DECISIONS.md#d4--prototype-scope--statutory-verification-gate). |
| Predictive analytics (`R21`) | **MISSING (explicitly unfulfilled)** | Rule-based deadline indicators will **not** be labelled ML or predictive AI per [D8](DECISIONS.md#d8--analytics--reporting). |
| English / Hindi bilingual toggle (`R26`) | **IMPLEMENTED-UNVERIFIED** (partial) | 55 `data-en` / 55 `data-hi` elements (`app.js:82-87`). Most views remain English-only; `initNavigation` resets titles to English (`app.js:128-156`); `<html lang>` never updates. Browser-untested. |
| Accessibility & mobile responsiveness (`R27`) | **IMPLEMENTED-UNVERIFIED** (partial / defective) | Skip link, contrast toggle, and `@media` at `1120px`/`768px` exist, **but audit found:** `A-`/`A`/`A+` (`app.js:24-57`) sets `html` `fontSize` while `styles.css` uses `px` everywhere (0 `rem` units — text never scales); `body.high-contrast` leaves hardcoded `#FFFFFF`/`#F1F5F9`/`#F8FAFC` backgrounds on `.gov-table`, inputs, and GIS panels with `#FFFFFF` text; table horizontal scroll, R&R grid collapse, GIS overlays, modal `Escape`/focus trap, and keyboard SVG access remain missing. |
| Automated test suite | **IMPLEMENTED-UNVERIFIED** (D6 Batch 1 + Batch 2 P1 unit/mock-DOM suites) | `backend/tests/d6-batch1.test.js` + `backend/tests/d6-batch2.test.js` (**12/12 tests pass** via `node --test` using Node built-in test runner; zero new dependencies). `backend/package.json` still lists only `start` and `dev` scripts; live Chrome browser visual/DOM execution remains unrun. |
| Workflow bottleneck study (`R1`) | **MISSING** | Not yet written in `docs/`. |

---

## 3. Definition-of-Done Targets (`T1`–`T3`)

| Target | Requirement | Status |
|---|---|---|
| `T1` | ≥ 1 project stored persistently in PostgreSQL progressing through statutory stages | **MISSING** |
| `T2` | ≥ 5 parcels stored with spatial geometry in **PostGIS** and displayed on GIS view | **MISSING** (GeoJSON/JSONB temporary Windows fallback approved; real PostGIS on Linux Mint mandatory to mark complete) |
| `T3` | End-to-end RFCTLARR workflow (proposal → transitions → parcels/records → compensation & R&R → closure) via Express API replacing mock data | **MISSING** |

---

## 4. Environment & Git Snapshot (15 December 2026)
- **OS / Hardware:** Windows 11, Ryzen 3 3250U, 8 GB RAM, Smart App Control enabled (dual-boot Linux Mint 22.3 Cinnamon available for PostGIS verification).
- **Runtime:** Node `v26.15.0`, npm `11.21.3`.
- **Git branches:**
  - `HEAD` → `phase-2-foundation` (created from `origin/main` `071094e`, `--no-track`).
  - `origin/main` → `071094e` (PR #3 merged).
  - `main` (local, untouched) → `239c8d0` (3 commits behind `origin/main`).
  - `phase-1` / `origin/phase-1` → `33460cd` (merged in PR #3).
  - `backend-development` / `origin/backend-development` → `239c8d0` (stale).
  - `origin/dev-RishurajPandey` → `49074eb` (merged in PR #2).
  - `origin/dev-prashantpandey99` → `5037985` (merged in PR #1).
- **Local exclusions:** `AGENTS.md` is excluded via `.git/info/exclude` (line 8).
- **Uncommitted / untracked working tree (no commit/push approved yet):**
  - Modified: `backend/package.json`, `backend/package-lock.json` (`pg ^8.23.1`), `backend/src/middleware/security.js`, `backend/src/middleware/errorHandler.js`, `frontend/js/app.js`, `frontend/index.html`, `frontend/css/styles.css`.
  - Untracked: `backend/tests/d6-batch1.test.js`, `backend/tests/d6-batch2.test.js`, `docs/NLAMS_Handoff.md` (designated to be tracked as documentation), `docs/DECISIONS.md`, `docs/PROJECT_STATE.md`.

---

## 5. Known Blockers & Mandatory Verification Gates
1. **No `backend/.env` yet** — Database connection cannot be tested until local credentials are placed in git-ignored `backend/.env` (never committed or pasted in chat).
2. **Statutory verification gate (`D4`) — PARTIALLY VERIFIED (unresolved legal applicability):**
   - Full statutory verification against official India Code RFCTLARR Act, 2013 (Act No. 30 of 2013) text and applicable state/central rules remains **incomplete / unresolved**.
   - **Restrictions in force:** Do **not** implement statutory compensation formulas, R&R eligibility calculations, or legally derived deadline calculations; use clearly labelled illustrative/mock data wherever legal values are needed; do **not** claim the prototype is legally compliant.
   - **Unresolved items marked for review:** Exact applicability and rules for Sec 4 (SIA), Sec 11 (Preliminary Notification), Sec 15 (Hearing of Objections & timelines), Sec 19 (Declaration), Sec 23 & Sec 30 (Award & Solatium computation), Sec 40 (Urgency Clause), Sec 41 (SC/ST safeguards), and Second Schedule R&R entitlements.
3. **PostGIS gate (`D2`)** — Real PostGIS installation and spatial-query verification on Linux Mint 22.3 required before claiming `T2` complete.
4. **Browser DevTools & live TCP checks unavailable in session** — In-process Express serving of `/`, `/js/app.js` (on-disk `51151 B`), `/css/styles.css` (on-disk `49736 B`), and `/api/v1/health` (`200` + `script-src-attr 'none'` CSP) was verified; however, live TCP loopback requests in the sandbox hit `EACCES`, and `chrome_devtools` browser automation failed to connect because Chrome remote debugging (`DevToolsActivePort`) was not enabled on the host.
5. **Completed & next steps (waiting for review — do not continue automatically):**
   - **D6 Small Batch 1 (COMPLETED):** XSS hardening (`toast`, `tooltip`), single KPI/chart source (`1,42,820 Ha` / `98,420 Ha`), Parcel `413`/`412`/`411` & `badgeClass` fixes, demo proposal ID (removed `MHA`), TISS mock attribution, unverified legal wording neutralised, `security.js` (`scriptSrcAttr: ["'none'"]`), `errorHandler.js` (`config.nodeEnv`), and `backend/tests/d6-batch1.test.js`.
   - **D6 Interaction Audit (COMPLETED):** Full code trace across `frontend/index.html`, `frontend/js/app.js`, and `frontend/css/styles.css` (see Section 6 below).
   - **D6 Batch 2 — P1 Interactions ONLY (COMPLETED, awaiting review):** Unified navigation & hash routing (breadcrumb, footer, `View GIS` parcel jumps), Land Records search/village filter/`All Villages` default/CSV export (with formula-injection protection), Reports printable/downloadable prototype actions, GIS popup initial hide + keyboard access + layer toggle label sync + `xMidYMid meet` + responsive overlays, Proposal Wizard validation/`Enter`/ARIA/bindings + clearly labelled `localStorage` demo draft persistence, and `backend/tests/d6-batch2.test.js` (12/12 passing).
   - **Remaining P2 & Phase 2A (NOT started — awaiting approval):** P2 items (`A-`/`A`/`A+` `rem` typography scaling, `body.high-contrast` background overrides, EN/HI full coverage + keeping Hindi titles on navigation, `#role-picker-modal` `Escape`/focus trap, chart keyboard tooltips, `#live-timestamp` ticking, Land Records mobile table scroll wrapper) OR Phase 2A DB Connectivity Foundation (`DB_*` env parsing, `pg` pool, shutdown hook, DB health endpoint).

---

## 6. D6 Browser Interaction Audit Findings & P1 Resolution Status (15 December 2026)

1. **Non-sidebar hash links dead (High — FIXED in Batch 2 P1):** Breadcrumb `Home`, Land Records `View GIS` links, and footer `#hash` links now route via `initNavigation()` / `initHashRouting()` + `hashchange`.
2. **Land Records search, village filter & export dead (High — FIXED in Batch 2 P1):** Default changed to `All Villages`, live search + village filter wired, and CSV export with formula-injection protection (`sanitizeCsvCell`) added.
3. **Reports PDF buttons dead (High — FIXED in Batch 2 P1):** Wired to `#report-preview-panel` with `Print / Save as PDF` (`@media print`) and `.txt` prototype download with explicit mock disclaimers.
4. **GIS popup open on load & toggle/keyboard gaps (High — FIXED in Batch 2 P1):** `.gis-popup-card` defaults to `display: none`; polygons support `tabindex="0"` + `Enter`/`Space`; `#toggle-acquired` syncs acquired parcel labels; `preserveAspectRatio="xMidYMid meet"` and `@media (max-width: 768px)` overlay stacking added.
5. **Proposal wizard Enter, tab validation & input binding gaps (High — FIXED in Batch 2 P1):** `Enter` in Steps 1–3 validates and advances steps; Step 1 checks all 5 required `*` fields; stepper tabs enforce forward validation & update `aria-selected`; Steps 2–4 have `for`/`id`/`name`; `Save Local Demo Draft` persists/restores `localStorage` mock draft.
6. **Font scaling `A-`/`A`/`A+` non-functional in CSS (Medium — P2 OPEN):** `app.js:24-57` changes `document.documentElement.style.fontSize`, but `styles.css` still uses `px` everywhere (`0` `rem` units).
7. **High-contrast white-on-white collisions (Medium — P2 OPEN):** `body.high-contrast` (`styles.css:100-116`) sets `--text-ink: #FFFFFF` while `.gov-table`, inputs, GIS panels, and inline `#F1F5F9`/`#F8FAFC` backgrounds remain white.
8. **Bilingual `EN/HI` partial & resets on nav (Medium — P2 OPEN):** Only ~55 elements have `data-en`/`data-hi`; `initNavigation()` overwrites titles/breadcrumbs with English `titlesMap`; `<html lang>` never updates.
9. **Modal, chart & timestamp gaps (Low–Medium — P2 OPEN):** `#role-picker-modal` lacks `Escape` close and focus trap/restore; chart bars lack keyboard/touch tooltip triggers; `#live-timestamp` runs once on load; R&R 2-col inline grid and `.gov-table` horizontal scroll wrapper on `<768px` remain open.
10. **Host observation:** Two pre-existing `node.exe` processes (`PID 2688`, `15060` started at `17:59`) were observed on the host; restart `node backend/server.js` and hard-refresh (`Ctrl+Shift+R`) if a stale server/tab is open.
