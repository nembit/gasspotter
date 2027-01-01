"use client";
import { X } from "lucide-react";
import { directionsUrl } from "@/lib/directions";
import { formatMiles } from "@/lib/geo";
import { formatDollars } from "@/lib/price";
import { FUEL_GRADES, GRADE_LABELS, type FuelGrade, type Station } from "@/lib/types";
import { useSettings } from "@/lib/user-data";
import { driveTo, formatMinutes, tripCost, type Trip } from "@/lib/worth";
import { Freshness } from "./freshness";
import { Price } from "./price";
import { buttonStyle, IconButton } from "./ui/button";
import { Modal } from "./ui/modal";

/** Two or three stations side by side. The lowest figure in each row is highlighted. */
export function CompareDialog({ stations, grade, trip, now, onRemove, onClose }: {
  stations: Station[];
  grade: FuelGrade;
  trip: Trip;
  now: number;
  onRemove: (id: string) => void;
  onClose: () => void;
}) {
  const [{ mapApp }] = useSettings();
  /** Nothing is "lowest" until there are two figures to compare. */
  const lowest = (values: (number | undefined)[]) => {
    const known = values.filter((v): v is number => v !== undefined && Number.isFinite(v));
    return known.length > 1 ? Math.min(...known) : null;
  };
  const totals = stations.map((s) => tripCost(s, grade, trip));
  const bestTotal = lowest(totals);
  const nearest = lowest(stations.map((s) => s.distanceMiles));
  const mark = (isBest: boolean) => (isBest ? "font-semibold text-accent" : "");
  const cell = "px-2 py-3 text-center align-middle first:pl-0 first:text-left last:pr-0";

  return (
    <Modal title="Compare stations" wide onClose={onClose}>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse">
          <caption className="sr-only">Prices and distance for each station</caption>
          <thead>
            <tr className="align-top">
              <td className="w-20 sm:w-28" />
              {stations.map((s) => (
                <th key={s.id} scope="col" className="px-2 pb-3 font-semibold last:pr-0">
                  <IconButton label={`Remove ${s.name}`} variant="quiet" className="mx-auto flex" onClick={() => onRemove(s.id)}>
                    <X className="size-5" aria-hidden="true" />
                  </IconButton>
                  <span className="line-clamp-3 leading-tight">{s.name}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line border-y border-line">
            {FUEL_GRADES.map((g) => {
              const low = lowest(stations.map((s) => s.prices[g]?.priceMills));
              return (
                <tr key={g}>
                  <th scope="row" className={`${cell} text-sm ${g === grade ? "font-semibold" : "font-normal text-muted"}`}>{GRADE_LABELS[g]}</th>
                  {stations.map((s) => {
                    const p = s.prices[g];
                    return (
                      <td key={s.id} className={cell}>
                        {p ? <Price mills={p.priceMills} className={`text-2xl ${mark(p.priceMills === low)}`} /> : <span className="text-sm text-muted">No price</span>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            <tr>
              <th scope="row" className={`${cell} text-sm font-normal text-muted`}>Distance</th>
              {stations.map((s) => <td key={s.id} className={`${cell} ${mark(s.distanceMiles === nearest)}`}>{formatMiles(s.distanceMiles)}</td>)}
            </tr>
            <tr>
              <th scope="row" className={`${cell} text-sm font-normal text-muted`}>Drive, one way</th>
              {stations.map((s) => <td key={s.id} className={`${cell} text-sm`}>About {formatMinutes(driveTo(s.distanceMiles, trip.traffic).minutes)}</td>)}
            </tr>
            <tr>
              <th scope="row" className={`${cell} text-sm font-normal text-muted`}>Price age</th>
              {stations.map((s) => (
                <td key={s.id} className={`${cell} text-sm`}>
                  {s.prices[grade] ? <Freshness observedAt={s.prices[grade].observedAt} now={now} short /> : "–"}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={`${cell} text-sm font-normal text-muted`}>{trip.gallons} gal, drive{trip.hourMills > 0 && " and time"}</th>
              {stations.map((s, i) => (
                <td key={s.id} className={`${cell} tabular-nums ${mark(totals[i] === bestTotal)}`}>
                  {Number.isFinite(totals[i]) ? formatDollars(totals[i]) : "–"}
                </td>
              ))}
            </tr>
            <tr>
              <td />
              {stations.map((s) => (
                <td key={s.id} className={cell}>
                  <a href={directionsUrl(mapApp, s)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${s.name}`} className={buttonStyle("secondary", "w-full px-1 text-sm")}>
                    Go
                  </a>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
