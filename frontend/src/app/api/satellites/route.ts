import { NextResponse } from "next/server";
import {
  fetchCelesTrakSatellites,
  normalizeCelesTrakQuery,
  UpstreamError,
  ValidationError
} from "../../../lib/celestrak";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = normalizeCelesTrakQuery({
      type: searchParams.get("type"),
      value: searchParams.get("value")
    });

    const { sourceUrl, satellites } = await fetchCelesTrakSatellites(query);
    return NextResponse.json(
      { source_url: sourceUrl, satellites: satellites.slice(0, 200) },
      { status: 200 }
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
