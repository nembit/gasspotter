import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getGoogleConfig } from "@/server/config";
import { AppError } from "@/server/errors";
import { createGoogleProvider, FIELD_MASK, parseFuelPrice, parsePlace } from "@/server/providers/google";

const KEY = "test-secret-key";
const config = getGoogleConfig({ GOOGLE_MAPS_API_KEY: KEY });
const center = { lat: 40.93, lng: -73.89 };
const query = { center, radiusMiles: 25, scope: "nearest" as const };
const regular = {
  type: "REGULAR_UNLEADED",
  price: { currencyCode: "USD", units: "3", nanos: 299000000 },
  updateTime: "2026-12-31T10:00:00Z",
};
const place = (id: string, extra: object = {}) => ({
  id, displayName: { text: `Place ${id}` }, formattedAddress: "1 Main St, Yonkers, NY 10701, USA",
  location: { latitude: 40.94, longitude: -73.88 }, businessStatus: "OPERATIONAL", ...extra,
});
const reply = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
const budget = () => ({ reserve: vi.fn(async () => {}) });
const codeOf = (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof AppError ? e.code : String(e)));

let logs: string[];
beforeEach(() => {
  logs = [];
  for (const level of ["error", "warn", "info"] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => void logs.push(args.join(" ")));
  }
});
afterEach(() => vi.restoreAllMocks());

describe("parsing fuel prices", () => {
  const at = "2027-01-01T00:00:00Z";
  it("converts units and nanos exactly and keeps the source time", () => {
    expect(parseFuelPrice(regular, at)).toMatchObject({
      grade: "regular", priceMills: 3299, observedAt: "2026-12-31T10:00:00Z", ingestedAt: at, retention: "display_only",
    });
  });
  it("handles zero fields that Google omits", () => {
    expect(parseFuelPrice({ type: "DIESEL", price: { currencyCode: "USD", units: "4" } }, at)?.priceMills).toBe(4000);
    expect(parseFuelPrice({ type: "DIESEL", price: { currencyCode: "USD", nanos: 990000000 } }, at)?.priceMills).toBe(990);
  });
  it("leaves the time empty instead of inventing one", () => {
    expect(parseFuelPrice({ ...regular, updateTime: undefined }, at)?.observedAt).toBeNull();
    expect(parseFuelPrice({ ...regular, updateTime: "garbage" }, at)?.observedAt).toBeNull();
  });
  it.each([
    ["per-liter currency", { ...regular, price: { currencyCode: "CAD", units: "1", nanos: 5e8 } }],
    ["unsupported fuel", { ...regular, type: "E85" }],
    ["zero", { ...regular, price: { currencyCode: "USD" } }],
    ["negative", { ...regular, price: { currencyCode: "USD", units: "-3" } }],
    ["absurd", { ...regular, price: { currencyCode: "USD", units: "329" } }],
    ["malformed", { type: "DIESEL", price: "3.29" }],
    ["null", null],
  ])("rejects %s", (_, raw) => expect(parseFuelPrice(raw, at)).toBeNull());
});

describe("parsing places", () => {
  const at = "2027-01-01T00:00:00Z";
  it("keeps stations that have no prices, with no prices made up", () => {
    expect(parsePlace(place("a"), center, at)).toMatchObject({ id: "google:a", prices: {} });
    expect(parsePlace(place("a", { fuelOptions: {} }), center, at)?.prices).toEqual({});
  });
  it("fills only the grades Google returned", () => {
    expect(Object.keys(parsePlace(place("a", { fuelOptions: { fuelPrices: [regular] } }), center, at)!.prices)).toEqual(["regular"]);
  });
  it("drops closed or unusable places and rejects unsafe links", () => {
    expect(parsePlace(place("a", { businessStatus: "CLOSED_PERMANENTLY" }), center, at)).toBeNull();
    expect(parsePlace({ id: "a" }, center, at)).toBeNull();
    expect(parsePlace(place("a", { googleMapsUri: "javascript:alert(1)" }), center, at)?.mapsUri).toBeNull();
    expect(parsePlace(place("a", { businessStatus: "CLOSED_TEMPORARILY" }), center, at)?.status).toBe("temporarily_closed");
  });
});

describe("station search", () => {
  it("sends the documented request with the key in a header only", async () => {
    const fetchMock = reply({ places: [] });
    await createGoogleProvider(config, budget(), fetchMock).findStations(query);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://places.googleapis.com/v1/places:searchNearby");
    expect(init).toMatchObject({ method: "POST", cache: "no-store" });
    expect(init!.headers).toMatchObject({ "X-Goog-Api-Key": KEY, "X-Goog-FieldMask": FIELD_MASK });
    expect(JSON.parse(String(init!.body))).toMatchObject({
      includedTypes: ["gas_station"], maxResultCount: 20, rankPreference: "DISTANCE",
      locationRestriction: { circle: { center: { latitude: 40.93, longitude: -73.89 }, radius: 40234 } },
    });
  });
  it("dedupes, skips malformed entries and reports the result cap", async () => {
    const twenty = [...Array.from({ length: 18 }, (_, i) => place(`p${i}`)), place("p0"), { junk: true }];
    const batch = await createGoogleProvider(config, budget(), reply({ places: twenty })).findStations(query);
    expect(batch.stations).toHaveLength(18);
    expect(batch.capped).toBe(true);
  });
  it("treats an empty object as no results", async () => {
    expect(await createGoogleProvider(config, budget(), reply({})).findStations(query)).toEqual({ stations: [], capped: false });
  });
  it("shares one call between identical overlapping searches, then does not cache", async () => {
    const fetchMock = reply({ places: [] });
    const b = budget();
    const provider = createGoogleProvider(config, b, fetchMock);
    await Promise.all([provider.findStations(query), provider.findStations(query)]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await provider.findStations(query);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(b.reserve).toHaveBeenCalledTimes(2);
  });
  it("makes no request when the budget refuses", async () => {
    const fetchMock = reply({ places: [] });
    const provider = createGoogleProvider(config, { reserve: async () => { throw new AppError("budget_exhausted"); } }, fetchMock);
    expect(await codeOf(provider.findStations(query))).toBe("budget_exhausted");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("failures", () => {
  const error = (code: number, status: string, reason?: string) => ({
    error: { code, status, message: `leaky ${KEY}`, details: reason ? [{ reason }] : [] },
  });
  it.each([
    ["quota", 429, error(429, "RESOURCE_EXHAUSTED"), "provider_quota"],
    ["forbidden", 403, error(403, "PERMISSION_DENIED"), "provider_auth"],
    ["bad key", 400, error(400, "INVALID_ARGUMENT", "API_KEY_INVALID"), "provider_auth"],
    ["bad request", 400, error(400, "INVALID_ARGUMENT"), "provider_bad_response"],
    ["outage", 503, "<html>", "provider_unavailable"],
    ["non-JSON success", 200, "<html>", "provider_bad_response"],
    ["wrong shape", 200, { places: "x" }, "provider_bad_response"],
  ])("maps %s", async (_, status, body, code) => {
    const fetchMock = reply(body, status);
    expect(await codeOf(createGoogleProvider(config, budget(), fetchMock).findStations(query))).toBe(code);
    expect(fetchMock).toHaveBeenCalledTimes(1); // never retried
    expect(logs.join()).not.toContain(KEY);
  });
  it("maps timeouts and network failures", async () => {
    const fail = (e: Error) => createGoogleProvider(config, budget(), async () => { throw e; }).findStations(query);
    expect(await codeOf(fail(new DOMException("", "TimeoutError")))).toBe("provider_timeout");
    expect(await codeOf(fail(new TypeError("fetch failed")))).toBe("provider_unavailable");
  });
});

describe("geocoding", () => {
  const hit = (regionCode: string) => ({
    results: [{ location: { latitude: 40.9, longitude: -73.8 }, formattedAddress: "1 Main St, Yonkers, NY, USA", postalAddress: { regionCode } }],
  });
  it("encodes the address into the path", async () => {
    const fetchMock = reply(hit("US"));
    const found = await createGoogleProvider(config, budget(), fetchMock).geocode("1 Main St/#2?key=x");
    expect(found).toEqual({ lat: 40.9, lng: -73.8, label: "1 Main St, Yonkers, NY" });
    expect(fetchMock.mock.calls[0][0]).toContain("/v4/geocode/address/1%20Main%20St%2F%232%3Fkey%3Dx?regionCode=us");
  });
  it("returns null for no match and refuses places outside the US", async () => {
    expect(await createGoogleProvider(config, budget(), reply({})).geocode("zz")).toBeNull();
    expect(await createGoogleProvider(config, budget(), reply({}, 404)).geocode("zz")).toBeNull();
    expect(await codeOf(createGoogleProvider(config, budget(), reply(hit("FR"))).geocode("Paris"))).toBe("outside_us");
  });
});
