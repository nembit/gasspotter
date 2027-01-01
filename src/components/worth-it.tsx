"use client";
import { CircleCheck, CircleMinus, CircleX } from "lucide-react";
import { useState } from "react";
import { formatDollars, formatPrice } from "@/lib/price";
import type { FuelGrade, Station } from "@/lib/types";
import { usePreferences, useSettings } from "@/lib/user-data";
import { extraDrive, formatMinutes, TRAFFIC, weighDrive, type Traffic, type Trip, type Verdict, type Worth } from "@/lib/worth";
import { NumberField } from "./ui/field";
import { Segmented } from "./ui/segmented";

const VERDICTS: Record<Verdict, { label: string; Icon: typeof CircleCheck; color: string }> = {
  worth: { label: "Worth the drive", Icon: CircleCheck, color: "text-accent" },
  close: { label: "Close call", Icon: CircleMinus, color: "text-warn" },
  not: { label: "Not worth the drive", Icon: CircleX, color: "text-muted" },
};
const TRAFFIC_OPTIONS = TRAFFIC.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }));

/** The driver's own numbers, from wherever they were last set. */
export function useTrip(): Trip {
  const [{ gallons, mpg }] = usePreferences();
  const [{ traffic, hourDollars }] = useSettings();
  return { gallons, mpg, traffic, hourMills: hourDollars * 1000 };
}

const moneyText = ({ cashMills }: Worth) =>
  Math.abs(cashMills) < 5 ? "saves nothing" : cashMills > 0 ? `saves ${formatDollars(cashMills)}` : `costs ${formatDollars(-cashMills)} more`;
const timeText = ({ extraMinutes }: Worth) => (extraMinutes < 1 ? "no extra time" : `${formatMinutes(extraMinutes)} extra`);

/** The verdict with the money and minutes behind it, so the driver can disagree. */
export function WorthLine({ worth, onSign = false }: { worth: Worth; onSign?: boolean }) {
  const { label, Icon, color } = VERDICTS[worth.verdict];
  return (
    <p className="flex items-start gap-1.5 text-sm">
      <Icon className={`mt-0.5 size-4 shrink-0 ${onSign ? "" : color}`} aria-hidden="true" />
      <span>
        <span className={`font-semibold ${onSign ? "" : color}`}>{label}</span>
        : {moneyText(worth)}, {timeText(worth)}
      </span>
    </p>
  );
}

/** Gallons, MPG, traffic and time value: everything the verdicts depend on. */
export function TripFields({ name }: {
  /** Keeps the traffic buttons of two open copies apart. */
  name: string;
}) {
  const [settings, setSettings] = useSettings();
  const [preferences, setPreferences] = usePreferences();
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 items-end gap-3">
        <NumberField label="Gallons" value={preferences.gallons} onChange={(gallons) => setPreferences({ ...preferences, gallons })} />
        <NumberField label="Your MPG" value={preferences.mpg} onChange={(mpg) => setPreferences({ ...preferences, mpg })} />
        <NumberField label="Your time/hr" unit="$" allowZero value={settings.hourDollars} onChange={(hourDollars) => setSettings({ ...settings, hourDollars })} />
      </div>
      <Segmented legend="Traffic" name={name} options={TRAFFIC_OPTIONS} value={settings.traffic} onChange={(traffic) => setSettings({ ...settings, traffic })} />
    </div>
  );
}

/** The whole sum for one station, with every number open to change. */
export function WorthCalculator({ station, reference, grade }: {
  station: Station;
  reference: Station;
  grade: FuelGrade;
}) {
  const trip = useTrip();
  const estimate = extraDrive(station, reference, trip.traffic);
  // The driver may know better than the estimate. Null until they type something.
  const [typedMiles, setTypedMiles] = useState<number | null>(null);
  // Typed minutes stand until the traffic setting changes.
  const [typedMinutes, setTypedMinutes] = useState<{ value: number; traffic: Traffic } | null>(null);
  const extraMiles = typedMiles ?? Math.round(estimate.extraMiles * 10) / 10;
  const extraMinutes = typedMinutes?.traffic === trip.traffic ? typedMinutes.value : Math.round(estimate.extraMinutes);
  const referenceMills = reference.prices[grade]!.priceMills;
  const worth = weighDrive({ ...trip, extraMiles, extraMinutes, referenceMills, priceMills: station.prices[grade]!.priceMills });
  const { label, Icon, color } = VERDICTS[worth.verdict];
  const minus = (mills: number) => (mills >= 5 ? `−${formatDollars(mills)}` : formatDollars(0));

  return (
    <section className="mt-6 border-t border-line pt-6">
      <h3 className="font-semibold">Is it worth the drive?</h3>
      <p className="mt-0.5 text-sm text-muted">
        Compared with {reference.name}, the nearest station with a price, at {formatPrice(referenceMills)}
      </p>

      <div aria-live="polite" className="mt-3 rounded-control bg-page p-4">
        <p className={`flex items-center gap-2 text-lg font-semibold ${color}`}>
          <Icon className="size-5 shrink-0" aria-hidden="true" />
          {label}
        </p>
        <dl className="mt-3 space-y-1.5 text-sm tabular-nums">
          <Row name={worth.pumpMills < 0 ? "Extra cost at the pump" : "Saved at the pump"} value={formatDollars(worth.pumpMills)} />
          <Row name={`Gas for ${extraMiles} extra miles`} value={minus(worth.fuelMills)} />
          <Row name="Money in your pocket" value={formatDollars(worth.cashMills)} strong />
          <Row name={`${formatMinutes(extraMinutes)} of your time`} value={minus(worth.timeMills)} />
          <Row name="What it’s worth to you" value={formatDollars(worth.netMills)} strong />
        </dl>
        {worth.perHourMills !== null && (
          <p className="mt-3 text-sm">
            It’s like being paid <strong className="font-semibold">${Math.round(worth.perHourMills / 1000).toLocaleString("en-US")} an hour</strong> for the extra driving.
          </p>
        )}
      </div>

      <div className="mt-4 space-y-3">
        <TripFields name="dialog-traffic" />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Extra miles" unit="mi" allowZero value={extraMiles} onChange={setTypedMiles} />
          <NumberField label="Extra minutes" unit="min" allowZero value={extraMinutes} onChange={(value) => setTypedMinutes({ value, traffic: trip.traffic })} />
        </div>
      </div>
      <p className="mt-3 text-sm text-muted">
        Miles and minutes are estimates for the whole trip, there and back. For today’s real traffic, open directions above and type in what you see. If it’s on your way, set both to 0.
      </p>
    </section>
  );
}

function Row({ name, value, strong = false }: { name: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "border-t border-line pt-1.5 font-semibold" : ""}`}>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  );
}
