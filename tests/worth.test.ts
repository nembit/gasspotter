import { describe, expect, it } from "vitest";
import { formatDollars } from "@/lib/price";
import { parseSettings } from "@/lib/settings";
import { pickBest } from "@/lib/stations";
import { driveTo, formatMinutes, tripCost, weighDrive, worthOver, type Trip } from "@/lib/worth";
import { NOW, station } from "./helpers";

const trip: Trip = { gallons: 12, mpg: 25, traffic: "normal", hourMills: 20_000 };
const base = { referenceMills: 3290, priceMills: 2990, gallons: 15, extraMiles: 6, extraMinutes: 15, mpg: 25, hourMills: 0 };

describe("is it worth the drive", () => {
  it("matches the worked example in the project brief when time is free", () => {
    const r = weighDrive(base);
    expect([r.pumpMills, r.fuelMills, r.cashMills, r.netMills].map(formatDollars)).toEqual(["$4.50", "$0.79", "$3.71", "$3.71"]);
    expect(r.verdict).toBe("worth");
    expect(r.perHourMills).toBe(14_840);
  });
  it("lets time turn the answer", () => {
    expect(weighDrive({ ...base, hourMills: 15_000 }).verdict).toBe("close");
    expect(weighDrive({ ...base, hourMills: 30_000 }).verdict).toBe("not");
  });
  it("never calls a drive that loses money worth it", () => {
    const r = weighDrive({ ...base, priceMills: 3280, extraMiles: 20 });
    expect(r).toMatchObject({ verdict: "not", perHourMills: null });
    expect(r.cashMills).toBeLessThan(0);
  });
  it("calls any saving worth it when it takes no extra driving", () => {
    expect(weighDrive({ ...base, priceMills: 3250, extraMiles: 0, extraMinutes: 0 }).verdict).toBe("worth");
  });
});

describe("drive estimates", () => {
  it("adds for real roads and slows down in traffic", () => {
    expect(driveTo(10, "normal").miles).toBeCloseTo(13);
    expect(driveTo(10, "heavy").minutes).toBeCloseTo(52);
    expect(driveTo(10, "light").minutes).toBeLessThan(driveTo(10, "normal").minutes);
  });
  it("compares only the extra distance with the nearest station", () => {
    const near = station("near", 1, 3299);
    const w = worthOver(station("far", 3, 2999), near, "regular", trip)!;
    expect(w.extraMiles).toBeCloseTo(5.2);
    expect(w.extraMinutes).toBeCloseTo(12.48);
    expect(worthOver(station("shut", 3, 2999, { status: "temporarily_closed" }), near, "regular", trip)).toBeNull();
    expect(worthOver(near, near, "regular", trip)).toBeNull();
    expect(worthOver(station("none", 2), near, "regular", trip)).toBeNull();
  });
  it("counts time in the total, so traffic can change the best value", () => {
    const list = [station("near", 1, 3299), station("far", 3, 2999)];
    expect(tripCost(list[0], "regular", trip)).toBeGreaterThan(tripCost(list[0], "regular", { ...trip, hourMills: 0 }));
    expect(pickBest(list, "regular", NOW, { ...trip, hourMills: 0 })?.station.id).toBe("far");
    expect(pickBest(list, "regular", NOW, { ...trip, traffic: "heavy" })?.station.id).toBe("near");
  });
  it.each([[0.4, "under 1 min"], [12.4, "12 min"], [60, "1 hr"], [95, "1 hr 35 min"]])("shows %d minutes", (m, text) => expect(formatMinutes(m)).toBe(text));
});

it("keeps time and traffic settings only when they make sense", () => {
  expect(parseSettings({ hourDollars: 0, traffic: "heavy" })).toMatchObject({ hourDollars: 0, traffic: "heavy" });
  expect(parseSettings({ hourDollars: -4, traffic: "jam" })).toMatchObject({ hourDollars: 20, traffic: "normal" });
});
