import { Navigation } from "lucide-react";
import { googleDirectionsUrl } from "@/lib/directions";
import { formatMiles } from "@/lib/geo";
import type { FuelGrade, Station } from "@/lib/types";
import { Freshness } from "./freshness";
import { Price } from "./price";

export function StationRow({ station, grade, now, onDetails }: {
  station: Station;
  grade: FuelGrade;
  now: number;
  onDetails: () => void;
}) {
  const price = station.prices[grade];
  return (
    <li className="relative flex items-center gap-3.5 px-4 py-3.5 hover:bg-page/60 sm:gap-5 sm:px-5">
      <div className="w-[5.5rem] shrink-0">
        {price ? (
          <Price mills={price.priceMills} className="text-[2.25rem]" />
        ) : (
          <span className="block text-sm leading-tight text-muted">Price unavailable</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="leading-snug font-semibold">
          {/* The ::after stretches this button over the whole row. */}
          <button type="button" onClick={onDetails} className="text-left after:absolute after:inset-0">
            {station.name}
          </button>
        </h3>
        {station.address && <p className="truncate text-sm text-muted">{station.address}</p>}
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm">
          <span>{formatMiles(station.distanceMiles)}</span>
          {price && <Freshness observedAt={price.observedAt} now={now} short />}
          {station.status === "temporarily_closed" && <span className="font-medium text-warn">Temporarily closed</span>}
        </p>
      </div>
      <a
        href={googleDirectionsUrl(station)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Directions to ${station.name}`}
        className="relative grid size-11 shrink-0 place-items-center rounded-xl bg-control text-accent"
      >
        <Navigation className="size-5" aria-hidden="true" />
      </a>
    </li>
  );
}
