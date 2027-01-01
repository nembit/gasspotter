import type { FuelGrade, Station } from "./types";

/** Local roads run about 30% longer than a straight line. Short trips wander more than long ones. */
export const LOCAL_ROAD_FACTOR = 1.3;

export const TRAFFIC = ["light", "normal", "heavy"] as const;
export type Traffic = (typeof TRAFFIC)[number];
/** Typical door-to-door speeds on city and suburban streets, lights included. */
const MPH: Record<Traffic, number> = { light: 35, normal: 25, heavy: 15 };

/** What the driver brings to the question. */
export interface Trip {
  gallons: number;
  mpg: number;
  traffic: Traffic;
  /** What an hour of the driver's time is worth, in mills. Zero leaves time out. */
  hourMills: number;
}

/** Estimated one-way drive. */
export function driveTo(straightMiles: number, traffic: Traffic): { miles: number; minutes: number } {
  const miles = straightMiles * LOCAL_ROAD_FACTOR;
  return { miles, minutes: (miles / MPH[traffic]) * 60 };
}

/** Full cost in mills of filling up there: the gas bought, the gas burned going there and back, and the time. */
export function tripCost(station: Station, grade: FuelGrade, { gallons, mpg, traffic, hourMills }: Trip): number {
  const price = station.prices[grade]?.priceMills;
  if (price === undefined) return Infinity;
  const { miles, minutes } = driveTo(station.distanceMiles, traffic);
  return Math.round(price * (gallons + (2 * miles) / mpg) + (2 * minutes * hourMills) / 60);
}

export type Verdict = "worth" | "close" | "not";

export interface Worth {
  /** Saved on the gas itself. Negative when it costs more. */
  pumpMills: number;
  /** Gas burned on the extra driving. */
  fuelMills: number;
  /** Money really saved: the two above together. */
  cashMills: number;
  timeMills: number;
  /** Money saved minus what the time is worth. This decides the verdict. */
  netMills: number;
  extraMiles: number;
  extraMinutes: number;
  /** Money saved per hour of extra driving. Null when there's no real extra time or no saving. */
  perHourMills: number | null;
  verdict: Verdict;
}

/** Within a dollar either way, the estimate is too rough to call. */
const CLOSE_MILLS = 1000;

/** The formula: saving at the pump − gas for the extra miles − value of the extra minutes. */
export function weighDrive({ referenceMills, priceMills, gallons, mpg, extraMiles, extraMinutes, hourMills }: {
  referenceMills: number; priceMills: number; gallons: number; mpg: number;
  /** For the whole trip, there and back. */
  extraMiles: number; extraMinutes: number; hourMills: number;
}): Worth {
  const pumpMills = Math.round(gallons * (referenceMills - priceMills));
  const fuelMills = Math.round((extraMiles / mpg) * referenceMills);
  const cashMills = pumpMills - fuelMills;
  const timeMills = Math.round((extraMinutes / 60) * hourMills);
  const netMills = cashMills - timeMills;
  return {
    pumpMills, fuelMills, cashMills, timeMills, netMills, extraMiles, extraMinutes,
    perHourMills: extraMinutes >= 1 && cashMills > 0 ? Math.round((cashMills / extraMinutes) * 60) : null,
    // Money saved for no real extra driving is always worth it, however little.
    verdict: cashMills <= 0 || netMills <= -CLOSE_MILLS ? "not" : netMills >= CLOSE_MILLS || extraMinutes < 1 ? "worth" : "close",
  };
}

/** Compares a station with the one the driver would otherwise use. Null when they're the same, either has no price, or it's closed. */
export function worthOver(station: Station, reference: Station | null, grade: FuelGrade, trip: Trip): Worth | null {
  const price = station.prices[grade];
  const other = reference?.prices[grade];
  if (!price || !other || !reference || reference.id === station.id || station.status === "temporarily_closed") return null;
  const extra = extraDrive(station, reference, trip.traffic);
  return weighDrive({ ...trip, ...extra, referenceMills: other.priceMills, priceMills: price.priceMills });
}

/** Extra driving there and back, compared with the nearer station. */
export function extraDrive(station: Station, reference: Station, traffic: Traffic): { extraMiles: number; extraMinutes: number } {
  const { miles, minutes } = driveTo(Math.max(0, station.distanceMiles - reference.distanceMiles), traffic);
  return { extraMiles: 2 * miles, extraMinutes: 2 * minutes };
}

export const formatMinutes = (minutes: number) => {
  const n = Math.round(minutes);
  if (n < 1) return "under 1 min";
  return n < 60 ? `${n} min` : `${Math.floor(n / 60)} hr${n % 60 ? ` ${n % 60} min` : ""}`;
};
