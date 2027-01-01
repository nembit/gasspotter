import { distanceMiles, type LatLng } from "./geo";
import { getFreshness } from "./freshness";
import type { FuelGrade, Station } from "./types";

/** Roads are longer than a straight line. 1.2 is a common rule of thumb for US highways. */
export const ROAD_FACTOR = 1.2;
/** Always arrive with at least this share of a tank. */
export const RESERVE = 0.1;
export const MAX_TRIP_MILES = 1500;
const MAX_OFF_ROUTE_MILES = 4;
const SEARCH_EVERY_MILES = 36;
/** What one more stop has to save to be worth making. */
const STOP_WORTH_MILLS = 3000;
/** The tank is counted in this many parts. */
const PARTS = 60;
const EARTH = 3958.7613;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Centers of the 25-mile searches that together cover the straight line between two places. */
export function searchCenters(from: LatLng, to: LatLng): LatLng[] {
  const n = Math.max(1, Math.ceil(distanceMiles(from, to) / SEARCH_EVERY_MILES));
  return Array.from({ length: n + 1 }, (_, i) => pointAlong(from, to, i / n));
}

function pointAlong(a: LatLng, b: LatLng, share: number): LatLng {
  const d = distanceMiles(a, b) / EARTH;
  if (d === 0) return a;
  const [wa, wb] = [Math.sin((1 - share) * d) / Math.sin(d), Math.sin(share * d) / Math.sin(d)];
  const x = wa * Math.cos(rad(a.lat)) * Math.cos(rad(a.lng)) + wb * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng));
  const y = wa * Math.cos(rad(a.lat)) * Math.sin(rad(a.lng)) + wb * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng));
  const z = wa * Math.sin(rad(a.lat)) + wb * Math.sin(rad(b.lat));
  return { lat: (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI, lng: (Math.atan2(y, x) * 180) / Math.PI };
}

/** How far along the line a point is, and how far to the side. Straight-line miles. */
export function placeOnLine(from: LatLng, to: LatLng, point: LatLng): { along: number; off: number } {
  const bearing = (a: LatLng, b: LatLng) => {
    const dLng = rad(b.lng - a.lng);
    return Math.atan2(
      Math.sin(dLng) * Math.cos(rad(b.lat)),
      Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLng),
    );
  };
  const d = distanceMiles(from, point) / EARTH;
  const turn = bearing(from, point) - bearing(from, to);
  const off = Math.asin(Math.sin(d) * Math.sin(turn));
  const along = Math.acos(Math.min(1, Math.cos(d) / Math.cos(off))) * Math.sign(Math.cos(turn));
  return { along: along * EARTH, off: Math.abs(off) * EARTH };
}

export interface RouteStation {
  station: Station;
  /** Estimated road miles from the start. */
  mile: number;
  /** Estimated road miles for leaving the route and coming back. */
  detour: number;
  priceMills: number;
}

/** Open stations near the line whose price is at most three days old, in driving order. */
export function stationsOnRoute(stations: Station[], from: LatLng, to: LatLng, grade: FuelGrade, now: number): RouteStation[] {
  const length = distanceMiles(from, to);
  return stations.flatMap((station): RouteStation[] => {
    const price = station.prices[grade];
    if (!price || station.status === "temporarily_closed") return [];
    const { level } = getFreshness(price.observedAt, now);
    if (level !== "recent" && level !== "aging") return [];
    const { along, off } = placeOnLine(from, to, station);
    if (along < 0 || along > length || off > MAX_OFF_ROUTE_MILES) return [];
    return [{ station, mile: along * ROAD_FACTOR, detour: 2 * off * ROAD_FACTOR, priceMills: price.priceMills }];
  }).sort((a, b) => a.mile - b.mile);
}

export interface FuelStop extends RouteStation {
  gallons: number;
  costMills: number;
  /** Shares of a full tank, from 0 to 1. */
  tankBefore: number;
  tankAfter: number;
}
export interface FuelPlan {
  stops: FuelStop[];
  gallons: number;
  costMills: number;
  /** What the same gallons would cost at the route's average price. */
  averageCostMills: number;
  tankAtEnd: number;
}

/**
 * The cheapest places to stop and how much to buy at each. Tries every sensible
 * combination (dynamic programming over stations and tank level), so it can choose to buy
 * a little where gas is dear and fill up where it is cheap. Null when the trip can't be
 * made without dropping below the reserve.
 */
export function planFuel(route: RouteStation[], { miles, mpg, tank, startShare }: {
  miles: number; mpg: number; tank: number; startShare: number;
}): FuelPlan | null {
  const gallonsPerPart = tank / PARTS;
  const partsAt = (mile: number) => Math.round(mile / mpg / gallonsPerPart);
  const reserve = Math.ceil(RESERVE * PARTS);
  const start = Math.floor(startShare * PARTS);
  const list = cheapestPerStretch(route, mpg);
  const n = list.length;
  const goal = partsAt(miles);
  const position = (i: number) => (i === n ? goal : Math.min(goal, partsAt(list[i].mile)));

  // best[i][g]: lowest cost to finish from station i arriving with g parts. leave[i][g]: level to drive away with.
  const best = Array.from({ length: n + 1 }, () => new Float64Array(PARTS + 1).fill(Infinity));
  const leave = Array.from({ length: n }, () => new Int16Array(PARTS + 1));
  best[n].fill(0);
  for (let i = n - 1; i >= 0; i--) {
    const used = position(i + 1) - position(i);
    const { priceMills, detour } = list[i];
    const stopping = STOP_WORTH_MILLS + (detour / mpg) * priceMills;
    for (let g = reserve; g <= PARTS; g++) {
      for (let h = g; h <= PARTS; h++) {
        if (h - used < reserve) continue;
        const cost = best[i + 1][h - used] + (h > g ? stopping + (h - g) * gallonsPerPart * priceMills : 0);
        if (cost < best[i][g] - 1e-6) {
          best[i][g] = cost;
          leave[i][g] = h;
        }
      }
    }
  }

  let level = start - position(0);
  if (level < reserve || !Number.isFinite(best[0][level])) return null;
  const stops: FuelStop[] = [];
  for (let i = 0; i < n; i++) {
    const after = leave[i][level];
    if (after > level) {
      const gallons = (after - level) * gallonsPerPart;
      stops.push({ ...list[i], gallons, costMills: Math.round(gallons * list[i].priceMills), tankBefore: level / PARTS, tankAfter: after / PARTS });
    }
    level = after - (position(i + 1) - position(i));
  }
  const gallons = stops.reduce((sum, s) => sum + s.gallons, 0);
  const average = route.reduce((sum, r) => sum + r.priceMills, 0) / Math.max(1, route.length);
  return {
    stops, gallons,
    costMills: stops.reduce((sum, s) => sum + s.costMills, 0),
    averageCostMills: Math.round(gallons * average),
    tankAtEnd: level / PARTS,
  };
}

/** Keeps the best station in every five miles, which is all a plan could ever need. */
function cheapestPerStretch(route: RouteStation[], mpg: number): RouteStation[] {
  const cost = (r: RouteStation) => r.priceMills * (12 + r.detour / mpg);
  const best = new Map<number, RouteStation>();
  for (const r of route) {
    const stretch = Math.floor(r.mile / 5);
    const current = best.get(stretch);
    if (!current || cost(r) < cost(current)) best.set(stretch, r);
  }
  return [...best.values()].sort((a, b) => a.mile - b.mile);
}

/** The whole trip in Google Maps, which takes at most nine stops in a link. */
export function routeUrl(from: string, to: string, stops: LatLng[]): string {
  const params = new URLSearchParams({ api: "1", travelmode: "driving", origin: from, destination: to });
  if (stops.length > 0) params.set("waypoints", stops.slice(0, 9).map((s) => `${s.lat},${s.lng}`).join("|"));
  return `https://www.google.com/maps/dir/?${params}`;
}
