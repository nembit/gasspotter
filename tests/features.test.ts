import { describe, expect, it } from "vitest";
import { createBackup, KEYS, readBackup } from "@/lib/backup";
import { cashOrCredit, compareCars, forBudget, tripFuel } from "@/lib/calculators";
import { addDays, daysBetween, isDate, monthGrid, shiftMonth } from "@/lib/dates";
import { directionsUrl } from "@/lib/directions";
import { applyFilters, areaPrices, countFilters, NO_FILTERS, parseFilters, versusAverage } from "@/lib/filters";
import { costOf, fillUpStats, parseFillUps, toCsv, type FillUp } from "@/lib/fill-ups";
import { milesUntilDue, parseGarage, parseService } from "@/lib/garage";
import { DEFAULT_SETTINGS, parseNotes, parsePlaces, parseSettings } from "@/lib/settings";
import { hoursAgo, NOW, price, station } from "./helpers";

const fill = (id: string, date: string, gallons: number, odometer: number | null, extra: Partial<FillUp> = {}): FillUp => ({
  id, date, gallons, odometer, priceMills: 3000, grade: "regular", full: true, place: "", vehicleId: "car", ...extra,
});

describe("dates", () => {
  it("moves across months, years and leap days", () => {
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(daysBetween("2027-03-01", "2027-04-01")).toBe(31); // across a daylight saving change
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2027-12", 1)).toBe("2028-01");
  });
  it("lays a month out from Sunday", () => {
    const grid = monthGrid("2027-01"); // starts on a Friday
    expect(grid.slice(0, 6)).toEqual([null, null, null, null, null, "2027-01-01"]);
    expect(grid.at(-1)).toBe("2027-01-31");
  });
  it.each(["2027-02-30", "2027-1-1", "", null, "2027-13-01"])("rejects %j", (d) => expect(isDate(d)).toBe(false));
});

describe("fill-up stats", () => {
  it("measures MPG between full tanks, counting partial fills in between", () => {
    const s = fillUpStats([
      fill("a", "2026-12-01", 10, 1000),
      fill("b", "2026-12-08", 4, null, { full: false }),
      fill("c", "2026-12-15", 6, 1300),
    ], "2027-01-01");
    expect(s.mpg).toBe(30);
    expect([...s.mpgById]).toEqual([["c", 30]]);
    expect(s.costPerMileMills).toBe(100);
    expect(s.latestOdometer).toBe(1300);
  });
  it("never mixes two vehicles' odometers", () => {
    const s = fillUpStats([fill("a", "2026-12-01", 10, 1000), fill("b", "2026-12-02", 10, 90_000, { vehicleId: "truck" })], "2027-01-01");
    expect(s.mpg).toBeNull();
  });
  it("skips a pair whose odometer goes backward", () => {
    expect(fillUpStats([fill("a", "2026-12-01", 10, 2000), fill("b", "2026-12-02", 10, 1000)], "2027-01-01").mpg).toBeNull();
  });
  it("adds up months, including empty ones", () => {
    const s = fillUpStats([fill("a", "2027-01-01", 10, null), fill("b", "2026-11-30", 5, null)], "2027-01-01");
    expect(s.months.map((m) => m.spent)).toEqual([0, 0, 0, 15_000, 0, 30_000]);
    expect(s.averagePriceMills).toBe(3000);
  });
  it("predicts the next one only from three or more", () => {
    const three = [fill("a", "2026-12-01", 9, null), fill("b", "2026-12-11", 9, null), fill("c", "2026-12-21", 9, null)];
    expect(fillUpStats(three, "2026-12-22").nextExpected).toBe("2026-12-31");
    expect(fillUpStats(three.slice(1), "2026-12-22").nextExpected).toBeNull();
  });
  it("handles an empty log", () => {
    expect(fillUpStats([], "2027-01-01")).toMatchObject({ mpg: null, averagePriceMills: null, nextExpected: null, latestOdometer: null });
  });
});

describe("spreadsheet export", () => {
  it("quotes commas and defuses formulas", () => {
    const csv = toCsv([fill("a", "2027-01-01", 10, 5000, { place: "=HYPERLINK(1)" }), fill("b", "2026-12-31", 1, null, { place: 'Joe\'s "Gas", Inc' })], () => "Civic");
    const [, first, second] = csv.split("\r\n");
    expect(first).toBe("2027-01-01,Civic,'=HYPERLINK(1),Regular,10,3.000,30.00,5000,Yes");
    expect(second).toContain('"Joe\'s ""Gas"", Inc"');
  });
});

describe("calculators", () => {
  it("prices a round trip and its stops", () => {
    const t = tripFuel({ miles: 300, roundTrip: true, mpg: 30, priceMills: 3000, people: 4, tank: 10 });
    expect(t).toMatchObject({ distance: 600, gallons: 20, cost: 60_000, perPerson: 15_000, stops: 2 });
    expect(tripFuel({ miles: 10, roundTrip: false, mpg: 30, priceMills: 3000, people: 1, tank: 10 }).stops).toBe(0);
  });
  it("weighs card rewards against a cash discount", () => {
    expect(cashOrCredit({ cashMills: 3000, creditMills: 3100, rewardPercent: 0, gallons: 10 }).cheaper).toBe("cash");
    expect(cashOrCredit({ cashMills: 3000, creditMills: 3050, rewardPercent: 5, gallons: 10 }).cheaper).toBe("credit");
    expect(cashOrCredit({ cashMills: 3000, creditMills: 3000, rewardPercent: 0, gallons: 10 }).cheaper).toBe("same");
  });
  it("compares cars and budgets", () => {
    expect(compareCars({ mpgA: 20, mpgB: 40, milesPerYear: 12_000, priceMills: 3000 })).toEqual({ a: 1_800_000, b: 900_000, difference: 900_000 });
    expect(forBudget({ dollars: 30, priceMills: 3000, mpg: 25, tank: 20 })).toEqual({ gallons: 10, miles: 250, tankShare: 0.5 });
    expect(forBudget({ dollars: 300, priceMills: 3000, mpg: 25, tank: 20 }).tankShare).toBe(1);
  });
});

describe("filters", () => {
  const list = [
    station("new", 1, 3100), station("old", 2, price("regular", 2900, hoursAgo(100))), station("none", 3),
    station("closed", 4, 3000, { status: "temporarily_closed" }), station("main", 5, 3300, { address: "9 Main St" }),
  ];
  const ids = (f: Partial<typeof NO_FILTERS>, name = "", hidden: string[] = []) =>
    applyFilters(list, "regular", { ...NO_FILTERS, ...f }, name, hidden, NOW).map((s) => s.id);
  it("keeps everything by default", () => expect(ids({})).toHaveLength(5));
  it("applies each one", () => {
    expect(ids({ hideOld: true })).not.toContain("old");
    expect(ids({ hideOld: true })).toContain("none"); // no price is a separate choice
    expect(ids({ hideUnpriced: true })).not.toContain("none");
    expect(ids({ hideClosed: true })).not.toContain("closed");
    expect(ids({ maxMills: 3000 })).toEqual(["old", "closed"]);
    expect(ids({}, " MAIN ")).toEqual(["main"]);
    expect(ids({}, "", ["new"])).not.toContain("new");
  });
  it("counts active ones and ignores bad stored values", () => {
    expect(countFilters({ ...NO_FILTERS, hideOld: true, maxMills: 3000 }, " ")).toBe(2);
    expect(parseFilters({ hideOld: "yes", maxMills: 5 })).toEqual(NO_FILTERS);
  });
  it("averages only fresh, open stations, and needs three", () => {
    expect(areaPrices(list, "regular", NOW)).toBeNull();
    expect(areaPrices([...list, station("x", 1, 3200)], "regular", NOW)).toMatchObject({ low: 3100, high: 3300, average: 3200 });
  });
  it("describes a price against the average", () => {
    expect(versusAverage(3080, 3200)).toBe("12¢ below average");
    expect(versusAverage(3300, 3200)).toBe("10¢ above average");
    expect(versusAverage(3203, 3200)).toBeNull();
  });
});

describe("stored data", () => {
  it("drops broken entries but keeps good ones", () => {
    const good = fill("a", "2027-01-01", 10, 100);
    expect(parseFillUps([good, { ...good, date: "nope" }, { ...good, gallons: -1 }, { ...good, priceMills: 1 }, null, 5])).toEqual([good]);
    expect(costOf(good)).toBe(30_000);
    const car = { id: "c", name: "Civic", mpg: 30, tank: 12, grade: "regular" };
    expect(parseGarage({ vehicles: [car, { ...car, mpg: 0 }], activeId: "gone" })).toEqual({ vehicles: [car], activeId: "c" });
    expect(parseGarage("x")).toEqual({ vehicles: [], activeId: null });
    expect(parsePlaces([{ id: "1", name: "Home", query: "10701" }, { id: "2", name: "", query: "x" }])).toHaveLength(1);
    expect(parseNotes({ a: "ok", b: 5 })).toEqual({ a: "ok" });
    expect(parseSettings({ theme: "neon", mapApp: "waze", budget: -5, targetMills: 3000 })).toEqual({ ...DEFAULT_SETTINGS, mapApp: "waze", targetMills: 3000 });
  });
  it("counts miles to the next service", () => {
    const [item] = parseService([{ id: "1", name: "Oil", everyMiles: 5000, lastMiles: 1000, vehicleId: null }]);
    expect(milesUntilDue(item, 5500)).toBe(500);
    expect(milesUntilDue(item, 6500)).toBe(-500);
    expect(milesUntilDue(item, null)).toBeNull();
  });
});

describe("backups", () => {
  it("restores exactly what was saved", () => {
    const stored: Record<string, string> = { [KEYS.recents]: '["10701"]', [KEYS.settings]: '{"theme":"dark"}' };
    const file = createBackup((key) => stored[key] ?? null, NOW);
    expect(Object.fromEntries(readBackup(file)!)).toEqual(stored);
  });
  it("refuses other files and ignores unknown keys", () => {
    for (const bad of ["", "{}", "[]", "null", '{"format":"other","data":{}}']) expect(readBackup(bad)).toBeNull();
    expect(readBackup('{"format":"gas-backup","data":{"someone-elses-key":1}}')).toEqual([]);
  });
});

it("links directions to the chosen map app", () => {
  const s = station("a", 1);
  expect(directionsUrl("waze", s)).toBe("https://waze.com/ul?ll=40%2C-73&navigate=yes");
  expect(directionsUrl("apple", s)).toMatch(/^https:\/\/maps\.apple\.com/);
  expect(directionsUrl("google", s)).toMatch(/^https:\/\/www\.google\.com/);
});
