"use client";
import { useState, type ReactNode } from "react";
import { cashOrCredit, compareCars, forBudget, tripFuel } from "@/lib/calculators";
import { formatDollars, formatPrice } from "@/lib/price";
import { useActiveVehicle } from "@/lib/use-active-vehicle";
import { usePreferences } from "@/lib/user-data";
import { TripPlanner } from "./trip-planner";
import { Card, Page } from "./ui/card";
import { NumberField, PriceField, Switch } from "./ui/field";

/** The trip planner, then four calculators that start from the driver's own car and the best price on the map. */
export function ToolsView({ priceMills, canPlan }: {
  priceMills: number | null;
  /** Planning takes dozens of searches, which a live allowance can't cover. */
  canPlan: boolean;
}) {
  const start = priceMills ?? 3199;
  return (
    <Page title="Tools">
      {canPlan && <div className="mb-8"><TripPlanner /></div>}
      {canPlan && <h2 className="mb-3 font-sign text-2xl leading-none font-bold">Calculators</h2>}
      <p className={`${canPlan ? "" : "-mt-2 "}mb-5 text-muted`}>
        {priceMills === null
          ? "Prices start at an example of $3.199. Search the map to use a real one."
          : `Prices start at ${formatPrice(priceMills)}, the best on your map.`}
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-2" key={start}>
        <TripTool start={start} />
        <BudgetTool start={start} />
        <CashTool start={start} />
        <CarsTool start={start} />
      </div>
    </Page>
  );
}

function Answer({ figure, children }: { figure: string; children: ReactNode }) {
  return (
    <div className="mt-4 border-t border-line pt-4" aria-live="polite">
      <p className="font-sign text-4xl leading-none font-bold text-accent tabular-nums">{figure}</p>
      <p className="mt-1.5 text-sm text-muted">{children}</p>
    </div>
  );
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** A price field that keeps its last good value while the driver is typing. */
function usePrice(start: number) {
  const [typed, setTyped] = useState<number | null>(start);
  const [good, setGood] = useState(start);
  return [good, typed, (mills: number | null) => {
    setTyped(mills);
    if (mills !== null) setGood(mills);
  }] as const;
}

function TripTool({ start }: { start: number }) {
  const [preferences] = usePreferences();
  const { active } = useActiveVehicle();
  const [miles, setMiles] = useState(150);
  const [people, setPeople] = useState(1);
  const [roundTrip, setRoundTrip] = useState(true);
  const [mpg, setMpg] = useState(preferences.mpg);
  const [price, typed, setPrice] = usePrice(start);
  const trip = tripFuel({ miles, roundTrip, mpg, priceMills: price, people, tank: active?.tank ?? preferences.gallons });
  return (
    <Card title="Trip cost" hint="Gas for a drive, split between everyone in the car">
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="One-way distance" unit="mi" max={20_000} value={miles} onChange={setMiles} />
        <PriceField label="Price per gallon" value={typed} onChange={setPrice} />
        <NumberField label="Your MPG" value={mpg} onChange={setMpg} />
        <NumberField label="People sharing" inputMode="numeric" max={100} value={people} onChange={(n) => setPeople(Math.max(1, Math.floor(n)))} />
      </div>
      <div className="mt-2"><Switch label="Round trip" checked={roundTrip} onChange={setRoundTrip} /></div>
      <Answer figure={formatDollars(trip.cost)}>
        {people > 1 && `${formatDollars(trip.perPerson)} each. `}
        {trip.gallons.toFixed(1)} gallons over {plural(trip.distance, "mile", "miles")}, with {trip.stops === 0 ? "no fuel stops" : plural(trip.stops, "fuel stop", "fuel stops")} if you leave with a full tank.
      </Answer>
    </Card>
  );
}

function BudgetTool({ start }: { start: number }) {
  const [preferences] = usePreferences();
  const { active } = useActiveVehicle();
  const [dollars, setDollars] = useState(20);
  const [tank, setTank] = useState(active?.tank ?? preferences.gallons);
  const [mpg, setMpg] = useState(preferences.mpg);
  const [price, typed, setPrice] = usePrice(start);
  const result = forBudget({ dollars, priceMills: price, mpg, tank });
  return (
    <Card title="What your money gets you" hint="For when you’re not filling the whole tank">
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Spending" unit="$" value={dollars} onChange={setDollars} />
        <PriceField label="Price per gallon" value={typed} onChange={setPrice} />
        <NumberField label="Your MPG" value={mpg} onChange={setMpg} />
        <NumberField label="Tank size" unit="gal" value={tank} onChange={setTank} />
      </div>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-control" aria-hidden="true">
        <div className="h-full rounded-full bg-accent" style={{ width: `${result.tankShare * 100}%` }} />
      </div>
      <Answer figure={`${result.gallons.toFixed(1)} gallons`}>
        {result.tankShare === 1 ? "A full tank" : `About ${Math.round(result.tankShare * 100)}% of your tank`}, good for roughly {Math.round(result.miles).toLocaleString("en-US")} miles.
      </Answer>
    </Card>
  );
}

function CashTool({ start }: { start: number }) {
  const [preferences] = usePreferences();
  const [cash, typedCash, setCash] = usePrice(start);
  const [credit, typedCredit, setCredit] = usePrice(start + 100);
  const [reward, setReward] = useState(3);
  const [gallons, setGallons] = useState(preferences.gallons);
  const r = cashOrCredit({ cashMills: cash, creditMills: credit, rewardPercent: reward, gallons });
  return (
    <Card title="Cash or credit" hint="When the sign shows two prices">
      <div className="grid grid-cols-2 gap-3">
        <PriceField label="Cash price" value={typedCash} onChange={setCash} />
        <PriceField label="Credit price" value={typedCredit} onChange={setCredit} />
        <NumberField label="Card rewards" unit="%" allowZero max={100} value={reward} onChange={setReward} />
        <NumberField label="Gallons" unit="gal" value={gallons} onChange={setGallons} />
      </div>
      <Answer figure={r.cheaper === "same" ? "Same either way" : `${r.cheaper === "cash" ? "Cash" : "Credit"} saves ${formatDollars(Math.abs(r.cash - r.credit))}`}>
        Cash comes to {formatDollars(r.cash)}. Credit comes to {formatDollars(r.credit)} after rewards.
      </Answer>
    </Card>
  );
}

function CarsTool({ start }: { start: number }) {
  const [preferences] = usePreferences();
  const [mpgA, setMpgA] = useState(preferences.mpg);
  const [mpgB, setMpgB] = useState(40);
  const [milesPerYear, setMiles] = useState(12_000);
  const [price, typed, setPrice] = usePrice(start);
  const r = compareCars({ mpgA, mpgB, milesPerYear, priceMills: price });
  return (
    <Card title="Compare two cars" hint="A year of gas for each">
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="First car’s MPG" value={mpgA} onChange={setMpgA} />
        <NumberField label="Second car’s MPG" value={mpgB} onChange={setMpgB} />
        <NumberField label="Miles a year" unit="mi" max={1_000_000} value={milesPerYear} onChange={setMiles} />
        <PriceField label="Price per gallon" value={typed} onChange={setPrice} />
      </div>
      <Answer figure={r.difference < 5 ? "Same cost" : `${formatDollars(r.difference)} a year`}>
        {r.difference >= 5 && `The ${r.a < r.b ? "first" : "second"} car costs less. `}
        {formatDollars(r.a)} for the first, {formatDollars(r.b)} for the second.
      </Answer>
    </Card>
  );
}
