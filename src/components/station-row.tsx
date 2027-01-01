"use client";
import { IdCard, Navigation, NotebookPen, Star, Tag, Target, Users } from "lucide-react";
import { isMembersOnly } from "@/lib/discounts";
import { directionsUrl } from "@/lib/directions";
import { versusAverage } from "@/lib/filters";
import { formatMiles } from "@/lib/geo";
import { formatDollars, formatPrice } from "@/lib/price";
import type { FuelGrade, Station } from "@/lib/types";
import { useNotes, useSettings } from "@/lib/user-data";
import type { Worth } from "@/lib/worth";
import { Freshness } from "./freshness";
import { Price } from "./price";
import { buttonStyle } from "./ui/button";
import { WorthLine } from "./worth-it";

export function StationRow({ station, grade, now, saved, average, tripMills, worth, onDetails }: {
  station: Station;
  grade: FuelGrade;
  now: number;
  saved: boolean;
  /** Average price around here, when there are enough stations for one. */
  average: number | null;
  /** Total for the fill-up including the drive and time, when ranking by value. */
  tripMills: number | null;
  /** Compared with the nearest station. Null for the nearest itself, or without a price. */
  worth: Worth | null;
  onDetails: () => void;
}) {
  const [{ targetMills, mapApp }] = useSettings();
  const [notes] = useNotes();
  const note = notes[station.id];
  const price = station.prices[grade];
  const standing = price && average !== null ? versusAverage(price.priceMills, average) : null;
  const onTarget = price && grade === "regular" && targetMills !== null && price.priceMills <= targetMills;
  const report = station.reports?.[grade];
  const fromDrivers = price?.source === "community";
  return (
    <li className="relative flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-page/60 sm:gap-5 sm:px-5">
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
            {saved && (
              <>
                <Star className="ml-1.5 inline size-4 fill-current align-[-0.125em] text-accent" aria-hidden="true" />
                <span className="sr-only">, saved</span>
              </>
            )}
          </button>
        </h3>
        {station.address && <p className="truncate text-sm text-muted">{station.address}</p>}
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm">
          <span>{formatMiles(station.distanceMiles)}</span>
          {price && <Freshness observedAt={price.observedAt} now={now} short />}
          {station.status === "temporarily_closed" && <span className="font-medium text-warn">Temporarily closed</span>}
        </p>
        {worth && <div className="mt-1"><WorthLine worth={worth} /></div>}
        {station.discountMills !== undefined && price && (
          <p className="flex items-center gap-1 text-sm text-accent">
            <Tag className="size-3.5 shrink-0" aria-hidden="true" />
            Includes your {station.discountMills / 10}¢ off
          </p>
        )}
        {isMembersOnly(station.name) && (
          <p className="flex items-center gap-1 text-sm text-muted">
            <IdCard className="size-3.5 shrink-0" aria-hidden="true" />
            Usually members only
          </p>
        )}
        {standing && <p className="text-sm text-muted">{standing}</p>}
        {onTarget && (
          <p className="flex items-center gap-1 text-sm font-medium text-accent">
            <Target className="size-3.5 shrink-0" aria-hidden="true" />
            At your target
          </p>
        )}
        {note && (
          <p className="flex items-center gap-1 text-sm text-muted">
            <NotebookPen className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{note}</span>
          </p>
        )}
        {tripMills !== null && Number.isFinite(tripMills) && (
          <p className="text-sm font-medium">{formatDollars(tripMills)} all in</p>
        )}
        {report && (fromDrivers || report.priceMills !== price?.priceMills) && (
          <p className="flex items-center gap-1 text-sm text-accent">
            <Users className="size-3.5 shrink-0" aria-hidden="true" />
            {fromDrivers ? `From ${report.reporters} drivers` : `${report.mine ? "You" : "Driver"} reported ${formatPrice(report.priceMills)}`}
          </p>
        )}
      </div>
      <a
        href={directionsUrl(mapApp, station)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Directions to ${station.name}`}
        className={buttonStyle("secondary", "relative size-12 shrink-0 px-0 text-accent")}
      >
        <Navigation className="size-5" aria-hidden="true" />
      </a>
    </li>
  );
}
