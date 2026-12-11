import { propagate, twoline2satrec } from "satellite.js";
import type { CandidateRisk, RiskTier, SatelliteSummary } from "../types";

const STEP_SECONDS = 600;
const PROPAGATION_HOURS = 24;
const STEPS = (PROPAGATION_HOURS * 60 * 60) / STEP_SECONDS;

export type OrbitState = {
  positions: number[][];
  velocities: number[][];
};

export function propagateSatellite(satellite: SatelliteSummary, epoch = new Date()): OrbitState {
  const satrec = twoline2satrec(satellite.line1, satellite.line2);
  if (satrec.error !== 0) {
    throw new Error(`Invalid TLE elements for ${satellite.name}.`);
  }

  const positions: number[][] = [];
  const velocities: number[][] = [];

  for (let step = 0; step < STEPS; step += 1) {
    const timestamp = new Date(epoch.getTime() + step * STEP_SECONDS * 1000);
    const result = propagate(satrec, timestamp);

    if (
      !result ||
      !result.position ||
      !result.velocity ||
      typeof result.position === "boolean" ||
      typeof result.velocity === "boolean"
    ) {
      throw new Error(`Propagation failed for ${satellite.name}.`);
    }

    const { position, velocity } = result;
    if (
      !Number.isFinite(position.x) ||
      !Number.isFinite(position.y) ||
      !Number.isFinite(position.z) ||
      !Number.isFinite(velocity.x) ||
      !Number.isFinite(velocity.y) ||
      !Number.isFinite(velocity.z)
    ) {
      throw new Error(`Propagation failed for ${satellite.name}.`);
    }

    positions.push([position.x, position.y, position.z]);
    velocities.push([velocity.x, velocity.y, velocity.z]);
  }

  return { positions, velocities };
}

export function calculateCandidateRisk(
  targetOrbit: OrbitState,
  satellite: SatelliteSummary,
  epoch = new Date()
): (CandidateRisk & { positions: number[][] }) | null {
  let candidateOrbit: OrbitState;
  try {
    candidateOrbit = propagateSatellite(satellite, epoch);
  } catch {
    return null;
  }

  let tca = 0;
  let minimumDistance = Number.POSITIVE_INFINITY;

  for (let index = 0; index < targetOrbit.positions.length; index += 1) {
    const distance = magnitude(subtract(targetOrbit.positions[index], candidateOrbit.positions[index]));
    if (distance < minimumDistance) {
      minimumDistance = distance;
      tca = index;
    }
  }

  if (!Number.isFinite(minimumDistance)) {
    return null;
  }

  const relativeVelocity = magnitude(subtract(targetOrbit.velocities[tca], candidateOrbit.velocities[tca]));
  if (!Number.isFinite(relativeVelocity)) {
    return null;
  }

  const score = (relativeVelocity * 1000) / Math.max(minimumDistance, 0.001);

  return {
    satellite,
    d_min: round(minimumDistance),
    v_rel: round(relativeVelocity),
    tca,
    tca_seconds: tca * STEP_SECONDS,
    risk_tier: riskTier(minimumDistance),
    score: round(score),
    positions: candidateOrbit.positions
  };
}

export function buildSuggestions(target: SatelliteSummary, risks: CandidateRisk[]): string[] {
  const nearest = risks[0];
  const elevated = risks.filter((risk) => risk.risk_tier !== "LOW").slice(0, 4);

  if (!nearest) {
    return ["No comparison satellites were available for screening."];
  }

  const suggestions = [
    `Avoid orbit updates that reduce separation from ${nearest.satellite.name} (${nearest.satellite.catalogNumber}); it is the closest screened object at ${nearest.d_min.toLocaleString()} km.`,
    `Use a different altitude shell or phase slot if the mission concept repeatedly approaches the same CelesTrak population near T+${formatTca(nearest.tca_seconds)}.`
  ];

  if (elevated.length > 0) {
    suggestions.push(
      `Prioritize avoiding these screened objects: ${elevated.map((risk) => risk.satellite.name).join(", ")}.`
    );
  } else {
    suggestions.push(
      `${target.name} has no sub-25 km approaches in this 24 hour coarse screen, but refine with covariance and mission constraints before operations.`
    );
  }

  return suggestions;
}

function riskTier(distanceKm: number): RiskTier {
  if (distanceKm < 1) return "CRITICAL";
  if (distanceKm < 5) return "HIGH";
  if (distanceKm < 25) return "MEDIUM";
  return "LOW";
}

function subtract(a: number[], b: number[]): number[] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function magnitude(vector: number[]): number {
  return Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
}

function round(value: number): number {
  return Number(value.toFixed(3));
}

function formatTca(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
}
