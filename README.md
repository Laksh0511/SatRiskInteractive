# SatRisk Interactive

An interactive orbital conjunction screening and 3D orbit visualization web application built with **Next.js 15 (App Router)**, **React 19**, **Three.js**, and **`satellite.js`**. SatRisk Interactive ingests live Two-Line Element (TLE) General Perturbations (GP) data from CelesTrak, propagates candidate orbits over a 24-hour window using SGP4, ranks close approaches by minimum separation (`d_min`), and visualizes the highest-risk pair and Time of Closest Approach (TCA) in an interactive 3D Earth scene.

---

## Live Production URL

- **Production:** [https://frontend-theta-inky-36.vercel.app](https://frontend-theta-inky-36.vercel.app) (`https://frontend-theta-inky-36.vercel.app`)

---

## Project Overview & Architecture

SatRisk Interactive runs as a unified, serverless-ready Next.js 15 App Router application under `frontend/`, with an optional legacy Express server preserved under `backend/` for local dual-process compatibility.

```text
+-----------------------------------------------------------------------+
| Next.js 15 App Router (frontend/)                                     |
|                                                                       |
|  UI (src/app/page.tsx)                                                |
|   ├── ParameterPanel.tsx   (CelesTrak target/population & limit UI)   |
|   ├── OrbitVisualizer.tsx  (Three.js WebGL + OrbitErrorBoundary)      |
|   └── RiskPanel.tsx        (d_min, v_rel, TCA, tier, top-8, guidance) |
|          │                                                            |
|          ▼  src/api.ts (NEXT_PUBLIC_API_BASE_URL ?? "/api")           |
|  Route Handlers (src/app/api/*)                                       |
|   ├── GET  /api/health                                                |
|   ├── GET  /api/satellites?type=...&value=...                         |
|   └── POST /api/calculate  (maxDuration = 30s)                        |
|          │                                                            |
|          ├── src/lib/celestrak.ts (8s timeout, 5m cache, TLE parser)  |
|          └── src/lib/risk.ts      (satellite.js SGP4, 24h @ 600s)     |
+-----------------------------------------------------------------------+
           │
           ▼  HTTPS GET (?FORMAT=TLE)
  CelesTrak GP API (celestrak.org/NORAD/elements/gp.php)
```

### Key Architectural Highlights

- **Consolidated Next.js Route Handlers (`frontend/src/app/api/*`)**:
  - `GET /api/health`, `GET /api/satellites`, and `POST /api/calculate` (`export const maxDuration = 30`) eliminate the need for a separate backend process in production.
  - `frontend/src/api.ts` defaults `API_BASE_URL` to `process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api"`, supporting zero-config same-origin calls on Vercel and local Next.js runs.
- **SGP4 24-Hour Orbital Propagation (`frontend/src/lib/risk.ts`)**:
  - Uses `satellite.js` (`twoline2satrec` + `propagate`) from a single shared epoch across `144` steps at `600s` (10-minute) intervals over `24` hours.
  - Computes minimum Euclidean separation (`d_min` in km), relative velocity at TCA (`v_rel` in km/s), `tca` / `tca_seconds`, conjunction score, risk tier (`CRITICAL` < 1 km, `HIGH` < 5 km, `MEDIUM` < 25 km, `LOW` >= 25 km), top-8 screened candidates, and operational guidance.
  - **Malformed/Decayed TLE Resilience**: Screening wraps per-candidate propagation so invalid or decayed TLEs inside large CelesTrak groups (such as `active`) are safely skipped rather than failing the request.
- **CelesTrak GP TLE Ingestion (`frontend/src/lib/celestrak.ts`)**:
  - Supports `CATNR`, `INTDES`, `GROUP`, `NAME`, and `SPECIAL` queries with strict input validation (`ValidationError` -> `400`).
  - Applies an `8000 ms` upstream timeout (`AbortSignal.timeout(8000)`), Next.js revalidation (`next: { revalidate: 300 }`), and a bounded 5-minute in-memory TTL cache (up to 50 entries) to handle large CelesTrak responses smoothly.
  - Resiliently parses 3-line TLE blocks and distinguishes upstream failures/timeouts (`UpstreamError` -> `502`) from invalid queries (`400`).
- **3D WebGL Orbit Visualizer & Accessibility (`frontend/src/components/OrbitVisualizer.tsx`)**:
  - Renders Earth, wireframe reference grid, ECI axes, target & nearest orbits, and the TCA marker using Three.js and `OrbitControls`.
  - Wrapped in a React `ErrorBoundary` (`OrbitErrorBoundary`) with `try/catch` `WebGLRenderer` initialization and `webglcontextlost` handling that gracefully displays a styled fallback panel (`VisualizerFallback`) while keeping risk metrics accessible.
  - Includes `aria-label` attributes, `aria-live="polite"` status regions, `role="alert"` error banners, high-contrast `:focus-visible` outlines, and responsive desktop/tablet/mobile layouts.
- **HTTP Security Headers (`frontend/next.config.ts`)**:
  - Configures `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` across `/(.*)`.
- **Optional Legacy Express Compatibility (`backend/`)**:
  - Preserves the standalone Express server (`PORT=8000`, routes `/health`, `/satellites`, `/calculate`) for local dual-server workflows or external API fallback via `NEXT_PUBLIC_API_BASE_URL`.

---

## Local Setup & Development

### Prerequisites

- **Node.js** `>= 20`
- **npm** (bundled with Node.js)

### 1. Install Dependencies

Install the consolidated Next.js application dependencies:

```bash
npm install --prefix frontend
```

*(Optional)* Install dependencies for the legacy Express backend and root `concurrently` runner if you plan to run dual-server mode:

```bash
npm install
npm install --prefix backend
```

### 2. Run Full-Stack Next.js Mode (Recommended)

Starts the Next.js UI and consolidated `/api/*` Route Handlers on `http://localhost:3000`:

```bash
npm run dev --prefix frontend
```

### 3. Run Legacy Dual Express + Next.js Mode (Optional)

To point the frontend at the standalone Express server (`http://localhost:8000`) instead of `/api/*`:

```bash
# PowerShell
$env:NEXT_PUBLIC_API_BASE_URL="http://localhost:8000"
npm run dev
```

```bash
# macOS / Linux
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000 npm run dev
```

### 4. Production Build & Local Start

Build and serve the production Next.js bundle locally on `http://localhost:3000`:

```bash
npm run build --prefix frontend
npm run start --prefix frontend
```

*(Optional)* Build both `backend/` and `frontend/` from the repository root:

```bash
npm run build
```

---

## API Reference

All endpoints are served under `/api` by Next.js App Router Route Handlers (`frontend/src/app/api/`).

### `GET /api/health`

Health-check endpoint for readiness probes and UI status polling.

- **`200 OK`**:
  ```json
  { "status": "ok" }
  ```

### `GET /api/satellites?type=<TYPE>&value=<VALUE>`

Queries CelesTrak GP TLE records and returns up to 200 parsed satellite entries.

- **Query Parameters**:
  - `type`: `CATNR` | `INTDES` | `GROUP` | `NAME` | `SPECIAL` (case-insensitive; normalized to uppercase)
  - `value`: Query value (1–64 safe characters; `CATNR` must be 1–9 digits)
- **Status Codes**:
  - `200 OK`: `{ "source_url": "...", "satellites": [{ "name", "catalogNumber", "line1", "line2" }, ...] }`
  - `400 Bad Request`: Invalid/missing query parameters or no GP records returned by CelesTrak
  - `502 Bad Gateway`: CelesTrak upstream timeout (>8s) or non-OK HTTP response

### `POST /api/calculate`

Propagates the target object and up to `limit` comparison objects over 24 hours (`600s` steps) and returns conjunction metrics, 3D orbital trajectories, top-8 candidates, and mitigation suggestions.

- **Serverless Timeout**: `export const maxDuration = 30;`
- **Request Body (`application/json`)**:
  ```json
  {
    "target": { "type": "CATNR", "value": "25544" },
    "comparison": { "type": "GROUP", "value": "stations" },
    "limit": 80
  }
  ```
  - `limit` *(optional)*: Integer clamped to `5..250` (defaults to `80`).
- **Status Codes**:
  - `200 OK`: Returns `CalculationResponse`:
    - Nearest conjunction summary: `satellite`, `d_min`, `v_rel`, `tca`, `tca_seconds`, `risk_tier`, `score`
    - Pair & metadata: `satellite_a`, `satellite_b`, `screened_count`, `source_url`
    - 3D coordinates & TCA vectors (km, ECI): `positions_a`, `positions_b`, `tca_pos_a`, `tca_pos_b`
    - Top-8 screened approaches & guidance: `candidates`, `suggestions`
  - `400 Bad Request`: Malformed JSON, invalid query/limit, invalid target TLE, or zero valid comparison satellites after filtering
  - `502 Bad Gateway`: CelesTrak upstream timeout or HTTP error

---

## Vercel Deployment

The `frontend/` directory is self-contained and configured for direct Vercel deployment without needing the `backend/` server.

### Vercel Project Configuration

| Setting | Value |
|---|---|
| **Vercel Project** | `frontend` |
| **Framework Preset** | `Next.js` |
| **Root Directory** | `frontend` |
| **Install Command** | `npm install` (default inside `frontend`) |
| **Build Command** | `npm run build` (`next build`) |
| **Runtime** | Node.js Serverless (`POST /api/calculate` configured with `maxDuration = 30`) |
| **Environment Variables** | None required (`NEXT_PUBLIC_API_BASE_URL` defaults to `/api`) |

### Deploy via Vercel CLI

```bash
npx vercel login
npx vercel --cwd frontend --prod
```

---

## Rollback Steps

If a production deployment introduces an issue, you can roll back immediately using either Vercel or the legacy Express fallback:

### Option A: Instant Vercel Production Rollback (Recommended)

1. **Via Vercel Dashboard**:
   - Open the `frontend` project in the Vercel Dashboard -> **Deployments**.
   - Locate the previous verified production deployment, click **`...`** -> **Promote to Production**.
2. **Via Vercel CLI**:
   ```bash
   # List recent deployments to find the previous healthy URL
   npx vercel ls --cwd frontend

   # Instantly promote a previous deployment back to production
   npx vercel rollback <deployment-url> --cwd frontend
   ```

### Option B: Fallback to Standalone `backend/` Express API

If Next.js serverless routes encounter an environment-specific issue while `backend/` is deployed separately (for example on a Node.js host on port `8000`):

1. Start the standalone API:
   ```bash
   npm run build --prefix backend
   npm run start --prefix backend
   ```
2. Set `NEXT_PUBLIC_API_BASE_URL` in Vercel Project Settings (or `.env.local` locally) to the Express API URL (e.g., `https://api.example.com` or `http://localhost:8000`) and redeploy/restart `frontend`.
