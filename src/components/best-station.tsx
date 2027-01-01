import { Navigation } from "lucide-react";
import { googleDirectionsUrl } from "@/lib/directions";
import { formatMiles } from "@/lib/geo";
import { formatDollars } from "@/lib/price";
import { tripCost, type BestPick, type Trip } from "@/lib/stations";
import { GRADE_LABELS, type FuelGrade } from "@/lib/types";
import { Freshness } from "./freshness";
import { Price } from "./price";

/** The answer most people came for, drawn as a highway guide sign. */
export function BestStation({ pick, grade, now, trip, onDetails }: {
  pick: BestPick;
  grade: FuelGrade;
  now: number;
  /** Set when ranking by value instead of price alone. */
  trip: Trip | null;
  onDetails: () => void;
}) {
  const { station, isCurrent } = pick;
  const price = station.prices[grade]!;
  return (
    <section aria-labelledby="best-heading" className="sign px-5 py-4">
      <h2 id="best-heading" className="text-sm font-medium">
        {trip ? `Best value for ${trip.gallons} gallons of ${GRADE_LABELS[grade].toLowerCase()}` : `Lowest ${GRADE_LABELS[grade].toLowerCase()} price`}
        {isCurrent ? "" : ", but it may be old"}
      </h2>
      <div className="mt-1 flex items-center gap-4">
        <Price mills={price.priceMills} className="shrink-0 text-[3.5rem]" />
        <div className="min-w-0">
          <h3 className="line-clamp-2 leading-tight font-semibold">{station.name}</h3>
          <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm">
            <span>{formatMiles(station.distanceMiles)}</span>
            <Freshness observedAt={price.observedAt} now={now} onSign short />
          </p>
          {trip && <p className="text-sm font-medium">{formatDollars(tripCost(station, grade, trip))} with the drive</p>}
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <a
          href={googleDirectionsUrl(station)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-sign-ink px-4 font-semibold text-sign"
        >
          <Navigation className="size-4.5" aria-hidden="true" />
          Directions
        </a>
        <button type="button" onClick={onDetails} className="min-h-11 rounded-xl border-2 border-sign-ink px-4 font-semibold">
          Details
        </button>
      </div>
    </section>
  );
}
