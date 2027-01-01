import { isMembersOnly } from "./discounts";
import { getFreshness } from "./freshness";
import { isPlausiblePrice } from "./reports";
import type { FuelGrade, Station } from "./types";

export interface Filters {
  hideOld: boolean;
  hideUnpriced: boolean;
  hideClosed: boolean;
  hideClubs: boolean;
  maxMills: number | null;
}

export const NO_FILTERS: Filters = { hideOld: false, hideUnpriced: false, hideClosed: false, hideClubs: false, maxMills: null };

export function parseFilters(raw: unknown): Filters {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    hideOld: r.hideOld === true,
    hideUnpriced: r.hideUnpriced === true,
    hideClosed: r.hideClosed === true,
    hideClubs: r.hideClubs === true,
    maxMills: typeof r.maxMills === "number" && isPlausiblePrice(r.maxMills) ? r.maxMills : null,
  };
}

export const countFilters = (f: Filters, name: string) =>
  Number(f.hideOld) + Number(f.hideUnpriced) + Number(f.hideClosed) + Number(f.hideClubs) + Number(f.maxMills !== null) + Number(name.trim() !== "");

/** A price limit also drops stations without a price, since they can't be known to meet it. */
export function applyFilters(stations: Station[], grade: FuelGrade, f: Filters, name: string, hidden: string[], now: number): Station[] {
  const wanted = name.trim().toLowerCase();
  return stations.filter((s) => {
    const price = s.prices[grade];
    if (hidden.includes(s.id)) return false;
    if (wanted && !`${s.name} ${s.address ?? ""}`.toLowerCase().includes(wanted)) return false;
    if (f.hideClosed && s.status === "temporarily_closed") return false;
    if (f.hideClubs && isMembersOnly(s.name)) return false;
    if (f.hideUnpriced && !price) return false;
    if (f.maxMills !== null && !(price && price.priceMills <= f.maxMills)) return false;
    if (f.hideOld && price) {
      const { level } = getFreshness(price.observedAt, now);
      if (level === "outdated" || level === "unknown") return false;
    }
    return true;
  });
}

export interface AreaPrices {
  low: number;
  average: number;
  high: number;
  prices: { id: string; mills: number }[];
}

/** Spread of reasonably fresh prices. Null under three, where an average would mislead. */
export function areaPrices(stations: Station[], grade: FuelGrade, now: number): AreaPrices | null {
  const prices = stations.flatMap((s) => {
    const p = s.prices[grade];
    if (!p || s.status === "temporarily_closed") return [];
    const { level } = getFreshness(p.observedAt, now);
    return level === "recent" || level === "aging" ? [{ id: s.id, mills: p.priceMills }] : [];
  });
  if (prices.length < 3) return null;
  const all = prices.map((p) => p.mills);
  return {
    low: Math.min(...all),
    high: Math.max(...all),
    average: Math.round(all.reduce((a, b) => a + b, 0) / all.length),
    prices,
  };
}

/** "12¢ below average", or null when it is within a cent. */
export function versusAverage(mills: number, average: number): string | null {
  const cents = Math.round((mills - average) / 10);
  return Math.abs(cents) < 1 ? null : `${Math.abs(cents)}¢ ${cents < 0 ? "below" : "above"} average`;
}
