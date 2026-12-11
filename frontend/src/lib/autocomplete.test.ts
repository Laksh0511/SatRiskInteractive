import assert from "node:assert/strict";
import test from "node:test";
import {
  fetchCelesTrakSatellites,
  normalizeCelesTrakQuery,
  normalizeSearchLimit,
  parseTle,
  queryCelesTrakSearch,
  rankSatellitesForQuery,
  UpstreamError,
  ValidationError
} from "./celestrak.ts";
import { filterLocalSuggestions, supportsLocalSuggestions } from "./celestrakPresets.ts";
import type { SatelliteSummary } from "../types.ts";

function makeSatellite(name: string, catalogNumber: string): SatelliteSummary {
  return {
    name,
    catalogNumber,
    line1: `1 ${catalogNumber.padStart(5, "0")}U 98067A   24001.00000000  .00010000  00000-0  18000-3 0  9991`,
    line2: `2 ${catalogNumber.padStart(5, "0")}  51.6416 200.0000 0005000 100.0000 260.0000 15.50000000000001`
  };
}

test("rankSatellitesForQuery prioritizes exact, prefix, and word-boundary matches", () => {
  const input = [
    makeSatellite("MISSAT-1", "10001"),
    makeSatellite("ALPHA ISS TEST", "10002"),
    makeSatellite("DRAGON (ISS)", "10003"),
    makeSatellite("ISS (ZARYA)", "25544"),
    makeSatellite("ISS", "99999")
  ];

  const ranked = rankSatellitesForQuery(input, { type: "NAME", value: "iss" });
  assert.deepEqual(
    ranked.map((s) => s.name),
    ["ISS", "ISS (ZARYA)", "ALPHA ISS TEST", "DRAGON (ISS)", "MISSAT-1"]
  );
});

test("rankSatellitesForQuery preserves order for non-NAME queries", () => {
  const input = [makeSatellite("B-SAT", "2"), makeSatellite("A-SAT", "1")];
  const ranked = rankSatellitesForQuery(input, { type: "GROUP", value: "stations" });
  assert.deepEqual(
    ranked.map((s) => s.name),
    ["B-SAT", "A-SAT"]
  );
});

test("normalizeCelesTrakQuery validates CATNR digits and supported types", () => {
  assert.deepEqual(normalizeCelesTrakQuery({ type: "name", value: " iss " }), {
    type: "NAME",
    value: "iss"
  });
  assert.throws(() => normalizeCelesTrakQuery({ type: "CATNR", value: "25544a" }), ValidationError);
  assert.throws(() => normalizeCelesTrakQuery({ type: "BAD", value: "ISS" }), ValidationError);
});

test("normalizeSearchLimit clamps values and treats blank strings as default 200", () => {
  assert.equal(normalizeSearchLimit(null), 200);
  assert.equal(normalizeSearchLimit("   "), 200);
  assert.equal(normalizeSearchLimit("0"), 1);
  assert.equal(normalizeSearchLimit("500"), 200);
  assert.equal(normalizeSearchLimit("12"), 12);
});

test("parseTle extracts valid 3-line TLE blocks and skips malformed lines", () => {
  const body = [
    "No GP data found",
    "ISS (ZARYA)",
    "1 25544U 98067A   24001.50000000  .00016717  00000-0  10270-3 0  9005",
    "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49814348432101"
  ].join("\n");

  const parsed = parseTle(body);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0]?.name, "ISS (ZARYA)");
  assert.equal(parsed[0]?.catalogNumber, "25544");
});

test("filterLocalSuggestions filters GROUP and SPECIAL presets with prefix priority", () => {
  assert.equal(supportsLocalSuggestions("GROUP"), true);
  assert.equal(supportsLocalSuggestions("SPECIAL"), true);
  assert.equal(supportsLocalSuggestions("NAME"), false);

  const results = filterLocalSuggestions("GROUP", "st");
  assert.deepEqual(
    results.slice(0, 2).map((option) => option.title),
    ["starlink", "stations"]
  );
  assert.ok(results.some((option) => option.title === "last-30-days"));

  const specialResults = filterLocalSuggestions("SPECIAL", "gpz");
  assert.deepEqual(
    specialResults.map((option) => option.title),
    ["GPZ", "GPZ-PLUS"]
  );
});

test("fetchCelesTrakSatellites caches empty responses when allowEmpty=true but throws ValidationError when allowEmpty=false", async (t) => {
  let fetchCount = 0;
  t.mock.method(globalThis, "fetch", async () => {
    fetchCount += 1;
    return new Response("No GP data found", { status: 200 });
  });

  const query = { type: "NAME" as const, value: "NONEXISTENT_UNIT_TEST_999" };
  const first = await fetchCelesTrakSatellites(query, { allowEmpty: true });
  assert.deepEqual(first.satellites, []);
  assert.equal(fetchCount, 1);

  await assert.rejects(
    () => fetchCelesTrakSatellites(query, { allowEmpty: false }),
    ValidationError
  );
  assert.equal(fetchCount, 1);
});

test("fetchCelesTrakSatellites treats CelesTrak HTTP 404 as empty when allowEmpty=true and ValidationError when allowEmpty=false", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    return new Response("No GP data found", { status: 404 });
  });

  const query = { type: "NAME" as const, value: "NONEXISTENT_404_UNIT_999" };
  const emptyResult = await fetchCelesTrakSatellites(query, { allowEmpty: true });
  assert.deepEqual(emptyResult.satellites, []);

  await assert.rejects(
    () => fetchCelesTrakSatellites(query, { allowEmpty: false }),
    ValidationError
  );
});

test("fetchCelesTrakSatellites throws UpstreamError on HTTP 200 HTML error page", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    return new Response("<html><body>Rate limited</body></html>", { status: 200 });
  });

  await assert.rejects(
    () => fetchCelesTrakSatellites({ type: "NAME", value: "HTML_TEST_UNIT_999" }, { allowEmpty: true }),
    UpstreamError
  );
});

test("queryCelesTrakSearch ranks results, clamps limit, handles whitespace limit, and rejects invalid queries", async (t) => {
  const sampleTle = [
    "OTHER-ISS",
    "1 30001U 98067A   24001.50000000  .00016717  00000-0  10270-3 0  9005",
    "2 30001  51.6416 247.4627 0006703 130.5360 325.0288 15.49814348432101",
    "ISS (ZARYA)",
    "1 25544U 98067A   24001.50000000  .00016717  00000-0  10270-3 0  9005",
    "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49814348432101"
  ].join("\n");

  t.mock.method(globalThis, "fetch", async () => new Response(sampleTle, { status: 200 }));

  const limited = await queryCelesTrakSearch({
    type: "NAME",
    value: "ISS_ROUTE_TEST",
    limit: "1"
  });
  assert.equal(limited.satellites.length, 1);
  assert.equal(limited.satellites[0]?.name, "ISS (ZARYA)");

  const blankLimit = await queryCelesTrakSearch({
    type: "NAME",
    value: "ISS_ROUTE_TEST",
    limit: "  "
  });
  assert.equal(blankLimit.satellites.length, 2);

  await assert.rejects(
    () => queryCelesTrakSearch({ type: "CATNR", value: "abc" }),
    ValidationError
  );
});
