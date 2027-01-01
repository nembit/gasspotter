import { KEYS } from "@/lib/backup";
import { withBase } from "@/lib/base-path";
import { applyReport, REPORT_LIFETIME_MS, summarizeReports, type StoredReport } from "@/lib/reports";
import { FUEL_GRADES, type CommunityReport, type FuelGrade, type SearchRequest, type SearchResult } from "@/lib/types";
import { AppError } from "@/server/errors";
import { createDemoProvider } from "@/server/providers/demo";
import { searchStations } from "@/server/search";
import { loadZips } from "./zipcodes";

/** What the server's API does in demo mode, done in the browser. Loaded on the first search. */
const provider = createDemoProvider();
const REPORTS = KEYS.demoReports;
const DEVICE = "this-browser";

let ready: Promise<void> | undefined;
const loadPlaces = () =>
  (ready ??= fetch(withBase("/vendor/zips.txt"))
    .then((response) => (response.ok ? response.text() : Promise.reject(new Error("No place table"))))
    .then(loadZips)
    .catch((error) => {
      ready = undefined; // so that trying again can work
      throw error;
    }));

export async function search(request: SearchRequest): Promise<SearchResult> {
  try {
    await loadPlaces();
  } catch {
    throw { code: "offline", message: "Can’t load the place list. Check your connection, then try again." };
  }
  try {
    const result = await searchStations(request, provider, { mode: "demo", usingMockServer: false });
    const reports = readReports();
    return {
      ...result,
      stations: result.stations.map((station) =>
        FUEL_GRADES.reduce((current, grade) => {
          const own = reports.filter((r) => r.stationId === station.id && r.grade === grade);
          const summary = own.length > 0 && summarizeReports(own, DEVICE, Date.now());
          return summary ? applyReport(current, grade, summary) : current;
        }, station),
      ),
    };
  } catch (error) {
    throw error instanceof AppError ? { code: error.code, message: error.message } : error;
  }
}

/** With no server to share it, a report here is only ever seen by the person who made it. */
export async function report(stationId: string, grade: FuelGrade, priceMills: number): Promise<CommunityReport> {
  const now = Date.now();
  const kept = readReports().filter((r) => now - r.at <= REPORT_LIFETIME_MS && !(r.stationId === stationId && r.grade === grade));
  const mine: StoredReport = { stationId, grade, priceMills, device: DEVICE, at: now };
  try {
    localStorage.setItem(REPORTS, JSON.stringify([...kept, mine].slice(-200)));
  } catch {
    // Still shown until the next search.
  }
  return summarizeReports([mine], DEVICE, now)!;
}

function readReports(): StoredReport[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(REPORTS) ?? "[]");
    return Array.isArray(raw) ? raw.filter((r) => typeof r?.priceMills === "number" && typeof r.at === "number") : [];
  } catch {
    return [];
  }
}
