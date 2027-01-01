"use client";
import { Navigation } from "lucide-react";
import { isMembersOnly } from "@/lib/discounts";
import { directionsUrl } from "@/lib/directions";
import { formatMiles } from "@/lib/geo";
import { formatDollars } from "@/lib/price";
import type { BestPick } from "@/lib/stations";
import { GRADE_LABELS, type FuelGrade } from "@/lib/types";
import { useSettings } from "@/lib/user-data";
import { tripCost, type Trip, type Worth } from "@/lib/worth";
import { Freshness } from "./freshness";
import { Price } from "./price";
import { Button, buttonStyle } from "./ui/button";
import { WorthLine } from "./worth-it";

/** The answer most people came for, drawn as a highway guide sign. */
export function BestStation({ pick, grade, now, trip, worth, onDetails }: {
  pick: BestPick;
  grade: FuelGrade;
  now: number;
  /** Set when ranking by value instead of price alone. */
  trip: Trip | null;
  /** Compared with the nearest station. Null when this is the nearest. */
  worth: Worth | null;
  onDetails: () => void;
}) {
  const [{ mapApp }] = useSettings();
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
          {(station.discountMills !== undefined || isMembersOnly(station.name)) && (
            <p className="text-sm font-medium">
              {[station.discountMills !== undefined && `Includes your ${station.discountMills / 10}¢ off`, isMembersOnly(station.name) && "Usually members only"].filter(Boolean).join(". ")}
            </p>
          )}
          {trip && <p className="text-sm font-medium">{formatDollars(tripCost(station, grade, trip))} all in</p>}
        </div>
      </div>
      {worth && <div className="mt-2"><WorthLine worth={worth} onSign /></div>}
      <div className="mt-3 flex gap-2">
        <a href={directionsUrl(mapApp, station)} target="_blank" rel="noopener noreferrer" className={buttonStyle("sign", "flex-1")}>
          <Navigation className="size-5" aria-hidden="true" />
          Directions
        </a>
        <Button variant="signOutline" onClick={onDetails}>Details</Button>
      </div>
    </section>
  );
}
