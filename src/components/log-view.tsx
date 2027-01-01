"use client";
import { Download, Fuel, Plus, Upload, Wrench } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { brand } from "@/config/brand";
import { formatDate, localDate, monthName, monthShort } from "@/lib/dates";
import { downloadFile } from "@/lib/files";
import { costOf, fillUpStats, newestFirst, toCsv, type FillUp, type FillUpStats } from "@/lib/fill-ups";
import { importLog, withoutDuplicates } from "@/lib/import-log";
import { milesUntilDue, type ServiceItem } from "@/lib/garage";
import { newId } from "@/lib/id";
import { formatDollars, formatPrice } from "@/lib/price";
import { GRADE_LABELS } from "@/lib/types";
import { useFillUps, useGarage, usePreferences, useService, useSettings } from "@/lib/user-data";
import { ExpensesCard } from "./expenses-card";
import { FillUpDialog, type FillUpDraft } from "./fill-up-dialog";
import { TrendCard } from "./trend-card";
import { Button, type ButtonVariant } from "./ui/button";
import { Card, CARD, Page, Stat } from "./ui/card";
import { NumberField, TextField } from "./ui/field";
import { Modal } from "./ui/modal";
import { Select } from "./ui/select";
import { toast } from "./ui/toast";

const ALL = "all";
const ROWS_AT_FIRST = 20;

export function LogView({ now }: { now: number }) {
  const [fillUps] = useFillUps();
  const [garage] = useGarage();
  const [settings] = useSettings();
  const [vehicle, setVehicle] = useState(ALL);
  const [draft, setDraft] = useState<FillUpDraft | null>(null);
  const [showAll, setShowAll] = useState(false);
  const today = localDate(now);

  const chosen = garage.vehicles.some((v) => v.id === vehicle) ? vehicle : ALL;
  const shown = useMemo(
    () => newestFirst(chosen === ALL ? fillUps : fillUps.filter((f) => f.vehicleId === chosen)),
    [fillUps, chosen],
  );
  const stats = useMemo(() => fillUpStats(shown, today), [shown, today]);
  const nameOf = (id: string | null) => garage.vehicles.find((v) => v.id === id)?.name ?? "";
  const rows = showAll ? shown : shown.slice(0, ROWS_AT_FIRST);

  return (
    <Page
      title="Car log"
      action={
        <Button variant="primary" onClick={() => setDraft({})}>
          <Plus className="size-5" aria-hidden="true" />
          Add fill-up
        </Button>
      }
    >
      {garage.vehicles.length > 1 && (
        <Select
          label="Vehicle"
          hideLabel
          className="mb-4 max-w-sm"
          options={[{ value: ALL, label: "All vehicles" }, ...garage.vehicles.map((v) => ({ value: v.id, label: v.name }))]}
          value={chosen}
          onChange={setVehicle}
        />
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[1.1fr_1fr]">
        {shown.length === 0 ? (
          <section className={`${CARD} p-6`}>
            <Fuel className="size-8 text-accent" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-semibold">Log your first fill-up</h2>
            <p className="mt-1 text-muted">
              See what you spend each month. Add your odometer reading too, and after two full tanks you’ll see your real MPG. Entries stay in this browser.
            </p>
            <ImportButton variant="secondary" className="mt-4 w-full" label="Bring in a log from another app" />
          </section>
        ) : (
          <div className="space-y-4">
            <MonthSign stats={stats} budget={chosen === ALL ? settings.budget : null} />
            <section className={`${CARD} p-5`}>
              <dl className="grid grid-cols-3 gap-4">
                <Stat label="Measured MPG" value={stats.mpg === null ? "–" : stats.mpg.toFixed(1)} />
                <Stat label="Per mile" value={stats.costPerMileMills === null ? "–" : `${(stats.costPerMileMills / 10).toFixed(1)}¢`} />
                <Stat label="Average price" value={stats.averagePriceMills === null ? "–" : formatPrice(stats.averagePriceMills)} />
              </dl>
              {stats.mpg === null && (
                <p className="mt-3 text-sm text-muted">MPG needs two full tanks with odometer readings.</p>
              )}
              {stats.nextExpected && (
                <p className="mt-3 border-t border-line pt-3 text-sm text-muted">
                  {stats.nextExpected >= today
                    ? `At your usual pace, you’ll fill up again around ${formatDate(stats.nextExpected)}.`
                    : `At your usual pace, you were due to fill up around ${formatDate(stats.nextExpected)}.`}
                </p>
              )}
            </section>
            <TrendCard fillUps={shown} stats={stats} oneCar={chosen !== ALL || new Set(shown.map((f) => f.vehicleId)).size === 1} />
            <ServiceCard />
            <ExpensesCard fillUps={shown} vehicleId={chosen === ALL ? null : chosen} today={today} />
          </div>
        )}

        {shown.length === 0 ? (
          <div className="space-y-4">
            <ServiceCard />
            <ExpensesCard fillUps={shown} vehicleId={chosen === ALL ? null : chosen} today={today} />
          </div>
        ) : (
          <section>
            <div className="mb-2 flex min-h-12 items-center justify-between">
              <h2 className="text-lg font-semibold">{shown.length} {shown.length === 1 ? "entry" : "entries"}</h2>
              <div className="flex">
                <ImportButton variant="quiet" label="Import" />
                <Button
                  variant="quiet"
                  onClick={() => downloadFile(`${brand.name.toLowerCase()}-fill-ups-${today}.csv`, toCsv(shown, nameOf), "text/csv")}
                >
                  <Download className="size-5" aria-hidden="true" />
                  Export
                </Button>
              </div>
            </div>
            <ul className={`${CARD} divide-y divide-line overflow-hidden`}>
              {rows.map((f) => {
                const mpg = stats.mpgById.get(f.id);
                return (
                  <li key={f.id}>
                    <button type="button" onClick={() => setDraft(f)} className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors hover:bg-page/60 sm:px-5">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{f.place || formatDate(f.date)}</span>
                        <span className="block truncate text-sm text-muted">
                          {[f.place && formatDate(f.date), nameOf(f.vehicleId), GRADE_LABELS[f.grade]].filter(Boolean).join(", ")}
                        </span>
                        <span className="block text-sm tabular-nums">{f.gallons} gal at {formatPrice(f.priceMills)}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-sign text-[1.75rem] leading-none font-bold tabular-nums">{formatDollars(costOf(f))}</span>
                        {mpg !== undefined && <span className="mt-1 block text-sm text-accent tabular-nums">{mpg.toFixed(1)} MPG</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {rows.length < shown.length && (
              <Button className="mt-3 w-full" onClick={() => setShowAll(true)}>Show {shown.length - rows.length} more</Button>
            )}
          </section>
        )}
      </div>
      {draft && <FillUpDialog draft={draft} onClose={() => setDraft(null)} />}
    </Page>
  );
}

/** Adds fill-ups from a spreadsheet saved by this or another app. The file never leaves the browser. */
function ImportButton({ label, variant, className }: { label: string; variant: ButtonVariant; className?: string }) {
  const picker = useRef<HTMLInputElement>(null);
  const [fillUps, setFillUps] = useFillUps();
  const [garage] = useGarage();
  const [preferences] = usePreferences();
  const read = async (file: File) => {
    const byName = (name: string) =>
      garage.vehicles.find((v) => v.name.toLowerCase() === name.toLowerCase())?.id ?? garage.activeId;
    const log = file.size < 10_000_000 ? importLog(await file.text(), byName, preferences.grade) : null;
    if (!log) return toast("Couldn’t find dates and gallons in that file. Save it as CSV and try again");
    const added = withoutDuplicates(log.fillUps, fillUps).map((f): FillUp => ({ ...f, id: newId() }));
    const repeats = log.fillUps.length - added.length;
    const rest = [repeats > 0 && `${repeats} already here`, log.skipped > 0 && `${log.skipped} unreadable`].filter(Boolean).join(", ");
    if (added.length === 0) return toast(rest ? `Nothing added: ${rest}` : "That file has no fill-ups");
    setFillUps([...added, ...fillUps]);
    toast(`${added.length} ${added.length === 1 ? "fill-up" : "fill-ups"} added${rest && ` (${rest})`}`, { label: "Undo", run: () => setFillUps(fillUps) });
  };
  return (
    <>
      <input
        ref={picker}
        type="file"
        accept=".csv,text/csv,text/plain"
        aria-label={label}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void read(file);
        }}
      />
      <Button variant={variant} className={className} onClick={() => picker.current?.click()}>
        <Upload className="size-5" aria-hidden="true" />
        {label}
      </Button>
    </>
  );
}

/** This month's spending on a guide sign, above six months of bars. */
function MonthSign({ stats, budget }: { stats: FillUpStats; budget: number | null }) {
  const { months } = stats;
  const now = months.at(-1)!;
  const before = months.at(-2)!;
  const peak = Math.max(...months.map((m) => m.spent), 1);
  const left = budget === null ? null : budget * 1000 - now.spent;
  return (
    <section className="sign p-6" aria-labelledby="month-heading">
      <h2 id="month-heading" className="text-sm font-medium">Spent in {monthName(now.month)}</h2>
      <p className="font-sign text-[3.5rem] leading-none font-bold tabular-nums">{formatDollars(now.spent)}</p>
      <p className="mt-1 text-sm">{formatDollars(before.spent)} in {monthName(before.month).split(" ")[0]}</p>
      {left !== null && (
        <div className="mt-4">
          <div className="h-2 overflow-hidden rounded-full bg-sign-ink/25">
            <div className={`h-full rounded-full ${left < 0 ? "bg-caution" : "bg-sign-ink"}`} style={{ width: `${Math.min(100, (now.spent / (budget! * 1000)) * 100)}%` }} />
          </div>
          <p className="mt-1.5 text-sm font-medium">
            {left >= 0 ? `${formatDollars(left)} left of your $${budget} budget` : `${formatDollars(-left)} over your $${budget} budget`}
          </p>
        </div>
      )}
      <ol className="mt-5 grid h-32 grid-cols-6 gap-2" aria-label="Spending by month">
        {months.map((m, i) => (
          <li key={m.month} className="flex min-h-0 flex-col items-center justify-end gap-1 text-xs tabular-nums">
            <span className="sr-only">{monthName(m.month)}: {formatDollars(m.spent)}</span>
            <span aria-hidden="true">{m.spent > 0 ? `$${Math.round(m.spent / 1000)}` : ""}</span>
            <span aria-hidden="true" className={`w-full rounded-t ${i === 5 ? "bg-sign-ink" : "bg-sign-ink/40"}`} style={{ height: `${Math.max((m.spent / peak) * 70, 2)}%` }} />
            <span aria-hidden="true">{monthShort(m.month)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ServiceCard() {
  const [items, setItems] = useService();
  const [fillUps] = useFillUps();
  const [garage] = useGarage();
  const [editing, setEditing] = useState<ServiceItem | "new" | null>(null);
  const odometerOf = (vehicleId: string | null) =>
    fillUps.reduce<number | null>((max, f) => (f.odometer !== null && f.vehicleId === vehicleId && f.odometer > (max ?? 0) ? f.odometer : max), null);

  return (
    <Card
      title="Service reminders"
      hint="Counted from the odometer readings in your fill-ups"
      action={<Button onClick={() => setEditing("new")}>Add</Button>}
    >
      {items.length === 0 ? (
        <p className="flex items-center gap-2 text-muted">
          <Wrench className="size-5 shrink-0" aria-hidden="true" />
          Track oil changes, tire rotations and the like
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((item) => {
            const odometer = odometerOf(item.vehicleId);
            const left = milesUntilDue(item, odometer);
            const name = garage.vehicles.find((v) => v.id === item.vehicleId)?.name;
            return (
              <li key={item.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <button type="button" onClick={() => setEditing(item)} className="min-w-0 flex-1 rounded-lg text-left">
                  <span className="block truncate font-semibold">{item.name}</span>
                  <span className={`block text-sm ${left !== null && left <= 500 ? "font-medium text-warn" : "text-muted"}`}>
                    {left === null
                      ? `Due at ${(item.lastMiles + item.everyMiles).toLocaleString("en-US")} mi`
                      : left > 0 ? `Due in ${left.toLocaleString("en-US")} mi` : `Overdue by ${(-left).toLocaleString("en-US")} mi`}
                    {name && `, ${name}`}
                  </span>
                </button>
                {odometer !== null && (
                  <Button
                    aria-label={`Mark ${item.name} done`}
                    onClick={() => {
                      setItems(items.map((i) => (i.id === item.id ? { ...i, lastMiles: odometer } : i)));
                      toast(`${item.name} done at ${odometer.toLocaleString("en-US")} mi`, { label: "Undo", run: () => setItems(items) });
                    }}
                  >
                    Done
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <ServiceDialog
          item={editing === "new" ? null : editing}
          startMiles={odometerOf(garage.activeId) ?? 0}
          onClose={() => setEditing(null)}
          onSave={(item) => setItems([...items.filter((i) => i.id !== item.id), item])}
          onDelete={(id) => {
            setItems(items.filter((i) => i.id !== id));
            toast("Reminder deleted", { label: "Undo", run: () => setItems(items) });
          }}
        />
      )}
    </Card>
  );
}

function ServiceDialog({ item, startMiles, onSave, onDelete, onClose }: {
  item: ServiceItem | null;
  startMiles: number;
  onSave: (item: ServiceItem) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [garage] = useGarage();
  const [name, setName] = useState(item?.name ?? "Oil change");
  const [everyMiles, setEveryMiles] = useState(item?.everyMiles ?? 5000);
  const [lastMiles, setLastMiles] = useState(item?.lastMiles ?? startMiles);
  const [vehicleId, setVehicleId] = useState(item ? item.vehicleId : garage.activeId);
  return (
    <Modal
      title={item ? "Edit reminder" : "Add reminder"}
      onClose={onClose}
      footer={
        <>
          {item && <Button variant="danger" onClick={() => { onDelete(item.id); onClose(); }}>Delete</Button>}
          <Button
            variant="primary"
            className="flex-1"
            disabled={name.trim() === ""}
            onClick={() => {
              onSave({ id: item?.id ?? newId(), name: name.trim(), everyMiles, lastMiles, vehicleId });
              onClose();
            }}
          >
            Save reminder
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <TextField label="What needs doing" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Every" unit="mi" max={1_000_000} value={everyMiles} onChange={setEveryMiles} />
          <NumberField label="Last done at" unit="mi" max={10_000_000} allowZero value={lastMiles} onChange={setLastMiles} />
        </div>
        {garage.vehicles.length > 1 && (
          <Select
            label="Vehicle"
            options={garage.vehicles.map((v) => ({ value: v.id, label: v.name }))}
            value={vehicleId ?? garage.vehicles[0].id}
            onChange={setVehicleId}
          />
        )}
      </div>
    </Modal>
  );
}
