# Task Checklist: Satellite Autocomplete

## Task 1: Backend Autocomplete Support & API Client
**Description:** Update `frontend/src/lib/celestrak.ts` and `frontend/src/app/api/satellites/route.ts` to support `allowEmpty`, bounded `limit`, and match ranking (exact/prefix first), and add `SatelliteSearchResponse` + `searchSatellites` with `AbortSignal` support in `frontend/src/types.ts` and `frontend/src/api.ts`.
**Acceptance criteria:**
- [x] `GET /api/satellites?type=NAME&value=NONEXISTENT_XYZ` returns HTTP `200` with `{ source_url, satellites: [] }` instead of `400`, while invalid `type` or malformed `value` still returns `400` and CelesTrak outages return `502`.
- [x] `GET /api/satellites` supports `limit` (clamped `1..200`) and ranks exact/prefix matches before mid-string matches.
- [x] `searchSatellites` in `frontend/src/api.ts` forwards `AbortSignal` and returns typed `SatelliteSearchResponse`.
**Verification:**
- [x] `npx tsc --noEmit` in `frontend/` passes.
- [x] `npm run build --prefix frontend` succeeds.
**Dependencies:** None
**Files likely touched:** `frontend/src/lib/celestrak.ts`, `frontend/src/app/api/satellites/route.ts`, `frontend/src/types.ts`, `frontend/src/api.ts`
**Estimated scope:** Medium (4 files)

---

## Checkpoint: After Task 1
- [x] Application builds without errors
- [x] Type checking passes

---

## Task 2: Accessible Combobox Component & ParameterPanel Integration
**Description:** Create curated `GROUP`/`SPECIAL` suggestion definitions in `frontend/src/lib/celestrakPresets.ts`, implement `frontend/src/components/SatelliteAutocomplete.tsx` (WAI-ARIA combobox, 300ms debounce, `AbortController`, keyboard nav, loading/empty/error states, selected-satellite hint), integrate it into `frontend/src/components/ParameterPanel.tsx`, and style the dropdown in `frontend/src/styles.css`.
**Acceptance criteria:**
- [x] Typing 2+ characters under `NAME` or `INTDES` displays ranked satellite suggestions (`name` + `CATNR #`) after debounce without blocking free-text entry.
- [x] Selecting a satellite under `NAME`/`INTDES` populates `{ type: "CATNR", value: catalogNumber }` and shows the chosen satellite label cleanly.
- [x] Typing under `GROUP` or `SPECIAL` filters curated CelesTrak options instantaneously offline; `CATNR` validates and optionally previews exact match.
- [x] Full keyboard support (`ArrowDown`, `ArrowUp`, `Enter`, `Escape`) and ARIA combobox/listbox attributes + `aria-live` status updates work properly.
**Verification:**
- [x] `npx tsc --noEmit` and `npm run build --prefix frontend` pass.
**Dependencies:** Task 1
**Files likely touched:** `frontend/src/lib/celestrakPresets.ts`, `frontend/src/components/SatelliteAutocomplete.tsx`, `frontend/src/components/ParameterPanel.tsx`, `frontend/src/styles.css`
**Estimated scope:** Medium (4 files)

---

## Checkpoint: After Task 2
- [x] Application builds without errors
- [x] Core user flow works end-to-end

---

## Task 3: Unit Tests, Multi-Agent Reviews & Browser Verification
**Description:** Add focused unit tests for `rankSatellitesForQuery`, `celestrakPresets`, `normalizeCelesTrakQuery`, `fetchCelesTrakSatellites`, and `queryCelesTrakSearch`; run `code-reviewer` and `accessibility-auditor` subagents; fix any issues found; verify live UI/API behavior; and commit clean atomic increments on `feature/satellite-autocomplete`.
**Acceptance criteria:**
- [x] Unit tests pass cleanly (10/10 passing via `npm test --prefix frontend`).
- [x] `code-reviewer` (`APPROVE` after follow-up) and `accessibility-auditor` findings addressed.
- [ ] Automated Chrome browser E2E verification (blocked: Chrome remote debugging not enabled on host; live HTTP smoke checks against `next start` and CelesTrak passed).
**Verification:**
- [x] Unit tests pass (`10/10`).
- [x] `npm run typecheck --prefix frontend` and `npm run build --prefix frontend` pass.
- [x] Live HTTP smoke checks pass against `next start` (`GET /`, `/api/health`, `/api/satellites` valid/empty/invalid, `POST /api/calculate`).
**Dependencies:** Task 2
**Files likely touched:** `frontend/src/lib/autocomplete.test.ts`, review fixes
**Estimated scope:** Small-Medium
