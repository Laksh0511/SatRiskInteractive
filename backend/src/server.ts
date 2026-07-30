import cors from "cors";
import express from "express";
import { fetchCelesTrakSatellites } from "./celestrak.js";
import { buildSuggestions, calculateCandidateRisk, propagateSatellite } from "./risk.js";
import type { CalculationRequest, CelesTrakQuery, CelesTrakQueryType } from "./types.js";

const app = express();
const port = Number(process.env.PORT ?? 8000);
const allowedQueryTypes = new Set<CelesTrakQueryType>(["CATNR", "INTDES", "GROUP", "NAME", "SPECIAL"]);

app.use(cors({
  origin: [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3001"
  ]
}));
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.get("/satellites", async (request, response, next) => {
  try {
    const query = normalizeQuery({
      type: request.query.type,
      value: request.query.value
    });
    const { sourceUrl, satellites } = await fetchCelesTrakSatellites(query);
    response.json({ source_url: sourceUrl, satellites: satellites.slice(0, 200) });
  } catch (error) {
    next(error);
  }
});

app.post("/calculate", async (request, response, next) => {
  try {
    const payload = normalizeCalculationRequest(request.body);
    const [{ sourceUrl: targetUrl, satellites: targets }, { satellites: comparisonSatellites }] = await Promise.all([
      fetchCelesTrakSatellites(payload.target),
      fetchCelesTrakSatellites(payload.comparison)
    ]);

    const target = targets[0];
    const targetOrbit = propagateSatellite(target);
    const candidates = comparisonSatellites
      .filter((candidate) => candidate.catalogNumber !== target.catalogNumber)
      .slice(0, payload.limit)
      .map((candidate) => calculateCandidateRisk(targetOrbit, candidate))
      .sort((a, b) => a.d_min - b.d_min)
      .slice(0, 8);

    const nearest = candidates[0];
    if (!nearest) {
      throw new Error("No comparison satellites were available after excluding the target object.");
    }

    const { positions: nearestPositions, ...nearestSummary } = nearest;

    response.json({
      ...nearestSummary,
      satellite_a: target,
      satellite_b: nearest.satellite,
      screened_count: Math.min(comparisonSatellites.length - 1, payload.limit),
      source_url: targetUrl,
      positions_a: targetOrbit.positions,
      positions_b: nearestPositions,
      tca_pos_a: targetOrbit.positions[nearest.tca],
      tca_pos_b: nearestPositions[nearest.tca],
      candidates: candidates.map(({ positions: _positions, ...candidate }) => candidate),
      suggestions: buildSuggestions(target, candidates)
    });
  } catch (error) {
    next(error);
  }
});

app.use((error: Error, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  response.status(400).json({ message: error.message });
});

app.listen(port, () => {
  console.log(`SatRisk Express API listening on http://localhost:${port}`);
});

function normalizeCalculationRequest(body: unknown): CalculationRequest & { limit: number } {
  if (!body || typeof body !== "object") {
    throw new Error("Request body is required.");
  }

  const record = body as Record<string, unknown>;
  return {
    target: normalizeQuery(record.target),
    comparison: normalizeQuery(record.comparison),
    limit: normalizeLimit(record.limit)
  };
}

function normalizeQuery(input: unknown): CelesTrakQuery {
  if (!input || typeof input !== "object") {
    throw new Error("CelesTrak query must include type and value.");
  }

  const record = input as Record<string, unknown>;
  const type = String(record.type ?? "").toUpperCase() as CelesTrakQueryType;
  const value = String(record.value ?? "").trim();

  if (!allowedQueryTypes.has(type)) {
    throw new Error("CelesTrak query type must be uppercase CATNR, INTDES, GROUP, NAME, or SPECIAL.");
  }

  if (!value) {
    throw new Error("CelesTrak query value is required.");
  }

  return { type, value };
}

function normalizeLimit(value: unknown): number {
  const numeric = Number(value ?? 80);
  if (!Number.isFinite(numeric)) {
    return 80;
  }
  return Math.max(5, Math.min(250, Math.floor(numeric)));
}
