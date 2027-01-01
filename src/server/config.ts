import type { MapConfig } from "@/lib/map/types";
import type { DataMode } from "@/lib/types";
import { AppError } from "./errors";

const GOOGLE_PLACES = "https://places.googleapis.com";
const GOOGLE_GEOCODE = "https://geocode.googleapis.com";

export type Env = Record<string, string | undefined>;

export function getMode(env: Env = process.env): DataMode {
  const mode = env.DATA_MODE?.trim().toLowerCase();
  if (mode === "demo" || mode === "live") return mode;
  return env.GOOGLE_MAPS_API_KEY?.trim() ? "live" : "demo";
}

export const usesMockServer = (env: Env = process.env) =>
  getMode(env) === "live" && Boolean(env.GOOGLE_API_MOCK_URL?.trim());

/** Google's terms allow its content only on a Google map, so live mode never uses the open one. */
export function getMapConfig(env: Env = process.env): MapConfig {
  if (getMode(env) === "demo" || usesMockServer(env)) return { kind: "open" };
  const browserKey = env.GOOGLE_MAPS_BROWSER_KEY?.trim();
  return browserKey ? { kind: "google", browserKey } : { kind: "none" };
}

export interface GoogleConfig {
  apiKey: string;
  placesBase: string;
  geocodeBase: string;
  usageFile: string;
  limits: { nearby: Limit; geocode: Limit };
}
export interface Limit {
  daily: number;
  monthly: number;
}

export function getGoogleConfig(env: Env = process.env): GoogleConfig {
  const apiKey = env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) throw new AppError("not_configured");
  const mock = env.GOOGLE_API_MOCK_URL?.trim().replace(/\/$/, "");
  return {
    apiKey,
    placesBase: mock || GOOGLE_PLACES,
    geocodeBase: mock || GOOGLE_GEOCODE,
    usageFile: env.USAGE_FILE?.trim() || ".data/usage.json",
    limits: {
      nearby: { daily: count(env, "NEARBY_DAILY_LIMIT", 90), monthly: count(env, "NEARBY_MONTHLY_LIMIT", 900) },
      geocode: { daily: count(env, "GEOCODE_DAILY_LIMIT", 90), monthly: count(env, "GEOCODE_MONTHLY_LIMIT", 2000) },
    },
  };
}

export const getRateLimit = (env: Env = process.env) => count(env, "RATE_LIMIT_PER_MINUTE", 12);

/** A typo in a spending limit must stop live calls, not silently fall back to a default. */
function count(env: Env, name: string, fallback: number): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  if (!/^\d+$/.test(raw)) {
    console.error(`[config] ${name} must be a whole number`);
    throw new AppError("not_configured");
  }
  return Number(raw);
}
