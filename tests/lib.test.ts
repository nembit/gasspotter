import { describe, expect, it } from "vitest";
import { appleDirectionsUrl, googleDirectionsUrl } from "@/lib/directions";
import { getFreshness } from "@/lib/freshness";
import { distanceMiles, formatMiles } from "@/lib/geo";
import { pickLabels } from "@/lib/map/labels";
import { DEFAULT_PREFERENCES, parsePreferences, parseRecents } from "@/lib/preferences";
import { formatDollars, formatPrice, splitPrice } from "@/lib/price";
import { netSavings } from "@/lib/savings";
import { mergeStations, nearestPriced, pickBest, radiusToReach, sortStations, withinRadius } from "@/lib/stations";
import { hoursAgo, NOW, price, station } from "./helpers";

const ids = (list: { id: string }[]) => list.map((s) => s.id);

describe("prices", () => {
  it("separates the tenth of a cent", () => {
    expect(splitPrice(3299)).toEqual({ main: "$3.29", tenth: "9" });
    expect(splitPrice(3050)).toEqual({ main: "$3.05", tenth: null });
  });
  it("formats without rounding the pump price", () => {
    expect(formatPrice(2999)).toBe("$2.999");
    expect(formatPrice(3300)).toBe("$3.30");
  });
  it("formats dollar totals, including negatives and zero", () => {
    expect(formatDollars(3710)).toBe("$3.71");
    expect(formatDollars(-420)).toBe("−$0.42");
    expect(formatDollars(-2)).toBe("$0.00");
  });
});

describe("distance", () => {
  it("matches a known distance (New York to Los Angeles, about 2,446 mi)", () => {
    expect(distanceMiles({ lat: 40.7128, lng: -74.006 }, { lat: 34.0522, lng: -118.2437 })).toBeCloseTo(2445.6, 0);
  });
  it("is zero for the same point and readable when short", () => {
    expect(distanceMiles({ lat: 40, lng: -73 }, { lat: 40, lng: -73 })).toBe(0);
    expect(formatMiles(0.02)).toBe("under 0.1 mi");
    expect(formatMiles(3.14)).toBe("3.1 mi");
    expect(formatMiles(18.6)).toBe("19 mi");
  });
});

describe("freshness", () => {
  it.each([
    [hoursAgo(0.5), "recent"], [hoursAgo(24), "recent"], [hoursAgo(25), "aging"],
    [hoursAgo(72), "aging"], [hoursAgo(73), "outdated"], [null, "unknown"], ["nonsense", "unknown"],
    [hoursAgo(-2), "unknown"],
  ])("%s is %s", (at, level) => expect(getFreshness(at, NOW).level).toBe(level));
});

describe("ranking", () => {
  const list = [station("far-cheap", 9, 2899), station("none", 0.5), station("near", 1, 3199), station("mid", 3, 2999)];

  it("sorts by price with unpriced stations last", () => {
    expect(ids(sortStations(list, "regular", "price"))).toEqual(["far-cheap", "mid", "near", "none"]);
  });
  it("sorts by distance and keeps unpriced stations", () => {
    expect(ids(sortStations(list, "regular", "distance"))).toEqual(["none", "near", "mid", "far-cheap"]);
  });
  it("breaks price ties by distance and does not mutate its input", () => {
    const tied = [station("b", 2, 3000), station("a", 1, 3000)];
    expect(ids(sortStations(tied, "regular", "price"))).toEqual(["a", "b"]);
    expect(ids(tied)).toEqual(["b", "a"]);
  });
  it("filters by radius and finds the smallest radius with a result", () => {
    expect(ids(withinRadius(list, 3))).toEqual(["none", "near", "mid"]);
    expect(radiusToReach([station("x", 3.2)])).toBe(5);
    expect(radiusToReach([])).toBeNull();
  });
  it("never borrows another grade's price", () => {
    expect(pickBest(list, "diesel", NOW)).toBeNull();
  });
  it("does not recommend outdated, undated or closed stations over a current one", () => {
    const pick = pickBest([
      station("old", 1, price("regular", 2500, hoursAgo(100))),
      station("undated", 1, price("regular", 2550, null)),
      station("closed", 1, 2600, { status: "temporarily_closed" }),
      station("current", 1, 3100),
    ], "regular", NOW);
    expect(pick).toMatchObject({ station: { id: "current" }, isCurrent: true });
  });
  it("flags the pick when only old prices exist", () => {
    expect(pickBest([station("old", 1, price("regular", 2500, hoursAgo(100)))], "regular", NOW)?.isCurrent).toBe(false);
  });
  it("finds the nearest priced station and merges without duplicates", () => {
    expect(nearestPriced(list, "regular")?.id).toBe("near");
    const merged = mergeStations([station("a", 1, 3000), station("b", 2)], [station("a", 1, 2900), station("c", 3)]);
    expect(ids(merged)).toEqual(["a", "b", "c"]);
    expect(merged[0].prices.regular?.priceMills).toBe(2900);
  });
});

describe("net savings", () => {
  it("matches the worked example in the project brief", () => {
    const r = netSavings({ referenceMills: 3290, priceMills: 2990, gallons: 15, extraMiles: 6, mpg: 25 })!;
    expect([r.grossMills, r.extraFuelMills, r.netMills].map(formatDollars)).toEqual(["$4.50", "$0.79", "$3.71"]);
  });
  it("can be negative, and refuses impossible inputs", () => {
    expect(netSavings({ referenceMills: 3290, priceMills: 3280, gallons: 10, extraMiles: 20, mpg: 20 })!.netMills).toBeLessThan(0);
    expect(netSavings({ referenceMills: 3290, priceMills: 3280, gallons: 10, extraMiles: 20, mpg: 0 })).toBeNull();
  });
});

describe("directions", () => {
  it("uses the place ID when there is one and coordinates otherwise", () => {
    const live = new URL(googleDirectionsUrl(station("x", 1, 3000, { providerPlaceId: "abc", name: "A & B" })));
    expect(live.searchParams.get("destination_place_id")).toBe("abc");
    expect(live.searchParams.get("destination")).toBe("A & B, 1 Test St");
    expect(new URL(googleDirectionsUrl(station("x", 1))).searchParams.get("destination")).toBe("40,-73");
    expect(appleDirectionsUrl(station("x", 1))).toContain("daddr=40%2C-73");
  });
});

describe("stored preferences", () => {
  it("replaces anything invalid with defaults", () => {
    expect(parsePreferences({ grade: "rocket", radius: 3, sort: "ads", gallons: -1, mpg: "x" })).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences({ grade: "diesel", radius: 10, sort: "distance" })).toMatchObject({ grade: "diesel", radius: 10, sort: "distance" });
    expect(parseRecents(["a", 5, "b", "c", "d"])).toEqual(["a", "b", "c"]);
  });
});

describe("map price tags", () => {
  it("keeps earlier tags and drops any that would overlap them", () => {
    const at = (id: string, x: number, y: number) => ({ id, x, y });
    expect([...pickLabels([at("best", 100, 100), at("under", 120, 110), at("beside", 180, 100), at("below", 100, 150)])]).toEqual(["best", "beside", "below"]);
    expect(pickLabels([]).size).toBe(0);
  });
});
