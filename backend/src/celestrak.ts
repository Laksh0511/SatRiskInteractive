import type { CelesTrakQuery, CelesTrakQueryType, SatelliteSummary } from "./types.js";

const CELESTRAK_GP_URL = "https://celestrak.org/NORAD/elements/gp.php";
const ALLOWED_QUERY_TYPES = new Set<CelesTrakQueryType>(["CATNR", "INTDES", "GROUP", "NAME", "SPECIAL"]);
const CACHE_TTL_MS = 5 * 60 * 1000;

type CacheEntry = {
  expiresAt: number;
  satellites: SatelliteSummary[];
};

const cache = new Map<string, CacheEntry>();

export function buildCelesTrakUrl(query: CelesTrakQuery, format = "TLE"): string {
  if (!ALLOWED_QUERY_TYPES.has(query.type)) {
    throw new Error("CelesTrak query type must be CATNR, INTDES, GROUP, NAME, or SPECIAL.");
  }

  const value = query.value.trim();
  if (!value) {
    throw new Error("CelesTrak query value is required.");
  }

  const params = new URLSearchParams({ [query.type]: value, FORMAT: format });
  return `${CELESTRAK_GP_URL}?${params.toString()}`;
}

export async function fetchCelesTrakSatellites(query: CelesTrakQuery): Promise<{
  sourceUrl: string;
  satellites: SatelliteSummary[];
}> {
  const sourceUrl = buildCelesTrakUrl(query, "TLE");
  const cached = cache.get(sourceUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return { sourceUrl, satellites: cached.satellites };
  }

  const response = await fetch(sourceUrl, {
    headers: {
      "Accept": "text/plain,*/*",
      "Cache-Control": "no-cache",
      "User-Agent": "SatRiskInteractive/0.1 celestrak-gp-client"
    }
  });

  if (!response.ok) {
    throw new Error(`CelesTrak returned HTTP ${response.status} for ${query.type}=${query.value}.`);
  }

  const body = await response.text();
  const satellites = parseTle(body);
  if (satellites.length === 0) {
    throw new Error("CelesTrak returned no GP records for that query.");
  }

  cache.set(sourceUrl, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    satellites
  });

  return { sourceUrl, satellites };
}

function parseTle(body: string): SatelliteSummary[] {
  const lines = body
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(Boolean);

  const satellites: SatelliteSummary[] = [];
  for (let index = 0; index < lines.length - 2; index += 3) {
    const name = lines[index].trim();
    const line1 = lines[index + 1].trim();
    const line2 = lines[index + 2].trim();

    if (!line1.startsWith("1 ") || !line2.startsWith("2 ")) {
      continue;
    }

    satellites.push({
      name,
      catalogNumber: line1.slice(2, 7).trim(),
      line1,
      line2
    });
  }

  return satellites;
}
