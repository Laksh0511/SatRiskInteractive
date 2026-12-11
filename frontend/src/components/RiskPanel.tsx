import type { CalculationResponse, RiskTier } from "../types";

type Props = {
  result: CalculationResponse | null;
  loading: boolean;
};

const tierDescriptions: Record<RiskTier, string> = {
  CRITICAL: "Immediate conjunction review required.",
  HIGH: "Close approach inside operational screening range.",
  MEDIUM: "Monitor geometry and refine state uncertainty.",
  LOW: "Wide separation over the propagation window."
};

function formatTca(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `T+${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
}

export function RiskPanel({ result, loading }: Props) {
  const tier = result?.risk_tier ?? "LOW";

  return (
    <aside className="panel risk-panel" aria-label="Orbital conjunction risk metrics">
      <div className="panel-header">
        <span>Risk Metrics</span>
        <span className={`tier ${tier.toLowerCase()}`} aria-live="polite">{loading ? "RUNNING" : tier}</span>
      </div>

      <div className="risk-readout">
        <span>Closest approach</span>
        <strong>{result ? result.d_min.toLocaleString() : "--"} km</strong>
      </div>

      <div className="metric-grid">
        <div>
          <span>Relative velocity</span>
          <strong>{result ? result.v_rel : "--"} km/s</strong>
        </div>
        <div>
          <span>TCA</span>
          <strong>{result ? formatTca(result.tca_seconds) : "--"}</strong>
        </div>
        <div>
          <span>Screened</span>
          <strong>{result ? result.screened_count : "--"}</strong>
        </div>
        <div>
          <span>Risk score</span>
          <strong>{result ? result.score.toLocaleString() : "--"}</strong>
        </div>
      </div>

      <div className="interpretation">
        <span>Interpretation</span>
        <p>{result ? `${tierDescriptions[result.risk_tier]} Nearest screened object: ${result.satellite_b.name}.` : "Run a CelesTrak screen to populate the encounter view."}</p>
      </div>

      {result ? (
        <div className="interpretation">
          <span>Avoidance Guidance</span>
          {result.suggestions.map((suggestion) => (
            <p key={suggestion}>{suggestion}</p>
          ))}
        </div>
      ) : null}

      {result ? (
        <div className="candidate-list">
          <span>Closest Objects</span>
          {result.candidates.slice(0, 4).map((candidate) => (
            <div key={candidate.satellite.catalogNumber}>
              <strong>{candidate.satellite.name}</strong>
              <small>{candidate.d_min.toLocaleString()} km / {candidate.risk_tier}</small>
            </div>
          ))}
        </div>
      ) : null}

      <div className="risk-scale">
        <span className="critical">Critical &lt; 1 km</span>
        <span className="high">High &lt; 5 km</span>
        <span className="medium">Medium &lt; 25 km</span>
        <span className="low">Low</span>
      </div>
    </aside>
  );
}
