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

export function sortStations(stations: Station[], grade: FuelGrade, sort: SortMode): Station[] {
  const byDistance = (a: Station, b: Station) =>
    a.distanceMiles - b.distanceMiles || a.id.localeCompare(b.id);
  if (sort === "distance") return [...stations].sort(byDistance);
  return [...stations].sort((a, b) => {
    const pa = a.prices[grade]?.priceMills ?? Infinity;
    const pb = b.prices[grade]?.priceMills ?? Infinity;
    return pa === pb ? byDistance(a, b) : pa - pb;
  });
}

export interface BestPick {
  station: Station;
  /** False when every price in range is outdated or undated, so the pick is weak. */
  isCurrent: boolean;
}

/**
 * The station to recommend: lowest price among open stations whose price is at
 * most three days old. Falls back to older prices only when nothing else exists.
 */
export function pickBest(stations: Station[], grade: FuelGrade, now: number): BestPick | null {
  const priced = sortStations(stations, grade, "price").filter(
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
