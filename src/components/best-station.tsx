import { Navigation } from "lucide-react";
import { googleDirectionsUrl } from "@/lib/directions";
import { formatMiles } from "@/lib/geo";
import type { BestPick } from "@/lib/stations";
import { GRADE_LABELS, type FuelGrade } from "@/lib/types";
import { Freshness } from "./freshness";
import { Price } from "./price";

/** The answer most people came for, drawn as a highway guide sign. */
export function BestStation({ pick, grade, now, onDetails }: {
  pick: BestPick;
  grade: FuelGrade;
  now: number;
  onDetails: () => void;
}) {
  const { station, isCurrent } = pick;
  const price = station.prices[grade]!;
  return (
    <section aria-labelledby="best-heading" className="sign p-5 sm:p-7">
      <h2 id="best-heading" className="font-medium">
        Lowest {GRADE_LABELS[grade].toLowerCase()} price{isCurrent ? "" : ", but it may be old"}
      </h2>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 max-w-full">
          <Price mills={price.priceMills} className="block text-[5.25rem] sm:text-[6.5rem]" />
          <h3 className="mt-3 text-xl font-semibold text-balance">{station.name}</h3>
          {station.address && <p className="mt-0.5">{station.address}</p>}
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            <span>{formatMiles(station.distanceMiles)} away</span>
            <Freshness observedAt={price.observedAt} now={now} onSign />
          </p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <a
            href={googleDirectionsUrl(station)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-sign-ink px-5 font-semibold text-sign"
          >
            <Navigation className="size-4.5" aria-hidden="true" />
            Directions
          </a>
          <button
            type="button"
            onClick={onDetails}
            className="min-h-12 rounded-xl border-2 border-sign-ink px-5 font-semibold"
          >
            Details
          </button>
        </div>
      </div>
    </section>
  );
}
