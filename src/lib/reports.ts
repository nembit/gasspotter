import type { CommunityReport, FuelGrade, Station } from "./types";

/** Reports older than this no longer count. */
export const REPORT_LIFETIME_MS = 24 * 3_600_000;
/** Separate devices that must agree before a report replaces the listed price. */
export const CONFIRMATIONS_NEEDED = 2;
/** Prices this close (a cent) count as agreeing. */
const AGREEMENT_MILLS = 10;
const MIN_MILLS = 1000;
const MAX_MILLS = 15_000;

export interface StoredReport {
  stationId: string;
  grade: FuelGrade;
  priceMills: number;
  /** Random ID from a cookie. Not linked to a person, IP address or location. */
  device: string;
  at: number;
}

export const isPlausiblePrice = (mills: number) => Number.isInteger(mills) && mills >= MIN_MILLS && mills <= MAX_MILLS;

/**
 * Reads what someone types off a sign. "3.19" and "319" mean $3.199, because US
 * prices nearly always end in nine tenths; a third decimal is taken as typed.
 */
export function parseReportedPrice(text: string): number | null {
  const clean = text.trim().replace(/^\$/, "").replace(",", ".");
  const match = /^(\d{1,2})\.(\d{2})(\d?)$/.exec(clean) ?? /^(\d)(\d{2})(\d?)$/.exec(clean);
  if (!match) return null;
  const mills = Number(match[1]) * 1000 + Number(match[2]) * 10 + Number(match[3] || 9);
  return isPlausiblePrice(mills) ? mills : null;
}

/**
 * Boils one station and grade's reports down to the price most devices agree on.
 * Each device counts once, with its latest report.
 */
export function summarizeReports(reports: StoredReport[], device: string | null, now: number): CommunityReport | null {
  const latest = new Map<string, StoredReport>();
  for (const r of reports) {
    if (now - r.at > REPORT_LIFETIME_MS) continue;
    const previous = latest.get(r.device);
    if (!previous || r.at >= previous.at) latest.set(r.device, r);
  }
  const all = [...latest.values()].sort((a, b) => b.at - a.at);
  const groups = all.map((lead) => all.filter((r) => Math.abs(r.priceMills - lead.priceMills) <= AGREEMENT_MILLS));
  // Ties go to the newest report, because the sort above puts it first.
  const top = groups.reduce<StoredReport[]>((best, g) => (g.length > best.length ? g : best), []);
  if (top.length === 0) return null;

  const rival = Math.max(0, ...groups.filter((g) => !g.some((r) => top.includes(r))).map((g) => g.length));
  return {
    priceMills: top[0].priceMills,
    reportedAt: new Date(top[0].at).toISOString(),
    reporters: top.length,
    confirmed: top.length >= CONFIRMATIONS_NEEDED && top.length > rival,
    mine: top.some((r) => r.device === device),
  };
}

/**
 * Adds a report to a station. Only a confirmed report that is newer than the
 * listed price replaces it; anything else is shown beside it.
 */
export function applyReport(station: Station, grade: FuelGrade, report: CommunityReport): Station {
  const listed = station.prices[grade];
  const listedAt = listed?.observedAt ? Date.parse(listed.observedAt) : 0;
  const replaces = report.confirmed && Date.parse(report.reportedAt) > listedAt;
  return {
    ...station,
    reports: { ...station.reports, [grade]: report },
    prices: replaces
      ? {
          ...station.prices,
          [grade]: {
            grade,
            priceMills: report.priceMills,
            currency: "USD",
            unit: "gallon",
            paymentType: "unknown",
            source: "community",
            observedAt: report.reportedAt,
            ingestedAt: report.reportedAt,
            verification: "community_confirmed",
            retention: "unrestricted",
          },
        }
      : station.prices,
  };
}
