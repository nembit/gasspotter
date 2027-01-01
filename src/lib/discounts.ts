import type { FuelGrade, Station } from "./types";

/** Money off per gallon the driver gets at some stations, from a loyalty card or a membership. */
export interface Discount {
  id: string;
  /** Applies to every station whose name contains this. */
  match: string;
  centsOff: number;
}

export const NO_DISCOUNTS: Discount[] = [];
const MAX_CENTS = 200;

export function parseDiscounts(raw: unknown): Discount[] {
  return (Array.isArray(raw) ? raw : []).flatMap((v): Discount[] => {
    const r = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    return typeof r.id === "string" && typeof r.match === "string" && r.match.trim().length >= 2 && r.match.length <= 40 &&
      typeof r.centsOff === "number" && r.centsOff > 0 && r.centsOff <= MAX_CENTS
      ? [{ id: r.id, match: r.match, centsOff: r.centsOff }]
      : [];
  }).slice(0, 30);
}

/** Ignores case, spaces and punctuation, so "sams club" finds "Sam's Club". */
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** The biggest discount that fits, in mills. Cards at the same station rarely add up. */
export function discountFor(name: string, discounts: Discount[]): number {
  const station = plain(name);
  return Math.max(0, ...discounts.filter((d) => plain(d.match) && station.includes(plain(d.match))).map((d) => Math.round(d.centsOff * 10)));
}

/** Lowers prices to what this driver pays, so every ranking, map tag and total agrees. */
export function applyDiscounts(stations: Station[], discounts: Discount[]): Station[] {
  if (discounts.length === 0) return stations;
  return stations.map((station) => {
    const discountMills = discountFor(station.name, discounts);
    if (discountMills === 0) return station;
    const prices = Object.fromEntries(
      Object.entries(station.prices).map(([grade, p]) => [grade, { ...p, priceMills: Math.max(0, p.priceMills - discountMills) }]),
    ) as Partial<Record<FuelGrade, Station["prices"]["regular"]>> as Station["prices"];
    return { ...station, prices, discountMills };
  });
}

const CLUBS = ["costco", "samsclub", "bjswholesale", "bjsgas", "fuelclub"];
/** Warehouse clubs usually sell gas only to their members. Judged by name, so it can miss some. */
export const isMembersOnly = (name: string) => CLUBS.some((club) => plain(name).includes(club));
