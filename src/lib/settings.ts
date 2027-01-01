import { isPlausiblePrice } from "./reports";
import { TRAFFIC, type Traffic } from "./worth";

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const MAP_APPS = ["google", "apple", "waze"] as const;
export type MapApp = (typeof MAP_APPS)[number];
export const MAP_APP_NAMES: Record<MapApp, string> = { google: "Google Maps", apple: "Apple Maps", waze: "Waze" };

export interface Settings {
  theme: Theme;
  mapApp: MapApp;
  /** Regular price the driver is waiting for. */
  targetMills: number | null;
  /** Monthly gas budget in whole dollars. */
  budget: number | null;
  /** What an hour of driving is worth to them, in dollars. Zero leaves time out. */
  hourDollars: number;
  traffic: Traffic;
}

export const DEFAULT_SETTINGS: Settings = { theme: "system", mapApp: "google", targetMills: null, budget: null, hourDollars: 20, traffic: "normal" };

export function parseSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    theme: THEMES.find((t) => t === r.theme) ?? "system",
    mapApp: MAP_APPS.find((m) => m === r.mapApp) ?? "google",
    targetMills: typeof r.targetMills === "number" && isPlausiblePrice(r.targetMills) ? r.targetMills : null,
    budget: typeof r.budget === "number" && r.budget > 0 && r.budget < 100_000 ? r.budget : null,
    hourDollars: typeof r.hourDollars === "number" && r.hourDollars >= 0 && r.hourDollars < 1000 ? r.hourDollars : DEFAULT_SETTINGS.hourDollars,
    traffic: TRAFFIC.find((t) => t === r.traffic) ?? "normal",
  };
}

/** A named shortcut to a search, such as Home. */
export interface Place {
  id: string;
  name: string;
  query: string;
}
export const NO_PLACES: Place[] = [];

export function parsePlaces(raw: unknown): Place[] {
  return (Array.isArray(raw) ? raw : []).flatMap((v): Place[] => {
    const r = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const ok = (t: unknown, max: number): t is string => typeof t === "string" && t.length > 0 && t.length <= max;
    return ok(r.id, 60) && ok(r.name, 30) && ok(r.query, 120) ? [{ id: r.id, name: r.name, query: r.query }] : [];
  }).slice(0, 12);
}

/** The driver's own notes, by station ID. */
export const NO_NOTES: Record<string, string> = {};
export function parseNotes(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string" && e[1].length <= 300).slice(0, 500),
  );
}
