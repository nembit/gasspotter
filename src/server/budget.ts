import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import type { Limit } from "./config";
import { AppError } from "./errors";

export type Sku = "nearby" | "geocode";

const usageSchema = z.record(z.string(), z.number().int().nonnegative());

/** Google quotas and billing months roll over on Pacific time. */
export function pacificDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Counts calls before they are made and refuses once a limit is reached.
 * Any problem reading or writing the counter also refuses: an unknown count
 * must never turn into unlimited spending.
 *
 * Correct for one server process with a persistent disk. Running several
 * instances needs a shared atomic counter instead (see README).
 */
export class UsageBudget {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly file: string,
    private readonly limits: Record<Sku, Limit>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  reserve(sku: Sku): Promise<void> {
    const run = this.queue.then(() => this.reserveNow(sku));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async reserveNow(sku: Sku): Promise<void> {
    const day = pacificDate(this.now());
    const month = day.slice(0, 7);
    const dayKey = `${sku}:${day}`;
    const monthKey = `${sku}:${month}`;
    const limit = this.limits[sku];

    const usage = await this.load();
    const usedToday = usage[dayKey] ?? 0;
    const usedMonth = usage[monthKey] ?? 0;
    if (usedMonth >= limit.monthly) {
      throw new AppError(
        "budget_exhausted",
        "The app has used its search allowance for this month. It resets on the 1st.",
      );
    }
    if (usedToday >= limit.daily) {
      throw new AppError(
        "budget_exhausted",
        "The app has used its search allowance for today. It resets at midnight Pacific time.",
      );
    }

    // Keep only the current month so the file stays small.
    const next = Object.fromEntries(Object.entries(usage).filter(([k]) => k.includes(`:${month}`)));
    next[dayKey] = usedToday + 1;
    next[monthKey] = usedMonth + 1;
    await this.save(next);
    console.info(
      `[budget] ${sku}: ${usedToday + 1}/${limit.daily} today, ${usedMonth + 1}/${limit.monthly} this month`,
    );
  }

  private async load(): Promise<Record<string, number>> {
    try {
      return usageSchema.parse(JSON.parse(await readFile(this.file, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      console.error("[budget] usage counter is unreadable; live calls are blocked");
      throw new AppError("not_configured");
    }
  }

  private async save(usage: Record<string, number>): Promise<void> {
    try {
      await mkdir(dirname(this.file), { recursive: true });
      const temp = `${this.file}.tmp`;
      await writeFile(temp, JSON.stringify(usage, null, 2));
      await rename(temp, this.file);
    } catch {
      console.error("[budget] usage counter can't be saved; live calls are blocked");
      throw new AppError("not_configured");
    }
  }
}
