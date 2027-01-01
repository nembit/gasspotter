"use client";
import { useState } from "react";
import { formatDollars, formatPrice } from "@/lib/price";
import type { Preferences } from "@/lib/preferences";
import { netSavings } from "@/lib/savings";
import type { FuelGrade, Station } from "@/lib/types";
import { NumberField } from "./number-field";

/** Is the drive worth it, compared with the nearest station that has a price? */
export function SavingsCalculator({ station, reference, grade, preferences, onPreferences }: {
  station: Station;
  reference: Station;
  grade: FuelGrade;
  preferences: Preferences;
  onPreferences: (next: Preferences) => void;
}) {
  // There and back, straight line. Editable because real roads are longer.
  const [extraMiles, setExtraMiles] = useState(
    Math.round(2 * Math.max(0, station.distanceMiles - reference.distanceMiles) * 10) / 10,
  );
  const referenceMills = reference.prices[grade]!.priceMills;
  const result = netSavings({
    referenceMills,
    priceMills: station.prices[grade]!.priceMills,
    gallons: preferences.gallons,
    mpg: preferences.mpg,
    extraMiles,
  });

  return (
    <section className="mt-5 border-t border-line pt-5">
      <h3 className="font-semibold">Is it worth the drive?</h3>
      <p className="mt-0.5 text-sm text-muted">
        Compared with {reference.name}, the nearest station with a price, at {formatPrice(referenceMills)}.
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <NumberField label="Gallons" value={preferences.gallons} onChange={(gallons) => onPreferences({ ...preferences, gallons })} />
        <NumberField label="Your MPG" value={preferences.mpg} onChange={(mpg) => onPreferences({ ...preferences, mpg })} />
        <NumberField label="Extra miles" value={extraMiles} allowZero onChange={setExtraMiles} />
      </div>
      {result && (
        <p className="mt-3" aria-live="polite">
          <strong className="font-semibold">
            {Math.abs(result.netMills) < 5
              ? "You’d break even"
              : result.netMills > 0
                ? `You’d save about ${formatDollars(result.netMills)}`
                : `You’d spend about ${formatDollars(-result.netMills)} more`}
          </strong>
          <span className="block text-sm text-muted">
            {formatDollars(result.grossMills)} at the pump, minus {formatDollars(result.extraFuelMills)} of gas for the
            extra miles. Extra miles start as a straight-line, round-trip estimate. Time and wear aren’t counted.
          </span>
        </p>
      )}
    </section>
  );
}
