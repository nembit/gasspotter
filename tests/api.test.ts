import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchResult, Station } from "@/lib/types";

/** Fresh module state per test: the route keeps its provider and rate limiter in memory. */
async function post(body: unknown, headers: Record<string, string> = {}) {
  const { POST } = await import("@/app/api/stations/route.server");
  const response = await POST(new Request("http://localhost/api/stations", {
    method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body),
  }));
  return { status: response.status, body: await response.json(), headers: response.headers };
}

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("DATA_MODE", "");
  vi.stubEnv("GOOGLE_MAPS_API_KEY", "");
  vi.stubEnv("GOOGLE_API_MOCK_URL", "");
  vi.stubEnv("REPORTS_DIR", "tests/no-reports-here");
  vi.stubGlobal("fetch", fetchMock.mockReset());
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("without credentials", () => {
  it("serves clearly marked fictional data and never touches the network", async () => {
    const { status, body, headers } = await post({ query: "10701" });
    const result = body as SearchResult;
    expect(status).toBe(200);
    expect(headers.get("cache-control")).toBe("no-store");
    expect(result).toMatchObject({ mode: "demo", origin: { label: "Yonkers, NY 10701" } });
    expect(result.stations.length).toBeGreaterThan(20);
    const prices = result.stations.flatMap((s) => Object.values(s.prices));
    expect(new Set(prices.map((p) => p.source))).toEqual(new Set(["demo"]));
    expect(new Set(prices.map((p) => p.verification))).toEqual(new Set(["fictional"]));
    expect(result.stations.some((s) => Object.keys(s.prices).length === 0)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("is stable between refreshes and works for device coordinates", async () => {
    const pick = (r: SearchResult) => r.stations.map((s) => [s.id, s.prices.regular?.priceMills]);
    const a = await post({ lat: 34.05, lng: -118.24 });
    const b = await post({ lat: 34.05, lng: -118.24 });
    expect(pick(a.body)).toEqual(pick(b.body));
    expect(a.body.origin.label).toMatch(/^Near Los Angeles, CA$/);
  });
  it("keeps stations in the same spot when the search point moves", async () => {
    const at = async (lat: number) => new Map((await post({ lat, lng: -73.87 })).body.stations.map((s: Station) => [s.id, `${s.lat},${s.lng},${s.prices.regular?.priceMills}`]));
    const [a, b] = [await at(40.94), await at(41.0)];
    const shared = [...a.keys()].filter((id) => b.has(id));
    expect(shared.length).toBeGreaterThan(50);
    for (const id of shared) expect(a.get(id)).toBe(b.get(id));
  });
  it("explains unknown places and foreign coordinates", async () => {
    expect((await post({ query: "12 Nowhere Ln" })).body.error.code).toBe("location_not_found");
    expect((await post({ lat: 48.85, lng: 2.35 })).body.error.code).toBe("outside_us");
  });
  it.each([["{bad json"], [{}], [{ query: "x" }], [{ lat: 999, lng: 0 }], [{ query: "10701", radiusMiles: 500 }]])(
    "rejects %j", async (body) => expect((await post(body)).status).toBe(400),
  );
  it("refuses requests from other sites", async () => {
    expect((await post({ query: "10701" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
  });
});

describe("live mode", () => {
  it("returns an error, not demo data, when the key is missing", async () => {
    vi.stubEnv("DATA_MODE", "live");
    const { status, body } = await post({ query: "10701" });
    expect(status).toBe(503);
    expect(body).toEqual({ error: { code: "not_configured", message: expect.any(String) } });
  });
  it("returns an error, not demo data, when Google fails", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "secret-key");
    vi.stubEnv("USAGE_FILE", `${process.env.TEMP ?? "/tmp"}/gas-api-test-${process.pid}-${Date.now()}.json`);
    vi.spyOn(console, "info").mockImplementation(() => {});
    fetchMock.mockResolvedValue(new Response("{}", { status: 500 }));
    const { status, body } = await post({ query: "10701" });
    expect(status).toBe(502);
    expect(body.stations).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain("secret-key");
  });
  it("rate limits each visitor", async () => {
    vi.stubEnv("DATA_MODE", "live");
    vi.stubEnv("RATE_LIMIT_PER_MINUTE", "2");
    const from = (ip: string) => post({ query: "10701" }, { "x-forwarded-for": ip });
    await from("1.1.1.1");
    await from("1.1.1.1");
    expect((await from("1.1.1.1")).body.error.code).toBe("rate_limited");
    expect((await from("2.2.2.2")).body.error.code).toBe("not_configured");
  });
});
