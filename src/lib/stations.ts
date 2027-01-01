import { getFreshness } from "./freshness";
import { RADIUS_OPTIONS, type FuelGrade, type RadiusMiles, type SortMode, type Station } from "./types";

export function withinRadius(stations: Station[], radiusMiles: number): Station[] {
  return stations.filter((s) => s.distanceMiles <= radiusMiles);
}

/** Smallest radius option that would show at least one station. */
export function radiusToReach(stations: Station[]): RadiusMiles | null {
  const nearest = Math.min(...stations.map((s) => s.distanceMiles));
  return RADIUS_OPTIONS.find((r) => nearest <= r) ?? null;
}

export interface Trip {
  gallons: number;
  mpg: number;
}

/** Cost in mills of filling up, plus gas for a straight-line round trip. Infinity without a price. */
export function tripCost(station: Station, grade: FuelGrade, { gallons, mpg }: Trip): number {
  const price = station.prices[grade]?.priceMills;
  return price === undefined ? Infinity : Math.round(price * (gallons + (2 * station.distanceMiles) / mpg));
}

export function sortStations(stations: Station[], grade: FuelGrade, sort: SortMode, trip?: Trip): Station[] {
  const byDistance = (a: Station, b: Station) =>
    a.distanceMiles - b.distanceMiles || a.id.localeCompare(b.id);
  if (sort === "distance") return [...stations].sort(byDistance);
  const cost = (s: Station) =>
    sort === "value" && trip ? tripCost(s, grade, trip) : (s.prices[grade]?.priceMills ?? Infinity);
  return [...stations].sort((a, b) => {
    const pa = cost(a);
    const pb = cost(b);
    return pa === pb ? byDistance(a, b) : pa - pb;
  });
}

export interface BestPick {
  station: Station;
  /** False when every price in range is outdated or undated, so the pick is weak. */
  isCurrent: boolean;
}

/**
 * The station to recommend: lowest price, or best value when a trip is given, among open stations whose price is at
 * most three days old. Falls back to older prices only when nothing else exists.
 */
export function pickBest(stations: Station[], grade: FuelGrade, now: number, trip?: Trip): BestPick | null {
  const priced = sortStations(stations, grade, trip ? "value" : "price", trip).filter(
    (s) => s.prices[grade] && s.status !== "temporarily_closed",
  );
  const current = priced.find((s) => {
    const { level } = getFreshness(s.prices[grade]!.observedAt, now);
    return level === "recent" || level === "aging";
  });
  if (current) return { station: current, isCurrent: true };
  return priced[0] ? { station: priced[0], isCurrent: false } : null;
}

/** Nearest open station selling this grade at a known price, for savings comparisons. */
export function nearestPriced(stations: Station[], grade: FuelGrade): Station | null {
  return (
    sortStations(stations, grade, "distance").find(
      (s) => s.prices[grade] && s.status !== "temporarily_closed",
    ) ?? null
  );
}

/** Combine two result sets, keeping one entry per station. Later results win. */
export function mergeStations(existing: Station[], incoming: Station[]): Station[] {
  return [...new Map([...existing, ...incoming].map((s) => [s.id, s])).values()];
}
