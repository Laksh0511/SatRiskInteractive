import type { CelesTrakQuery, CelesTrakQueryType } from "../types";

export type AutocompleteOption = {
  id: string;
  title: string;
  subtitle: string;
  nextQuery: CelesTrakQuery;
};

type PresetEntry = {
  value: string;
  description: string;
};

const GROUP_OPTIONS: PresetEntry[] = [
  { value: "stations", description: "Space Stations (ISS, Tiangong)" },
  { value: "active", description: "All Active Satellites" },
  { value: "visual", description: "Brightest Visually Observable" },
  { value: "starlink", description: "SpaceX Starlink Constellation" },
  { value: "oneweb", description: "OneWeb Constellation" },
  { value: "gps-ops", description: "GPS Operational Navigation" },
  { value: "galileo", description: "Galileo Navigation" },
  { value: "beidou", description: "BeiDou Navigation" },
  { value: "weather", description: "Weather Satellites" },
  { value: "noaa", description: "NOAA Environmental Satellites" },
  { value: "goes", description: "GOES Geostationary Weather" },
  { value: "iridium-NEXT", description: "Iridium NEXT Constellation" },
  { value: "planet", description: "Planet Labs Earth Observation" },
  { value: "spire", description: "Spire Global Constellation" },
  { value: "cubesat", description: "CubeSats" },
  { value: "amateur", description: "Amateur Radio Satellites" },
  { value: "science", description: "Space & Earth Science" },
  { value: "last-30-days", description: "Launches from Last 30 Days" },
  { value: "cosmos-2251-debris", description: "Cosmos 2251 Debris" },
  { value: "fengyun-1c-debris", description: "Fengyun 1C Debris" }
];

const SPECIAL_OPTIONS: PresetEntry[] = [
  { value: "DECAYING", description: "Recently Decaying / Re-entering Objects" },
  { value: "GPZ", description: "Geosynchronous Protected Zone" },
  { value: "GPZ-PLUS", description: "Extended Geosynchronous Protected Zone" }
];

export function supportsLocalSuggestions(type: CelesTrakQueryType): boolean {
  return type === "GROUP" || type === "SPECIAL";
}

export function filterLocalSuggestions(
  type: CelesTrakQueryType,
  rawQuery: string,
  limit = 10
): AutocompleteOption[] {
  const source = type === "GROUP" ? GROUP_OPTIONS : type === "SPECIAL" ? SPECIAL_OPTIONS : [];
  if (source.length === 0) {
    return [];
  }

  const term = rawQuery.trim().toLowerCase();
  const filtered = term
    ? source.filter(
        (entry) =>
          entry.value.toLowerCase().includes(term) ||
          entry.description.toLowerCase().includes(term)
      )
    : source;

  const sorted = term
    ? [...filtered].sort((a, b) => {
        const aPrefix = a.value.toLowerCase().startsWith(term) ? 0 : 1;
        const bPrefix = b.value.toLowerCase().startsWith(term) ? 0 : 1;
        return aPrefix - bPrefix || a.value.localeCompare(b.value);
      })
    : filtered;

  return sorted.slice(0, limit).map((entry) => ({
    id: `${type}:${entry.value}`,
    title: entry.value,
    subtitle: entry.description,
    nextQuery: { type, value: entry.value }
  }));
}
