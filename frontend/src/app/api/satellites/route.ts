import { NextResponse } from "next/server";
import { queryCelesTrakSearch, UpstreamError, ValidationError } from "../../../lib/celestrak";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const payload = await queryCelesTrakSearch({
      type: searchParams.get("type"),
      value: searchParams.get("value"),
      limit: searchParams.get("limit")
    });

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600"
      }
    });
  } catch (caught) {
    if (caught instanceof ValidationError) {
      return NextResponse.json({ message: caught.message }, { status: 400 });
    }
    if (caught instanceof UpstreamError) {
      return NextResponse.json({ message: caught.message }, { status: 502 });
    }
    console.error("Unexpected /api/satellites error:", caught);
    return NextResponse.json({ message: "Failed to load CelesTrak satellites." }, { status: 500 });
  }
}
