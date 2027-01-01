export type FreshnessLevel = "recent" | "aging" | "outdated" | "unknown";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const RECENT_MAX_MS = DAY;
export const OUTDATED_AFTER_MS = 3 * DAY;

export interface Freshness {
  level: FreshnessLevel;
  label: string;
}

export function getFreshness(observedAt: string | null, now: number): Freshness {
  const observed = observedAt === null ? NaN : Date.parse(observedAt);
  const age = now - observed;
  // A timestamp well in the future is a bad timestamp, not a very fresh price.
  if (Number.isNaN(age) || age < -5 * MINUTE) {
    return { level: "unknown", label: "Update time unknown" };
  }
  if (age <= RECENT_MAX_MS) return { level: "recent", label: `Updated ${ago(age)}` };
  if (age <= OUTDATED_AFTER_MS) return { level: "aging", label: `Updated ${ago(age)}` };
  return { level: "outdated", label: `Outdated, ${ago(age)}` };
}

function ago(ms: number): string {
  if (ms < 2 * MINUTE) return "just now";
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)} min ago`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)} hr ago`;
  const days = Math.floor(ms / DAY);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}
