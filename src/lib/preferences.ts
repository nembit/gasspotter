import { FUEL_GRADES, RADIUS_OPTIONS, type FuelGrade, type RadiusMiles, type SortMode } from "./types";

export interface Preferences {
  grade: FuelGrade;
  radius: RadiusMiles;
  sort: SortMode;
  gallons: number;
  mpg: number;
}

export const DEFAULT_PREFERENCES: Preferences = { grade: "regular", radius: 5, sort: "price", gallons: 12, mpg: 27 };

export function parsePreferences(raw: unknown): Preferences {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_PREFERENCES;
  const number = (v: unknown, fallback: number) => (typeof v === "number" && v > 0 && v < 1000 ? v : fallback);
  return {
    grade: FUEL_GRADES.find((g) => g === r.grade) ?? d.grade,
    radius: RADIUS_OPTIONS.find((m) => m === r.radius) ?? d.radius,
    sort: r.sort === "distance" ? "distance" : d.sort,
    gallons: number(r.gallons, d.gallons),
    mpg: number(r.mpg, d.mpg),
  };
}

export const NO_RECENTS: string[] = [];

export function parseRecents(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string" && x.length <= 120).slice(0, 3) : [];
}
