import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import { applyReport, REPORT_LIFETIME_MS, summarizeReports, type StoredReport } from "@/lib/reports";
import { FUEL_GRADES, type CommunityReport, type FuelGrade, type Station } from "@/lib/types";
import { getMode, usesMockServer, type Env } from "./config";
import { AppError } from "./errors";

const MAX_REPORTS = 20_000;
const fileSchema = z.array(
  z.object({
    stationId: z.string(),
    grade: z.enum(FUEL_GRADES),
    priceMills: z.number().int(),
    device: z.string(),
    at: z.number(),
  }),
);

/**
 * Driver reports in a JSON file. Holds only what drivers told us plus a station ID
 * (Google allows storing place IDs), never Google's names, locations or prices.
 *
 * Correct for one server process, like UsageBudget. Swap for a database to grow.
 */
export class ReportStore {
  private reports: StoredReport[] | undefined;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly file: string, private readonly now: () => number = Date.now) {}

  /** Saves a report, replacing this device's earlier one for the same station and grade. */
  add(report: Omit<StoredReport, "at">): Promise<CommunityReport> {
    const run = this.queue.then(async () => {
      const now = this.now();
      const kept = (await this.load()).filter(
        (r) =>
          now - r.at <= REPORT_LIFETIME_MS &&
          !(r.device === report.device && r.stationId === report.stationId && r.grade === report.grade),
      );
      const next = [...kept, { ...report, at: now }].slice(-MAX_REPORTS);
      await this.save(next);
      this.reports = next;
      const same = next.filter((r) => r.stationId === report.stationId && r.grade === report.grade);
      return summarizeReports(same, report.device, now)!;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** Adds current reports to search results. Searches still work if the file can't be read. */
  async attach(stations: Station[], device: string | null): Promise<Station[]> {
    const all = await this.load().catch(() => []);
    if (all.length === 0) return stations;
    const groups = new Map<string, StoredReport[]>();
    for (const r of all) {
      const key = `${r.grade}|${r.stationId}`;
      const group = groups.get(key);
      if (group) group.push(r);
      else groups.set(key, [r]);
    }
    const now = this.now();
    return stations.map((station) =>
      FUEL_GRADES.reduce((current, grade: FuelGrade) => {
        const summary = summarizeReports(groups.get(`${grade}|${station.id}`) ?? [], device, now);
        return summary ? applyReport(current, grade, summary) : current;
      }, station),
    );
  }

  private async load(): Promise<StoredReport[]> {
    if (this.reports) return this.reports;
    try {
      return (this.reports = fileSchema.parse(JSON.parse(await readFile(this.file, "utf8"))));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return (this.reports = []);
      // Leave the damaged file alone so it can be recovered by hand.
      console.error("[reports] report file is unreadable; reporting is paused");
      throw new AppError("reports_unavailable");
    }
  }

  private async save(reports: StoredReport[]): Promise<void> {
    try {
      await mkdir(dirname(this.file), { recursive: true });
      const temp = `${this.file}.tmp`;
      await writeFile(temp, JSON.stringify(reports));
      await rename(temp, this.file);
    } catch {
      console.error("[reports] report file can't be saved");
      throw new AppError("reports_unavailable");
    }
  }
}

// On globalThis because Next.js may load this module separately for each route.
const shared = globalThis as { gasReportStores?: Map<string, ReportStore> };

/** Demo, mock and live reports never mix. */
export function getReportStore(env: Env = process.env): ReportStore {
  const kind = usesMockServer(env) ? "mock" : getMode(env);
  const file = join(env.REPORTS_DIR?.trim() || ".data", `reports-${kind}.json`);
  const stores = (shared.gasReportStores ??= new Map());
  let store = stores.get(file);
  if (!store) stores.set(file, (store = new ReportStore(file)));
  return store;
}
