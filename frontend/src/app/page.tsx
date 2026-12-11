"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { calculateRisk, checkHealth } from "../api";
import { ParameterPanel } from "../components/ParameterPanel";
import { RiskPanel } from "../components/RiskPanel";
import type { CalculationResponse, CelesTrakQuery } from "../types";

const OrbitVisualizer = dynamic(
  () => import("../components/OrbitVisualizer").then((module) => module.OrbitVisualizer),
  { ssr: false }
);

const DEFAULT_TARGET: CelesTrakQuery = {
  type: "CATNR",
  value: "25544"
};

const DEFAULT_COMPARISON: CelesTrakQuery = {
  type: "GROUP",
  value: "stations"
};

export default function Page() {
  const [target, setTarget] = useState<CelesTrakQuery>(DEFAULT_TARGET);
  const [comparison, setComparison] = useState<CelesTrakQuery>(DEFAULT_COMPARISON);
  const [limit, setLimit] = useState(80);
  const [result, setResult] = useState<CalculationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiOnline, setApiOnline] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runCalculation(nextTarget = target, nextComparison = comparison, nextLimit = limit) {
    setLoading(true);
    setError(null);
    try {
      const data = await calculateRisk({ target: nextTarget, comparison: nextComparison, limit: nextLimit });
      setResult(data);
      setApiOnline(true);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Calculation failed.";
      setError(`${message} Check your CelesTrak query or API availability and try again.`);
      setApiOnline(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    checkHealth().then(setApiOnline);
    runCalculation(DEFAULT_TARGET, DEFAULT_COMPARISON, 80);
  }, []);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <h1>SatRisk Interactive</h1>
          <p>CelesTrak conjunction dashboard</p>
        </div>
        <div className="system-status" aria-live="polite">
          <span className={apiOnline ? "status-dot online" : "status-dot"} />
          API {apiOnline ? "online" : "offline"}
        </div>
      </header>

      <section className="workspace-grid">
        <aside className="panel stack">
          <div className="panel-header">
            <span>CelesTrak Inputs</span>
            <button className="button primary" onClick={() => runCalculation()} disabled={loading} aria-busy={loading}>
              {loading ? "Screening" : "Screen"}
            </button>
          </div>
          <ParameterPanel
            title="Target Satellite"
            label="Primary object"
            query={target}
            accent="blue"
            onChange={setTarget}
          />
          <ParameterPanel
            title="Screen Against"
            label="CelesTrak population"
            query={comparison}
            accent="orange"
            onChange={setComparison}
          />
          <label className="slider-row">
            <span className="slider-meta">
              <span>Screening Limit</span>
              <strong>{limit} objects</strong>
            </span>
            <input
              type="range"
              min={20}
              max={250}
              step={10}
              value={limit}
              aria-label="Screening limit in objects"
              onChange={(event) => setLimit(Number(event.target.value))}
            />
          </label>
          {error ? <div className="error-box" role="alert">{error}</div> : null}
        </aside>

        <section className="visual-frame">
          <div className="visual-header">
            <div>
              <span className="section-label">3D Orbit View</span>
              <strong>{result ? `${result.satellite_a.name} vs ${result.satellite_b.name}` : "Waiting for CelesTrak data"}</strong>
            </div>
            <div className="legend">
              <span><i className="legend-a" /> Target</span>
              <span><i className="legend-b" /> Nearest</span>
              <span><i className="legend-risk" /> TCA</span>
            </div>
          </div>
          <OrbitVisualizer result={result} />
        </section>

        <RiskPanel result={result} loading={loading} />
      </section>
    </main>
  );
}
