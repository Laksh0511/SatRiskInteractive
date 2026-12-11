# Implementation Plan: Satellite Autocomplete Search

Branch: `feature/satellite-autocomplete`

## Overview

Add debounced, keyboard-accessible satellite autocomplete to both `ParameterPanel` inputs (`Target Satellite` and `Screen Against`) in SatRisk Interactive. Live `NAME`, `CATNR`, and `INTDES` searches query the existing `/api/satellites` route handler with request cancellation and ranked results, while `GROUP` and `SPECIAL` queries provide instant client-side suggestions from curated CelesTrak catalog groups.

## Architecture Decisions

1. **Reuse and harden `/api/satellites` rather than creating a new endpoint**:
   - Update `fetchCelesTrakSatellites` in `frontend/src/lib/celestrak.ts` to accept `{ allowEmpty?: boolean }` so `/api/satellites` returns `200 { source_url, satellites: [] }` for unmatched search terms (and caches empty responses for the TTL window), while `/api/calculate` continues treating empty targets as `ValidationError` (`400`).
   - Support an optional `limit` query parameter (`1..200`, default `20`, max `200`) on `GET /api/satellites`, and rank exact / prefix name matches ahead of substring matches so the most relevant satellites appear at the top of the dropdown.
2. **Client-side debouncing, `AbortController`, and minimum query length**:
   - Debounce live network requests by `300ms` and cancel in-flight `axios` requests via `AbortController` whenever the user types or switches query types.
   - Require `>= 2` characters for `NAME` and `INTDES` live lookups to avoid multi-megabyte single-character CelesTrak responses (e.g., `NAME=A`).
   - For `GROUP` and `SPECIAL`, filter a curated local list of official CelesTrak group/special identifiers with zero network latency.
3. **Unambiguous selection behavior**:
   - Selecting a specific satellite (`name` + `catalogNumber`) from a `NAME` or `INTDES` dropdown sets the query to `{ type: "CATNR", value: satellite.catalogNumber }` and displays the selected satellite name so clicking **Screen** targets that exact NORAD object instead of an ambiguous substring.
   - Users can still type an arbitrary `NAME` (e.g. `STARLINK`) and click **Screen** directly without selecting a single dropdown item.
4. **WAI-ARIA APG Combobox & Brutalist Design System**:
   - Build a dedicated `SatelliteAutocomplete` component following the WAI-ARIA combobox pattern (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-autocomplete="list"`, `aria-activedescendant`, `role="listbox"`, `role="option"`, `ArrowUp`/`ArrowDown`/`Enter`/`Escape`, and an `aria-live="polite"` status region).
   - Match the existing sharp-bordered high-contrast UI (`2px solid var(--border)`, `--surface: #ffffff`, `--blue`/`--orange` accents, `3px solid var(--blue)` `:focus-visible`).

## Task List

### Phase 1: API & Client Search Foundation
- [ ] Task 1: Enhance `celestrak.ts` and `GET /api/satellites` for autocomplete (`allowEmpty`, `limit`, match ranking) + add `searchSatellites` to `frontend/src/api.ts` and `SatelliteSearchResponse` to `frontend/src/types.ts`.

### Checkpoint: Phase 1
- [ ] TypeScript check (`npx tsc --noEmit`) and production build (`npm run build --prefix frontend`) pass cleanly.

### Phase 2: Accessible Combobox UI & Integration
- [ ] Task 2: Add curated `GROUP`/`SPECIAL` options (`frontend/src/lib/celestrakPresets.ts`), build `SatelliteAutocomplete.tsx` with debounced fetch, `AbortController`, keyboard navigation, loading/empty/error states, integrate into `ParameterPanel.tsx`, and style in `styles.css`.

### Checkpoint: Phase 2
- [ ] TypeScript check and production build pass cleanly; no regressions in preset/query-type switching or `Screen` submission.

### Phase 3: Verification, Subagent Audits & Polish
- [ ] Task 3: Run unit tests for ranking/search helpers, delegate code review (`code-reviewer`) and accessibility review (`accessibility-auditor`), address findings, and verify end-to-end UI flow in a real browser (`browser` subagent).

### Checkpoint: Complete
- [ ] All acceptance criteria met, commits clean on `feature/satellite-autocomplete`.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Single-char `NAME` queries pull huge CelesTrak payloads and time out | High | Enforce `>= 2` chars before calling `/api/satellites` for `NAME`/`INTDES` |
| Rapid typing causes out-of-order responses or rate-limiting | Medium | `300ms` debounce + `AbortController` + 5-min server cache (including empty results) |
| Dropdown overflows narrow sidebar (`minmax(280px, 340px)`) or clips on mobile | Medium | Position listbox cleanly inside `.query-grid` with `width: 100%`, `max-height`, and `overflow-y: auto` |
| Preset `<select>` in `ParameterPanel` desyncs when `CATNR` is chosen via autocomplete | Low | Add a fallback/placeholder option or clean sync when `query` does not match a built-in preset |
