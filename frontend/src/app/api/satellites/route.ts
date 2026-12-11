import { NextResponse } from "next/server";
import {
  fetchCelesTrakSatellites,
  normalizeCelesTrakQuery,
  rankSatellitesForQuery,
  UpstreamError,
  ValidationError
} from "../../../lib/celestrak";

function normalizeSearchLimit(rawLimit: string | null): number {
  if (!rawLimit) {
    return 200;
  }
  const numeric = Number(rawLimit);
  if (!Number.isFinite(numeric)) {
    return 200;
  }
  return Math.max(1, Math.min(200, Math.floor(numeric)));
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = normalizeCelesTrakQuery({
      type: searchParams.get("type"),
      value: searchParams.get("value")
    });
    const limit = normalizeSearchLimit(searchParams.get("limit"));

    const { sourceUrl, satellites } = await fetchCelesTrakSatellites(query, { allowEmpty: true });
    const ranked = rankSatellitesForQuery(satellites, query).slice(0, limit);

    return NextResponse.json(
      { source_url: sourceUrl, satellites: ranked },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600"
        }
      }
    );
  } catch (caught) {
    if (caught instanceof ValidationError) {
      return NextResponse.json({ message: caught.message }, { status: 400 });
    }
    if (caught instanceof UpstreamError) {
      return NextResponse.json({ message: caught.message }, { status: 502 });
    }
    const message = caught instanceof Error ? caught.message : "Failed to load CelesTrak satellites.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
