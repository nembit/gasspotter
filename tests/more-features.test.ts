import { describe, expect, it } from "vitest";
import { applyDiscounts, discountFor, isMembersOnly, parseDiscounts } from "@/lib/discounts";
import { parseExpenses, costsSince } from "@/lib/expenses";
import { mpgDrop, priceTrend, toCsv, type FillUp } from "@/lib/fill-ups";
import { applyFilters, NO_FILTERS } from "@/lib/filters";
import { distanceMiles } from "@/lib/geo";
import { importLog, withoutDuplicates } from "@/lib/import-log";
import { placeOnLine, planFuel, routeUrl, searchCenters, stationsOnRoute, type RouteStation } from "@/lib/route-plan";
import { formatDollars } from "@/lib/price";
import { pickBest } from "@/lib/stations";
import { hoursAgo, NOW, price, station } from "./helpers";

describe("discounts", () => {
  const cards = [{ id: "a", match: "sams club", centsOff: 5 }, { id: "b", match: "Sam", centsOff: 10 }, { id: "c", match: "Shell", centsOff: 3.5 }];
  it("matches loosely and uses only the biggest", () => {
    expect(discountFor("Sam’s Club Fuel", cards)).toBe(100);
    expect(discountFor("SHELL #42", cards)).toBe(35);
    expect(discountFor("Mobil", cards)).toBe(0);
    expect(discountFor("Mobil", [{ id: "x", match: "--", centsOff: 9 }])).toBe(0);
  });
  it("can change which station is best, without touching the original", () => {
    const list = [station("a", 1, 3099, { name: "Mobil" }), station("b", 1, 3120, { name: "Shell" })];
    const mine = applyDiscounts(list, cards);
    expect(pickBest(mine, "regular", NOW)!.station).toMatchObject({ id: "b", discountMills: 35, prices: { regular: { priceMills: 3085 } } });
    expect(list[1].prices.regular!.priceMills).toBe(3120);
    expect(mine[0]).toBe(list[0]);
  });
  it("drops damaged entries", () => {
    expect(parseDiscounts([{ id: "a", match: "x", centsOff: 5 }, { id: "a", match: "Shell", centsOff: -5 }, null, cards[0]])).toEqual([cards[0]]);
  });
  it("spots and hides warehouse clubs", () => {
    expect(["Costco Gasoline", "Sam's Club", "BJ’s Wholesale Club", "Shell"].map(isMembersOnly)).toEqual([true, true, true, false]);
    const list = [station("a", 1, 3000, { name: "Costco" }), station("b", 1, 3100)];
    expect(applyFilters(list, "regular", { ...NO_FILTERS, hideClubs: true }, "", [], NOW).map((s) => s.id)).toEqual(["b"]);
  });
});

describe("expenses", () => {
  const e = (kind: string, amountMills: number, date = "2027-02-01") => ({ id: kind, vehicleId: null, date, kind, amountMills, note: "" });
  it("adds up what came after a day, biggest first", () => {
    const list = parseExpenses([e("tolls", 5000), e("insurance", 900_000), e("parking", 7000, "2026-12-31"), e("rocket", 1), e("other", -4)]);
    expect(list).toHaveLength(3);
    expect(costsSince(list, 100_000, "2026-12-31")).toEqual({
      total: 1_005_000,
      rows: [{ name: "Insurance", mills: 900_000 }, { name: "Gas", mills: 100_000 }, { name: "Tolls", mills: 5000 }],
    });
  });
});

describe("importing a log", () => {
  const read = (text: string) => importLog(text, (name) => (name === "Civic" ? "car" : null), "regular");
  it("reads back this app's own spreadsheet", () => {
    const f: FillUp = { id: "1", vehicleId: "car", date: "2026-12-30", gallons: 10.5, priceMills: 3199, grade: "premium", odometer: 51234, full: false, place: '=A, "B"' };
    const back = read(toCsv([f], () => "Civic"))!;
    expect(back.skipped).toBe(0);
    expect({ ...back.fillUps[0], id: "1" }).toEqual(f);
  });
  it("reads Fuelly's columns", () => {
    const r = read("car_name,model,mpg,odometer,miles,gallons,price,city_percentage,fuelup_date,date_added,tags,notes,missed_fuelup,partial_fuelup\nCivic,Civic,31,12000,300,9.7,3.459,50,2026-11-02,2026-11-02,,Shell,0,1\n")!;
    expect(r.fillUps).toEqual([{ date: "2026-11-02", vehicleId: "car", gallons: 9.7, priceMills: 3459, grade: "regular", odometer: 12000, full: false, place: "Shell" }]);
  });
  it("converts liters and kilometers, finds the table below other sections, and works out a price from the total", () => {
    const r = read('"## Vehicle"\n"Name","Description"\n"Golf",""\n"## Log"\n"Data","Odo (km)","Fuel (litres)","Full","Price (optional)"\n"2026-10-01 08:30","16093.44","37.854","1","32.00"\n"## Categories"\n"1","Service"\n')!;
    expect(r).toEqual({ skipped: 0, fillUps: [{ date: "2026-10-01", vehicleId: null, gallons: 10, priceMills: 3200, grade: "regular", odometer: 10000, full: true, place: "" }] });
  });
  it("handles US dates, semicolons and decimal commas, and counts bad rows", () => {
    const r = read("Date;Gallons;Total\n3/7/2026;10,5;31,50\n31/12/2026;10;30\n\n")!;
    expect(r.skipped).toBe(1);
    expect(r.fillUps[0]).toMatchObject({ date: "2026-03-07", gallons: 10.5, priceMills: 3000 });
  });
  it("refuses other files and ignores repeats", () => {
    expect(read("a,b\n1,2")).toBeNull();
    expect(read("")).toBeNull();
    const rows = read("Date,Gallons,Price\n2026-01-01,10,3\n2026-01-01,10,3\n2026-01-09,10,3")!.fillUps;
    expect(withoutDuplicates(rows, [])).toHaveLength(2);
    expect(withoutDuplicates(rows, rows)).toHaveLength(0);
  });
});

it("separates thousands in dollar amounts", () => expect(formatDollars(1_240_500)).toBe("$1,240.50"));

describe("trends", () => {
  const points = (...values: number[]) => values.map((value, i) => ({ id: String(i), date: "2027-01-01", value }));
  it("flags only a clear MPG drop after enough tanks", () => {
    expect(mpgDrop(points(30, 30, 30, 24))).toBe(20);
    expect(mpgDrop(points(30, 30, 30, 28))).toBeNull();
    expect(mpgDrop(points(30, 30, 20))).toBeNull();
  });
  it("follows the fuel bought most", () => {
    const f = (id: string, date: string, grade: FillUp["grade"]) => ({ id, date, grade, gallons: 1, priceMills: 3000, odometer: null, full: true, place: "", vehicleId: null });
    expect(priceTrend([f("c", "2027-01-03", "diesel"), f("a", "2027-01-01", "diesel"), f("b", "2027-01-02", "regular")])).toMatchObject({ grade: "diesel", points: [{ id: "a" }, { id: "c" }] });
    expect(priceTrend([])).toBeNull();
  });
});

describe("route planning", () => {
  const A = { lat: 40, lng: -100 };
  const B = { lat: 40, lng: -96 };
  it("covers the line without gaps and measures positions on it", () => {
    const centers = searchCenters(A, B);
    for (let i = 1; i < centers.length; i++) expect(distanceMiles(centers[i - 1], centers[i])).toBeLessThan(36.1);
    expect(distanceMiles(centers.at(-1)!, B)).toBeLessThan(0.01);
    const middle = placeOnLine(A, B, centers[3]);
    expect(middle.off).toBeLessThan(0.01);
    expect(middle.along).toBeCloseTo(distanceMiles(A, centers[3]), 3);
    expect(placeOnLine(A, B, { lat: 40, lng: -101 }).along).toBeLessThan(0);
  });
  it("keeps only open, nearby, fresh stations", () => {
    const [, at] = searchCenters(A, B);
    const s = (id: string, extra = {}, p = price("regular", 3000)) => station(id, 0, p, { ...at, ...extra });
    const found = stationsOnRoute(
      [s("ok"), s("closed", { status: "temporarily_closed" }), s("far", { lat: 41 }), s("old", {}, price("regular", 3000, hoursAgo(200))), s("behind", { lng: -101, lat: 40 })],
      A, B, "regular", NOW,
    );
    expect(found.map((r) => r.station.id)).toEqual(["ok"]);
  });

  const at = (mile: number, priceMills: number): RouteStation => ({ station: station(String(mile), 0), mile, detour: 0, priceMills });
  const car = { mpg: 30, tank: 10, startShare: 0.5 }; // 300 miles a tank, 120 usable at the start
  const where = (route: RouteStation[], miles: number, extra = {}) => planFuel(route, { miles, ...car, ...extra })?.stops.map((s) => s.mile);

  it("doesn't stop when it doesn't have to", () => {
    expect(planFuel([at(50, 3000)], { miles: 100, ...car })).toMatchObject({ stops: [], costMills: 0 });
  });
  it("skips an expensive station for a cheaper one in reach", () => {
    expect(where([at(40, 3900), at(110, 3000)], 250)).toEqual([110]);
  });
  it("fills up where it's cheap before an expensive stretch", () => {
    expect(where([at(50, 2800), at(200, 4500)], 300)).toEqual([50]);
  });
  it("buys a little to reach somewhere much cheaper", () => {
    const plan = planFuel([at(100, 4500), at(160, 2800)], { miles: 400, ...car })!;
    expect(plan.stops.map((s) => s.mile)).toEqual([100, 160]);
    expect(plan.stops[0].gallons).toBeLessThan(2.5);
  });
  it("doesn't add a stop to save pennies", () => {
    expect(where([at(50, 3000), at(100, 2990)], 250)).toHaveLength(1);
  });
  it("never drops below the reserve or over a full tank, and accounts for every gallon", () => {
    const route = Array.from({ length: 40 }, (_, i) => at(i * 25 + 10, 2800 + ((i * 7919) % 900)));
    const plan = planFuel(route, { miles: 1000, ...car })!;
    for (const s of plan.stops) {
      expect(s.tankBefore).toBeGreaterThanOrEqual(0.1);
      expect(s.tankAfter).toBeLessThanOrEqual(1);
    }
    expect(plan.tankAtEnd).toBeGreaterThanOrEqual(0.1);
    expect(5 + plan.gallons - plan.tankAtEnd * 10).toBeCloseTo(1000 / 30, 0);
    expect(plan.costMills).toBeLessThan(plan.averageCostMills);
  });
  it("says so when a gap is too long", () => {
    expect(planFuel([at(130, 3000)], { miles: 400, ...car })).toBeNull();
    expect(planFuel([], { miles: 400, ...car })).toBeNull();
    expect(planFuel([at(10, 3000), at(400, 3000)], { miles: 500, ...car })).toBeNull();
  });
  it("links the whole trip", () => {
    const url = new URL(routeUrl("A, TX", "B & C", [A, B]));
    expect(url.searchParams.get("destination")).toBe("B & C");
    expect(url.searchParams.get("waypoints")).toBe("40,-100|40,-96");
  });
});
