import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyReport, parseReportedPrice, summarizeReports, type StoredReport } from "@/lib/reports";
import { pickBest, sortStations } from "@/lib/stations";
import { tripCost, type Trip } from "@/lib/worth";
import { ReportStore } from "@/server/report-store";
import { hoursAgo, NOW, price, station } from "./helpers";

const HOUR = 3_600_000;
const report = (device: string, priceMills: number, hours = 0): StoredReport => ({
  stationId: "demo:a", grade: "regular", device, priceMills, at: NOW - hours * HOUR,
});

describe("typed prices", () => {
  it.each([
    ["3.19", 3199], ["$3.19", 3199], ["319", 3199], ["3.195", 3195], ["3190", 3190], ["3,19", 3199], [" 4.05 ", 4059], ["3.190", 3190],
  ])("%j is %i mills", (text, mills) => expect(parseReportedPrice(text)).toBe(mills));
  it.each(["", "abc", "3", "3.1", "0.99", "99.99", "-3.19", "3.1999", "31999"])("rejects %j", (text) =>
    expect(parseReportedPrice(text)).toBeNull());
});

describe("combining reports", () => {
  it("leaves a single report unconfirmed", () => {
    expect(summarizeReports([report("a", 3099)], "a", NOW)).toMatchObject({ priceMills: 3099, reporters: 1, confirmed: false, mine: true });
  });
  it("confirms when two devices agree within a cent", () => {
    expect(summarizeReports([report("a", 3099), report("b", 3090, 1)], null, NOW)).toMatchObject({ reporters: 2, confirmed: true, mine: false });
  });
  it("counts one device once, however often it reports", () => {
    expect(summarizeReports([report("a", 3099), report("a", 3099, 1), report("a", 3099, 2)], null, NOW)).toMatchObject({ reporters: 1, confirmed: false });
  });
  it("does not confirm an even split", () => {
    const split = [report("a", 2999), report("b", 2999), report("c", 3399, 1), report("d", 3399, 1)];
    expect(summarizeReports(split, null, NOW)).toMatchObject({ reporters: 2, confirmed: false });
    expect(summarizeReports([...split, report("e", 3399)], null, NOW)).toMatchObject({ priceMills: 3399, reporters: 3, confirmed: true });
  });
  it("forgets reports after a day", () => {
    expect(summarizeReports([report("a", 3099, 25)], null, NOW)).toBeNull();
    expect(summarizeReports([report("a", 3099, 25), report("b", 3099)], null, NOW)).toMatchObject({ reporters: 1, confirmed: false });
  });
});

describe("applying reports to a station", () => {
  const summary = (confirmed: boolean, hours = 0) => ({ priceMills: 1999, reportedAt: hoursAgo(hours), reporters: confirmed ? 2 : 1, confirmed, mine: false });
  const listed = station("a", 1, price("regular", 3299, hoursAgo(3)));

  it("never lets one report change the price or the ranking", () => {
    const after = applyReport(listed, "regular", summary(false));
    expect(after.prices.regular?.priceMills).toBe(3299);
    expect(after.reports?.regular?.priceMills).toBe(1999);
    expect(pickBest([after, station("b", 1, 3100)], "regular", NOW)?.station.id).toBe("b");
  });
  it("uses a confirmed newer report, and records where it came from", () => {
    expect(applyReport(listed, "regular", summary(true)).prices.regular).toMatchObject({
      priceMills: 1999, source: "community", verification: "community_confirmed", observedAt: hoursAgo(0),
    });
  });
  it("keeps a listed price that is newer than the reports", () => {
    expect(applyReport(listed, "regular", summary(true, 5)).prices.regular?.priceMills).toBe(3299);
  });
  it("can fill in a missing price once confirmed, without touching other fuels", () => {
    expect(applyReport(station("a", 1), "diesel", summary(false)).prices.diesel).toBeUndefined();
    expect(Object.keys(applyReport(station("a", 1), "diesel", summary(true)).prices)).toEqual(["diesel"]);
  });
});

describe("best value", () => {
  const near = station("near", 1, 3199);
  const far = station("far", 20, 3099);
  const trip: Trip = { gallons: 12, mpg: 25, traffic: "normal", hourMills: 0 };
  it("counts gas for the round trip", () => {
    expect(tripCost(near, "regular", trip)).toBe(Math.round(3199 * (12 + 2.6 / 25)));
    expect(tripCost(station("x", 1), "regular", trip)).toBe(Infinity);
  });
  it("can prefer a nearer, pricier station, and puts unpriced ones last", () => {
    expect(sortStations([station("none", 0.1), far, near], "regular", "value", trip).map((s) => s.id)).toEqual(["near", "far", "none"]);
    expect(pickBest([far, near], "regular", NOW)?.station.id).toBe("far");
    expect(pickBest([far, near], "regular", NOW, trip)?.station.id).toBe("near");
  });
});

describe("report storage", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "gas-reports-"));
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  });
  const entry = (device: string, priceMills = 3099) => ({ stationId: "a", grade: "regular" as const, device, priceMills });

  it("keeps simultaneous reports and survives a restart", async () => {
    const file = join(dir, "r.json");
    const store = new ReportStore(file, () => NOW);
    await Promise.all(["a", "b", "c"].map((d) => store.add(entry(d))));
    const [found, other] = await new ReportStore(file, () => NOW).attach([station("a", 1), station("z", 1)], "b");
    expect(found.reports?.regular).toMatchObject({ reporters: 3, confirmed: true, mine: true });
    expect(other.reports).toBeUndefined();
  });
  it("replaces a device's earlier report and drops expired ones from disk", async () => {
    const file = join(dir, "r.json");
    let now = NOW;
    const store = new ReportStore(file, () => now);
    await store.add(entry("a", 3099));
    expect(await store.add(entry("a", 3199))).toMatchObject({ priceMills: 3199, reporters: 1 });
    now += 25 * HOUR;
    await store.add(entry("b"));
    expect(JSON.parse(await readFile(file, "utf8"))).toHaveLength(1);
  });
  it("pauses reporting but not searching when the file is damaged, and leaves it alone", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const file = join(dir, "r.json");
    await writeFile(file, "{oops");
    const store = new ReportStore(file);
    await expect(store.add(entry("a"))).rejects.toMatchObject({ code: "reports_unavailable" });
    expect(await store.attach([station("a", 1, 3000)], null)).toHaveLength(1);
    expect(await readFile(file, "utf8")).toBe("{oops");
  });
});

describe("report endpoint", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "gas-api-reports-"));
    vi.resetModules();
    delete (globalThis as { gasReportStores?: unknown }).gasReportStores;
    vi.stubEnv("DATA_MODE", "demo");
    vi.stubEnv("REPORTS_DIR", dir);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  });
  const send = async (body: unknown, headers: Record<string, string> = {}) => {
    const { POST } = await import("@/app/api/reports/route.server");
    return POST(new Request("http://localhost/api/reports", { method: "POST", headers, body: JSON.stringify(body) }));
  };
  const good = { stationId: "demo:40.9461,-73.8669", grade: "regular", priceMills: 3099 };

  it("remembers the device, so it can't confirm its own report", async () => {
    const first = await send(good);
    const setCookie = first.headers.get("set-cookie")!;
    expect(setCookie).toMatch(/HttpOnly; SameSite=Strict$/);
    const again = await send(good, { cookie: setCookie.split(";")[0] });
    expect(await again.json()).toMatchObject({ reporters: 1, confirmed: false });
    expect(await (await send(good)).json()).toMatchObject({ reporters: 2, confirmed: true });
  });
  it("marks the cookie secure over HTTPS", async () => {
    expect((await send(good, { "x-forwarded-proto": "https" })).headers.get("set-cookie")).toMatch(/; Secure$/);
  });
  it.each([
    [{ ...good, priceMills: 10 }], [{ ...good, priceMills: 3099.5 }], [{ ...good, grade: "jet" }],
    [{ ...good, stationId: "google:abc" }], [{ ...good, stationId: "demo:<script>" }], [{ ...good, extra: 1 }], [null],
  ])("rejects %j", async (body) => expect((await send(body)).status).toBe(400));
  it("refuses other sites and rapid-fire reports", async () => {
    expect((await send(good, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    const codes: number[] = [];
    for (let i = 0; i < 9; i++) codes.push((await send(good)).status);
    expect(codes.at(-1)).toBe(429);
  });
});
