export type CelesTrakQueryType = "CATNR" | "INTDES" | "GROUP" | "NAME" | "SPECIAL";

export type CelesTrakQuery = {
  type: CelesTrakQueryType;
  value: string;
};

export type CalculationRequest = {
  target: CelesTrakQuery;
  comparison: CelesTrakQuery;
  limit?: number;
};

export type RiskTier = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export type SatelliteSummary = {
  name: string;
  catalogNumber: string;
  line1: string;
  line2: string;
};

export type SatelliteSearchResponse = {
  source_url: string;
  satellites: SatelliteSummary[];
};

export type CandidateRisk = {
  satellite: SatelliteSummary;
  d_min: number;
  v_rel: number;
  tca: number;
  tca_seconds: number;
  risk_tier: RiskTier;
  score: number;
};

export type CalculationResponse = CandidateRisk & {
  satellite_a: SatelliteSummary;
  satellite_b: SatelliteSummary;
  screened_count: number;
  source_url: string;
  positions_a: number[][];
  positions_b: number[][];
  tca_pos_a: number[];
  tca_pos_b: number[];
  candidates: CandidateRisk[];
  suggestions: string[];
};
