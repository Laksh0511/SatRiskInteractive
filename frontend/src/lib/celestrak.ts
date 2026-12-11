import type { CelesTrakQuery, CelesTrakQueryType, SatelliteSummary } from "../types";

const CELESTRAK_GP_URL = "https://celestrak.org/NORAD/elements/gp.php";
const ALLOWED_QUERY_TYPES = new Set<CelesTrakQueryType>(["CATNR", "INTDES", "GROUP", "NAME", "SPECIAL"]);
const ALLOWED_VALUE_PATTERN = /^[A-Za-z0-9._\-()+\/\s]+$/;
const CATNR_PATTERN = /^\d{1,9}$/;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 50;
const FETCH_TIMEOUT_MS = 8000;

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export class UpstreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UpstreamError";
  }
}

type CacheEntry = {
  expiresAt: number;
  satellites: SatelliteSummary[];
};

const cache = new Map<string, CacheEntry>();

export function normalizeCelesTrakQuery(input: unknown): CelesTrakQuery {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError("CelesTrak query must include type and value.");
  }

  const record = input as Record<string, unknown>;
  const rawType = typeof record.type === "string" ? record.type : String(record.type ?? "");
  const type = rawType.trim().toUpperCase() as CelesTrakQueryType;

  if (!ALLOWED_QUERY_TYPES.has(type)) {
    throw new ValidationError("CelesTrak query type must be CATNR, INTDES, GROUP, NAME, or SPECIAL.");
  }

  if (record.value === undefined || record.value === null) {
    throw new ValidationError("CelesTrak query value is required.");
  }

  if (typeof record.value !== "string" && typeof record.value !== "number") {
    throw new ValidationError("CelesTrak query value must be a string.");
  }

  const value = String(record.value).trim();
  if (!value) {
    throw new ValidationError("CelesTrak query value is required.");
  }

  if (value.length > 64) {
    throw new ValidationError("CelesTrak query value must be 64 characters or fewer.");
  }

  if (!ALLOWED_VALUE_PATTERN.test(value)) {
    throw new ValidationError("CelesTrak query value contains unsupported characters.");
  }

  if (type === "CATNR" && !CATNR_PATTERN.test(value)) {
    throw new ValidationError("CATNR query value must be a numeric NORAD catalog ID.");
  }

  return { type, value };
}

export function buildCelesTrakUrl(query: CelesTrakQuery, format = "TLE"): string {
  const normalized = normalizeCelesTrakQuery(query);
  const params = new URLSearchParams({ [normalized.type]: normalized.value, FORMAT: format });
  return `${CELESTRAK_GP_URL}?${params.toString()}`;
}

type FetchCelesTrakOptions = {
  allowEmpty?: boolean;
};

export async function fetchCelesTrakSatellites(
  query: CelesTrakQuery,
  options: FetchCelesTrakOptions = {}
): Promise<{
  sourceUrl: string;
  satellites: SatelliteSummary[];
}> {
  const normalized = normalizeCelesTrakQuery(query);
  const sourceUrl = buildCelesTrakUrl(normalized, "TLE");

  const cached = cache.get(sourceUrl);
  if (cached) {
    if (cached.expiresAt > Date.now()) {
      cache.delete(sourceUrl);
      cache.set(sourceUrl, cached);
      if (cached.satellites.length === 0 && !options.allowEmpty) {
        throw new ValidationError("CelesTrak returned no GP records for that query.");
      }
      return { sourceUrl, satellites: cached.satellites };
    }
    cache.delete(sourceUrl);
  }

  let response: Response;
  try {
    response = await fetch(sourceUrl, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      next: { revalidate: 300 },
      headers: {
        Accept: "text/plain,*/*",
        "User-Agent": "SatRiskInteractive/0.1 celestrak-gp-client"
      }
    });
  } catch {
    throw new UpstreamError("CelesTrak request timed out or could not be reached.");
  }

  let satellites: SatelliteSummary[] = [];
  if (response.status !== 404) {
    if (!response.ok) {
      throw new UpstreamError(`CelesTrak returned HTTP ${response.status} for ${normalized.type}=${normalized.value}.`);
    }

    let body: string;
    try {
      body = await response.text();
    } catch {
      throw new UpstreamError("CelesTrak request timed out or could not be reached.");
    }

    if (body.trimStart().startsWith("<")) {
      throw new UpstreamError("CelesTrak returned an unexpected HTML response.");
    }

    satellites = parseTle(body);
  }

  if (cache.has(sourceUrl)) {
    cache.delete(sourceUrl);
  }
  while (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
  cache.set(sourceUrl, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    satellites
  });

  if (satellites.length === 0 && !options.allowEmpty) {
    throw new ValidationError("CelesTrak returned no GP records for that query.");
  }

  return { sourceUrl, satellites };
}

const nameCollator = new Intl.Collator("en", { sensitivity: "base" });

export function normalizeSearchLimit(rawLimit: string | null | undefined): number {
  if (!rawLimit || !rawLimit.trim()) {
    return 200;
  }
  const numeric = Number(rawLimit);
  if (!Number.isFinite(numeric)) {
    return 200;
  }
  return Math.max(1, Math.min(200, Math.floor(numeric)));
}

export async function queryCelesTrakSearch(input: {
  type: unknown;
  value: unknown;
  limit?: string | null;
}): Promise<{ source_url: string; satellites: SatelliteSummary[] }> {
  const query = normalizeCelesTrakQuery({ type: input.type, value: input.value });
  const limit = normalizeSearchLimit(input.limit);
  const { sourceUrl, satellites } = await fetchCelesTrakSatellites(query, { allowEmpty: true });
  return {
    source_url: sourceUrl,
    satellites: rankSatellitesForQuery(satellites, query).slice(0, limit)
  };
}

export function rankSatellitesForQuery(
  satellites: SatelliteSummary[],
  query: CelesTrakQuery
): SatelliteSummary[] {
  if (query.type !== "NAME") {
    return satellites;
  }

  const term = query.value.trim().toUpperCase();
  if (!term) {
    return satellites;
  }

  return satellites
    .map((satellite) => {
      const upperName = satellite.name.toUpperCase();
      return { satellite, rank: matchRank(upperName, term) };
    })
    .sort((a, b) => a.rank - b.rank || nameCollator.compare(a.satellite.name, b.satellite.name))
    .map((entry) => entry.satellite);
}

function matchRank(name: string, term: string): number {
  if (name === term) return 0;
  if (name.startsWith(term)) return 1;
  if (
    name.includes(` ${term}`) ||
    name.includes(`-${term}`) ||
    name.includes(`(${term}`) ||
    name.includes(`/${term}`)
  ) {
    return 2;
  }
  return 3;
}

export function parseTle(body: string): SatelliteSummary[] {
  const lines = body
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(Boolean);

  const satellites: SatelliteSummary[] = [];
  let index = 0;

  while (index <= lines.length - 3) {
    const name = lines[index].trim();
    const line1 = lines[index + 1].trim();
    const line2 = lines[index + 2].trim();

    if (
      line1.startsWith("1 ") &&
      line2.startsWith("2 ") &&
      line1.length >= 60 &&
      line2.length >= 60
    ) {
      satellites.push({
        name,
        catalogNumber: line1.slice(2, 7).trim(),
        line1,
        line2
      });
      index += 3;
    } else {
      index += 1;
    }
  }

  return satellites;
}
