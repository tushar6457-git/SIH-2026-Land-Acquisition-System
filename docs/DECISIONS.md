# NLAMS — Architecture & Scope Decisions (`docs/DECISIONS.md`)

**Project:** National Land Acquisition & Management System (NLAMS) — Student Prototype (`SIH26016`, Team SingularityX)
**Last updated:** 15 December 2026
**Disclaimer:** Student prototype, not a Government of India website or system. All sample data is fictitious.

---

## Decision Log — 15 December 2026 (D1–D9 Approved With Amendments)

All nine decisions below were approved on **15 December 2026** (base Option A plus the user's explicit amendments recorded verbatim in intent below). They govern Phase 2 onward unless explicitly amended later.

---

### D1 — Git Synchronization & Local Working Tree
- **Status:** Approved & executed (branch created; no commit/push performed)
- **Decision:**
  - Create `phase-2-foundation` directly from `origin/main` (`071094eb479a16fb0489d11418af7cc276d84a15`) using `--no-track` so it does not accidentally push to `origin/main`.
  - Keep the uncommitted `pg` (`^8.23.1`) edits in `backend/package.json` and `backend/package-lock.json` — do **not** discard them.
  - Preserve `docs/NLAMS_Handoff.md` and designate it to be **tracked as project documentation** (left unstaged until separate commit approval).
  - Keep root `AGENTS.md` locally excluded via `.git/info/exclude` (verified already present on line 8).
  - Before switching branches, back up the tracked diff and untracked `docs/NLAMS_Handoff.md` (done outside the repository in the assistant's scratch backup directory).
  - Do **not** stash, reset, overwrite, commit, or push without separate explicit approval.
  - Leave local `main` untouched at `239c8d0d1c3709ba51c476513a643e84953e0e97` for now.
- **Why:** All other remote branches (`origin/phase-1`, `origin/backend-development`, `origin/dev-RishurajPandey`, `origin/dev-prashantpandey99`) are ancestors of `origin/main` with zero unmerged commits. Starting from `origin/main` avoids duplicating or reverting Phase 1 work while preserving local changes safely.

---

### D2 — Spatial Storage Strategy (Windows Smart App Control)
- **Status:** Approved (implementation pending)
- **Decision:**
  - Use **PostgreSQL 19 + validated GeoJSON in `JSONB`** as a **temporary Windows development solution**.
  - Explicitly document in SQL comments, API responses, UI labels, and docs that **GeoJSON/JSONB is not PostGIS** and does not provide PostGIS spatial indexing or server-side spatial predicates.
  - Keep the versioned SQL migration path compatible with adding PostGIS `geometry` columns and spatial indexes later.
  - **Mandatory gate:** Actual PostGIS installation and spatial-query verification on **Linux Mint 22.3 dual-boot** remain **mandatory** before claiming Definition-of-Done target **`T2`** complete.
- **Constraints honored:** Never force-run the unsigned OSGeo PostGIS Windows installer, never suggest disabling Smart App Control / Defender, and avoid Docker Desktop on 8 GB RAM (Ryzen 3 3250U).

---

### D3 — GIS Map Viewer
- **Status:** Approved (implementation pending; vendoring awaits separate approval)
- **Decision:**
  - Use **locally vendored Leaflet** (pure JS, 0 dependencies) instead of an external CDN or heavy GIS server.
  - Provide an **offline fallback** canvas/grid layer that does not rely on external map tiles (optional online tiles only when available).
  - Preserve a proper geographical coordinate system (**`EPSG:4326` / WGS84**) and real parcel polygon geometry.
- **Note:** Leaflet is **not** added or installed yet. Obtain dependency check approval (name, purpose, size, maintenance status, pure JS) before vendoring.

---

### D4 — Prototype Scope & Statutory Verification Gate
- **Status:** Approved (implementation pending)
- **Decision:**
  - Start with **one fictitious project and six fictitious parcels** (`409A`, `409B`, `410`, `411`, `412`, `413`).
  - Complete **one end-to-end RFCTLARR 2013 workflow** (proposal → stages → parcel & land-record inspection → compensation & R&R → closure) before expanding scope.
  - **Mandatory statutory gate:** Verify statutory provisions (section numbers, timelines, compensation/solatium formula, R&R allowances) against the **official India Code Act text (Act No. 30 of 2013)** and applicable rules **before** implementing any legal calculations or deadline logic.
- **Honest positioning:** Existing portals (Bhoomi Rashi, DILRMP 3.0 / Bhu-Naksha / ULPIN, PM GatiShakti, PARIVESH) overlap heavily with parts of the mock UI. Do not claim uniqueness without comparison evidence against state/sector LA portals.

---

### D5 — Authentication, Sessions & RBAC
- **Status:** Approved (deferred until after DB foundation & core domain APIs)
- **Decision:**
  - Build the **database foundation and core domain APIs first**.
  - Subsequently implement real authentication using Node built-in **`node:crypto` `scrypt`** password hashing (zero native addons), **HTTP-only DB-backed sessions**, and **server-side RBAC**.
  - Include appropriate **CSRF protection** and **secure cookie settings** (`HttpOnly`, `SameSite=Lax` or stricter, `Secure` when served over HTTPS / production config).
  - Until implemented, keep the UI role picker clearly labelled as a **Demo Role Picker (no login / no permissions)**.

---

### D6 — Frontend Hardening Before API Wiring
- **Status:** Approved (implementation pending)
- **Decision:**
  - Prioritize **XSS prevention** (`toast.innerHTML`, `tooltip.innerHTML`), **data consistency** (30 Ha chart-vs-KPI mismatch, Parcel `411` status mismatch, Parcel `412` details, fictitious `"TISS"` report label), and **incorrect parcel mapping** (`413` polygon mapped to `409B`, missing `412`/`413` Land Records rows, ignored `badgeClass` in GIS popup) **before** connecting live API data.
  - Divide fixes into **small, reviewable changes**.
  - Do **not** encode unverified statutory interpretations (remove/clarify ambiguous phrases like `"Solatium Disbursed"`, `"Court Stay (Sec 15)"`, and `"100% of Market Value (Sec 30)"` until verified against official India Code text).

---

### D7 — Fonts & Offline Resilience
- **Status:** Deferred by approval
- **Decision:**
  - Defer self-hosting WOFF2 fonts and removing Google Fonts origins from CSP (`backend/src/middleware/security.js`) until **before the final offline demonstration**.
  - System fallback font stacks remain in place in the meantime.

---

### D8 — Analytics & Reporting
- **Status:** Approved (implementation pending)
- **Decision:**
  - Implement **explainable rule-based statutory deadline indicators** (after D4 statutory verification), **CSV export with formula-injection protection**, and **print-to-PDF reports** (`@media print`).
  - **Never** describe rule-based indicators as machine learning or predictive AI.
  - Keep PDF requirement **`R21` (predictive analytics)** explicitly marked **unfulfilled / Missing** unless a genuine, defensible predictive analytics capability is developed.

---

### D9 — Bilingual (EN/HI) & Mobile Field-Verification Scope
- **Status:** Approved (implementation pending)
- **Decision:**
  - Complete **English and Hindi** coverage for the **demonstrated end-to-end workflow** (including dynamic titles, breadcrumbs, `<html lang>`, wizard steps, GIS popup, records, R&R, reports, errors, and modal).
  - Implement **responsive layouts** (scrollable tables, collapsed grids, non-overlapping GIS overlays, high-contrast fixes) **and** a **basic field-level parcel verification workflow**.
  - Do **not** claim complete mobile field-verification compliance through responsive CSS styling alone.

---

## Explicitly Out of Scope (Not Building)
- Real live integrations with Aadhaar, PFMS, e-Gazette, Bhu-Naksha/Bhulekh, PARIVESH, or DigiLocker (mock adapter shapes only if needed).
- Docker Desktop, GeoServer, QGIS Server, GraphQL, microservices, Redis/Kafka/RabbitMQ, Kubernetes, or heavy ORMs.
- Frontend framework/bundler migration (keep vanilla HTML5/CSS3/ES6+ JS and existing Artisan parchment design).
- Native Node addons (`.node` / `node-gyp` such as `bcrypt`, `sharp`, `sqlite3`, `canvas`, `pg-native`) or unsigned Windows installers.
- Synthetic-data ML/AI "predictions", blockchain registry, native mobile apps, live SMS/payment gateways, or 36-State/UT data ingestion.
