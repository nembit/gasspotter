"use client";
import { ExternalLink, Star, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { appleDirectionsUrl, googleDirectionsUrl } from "@/lib/directions";
import { formatMiles } from "@/lib/geo";
import type { Preferences } from "@/lib/preferences";
import { FUEL_GRADES, GRADE_LABELS, type CommunityReport, type FuelGrade, type Station } from "@/lib/types";
import { Freshness } from "./freshness";
import { Price } from "./price";
import { PriceReport } from "./price-report";
import { SavingsCalculator } from "./savings-calculator";

export function StationDialog({ station, reference, grade, now, preferences, saved, onToggleSaved, onReported, onPreferences, onClose }: {
  station: Station;
  /** Nearest station with a price for this grade. */
  reference: Station | null;
  grade: FuelGrade;
  now: number;
  preferences: Preferences;
  saved: boolean;
  onToggleSaved: () => void;
  onReported: (grade: FuelGrade, report: CommunityReport) => void;
  onPreferences: (next: Preferences) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      dialog.close();
      // React has already detached the dialog, so the browser can't do this itself.
      opener?.focus({ preventScroll: true });
    };
  }, []);

  const isDemo = station.id.startsWith("demo:");
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="sheet overflow-y-auto overscroll-contain bg-surface text-ink"
    >
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
        <div className="sticky top-0 -mx-5 -mt-5 flex items-start justify-between gap-3 bg-surface px-5 pt-5 pb-2 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-xl leading-snug font-semibold">{station.name}</h2>
            {station.address && <p className="mt-0.5 text-muted">{station.address}</p>}
          </div>
          <div className="-mt-1 -mr-1 flex shrink-0 gap-2">
            <button
              type="button"
              onClick={onToggleSaved}
              aria-pressed={saved}
              aria-label="Save station"
              className="grid size-11 place-items-center rounded-xl bg-control"
            >
              <Star className={`size-5 ${saved ? "fill-current text-accent" : ""}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid size-11 place-items-center rounded-xl bg-control"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
        <p className="text-sm text-muted">
          About {formatMiles(station.distanceMiles)} in a straight line. The drive will be longer.
        </p>
        {station.status === "temporarily_closed" && (
          <p className="mt-2 font-medium text-warn">Reported as temporarily closed</p>
        )}

        <dl className="mt-4 divide-y divide-line border-y border-line">
          {FUEL_GRADES.map((g) => {
            const price = station.prices[g];
            return (
              <div key={g} className="flex min-h-14 items-center justify-between gap-4 py-2">
                <dt className={g === grade ? "font-semibold" : ""}>{GRADE_LABELS[g]}</dt>
                <dd className="flex items-center gap-4 text-right text-sm">
                  {price ? (
                    <>
                      <Freshness observedAt={price.observedAt} now={now} />
                      <Price mills={price.priceMills} className="w-[4.75rem] text-3xl" />
                    </>
                  ) : (
                    <span className="text-muted">Price unavailable</span>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
        <p className="mt-3 text-sm text-muted">
          {isDemo ? (
            "This station is fictional, and so are its prices. Directions lead to a made-up spot on the map."
          ) : (
            <>
              {Object.values(station.prices).some((p) => p.source === "community") && "Some prices here come from drivers. Other prices"}
              {!Object.values(station.prices).some((p) => p.source === "community") && "Prices"} reported by <span translate="no" className="google-attribution">Google Maps</span>, not checked by
              us. Cash, credit and member prices may differ.
            </>
          )}
        </p>
        {station.attributions.length > 0 && (
          <p className="mt-1 text-sm text-muted">
            Data from{" "}
            {station.attributions.map((a, i) => (
              <span key={a.name}>
                {i > 0 && ", "}
                {a.uri ? <a href={a.uri} target="_blank" rel="noopener noreferrer" className="underline">{a.name}</a> : a.name}
              </span>
            ))}
          </p>
        )}

        <h3 className="mt-5 mb-2 font-semibold">Get directions</h3>
        <div className="grid grid-cols-2 gap-2">
          <MapLink href={googleDirectionsUrl(station)} primary>Google Maps</MapLink>
          <MapLink href={appleDirectionsUrl(station)}>Apple Maps</MapLink>
        </div>
        {station.mapsUri && (
          <a
            href={station.mapsUri}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-accent underline underline-offset-4"
          >
            See this station on Google Maps
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        )}

        <PriceReport station={station} initialGrade={grade} now={now} onReported={onReported} />

        {reference && reference.id !== station.id && station.prices[grade] && (
          <SavingsCalculator
            key={station.id}
            station={station}
            reference={reference}
            grade={grade}
            preferences={preferences}
            onPreferences={onPreferences}
          />
        )}
      </div>
    </dialog>
  );
}

function MapLink({ href, primary = false, children }: { href: string; primary?: boolean; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Directions in ${children}`}
      className={`flex min-h-12 items-center justify-center rounded-xl px-3 text-center font-semibold ${
        primary ? "bg-accent text-accent-ink" : "bg-control"
      }`}
    >
      {children}
    </a>
  );
}
