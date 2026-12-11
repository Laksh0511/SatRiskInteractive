"use client";

import { useState } from "react";
import type { CelesTrakQuery, CelesTrakQueryType } from "../types";
import { SatelliteAutocomplete } from "./SatelliteAutocomplete";

type Props = {
  title: string;
  label: string;
  query: CelesTrakQuery;
  accent: "blue" | "orange";
  onChange: (query: CelesTrakQuery) => void;
};

const QUERY_TYPES: CelesTrakQueryType[] = ["CATNR", "NAME", "GROUP", "INTDES", "SPECIAL"];

const PRESETS: CelesTrakQuery[] = [
  { type: "CATNR", value: "25544" },
  { type: "NAME", value: "STARLINK" },
  { type: "GROUP", value: "visual" },
  { type: "GROUP", value: "stations" },
  { type: "SPECIAL", value: "DECAYING" }
];

export function ParameterPanel({ title, label, query, accent, onChange }: Props) {
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const presetKey = `${query.type}:${query.value}`;
  const hasPreset = PRESETS.some((entry) => `${entry.type}:${entry.value}` === presetKey);

  return (
    <section className={`satellite-panel ${accent}`}>
      <div className="satellite-title">
        <div>
          <h2>{title}</h2>
          <span>{label}</span>
        </div>
        <select
          className="query-select compact"
          aria-label={`${title} preset`}
          value={hasPreset ? presetKey : "__custom__"}
          onChange={(event) => {
            const preset = PRESETS.find((entry) => `${entry.type}:${entry.value}` === event.target.value);
            if (preset) {
              setSelectedLabel(null);
              onChange(preset);
            }
          }}
        >
          {!hasPreset ? (
            <option value="__custom__" disabled>
              Custom
            </option>
          ) : null}
          {PRESETS.map((preset) => (
            <option key={`${preset.type}:${preset.value}`} value={`${preset.type}:${preset.value}`}>
              {preset.type} {preset.value}
            </option>
          ))}
        </select>
      </div>

      <div className="query-grid">
        <label>
          <span>Query</span>
          <select
            className="query-select"
            aria-label={`${title} query type`}
            value={query.type}
            onChange={(event) => {
              setSelectedLabel(null);
              onChange({ ...query, type: event.target.value as CelesTrakQueryType });
            }}
          >
            {QUERY_TYPES.map((type) => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
        </label>
        <SatelliteAutocomplete
          label={`${title} query value`}
          query={query}
          placeholder={placeholderFor(query.type)}
          selectedLabel={selectedLabel}
          onChangeValue={(value) => {
            setSelectedLabel(null);
            onChange({ ...query, value });
          }}
          onSelectQuery={(nextQuery, selectedTitle) => {
            setSelectedLabel(
              nextQuery.type === "CATNR" ? `${selectedTitle} (#${nextQuery.value})` : null
            );
            onChange(nextQuery);
          }}
        />
      </div>
    </section>
  );
}

function placeholderFor(type: CelesTrakQueryType): string {
  if (type === "CATNR") return "25544";
  if (type === "INTDES") return "1998-067";
  if (type === "GROUP") return "active";
  if (type === "SPECIAL") return "DECAYING";
  return "ISS";
}
