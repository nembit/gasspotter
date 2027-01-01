import type { AreaPrices } from "@/lib/filters";
import { formatPrice } from "@/lib/price";
import { GRADE_LABELS, type FuelGrade } from "@/lib/types";
import { CARD } from "./ui/card";

/** Every station's price on one line, so it's clear how good the best one is. */
export function AreaPricesStrip({ area, grade, bestId }: { area: AreaPrices; grade: FuelGrade; bestId: string | null }) {
  const { low, high, average, prices } = area;
  const at = (mills: number) => (high === low ? 50 : ((mills - low) / (high - low)) * 100);
  return (
    <section className={`${CARD} p-4`} aria-labelledby="area-heading">
      <h2 id="area-heading" className="flex items-baseline justify-between gap-3 font-semibold">
        {GRADE_LABELS[grade]} around here
        <span className="text-sm font-medium text-muted tabular-nums">Average {formatPrice(average)}</span>
      </h2>
      <div className="relative mx-2 my-3 h-6" aria-hidden="true">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-control" />
        <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-muted" style={{ left: `${at(average)}%` }} />
        {prices.map((p) => (
          <span
            key={p.id}
            className={`absolute top-1/2 -translate-1/2 rounded-full ${p.id === bestId ? "z-10 size-4 bg-accent ring-2 ring-surface" : "size-2.5 bg-muted/60"}`}
            style={{ left: `${at(p.mills)}%` }}
          />
        ))}
      </div>
      <p className="flex justify-between text-sm text-muted tabular-nums">
        <span><span className="sr-only">From </span>{formatPrice(low)}</span>
        <span><span className="sr-only"> to </span>{formatPrice(high)}</span>
      </p>
    </section>
  );
}
