import { NextResponse } from "next/server";
import {
  fetchCelesTrakSatellites,
  normalizeCelesTrakQuery,
  UpstreamError,
  ValidationError
} from "../../../lib/celestrak";
import {
  buildSuggestions,
  calculateCandidateRisk,
  type OrbitState,
  propagateSatellite
} from "../../../lib/risk";
import type { CalculationResponse, CandidateRisk } from "../../../types";

export const maxDuration = 30;

function normalizeLimit(value: unknown): number {
  if (value === undefined || value === null || value === "") {
    return 80;
  }

  if (typeof value !== "number" && typeof value !== "string") {
    throw new ValidationError("Screening limit must be a finite number.");
  }

  if (typeof value === "string" && value.trim() === "") {
    throw new ValidationError("Screening limit must be a finite number.");
  }

  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    throw new ValidationError("Screening limit must be a finite number.");
  }

  return Math.max(5, Math.min(250, Math.floor(numeric)));
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON request body." }, { status: 400 });
  }

  try {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ValidationError("Request body must be a JSON object.");
    }

    const record = body as Record<string, unknown>;
    const targetQuery = normalizeCelesTrakQuery(record.target);
    const comparisonQuery = normalizeCelesTrakQuery(record.comparison);
    const limit = normalizeLimit(record.limit);

    const [{ sourceUrl: targetUrl, satellites: targets }, { satellites: comparisonSatellites }] = await Promise.all([
      fetchCelesTrakSatellites(targetQuery),
      fetchCelesTrakSatellites(comparisonQuery)
    ]);

    const epoch = new Date();
    const target = targets[0];

    let targetOrbit: OrbitState;
    try {
      targetOrbit = propagateSatellite(target, epoch);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : `Invalid TLE elements for ${target.name}.`;
      return NextResponse.json({ message }, { status: 400 });
    }

    const propagated = comparisonSatellites
      .filter((candidate) => candidate.catalogNumber !== target.catalogNumber)
      .slice(0, limit)
      .map((candidate) => calculateCandidateRisk(targetOrbit, candidate, epoch))
      .filter((item): item is CandidateRisk & { positions: number[][] } => item !== null)
      .sort((a, b) => a.d_min - b.d_min);

    if (propagated.length === 0) {
      return NextResponse.json(
        { message: "No comparison satellites could be screened after excluding the target object and invalid TLEs." },
        { status: 400 }
      );
    }

    const candidates = propagated.slice(0, 8);
    const nearest = candidates[0];
    const { positions: nearestPositions, ...nearestSummary } = nearest;

    const responseBody: CalculationResponse = {
      ...nearestSummary,
      satellite_a: target,
      satellite_b: nearest.satellite,
      screened_count: propagated.length,
      source_url: targetUrl,
      positions_a: targetOrbit.positions,
      positions_b: nearestPositions,
      tca_pos_a: targetOrbit.positions[nearest.tca],
      tca_pos_b: nearestPositions[nearest.tca],
      candidates: candidates.map(({ positions: _positions, ...candidate }) => candidate),
      suggestions: buildSuggestions(target, candidates)
    };

    return NextResponse.json(responseBody, { status: 200 });
  } catch (caught) {
    if (caught instanceof ValidationError) {
      return NextResponse.json({ message: caught.message }, { status: 400 });
    }
    if (caught instanceof UpstreamError) {
      return NextResponse.json({ message: caught.message }, { status: 502 });
    }
    const message = caught instanceof Error ? caught.message : "Calculation failed.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
