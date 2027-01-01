import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pacificDate, UsageBudget } from "@/server/budget";
import { getGoogleConfig, getMapConfig, getMode, usesMockServer } from "@/server/config";
import { RateLimiter } from "@/server/rate-limit";

let dir: string;
let file: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "gas-"));
  file = join(dir, "nested", "usage.json");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

const limits = (daily: number, monthly: number) => ({ nearby: { daily, monthly }, geocode: { daily, monthly } });
const at = (iso: string) => () => new Date(iso);

describe("usage budget", () => {
  it("stops at the daily limit even for simultaneous calls", async () => {
    const budget = new UsageBudget(file, limits(3, 100), at("2027-01-10T20:00:00Z"));
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => budget.reserve("nearby")));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    await expect(budget.reserve("geocode")).resolves.toBeUndefined(); // counted separately
  });
  it("survives a restart, and resets by day but not past the monthly limit", async () => {
    const on = (iso: string) => new UsageBudget(file, limits(2, 3), at(iso)).reserve("nearby");
    await on("2027-01-10T20:00:00Z");
    await on("2027-01-10T20:00:00Z");
    await expect(on("2027-01-10T20:00:00Z")).rejects.toMatchObject({ code: "budget_exhausted" });
    await on("2027-01-11T20:00:00Z");
    await expect(on("2027-01-12T20:00:00Z")).rejects.toMatchObject({ code: "budget_exhausted" });
    await on("2027-02-01T20:00:00Z");
    expect(Object.keys(JSON.parse(await readFile(file, "utf8")))).toEqual(["nearby:2027-02-01", "nearby:2027-02"]);
  });
  it("blocks calls when the counter is corrupt", async () => {
    const path = join(dir, "usage.json");
    await writeFile(path, "{oops");
    await expect(new UsageBudget(path, limits(9, 9)).reserve("nearby")).rejects.toMatchObject({ code: "not_configured" });
  });
  it("blocks everything at a limit of zero", async () => {
    await expect(new UsageBudget(file, limits(0, 0)).reserve("nearby")).rejects.toMatchObject({ code: "budget_exhausted" });
  });
  it("uses Pacific time for day boundaries", () => {
    expect(pacificDate(new Date("2027-01-10T07:59:00Z"))).toBe("2027-01-09");
    expect(pacificDate(new Date("2027-01-10T08:01:00Z"))).toBe("2027-01-10");
  });
});

describe("rate limiter", () => {
  it("limits per client and recovers after a minute", () => {
    let now = 0;
    const limiter = new RateLimiter(() => now);
    limiter.check("a", 2);
    limiter.check("a", 2);
    expect(() => limiter.check("a", 2)).toThrow(/Too many/);
    expect(() => limiter.check("b", 2)).not.toThrow();
    now = 60_001;
    expect(() => limiter.check("a", 2)).not.toThrow();
  });
});

describe("configuration", () => {
  it("chooses the mode from the environment", () => {
    expect(getMode({})).toBe("demo");
    expect(getMode({ GOOGLE_MAPS_API_KEY: "k" })).toBe("live");
    expect(getMode({ GOOGLE_MAPS_API_KEY: "k", DATA_MODE: "demo" })).toBe("demo");
    expect(getMode({ DATA_MODE: "live" })).toBe("live");
  });
  it("needs a key in live mode and rejects malformed limits", () => {
    expect(() => getGoogleConfig({ DATA_MODE: "live" })).toThrow();
    expect(() => getGoogleConfig({ GOOGLE_MAPS_API_KEY: "k", NEARBY_DAILY_LIMIT: "9O" })).toThrow();
  });
  it("never puts live Google data on a non-Google map", () => {
    expect(getMapConfig({})).toEqual({ kind: "open" });
    expect(getMapConfig({ GOOGLE_MAPS_API_KEY: "secret" })).toEqual({ kind: "none" });
    expect(getMapConfig({ GOOGLE_MAPS_API_KEY: "secret", GOOGLE_MAPS_BROWSER_KEY: "public" })).toEqual({ kind: "google", browserKey: "public" });
  });
  it("flags the mock server", () => {
    expect(usesMockServer({ GOOGLE_MAPS_API_KEY: "k", GOOGLE_API_MOCK_URL: "http://localhost:4010" })).toBe(true);
    expect(usesMockServer({ GOOGLE_MAPS_API_KEY: "k" })).toBe(false);
  });
});
