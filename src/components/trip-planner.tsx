"use client";
import { Flag, LoaderCircle, MapPin, Navigation } from "lucide-react";
import { useState, type ReactNode } from "react";
import { isApiError, postSearch } from "@/lib/api";
import { applyDiscounts } from "@/lib/discounts";
import { directionsUrl } from "@/lib/directions";
import { distanceMiles } from "@/lib/geo";
import { formatDollars, formatPrice } from "@/lib/price";
import { MAX_TRIP_MILES, planFuel, ROAD_FACTOR, routeUrl, searchCenters, stationsOnRoute, type FuelPlan } from "@/lib/route-plan";
import { mergeStations } from "@/lib/stations";
import { GRADE_LABELS, type FuelGrade, type SearchOrigin, type Station } from "@/lib/types";
import { useActiveVehicle } from "@/lib/use-active-vehicle";
import { useDiscounts, usePreferences, useSettings } from "@/lib/user-data";
import { Button, buttonStyle } from "./ui/button";
import { Card } from "./ui/card";
import { NumberField, TextField } from "./ui/field";
import { Segmented } from "./ui/segmented";

const TANK_OPTIONS = [
  { value: 0.25, label: "¼" , spoken: "A quarter tank" },
  { value: 0.5, label: "½", spoken: "Half a tank" },
  { value: 0.75, label: "¾", spoken: "Three quarters of a tank" },
  { value: 1, label: "Full", spoken: "A full tank" },
] as const;
type StartShare = (typeof TANK_OPTIONS)[number]["value"];

interface Trip {
  from: SearchOrigin;
  to: SearchOrigin;
  miles: number;
  grade: FuelGrade;
  startShare: number;
  plan: FuelPlan | null;
}

/** Works out where to fill up on a long drive, and how much to buy at each stop. */
export function TripPlanner() {
  const [preferences] = usePreferences();
  const { active } = useActiveVehicle();
  const [discounts] = useDiscounts();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [startShare, setStartShare] = useState<StartShare>(0.5);
  const [mpg, setMpg] = useState(preferences.mpg);
  const [tank, setTank] = useState(active?.tank ?? preferences.gallons);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trip, setTrip] = useState<Trip | null>(null);

  const find = async () => {
    if (from.trim().length < 2 || to.trim().length < 2) return setError("Enter where you’re starting and where you’re going");
    setError(null);
    setTrip(null);
    setProgress(0);
    try {
      const [start, end] = await Promise.all([from, to].map((query) => postSearch({ query: query.trim(), radiusMiles: 1 })));
      const straight = distanceMiles(start.origin, end.origin);
      if (straight < 5) return setError("Those places are too close together to need a plan");
      if (straight > MAX_TRIP_MILES) return setError(`Trips can be up to ${MAX_TRIP_MILES.toLocaleString("en-US")} miles in a straight line`);

      const centers = searchCenters(start.origin, end.origin);
      let found: Station[] = [];
      for (let i = 0; i < centers.length; i += 4) {
        const batch = await Promise.all(centers.slice(i, i + 4).map(({ lat, lng }) => postSearch({ lat, lng })));
        for (const { stations } of batch) found = mergeStations(found, stations);
        setProgress(Math.min(1, (i + 4) / centers.length));
      }
      const { grade } = preferences;
      const miles = straight * ROAD_FACTOR;
      const route = stationsOnRoute(applyDiscounts(found, discounts), start.origin, end.origin, grade, Date.now());
      setTrip({ from: start.origin, to: end.origin, miles, grade, startShare, plan: planFuel(route, { miles, mpg, tank, startShare }) });
    } catch (e) {
      setError(
        !isApiError(e) ? "Something went wrong. Try again."
          : e.code === "outside_us" ? "That drive leaves the US, where there are no prices to plan with." : e.message,
      );
    } finally {
      setProgress(null);
    }
  };

  return (
    <Card title="Trip planner" hint={`The cheapest places to stop for ${GRADE_LABELS[preferences.grade].toLowerCase()}, and how much to buy at each`}>
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void find();
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <TextField label="From" placeholder="Austin, TX" maxLength={120} value={from} onChange={(e) => setFrom(e.target.value)} />
            <TextField label="To" placeholder="Denver, CO" maxLength={120} value={to} onChange={(e) => setTo(e.target.value)} />
            <NumberField label="Your MPG" value={mpg} onChange={setMpg} />
            <NumberField label="Tank size" unit="gal" value={tank} onChange={setTank} />
          </div>
          <Segmented legend="Gas in the tank now" name="start-share" options={TANK_OPTIONS} value={startShare} onChange={setStartShare} />
          <Button type="submit" variant="primary" disabled={progress !== null} className="w-full">
            {progress !== null && <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />}
            {progress === null ? "Plan my stops" : `Checking prices, ${Math.round(progress * 100)}%`}
          </Button>
          {error && <p role="alert" className="font-medium text-danger">{error}</p>}
        </form>
        <div aria-live="polite">
          {trip ? <Result trip={trip} /> : (
            <div className="flex h-full min-h-32 items-center rounded-control bg-page p-5 text-muted">
              Your stops will show here in driving order. The plan always keeps a tenth of a tank in reserve.
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

const share = (n: number) => `${Math.round(n * 100)}%`;

function Result({ trip: { from, to, miles, grade, startShare, plan } }: { trip: Trip }) {
  const [{ mapApp }] = useSettings();
  if (!plan) {
    return (
      <p className="rounded-control bg-page p-5">
        There’s a stretch with no usable {GRADE_LABELS[grade].toLowerCase()} price within reach of your tank. Leave with more gas, or check the tank size and MPG.
      </p>
    );
  }
  const saved = plan.averageCostMills - plan.costMills;
  return (
    <div>
      <p className="font-sign text-4xl leading-none font-bold text-accent tabular-nums">
        {plan.stops.length === 0 ? "No stops needed" : `${formatDollars(plan.costMills)} in ${plan.stops.length} ${plan.stops.length === 1 ? "stop" : "stops"}`}
      </p>
      <p className="mt-1.5 text-sm text-muted">
        About {Math.round(miles)} miles.
        {saved >= 500 && ` ${formatDollars(saved)} less than buying the same gas at the route’s average price.`}
      </p>

      <ol className="route-line mt-5">
        <RoutePoint marker={<MapPin className="size-5" aria-hidden="true" />} title={from.label}>{share(startShare)} of a tank</RoutePoint>
        {plan.stops.map((stop) => (
          <RoutePoint
            key={stop.station.id}
            marker={<><span className="block text-[0.625rem] leading-none font-medium">Mile</span><span className="font-sign text-lg leading-none font-bold tabular-nums">{Math.round(stop.mile)}</span></>}
            sign
            title={stop.station.name}
            action={
              <a href={directionsUrl(mapApp, stop.station)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${stop.station.name}`} className={buttonStyle("secondary", "size-12 shrink-0 px-0 text-accent")}>
                <Navigation className="size-5" aria-hidden="true" />
              </a>
            }
          >
            <span className="block font-medium text-ink tabular-nums">
              {stop.tankAfter > 0.99 ? "Fill up with" : "Buy"} {stop.gallons.toFixed(1)} gal at {formatPrice(stop.priceMills)}, {formatDollars(stop.costMills)}
            </span>
            {stop.station.address}. Tank goes from {share(stop.tankBefore)} to {share(stop.tankAfter)}
          </RoutePoint>
        ))}
        <RoutePoint marker={<Flag className="size-5" aria-hidden="true" />} title={to.label}>Arrive with about {share(plan.tankAtEnd)} of a tank</RoutePoint>
      </ol>

      <a href={routeUrl(from.label, to.label, plan.stops.map((s) => s.station))} target="_blank" rel="noopener noreferrer" className={buttonStyle("primary", "mt-4 w-full")}>
        Open the whole trip in Google Maps
      </a>
      <p className="mt-3 text-sm text-muted">
        Follows a straight line and adds a fifth for real roads, so check the route before relying on it.
      </p>
    </div>
  );
}

function RoutePoint({ marker, sign = false, title, action, children }: { marker: ReactNode; sign?: boolean; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <li className="relative flex items-start gap-3 pb-5 last:pb-0">
      <span className={`z-10 flex h-11 w-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg ${sign ? "bg-sign text-sign-ink" : "bg-control"}`}>{marker}</span>
      <span className="min-w-0 flex-1 text-sm text-muted">
        <span className="block text-base leading-snug font-semibold text-ink">{title}</span>
        {children}
      </span>
      {action}
    </li>
  );
}
