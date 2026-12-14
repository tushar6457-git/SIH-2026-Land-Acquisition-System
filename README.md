# NLAMS — Student Prototype (SIH26016)

> **Disclaimer:** Student prototype, not a Government of India website. All data is fictitious.

## Purpose

A student prototype built by **Team SingularityX** for Smart India Hackathon problem statement **SIH26016**, exploring a digital workflow for land acquisition management under the **RFCTLARR Act, 2013**. Currently it provides a static multi-view UI backed by mock data and a foundational Node.js/Express server.

## Working vs Planned

| Feature | Status | Details |
| --- | --- | --- |
| Express server & static hosting | Working | `backend/server.js` serves `/frontend` with `helmet` headers, conservative same-origin CORS, path-traversal guards, JSON parsing, and centralized error handling. |
| API root & health endpoints | Working | `GET /api/v1` and `GET /api/v1/health` return JSON status responses. |
| UI shell (6 views) | Working (mock data) | Dashboard, Proposals wizard UI, SVG GIS Map, Land Records table, R&R Tracking cards, Reports list, font-size/contrast controls, and partial English/Hindi toggles. |
| Demo role picker | Working (UI only) | Header dropdown and modal switch between `Demo Central User`, `Demo State User`, and `Demo District User` labels. No login or permissions exist. |
| PostgreSQL + PostGIS database | Planned | `database/` contains only `.gitkeep`. |
| Authentication & RBAC | Planned | Not implemented. |
| Persistent proposals, drafts & uploads | Planned | Proposal wizard currently resets locally with browser alerts/toasts only. |
| Live GIS API & spatial queries | Planned | Map is currently an inline SVG with hardcoded mock parcels. |
| Land records search/filter/export | Planned | Controls are present in markup but not wired to data or file generation. |
| R&R ledger, notifications & PDF reports | Planned | Static mock cards and placeholder buttons only. |

See [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) for the definition of done and working rules.

## Tech Stack

- **Frontend (current):** Vanilla HTML5, CSS3, and ES6+ JavaScript (no framework, no build step).
- **Backend (current):** Node.js with Express 5, `dotenv`, `helmet`, and `cors`.
- **Database (planned):** PostgreSQL with PostGIS (not installed or connected).

## Repository Structure

- `frontend/` — Static HTML/CSS/JS prototype UI (`index.html`, `css/styles.css`, `js/app.js`).
- `backend/` — Express server, security/static/error middleware, `/api/v1` routes, `.env.example`, and `package.json`.
- `database/` — Placeholder (`.gitkeep`) for planned SQL/PostGIS schemas.
- `docs/` — [PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) and problem statement PDF (`Land-Acquisiton-System.pdf`).
- `design/` — Placeholder (`.gitkeep`).

## Run Locally

Requires Node.js and npm.

1. Install backend dependencies:
   ```bash
   cd backend
   npm install
   ```
2. *(Optional)* Copy the environment template if you want to customize settings such as `PORT` or `CORS_ALLOWED_ORIGINS`:
   ```bash
   cp .env.example .env
   ```
3. Start the server (serves both the API and the frontend on port `3000` by default):
   ```bash
   npm start
   ```
   *(For auto-reload during development, run `npm run dev` inside `backend/`.)*

4. Open `http://localhost:3000/`.

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1` | Returns application name, API version, status, and timestamp. |
| `GET` | `/api/v1/health` | Returns health status, environment, uptime (seconds), and timestamp. |
| `GET` | `/` | Serves the static prototype frontend (`frontend/index.html`). |

## Team

Built by **Team SingularityX** for Smart India Hackathon (**SIH26016**).

## Disclaimer

Student prototype, not a Government of India website. All data is fictitious. Not affiliated with any government ministry, department, or agency.
